/** כרטיס מקווה מלא (מגירה): פרטים, מיקום, ביקורים, תקלות, חידושים, משימות, שלבי פיקוח, תמונות ודיונים. */
import {certStatus, CERT_LABEL, mikvehState, mikvehPoint, otzarotOf, itemLabel, checksText, migrateVisit, fmtDay as fmtG, fmtDateTime as fmtGT, fmtHebShort, fmtTime} from "../model.js";
// תאריכים בכרטיס – עברי, ולידו לועזי
const fmtDay = (d) => (d ? `${fmtHebShort(d)} (${fmtG(d)})` : "");
const fmtDateTime = (d) => (d ? `${fmtHebShort(d)} ${fmtTime(d)}` : "");
import {listenMikveh, state} from "../data.js";
import {esc, badge, $, num} from "../ui.js";
import {REGION, SETTLEMENT, OWNERSHIP, ACCESS, KELIM, FILTER, POI, OTZAR, TASK_KIND, URGENCY, APPROVAL, RENOVATED_WITHIN, RENOVATOR,
  checklistStages, yesNo, good, label} from "../labels.js";
import {loadLeaflet, baseLayer, wazeUrl, gmapsUrl} from "./leaflet.js";
import {columns} from "./mikvaot.js";

let open = null;

export function openMikveh(id, ctx) {
  close();
  const bg = document.createElement("div");
  bg.className = "drawer-bg";
  const d = document.createElement("aside");
  d.className = "drawer";
  d.setAttribute("role", "dialog");
  d.setAttribute("aria-modal", "true");
  document.body.append(bg, d);
  let tab = "info", extra = {photos: [], approvals: []};
  const stop = listenMikveh(id, (x) => { extra = x; if (["photos", "stages"].includes(tab)) render(); });
  const onData = () => render();
  document.addEventListener("live-data", onData);
  const onKey = (e) => e.key === "Escape" && close();
  addEventListener("keydown", onKey);
  open = {close: () => { stop(); document.removeEventListener("live-data", onData); removeEventListener("keydown", onKey); bg.remove(); d.remove(); open = null; }};
  bg.onclick = close;

  function render() {
    const m = state.mikvaot.find((x) => x.id === id);
    if (!m) { d.innerHTML = `<header><h2>המקווה לא נמצא</h2><button class="x" aria-label="סגירה">✕</button></header>`; $(".x", d).onclick = close; return; }
    const visits = state.visits.filter((v) => v.mikvehId === id).map(migrateVisit).sort((a, b) => (b.visitDate || 0) - (a.visitDate || 0));
    const renewals = state.renewals.filter((r) => r.mikvehId === id).sort((a, b) => (b.at || 0) - (a.at || 0));
    const tasks = state.tasks.filter((t) => t.mikvehId === id).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const chat = state.chat.filter((c) => c.mikvehId === id);
    const stages = checklistStages(m);
    const hasStages = stages.length || Object.keys(m.checklist || {}).length;
    const cs = certStatus(m);
    const tabs = [["info", "פרטים ומיקום"], ["visits", `ביקורים (${visits.length})`], ["issues", `תקלות ואוצרות (${(m.openIssueItems || []).length + (m.replaceItems || []).length})`],
      ["renewals", `חידושי תעודה (${renewals.length})`], ["tasks", `משימות (${tasks.length})`], ...(hasStages ? [["stages", "שלבי פיקוח"]] : []),
      ["photos", "תמונות"], ["chat", `דיונים (${chat.length})`], ["log", "מי עדכן מה"]];
    const y = d.scrollTop;
    d.innerHTML = `<header><h2>${esc(m.name)}</h2>${badge(mikvehState(m), m.inactive ? "gray" : "ok")}
      ${badge(`${CERT_LABEL[cs]}${m.certificateExpiry instanceof Date ? " · " + fmtDay(m.certificateExpiry) : ""}`, {valid: "ok", expiring: "warn", expired: "bad", none: "gray"}[cs])}
      <button class="x" aria-label="סגירה">✕</button></header>
      <div class="body"><div class="card"><div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}" class="${tab === k ? "on" : ""}" aria-selected="${tab === k}">${l}</button>`).join("")}</div>
      <div class="tab-body"></div></div></div>`;
    $(".x", d).onclick = close;
    d.querySelector(".tabs").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; render(); } };
    const body = $(".tab-body", d);
    const T = {info, visits: visitsTab, issues, renewals: renewalsTab, tasks: tasksTab, stages: stagesTab, photos, chat: chatTab, log};
    (T[tab] || info)(body, m, {visits, renewals, tasks, chat, stages, extra, ctx});
    d.scrollTop = y;
  }
  render();
  d.focus();
}

export function close() { if (open) open.close(); }

const dl = (pairs) => `<dl class="dl">${pairs.filter(([, v]) => v !== "" && v != null && v !== false).map(([k, v]) =>
  `<div><dt>${esc(k)}</dt><dd>${typeof v === "object" && v.html ? v.html : esc(v)}</dd></div>`).join("")}</dl>`;
const tel = (p) => (p ? {html: `<a href="tel:${esc(p)}">${esc(p)}</a>`} : "");
const h = (s) => `<h4 style="margin:14px 0 6px">${esc(s)}</h4>`;

function info(el, m, {ctx}) {
  const p = mikvehPoint(m);
  const users = new Map(state.users.map((u) => [u.id, u.name]));
  el.innerHTML = `${dl([
    ["יישוב", m.city], ["כתובת", m.address], ["מועצה", m.councilName], ["אזור", REGION[m.region] || ""], ["קוד", m.code],
    ["סוג יישוב", label(SETTLEMENT, m.settlementType)], ["בעלות", m.ownership === "other" ? m.ownershipOther : label(OWNERSHIP, m.ownership)],
    ["בפיקוח", m.supervised === false ? "לא" : "כן"], ["טלפון המקווה", tel(m.mikvehPhone)], ["בלנית", m.balanitName], ["טלפון בלנית", tel(m.balanitPhone)],
    ["איש קשר במועצה", m.councilContactName], ["טלפון איש קשר", tel(m.councilContactPhone)],
    ["אחראי כשרות", m.kashrutName], ["טלפון אחראי כשרות", tel(m.kashrutPhone)],
    ["משובצים", (m.assignedTo || []).map((u) => users.get(u) || "").filter(Boolean).join(", ")],
    ["ביקור אחרון", m.lastVisitAt ? `${fmtDay(m.lastVisitAt)} · ${m.lastVisitBy || ""}` : "אין"],
    ["תוקף תעודה", m.certificateExpiry ? fmtDay(m.certificateExpiry) : ""], ["פרטי תעודה", m.certificateInfo],
    ["חידוש אחרון", m.lastRenewalAt ? `${fmtDay(new Date(m.lastRenewalAt))} · ${m.lastRenewalBy || ""}` : ""],
  ])}
  ${h("המקווה")}${dl([
    ["אוצרות", Object.entries(otzarotOf(m)).map(([k, v]) => `${OTZAR[k] || k}${v ? " " + v : ""}`).join(", ")],
    ["מאגרים", (m.reservoirs || []).map((r) => r.name).filter(Boolean).join(", ")],
    ["בורות טבילה", m.immersionPools], ["חדרי הכנה", m.prepRooms != null ? `${m.prepRooms}${m.prepRoomsWithBath != null ? ` (${m.prepRoomsWithBath} עם אמבטיה)` : ""}` : ""],
    ["פילטר", m.hasFilter == null ? "" : m.hasFilter ? `יש${m.filterType ? " – " + (m.filterType === "other" ? m.filterTypeOther : label(FILTER, m.filterType)) : ""}` : "אין"],
    ["הנגשה", label(ACCESS, m.accessibility)], ["מקווה כלים", label(KELIM, m.kelimMikveh)],
    ["שופץ לאחרונה", m.renovatedRecently ? `${label(RENOVATED_WITHIN, m.renovatedWithin)} ${m.renovatedBy === "other" ? m.renovatedByOther : label(RENOVATOR, m.renovatedBy)}` : ""],
    ["גג", m.roofLength && m.roofWidth ? `${m.roofLength}×${m.roofWidth} מ'` : ""], ["שיפועי הגג", m.roofSlopesGood == null ? "" : good(m.roofSlopesGood)],
    ["סולם לגג", m.roofLadder == null ? "" : yesNo(m.roofLadder)], ["גודל פקק", m.plugSize],
    ["פקק בגג", m.plugAt ? `מאז ${fmtDay(m.plugAt)} · ${m.plugBy}${m.plugLiters != null ? ` · כ-${num(Math.round(m.plugLiters))} ליטר` : ""}` : ""],
    ["מפתח מאסטר", m.hasMasterKey == null ? "" : m.hasMasterKey ? `יש ${m.masterKeyType || ""}` : `אין${m.keyLocation ? " – " + m.keyLocation : ""}`],
    ["שקע ליד האוצרות", m.outletNearOtzarot == null ? "" : yesNo(m.outletNearOtzarot)], ["ברז חיצוני", m.outdoorTap == null ? "" : yesNo(m.outdoorTap)],
    ["שעות פעילות", m.openingHours], ["קיץ", m.hoursSummer], ["חורף", m.hoursWinter], ["ערב שבת וחג", m.hoursShabbatEve], ["מוצאי שבת", m.hoursMotzash],
    ["תיאום מראש", m.appointmentNote], ["הערות", m.notes],
  ])}
  ${h("מיקום")}
  ${p ? `<p>${badge(p.exact ? "נקודת ציון" : "מיקום משוער לפי הכתובת", p.exact ? "ok" : "gray")} ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}
    · <a href="${wazeUrl(p.lat, p.lng)}" target="_blank" rel="noopener">Waze</a> · <a href="${gmapsUrl(p.lat, p.lng)}" target="_blank" rel="noopener">Google Maps</a></p>
    ${m.locationNote ? `<p>הערה: ${esc(m.locationNote)}</p>` : ""}<div class="minimap"></div>` : `<p class="empty">לא הוזן מיקום באפליקציה</p>`}
  ${(m.pois || []).length ? `${h("נקודות עניין")}<ul>${m.pois.map((x) => `<li>${esc(label(POI, x.type) || "")} ${esc(x.name)}${x.address ? " · " + esc(x.address) : ""}${x.note ? " · " + esc(x.note) : ""}
    ${x.lat != null ? ` · <a href="${gmapsUrl(x.lat, x.lng)}" target="_blank" rel="noopener">מפה</a>` : ""}</li>`).join("")}</ul>` : ""}
  <p style="margin-top:14px"><button class="ghost" data-xls>⬇ כל השדות לאקסל</button></p>`;
  el.querySelector("[data-xls]").onclick = async () => { const {exportXlsx} = await import("../ui.js"); exportXlsx(m.name, [{name: "מקווה", columns: columns(state).full, rows: [m]}]); };
  if (p) loadLeaflet().then((L) => {
    const box = $(".minimap", el);
    if (!box) return;
    const map = L.map(box, {scrollWheelZoom: false}).setView([p.lat, p.lng], 16);
    baseLayer(L).addTo(map);
    L.circleMarker([p.lat, p.lng], {radius: 9, color: "#fff", weight: 2, fillColor: "#123C5A", fillOpacity: 1, dashArray: p.exact ? null : "3 3"}).addTo(map).bindTooltip(m.name);
    for (const x of m.pois || []) if (x.lat != null) L.circleMarker([x.lat, x.lng], {radius: 6, color: "#fff", weight: 2, fillColor: "#f47230", fillOpacity: 1}).addTo(map).bindTooltip(x.name || label(POI, x.type));
    for (const r of state.renewals.filter((r) => r.mikvehId === m.id && r.lat != null)) L.circleMarker([r.lat, r.lng], {radius: 5, color: "#fff", weight: 1, fillColor: "#6a4ce2", fillOpacity: .9}).addTo(map).bindTooltip(`חידוש ${r.at ? fmtDay(new Date(r.at)) : ""} · ${r.byName || ""}`);
  });
}

const photoStrip = (urls) => (urls || []).filter(Boolean).length ? `<div class="photos">${urls.filter(Boolean).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="תמונה" loading="lazy"></a>`).join("")}</div>` : "";

function visitsTab(el, m, {visits}) {
  if (!visits.length) { el.innerHTML = `<p class="empty">אין ביקורים</p>`; return; }
  el.innerHTML = visits.map((v) => `<div class="visit">
    <h4>${esc(fmtDateTime(v.visitDate))} · ${esc(v.workerName || "")} ${String(v.type || "").split(",").filter(Boolean).map((t) => badge(t.trim(), "blue")).join(" ")}
      ${String(v.id).startsWith("auto-") ? badge("היסטוריה", "gray") : ""}</h4>
    ${v.summary ? `<div>${esc(v.summary)}</div>` : ""}
    ${checksText(v) ? `<div class="meta">${esc(checksText(v))}</div>` : ""}
    ${(v.replacedItems || []).length ? `<div>הוחלף: ${esc(v.replacedItems.map(itemLabel).join(", "))}</div>` : ""}
    ${(v.zriaOtzarot || []).length ? `<div>זריעה: ${esc(v.zriaOtzarot.map(itemLabel).join(", "))}</div>` : ""}
    ${v.actionsTaken ? `<div class="meta">פעולות: ${esc(v.actionsTaken)}</div>` : ""}
    ${v.forwardedToName ? `<div class="meta">הועבר ל${esc(v.forwardedToName)}${v.forwardedAt ? " · " + esc(fmtDay(v.forwardedAt)) : ""}</div>` : ""}
    ${(v.issues || []).map((i) => { const done = (i.fixes || []).length && !(i.fixes[i.fixes.length - 1].stillNeeded) && !i.followUp;
      return `<div class="issue ${done ? "done" : ""}"><b>${esc(i.text)}</b> ${i.urgency ? badge(URGENCY[i.urgency] || "", i.urgency === 1 ? "bad" : "warn") : ""}
      ${i.followUp ? badge("נדרש המשך טיפול", "warn") : ""}${photoStrip(i.photoUrls)}
      ${(i.fixes || []).map((f) => `<div class="fix">↳ ${esc(f.text)} · ${esc(f.byName || "")}${f.at ? " · " + esc(fmtDateTime(new Date(f.at))) : ""}${f.stillNeeded ? " · עדיין נדרש" : ""}${photoStrip(f.photoUrls)}</div>`).join("")}</div>`; }).join("")}
    ${photoStrip(v.photoUrls)}</div>`).join("");
}

function issues(el, m) {
  const open = m.openIssueItems || [];
  const rep = m.replaceItems || [];
  el.innerHTML = `${h(`תקלות פתוחות (${open.length})`)}${open.length ? open.map((i) => `<div class="issue"><b>${esc(i.title)}</b> ${i.urgency ? badge(URGENCY[i.urgency] || "", i.urgency === 1 ? "bad" : "warn") : ""}
      <div class="meta">${i.at ? esc(fmtDay(new Date(i.at))) : ""}${i.fixNote ? ` · טיפול אחרון: ${esc(i.fixNote)} (${esc(i.fixBy)})` : ""}</div></div>`).join("")
      : m.openIssues ? `<p>${num(m.openIssues)} · ${esc(m.openIssueNote || "")}</p>` : `<p class="empty">אין תקלות פתוחות</p>`}
    ${h(`אוצרות להחלפה (${rep.length})`)}${rep.length ? rep.map((x) => `<div class="issue"><b>${esc(x.label || itemLabel(x.key))}</b> ${x.urgent ? badge("דחוף", "bad") : ""}
      <div class="meta">${esc(x.reason || "")}${x.by ? " · " + esc(x.by) : ""}${x.at ? " · " + esc(fmtDay(new Date(x.at))) : ""}</div></div>`).join("") : `<p class="empty">אין</p>`}`;
}

function renewalsTab(el, m, {renewals}) {
  if (!renewals.length) { el.innerHTML = `<p class="empty">אין חידושי תעודה</p>`; return; }
  el.innerHTML = `<div class="dt-scroll"><table><thead><tr><th>מתי</th><th>מי</th><th>תוקף חדש</th><th>מרחק מהמקווה</th><th>מיקום הנותן</th><th>בדיקות</th><th>תמונה</th></tr></thead><tbody>
    ${renewals.map((r) => `<tr><td>${esc(r.at ? fmtDateTime(new Date(r.at)) : "")}${String(r.id).startsWith("auto-") ? " " + badge("היסטוריה", "gray") : ""}</td><td>${esc(r.byName || "")}</td>
      <td>${esc(r.expiry ? fmtDay(new Date(r.expiry)) : "")}</td>
      <td>${r.distanceM != null ? badge(`${num(Math.round(r.distanceM))} מ'`, r.distanceM > 500 ? "warn" : "ok") : ""}</td>
      <td>${r.lat != null ? `<a href="${gmapsUrl(r.lat, r.lng)}" target="_blank" rel="noopener">${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}</a>` : ""}</td>
      <td style="font-size:12px">${esc([...(r.otzarot || []).map((o) => `${o.name || o.type}: ${o.state}`), ...(r.reservoirs || []).map((x) => `${x.name}: ${x.level}`),
        r.channel ? `תעלה: ${r.channel}` : "", r.airValve ? `שסתום: ${r.airValve}` : "", r.hole ? `נקב: ${r.hole}` : ""].filter(Boolean).join(" · "))}</td>
      <td>${r.photoUrl ? `<a href="${esc(r.photoUrl)}" target="_blank" rel="noopener">צילום</a>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
}

function tasksTab(el, m, {tasks}) {
  if (!tasks.length) { el.innerHTML = `<p class="empty">אין משימות</p>`; return; }
  el.innerHTML = `<div class="dt-scroll"><table><thead><tr><th>נוצרה</th><th>סוג</th><th>סיבה</th><th>לביצוע</th><th>דחיפות</th><th>מצב</th><th>בוצעה</th><th>הערה</th></tr></thead><tbody>
    ${tasks.map((t) => `<tr><td>${esc(fmtDay(t.createdAt))}</td><td>${esc(label(TASK_KIND, t.kind))}</td><td>${esc(t.reason || "")}</td><td>${esc(t.assigneeName || "")}</td>
      <td>${esc(URGENCY[t.urgency] || "")}</td><td>${t.status === "done" ? badge("בוצעה", "ok") : badge("פתוחה", "warn")}</td>
      <td>${esc(t.doneAt ? fmtDateTime(t.doneAt) : "")}${t.doneByName ? " · " + esc(t.doneByName) : ""}</td><td>${esc(t.doneNote || "")}</td></tr>`).join("")}</tbody></table></div>`;
}

function stagesTab(el, m, {stages, extra}) {
  const ap = new Map((extra.approvals || []).map((a) => [a.actionId || a.id, a]));
  const cl = m.checklist || {};
  const total = stages.reduce((n, s) => n + s.actions.length, 0);
  const done = stages.reduce((n, s) => n + s.actions.filter((a) => cl[a.id] && cl[a.id].done).length, 0);
  el.innerHTML = `<p>${badge(`${done} מתוך ${total} אושרו`, done === total && total ? "ok" : "blue")} ${m.builderName ? ` · קבלן: ${esc(m.builderName)}` : ""}</p>
    ${stages.map((s) => `<div class="stage"><div><b>שלב ${s.number} · ${esc(s.title)}</b>${s.group ? ` <small>(${esc(s.group)})</small>` : ""}
      ${s.actions.map((a) => { const c = cl[a.id]; const r = ap.get(a.id);
        return `<div style="font-size:13px;margin-top:2px">${c && c.done ? "✅" : r && r.status === "pending" ? "⏳" : r && r.status === "rejected" ? "❌" : "◻️"} ${esc(a.label)}
        ${c && c.done ? `<small>· ${esc(c.doneBy)} · ${esc(fmtDay(c.doneAt))}${c.note ? " · " + esc(c.note) : ""}</small>` : ""}
        ${r && !(c && c.done) ? `<small>· בקשה: ${esc(APPROVAL[r.status] || r.status)} · ${esc(r.requestedByName || "")}${r.decidedByName ? " · " + esc(r.decidedByName) : ""}${r.decisionNote ? " · " + esc(r.decisionNote) : ""}</small>` : ""}</div>`; }).join("")}
    </div></div>`).join("")}`;
}

function photos(el, m, {extra}) {
  const ph = extra.photos || [];
  el.innerHTML = `${m.exteriorPhotoUrl ? `${h("צילום חזית")}${photoStrip([m.exteriorPhotoUrl])}` : ""}
    ${m.certificatePhotoUrl ? `${h("צילום התעודה")}${photoStrip([m.certificatePhotoUrl])}` : ""}
    ${h(`גלריה (${ph.length})`)}${ph.length ? `<div class="photos">${ph.map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener" title="${esc([p.caption, p.uploadedBy, fmtDay(p.createdAt)].filter(Boolean).join(" · "))}"><img src="${esc(p.url)}" alt="${esc(p.caption || "תמונה")}" loading="lazy"></a>`).join("")}</div>` : `<p class="empty">אין תמונות</p>`}`;
}

function chatTab(el, m, {chat, ctx}) {
  el.innerHTML = `<p><a href="#/chat/${encodeURIComponent(m.id)}" class="primary" style="text-decoration:none;display:inline-block">כתיבה בדיון של המקווה</a></p>
    ${chat.length ? chat.slice(0, 100).map((c) => `<div class="visit"><div class="meta">${esc(c.senderName)} · ${esc(fmtDateTime(c.createdAt))}</div><div class="txt">${esc(c.text)}</div>${photoStrip([c.imageUrl])}</div>`).join("") : `<p class="empty">אין הודעות על המקווה הזה</p>`}`;
  el.querySelector("a").onclick = () => close();
}

function log(el, m) {
  const rows = Object.entries(m.fieldUpdates || {}).map(([k, s]) => ({k, by: s && s.by, at: s && s.at})).sort((a, b) => (b.at || 0) - (a.at || 0));
  el.innerHTML = `${dl([["עודכן לאחרונה", m.updatedAt ? `${fmtDateTime(m.updatedAt)} · ${m.updatedBy || ""}` : ""]])}
    ${rows.length ? `<div class="dt-scroll" style="margin-top:8px"><table><thead><tr><th>פריט מידע</th><th>מי</th><th>מתי</th></tr></thead><tbody>${rows.map((r) =>
      `<tr><td>${esc(FIELD[r.k] || r.k)}</td><td>${esc(r.by || "")}</td><td>${esc(r.at ? fmtDateTime(r.at) : "")}</td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">אין רישום עדכונים</p>`}`;
}
const FIELD = {name: "שם", status: "מצב", address: "כתובת", location: "מיקום (נ.צ.)", locationNote: "הערה למיקום", exteriorPhoto: "צילום חזית",
  mikvehPhone: "טלפון המקווה", balanit: "בלנית", council: "מועצה", councilContact: "איש קשר במועצה", kashrut: "אחראי כשרות",
  otzarZria: "אוצר זריעה", otzarHashaka: "אוצר השקה", reservoir: "מאגר", roofLength: "אורך הגג", roofWidth: "רוחב הגג", filter: "פילטר",
  prepRooms: "חדרי הכנה", hours: "שעות פעילות", immersionPools: "בורות טבילה", roofLadder: "סולם לגג", roofSlopes: "שיפועי הגג",
  accessibility: "הנגשה", renovated: "שיפוץ", notes: "הערות", certificate: "תעודה", siteAccess: "גישה למקום (מפתחות, שקע, ברז)", plugSize: "גודל פקק",
  ownership: "בעלות", region: "אזור", kelimMikveh: "מקווה כלים", settlementType: "סוג יישוב", otzarot: "אוצרות", pools: "בורות ואוצרות", reservoirs: "מאגרים"};
