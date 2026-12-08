/**
 * עדכונים חיים: כשמגיע מהאפליקציה משהו חדש (ביקור, חידוש תעודה, טיפול בתקלה, משימה, בקשת אישור, הודעה בדיונים, מקווה חדש)
 * קופצת הודעה על המסך, הפעמון בכותרת סופר, ואם החלון ברקע – גם התראה של הדפדפן (אם אושרה) ומספר בכותרת הלשונית.
 * בנוסף: התקנה כאפליקציה, והודעה "יש גרסה חדשה – לעדכן" כשעולה גרסה חדשה של מרכז הנתונים.
 * הכול כאן קריאה בלבד – שום דבר לא נכתב לאפליקציה.
 */
import {state} from "./data.js";
import {fmtTime} from "./model.js";
import {describeAction} from "./labels.js";
import {esc, $, icon} from "./ui.js";

const COLORS = {visit: "#257de0", renewal: "#00b894", fix: "#008a17", task: "#6a4ce2", approval: "#f47230", chat: "#ee7fac", mikveh: "#123C5A", issue: "#ec4647"};
const ICON_OF = {visit: "visit", renewal: "renewal", fix: "fix", task: "task", approval: "approval", chat: "chat", mikveh: "build", issue: "alert"};
const MAX_TOASTS = 4, TOAST_MS = 9000, LOG_MAX = 60;

let ctx = null;
const log = [];          // העדכונים מאז שהמסך נפתח (החדש למעלה)
let unread = 0, hiddenNew = 0;
const baseTitle = document.title;

// ---------- זיהוי מה חדש ----------

const seen = {};         // key → Map(id → חתימה)
const mkName = (id, fallback = "") => (state.mikvaot.find((m) => m.id === id) || {}).name || fallback || "";
const fixesOf = (v) => (v.issues || []).reduce((n, i) => n + (i.fixes || []).length, 0);
const recent = (d) => d instanceof Date && Date.now() - d.getTime() < 3 * 864e5; // רק פעולות מהימים האחרונים (לא ייבוא היסטוריה)

const WATCH = {
  visits: {
    sig: (v) => fixesOf(v),
    added: (v) => {
      if (String(v.id).startsWith("auto-") || !recent(v.visitDate)) return null;
      const types = String(v.type || "").split(",").map((t) => t.trim()).filter(Boolean);
      if (types.length === 1 && types[0] === "חידוש תעודה") return null; // יופיע כחידוש תעודה
      const n = (v.issues || []).length;
      return {cat: n ? "issue" : "visit", title: n ? `ביקור עם ${n} תקלות` : "ביקור חדש", mikvehId: v.mikvehId,
        text: [mkName(v.mikvehId, v.mikvehName), v.workerName, types.join(", ")].filter(Boolean).join(" · ")};
    },
    changed: (v, before) => {
      if (fixesOf(v) <= before) return null;
      const f = (v.issues || []).flatMap((i) => (i.fixes || []).map((x) => ({...x, issue: i.text}))).sort((a, b) => (b.at || 0) - (a.at || 0))[0] || {};
      return {cat: "fix", title: "טיפול בתקלה", mikvehId: v.mikvehId,
        text: [mkName(v.mikvehId, v.mikvehName), f.byName, f.issue].filter(Boolean).join(" · ")};
    },
  },
  renewals: {
    added: (r) => ({cat: "renewal", title: "חידוש תעודה", mikvehId: r.mikvehId, text: [mkName(r.mikvehId, r.mikvehName), r.byName].filter(Boolean).join(" · ")}),
  },
  tasks: {
    sig: (t) => t.status || "",
    added: (t) => ({cat: "task", title: "משימה חדשה", mikvehId: t.mikvehId,
      text: [mkName(t.mikvehId, t.mikvehName), t.reason || t.kind, t.assigneeName && `ל${t.assigneeName}`].filter(Boolean).join(" · ")}),
    changed: (t, before) => (t.status === "done" && before !== "done"
      ? {cat: "task", title: "משימה הושלמה", mikvehId: t.mikvehId, text: [mkName(t.mikvehId, t.mikvehName), t.doneByName || t.assigneeName, t.reason || t.kind].filter(Boolean).join(" · ")}
      : null),
  },
  approvals: {
    sig: (a) => a.status || "",
    added: (a) => ({cat: "approval", title: "בקשת אישור חדשה", mikvehId: a.mikvehId,
      text: [mkName(a.mikvehId, a.mikvehName), a.requestedByName || a.byName, describeAction(a.actionId || a.id || "")].filter(Boolean).join(" · ")}),
    changed: (a, before) => (a.status !== before && (a.status === "approved" || a.status === "rejected")
      ? {cat: "approval", title: a.status === "approved" ? "בקשה אושרה" : "בקשה נדחתה", mikvehId: a.mikvehId,
        text: [mkName(a.mikvehId, a.mikvehName), a.decidedByName, describeAction(a.actionId || a.id || "")].filter(Boolean).join(" · ")}
      : null),
  },
  chat: {
    added: (c) => (c.senderUid === (state.me && state.me.uid) ? null
      : {cat: "chat", title: `הודעה מ${c.senderName || "?"}`, mikvehId: "", go: "#/chat",
        text: [c.mikvehName && `[${c.mikvehName}]`, c.text || (c.imageUrl ? "📷 תמונה" : "")].filter(Boolean).join(" ")}),
  },
  mikvaot: {
    added: (m) => ({cat: "mikveh", title: "מקווה חדש נוסף", mikvehId: m.id, text: [m.name, m.city].filter(Boolean).join(" · ")}),
  },
};

