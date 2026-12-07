/**
 * דיונים – אותו מקום בדיוק כמו "דיונים" באפליקציה (אוסף chat): מה שנכתב כאן מופיע שם מיד, ולהפך.
 * תיוג (@שם) שולח למתויג התראה אישית באפליקציה, כמו תיוג מהאפליקציה עצמה.
 */
import {sendMessage, state} from "../data.js";
import {fmtDay, fmtTime, dayKey} from "../model.js";
import {esc, $, num, ago} from "../ui.js";
import {ROLE} from "../labels.js";

let host, ctx, thread = "all", mentions = new Map(), file = null, draft = "", pickMikveh = "";

export function mount(el, c, a) {
  host = el; ctx = c; thread = a || "all"; mentions = new Map(); file = null; draft = ""; pickMikveh = "";
  host.innerHTML = `<div class="page-title"><h2>דיונים</h2><span class="sub">משותף עם האפליקציה – כותבים כאן, רואים שם (ולהפך)</span></div>
    <div class="chat"><nav class="threads" aria-label="שרשורים"></nav><section class="conv"><header></header><div class="msgs" aria-live="polite"></div>
    <form class="compose" autocomplete="off">
      <div class="row mk-row"></div>
      <div style="position:relative"><textarea name="t" rows="2" placeholder="כתיבת הודעה… (@ לתיוג)"></textarea><div class="suggest hidden"></div></div>
      <div class="row"><label class="ghost" style="cursor:pointer">📷 תמונה<input type="file" accept="image/*" hidden name="f"></label>
        <span class="file-name" style="font-size:12px;color:#55657a"></span><span class="tagged" style="font-size:12px;color:#1a5aa6"></span>
        <span style="flex:1"></span><span class="err" style="color:#b52a2a;font-size:12px"></span>
        <button class="primary" type="submit">שליחה</button></div>
    </form></section></div>`;
  wire();
  draw();
}
export function update(c, what) { if (what === "chat" || what === "mikvaot" || what === "users") draw(); }

const staff = () => state.users.filter((u) => u.active !== false && u.role !== "contractor" && u.id !== state.me.uid)
  .sort((a, b) => String(a.name).localeCompare(String(b.name), "he"));

function draw() {
  const mk = new Map(state.mikvaot.map((m) => [m.id, m]));
  // שרשורים: לפי מקווה, מהאחרון
  const last = new Map();
  for (const c of state.chat) { const k = c.mikvehId || "general"; if (!last.has(k)) last.set(k, c); }
  const threads = [["all", "כל ההודעות", state.chat[0]], ["general", "כללי (בלי מקווה)", last.get("general")],
    ...[...last.entries()].filter(([k]) => k !== "general").map(([k, c]) => [k, (mk.get(k) || {}).name || c.mikvehName || "מקווה", c])];
  if (thread !== "all" && thread !== "general" && !last.has(thread) && mk.has(thread)) threads.splice(2, 0, [thread, mk.get(thread).name, null]);
  $(".threads", host).innerHTML = threads.map(([k, l, c]) => `<button type="button" data-th="${esc(k)}" class="${thread === k ? "on" : ""}">
    <b>${esc(l)}</b><small>${c ? esc(`${c.senderName}: ${c.text || "📷"}`) + " · " + esc(ago(c.createdAt)) : "אין הודעות עדיין"}</small></button>`).join("");

  const list = state.chat.filter((c) => thread === "all" || (thread === "general" ? !c.mikvehId : c.mikvehId === thread));
  const title = threads.find((t) => t[0] === thread);
  $(".conv header", host).innerHTML = `<b>${esc(title ? title[1] : "")}</b><span style="color:#8593a3;font-size:12px">${num(list.length)} הודעות</span>
    ${thread !== "all" && thread !== "general" ? `<button type="button" class="ghost" data-card="${esc(thread)}">כרטיס המקווה</button>` : ""}`;
  const names = staff().map((u) => u.name).filter(Boolean).sort((a, b) => b.length - a.length);
  let html = "", prevDay = "";
  // column-reverse: הראשון ב-DOM מוצג למטה – לכן מהחדש לישן
  for (let i = 0; i < Math.min(list.length, 400); i++) {
    const c = list[i];
    const dk = c.createdAt ? dayKey(c.createdAt) : "";
    const next = list[i + 1];
    html += `<div class="msg ${c.senderUid === state.me.uid ? "mine" : ""}">
      <div class="who">${esc(c.senderName)}</div>
      ${thread === "all" && c.mikvehName ? `<div class="mk"><a href="#/chat/${encodeURIComponent(c.mikvehId)}">${esc(c.mikvehName)}</a></div>` : ""}
      ${c.text ? `<div class="txt">${highlight(c.text, names)}</div>` : ""}
      ${c.imageUrl ? `<a href="${esc(c.imageUrl)}" target="_blank" rel="noopener"><img src="${esc(c.imageUrl)}" alt="תמונה" loading="lazy"></a>` : ""}
      <div class="when">${esc(c.createdAt ? fmtTime(c.createdAt) : "שולח…")}</div></div>`;
    if (!next || (next.createdAt && dayKey(next.createdAt) !== dk)) html += `<div class="day-sep">${esc(c.createdAt ? fmtDay(c.createdAt) : "")}</div>`;
    prevDay = dk;
  }
  $(".msgs", host).innerHTML = html || `<p class="empty">אין הודעות</p>`;
  // בחירת מקווה להודעה – רק בשרשור "כל ההודעות"
  const row = $(".mk-row", host);
  if (thread === "all") {
    if (!row.firstChild) {
      row.innerHTML = `<label class="sel"><span>על מקווה (לא חובה)</span><input class="inp" list="mk-list" name="mk" placeholder="שם המקווה…" style="min-width:240px"></label>
        <datalist id="mk-list">${state.mikvaot.map((m) => `<option value="${esc(m.name)}${m.city ? " – " + esc(m.city) : ""}">`).join("")}</datalist>`;
    }
  } else row.innerHTML = "";
}

