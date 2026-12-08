/**
 * נתוני הדגמה – מדומים לגמרי (שמות, מקוואות ומיקומים בדויים), באותו מבנה של מסד הנתונים של האפליקציה.
 * משמש לתצוגה מקדימה ולבדיקות, עד שהחיבור לפרויקט mikvaot-taharat מוגדר ב-config.js.
 */
const DAY = 86400e3;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const chance = (p) => rnd() < p;
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));

const CITIES = [
  ["ירושלים", 31.778, 35.215, "jerusalem", "מועצה דתית ירושלים"], ["בני ברק", 32.084, 34.834, "center", "מועצה דתית בני ברק"],
  ["פתח תקווה", 32.087, 34.886, "center", "מועצה דתית פתח תקווה"], ["אשדוד", 31.801, 34.643, "south", "מועצה דתית אשדוד"],
  ["באר שבע", 31.252, 34.791, "south", "מועצה דתית באר שבע"], ["חיפה", 32.794, 34.989, "haifa", "מועצה דתית חיפה"],
  ["צפת", 32.965, 35.496, "north", "מועצה דתית צפת"], ["טבריה", 32.795, 35.531, "north", "מועצה דתית טבריה"],
  ["עפולה", 32.608, 35.289, "north", "מועצה דתית עפולה"], ["אריאל", 32.106, 35.187, "samaria", "מועצה דתית אריאל"],
  ["קרני שומרון", 32.174, 35.097, "samaria", "מועצה אזורית שומרון"], ["מעלה אדומים", 31.777, 35.298, "east", "מועצה דתית מעלה אדומים"],
  ["רחובות", 31.894, 34.811, "center", "מועצה דתית רחובות"], ["נתיבות", 31.421, 34.588, "south", "מועצה דתית נתיבות"],
  ["כרמיאל", 32.919, 35.295, "north", "מועצה דתית כרמיאל"], ["חדרה", 32.434, 34.919, "haifa", "מועצה דתית חדרה"],
  ["ביתר עילית", 31.698, 35.116, "jerusalem", "מועצה דתית ביתר עילית"], ["אופקים", 31.314, 34.62, "south", "מועצה דתית אופקים"],
];
const STREETS = ["הרב קוק", "הנביאים", "ירושלים", "הרצל", "בן גוריון", "האלה", "הזית", "החרוב", "השקד", "רבי עקיבא", "הגפן", "התמר"];
const NAMES = ["מרכזי", "החדש", "הישן", "שכונת הגפן", "גבעת הזיתים", "נווה שלום", "רמת אלון", "קריית משה", "צפוני", "דרומי"];
const PEOPLE = [
  ["u_admin", "שלמה כהן", "admin"], ["u_w1", "יוסף לוי", "worker"], ["u_w2", "דוד מזרחי", "worker"], ["u_w3", "אברהם פרץ", "worker"],
  ["u_w4", "משה ביטון", "worker"], ["u_w5", "יעקב אזולאי", "worker"], ["u_w6", "חיים דהן", "worker"], ["u_w7", "אליהו אוחיון", "worker"],
  ["u_r1", "הרב מרדכי שפירא", "rabbi"], ["u_r2", "הרב שמואל גולדברג", "rabbi"], ["u_r3", "הרב נחום פרידמן", "rabbi"],
  ["u_c1", "בנייה ושיפוצים בע\"מ", "contractor"],
];
const ISSUES = ["נזילה בצנרת ליד הבור", "המשאבה לא עובדת", "דליפה מהגג", "סתימה בתעלת המשכה", "שסתום האוויר תקוע",
  "חסר מכסה לאוצר", "מים עכורים בבור", "ברז שבור בחדר ההכנה", "אור כבוי במדרגות", "חלודה בצינור ההשקה"];