/** נקרא בכל שינוי בנתונים. בטעינה הראשונה של כל אוסף רק זוכרים מה יש. */
function detect() {
  const out = [];
  for (const [key, w] of Object.entries(WATCH)) {
    if (state.loaded[key] !== true) continue;
    const list = state[key] || [];
    const sig = w.sig || (() => "");
    if (!seen[key]) { seen[key] = new Map(list.map((d) => [d.id, sig(d)])); continue; }
    const prev = seen[key], next = new Map();
    for (const d of list) {
      const s = sig(d);
      next.set(d.id, s);
      let item = null;
      if (!prev.has(d.id)) item = w.added(d);
      else if (w.changed && prev.get(d.id) !== s) item = w.changed(d, prev.get(d.id));
      if (item) out.push(item);
    }
    seen[key] = next;
  }
  return out;
}

// ---------- תצוגה ----------

function toastHost() {
  let h = $("#toasts");
  if (!h) { h = document.createElement("div"); h.id = "toasts"; h.className = "toasts"; h.setAttribute("aria-live", "polite"); document.body.appendChild(h); }
  return h;
}
function closeToast(el) { if (!el.isConnected) return; el.classList.add("out"); setTimeout(() => el.remove(), 300); }

function showToast(it) {
  const h = toastHost();
  while (h.querySelectorAll(".toast:not(.upd)").length >= MAX_TOASTS) closeToast(h.querySelector(".toast:not(.upd)"));
  const el = document.createElement("div");
  el.className = "toast";
  el.style.setProperty("--c", COLORS[it.cat] || "#257de0");
  el.innerHTML = `<span class="t-ic">${icon(ICON_OF[it.cat] || "total")}</span>
    <span class="t-tx"><b>${esc(it.title)}</b><span>${esc(it.text)}</span><small>${esc(fmtTime(it.at))} · עכשיו מהאפליקציה</small></span>
    <button class="t-x" aria-label="סגירה">×</button>`;
  el.querySelector(".t-x").onclick = (e) => { e.stopPropagation(); closeToast(el); };
  el.onclick = () => { open(it); closeToast(el); };
  let timer = setTimeout(() => closeToast(el), TOAST_MS);
  el.onmouseenter = () => clearTimeout(timer);
  el.onmouseleave = () => { timer = setTimeout(() => closeToast(el), 3000); };
  h.appendChild(el);
}

