/** עובדים ורבנים: טבלת פעילות לכל אחד, השוואה ביניהם ולתקופה הקודמת, ודף אישי מפורט. */
import {aggregate, dailySeries, change, CATEGORIES, CAT_LABEL, inRange, DAY_NAMES, IN_TOTAL, ilParts, weekday, fmtDay, fmtDateTime} from "../model.js";
import {hstacked, stacked, lines, heatmap, hbars, legend, PALETTE} from "../charts.js";
import {filterBar, selectPref, kpi, chartCard, dataTable, currentRange, prefs, esc, $, num, ago, badge, exportXlsx} from "../ui.js";
import {GROUPS, placeFilter, bucketRows, CAT_COLOR} from "./common.js";
import {ROLE, REGION} from "../labels.js";

let host, ctx, arg = "", picked = null, pickedColor = new Map();

export function mount(el, c, a) { host = el; ctx = c; arg = a; draw(); }
export function update() { const y = scrollY; draw(); scrollTo(0, y); }

function draw() { if (arg) return person(arg); list(); }

const roleFilter = (s) => !prefs.role || s.roleLabel === prefs.role;
const catCols = (get = (s, k) => s.counts[k]) => CATEGORIES.map(([k, l]) => ({key: k, label: l, get: (s) => get(s, k), num: true,
  fmt: (v) => (v ? num(v) : "–"), cls: ""}));