function highlight(text, names) {
  let out = esc(text);
  for (const n of names) out = out.split("@" + esc(n)).join(`<span class="mention">@${esc(n)}</span>`);
  return out;
}

function wire() {
  const form = $(".compose", host), ta = $("textarea", form), sug = $(".suggest", form);
  host.addEventListener("click", (e) => {
    const t = e.target.closest("[data-th]");
    if (t) { location.hash = t.dataset.th === "all" ? "#/chat" : `#/chat/${encodeURIComponent(t.dataset.th)}`; return; }
    const c = e.target.closest("[data-card]");
    if (c) ctx.openMikveh(c.dataset.card);
  });
  let sel = 0, matches = [], atPos = -1;
  const closeSug = () => { sug.classList.add("hidden"); atPos = -1; };
  ta.addEventListener("input", () => {
    draft = ta.value;
    const pos = ta.selectionStart;
    const m = /@([^\s@]{0,20})$/.exec(ta.value.slice(0, pos));
    if (!m) return closeSug();
    atPos = pos - m[0].length;
    const q = m[1];
    matches = staff().filter((u) => String(u.name).includes(q)).slice(0, 8);
    if (!matches.length) return closeSug();
    sel = 0;
    sug.innerHTML = matches.map((u, i) => `<button type="button" data-u="${esc(u.id)}" class="${i === sel ? "on" : ""}">${esc(u.name)} <small style="color:#8593a3">${esc(ROLE[u.role] || "")}</small></button>`).join("");
    sug.style.bottom = "100%"; sug.style.insetInlineStart = "0";
    sug.classList.remove("hidden");
  });
  const pick = (u) => {
    const pos = ta.selectionStart;
    ta.value = ta.value.slice(0, atPos) + "@" + u.name + " " + ta.value.slice(pos);
    mentions.set(u.id, u.name);
    showTagged();
    closeSug(); ta.focus();
  };
  sug.addEventListener("click", (e) => { const b = e.target.closest("[data-u]"); if (b) pick(matches.find((u) => u.id === b.dataset.u)); });
  ta.addEventListener("keydown", (e) => {
    if (!sug.classList.contains("hidden")) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
        [...sug.children].forEach((b, i) => b.classList.toggle("on", i === sel)); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(matches[sel]); return; }
      if (e.key === "Escape") return closeSug();
    }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
  });
  const showTagged = () => { $(".tagged", form).textContent = mentions.size ? `מתויגים: ${[...mentions.values()].join(", ")}` : ""; };
  form.addEventListener("change", (e) => {
    if (e.target.name === "f") { file = e.target.files[0] || null; $(".file-name", form).textContent = file ? file.name : ""; }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = ta.value;
    if (!text.trim() && !file) return;
    let mikveh = null;
    if (thread !== "all" && thread !== "general") mikveh = state.mikvaot.find((m) => m.id === thread) || null;
    if (thread === "all") {
      const v = (form.mk && form.mk.value || "").trim();
      if (v) {
        mikveh = state.mikvaot.find((m) => `${m.name}${m.city ? " – " + m.city : ""}` === v) || state.mikvaot.find((m) => m.name === v);
        if (!mikveh) { $(".err", form).textContent = "לא נמצא מקווה בשם הזה – בחרו מהרשימה או השאירו ריק"; return; }
      }
    }
    // תיוג נשמר רק אם השם עדיין מופיע בטקסט
    const tagged = [...mentions.entries()].filter(([, n]) => text.includes("@" + n)).map(([id]) => id);
    const btn = $("button[type=submit]", form);
    btn.disabled = true; $(".err", form).textContent = "";
    try {
      await sendMessage({text, file, mikveh, mentions: tagged});
      ta.value = ""; draft = ""; file = null; mentions = new Map(); showTagged();
      $(".file-name", form).textContent = ""; form.f.value = ""; if (form.mk) form.mk.value = "";
    } catch (err) {
      $(".err", form).textContent = "השליחה נכשלה: " + (err.code === "permission-denied" ? "אין הרשאה" : err.message || err);
    } finally { btn.disabled = false; ta.focus(); }
  });
}
