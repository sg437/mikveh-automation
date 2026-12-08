/**
 * הלוגיקה של מרכז הנתונים – פונקציות טהורות (בלי מסך ובלי רשת), כדי שאפשר לבדוק אותן (tools/live-model-test.mjs).
 *
 * המקור היחיד הוא מסד הנתונים של האפליקציה (Firestore, mikvaot-taharat). כל מסמך מגיע כאן כאובייקט רגיל
 * שבו כל חותמת זמן כבר הומרה ל-Date (ראו data.js), ומזהה המסמך בשדה id.
 */
import {ROLE, REGION, STATUS, CHECKS, OTZAR_STATE, describeAction} from "./labels.js";

export const TZ = "Asia/Jerusalem";
const DAY = 86400e3;

// ---------- זמנים (שעון ישראל) ----------

const fmtParts = new Intl.DateTimeFormat("en-GB", {timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"});
export function ilParts(d) {
  const p = Object.fromEntries(fmtParts.formatToParts(d).map((x) => [x.type, x.value]));
  return {y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second};
}
/** חצות בשעון ישראל של היום שבו [date]. */
export function dayStart(date) {
  const p = ilParts(date);
  const guess = Date.UTC(p.y, p.m - 1, p.d);
  const q = ilParts(new Date(guess));
  return new Date(guess - (Date.UTC(q.y, q.m - 1, q.d, q.h, q.mi, q.s) - guess));
}
export const addDays = (d, n) => dayStart(new Date(d.getTime() + n * DAY + 12 * 3600e3));
export const weekday = (d) => { const p = ilParts(d); return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); };
const pad = (n) => String(n).padStart(2, "0");
export const fmtDay = (d) => { if (!d) return ""; const p = ilParts(d); return `${pad(p.d)}/${pad(p.m)}/${p.y}`; };
export const fmtTime = (d) => { if (!d) return ""; const p = ilParts(d); return `${pad(p.h)}:${pad(p.mi)}`; };
export const fmtDateTime = (d) => (d ? `${fmtDay(d)} ${fmtTime(d)}` : "");
export const dayKey = (d) => { const p = ilParts(d); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
export const DAY_NAMES = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];


// ---------- לוח עברי ----------

const hebFmt = new Intl.DateTimeFormat("en-u-ca-hebrew", {timeZone: TZ, year: "numeric", month: "long", day: "numeric"});
const hebMonthFmt = new Intl.DateTimeFormat("he-u-ca-hebrew", {timeZone: TZ, month: "long"});
/** {y: 5787, m: "Kislev" (מפתח קבוע), name: "כסלו", d: 28} – לפי שעון ישראל. */
export function hebParts(date) {
  const at = new Date(dayStart(date).getTime() + 12 * 3600e3); // אמצע היום, שלא ניפול על גבול
  const p = Object.fromEntries(hebFmt.formatToParts(at).map((x) => [x.type, x.value]));
  return {y: +p.year, m: p.month, name: hebMonthFmt.format(at), d: +p.day};
}
const GEM = [[400, "ת"], [300, "ש"], [200, "ר"], [100, "ק"], [90, "צ"], [80, "פ"], [70, "ע"], [60, "ס"], [50, "נ"], [40, "מ"], [30, "ל"], [20, "כ"], [10, "י"], [9, "ט"], [8, "ח"], [7, "ז"], [6, "ו"], [5, "ה"], [4, "ד"], [3, "ג"], [2, "ב"], [1, "א"]];
/** מספר באותיות: 28 ⇠ כ״ח, 15 ⇠ ט״ו, 5787 ⇠ תשפ״ז. */
export function gem(n) {
  n = n % 1000;
  let out = "";
  while (n > 0) {
    if (n === 15) { out += "טו"; break; }
    if (n === 16) { out += "טז"; break; }
    const [v, l] = GEM.find(([v]) => v <= n);
    out += l; n -= v;
  }
  return out.length > 1 ? `${out.slice(0, -1)}״${out.slice(-1)}` : `${out}׳`;
}
export const hebYearName = (y) => gem(y);
/** "כ״ח כסלו תשפ״ז" */
export const fmtHeb = (d, withYear = true) => { if (!d) return ""; const h = hebParts(d); return `${gem(h.d)} ${h.name}${withYear ? " " + gem(h.y) : ""}`; };
/** "כ״ח כסלו פ״ז" – קצר, כמו בתוכנה הישנה. */
export const fmtHebShort = (d) => { if (!d) return ""; const h = hebParts(d); return `${gem(h.d)} ${h.name} ${gem(h.y % 100)}`; };
/** "סיון פ״ז" – חודש ושנה. */
export const fmtHebMonth = (d) => { if (!d) return ""; const h = hebParts(d); return `${h.name} ${gem(h.y % 100)}`; };
/** תחילת החודש העברי שבו [date]. */
export const hebMonthStart = (date) => addDays(dayStart(date), -(hebParts(date).d - 1));
export const hebNextMonth = (start) => hebMonthStart(addDays(start, 30));
/** א׳ תשרי של השנה העברית שבה [date]. */
export function hebYearStart(date) {
  let s = hebMonthStart(date);
  for (let i = 0; i < 14 && hebParts(s).m !== "Tishri"; i++) s = hebMonthStart(addDays(s, -1));
  return s;
}
export const hebNextYear = (start) => hebYearStart(addDays(start, 390));
/** החודשים של שנה עברית: [{start, end, name}] */
export function hebMonthsOf(yearStart) {
  const end = hebNextYear(yearStart);
  const out = [];
  for (let s = yearStart; s < end; s = hebNextMonth(s)) out.push({start: s, end: hebNextMonth(s), name: hebParts(s).name});
  return out;
}

const monthStart = (now, back = 0) => {
  const p = ilParts(now);
  const m0 = p.m - 1 - back;
  return dayStart(new Date(Date.UTC(p.y + Math.floor(m0 / 12), ((m0 % 12) + 12) % 12, 1, 12)));
};

/**
 * טווח זמן לפי בחירה, והטווח הקודם להשוואה – תמיד *עד אותה נקודת זמן* (השבוע עד עכשיו מול שבוע שעבר עד אותו
 * יום ושעה), כדי שההשוואה תהיה הוגנת. מחזיר {from, to, prev:{from,to}, label, prevLabel, days}.
 */
export function range(preset, now = new Date(), custom = null) {
  const today = dayStart(now);
  const tomorrow = addDays(today, 1);
  const shift = (r, ms) => ({from: new Date(r.from - ms), to: new Date(Math.min(r.to - ms, r.from))});
  const sinceToday = now - today;
  let r;
  switch (preset) {
    case "today": r = {from: today, to: now, prev: {from: addDays(today, -7), to: new Date(addDays(today, -7).getTime() + sinceToday)},
      label: "היום", prevLabel: `יום ${DAY_NAMES[weekday(today)]} שעבר`}; break;
    case "yesterday": r = {from: addDays(today, -1), to: today, prev: {from: addDays(today, -8), to: addDays(today, -7)},
      label: "אתמול", prevLabel: "אותו יום בשבוע שלפני"}; break;
    case "week": {
      const w = addDays(today, -weekday(today));
      const pw = addDays(w, -7);
      r = {from: w, to: now, prev: {from: pw, to: new Date(Math.min(pw.getTime() + (now - w), w.getTime()))},
        label: "השבוע", prevLabel: "שבוע שעבר (עד אותה נקודה)"}; break;
    }
    case "month": {
      const m = monthStart(now);
      const pm = monthStart(now, 1);
      r = {from: m, to: now, prev: {from: pm, to: new Date(Math.min(pm.getTime() + (now - m), m.getTime()))},
        label: "החודש", prevLabel: "חודש שעבר (עד אותה נקודה)"}; break;
    }
    case "year": {
      const p = ilParts(now);
      const y = dayStart(new Date(Date.UTC(p.y, 0, 1, 12)));
      const py = dayStart(new Date(Date.UTC(p.y - 1, 0, 1, 12)));
      r = {from: y, to: now, prev: {from: py, to: new Date(Math.min(py.getTime() + (now - y), y.getTime()))},
        label: `שנת ${p.y}`, prevLabel: `${p.y - 1} (עד אותה נקודה)`}; break;
    }
    case "hmonth": {
      const m = hebMonthStart(now);
      const pm = hebMonthStart(addDays(m, -1));
      const h = hebParts(m), ph = hebParts(pm);
      r = {from: m, to: now, prev: {from: pm, to: new Date(Math.min(pm.getTime() + (now - m), m.getTime()))},
        label: `${h.name} ${gem(h.y)}`, prevLabel: `${ph.name} (עד אותה נקודה)`}; break;
    }
    case "hyear": {
      const y = hebYearStart(now);
      const py = hebYearStart(addDays(y, -1));
      r = {from: y, to: now, prev: {from: py, to: new Date(Math.min(py.getTime() + (now - y), y.getTime()))},
        label: `שנת ${gem(hebParts(y).y)}`, prevLabel: `${gem(hebParts(py).y)} (עד אותה נקודה)`}; break;
    }
    case "custom": {
      const from = dayStart(custom.from);
      const to = addDays(dayStart(custom.to), 1);
      const len = to - from;
      r = {from, to, prev: shift({from, to}, len), label: `${fmtDay(from)} – ${fmtDay(new Date(to - 1))}`, prevLabel: "התקופה שלפני"}; break;
    }
    default: {
      // שנה עברית שלמה (hy:5786) או חודש עברי שלם (hm:2026-11-11) – מול השנה / החודש שלפניהם
      const sp = String(preset);
      if (sp.startsWith("hy:") || sp.startsWith("hm:")) {
        const isYear = sp.startsWith("hy:");
        const anchor = isYear ? yearOfHeb(+sp.slice(3), now) : dayStart(new Date(sp.slice(3) + "T12:00:00Z"));
        const from = isYear ? anchor : hebMonthStart(anchor);
        const end = isYear ? hebNextYear(from) : hebNextMonth(from);
        const pf = isYear ? hebYearStart(addDays(from, -1)) : hebMonthStart(addDays(from, -1));
        const h = hebParts(from), ph = hebParts(pf);
        const to = new Date(Math.min(end, now));
        r = {from, to, prev: {from: pf, to: new Date(Math.min(pf.getTime() + (to - from), from.getTime()))},
          label: isYear ? `שנת ${gem(h.y)}` : `${h.name} ${gem(h.y)}`,
          prevLabel: isYear ? `שנת ${gem(ph.y)}` : `${ph.name} ${gem(ph.y)}`}; break;
      }
      // 7 / 30 / 90 ימים אחרונים
      const n = Number(String(preset).replace(/\D/g, "")) || 30;
      const from = addDays(tomorrow, -n);
      r = {from, to: now, prev: shift({from, to: now}, n * DAY), label: `${n} ימים אחרונים`, prevLabel: `${n} הימים שלפני`};
    }
  }
  r.days = Math.max(1, Math.round((dayStart(new Date(r.to - 1)) - dayStart(r.from)) / DAY) + 1);
  return r;
}
/** א׳ תשרי של שנה עברית מסוימת (לפי מספר, 5786). */
function yearOfHeb(y, now) {
  let s = hebYearStart(now);
  for (let i = 0; i < 30 && hebParts(s).y > y; i++) s = hebYearStart(addDays(s, -1));
  return s;
}
export const inRange = (d, r) => d instanceof Date && d >= r.from && d < r.to;

// ---------- מקווה ----------

const CERT_WARNING_DAYS = 30;
/** מצב התעודה, כמו certStatusOf באפליקציה. */
export function certStatus(m, now = new Date()) {
  const t = m.certificateExpiry;
  if (!(t instanceof Date)) return "none";
  if (t < now) return "expired";
  if (t - now < CERT_WARNING_DAYS * DAY) return "expiring";
  return "valid";
}
export const CERT_LABEL = {none: "לא הוזן תוקף", expired: "פג תוקף", expiring: "עומד לפוג", valid: "בתוקף"};

/** מופיע ברשימת הפעילים: פעיל, או בשיפוץ אבל ממשיך לפעול (listedAsActive). */
export const listedAsActive = (m) => !m.inactive && (m.status === "active" || !m.status || (m.status === "renovation" && m.openDuringRenovation));
export function mikvehState(m) {
  if (m.inactive) return "לא פעיל";
  return STATUS[m.status] || "פעיל";
}
/** נקודת המיקום של המקווה: נ.צ. שהוזן, או מיקום משוער לפי הכתובת (rainPoint). */
export function mikvehPoint(m) {
  if (Number.isFinite(m.lat) && Number.isFinite(m.lng)) return {lat: m.lat, lng: m.lng, exact: true};
  const q = [m.address, m.city].map((x) => String(x || "").trim()).filter(Boolean).join(", ");
  if (Number.isFinite(m.geoLat) && Number.isFinite(m.geoLng) && q && m.geoAddress === q) return {lat: m.geoLat, lng: m.geoLng, exact: false};
  return null;
}
/** האוצרות שסומנו (otzarotEffective). */
export function otzarotOf(m) {
  if (m.otzarot && Object.keys(m.otzarot).length) return m.otzarot;
  const o = {};
  if (m.otzarZria) o.zria = m.otzarZria;
  if (m.otzarHashaka) o.hashaka = m.otzarHashaka;
  if (m.hasReservoir) o.reservoir = m.reservoirSize || "";
  return o;
}

// ---------- ביקור ישן → מבנה חדש (כמו Visit.migrated באפליקציה) ----------

const isAutoUrgentNote = (n) => { const t = String(n || "").trim(); return t === "נדרשת החלפה דחופה של אוצר ההשקה" || t.startsWith("נדרשת החלפה דחופה"); };
/** "תקלות / ממצאים" ו"נדרש המשך טיפול" הישנים הופכים לתקלה ברשימה, וההערה האוטומטית של "החלפה דחוף" נמחקת. */
export function migrateVisit(v0) {
  let v = {...v0};
  if (v.followUpRequired && isAutoUrgentNote(v.followUpNotes)) {
    v = {...v, hashakaReplaced: v.hashakaReplaced || (v.followUpResolved && v.hashakaState === "replace"),
      followUpRequired: false, followUpNotes: "", followUpResolved: false};
  }
  if (!(v.issues || []).length && (String(v.issuesFound || "").trim() || v.followUpRequired)) {
    const text = [v.issuesFound, v.followUpNotes].map((x) => String(x || "").trim()).filter(Boolean).join(" – ");
    const fixes = v.followUpRequired && v.followUpResolved
      ? [{id: "legacy_fix", text: "טופל", byName: v.resolvedByName || "", at: v.resolvedAt instanceof Date ? v.resolvedAt.getTime() : null}] : [];
    v = {...v, issues: [{id: "legacy", text: text || "נדרש המשך טיפול", followUp: !!v.followUpRequired, byName: v.workerName || "",
      at: v.visitDate instanceof Date ? v.visitDate.getTime() : null, fixes}],
      issuesFound: "", followUpRequired: false, followUpNotes: "", followUpResolved: false};
  }
  return v;
}

// ---------- איסוף כל הפעילות ----------

/** קטגוריות העבודה, לפי הסדר בטבלאות. inTotal – נספר ב"סה"כ פעולות". */
export const CATEGORIES = [
  ["visit", "ביקורים", true],
  ["supervision", "ביקורי פיקוח", false], // חלק מהביקורים (סוג "פיקוח מקווה") – לא נספר פעמיים
  ["renewal", "חידושי תעודה", true],
  ["replace", "החלפת אוצרות", true],
  ["zria", "זריעה לאוצר", true],
  ["fix", "תקלות שטופלו", true],
  ["issue", "תקלות שדווחו", true],
  ["task", "משימות שבוצעו", true],
  ["plug", "פקק בגג", true],
  ["approval", "אישורי שלבי פיקוח", true],
  ["followup", "נדרש המשך טיפול", false],
  ["chat", "הודעות בדיונים", false],
];
export const CAT_LABEL = Object.fromEntries(CATEGORIES.map(([k, l]) => [k, l]));
export const IN_TOTAL = new Set(CATEGORIES.filter((c) => c[2]).map((c) => c[0]));

/** שם לזיהוי: בלי "הרב", "שליט״א", גרשיים ורווחים כפולים. */
export function cleanName(name) {
  return String(name || "").split(",")[0]
    .replace(/שליט["״']?א/g, "").replace(/^\s*(הרב|ר'|ר׳)\s+/, "").replace(/["״'׳`]/g, "").replace(/\s+/g, " ").trim();
}
const norm = (s) => cleanName(s).toLowerCase();
const toDate = (v) => (v instanceof Date ? v : typeof v === "number" && v > 0 ? new Date(v) : null);

/**
 * כל הפעולות מכל האוספים, כרשימה אחת: {w (מפתח עובד), at, cat, label, n, mikvehId, mikveh, city, council, region, source, detail}.
 * [data] = {users, mikvaot, visits, renewals, tasks, chat, approvals}. מחזיר {events, workers}.
 * רשומה שמזהה שלה מתחיל ב-"auto-" יובאה מהתוכנה הישנה (היסטוריה) – נכללת, מסומנת כ"היסטוריה".
 */
export function buildEvents(data) {
  const {users = [], mikvaot = [], visits = [], renewals = [], tasks = [], chat = [], approvals = []} = data;
  const mk = new Map(mikvaot.map((m) => [m.id, m]));
  const byId = new Map(users.map((u) => [u.id, u]));
  const byName = new Map(users.map((u) => [norm(u.name), u]));
  const workers = new Map();
  const worker = (uid, name) => {
    const u = (uid && byId.get(uid)) || byName.get(norm(name));
    const key = u ? u.id : `name:${norm(name) || "?"}`;
    if (!workers.has(key)) {
      workers.set(key, {key, uid: u ? u.id : "", name: u ? (u.name || u.email || "ללא שם") : (cleanName(name) || "לא ידוע"),
        role: u ? u.role || "worker" : "", roleLabel: u ? ROLE[u.role] || "עובד" : "לא במערכת",
        lastSeenAt: u ? u.lastSeenAt || null : null, active: u ? u.active !== false : true});
    }
    return key;
  };
  const place = (id, name) => {
    const m = mk.get(id) || {};
    return {mikvehId: id || "", mikveh: m.name || name || "", city: m.city || "", council: m.councilName || "",
      region: REGION[m.region] || ""};
  };
  const events = [];
  const push = (w, at, cat, label, pl, detail = "", n = 1, historic = false) => {
    const d = toDate(at);
    if (!d || isNaN(d)) return;
    events.push({w, at: d, cat, label: label || CAT_LABEL[cat], n, ...pl, source: historic ? "היסטוריה" : "אפליקציה",
      detail: String(detail || "").slice(0, 200)});
  };

  for (const v0 of visits) {
    const v = migrateVisit(v0);
    const pl = place(v.mikvehId, v.mikvehName);
    const hist = String(v.id || "").startsWith("auto-");
    for (const i of v.issues || []) {
      for (const f of i.fixes || []) {
        if (f.at && f.byName) push(worker("", f.byName), f.at, "fix", "טיפול בתקלה", pl, [i.text, f.text].filter(Boolean).join(" – "), 1, hist);
      }
    }
    const types = String(v.type || "").split(",").map((t) => t.trim()).filter(Boolean);
    // חידוש תעודה יוצר גם ביקור "חידוש תעודה" – נספר פעם אחת, כחידוש (מאוסף renewals)
    if (types.length === 1 && types[0] === "חידוש תעודה") continue;
    const w = worker(v.workerUid, v.workerName);
    const nIssues = (v.issues || []).length;
    push(w, v.visitDate, "visit", `ביקור: ${types.join(", ") || "כללי"}`, pl, [nIssues ? `${nIssues} תקלות` : "", v.summary].filter(Boolean).join(" · "), 1, hist);
    if (types.includes("פיקוח מקווה")) push(w, v.visitDate, "supervision", "ביקור פיקוח", pl, checksText(v), 1, hist);
    if (nIssues) push(w, v.visitDate, "issue", "תקלות שדווחו", pl, (v.issues || []).map((i) => i.text).join(" | "), nIssues, hist);
    const repl = (v.replacedItems || []).length;
    if (repl) push(w, v.visitDate, "replace", "החלפת אוצר", pl, (v.replacedItems || []).map(itemLabel).join(", "), repl, hist);
    const zria = (v.zriaOtzarot || []).length || (v.zriaToHashaka ? 1 : 0);
    if (zria) push(w, v.visitDate, "zria", "זריעה לאוצר", pl, (v.zriaOtzarot || []).map(itemLabel).join(", "), zria, hist);
    if (v.hashakaReplaced && v.hashakaReplacedAt) push(worker("", v.hashakaReplacedBy), v.hashakaReplacedAt, "replace", "החלפת אוצר השקה", pl, "", 1, hist);
    if (v.followUpRequired || (v.issues || []).some((i) => i.followUp)) push(w, v.visitDate, "followup", "נדרש המשך טיפול", pl, v.followUpNotes, 1, hist);
  }
  for (const r of renewals) {
    push(worker(r.byUid, r.byName), r.at, "renewal", "חידוש תעודה", place(r.mikvehId, r.mikvehName),
      [r.expiry ? `בתוקף עד ${fmtDay(toDate(r.expiry))}` : "", r.distanceM != null ? `${Math.round(r.distanceM)} מ' מהמקווה` : ""].filter(Boolean).join(" · "),
      1, String(r.id || "").startsWith("auto-"));
  }
  for (const t of tasks) {
    if (t.status !== "done") continue;
    push(worker(t.assigneeUid, t.doneByName || t.assigneeName), t.doneAt, "task", `משימה: ${t.reason || t.kind || ""}`.trim(),
      place(t.mikvehId, t.mikvehName), t.doneNote);
  }
  for (const m of mikvaot) {
    if (m.plugAt && m.plugBy) push(worker("", m.plugBy), m.plugAt, "plug", "שם פקק בגג", place(m.id), m.plugLiters ? `${Math.round(m.plugLiters)} ליטר` : "");
    for (const [actionId, c] of Object.entries(m.checklist || {})) {
      if (c && c.done && c.doneAt && c.doneBy) push(worker("", c.doneBy), c.doneAt, "approval", "אישור שלב פיקוח", place(m.id), [describeAction(actionId), c.note].filter(Boolean).join(" – "));
    }
  }
  for (const a of approvals) {
    if (a.status === "rejected" && a.decidedAt) push(worker(a.decidedByUid, a.decidedByName), a.decidedAt, "approval", "דחיית בקשת אישור", place(a.mikvehId, a.mikvehName), describeAction(a.actionId || a.id || ""));
  }
  for (const c of chat) push(worker(c.senderUid, c.senderName), c.createdAt, "chat", "הודעה", place(c.mikvehId, c.mikvehName), c.text);

  // אנשי צוות פעילים בלי פעילות – מופיעים עם 0 (חוץ מקבלנים)
  for (const u of users) if (u.active !== false && u.role !== "contractor") worker(u.id, u.name);
  return {events, workers};
}

export function itemLabel(key) {
  const k = String(key || "");
  if (k.startsWith("res:")) { const n = k.slice(4); return n.startsWith("מאגר") ? n : `מאגר ${n}`; }
  return {zria: "אוצר זריעה", hashaka: "אוצר השקה", combined: "אוצר משולב", chabad: "אוצר חב״ד"}[k] || k;
}
/** "אוצר השקה: נקי · תעלת משכה: תקין · …" */
export function checksText(v) {
  const out = [];
  for (const [f, {label, values}] of Object.entries(CHECKS)) if (v[f]) out.push(`${label}: ${values[v[f]] || v[f]}`);
  for (const [k, st] of Object.entries(v.otzarStates || {})) out.push(`${itemLabel(k)}: ${OTZAR_STATE[st] || st}`);
  if (v.zriaToHashaka) out.push("זריעה להשקה: בוצעה");
  return out.join(" · ");
}

// ---------- פילוח ----------

const emptyCounts = () => Object.fromEntries(CATEGORIES.map(([k]) => [k, 0]));

/** פילוח לכל עובד בטווח. ממוין לפי סה"כ פעולות. */
export function aggregate({events, workers}, r, filter = () => true) {
  const acc = new Map();
  for (const w of workers.values()) {
    acc.set(w.key, {...w, counts: emptyCounts(), labels: {}, councils: {}, regions: {}, days: [0, 0, 0, 0, 0, 0, 0],
      hours: Array(24).fill(0), mikvaot: new Map(), events: [], firstAt: null, lastAt: null});
  }
  for (const e of events) {
    if (!inRange(e.at, r) || !filter(e)) continue;
    const s = acc.get(e.w);
    s.counts[e.cat] += e.n;
    s.events.push(e);
    if (e.cat === "chat") continue;
    s.labels[e.label] = (s.labels[e.label] || 0) + e.n;
    if (!s.firstAt || e.at < s.firstAt) s.firstAt = e.at;
    if (!s.lastAt || e.at > s.lastAt) s.lastAt = e.at;
    if (IN_TOTAL.has(e.cat)) { s.days[weekday(e.at)] += e.n; s.hours[ilParts(e.at).h] += e.n; }
    if (e.council) s.councils[e.council] = (s.councils[e.council] || 0) + 1;
    if (e.region) s.regions[e.region] = (s.regions[e.region] || 0) + 1;
    if (e.mikveh) {
      const k = e.mikvehId || e.mikveh;
      if (!s.mikvaot.has(k)) s.mikvaot.set(k, {id: e.mikvehId, name: e.mikveh, city: e.city, council: e.council, count: 0, labels: new Set(), lastAt: e.at});
      const m = s.mikvaot.get(k);
      m.count += e.n; m.labels.add(e.label); if (e.at > m.lastAt) m.lastAt = e.at;
    }
  }
  return [...acc.values()].map((s) => ({
    ...s,
    total: CATEGORIES.filter((c) => c[2]).reduce((n, [k]) => n + s.counts[k], 0),
    mikvaot: [...s.mikvaot.values()].map((m) => ({...m, labels: [...m.labels]})).sort((a, b) => b.lastAt - a.lastAt),
    events: s.events.sort((a, b) => b.at - a.at),
  })).sort((a, b) => b.total - a.total || b.counts.chat - a.counts.chat || a.name.localeCompare(b.name, "he"));
}

export const totalOf = (stats) => stats.reduce((n, s) => n + s.total, 0);
export const catSum = (stats, k) => stats.reduce((n, s) => n + s.counts[k], 0);
export const activeCount = (stats) => stats.filter((s) => s.total > 0).length;

/** שינוי באחוזים: {pct, text} – "+25%" / "−10%" / "חדש" / "". */
export function change(cur, prev) {
  if (!prev) return {pct: null, text: cur ? "חדש" : "", dir: cur ? 1 : 0};
  const pct = Math.round(((cur - prev) / prev) * 100);
  return {pct, text: `${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}%`, dir: Math.sign(cur - prev)};
}

/** סדרת זמן: לכל יום בטווח – כמה פעולות מכל קטגוריה (רק inTotal). */
export function dailySeries({events}, r, filter = () => true) {
  const keys = [];
  for (let d = dayStart(r.from); d < r.to; d = addDays(d, 1)) keys.push(dayKey(d));
  const idx = new Map(keys.map((k, i) => [k, i]));
  const rows = keys.map((k) => ({key: k, date: new Date(`${k}T12:00:00Z`), total: 0, ...emptyCounts()}));
  for (const e of events) {
    if (!inRange(e.at, r) || !IN_TOTAL.has(e.cat) || !filter(e)) continue;
    const i = idx.get(dayKey(e.at));
    if (i == null) continue;
    rows[i][e.cat] += e.n; rows[i].total += e.n;
  }
  return rows;
}

/** סיכום לפי שדה (council / region / mikveh) בטווח. */
export function groupBy({events}, r, field, filter = () => true) {
  const m = new Map();
  for (const e of events) {
    if (!inRange(e.at, r) || !IN_TOTAL.has(e.cat) || !filter(e)) continue;
    const k = e[field] || "לא ידוע";
    if (!m.has(k)) m.set(k, {key: k, total: 0, ...emptyCounts(), workers: new Set()});
    const g = m.get(k);
    g.total += e.n; g[e.cat] += e.n; g.workers.add(e.w);
  }
  return [...m.values()].map((g) => ({...g, workers: g.workers.size})).sort((a, b) => b.total - a.total);
}

// ---------- מצב המאגר (לא תלוי בטווח) ----------

/** מדדי המאגר: תעודות, מצב, תקלות פתוחות, אוצרות להחלפה, פקקים, ביקור אחרון. */
export function mikvaotStats(mikvaot, now = new Date()) {
  const active = mikvaot.filter(listedAsActive);
  const cert = {valid: 0, expiring: 0, expired: 0, none: 0};
  const supervised = active.filter((m) => m.supervised !== false);
  for (const m of supervised) cert[certStatus(m, now)]++;
  const lastVisit = {month: 0, quarter: 0, year: 0, older: 0, never: 0};
  for (const m of supervised) {
    const t = m.lastVisitAt;
    if (!(t instanceof Date)) lastVisit.never++;
    else if (now - t <= 31 * DAY) lastVisit.month++;
    else if (now - t <= 92 * DAY) lastVisit.quarter++;
    else if (now - t <= 365 * DAY) lastVisit.year++;
    else lastVisit.older++;
  }
  return {
    total: mikvaot.length,
    active: active.length,
    supervised: supervised.length,
    construction: mikvaot.filter((m) => !m.inactive && m.status === "construction").length,
    renovation: mikvaot.filter((m) => !m.inactive && m.status === "renovation").length,
    inactive: mikvaot.filter((m) => m.inactive).length,
    cert,
    lastVisit,
    openIssues: mikvaot.reduce((n, m) => n + ((m.openIssueItems || []).length || m.openIssues || 0), 0),
    withIssues: mikvaot.filter((m) => (m.openIssueItems || []).length || m.openIssues).length,
    replace: mikvaot.reduce((n, m) => n + (m.replaceItems || []).length, 0),
    urgentReplace: mikvaot.filter((m) => (m.replaceItems || []).some((r) => r.urgent)).length,
    plugs: mikvaot.filter((m) => m.plugAt).length,
    withLocation: mikvaot.filter((m) => mikvehPoint(m)).length,
  };
}