function list() {
  const model = ctx.model();
  const r = currentRange();
  const pf = placeFilter();
  const stats = aggregate(model, r, pf).filter(roleFilter);
  const prevMap = new Map(aggregate(model, r.prev, pf).map((s) => [s.key, s]));
  const councils = [...new Set(ctx.state.mikvaot.map((m) => m.councilName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he"));
  host.innerHTML = `<div class="page-title"><h2>עובדים ורבנים</h2><span class="sub">כל מה שכל אחד עשה באפליקציה – ${esc(r.label)}</span></div>`;
  host.appendChild(filterBar(draw, selectPref("role", "תפקיד", ["עובד", "רב", "מנהל", "לא במערכת"]) + selectPref("region", "אזור", Object.values(REGION))
    + selectPref("council", "מועצה", councils)));
  const grid = document.createElement("div");
  grid.className = "grid";
  host.appendChild(grid);

  // טבלת הפעילות
  const tableCard = document.createElement("section");
  tableCard.className = "card wide";
  tableCard.innerHTML = `<header><div><h3>פעילות לפי עובד</h3><p class="sub">לחיצה על שורה – הדף האישי. "סה"כ" לא כולל ביקורי פיקוח (כבר בביקורים), המשך טיפול והודעות.</p></div></header>`;
  const rows = stats.map((s) => ({...s, prevTotal: (prevMap.get(s.key) || {}).total || 0}));
  tableCard.appendChild(dataTable({columns: [
    {key: "name", label: "שם"},
    {key: "roleLabel", label: "תפקיד", html: (s) => badge(s.roleLabel, s.role === "rabbi" ? "blue" : s.role === "admin" ? "warn" : s.uid ? "" : "gray")},
    {key: "total", label: "סה\"כ", num: true, html: (s) => `<b>${num(s.total)}</b>`},
    {key: "prevTotal", label: "תקופה קודמת", num: true},
    {key: "chg", label: "שינוי", num: true, get: (s) => change(s.total, s.prevTotal).pct, html: (s) => chg(change(s.total, s.prevTotal)), xls: (v, s) => change(s.total, s.prevTotal).text},
    ...catCols(),
    {key: "nm", label: "מקוואות", num: true, get: (s) => s.mikvaot.length},
    {key: "nc", label: "מועצות", num: true, get: (s) => Object.keys(s.councils).length},
    {key: "lastAt", label: "פעולה אחרונה", fmt: (v) => (v ? fmtDateTime(v) : "")},
    {key: "lastSeenAt", label: "באפליקציה", fmt: (v) => (v ? ago(v) : ""), xls: (v) => v || ""},
  ], rows}, {onRow: (s) => ctx.openWorker(s.key), exportName: `פעילות עובדים – ${r.label}`, sortKey: "total", rowClass: (s) => (s.total ? "" : "dim")}));
  grid.appendChild(tableCard);

  const active = stats.filter((s) => s.total > 0);
  // פילוח לפי סוג
  const byType = active.slice(0, 20).map((s) => ({label: s.name, id: s.key, ...Object.fromEntries(GROUPS.map((g) => [g.key, g.cats.reduce((n, c) => n + s.counts[c], 0)]))}));
  const c1 = chartCard("השוואה בין העובדים, לפי סוג פעולה", (p) => hstacked(p, byType, GROUPS, {onClick: (d) => ctx.openWorker(d.id)}),
    {columns: [{key: "label", label: "שם"}, ...GROUPS.map((g) => ({key: g.key, label: g.label, num: true}))], rows: byType},
    {legendHtml: legend(GROUPS), sub: "20 הפעילים ביותר"});
  grid.appendChild(c1); c1._draw();

  // מול התקופה הקודמת
  const cmp = stats.filter((s) => s.total || s.prevTotal || (prevMap.get(s.key) || {}).total).map((s) => {
    const p = prevMap.get(s.key) || {counts: {}, total: 0};
    return {name: s.name, key: s.key, total: s.total, prev: p.total, ...Object.fromEntries(["visit", "renewal", "fix", "task", "approval"].flatMap((k) => [[k, s.counts[k]], [k + "_p", p.counts[k] || 0]]))};
  });
  const c2 = document.createElement("section");
  c2.className = "card";
  c2.innerHTML = `<header><div><h3>מול ${esc(r.prevLabel)}</h3><p class="sub">${esc(r.label)} / קודם</p></div></header>`;
  c2.appendChild(dataTable({columns: [
    {key: "name", label: "שם"},
    {key: "total", label: "עכשיו", num: true}, {key: "prev", label: "קודם", num: true},
    {key: "d", label: "שינוי", num: true, get: (x) => change(x.total, x.prev).pct, html: (x) => chg(change(x.total, x.prev)), xls: (v, x) => change(x.total, x.prev).text},
    ...["visit", "renewal", "fix", "task", "approval"].map((k) => ({key: k, label: CAT_LABEL[k], num: true, get: (x) => x[k], html: (x) => `${num(x[k])} <small style="color:#8593a3">/ ${num(x[k + "_p"])}</small>`,
      xls: (v, x) => `${x[k]} / ${x[k + "_p"]}`})),
  ], rows: cmp}, {search: false, exportName: `השוואת עובדים – ${r.label}`, sortKey: "total", onRow: (x) => ctx.openWorker(x.key)}));
  grid.appendChild(c2);

  // מגמה לאורך זמן לעובדים נבחרים
  if (!picked) picked = active.slice(0, 4).map((s) => s.key);
  picked = picked.filter((k) => stats.some((s) => s.key === k));
  const colorOf = (k) => {
    if (!pickedColor.has(k)) { const used = new Set([...pickedColor.entries()].filter(([kk]) => picked.includes(kk)).map(([, c]) => c)); pickedColor.set(k, PALETTE.find((c) => !used.has(c)) || PALETTE[0]); }
    return pickedColor.get(k);
  };
  const c3 = document.createElement("section");
  c3.className = "card wide";
  const days = dailySeries(model, r, pf);
  const bucket = bucketRows(days, r);
  const perWorker = picked.map((k) => {
    const rowsW = bucketRows(dailySeries(model, r, (e) => pf(e) && e.w === k), r).rows;
    return {k, label: model.workers.get(k).name, values: rowsW.map((x) => x.total), color: colorOf(k)};
  });
  c3.innerHTML = `<header><div><h3>מגמה לאורך זמן – עובדים נבחרים</h3><p class="sub">בחרו עד 8 (${bucket.unit === "day" ? "לפי יום" : bucket.unit === "week" ? "לפי שבוע" : "לפי חודש"})</p></div>
    <div class="tools"><button class="ghost" data-t="xls">⬇ אקסל</button></div></header>
    <div class="chips">${active.slice(0, 30).map((s) => `<button type="button" class="chip ${picked.includes(s.key) ? "on" : ""}" data-k="${esc(s.key)}"
      ${picked.includes(s.key) ? `style="border-color:${colorOf(s.key)};box-shadow:inset 0 -3px 0 ${colorOf(s.key)}"` : ""}>${esc(s.name)}</button>`).join("")}</div>
    ${legend(perWorker)}<div class="plot"></div>`;
  grid.appendChild(c3);
  lines($(".plot", c3), bucket.rows.map((x) => x.label), perWorker, {tipLabels: bucket.rows.map((x) => x.tipLabel)});
  c3.addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (b) {
      const k = b.dataset.k;
      picked = picked.includes(k) ? picked.filter((x) => x !== k) : picked.length >= 8 ? picked : [...picked, k];
      return update();
    }
    if (e.target.closest("[data-t=xls]")) {
      exportXlsx("מגמת עובדים", [{name: "מגמה", columns: [{key: "tipLabel", label: "תקופה"}, ...perWorker.map((w, i) => ({key: "w" + i, label: w.label, num: true}))],
        rows: bucket.rows.map((x, j) => ({tipLabel: x.tipLabel, ...Object.fromEntries(perWorker.map((w, i) => ["w" + i, w.values[j]]))}))}]);
    }
  });
}

function chg(c) {
  if (!c.text) return "";
  return `<span class="chg ${c.dir > 0 ? "up" : c.dir < 0 ? "down" : "flat"}">${c.dir > 0 ? "▲" : c.dir < 0 ? "▼" : ""} <bdi dir="ltr">${esc(c.text)}</bdi></span>`;
}

// ---------- דף אישי ----------

function person(key) {
  const model = ctx.model();
  const w = model.workers.get(key);
  if (!w) { host.innerHTML = `<p class="empty">לא נמצא. <a href="#/workers">חזרה לרשימה</a></p>`; return; }
  const r = currentRange();
  const pf = placeFilter();
  const mine = (e) => e.w === key && pf(e);
  const [s] = aggregate(model, r, mine).filter((x) => x.key === key);
  const [p] = aggregate(model, r.prev, mine).filter((x) => x.key === key);
  const daily = dailySeries(model, r, mine);
  host.innerHTML = `<div class="page-title"><a href="#/workers" class="ghost" style="text-decoration:none">→ כל העובדים</a>
    <h2>${esc(w.name)}</h2><span class="sub">${esc(w.roleLabel)}${w.lastSeenAt ? ` · באפליקציה ${esc(ago(w.lastSeenAt))}` : ""}${w.active ? "" : " · לא פעיל"}</span></div>`;
  host.appendChild(filterBar(draw));
  const k = document.createElement("div");
  k.className = "kpis";
  const ser = (cat) => daily.map((d) => (cat ? d[cat] : d.total));
  k.innerHTML = [
    kpi({label: "סה\"כ פעולות", value: s.total, ch: change(s.total, p.total), series: ser(), color: PALETTE[0], note: `מול ${num(p.total)}`}),
    ...CATEGORIES.filter(([c]) => s.counts[c] || p.counts[c]).map(([c, l]) => kpi({label: l, value: s.counts[c], ch: change(s.counts[c], p.counts[c]),
      series: IN_TOTAL.has(c) ? ser(c) : null, color: CAT_COLOR[c]})),
    kpi({label: "מקוואות שונים", value: s.mikvaot.length, ch: change(s.mikvaot.length, p.mikvaot.length)}),
    kpi({label: "ימי עבודה", value: daily.filter((d) => d.total).length, note: `מתוך ${daily.length} ימים`}),
  ].join("");
  host.appendChild(k);
  const grid = document.createElement("div");
  grid.className = "grid";
  host.appendChild(grid);
  const add = (c) => { grid.appendChild(c); c._draw(); };

  const {rows, unit} = bucketRows(daily, r);
  add(chartCard("פעילות לאורך זמן", (pl) => stacked(pl, rows, GROUPS), {
    columns: [{key: "tipLabel", label: "תקופה"}, ...GROUPS.map((g) => ({key: g.key, label: g.label, num: true})), {key: "total", label: "סה\"כ", num: true}], rows},
  {wide: true, legendHtml: legend(GROUPS), sub: unit === "day" ? "לפי יום" : unit === "week" ? "לפי שבוע" : "לפי חודש", exportName: `${w.name} – פעילות`}));

  const labels = Object.entries(s.labels).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({label, value}));
  add(chartCard("מה עשה – פירוט", (pl) => hbars(pl, labels), {columns: [{key: "label", label: "פעולה"}, {key: "value", label: "כמות", num: true}], rows: labels}));

  const councils = Object.entries(s.councils).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({label, value}));
  add(chartCard("לפי מועצה", (pl) => hbars(pl, councils.slice(0, 15)), {columns: [{key: "label", label: "מועצה"}, {key: "value", label: "פעולות", num: true}], rows: councils}));

  const hours = [...Array(17).keys()].map((h) => h + 6);
  const g7 = Array.from({length: 7}, () => Array(24).fill(0));
  for (const e of s.events) if (IN_TOTAL.has(e.cat)) g7[weekday(e.at)][ilParts(e.at).h] += e.n;
  add(chartCard("מתי עובד – יום ושעה", (pl) => heatmap(pl, g7.map((row) => hours.map((h) => row[h])), DAY_NAMES, hours.map(String)), {
    columns: [{key: "d", label: "יום"}, ...hours.map((h) => ({key: "h" + h, label: `${h}:00`, num: true}))],
    rows: g7.map((row, i) => ({d: DAY_NAMES[i], ...Object.fromEntries(hours.map((h) => ["h" + h, row[h]]))}))}));

  const mk = document.createElement("section");
  mk.className = "card wide";
  mk.innerHTML = `<header><div><h3>המקוואות שטיפל בהם</h3><p class="sub">לחיצה – כרטיס המקווה</p></div></header>`;
  mk.appendChild(dataTable({columns: [
    {key: "name", label: "מקווה"}, {key: "city", label: "יישוב"}, {key: "council", label: "מועצה"},
    {key: "count", label: "פעולות", num: true}, {key: "labels", label: "מה נעשה", get: (m) => m.labels.join(", ")}, {key: "lastAt", label: "אחרון"},
  ], rows: s.mikvaot}, {onRow: (m) => m.id && ctx.openMikveh(m.id), exportName: `${w.name} – מקוואות`, sortKey: "lastAt"}));
  grid.appendChild(mk);

  const log = document.createElement("section");
  log.className = "card wide";
  log.innerHTML = `<header><div><h3>יומן פעולות מלא</h3><p class="sub">כל רשומה מהאפליקציה, כולל הודעות בדיונים</p></div></header>`;
  log.appendChild(dataTable({columns: [
    {key: "at", label: "מתי"}, {key: "cat", label: "קטגוריה", get: (e) => CAT_LABEL[e.cat], html: (e) => `<span class="dot-i" style="background:${CAT_COLOR[e.cat]}"></span>${esc(CAT_LABEL[e.cat])}`},
    {key: "label", label: "פעולה"}, {key: "n", label: "כמות", num: true}, {key: "mikveh", label: "מקווה"}, {key: "city", label: "יישוב"},
    {key: "council", label: "מועצה"}, {key: "detail", label: "פרטים"}, {key: "source", label: "מקור"},
  ], rows: s.events}, {onRow: (e) => e.mikvehId && ctx.openMikveh(e.mikvehId), exportName: `${w.name} – יומן ${r.label}`, sortKey: "at"}));
  grid.appendChild(log);
}
