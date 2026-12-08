/**
 * התוויות בעברית של כל הערכים באפליקציית המקוואות (mikvaot-taharat) – מועתק מהקוד של האפליקציה
 * (data/MikvehOptions.kt, Models.kt, VisitChecks.kt, InspectionChecklist.kt, WorkItems.kt).
 * כששדה או ערך חדש נוסף באפליקציה – מוסיפים אותו כאן.
 */

export const ROLE = {admin: "מנהל", worker: "עובד", rabbi: "רב", contractor: "קבלן"};
export const STATUS = {active: "פעיל", construction: "בבנייה", renovation: "בשיפוץ"};
export const REGION = {center: "מרכז", south: "דרום", jerusalem: "ירושלים", north: "צפון", samaria: "שומרון", haifa: "חיפה", east: "מזרח"};
export const SETTLEMENT = {city: "עיר", regional: "מועצה אזורית", local: "מועצה מקומית"};
export const OWNERSHIP = {religious_council: "מועצה דתית", regional_council: "מועצה אזורית", local_council: "מועצה מקומית",
  municipality: "עירייה", local_committee: "ועד מקומי", private: "פרטי", other: "אחר"};
export const ACCESS = {full: "מונגש", partial: "מונגש חלקית", none: "לא מונגש"};
export const KELIM = {ok: "תקין", repair: "טעון תיקון", none: "אין"};
export const FILTER = {rain: "מקווה ריין", waves: "מקווה מי גלים", other: "אחר"};
export const OTZAR_LOCATION = {inside: "פנימי", outside: "חיצוני"};
export const RENOVATED_WITHIN = {"5": "עד 5 שנים", "10": "עד 10 שנים"};
export const RENOVATOR = {taharat: "טהרת המשפחה", merkaz: "מרכז הטהרה", bayit: "טהרת הבית", other: "אחר"};
export const POI = {synagogue: "בית כנסת", grocery: "מכולת", parking: "חניה", other: "אחר"};
export const OTZAR = {zria: "אוצר זריעה", hashaka: "אוצר השקה", combined: "אוצר זריעה והשקה משולב", reservoir: "מאגר",
  chabad: "מקווה חב״ד", sanz: "מקווה צאנז"};

/** בדיקות פיקוח בביקור (VisitChecks). */
export const CHECKS = {
  hashakaState: {label: "אוצר השקה", values: {clean: "נקי", fair: "סביר", replace: "החלפה דחוף"}},
  mashchaChannel: {label: "תעלת משכה", values: {ok: "תקין", bad: "לא תקין"}},
  airValve: {label: "ברז אוויר", values: {open: "פתוח", closed: "סגור"}},
  poolWater: {label: "המים בבור", values: {clean: "נקי", fair: "סביר", dirty: "מלוכלך"}},
  hashakaHole: {label: "נקב השקה", values: {covered: "מכוסה", half: "מלא רק חצי"}},
};
export const OTZAR_STATE = {clean: "נקי", fair: "סביר", replace: "החלפה דחוף"};
export const VISIT_TYPES = ["תחזוקה שוטפת", "תיקון תקלה", "פיקוח מקווה", "החלפת אוצרות", "זריעה לאוצר",
  "בדיקת אוצרות", "ניקיון", "בדיקת מים", "אחר", "חידוש תעודה"];

