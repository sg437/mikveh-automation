/** דוחות וייצוא: כל נתוני האפליקציה לאקסל – לפי טווח זמן, בלשונית לכל נושא, או הכול בקובץ אחד. */
import {aggregate, dailySeries, groupBy, CATEGORIES, CAT_LABEL, inRange, checksText, itemLabel, migrateVisit, certStatus, CERT_LABEL, fmtDay} from "../model.js";
import {filterBar, currentRange, exportXlsx, esc, num, $} from "../ui.js";
import {placeFilter} from "./common.js";
import {columns as mikvehColumns} from "./mikvaot.js";
import {TASK_KIND, URGENCY, APPROVAL, ROLE, REGION, describeAction} from "../labels.js";

let host, ctx;
export function mount(el, c) { host = el; ctx = c; draw(); }
export function update() {}

function sheets() {
  const {state} = ctx;
  const model = ctx.model();
  const r = currentRange();
  const pf = placeFilter();
  const mk = new Map(state.mikvaot.map((m) => [m.id, m]));
  const mname = (id, fallback = "") => (mk.get(id) || {}).name || fallback;
  const mcity = (id) => (mk.get(id) || {}).city || "";
  const mcouncil = (id) => (mk.get(id) || {}).councilName || "";
  const stats = aggregate(model, r, pf);
  const prev = new Map(aggregate(model, r.prev, pf).map((s) => [s.key, s]));
  const at = (v) => (v instanceof Date ? v : typeof v === "number" ? new Date(v) : null);
  const S = {
    workers: {name: "סיכום עובדים", columns: [
      {key: "name", label: "שם"}, {key: "roleLabel", label: "תפקיד"}, {key: "total", label: "סה\"כ פעולות"},
      {key: "prev", label: "תקופה קודמת", get: (s) => (prev.get(s.key) || {}).total || 0},
      ...CATEGORIES.map(([k, l]) => ({key: k, label: l, get: (s) => s.counts[k]})),
      {key: "nm", label: "מקוואות שונים", get: (s) => s.mikvaot.length},
      {key: "councils", label: "מועצות", get: (s) => Object.entries(s.councils).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} (${n})`).join(", ")},
      {key: "firstAt", label: "פעולה ראשונה"}, {key: "lastAt", label: "פעולה אחרונה"}, {key: "lastSeenAt", label: "נראה באפליקציה"},
    ], rows: stats},
    events: {name: "יומן פעולות", columns: [
      {key: "at", label: "תאריך ושעה"}, {key: "who", label: "עובד", get: (e) => (model.workers.get(e.w) || {}).name},
      {key: "role", label: "תפקיד", get: (e) => (model.workers.get(e.w) || {}).roleLabel}, {key: "cat", label: "קטגוריה", get: (e) => CAT_LABEL[e.cat]},
      {key: "label", label: "פעולה"}, {key: "n", label: "כמות"}, {key: "mikveh", label: "מקווה"}, {key: "city", label: "יישוב"},
      {key: "council", label: "מועצה"}, {key: "region", label: "אזור"}, {key: "detail", label: "פרטים"}, {key: "source", label: "מקור"},
    ], rows: model.events.filter((e) => inRange(e.at, r) && pf(e)).sort((a, b) => a.at - b.at)},
    daily: {name: "לפי יום", columns: [{key: "key", label: "יום"}, {key: "total", label: "סה\"כ"}, ...CATEGORIES.filter((c) => c[2]).map(([k, l]) => ({key: k, label: l}))],
      rows: dailySeries(model, r, pf)},
    councils: {name: "לפי מועצה", columns: [{key: "key", label: "מועצה"}, {key: "total", label: "סה\"כ"}, ...CATEGORIES.filter((c) => c[2]).map(([k, l]) => ({key: k, label: l})),
      {key: "workers", label: "עובדים"}], rows: groupBy(model, r, "council", pf)},
    visits: {name: "ביקורים", columns: [
      {key: "visitDate", label: "תאריך"}, {key: "mk", label: "מקווה", get: (v) => mname(v.mikvehId)}, {key: "city", label: "יישוב", get: (v) => mcity(v.mikvehId)},
      {key: "council", label: "מועצה", get: (v) => mcouncil(v.mikvehId)}, {key: "workerName", label: "עובד"}, {key: "type", label: "סוג"},
      {key: "summary", label: "סיכום"}, {key: "checks", label: "בדיקות", get: checksText},
      {key: "issues", label: "תקלות", get: (v) => (v.issues || []).map((i) => i.text + ((i.fixes || []).length ? ` [טופל: ${i.fixes.map((f) => `${f.text} – ${f.byName}`).join("; ")}]` : "")).join(" | ")},
      {key: "fu", label: "נדרש המשך טיפול", get: (v) => ((v.issues || []).some((i) => i.followUp) ? "כן" : "")},
      {key: "replacedItems", label: "הוחלף", get: (v) => (v.replacedItems || []).map(itemLabel).join(", ")},
      {key: "zriaOtzarot", label: "זריעה", get: (v) => (v.zriaOtzarot || []).map(itemLabel).join(", ")},
      {key: "photos", label: "תמונות", get: (v) => (v.photoUrls || []).length}, {key: "hist", label: "היסטוריה (יובא)", get: (v) => (String(v.id).startsWith("auto-") ? "כן" : "")},
    ], rows: state.visits.filter((v) => inRange(v.visitDate, r)).map(migrateVisit).sort((a, b) => a.visitDate - b.visitDate)},
    renewals: {name: "חידושי תעודה", columns: [
      {key: "at", label: "תאריך", get: (x) => at(x.at)}, {key: "mk", label: "מקווה", get: (x) => mname(x.mikvehId, x.mikvehName)}, {key: "city", label: "יישוב", get: (x) => x.city || mcity(x.mikvehId)},
      {key: "byName", label: "חודש ע\"י"}, {key: "expiry", label: "תוקף חדש", get: (x) => at(x.expiry)}, {key: "distanceM", label: "מרחק מהמקווה (מ')", get: (x) => (x.distanceM != null ? Math.round(x.distanceM) : "")},
      {key: "lat", label: "קו רוחב"}, {key: "lng", label: "קו אורך"},
      {key: "checks", label: "בדיקות", get: (x) => [...(x.otzarot || []).map((o) => `${o.name || o.type}: ${o.state}`), ...(x.reservoirs || []).map((o) => `${o.name}: ${o.level}`)].join(", ")},
      {key: "info", label: "פרטים"},
    ], rows: state.renewals.filter((x) => inRange(at(x.at), r)).sort((a, b) => a.at - b.at)},
    tasks: {name: "משימות", columns: [
      {key: "createdAt", label: "נוצרה"}, {key: "mikvehName", label: "מקווה"}, {key: "city", label: "יישוב"}, {key: "kind", label: "סוג", get: (t) => TASK_KIND[t.kind] || t.kind},
      {key: "reason", label: "סיבה"}, {key: "assigneeName", label: "לביצוע"}, {key: "assignedByName", label: "שובץ ע\"י"}, {key: "urgency", label: "דחיפות", get: (t) => URGENCY[t.urgency] || ""},
      {key: "status", label: "מצב", get: (t) => (t.status === "done" ? "בוצעה" : "פתוחה")}, {key: "doneAt", label: "בוצעה ב"}, {key: "doneByName", label: "בוצעה ע\"י"}, {key: "doneNote", label: "הערה"},
    ], rows: state.tasks.filter((t) => inRange(t.createdAt, r) || inRange(t.doneAt, r))},
    issues: {name: "תקלות פתוחות", columns: [
      {key: "mk", label: "מקווה"}, {key: "city", label: "יישוב"}, {key: "council", label: "מועצה"}, {key: "title", label: "תקלה"},
      {key: "urgency", label: "דחיפות", get: (i) => URGENCY[i.urgency] || ""}, {key: "at", label: "דווחה", get: (i) => at(i.at)}, {key: "fixNote", label: "טיפול אחרון"}, {key: "fixBy", label: "ע\"י"},
    ], rows: state.mikvaot.flatMap((m) => (m.openIssueItems || []).map((i) => ({...i, mk: m.name, city: m.city, council: m.councilName})))},
    replace: {name: "אוצרות להחלפה", columns: [
      {key: "mk", label: "מקווה"}, {key: "city", label: "יישוב"}, {key: "label", label: "אוצר", get: (x) => x.label || itemLabel(x.key)},
      {key: "urgent", label: "דחוף", get: (x) => (x.urgent ? "כן" : "")}, {key: "reason", label: "סיבה"}, {key: "by", label: "סומן ע\"י"}, {key: "at", label: "מתי", get: (x) => at(x.at)},
    ], rows: state.mikvaot.flatMap((m) => (m.replaceItems || []).map((x) => ({...x, mk: m.name, city: m.city})))},
    approvals: {name: "שלבי פיקוח", columns: [
      {key: "doneAt", label: "אושר ב"}, {key: "mk", label: "מקווה"}, {key: "city", label: "יישוב"}, {key: "action", label: "שלב"}, {key: "doneBy", label: "אושר ע\"י"}, {key: "note", label: "הערה"},
    ], rows: state.mikvaot.flatMap((m) => Object.entries(m.checklist || {}).filter(([, c]) => c && c.done && inRange(c.doneAt, r))
      .map(([id, c]) => ({...c, mk: m.name, city: m.city, action: describeAction(id)})))},
    requests: {name: "בקשות אישור", columns: [
      {key: "requestedAt", label: "הוגשה"}, {key: "mk", label: "מקווה", get: (a) => mname(a.mikvehId, a.mikvehName)}, {key: "action", label: "שלב", get: (a) => describeAction(a.actionId || a.id)},
      {key: "requestedByName", label: "הגיש"}, {key: "requestNote", label: "הערת המגיש"}, {key: "status", label: "מצב", get: (a) => APPROVAL[a.status] || a.status},
      {key: "decidedByName", label: "החליט"}, {key: "decidedAt", label: "מתי"}, {key: "decisionNote", label: "הערה"},
    ], rows: state.approvals},
    chat: {name: "דיונים", columns: [
      {key: "createdAt", label: "מתי"}, {key: "senderName", label: "שולח"}, {key: "mikvehName", label: "מקווה"}, {key: "text", label: "הודעה"}, {key: "imageUrl", label: "תמונה"},
    ], rows: state.chat.filter((c) => inRange(c.createdAt, r)).slice().reverse()},
    users: {name: "אנשי צוות", columns: [
      {key: "name", label: "שם"}, {key: "role", label: "תפקיד", get: (u) => ROLE[u.role] || u.role}, {key: "active", label: "פעיל", get: (u) => (u.active !== false ? "כן" : "לא")},
      {key: "lastSeenAt", label: "נראה באפליקציה"},
    ], rows: state.users},
    mikvaot: {name: "מאגר המקוואות", ...{columns: mikvehColumns(state).full, rows: state.mikvaot}},
  };
  return {S, r};
}

const GROUPS = [
  ["פעילות בטווח הזמן", [["workers", "סיכום לכל עובד ורב"], ["events", "יומן פעולות מלא"], ["daily", "פעילות לפי יום"], ["councils", "פעילות לפי מועצה"],
    ["visits", "דוחות ביקור"], ["renewals", "חידושי תעודה (כולל מיקום)"], ["tasks", "משימות"], ["approvals", "אישורי שלבי פיקוח"], ["chat", "הודעות בדיונים"]]],
  ["מצב נוכחי (לא תלוי בטווח)", [["mikvaot", "מאגר המקוואות – כל השדות"], ["issues", "תקלות פתוחות"], ["replace", "אוצרות להחלפה"], ["requests", "בקשות אישור"], ["users", "אנשי צוות"]]],
];

function draw() {
  const {S, r} = sheets();
  host.innerHTML = `<div class="page-title"><h2>דוחות וייצוא</h2><span class="sub">כל הנתונים מהאפליקציה לאקסל – ${esc(r.label)}</span></div>`;
  host.appendChild(filterBar(draw));
  const grid = document.createElement("div");
  grid.className = "grid";
  grid.innerHTML = GROUPS.map(([title, items]) => `<section class="card"><header><h3>${esc(title)}</h3></header>
    <ul class="exp">${items.map(([k, l]) => `<li><label><input type="checkbox" data-k="${k}" checked> ${esc(l)}</label><span>${num(S[k].rows.length)} שורות</span>
      <button type="button" class="ghost" data-one="${k}">⬇</button></li>`).join("")}</ul></section>`).join("")
    + `<section class="card"><header><h3>קובץ אחד</h3></header><p>כל מה שמסומן – בקובץ אקסל אחד, לשונית לכל נושא, מימין לשמאל ועם סינון בכותרות.</p>
      <button type="button" class="primary" data-all>⬇ הורדת הקובץ</button>
      <p class="sub" style="margin-top:14px">דיווחי הוואטסאפ ממשיכים בינתיים להגיע לתוכנה הקיימת (<a href="../">המערכת הקיימת</a>), ולא נכללים כאן.</p></section>`;
  host.appendChild(grid);
  grid.addEventListener("click", (e) => {
    const one = e.target.closest("[data-one]");
    const {S: s, r: rr} = sheets();
    if (one) return exportXlsx(`${s[one.dataset.one].name} – ${rr.label}`, [s[one.dataset.one]]);
    if (e.target.closest("[data-all]")) {
      const keys = [...grid.querySelectorAll("input[data-k]:checked")].map((i) => i.dataset.k);
      if (keys.length) exportXlsx(`מרכז הנתונים – ${rr.label}`, keys.map((k) => s[k]));
    }
  });
}