const FIXES = ["הוחלף אטם", "נוקתה התעלה", "תוקן", "הוזמן טכנאי", "הוחלף שסתום", "בוצע ניקוי"];
const VTYPES = ["תחזוקה שוטפת", "פיקוח מקווה", "תיקון תקלה", "החלפת אוצרות", "זריעה לאוצר", "ביקור כללי"];
const CHAT = ["מישהו יכול לקפוץ מחר בבוקר?", "סיימתי את הביקור, הכול תקין", "צריך להזמין פקק חדש", "האוצר נקי, שלחתי תמונה",
  "הגעתי, ממתין למפתח", "טופל, תודה", "מתי מגיע הטכנאי?", "עדכנתי את התעודה", "נא לתאם עם המועצה", "בוצעה זריעה"];

export function generate(now = new Date()) {
  seed = 7;
  const users = PEOPLE.map(([id, name, role]) => ({id, name, role, active: true, email: "", canEdit: role === "admin",
    lastSeenAt: chance(0.6) ? new Date(now - int(1, 400) * 60e3) : new Date(now - int(1, 20) * DAY)}));
  const workers = users.filter((u) => u.role === "worker");
  const rabbis = users.filter((u) => u.role === "rabbi");
  const mikvaot = [];
  for (let i = 0; i < 140; i++) {
    const [city, la, ln, region, council] = pick(CITIES);
    const status = chance(0.06) ? "construction" : chance(0.06) ? "renovation" : "active";
    const exact = chance(0.75);
    const lat = la + (rnd() - 0.5) * 0.06, lng = ln + (rnd() - 0.5) * 0.06;
    const address = `${pick(STREETS)} ${int(1, 80)}`;
    const m = {
      id: `m${String(i + 1).padStart(3, "0")}`, name: `מקווה ${city} ${pick(NAMES)}${chance(0.2) ? " " + int(2, 4) : ""}`,
      code: String(1000 + i), status, inactive: chance(0.04), supervised: chance(0.93), city, address, region, councilName: council,
      openDuringRenovation: status === "renovation" && chance(0.5),
      lat: exact ? lat : null, lng: exact ? lng : null,
      geoLat: exact ? null : lat, geoLng: exact ? null : lng, geoAddress: exact ? "" : `${address}, ${city}`,
      locationNote: chance(0.2) ? "הכניסה מהחניה האחורית" : "",
      pois: chance(0.3) ? [{name: "בית הכנסת הגדול", type: "synagogue", lat: lat + 0.001, lng: lng + 0.001, address: "", note: ""}] : [],
      mikvehPhone: `0${int(2, 9)}-${int(5000000, 9999999)}`, balanitName: "", balanitPhone: "",
      councilContactName: "", councilContactPhone: "",
      settlementType: pick(["city", "local", "regional"]), ownership: "religious_council",
      accessibility: pick(["full", "partial", "none", ""]), kelimMikveh: pick(["ok", "repair", "none", ""]),
      hasFilter: pick([true, false, null]), filterType: "rain", immersionPools: int(1, 4), prepRooms: int(2, 8),
      otzarot: {zria: "", hashaka: "", ...(chance(0.3) ? {reservoir: "20 קוב"} : {})},
      certificateExpiry: chance(0.92) ? new Date(now.getTime() + int(-60, 330) * DAY) : null,
      certificateInfo: "", assignedTo: [pick(workers).id],
      openIssues: 0, openIssueItems: [], replaceItems: [],
      plugAt: null, plugBy: "", plugLiters: null,
      lastVisitAt: null, lastVisitBy: "", checklist: {}, notes: "",
      updatedAt: new Date(now - int(1, 200) * DAY), updatedBy: pick(users).name,
    };
    if (chance(0.08)) { m.plugAt = new Date(now - int(1, 40) * DAY); m.plugBy = pick(workers).name; m.plugLiters = int(80, 1500); }
    mikvaot.push(m);
  }
  const visits = [];
  const renewals = [];
  const tasks = [];
  const from = now.getTime() - 400 * DAY;
  for (const m of mikvaot) {
    if (m.status === "construction") {
      const keys = ["b01_1", "b02_1", "b03_1", "b04_1", "b05_1", "b05_2", "b06_1", "b07_1", "b08_1"];
      const done = int(1, keys.length);
      keys.slice(0, done).forEach((k, j) => {
        m.checklist[k] = {done: true, doneBy: pick(rabbis).name, doneAt: new Date(now - (done - j) * int(5, 25) * DAY), note: ""};
      });
      continue;
    }
    if (m.inactive) continue;
    let t = from + rnd() * 30 * DAY;
    const w = users.find((u) => u.id === m.assignedTo[0]);
    while (t < now.getTime()) {
      const d = new Date(t);
      const h = int(7, 18);
      d.setHours(h, int(0, 59));
      if (d > now) break;
      const by = chance(0.8) ? w : pick(workers);
      const type = [pick(VTYPES)];
      if (chance(0.25)) type.push("פיקוח מקווה");
      const issues = chance(0.22) ? [{id: `i${visits.length}`, text: pick(ISSUES), followUp: chance(0.5), byName: by.name, at: d.getTime(),
        urgency: pick([1, 2, 3]),
        fixes: chance(0.6) ? [{id: "f1", text: pick(FIXES), byName: pick(workers).name, at: Math.min(now.getTime() - 3600e3, d.getTime() + int(1, 6) * DAY), stillNeeded: false}] : []}] : [];
      visits.push({
        id: (t < now.getTime() - 300 * DAY ? "auto-" : "v") + visits.length, mikvehId: m.id, visitDate: d, type: [...new Set(type)].join(", "),
        workerUid: by.id, workerName: by.name, summary: chance(0.5) ? "בוצע ביקור, נבדקו האוצרות והבורות" : "",
        issues, replacedItems: chance(0.08) ? ["hashaka"] : [], zriaOtzarot: chance(0.07) ? ["zria"] : [],
        hashakaState: pick(["clean", "clean", "fair", "replace"]), mashchaChannel: pick(["ok", "ok", "dirty"]),
        airValve: pick(["ok", "ok", "stuck"]), poolWater: pick(["ok", "ok", "low"]), hashakaHole: pick(["ok", "ok", "closed"]),
        otzarStates: {}, photoUrls: [], createdAt: d,
      });
      m.lastVisitAt = d; m.lastVisitBy = by.name;
      t += int(9, 50) * DAY;
    }
    const open = visits.filter((v) => v.mikvehId === m.id).flatMap((v) => v.issues.filter((i) => i.followUp && !i.fixes.length)
      .map((i) => ({visitId: v.id, issueId: i.id, title: i.text, urgency: i.urgency, at: i.at, fixNote: "", fixBy: ""})));
    m.openIssueItems = open; m.openIssues = open.length;
    if (chance(0.1)) m.replaceItems = [{key: "hashaka", label: "אוצר השקה", reason: "החלפה דחוף", at: now - int(1, 30) * DAY, by: w.name, urgent: chance(0.5)}];
    // חידושי תעודה
    for (let k = 0; k < int(0, 2); k++) {
      const at = now.getTime() - int(1, 380) * DAY;
      const r = pick(rabbis.concat(workers));
      const exact = chance(0.85);
      renewals.push({id: (at < now - 300 * DAY ? "auto-r" : "r") + renewals.length, mikvehId: m.id, mikvehName: m.name, city: m.city,
        at, byName: r.name, byUid: r.id, lat: exact ? (m.lat || m.geoLat) + 0.0004 : null, lng: exact ? (m.lng || m.geoLng) + 0.0004 : null,
        distanceM: exact ? int(10, 700) : null, expiry: at + 365 * DAY, info: ""});
    }
  }
  // משימות
  for (let i = 0; i < 260; i++) {
    const m = pick(mikvaot);
    const w = pick(workers);
    const created = new Date(now - int(0, 120) * DAY);
    const done = chance(0.7) && created < now - DAY;
    tasks.push({id: `t${i}`, mikvehId: m.id, mikvehName: m.name, city: m.city, kind: pick(["visit", "issue", "replace", "renew"]),
      reason: pick(["ביקור תקופתי", "טיפול בתקלה", "החלפת אוצר", "חידוש תעודה"]), assigneeUid: w.id, assigneeName: w.name,
      assignedByUid: "u_admin", assignedByName: "שלמה כהן", status: done ? "done" : "open", createdAt: created,
      doneAt: done ? new Date(Math.min(now.getTime() - 7200e3, created.getTime() + int(1, 5) * DAY + int(8, 17) * 3600e3)) : null, doneNote: "", day: "", urgency: pick([1, 2, 3]),
      doneBy: done ? pick(["manual", "action"]) : "", doneByName: done ? w.name : ""});
  }
  // בקשות אישור
  const approvals = [];
  for (const m of mikvaot.filter((x) => x.status === "construction")) {
    approvals.push({id: "b09_1", mikvehId: m.id, mikvehName: m.name, actionId: "b09_1", status: pick(["pending", "pending", "rejected"]),
      requestedByUid: "u_c1", requestedByName: "בנייה ושיפוצים בע\"מ", requestedAt: new Date(now - int(1, 10) * DAY), requestNote: "",
      decidedByUid: "u_r1", decidedByName: "הרב מרדכי שפירא", decidedAt: new Date(now - int(0, 3) * DAY), decisionNote: ""});
  }
  // דיונים
  const chat = [];
  for (let i = 0; i < 400; i++) {
    const u = pick(users.filter((x) => x.role !== "contractor"));
    const m = chance(0.6) ? pick(mikvaot) : null;
    chat.push({id: `c${i}`, text: pick(CHAT), imageUrl: "", senderUid: u.id, senderName: u.name, mikvehId: m ? m.id : "",
      mikvehName: m ? m.name : "", createdAt: new Date(now - Math.pow(rnd(), 2) * 90 * DAY), mentions: []});
  }
  chat.sort((a, b) => b.createdAt - a.createdAt);
  return {users, mikvaot, visits, renewals, tasks, approvals, chat};
}

