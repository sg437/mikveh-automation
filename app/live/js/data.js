/**
 * שכבת הנתונים: כניסה עם Google למסד הנתונים של האפליקציה, ומאזינים חיים לכל האוספים.
 *
 * קריאה בלבד – חוץ מהודעה בדיונים (chat) והתראת תיוג (notifications), בדיוק כמו שהאפליקציה כותבת אותן.
 * שום דבר אחר לא נכתב מכאן לאפליקציה.
 *
 * מצב הדגמה (?demo=1, או כשאין עדיין הגדרות חיבור ב-config.js): נתונים מדומים, בלי רשת.
 */
import {FIREBASE, SDK, CHAT_LIMIT} from "./config.js";

/** המצב המשותף לכל המסכים. */
export const state = {
  mode: "loading",        // loading | signin | denied | ready
  demo: false,
  error: "",
  me: null,               // {uid, name, email, role, photoURL}
  users: [], mikvaot: [], visits: [], tasks: [], renewals: [], chat: [], approvals: [],
  loaded: {},             // אילו אוספים כבר נטענו
  updatedAt: null,        // מתי הגיע העדכון האחרון
};
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
let pending = 0;
function emit(what) {
  state.updatedAt = new Date();
  if (pending) return;
  pending = requestAnimationFrame(() => { pending = 0; listeners.forEach((fn) => fn(what)); });
}

/** Timestamp של Firestore → Date, בכל עומק. */
export function plain(v) {
  if (v == null || typeof v !== "object") return v;
  if (typeof v.toDate === "function") return v.toDate();
  if (Array.isArray(v)) return v.map(plain);
  const o = {};
  for (const [k, x] of Object.entries(v)) o[k] = plain(x);
  return o;
}

let fb = null; // מודולי Firebase אחרי טעינה
let unsubs = [];

export const isConfigured = () => !!(FIREBASE.apiKey && FIREBASE.appId);