export const TASK_KIND = {
  PLUG_READY: "פקק מלא – אפשר למלא אוצר", ZRIA: "אוצר שעשו לו זריעה", URGENT_REPLACE: "החלפת אוצר דחופה",
  ISSUE: "תקלה", CERT_EXPIRED: "תעודה שפג תוקפה", CERT_EXPIRING: "תעודה שתפוג בקרוב", REPLACE: "אוצר להחלפה",
  PLUG_WAITING: "פקק בגג – עוד לא התמלא", VISIT: "ביקור כללי",
  issues: "תקלות", expired: "תעודה שפג תוקפה", year: "לא נבדק שנה", expiring: "תעודה שתפוג בקרוב", never: "לא נבדק מעולם",
  hashaka: "אוצר השקה", plug: "פקק בגג",
};
export const URGENCY = {1: "דחוף מאוד", 2: "דחוף", 3: "רגיל"};
export const APPROVAL = {pending: "ממתין", approved: "אושר", rejected: "נדחה"};
export const NOTIF = {
  visit: "דוח ביקור", followup: "נדרש המשך טיפול", assignment: "שיבוץ למקווה", approval_request: "בקשת אישור",
  approval_decision: "החלטה על בקשת אישור", mention: "תיוג בדיון", plug_ready: "פקק בגג – מוכן", rain_forecast: "תחזית גשם",
  hashaka_replace: "אוצר להחלפה", task_assigned: "שיבוץ למשימה", task_done: "משימה בוצעה", contractor_message: "הודעה לקבלן",
  cert_renewed: "חידוש תעודה",
};

export const yesNo = (v) => (v === true ? "יש" : v === false ? "אין" : "לא נבדק");
export const good = (v) => (v === true ? "טובים" : v === false ? "לא טובים" : "לא נבדק");
export const label = (map, v) => (v == null || v === "" ? "" : map[v] ?? String(v));

// ---------- טבלת הפיקוח בבנייה / שיפוץ (InspectionChecklist) ----------

const PLANS = "אישור תוכניות", APPROVE = "אישור", GUIDE = "הדרכה", SUPERVISE = "פיקוח";
const MEASURE = ["מדידה ראשונה", "מדידה שנייה", APPROVE];
const s = (title, labels, {group = null, unit = null, extraId = null} = {}) => ({title, group, labels, unit, extraId});

function stages(prefix, defs) {
  let n = 0;
  return defs.map((d) => {
    if (!d.extraId) n++;
    const id = d.extraId || `${prefix}${String(n).padStart(2, "0")}`;
    return {number: n, title: d.title, group: d.group, unit: d.unit, key: id,
      actions: d.labels.map((l, k) => ({id: `${id}_${k + 1}`, label: l}))};
  });
}

export const CHECKLIST_CONSTRUCTION = stages("b", [
  s("תחילת פיקוח", [PLANS]),
  s("זיון", [APPROVE], {group: "בור טבילה ואוצרות"}),
  s("טפסנות", [APPROVE], {group: "בור טבילה ואוצרות"}),
  s("יציקה", [APPROVE], {group: "בור טבילה ואוצרות"}),
  s("תיקונים", [GUIDE, APPROVE], {group: "בור טבילה ואוצרות"}),
  s("זיון", [APPROVE], {group: "מאגר מי גשם", unit: "reservoir"}),
  s("טפסנות", [APPROVE], {group: "מאגר מי גשם", unit: "reservoir"}),
  s("יציקה", [APPROVE], {group: "מאגר מי גשם", unit: "reservoir"}),
  s("תיקונים", [GUIDE, APPROVE], {group: "מאגר מי גשם", unit: "reservoir"}),
  s("טסט – זריעה", MEASURE, {unit: "zria"}),
  s("טסט – השקה", MEASURE, {unit: "hashaka"}),
  s("טסט – זריעה והשקה", MEASURE, {unit: "combined", extraId: "bc1"}),
  s("טסט – בור טבילה", MEASURE),
  s("טיח – איטום", [GUIDE, APPROVE]),
  s("תעלות המשכה / נקב מאגר / צינורות", [GUIDE, APPROVE]),
  s("ריצוף", [SUPERVISE, APPROVE]),
  s("קידוח נקב אוצרות", ["פיקוח – אישור"]),
  s("קיבוע מערכות", [APPROVE]),
  s("טסט מילוי וריקון", [APPROVE]),
  s("מילוי מי גשמים", ["זריעה", "השקה"]),
  s("מאגר", ["ריקון – ייבוש – אישור"], {unit: "reservoir"}),
  s("סיום פיקוח", ["מסירה והדרכה"]),
]);

