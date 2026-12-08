/** הלוח החי: מדדים, גרפים ופיד פעילות – הכול מתעדכן ברגע שמשהו משתנה באפליקציה. */
import {aggregate, dailySeries, groupBy, totalOf, catSum, activeCount, change, mikvaotStats, CERT_LABEL, inRange,
  DAY_NAMES, IN_TOTAL, ilParts, weekday, fmtDay} from "../model.js";
import {hbars, stacked, lines, heatmap, meter, legend, STATUS_COLOR, PALETTE} from "../charts.js";
import {filterBar, selectPref, kpi, chartCard, currentRange, prefs, esc, $, $$, num} from "../ui.js";
import {GROUPS, placeFilter, bucketRows, feedItem, CAT_LABEL} from "./common.js";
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

  host.innerHTML = `<div class="page-title"><h2>לוח חי</h2><span class="sub">כל הפעילות מהאפליקציה – ${esc(r.label)}</span></div>`;
  host.appendChild(filterBar(() => draw(), selectPref("region", "אזור", Object.values(REGION)) + selectPref("council", "מועצה", councils)));

  const tot = totalOf(stats), ptot = totalOf(prev);
  const series = (k) => daily.map((d) => (k ? d[k] : d.total));
  const staffCount = state.users.filter((u) => u.active !== false && u.role !== "contractor").length;
  const k = document.createElement("div");
  k.className = "kpis";
  k.innerHTML = [
    kpi({label: "סה\"כ פעולות בשטח", value: tot, ch: change(tot, ptot), series: series(), color: PALETTE[0], note: `מול ${num(ptot)}`}),
    kpi({label: "ביקורים", value: catSum(stats, "visit"), ch: change(catSum(stats, "visit"), catSum(prev, "visit")), series: series("visit"), color: PALETTE[0],
      note: `${num(catSum(stats, "supervision"))} מהם פיקוח`}),
    kpi({label: "חידושי תעודה", value: catSum(stats, "renewal"), ch: change(catSum(stats, "renewal"), catSum(prev, "renewal")), series: series("renewal"), color: PALETTE[1]}),
    kpi({label: "תקלות שטופלו", value: catSum(stats, "fix"), ch: change(catSum(stats, "fix"), catSum(prev, "fix")), series: series("fix"), color: PALETTE[4],
      note: `${num(catSum(stats, "issue"))} דווחו`}),
    kpi({label: "החלפה / זריעה לאוצר", value: catSum(stats, "replace") + catSum(stats, "zria"),
      ch: change(catSum(stats, "replace") + catSum(stats, "zria"), catSum(prev, "replace") + catSum(prev, "zria")), color: PALETTE[2]}),
    kpi({label: "אישורי שלבי פיקוח (רבנים)", value: catSum(stats, "approval"), ch: change(catSum(stats, "approval"), catSum(prev, "approval")), color: PALETTE[6]}),
    kpi({label: "פעילים בשטח", value: activeCount(stats), ch: change(activeCount(stats), activeCount(prev)), note: `מתוך ${num(staffCount)} אנשי צוות`, onClick: "#/workers"}),
    kpi({label: "תקלות פתוחות עכשיו", value: ms.openIssues, note: `ב-${num(ms.withIssues)} מקוואות`, status: ms.openIssues ? "warn" : "ok", onClick: "#/mikvaot/issues"}),
    kpi({label: "תעודות שפג תוקפן", value: ms.cert.expired, note: `${num(ms.cert.expiring)} יפוגו תוך 30 יום`, status: ms.cert.expired ? "bad" : "ok", onClick: "#/mikvaot/cert"}),
    kpi({label: "אוצרות להחלפה", value: ms.replace, note: `${num(ms.urgentReplace)} מקוואות דחוף`, status: ms.urgentReplace ? "bad" : ms.replace ? "warn" : "ok", onClick: "#/mikvaot/replace"}),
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
  const xs = Array.from({length: n}, (_, i) => (daily[i] ? daily[i].key.slice(8) + "/" + daily[i].key.slice(5, 7) : `+${i + 1}`));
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

  // 9. פיד חי
  const feedCard = document.createElement("section");
  feedCard.className = "card";
  const latest = model.events.filter((e) => e.cat !== "supervision" && e.cat !== "followup" && pf(e)).sort((a, b) => b.at - a.at).slice(0, 60);
  feedCard.innerHTML = `<header><div><h3>פעילות אחרונה</h3><p class="sub">מתעדכן ברגע שמשהו נרשם באפליקציה</p></div></header>
    <ul class="feed">${latest.map((e) => { const id = `${e.w}|${e.cat}|${+e.at}|${e.mikvehId}`; const isNew = !firstFeed && !seen.has(id); seen.add(id);
      return feedItem(e, model.workers.get(e.w), isNew); }).join("")}</ul>`;
  firstFeed = false;
  feedCard.addEventListener("click", (e) => { const a = e.target.closest("[data-mk]"); if (a) { e.preventDefault(); ctx.openMikveh(a.dataset.mk); } });
  grid.appendChild(feedCard);
  if (isUpdate) scrollTo(0, y);
}

function topLabels(s) {
  return Object.entries(s.labels).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([l, n]) => `${l}: ${n}`).join(" · ");
}
const VISIT_AGE = {month: "בחודש האחרון", quarter: "1–3 חודשים", year: "3–12 חודשים", older: "יותר משנה", never: "אין ביקור"};
