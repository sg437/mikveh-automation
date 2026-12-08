/** הלוח החי: מדדים, גרפים ופיד פעילות – הכול מתעדכן ברגע שמשהו משתנה באפליקציה. */
import {aggregate, dailySeries, groupBy, totalOf, catSum, activeCount, change, mikvaotStats, CERT_LABEL, inRange,
  DAY_NAMES, IN_TOTAL, ilParts, weekday, fmtDay, fmtHeb, fmtHebShort, fmtHebMonth, range, certStatus, listedAsActive, hebParts, gem} from "../model.js";
import {hbars, stacked, lines, heatmap, meter, legend, STATUS_COLOR, PALETTE} from "../charts.js";
import {filterBar, selectPref, kpi, chartCard, currentRange, prefs, esc, $, $$, num, icon, ago} from "../ui.js";
import {GROUPS, placeFilter, bucketRows, feedItem, CAT_LABEL, CAT_COLOR} from "./common.js";
import {REGION} from "../labels.js";

let host, ctx, cards = [], seen = new Set(), firstFeed = true;

export function mount(el, c) { host = el; ctx = c; seen = new Set(); firstFeed = true; draw(); }
export function update() { draw(true); }
export function unmount() { cards = []; }

function draw(isUpdate = false) {
  const {state} = ctx;
  const y = scrollY;
  const model = ctx.model();
  const r = currentRange();
  const pf = placeFilter();
  const stats = aggregate(model, r, pf);
  const prev = aggregate(model, r.prev, pf);
  const daily = dailySeries(model, r, pf);
  const prevDaily = dailySeries(model, r.prev, pf);
  const ms = mikvaotStats(state.mikvaot.filter((m) => (!prefs.region || REGION[m.region] === prefs.region) && (!prefs.council || m.councilName === prefs.council)));
  const councils = [...new Set(state.mikvaot.map((m) => m.councilName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he"));

  host.innerHTML = "";
  host.appendChild(overview(model, ms));
  host.insertAdjacentHTML("beforeend", `<div class="section-title"><h2>ניתוח לפי תקופה</h2><span>${esc(r.label)} · הכול מתעדכן בזמן אמת</span></div>`);
  host.appendChild(filterBar(() => draw(), selectPref("region", "אזור", Object.values(REGION)) + selectPref("council", "מועצה", councils)));

  const tot = totalOf(stats), ptot = totalOf(prev);
  const series = (k) => daily.map((d) => (k ? d[k] : d.total));
  const staffCount = state.users.filter((u) => u.active !== false && u.role !== "contractor").length;
  const k = document.createElement("div");
  k.className = "kpis";
  k.innerHTML = [
    kpi({ic: "total", label: "סה\"כ פעולות בשטח", value: tot, ch: change(tot, ptot), series: series(), color: PALETTE[0], note: `מול ${num(ptot)}`}),
    kpi({ic: "visit", label: "ביקורים", value: catSum(stats, "visit"), ch: change(catSum(stats, "visit"), catSum(prev, "visit")), series: series("visit"), color: PALETTE[0],
      note: `${num(catSum(stats, "supervision"))} מהם פיקוח`}),
    kpi({ic: "renewal", label: "חידושי תעודה", value: catSum(stats, "renewal"), ch: change(catSum(stats, "renewal"), catSum(prev, "renewal")), series: series("renewal"), color: PALETTE[1]}),
    kpi({ic: "fix", label: "תקלות שטופלו", value: catSum(stats, "fix"), ch: change(catSum(stats, "fix"), catSum(prev, "fix")), series: series("fix"), color: PALETTE[4],
      note: `${num(catSum(stats, "issue"))} דווחו`}),
    kpi({ic: "otzar", label: "החלפה / זריעה לאוצר", value: catSum(stats, "replace") + catSum(stats, "zria"),
      ch: change(catSum(stats, "replace") + catSum(stats, "zria"), catSum(prev, "replace") + catSum(prev, "zria")), color: PALETTE[2]}),
    kpi({ic: "approval", label: "אישורי שלבי פיקוח (רבנים)", value: catSum(stats, "approval"), ch: change(catSum(stats, "approval"), catSum(prev, "approval")), color: PALETTE[6]}),
    kpi({ic: "people", color: "#6E3369", label: "פעילים בשטח", value: activeCount(stats), ch: change(activeCount(stats), activeCount(prev)), note: `מתוך ${num(staffCount)} אנשי צוות`, onClick: "#/workers"}),
  ].join("");
  k.addEventListener("click", (e) => { const t = e.target.closest("[data-go]"); if (t) ctx.go(t.dataset.go); });
  host.appendChild(k);

  const grid = document.createElement("div");
  grid.className = "grid";
  host.appendChild(grid);
  cards = [];
  const add = (c) => { grid.appendChild(c); cards.push(c); c._draw(); return c; };

  // 1. פעילות לאורך זמן לפי סוג
  const {rows, unit} = bucketRows(daily, r);
  add(chartCard("פעילות לאורך זמן, לפי סוג", (p) => stacked(p, rows, GROUPS), {
    columns: [{key: "tipLabel", label: unit === "day" ? "יום" : unit === "week" ? "שבוע" : "חודש"}, ...GROUPS.map((g) => ({key: g.key, label: g.label, num: true})), {key: "total", label: "סה\"כ", num: true}],
    rows}, {wide: true, sub: unit === "day" ? "לפי יום" : unit === "week" ? "לפי שבוע" : "לפי חודש", legendHtml: legend(GROUPS)}));

  // 2. השוואה מצטברת לתקופה הקודמת
  const cum = (arr) => { let s = 0; return arr.map((d) => (s += d.total)); };
  const n = Math.max(daily.length, prevDaily.length);
  const nowIdx = daily.length;
  const cur = cum(daily), pre = cum(prevDaily);
  const xs = Array.from({length: n}, (_, i) => (daily[i] ? fmtHeb(new Date(daily[i].date), false) : `+${i + 1}`));
  add(chartCard(`מצטבר: ${r.label} מול ${r.prevLabel}`, (p) => lines(p, xs, [
    {label: r.label, values: Array.from({length: n}, (_, i) => (i < nowIdx ? cur[i] : null)), color: PALETTE[0]},
    {label: r.prevLabel, values: Array.from({length: n}, (_, i) => pre[i] ?? null), color: "#8593a3", dash: true},
  ], {tipLabels: Array.from({length: n}, (_, i) => `יום ${i + 1} בתקופה`)}), {
    columns: [{key: "i", label: "יום בתקופה", num: true}, {key: "c", label: r.label, num: true}, {key: "p", label: r.prevLabel, num: true}],
    rows: Array.from({length: n}, (_, i) => ({i: i + 1, c: i < nowIdx ? cur[i] : null, p: pre[i] ?? null}))},
  {legendHtml: legend([{label: r.label, color: PALETTE[0]}, {label: r.prevLabel, color: "#8593a3", dash: true}]),
    sub: `${num(tot)} מול ${num(ptot)} – ${change(tot, ptot).text || "ללא שינוי"}`}));

  // 3. עובדים מובילים
  const top = stats.filter((s) => s.total > 0 && s.role !== "rabbi").slice(0, 12);
  add(chartCard("עובדים – סה\"כ פעולות", (p) => hbars(p, top.map((s) => ({label: s.name, value: s.total, id: s.key,
    sub: topLabels(s)})), {onClick: (d) => ctx.openWorker(d.id)}), {
    columns: [{key: "name", label: "שם"}, {key: "roleLabel", label: "תפקיד"}, {key: "total", label: "סה\"כ", num: true}], rows: top}, {sub: "לחיצה על שם – פירוט מלא"}));

  // 4. פעילות הרבנים
  const rabbis = stats.filter((s) => s.role === "rabbi");
  add(chartCard("פעילות הרבנים", (p) => hbars(p, rabbis.map((s) => ({label: s.name, value: s.total, id: s.key, sub: topLabels(s)})),
    {onClick: (d) => ctx.openWorker(d.id)}), {
    columns: [{key: "name", label: "שם"}, {key: "total", label: "סה\"כ", num: true}, ...["approval", "renewal", "visit", "fix"].map((c) => ({key: c, label: CAT_LABEL[c], get: (s) => s.counts[c], num: true}))],
    rows: rabbis}, {sub: "אישורי שלבי פיקוח, חידושי תעודה, ביקורים וטיפולים"}));

  // 5. לפי מועצה
  const byCouncil = groupBy(model, r, "council", pf).slice(0, 15);
  add(chartCard("לפי מועצה דתית", (p) => hbars(p, byCouncil.map((g) => ({label: g.key, value: g.total, sub: `${g.workers} עובדים`})), {
    onClick: (d) => { prefs.council = d.label === "לא ידוע" ? "" : d.label; draw(); }}), {
    columns: [{key: "key", label: "מועצה"}, {key: "total", label: "סה\"כ", num: true}, {key: "visit", label: "ביקורים", num: true},
      {key: "renewal", label: "חידושים", num: true}, {key: "fix", label: "טיפולים", num: true}, {key: "workers", label: "עובדים", num: true}], rows: byCouncil},
  {sub: "15 המובילות · לחיצה מסננת"}));

  // 6. מצב התעודות
  add(chartCard("מצב תעודות הכשרות", (p) => meter(p, [
    {key: "valid", label: CERT_LABEL.valid, value: ms.cert.valid, color: STATUS_COLOR.good},
    {key: "expiring", label: CERT_LABEL.expiring, value: ms.cert.expiring, color: STATUS_COLOR.warning},
    {key: "expired", label: CERT_LABEL.expired, value: ms.cert.expired, color: STATUS_COLOR.critical},
    {key: "none", label: CERT_LABEL.none, value: ms.cert.none, color: STATUS_COLOR.none},
  ], {onClick: (k2) => ctx.go(`#/mikvaot/cert-${k2}`)}), {columns: [{key: "l", label: "מצב"}, {key: "v", label: "מקוואות", num: true}],
    rows: Object.entries(ms.cert).map(([kk, v]) => ({l: CERT_LABEL[kk], v}))}, {sub: `${num(ms.supervised)} מקוואות פעילים בפיקוח`}));

  // 7. ביקור אחרון
  add(chartCard("מתי היה הביקור האחרון", (p) => meter(p, [
    {key: "month", label: "בחודש האחרון", value: ms.lastVisit.month, color: STATUS_COLOR.good},
    {key: "quarter", label: "1–3 חודשים", value: ms.lastVisit.quarter, color: STATUS_COLOR.warning},
    {key: "year", label: "3–12 חודשים", value: ms.lastVisit.year, color: STATUS_COLOR.serious},
    {key: "older", label: "יותר משנה", value: ms.lastVisit.older, color: STATUS_COLOR.critical},
    {key: "never", label: "אין ביקור", value: ms.lastVisit.never, color: STATUS_COLOR.none},
  ], {onClick: (k2) => ctx.go(`#/mikvaot/visit-${k2}`)}), {columns: [{key: "l", label: "ביקור אחרון"}, {key: "v", label: "מקוואות", num: true}],
    rows: Object.entries(ms.lastVisit).map(([kk, v]) => ({l: VISIT_AGE[kk], v}))}, {sub: "מקוואות פעילים בפיקוח"}));

  // 8. מפת חום
  const grid7 = Array.from({length: 7}, () => Array(24).fill(0));
  for (const e of model.events) if (inRange(e.at, r) && IN_TOTAL.has(e.cat) && pf(e)) grid7[weekday(e.at)][ilParts(e.at).h] += e.n;
  const hours = [...Array(17).keys()].map((h) => h + 6); // 06:00–22:00
  add(chartCard("מתי עובדים – יום ושעה", (p) => heatmap(p, grid7.map((row) => hours.map((h) => row[h])), DAY_NAMES, hours.map((h) => `${h}`)), {
    columns: [{key: "d", label: "יום"}, ...hours.map((h) => ({key: "h" + h, label: `${h}:00`, num: true}))],
    rows: grid7.map((row, i) => ({d: DAY_NAMES[i], ...Object.fromEntries(hours.map((h) => ["h" + h, row[h]]))}))}, {wide: false, sub: "פעולות בשטח, שעון ישראל"}));

  if (isUpdate) scrollTo(0, y);
}

function topLabels(s) {
  return Object.entries(s.labels).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([l, n]) => `${l}: ${n}`).join(" · ");
}
const VISIT_AGE = {month: "בחודש האחרון", quarter: "1–3 חודשים", year: "3–12 חודשים", older: "יותר משנה", never: "אין ביקור"};

// ---------- תמונת מצב (לא תלויה בטווח) ----------

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
function stateCard({c, ic, label, value, sub, ring = null, go = ""}) {
  return `<div class="kpi ${go ? "click" : ""}" style="--c:${c}" ${go ? `data-go="${esc(go)}" tabindex="0"` : ""}>
    <div class="k-top"><span class="k-ic">${icon(ic)}</span>${ring != null ? `<span class="ring" style="margin-inline-start:auto;--p:${ring}" data-p="${ring}" title="${ring}%"></span>` : ""}</div>
    <div class="k-value">${num(value)}</div><div class="k-label">${esc(label)}</div><div class="k-foot">${esc(sub)}</div></div>`;
}

function overview(model, ms) {
  const {state} = ctx;
  const now = new Date();
  const wrap = document.createElement("div");
  const first = (state.me.name || "").split(" ")[0];
  const hm = range("hmonth", now);
  const mStats = aggregate(model, hm);
  const mc = (k) => mStats.reduce((n, s2) => n + s2.counts[k], 0);
  const openTasks = state.tasks.filter((t) => t.status !== "done").length;
  const urgentTasks = state.tasks.filter((t) => t.status !== "done" && t.urgency === 1).length;
  const pending = state.approvals.filter((a) => a.status === "pending").length;
  const recentVisit = ms.lastVisit.month + ms.lastVisit.quarter;
  const validish = ms.cert.valid + ms.cert.expiring;
  const chatToday = state.chat.filter((c) => c.createdAt && now - c.createdAt < 86400e3).length;
  const soon = state.mikvaot.filter((m) => listedAsActive(m) && m.supervised !== false && m.certificateExpiry instanceof Date
      && m.certificateExpiry - now < 45 * 86400e3 && m.certificateExpiry - now > -30 * 86400e3)
    .sort((a, b) => a.certificateExpiry - b.certificateExpiry);
  const latest = model.events.filter((e) => e.cat !== "supervision" && e.cat !== "followup").sort((a, b) => b.at - a.at).slice(0, 9);
  wrap.innerHTML = `
    <div class="hello"><div><h2>טהרת המשפחה · <b>מרכז הנתונים</b></h2>
      <p>שלום ${esc(first)}. תמונת מצב חיה של כל המקוואות – ישירות מהאפליקציה.</p></div>
      <div class="datepill">היום <b>${esc(fmtHebShort(now))}</b> · ${esc(fmtDay(now).replace(/\//g, "."))}</div></div>
    <div class="kpis">
      ${stateCard({c: "#123C5A", ic: "build", label: "מקוואות בפיקוח", value: ms.supervised, sub: `מתוך ${num(ms.total)} מקוואות במאגר`, ring: pct(ms.supervised, ms.total), go: "#/mikvaot/active"})}
      ${stateCard({c: "#B7791F", ic: "cert", label: "עם תעודת כשרות בתוקף", value: validish, sub: `${num(ms.cert.expired)} פג תוקף · ${num(ms.cert.expiring)} פוגות בקרוב`, ring: pct(validish, ms.supervised), go: "#/mikvaot/cert-expired"})}
      ${stateCard({c: "#2E7D46", ic: "visit", label: "ביקור ב-3 החודשים האחרונים", value: recentVisit, sub: `${num(ms.lastVisit.never + ms.lastVisit.older + ms.lastVisit.year)} מקוואות בלי ביקור מעל 3 חודשים`, ring: pct(recentVisit, ms.supervised), go: "#/mikvaot/visit-old"})}
      ${stateCard({c: "#1F5F8B", ic: "otzar", label: "אוצרות להחלפה", value: ms.replace, sub: `${num(ms.urgentReplace)} מקוואות דחוף`, go: "#/mikvaot/replace"})}
      ${stateCard({c: "#6E3369", ic: "renewal", label: `חידושי תעודה ב${hm.label}`, value: mc("renewal"), sub: `${num(mc("visit"))} ביקורים · ${num(mc("fix"))} טיפולים`, go: "#/reports"})}
      ${stateCard({c: "#C0392B", ic: "alert", label: "תקלות פתוחות", value: ms.openIssues, sub: `ב-${num(ms.withIssues)} מקוואות`, go: "#/mikvaot/issues"})}
    </div>
    <div class="quick">
      <a href="#/mikvaot/cert-expired" style="--c:#B7791F">${icon("cert")}תעודות לחידוש<span class="n bad">${num(ms.cert.expired + ms.cert.expiring)}</span></a>
      <a href="#/mikvaot/issues" style="--c:#C0392B">${icon("alert")}תקלות פתוחות<span class="n warn">${num(ms.openIssues)}</span></a>
      <a href="#/mikvaot/replace" style="--c:#1F5F8B">${icon("otzar")}אוצרות להחלפה<span class="n">${num(ms.replace)}</span></a>
      <a href="#/reports" style="--c:#2E7D46">${icon("task")}משימות פתוחות<span class="n ${urgentTasks ? "warn" : ""}">${num(openTasks)}</span></a>
      <a href="#/mikvaot/project" style="--c:#6E3369">${icon("build")}בבנייה / בשיפוץ<span class="n">${num(ms.construction + ms.renovation)}</span>${pending ? `<span class="n warn" title="בקשות אישור ממתינות">${num(pending)} ממתינות</span>` : ""}</a>
      <a href="#/chat" style="--c:#123C5A">${icon("chat")}דיונים<span class="n">${num(chatToday)} היום</span></a>
    </div>
    <div class="lists">
      <section class="card"><header><h3>פעילות אחרונה</h3></header>
        <ul class="rows">${latest.map((e) => { const w = model.workers.get(e.w) || {};
          return `<li style="--c:${CAT_COLOR[e.cat] || "#1F5F8B"}">${icon(CAT_ICON[e.cat] || "visit")}<div class="t"><b>${esc(e.mikveh || w.name || "")}</b> · ${esc(e.label)}
            <small>${esc(w.name || "")}${e.detail ? " · " + esc(e.detail.slice(0, 70)) : ""}</small></div><span class="d" title="${esc(fmtDay(e.at))}">${esc(fmtHebShort(e.at))}<br>${esc(ago(e.at))}</span></li>`; }).join("") || `<li class="empty">אין פעילות</li>`}</ul>
        <a class="linkbtn" href="#/workers">לכל הפעילות לפי עובד</a></section>
      <section class="card"><header><h3>תעודות שפגות ב-45 הימים הקרובים</h3></header>
        <ul class="rows">${soon.slice(0, 9).map((m) => `<li style="--c:${m.certificateExpiry < now ? "#C0392B" : "#B7791F"}">${icon("cert")}
          <div class="t"><a href="#" data-mk="${esc(m.id)}"><b>${esc(m.name)}</b></a> · ${esc(m.councilName || m.city || "")}
          <small>${m.certificateExpiry < now ? "פג" : "יפוג"} ב-${esc(fmtHebShort(m.certificateExpiry))} · ${esc(fmtDay(m.certificateExpiry))}</small></div>
          <span class="badge ${m.certificateExpiry < now ? "bad" : "warn"}">${m.certificateExpiry < now ? "פג" : "בקרוב"}</span></li>`).join("") || `<li class="empty">אין</li>`}</ul>
        ${soon.length > 9 ? `<a class="linkbtn" href="#/mikvaot/cert-expiring">לכל ${num(soon.length)} התעודות</a>` : ""}</section>
      <section class="card"><header><h3>החודש – ${esc(hm.label)}</h3></header>
        <ul class="rows">${[["renewal", "קיבלו תעודה"], ["replace", "החלפת אוצרות"], ["zria", "זריעה לאוצר"], ["fix", "תקלות שטופלו"], ["visit", "ביקורים"],
          ["supervision", "ביקורי פיקוח"], ["task", "משימות שבוצעו"], ["approval", "אישורי שלבי פיקוח"]].map(([k, l]) =>
          `<li style="--c:${CAT_COLOR[k]}">${icon(CAT_ICON[k])}<div class="t">${l}</div><span class="v">${num(mc(k))}</span></li>`).join("")}
          <li><div class="t"><b>סה"כ פעולות</b></div><span class="v">${num(mStats.reduce((n, s2) => n + s2.total, 0))}</span></li></ul>
        <a class="linkbtn" href="#/reports">לדוח המלא לאקסל</a></section>
    </div>`;
  wrap.addEventListener("click", (e) => {
    const t = e.target.closest("[data-go]"); if (t) return ctx.go(t.dataset.go);
    const a = e.target.closest("[data-mk]"); if (a) { e.preventDefault(); ctx.openMikveh(a.dataset.mk); }
  });
  return wrap;
}
const CAT_ICON = {visit: "visit", supervision: "visit", renewal: "renewal", replace: "otzar", zria: "otzar", fix: "fix", issue: "alert",
  task: "task", plug: "otzar", approval: "approval", followup: "alert", chat: "chat"};