function open(it) {
  it.read = true;
  if (it.go) location.hash = it.go;
  else if (it.mikvehId && ctx) ctx.openMikveh(it.mikvehId);
  paintBell();
}

function paintBell() {
  const b = $("#bell");
  if (!b) return;
  const c = b.querySelector(".cnt");
  c.textContent = unread > 99 ? "99+" : unread;
  c.hidden = !unread;
  const p = $("#newspanel");
  if (p) paintPanel(p);
}

function paintPanel(p) {
  const list = p.querySelector(".list");
  list.innerHTML = log.length ? log.map((it, i) => `<div class="it${it.read ? "" : " unread"}" data-i="${i}" style="--c:${COLORS[it.cat] || "#257de0"}">
      <span class="t-ic">${icon(ICON_OF[it.cat] || "total")}</span>
      <span><b>${esc(it.title)}</b><span>${esc(it.text)}</span><small>${esc(fmtTime(it.at))}</small></span></div>`).join("")
    : `<div class="empty">עדיין לא הגיעו עדכונים מאז שנפתח המסך.<br>כל ביקור, חידוש, תקלה, משימה או הודעה חדשה מהאפליקציה יופיעו כאן מיד.</div>`;
  list.querySelectorAll(".it").forEach((el) => { el.onclick = () => { open(log[+el.dataset.i]); togglePanel(false); }; });
  const nb = p.querySelector("#notif");
  if (nb) {
    const perm = "Notification" in window ? Notification.permission : "unsupported";
    nb.hidden = perm === "granted" || perm === "unsupported";
    nb.textContent = perm === "denied" ? "התראות חסומות בדפדפן" : "הפעלת התראות כשהחלון ברקע";
    nb.disabled = perm === "denied";
  }
}

function togglePanel(force) {
  let p = $("#newspanel");
  const want = force ?? !p;
  if (!want) { if (p) p.remove(); return; }
  if (p) return;
  p = document.createElement("div");
  p.id = "newspanel"; p.className = "newspanel";
  p.innerHTML = `<header>${icon("bell")}<span>עדכונים מהאפליקציה</span><span class="grow"></span>
    <button id="notif" hidden></button><button id="markall">סימון הכול כנקרא</button></header><div class="list"></div>`;
  document.body.appendChild(p);
  p.querySelector("#markall").onclick = () => { log.forEach((x) => { x.read = true; }); unread = 0; paintBell(); };
  p.querySelector("#notif").onclick = async () => { try { await Notification.requestPermission(); } catch (_) { /* לא נתמך */ } paintPanel(p); };
  unread = 0;
  paintBell();
  setTimeout(() => document.addEventListener("click", function off(e) {
    if (!p.isConnected) return document.removeEventListener("click", off);
    if (!p.contains(e.target) && !e.target.closest("#bell")) { togglePanel(false); document.removeEventListener("click", off); }
  }), 0);
}

function systemNotify(items) {
  if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
  const it = items[0];
  const title = items.length > 1 ? `${items.length} עדכונים חדשים מהאפליקציה` : it.title;
  const body = items.length > 1 ? items.slice(0, 3).map((x) => x.title + ": " + x.text).join("\n") : it.text;
  try {
    const n = new Notification(title, {body, icon: "../icon-192.png", tag: "live-news", renotify: true, dir: "rtl", lang: "he"});
    n.onclick = () => { window.focus(); open(it); n.close(); };
  } catch (_) { /* בחלק מהמכשירים אפשר רק דרך עובד הרקע – לא חובה */ }
}

/** מדגיש לרגע כרטיסים במסך שהנתונים שלהם התעדכנו. */
function flashMain() {
  const els = document.querySelectorAll("#main .kpi, #main .lists .card");
  els.forEach((el) => { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); });
}