let tickN = 0;
/** "עדכונים חיים" בהדגמה: בכל פעם נכנס משהו אחר – ביקור, הודעה, חידוש תעודה או ביקור עם תקלה. */
export function tick(state) {
  const m = pick(state.mikvaot.filter((x) => x.status === "active" && !x.inactive));
  const w = pick(state.users.filter((u) => u.role === "worker"));
  const d = new Date();
  const kind = ["visit", "chat", "renewal", "issue"][tickN++ % 4];
  if (kind === "chat") {
    state.chat = [{id: `live${Date.now()}`, text: pick(CHAT), imageUrl: "", senderUid: w.id, senderName: w.name, mikvehId: m.id,
      mikvehName: m.name, createdAt: d, mentions: []}, ...state.chat];
    return "chat";
  }
  if (kind === "renewal") {
    const expiry = new Date(d.getTime() + 365 * DAY);
    state.renewals = [...state.renewals, {id: `live${Date.now()}`, mikvehId: m.id, mikvehName: m.name, city: m.city, at: d.getTime(),
      byUid: w.id, byName: w.name, expiry: expiry.getTime()}];
    state.mikvaot = state.mikvaot.map((x) => (x.id === m.id ? {...x, certificateExpiry: expiry} : x));
    return "renewals";
  }
  const issues = kind === "issue" ? [{id: `i${Date.now()}`, text: pick(ISSUES), followUp: true, byName: w.name, at: d.getTime(), fixes: []}] : [];
  state.visits = [...state.visits, {id: `live${Date.now()}`, mikvehId: m.id, visitDate: d, type: "תחזוקה שוטפת", workerUid: w.id,
    workerName: w.name, summary: "ביקור חדש (הדגמה)", issues, replacedItems: [], zriaOtzarot: [], hashakaState: "clean", otzarStates: {}}];
  state.mikvaot = state.mikvaot.map((x) => (x.id === m.id ? {...x, lastVisitAt: d, lastVisitBy: w.name} : x));
  return "visits";
}

export const photos = () => [];
