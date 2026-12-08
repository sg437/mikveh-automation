/** מרכז הנתונים: מסך כניסה, תפריט, ניתוב בין המסכים ועדכון חי. */
import {state, start, onChange, signIn, signOut} from "./data.js";
import {buildEvents, fmtHebShort, dayStart, listedAsActive, certStatus, DAY_NAMES, weekday, ilParts} from "./model.js";
import {ROLE} from "./labels.js";
import {esc, $, ago, icon, num} from "./ui.js";
import {hideTip} from "./charts.js";
import * as dash from "./views/dash.js";
import * as workers from "./views/workers.js";
import * as mikvaot from "./views/mikvaot.js";
import * as map from "./views/map.js";
import * as chat from "./views/chat.js";
import * as reports from "./views/reports.js";
import {openMikveh} from "./views/mikveh-card.js";
import {onData, headerButtons, initNews} from "./news.js";

const VIEWS = [
  ["dash", "דף הבית", dash, "visit"],
  ["mikvaot", "מאגר המקוואות", mikvaot, "otzar"],
  ["workers", "עובדים ורבנים", workers, "people"],
  ["map", "מפה", map, "map"],
  ["chat", "דיונים", chat, "chat"],
  ["reports", "דוחות וייצוא", reports, "total"],
];
/** המספרים שליד כל פריט בתפריט. */
function navCounts() {
  const today = dayStart(new Date());
  return {
    mikvaot: num(state.mikvaot.length),
    workers: num(state.users.filter((u) => u.active !== false && u.role !== "contractor").length),
    chat: num(state.chat.filter((c) => c.createdAt >= today).length),
    map: num(state.mikvaot.filter((m) => m.lat != null || m.geoLat != null).length),
  };
}
function paintNav() {
  const n = navCounts();
  document.querySelectorAll("[data-n]").forEach((el) => { el.textContent = n[el.dataset.n] ?? ""; el.hidden = !n[el.dataset.n]; });
}

// ---------- המודל המחושב (מחושב מחדש רק כשהנתונים השתנו) ----------
let version = 0, cached = null, cachedAt = -1;
const model = () => {
  if (cachedAt !== version) { cached = buildEvents(state); cachedAt = version; }
  return cached;
};
export const ctx = {
  state, model,
  go: (h) => { location.hash = h; },
  openMikveh: (id) => openMikveh(id, ctx),
  openWorker: (key) => { location.hash = `#/workers/${encodeURIComponent(key)}`; },
};

const root = $("#root");
let current = null, currentKey = "", shellBuilt = false;

function gate(html) { shellBuilt = false; current = null; currentKey = ""; root.innerHTML = `<div class="gate"><div class="box">${html}</div></div>`; }

function renderMode() {
  if (state.mode === "loading") return gate(`<div class="spin"></div><p>טוען נתונים מהאפליקציה…</p>`);
  if (state.mode === "signin") {
    gate(`<h1>מרכז הנתונים</h1><p>פיקוח מקוואות – כל הנתונים מהאפליקציה, בזמן אמת</p>
      <button class="gbtn" id="go"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>כניסה עם Google</button>
      <p style="font-size:12px;margin-top:18px">נכנסים עם אותו חשבון של האפליקציה. רק עובדים, רבנים ומנהלים פעילים.</p>
      ${state.error ? `<p class="banner err">${esc(state.error)}</p>` : ""}`);
    $("#go").onclick = signIn;
    return;
  }
  if (state.mode === "denied") {
    gate(`<h1>אין גישה</h1><p>${esc(state.error)}</p><p style="font-size:12px">${esc(state.me && state.me.email || "")}</p>
      <button class="ghost" id="out">כניסה עם חשבון אחר</button>`);
    $("#out").onclick = signOut;
    return;
  }
  if (!shellBuilt) buildShell();
  route();
}

function buildShell() {
  shellBuilt = true;
  const now = new Date();
  const navLinks = VIEWS.map(([k, l, , ic]) => `<a href="#/${k}" data-k="${k}">${icon(ic)}<span>${l}</span><span class="n" data-n="${k}"></span></a>`).join("");
  const p = ilParts(now);
  root.innerHTML = `
    <header class="top">
      <h1><b>טהרת המשפחה</b> · מרכז הנתונים<small>פיקוח מקוואות – הכול חי מהאפליקציה</small></h1>
      <nav aria-label="מסכים">${VIEWS.map(([k, l]) => `<a href="#/${k}" data-k="${k}">${l}</a>`).join("")}</nav>
      <span class="grow"></span>
      <span class="today">היום: ${esc(fmtHebShort(now))} · ${String(p.d).padStart(2, "0")}.${String(p.m).padStart(2, "0")}.${p.y}</span>
      ${headerButtons()}
      <span class="live-dot" title="מחובר בזמן אמת למסד הנתונים של האפליקציה"><i></i><span id="upd">חי</span></span>
      <span class="me"><span class="avatar">${esc((state.me.name || "?").trim().charAt(0))}</span><span>${esc(state.me.name)} <small style="opacity:.75">(${esc(ROLE[state.me.role] || "")})</small></span></span>
      <button class="btn-out" id="out">${state.demo ? "יציאה מההדגמה" : "יציאה"}</button>
    </header>
    <div class="layout">
      <aside class="side" aria-label="תפריט">${navLinks}
        <div class="grp">מקורות</div>
        <a href="../" target="_blank" rel="noopener">${icon("chat")}<span>דיווחי וואטסאפ (המערכת הקיימת)</span></a>
      </aside>
      <main id="main-wrap" style="flex:1;min-width:0">
        ${state.demo ? `<div class="banner" style="margin:12px 16px 0">מצב הדגמה – הנתונים כאן מדומים.${state.notConfigured
          ? " החיבור לאפליקציה יופעל אחרי שיוזנו פרטי ה-Web App של Firebase בקובץ live/js/config.js." : ""}</div>` : ""}
        <div id="err"></div>
        <div id="main" style="padding:16px 18px 60px;max-width:1500px;margin:0 auto"></div>
      </main>
    </div>`;
  $("#out").onclick = signOut;
  initNews(ctx);
  paintNav();
  setInterval(() => { const u = $("#upd"); if (u && state.updatedAt) u.textContent = `עודכן ${ago(state.updatedAt)}`; }, 15000);
}

function route() {
  const [, key = "dash", ...rest] = (location.hash || "#/dash").split("/");
  const v = VIEWS.find((x) => x[0] === key) || VIEWS[0];
  document.querySelectorAll(".top nav a, .side a[data-k]").forEach((a) => a.classList.toggle("on", a.dataset.k === v[0]));
  const arg = rest.map(decodeURIComponent).join("/");
  const routeKey = v[0] + "/" + arg;
  if (routeKey === currentKey && current) return;
  hideTip();
  if (current && current.unmount) current.unmount();
  currentKey = routeKey;
  current = v[2];
  const main = $("#main");
  main.innerHTML = "";
  window.scrollTo(0, 0);
  current.mount(main, ctx, arg);
}

onChange((what) => {
  if (what === "mode") return renderMode();
  version++;
  if (state.mode !== "ready" || !shellBuilt) return renderMode();
  const u = $("#upd"); if (u) u.textContent = "עודכן עכשיו";
  const e = $("#err"); if (e) e.innerHTML = state.error ? `<div class="banner err" style="margin:12px 16px 0">${esc(state.error)}</div>` : "";
  paintNav();
  if (current && current.update) current.update(ctx, what);
  document.dispatchEvent(new CustomEvent("live-data", {detail: what}));
  onData();
});
addEventListener("hashchange", () => { if (shellBuilt) route(); });
start();