export function onData() {
  const items = detect();
  if (!items.length) return;
  const now = new Date();
  items.forEach((x) => { x.at = now; x.read = false; });
  log.unshift(...items.slice().reverse());
  log.length = Math.min(log.length, LOG_MAX);
  unread += items.length;
  if (items.length > 6) {
    showToast({cat: items[0].cat, title: `${items.length} עדכונים חדשים מהאפליקציה`, text: "פתחו את הפעמון למעלה כדי לראות את כולם", at: now, go: ""});
  } else items.forEach(showToast);
  if (!$("#newspanel")) {
    const b = $("#bell");
    if (b) { b.classList.remove("ringing"); void b.offsetWidth; b.classList.add("ringing"); }
  }
  paintBell();
  flashMain();
  if (document.hidden) { hiddenNew += items.length; document.title = `(${hiddenNew}) ${baseTitle}`; }
  systemNotify(items);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) { hiddenNew = 0; document.title = baseTitle; } });

// ---------- התקנה כאפליקציה ----------

let deferredPrompt = null;
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredPrompt = e; paintInstall(); });
addEventListener("appinstalled", () => { deferredPrompt = null; paintInstall(); });

function paintInstall() {
  const b = $("#install");
  if (b) b.hidden = standalone() || !(deferredPrompt || isIOS());
}
async function install() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => null);
    deferredPrompt = null; paintInstall();
    return;
  }
  const tip = document.createElement("div");
  tip.className = "installtip";
  tip.innerHTML = `<div class="box"><h3>התקנה באייפון / אייפד</h3>
    1. פותחים את האתר בדפדפן <b>Safari</b>.<br>2. לוחצים על כפתור <b>השיתוף</b> (ריבוע עם חץ למעלה).<br>
    3. בוחרים <b>"הוספה למסך הבית"</b> ← <b>"הוסף"</b>.<br>מרכז הנתונים יופיע כאייקון ויפתח במסך מלא, כמו אפליקציה.
    <div><button>הבנתי</button></div></div>`;
  tip.onclick = (e) => { if (e.target === tip || e.target.tagName === "BUTTON") tip.remove(); };
  document.body.appendChild(tip);
}

// ---------- גרסה חדשה ----------

let myVersion = null, updShown = false;
async function checkVersion() {
  if (updShown) return;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, {cache: "no-store"});
    if (!r.ok) return;
    const {v} = await r.json();
    if (myVersion == null) { myVersion = v; return; }
    if (v && v !== myVersion) showUpdate();
  } catch (_) { /* אין רשת כרגע – ננסה שוב */ }
}
function showUpdate() {
  updShown = true;
  const el = document.createElement("div");
  el.className = "toast upd";
  el.innerHTML = `<span class="t-ic">${icon("refresh")}</span><span class="t-tx"><b>יש גרסה חדשה של מרכז הנתונים</b>
    <span>לחצו "עדכון" כדי לטעון אותה (הנתונים לא נפגעים).</span>
    <span class="t-act"><button id="doupd">עדכון עכשיו</button><button class="ghost2" id="later">אחר כך</button></span></span>`;
  toastHost().appendChild(el);
  el.querySelector("#doupd").onclick = () => location.reload();
  el.querySelector("#later").onclick = () => { closeToast(el); updShown = false; myVersion = null; setTimeout(checkVersion, 30 * 60e3); };
}

// ---------- חיבור לכותרת ----------

/** הכפתורים שבכותרת: עדכונים (פעמון) והתקנה. */
export const headerButtons = () =>
  `<button class="hbtn" id="install" hidden title="התקנת מרכז הנתונים כאפליקציה במחשב או בטלפון">${icon("install")}<span class="lbl">התקנה כאפליקציה</span></button>
   <button class="hbtn" id="bell" title="עדכונים מהאפליקציה" aria-label="עדכונים">${icon("bell")}<span class="cnt" hidden></span></button>`;

export function initNews(c) {
  ctx = c;
  const b = $("#bell");
  if (b) b.onclick = (e) => { e.stopPropagation(); togglePanel(); };
  const i = $("#install");
  if (i) i.onclick = install;
  paintInstall();
  paintBell();
}

checkVersion();
setInterval(checkVersion, 5 * 60e3);
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkVersion(); });