export const CHECKLIST_RENOVATION = stages("r", [
  s("תחילת פיקוח", [PLANS]),
  s("קילוף עד היסוד", [APPROVE]),
  s("סגירת חורים ישנים כולל פירוק צנורות", [GUIDE, APPROVE]),
  s("תיקונים", [GUIDE, APPROVE]),
  s("טיח / איטום", [APPROVE], {group: "אוצר זריעה", unit: "zria"}),
  s("טסט", MEASURE, {group: "אוצר זריעה", unit: "zria"}),
  s("טיח / איטום", [APPROVE], {group: "אוצר השקה", unit: "hashaka"}),
  s("טסט", MEASURE, {group: "אוצר השקה", unit: "hashaka"}),
  s("טיח / איטום", [APPROVE], {group: "אוצר זריעה והשקה", unit: "combined", extraId: "rc1"}),
  s("טסט", MEASURE, {group: "אוצר זריעה והשקה", unit: "combined", extraId: "rc2"}),
  s("בור טבילה – טסט", MEASURE),
  s("טיח – איטום", [GUIDE, APPROVE]),
  s("תעלות המשכה / נקב מאגר / צינורות", [GUIDE, APPROVE]),
  s("ריצוף (כולל סוג ריצוף – גובה סימון)", [SUPERVISE, APPROVE]),
  s("נקב אוצרות", ["פיקוח – אישור"]),
  s("קיבוע מערכות", [APPROVE]),
  s("טסט מילוי וריקון", [APPROVE]),
  s("תעלות / צינורות מי גשם מהגג", [GUIDE, APPROVE]),
  s("מאגר", ["ריקון – ייבוש – אישור"], {unit: "reservoir"}),
  s("מילוי מי גשמים", ["זריעה", "השקה"]),
  s("סיום פיקוח", ["מסירה והדרכה"]),
]);

const UNIT_MIN = (u) => (u === "combined" ? 0 : 1);

/** השלבים של מקווה בבנייה / בשיפוץ, עם אוצרות ומאגרים נוספים (inspectionUnits) – כמו stagesFor(m) באפליקציה. */
export function checklistStages(m) {
  const base = m.status === "construction" ? CHECKLIST_CONSTRUCTION : m.status === "renovation" ? CHECKLIST_RENOVATION : [];
  const out = [];
  for (let i = 0; i < base.length;) {
    const unit = base[i].unit;
    if (!unit) { out.push(base[i]); i++; continue; }
    let j = i;
    while (j < base.length && base[j].unit === unit) j++;
    const count = Math.max((m.inspectionUnits || {})[unit] ?? UNIT_MIN(unit), UNIT_MIN(unit));
    for (let k = 1; k <= count; k++) {
      for (const st of base.slice(i, j)) {
        out.push(k === 1 ? st : {...st, title: st.group ? st.title : `${st.title} ${k}`, group: st.group ? `${st.group} ${k}` : null,
          key: `${st.key}_u${k}`, actions: st.actions.map((a) => ({id: `${a.id}_u${k}`, label: a.label}))});
      }
    }
    i = j;
  }
  return out;
}

const ACTION_BY_ID = new Map([...CHECKLIST_CONSTRUCTION, ...CHECKLIST_RENOVATION]
  .flatMap((st) => st.actions.map((a) => [a.id, {st, a}])));

/** "שלב 3 · טפסנות (בור טבילה ואוצרות) – אישור" */
export function describeAction(actionId) {
  const m = /_u(\d+)$/.exec(actionId);
  const k = m ? Number(m[1]) : 1;
  const hit = ACTION_BY_ID.get(actionId.replace(/_u\d+$/, ""));
  if (!hit) return actionId;
  const {st, a} = hit;
  const title = k > 1 && !st.group ? `${st.title} ${k}` : st.title;
  const group = st.group ? (k > 1 ? `${st.group} ${k}` : st.group) : null;
  return `שלב ${st.number} · ${title}${group ? ` (${group})` : ""} – ${a.label}`;
}