export async function start() {
  const params = new URLSearchParams(location.search);
  if (params.has("demo") || !isConfigured()) return startDemo(!isConfigured() && !params.has("demo"));
  try {
    const [app, auth, fs, st] = await Promise.all([
      import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`),
      import(`${SDK}/firebase-firestore.js`), import(`${SDK}/firebase-storage.js`)]);
    const fapp = app.initializeApp(FIREBASE, "mikvaot-live");
    fb = {app, auth, fs, st, a: auth.getAuth(fapp), db: fs.getFirestore(fapp), storage: st.getStorage(fapp)};
    await auth.setPersistence(fb.a, auth.browserLocalPersistence);
    auth.onAuthStateChanged(fb.a, (u) => (u ? onSignedIn(u) : setMode("signin")));
    auth.getRedirectResult(fb.a).catch((e) => { state.error = friendly(e); emit("mode"); });
  } catch (e) {
    state.error = "לא הצלחנו לטעון את Firebase: " + (e.message || e);
    setMode("signin");
  }
}

function setMode(m) { state.mode = m; emit("mode"); }

export async function signIn() {
  state.error = "";
  const p = new fb.auth.GoogleAuthProvider();
  p.setCustomParameters({prompt: "select_account"});
  try { await fb.auth.signInWithPopup(fb.a, p); } catch (e) {
    if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"].includes(e.code)) return fb.auth.signInWithRedirect(fb.a, p);
    state.error = friendly(e); emit("mode");
  }
}
export async function signOut() {
  if (state.demo) { location.search = ""; return; }
  stopAll(); await fb.auth.signOut(fb.a);
}

function friendly(e) {
  const c = e && e.code || "";
  if (c === "auth/unauthorized-domain") return "הכתובת של האתר עדיין לא מורשית ב-Firebase (Authentication ⇠ Settings ⇠ Authorized domains).";
  if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return "";
  if (c === "permission-denied") return "אין הרשאה לקרוא את הנתונים.";
  return (e && e.message) || String(e);
}

async function onSignedIn(u) {
  const {fs, db} = fb;
  setMode("loading");
  let prof;
  try { prof = await fs.getDoc(fs.doc(db, "users", u.uid)); } catch (e) { state.error = friendly(e); return setMode("denied"); }
  const p = prof.exists() ? plain(prof.data()) : null;
  if (!p || p.active !== true || p.role === "contractor") {
    state.me = {uid: u.uid, email: u.email, name: u.displayName || ""};
    state.error = !p ? "המשתמש הזה לא רשום באפליקציה." : p.active !== true ? "המשתמש חסום באפליקציה." : "לקבלנים אין גישה למרכז הנתונים.";
    return setMode("denied");
  }
  // שם השולח – כמו userName באפליקציה: השם בפרופיל, אחרת השם מ-Google, אחרת תחילת המייל
  const name = String(p.name || "").trim() || u.displayName || String(u.email || "").split("@")[0];
  state.me = {uid: u.uid, email: u.email, name, role: p.role, photoURL: u.photoURL || ""};
  listenAll();
  setMode("ready");
}

function stopAll() { unsubs.forEach((f) => f()); unsubs = []; state.loaded = {}; }

function listen(key, q, map = (d) => ({id: d.id, ...plain(d.data({serverTimestamps: "estimate"}))})) {
  const {fs} = fb;
  unsubs.push(fs.onSnapshot(q, (snap) => {
    state[key] = snap.docs.map(map).filter(Boolean);
    state.loaded[key] = true;
    emit(key);
  }, (e) => { console.warn(key, e); state.loaded[key] = "error"; state.error = `${key}: ${friendly(e)}`; emit(key); }));
}

function listenAll() {
  const {fs, db} = fb;
  stopAll();
  listen("users", fs.collection(db, "users"));
  listen("mikvaot", fs.collection(db, "mikvaot"));
  listen("tasks", fs.collection(db, "tasks"));
  listen("renewals", fs.collection(db, "renewals"));
  listen("chat", fs.query(fs.collection(db, "chat"), fs.orderBy("createdAt", "desc"), fs.limit(CHAT_LIMIT)));
  // כל הביקורים מכל המקוואות (כולל ההיסטוריה שיובאה). המקווה – לפי הנתיב mikvaot/{id}/visits/{visitId}
  listen("visits", fs.collectionGroup(db, "visits"),
    (d) => ({id: d.id, mikvehId: d.ref.parent.parent ? d.ref.parent.parent.id : "", ...plain(d.data({serverTimestamps: "estimate"}))}));
  // בקשות האישור מכל המקוואות – רק מנהל / רב רשאים לקרוא את כולן יחד (כמו באפליקציה)
  if (["admin", "rabbi"].includes(state.me.role)) {
    listen("approvals", fs.collectionGroup(db, "approvals"),
      (d) => ({id: d.id, mikvehId: d.ref.parent.parent ? d.ref.parent.parent.id : "", ...plain(d.data({serverTimestamps: "estimate"}))}));
  } else state.loaded.approvals = true;
}

/** תמונות של מקווה אחד, ובקשות האישור שלו (לכרטיס המקווה). מחזיר פונקציה לעצירה. */
export function listenMikveh(id, cb) {
  if (state.demo) { cb({photos: demoPhotos(id), approvals: state.approvals.filter((a) => a.mikvehId === id)}); return () => {}; }
  const {fs, db} = fb;
  const out = {photos: [], approvals: []};
  const map = (d) => ({id: d.id, mikvehId: id, ...plain(d.data({serverTimestamps: "estimate"}))});
  const u1 = fs.onSnapshot(fs.query(fs.collection(db, "mikvaot", id, "photos"), fs.orderBy("createdAt", "desc")),
    (s) => { out.photos = s.docs.map(map); cb({...out}); }, (e) => console.warn("photos", e));
  const u2 = fs.onSnapshot(fs.collection(db, "mikvaot", id, "approvals"),
    (s) => { out.approvals = s.docs.map(map); cb({...out}); }, (e) => console.warn("approvals", e));
  return () => { u1(); u2(); };
}

// ---------- כתיבה: דיונים בלבד ----------

const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/** הקטנת תמונה ל-JPEG (עד 1600 פיקסלים) – כמו שהאפליקציה מעלה. */
async function toJpeg(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
}

/**
 * שליחת הודעה לדיונים – אותו מבנה בדיוק כמו sendMessage באפליקציה, כך שההודעה מופיעה שם מיד.
 * [mentions] – מזהי משתמשים שתויגו: כל אחד מקבל התראה אישית (בפעמון ובהתראת Push של האפליקציה).
 */
export async function sendMessage({text, file = null, mikveh = null, mentions = []}) {
  const me = state.me;
  const tagged = [...new Set(mentions)].filter((u) => u && u !== me.uid);
  if (state.demo) {
    state.chat = [{id: uuid(), text: text.trim(), imageUrl: file ? URL.createObjectURL(file) : "", senderUid: me.uid, senderName: me.name,
      mikvehId: mikveh ? mikveh.id : "", mikvehName: mikveh ? mikveh.name : "", createdAt: new Date(), mentions: tagged}, ...state.chat];
    emit("chat"); return;
  }
  const {fs, db, st, storage} = fb;
  let imageUrl = "";
  if (file) {
    const blob = await toJpeg(file);
    const ref = st.ref(storage, `chat/${uuid()}.jpg`);
    await st.uploadBytes(ref, blob, {contentType: "image/jpeg"});
    imageUrl = await st.getDownloadURL(ref);
  }
  await fs.addDoc(fs.collection(db, "chat"), {
    text: text.trim(), imageUrl, senderUid: me.uid, senderName: me.name,
    mikvehId: mikveh ? mikveh.id : "", mikvehName: mikveh ? mikveh.name : "",
    createdAt: fs.serverTimestamp(), mentions: tagged,
  });
  if (!tagged.length) return;
  const preview = (text.trim() || (imageUrl ? "📷 תמונה" : "")).slice(0, 200);
  const batch = fs.writeBatch(db);
  for (const r of tagged) {
    batch.set(fs.doc(fs.collection(db, "notifications")), {
      recipientUid: r, senderUid: me.uid, senderName: me.name, type: "mention",
      title: `${me.name} תייג/ה אותך בצ'אט`, body: preview,
      mikvehId: mikveh ? mikveh.id : "", mikvehName: mikveh ? mikveh.name : "",
      read: false, createdAt: fs.serverTimestamp(),
    });
  }
  await batch.commit().catch((e) => console.warn("notifications", e)); // ההודעה כבר נשלחה; התראה שנכשלה לא מבטלת אותה
}

// ---------- מצב הדגמה ----------

let demoPhotos = () => [];
async function startDemo(notConfigured) {
  const demo = await import("./demo.js");
  demoPhotos = demo.photos;
  Object.assign(state, demo.generate(), {demo: true, notConfigured});
  state.me = {uid: "u_admin", name: "שלמה כהן", email: "", role: "admin"};
  for (const k of ["users", "mikvaot", "visits", "tasks", "renewals", "chat", "approvals"]) state.loaded[k] = true;
  setMode("ready");
  // "עדכונים חיים" גם בהדגמה: מדי פעם נכנס ביקור חדש
  const tick = () => emit(demo.tick(state));
  setTimeout(() => { tick(); setInterval(tick, 15000); }, 6000);
}
