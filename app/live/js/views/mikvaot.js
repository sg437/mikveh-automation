/** מאגר המקוואות – כל המקוואות מהאפליקציה עם כל השדות, מסננים מהירים, וייצוא מלא לאקסל. */
import {certStatus, CERT_LABEL, mikvehState, mikvehPoint, listedAsActive, otzarotOf, itemLabel, fmtDay, fmtDateTime, fmtHebShort, fmtHebMonth} from "../model.js";
import {dataTable, esc, num, badge, $, ago} from "../ui.js";
import {REGION, STATUS, SETTLEMENT, OWNERSHIP, ACCESS, KELIM, FILTER, RENOVATED_WITHIN, RENOVATOR, OTZAR, yesNo, good, label} from "../labels.js";

let host, ctx, quick = "", region = "", council = "", status = "", view = localStorage.getItem("live.mview") || "cards", shownCards = 60, q = "";

const DAY = 864e5;
const QUICK = [
  ["", "הכול"],
  ["active", "פעילים"],
  ["issues", "תקלות פתוחות"],
  ["replace", "אוצרות להחלפה"],
  ["cert-expired", "תעודה פגה"],
  ["cert-expiring", "תעודה עומדת לפוג"],
  ["cert-none", "ללא תוקף תעודה"],
  ["visit-old", "ללא ביקור 3+ חודשים"],
  ["project", "בבנייה / בשיפוץ"],
  ["plug", "פקק בגג"],
  ["noloc", "בלי מיקום"],
  ["unsupervised", "לא בפיקוח"],
  ["inactive", "לא פעילים"],
];
const QUICK_FN = {
  active: listedAsActive,
  issues: (m) => (m.openIssueItems || []).length || m.openIssues,
  replace: (m) => (m.replaceItems || []).length,
  "cert-expired": (m) => listedAsActive(m) && m.supervised !== false && certStatus(m) === "expired",
  "cert-expiring": (m) => listedAsActive(m) && m.supervised !== false && certStatus(m) === "expiring",
  "cert-none": (m) => listedAsActive(m) && m.supervised !== false && certStatus(m) === "none",
  "cert-valid": (m) => listedAsActive(m) && m.supervised !== false && certStatus(m) === "valid",
  "visit-old": (m) => listedAsActive(m) && m.supervised !== false && (!(m.lastVisitAt instanceof Date) || Date.now() - m.lastVisitAt > 92 * DAY),
  "visit-month": (m) => listedAsActive(m) && m.supervised !== false && m.lastVisitAt instanceof Date && Date.now() - m.lastVisitAt <= 31 * DAY,
  "visit-quarter": (m) => listedAsActive(m) && m.supervised !== false && m.lastVisitAt instanceof Date && Date.now() - m.lastVisitAt > 31 * DAY && Date.now() - m.lastVisitAt <= 92 * DAY,
  "visit-year": (m) => listedAsActive(m) && m.supervised !== false && m.lastVisitAt instanceof Date && Date.now() - m.lastVisitAt > 92 * DAY && Date.now() - m.lastVisitAt <= 365 * DAY,
  "visit-older": (m) => listedAsActive(m) && m.supervised !== false && m.lastVisitAt instanceof Date && Date.now() - m.lastVisitAt > 365 * DAY,
  "visit-never": (m) => listedAsActive(m) && m.supervised !== false && !(m.lastVisitAt instanceof Date),
  project: (m) => !m.inactive && (m.status === "construction" || m.status === "renovation"),
  plug: (m) => m.plugAt,
  noloc: (m) => !mikvehPoint(m),
  unsupervised: (m) => m.supervised === false,
  inactive: (m) => m.inactive,
};
const QUICK_LABEL = {...Object.fromEntries(QUICK), "cert-valid": "תעודה בתוקף", "visit-month": "ביקור בחודש האחרון", "visit-quarter": "ביקור לפני 1–3 חודשים",
  "visit-year": "ביקור לפני 3–12 חודשים", "visit-older": "ביקור לפני יותר משנה", "visit-never": "אין ביקור", cert: "תעודה פגה"};

export function mount(el, c, a) {
  host = el; ctx = c;
  quick = a === "cert" ? "cert-expired" : a || quick;
  draw();
}
export function update() { const y = scrollY; draw(); scrollTo(0, y); }

const certBadge = (m) => {
  const s = certStatus(m);
  return badge(`${CERT_LABEL[s]}${m.certificateExpiry instanceof Date ? " · " + fmtHebShort(m.certificateExpiry) : ""}`, {valid: "ok", expiring: "warn", expired: "bad", none: "gray"}[s]);
};
const stateBadge = (m) => badge(mikvehState(m), m.inactive ? "gray" : m.status === "construction" || m.status === "renovation" ? "blue" : "ok");

export function columns(state) {
  const users = new Map(state.users.map((u) => [u.id, u.name]));
  const yn = (v) => (v === true ? "כן" : v === false ? "לא" : "");
  return {
    // מה שמוצג בטבלה
    view: [
      {key: "name", label: "שם המקווה", html: (m) => `<b>${esc(m.name)}</b>${m.unverified ? ` ${badge("לא אומת", "gray")}` : ""}`},
      {key: "city", label: "יישוב"},
      {key: "councilName", label: "מועצה"},
      {key: "region", label: "אזור", get: (m) => REGION[m.region] || ""},
      {key: "state", label: "מצב", get: mikvehState, html: stateBadge},
      {key: "cert", label: "תעודה", get: (m) => m.certificateExpiry || null, html: certBadge},
      {key: "lastVisitAt", label: "ביקור אחרון", html: (m) => (m.lastVisitAt ? `${esc(fmtHebShort(m.lastVisitAt))}<br><small style="color:#8593a3">${esc(m.lastVisitBy || "")}</small>` : `<span style="color:#b52a2a">אין</span>`)},
      {key: "issues", label: "תקלות פתוחות", num: true, get: (m) => (m.openIssueItems || []).length || m.openIssues || 0, html: (m) => { const n = (m.openIssueItems || []).length || m.openIssues || 0; return n ? badge(n, "warn") : "–"; }},
      {key: "replace", label: "להחלפה", get: (m) => (m.replaceItems || []).map((x) => x.label || itemLabel(x.key)).join(", "),
        html: (m) => (m.replaceItems || []).map((x) => badge(x.label || itemLabel(x.key), x.urgent ? "bad" : "warn")).join(" ")},
      {key: "loc", label: "מיקום", get: (m) => { const p = mikvehPoint(m); return p ? (p.exact ? "נ.צ." : "משוער") : ""; },
        html: (m) => { const p = mikvehPoint(m); return p ? badge(p.exact ? "נ.צ." : "משוער", p.exact ? "ok" : "gray") : badge("אין", "bad"); }},
      {key: "assigned", label: "משובצים", get: (m) => (m.assignedTo || []).map((u) => users.get(u) || "").filter(Boolean).join(", ")},
    ],
    // ייצוא מלא – כל שדה שיש באפליקציה
    full: [
      ["id", "מזהה באפליקציה"], ["name", "שם המקווה"], ["code", "קוד"], ["state", "מצב", mikvehState], ["openDuringRenovation", "פעיל בזמן שיפוץ", (m) => yn(m.openDuringRenovation)],
      ["supervised", "בפיקוח", (m) => yn(m.supervised !== false)], ["unverified", "לא אומת", (m) => yn(m.unverified)],
      ["city", "יישוב"], ["address", "כתובת"], ["councilName", "מועצה"], ["region", "אזור", (m) => REGION[m.region] || ""],
      ["settlementType", "סוג יישוב", (m) => label(SETTLEMENT, m.settlementType)], ["ownership", "בעלות", (m) => (m.ownership === "other" ? m.ownershipOther : label(OWNERSHIP, m.ownership))],
      ["lat", "קו רוחב (נ.צ.)"], ["lng", "קו אורך (נ.צ.)"], ["geoLat", "קו רוחב משוער"], ["geoLng", "קו אורך משוער"], ["geoAddress", "הכתובת של המיקום המשוער"],
      ["locationNote", "הערה למיקום"], ["pois", "נקודות עניין", (m) => (m.pois || []).map((p) => [p.name, p.address, p.lat != null ? `${p.lat},${p.lng}` : "", p.note].filter(Boolean).join(" ")).join(" | ")],
      ["mikvehPhone", "טלפון המקווה"], ["balanitName", "בלנית"], ["balanitPhone", "טלפון בלנית"],
      ["councilContactName", "איש קשר במועצה"], ["councilContactPhone", "טלפון איש קשר"],
      ["kashrutName", "אחראי כשרות"], ["kashrutPhone", "טלפון אחראי כשרות"], ["kashrutEmail", "מייל אחראי כשרות"],
      ["certificateExpiry", "תוקף התעודה"], ["certStatus", "מצב התעודה", (m) => CERT_LABEL[certStatus(m)]], ["certificateInfo", "פרטי התעודה"],
      ["lastRenewalAt", "חידוש אחרון", (m) => (m.lastRenewalAt ? new Date(m.lastRenewalAt) : "")], ["lastRenewalBy", "חודש ע\"י"],
      ["lastVisitAt", "ביקור אחרון"], ["lastVisitBy", "ביקור אחרון ע\"י"],
      ["openIssues", "תקלות פתוחות", (m) => (m.openIssueItems || []).length || m.openIssues || 0],
      ["openIssueItems", "פירוט התקלות", (m) => (m.openIssueItems || []).map((i) => i.title + (i.fixNote ? ` (${i.fixNote})` : "")).join(" | ") || m.openIssueNote || ""],
      ["replaceItems", "אוצרות להחלפה", (m) => (m.replaceItems || []).map((x) => `${x.label || itemLabel(x.key)}${x.urgent ? " – דחוף" : ""}${x.reason ? ": " + x.reason : ""}`).join(" | ")],
      ["otzarot", "אוצרות", (m) => Object.entries(otzarotOf(m)).map(([k, v]) => `${OTZAR[k] || k}${v ? " " + v : ""}`).join(", ")],
      ["reservoirs", "מאגרים", (m) => (m.reservoirs || []).map((x) => x.name || "").join(", ")],
      ["immersionPools", "בורות טבילה"], ["prepRooms", "חדרי הכנה"], ["prepRoomsWithBath", "חדרים עם אמבטיה"],
      ["hasFilter", "פילטר", (m) => yesNo(m.hasFilter)], ["filterType", "סוג פילטר", (m) => (m.filterType === "other" ? m.filterTypeOther : label(FILTER, m.filterType))],
      ["accessibility", "הנגשה", (m) => label(ACCESS, m.accessibility)], ["kelimMikveh", "מקווה כלים", (m) => label(KELIM, m.kelimMikveh)],
      ["renovated", "שופץ לאחרונה", (m) => (m.renovatedRecently ? `כן ${label(RENOVATED_WITHIN, m.renovatedWithin)} ${m.renovatedBy === "other" ? m.renovatedByOther : label(RENOVATOR, m.renovatedBy)}`.trim() : "")],
      ["roof", "גג (מ')", (m) => (m.roofLength && m.roofWidth ? `${m.roofLength}×${m.roofWidth}` : "")], ["roofLadder", "סולם לגג", (m) => yesNo(m.roofLadder)],
      ["roofSlopesGood", "שיפועי הגג", (m) => good(m.roofSlopesGood)], ["plugSize", "גודל פקק"],
      ["plugAt", "פקק בגג מאז"], ["plugBy", "שם את הפקק"], ["plugLiters", "ליטרים שהצטברו", (m) => (m.plugLiters != null ? Math.round(m.plugLiters) : "")],
      ["hasMasterKey", "מפתח מאסטר", (m) => yesNo(m.hasMasterKey)], ["masterKeyType", "סוג מאסטר"], ["keyLocation", "מיקום המפתח"],
      ["outletNearOtzarot", "שקע ליד האוצרות", (m) => yesNo(m.outletNearOtzarot)], ["outdoorTap", "ברז חיצוני", (m) => yesNo(m.outdoorTap)],
      ["openingHours", "שעות פעילות"], ["hoursSummer", "שעות – קיץ"], ["hoursWinter", "שעות – חורף"], ["hoursShabbatEve", "ערב שבת וחג"],
      ["hoursMotzash", "מוצאי שבת"], ["appointmentNote", "תיאום מראש"],
      ["assignedTo", "משובצים", (m) => (m.assignedTo || []).map((u) => users.get(u) || u).join(", ")],
      ["builderName", "קבלן מבצע"], ["builderDoneAt", "סיום עבודת הקבלן"],
      ["checklist", "שלבי פיקוח שאושרו", (m) => Object.values(m.checklist || {}).filter((c) => c && c.done).length || ""],
      ["notes", "הערות"], ["updatedAt", "עודכן לאחרונה"], ["updatedBy", "עודכן ע\"י"],
    ].map(([key, lbl, get]) => ({key, label: lbl, get: get || ((m) => m[key])})),
  };
}

function draw() {
  const {state} = ctx;
  const regions = [...new Set(state.mikvaot.map((m) => REGION[m.region]).filter(Boolean))];
  const councils = [...new Set(state.mikvaot.map((m) => m.councilName).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he"));
  const fn = QUICK_FN[quick] || (() => true);
  const rows = state.mikvaot.filter((m) => fn(m) && (!region || REGION[m.region] === region) && (!council || m.councilName === council)
    && (!status || mikvehState(m) === status) && matchQ(m)).sort((a, b) => String(a.name).localeCompare(String(b.name), "he"));
  const cols = columns(state);
  host.innerHTML = `<div class="page-title"><h2>מאגר המקוואות</h2><span class="sub">${num(state.mikvaot.length)} מקוואות באפליקציה · מתעדכן בזמן אמת</span></div>
    <div class="filters">
      <div class="seg chips-q">${QUICK.map(([k, l]) => `<button type="button" data-q="${k}" class="${quick === k ? "on" : ""}">${l}${k ? ` <small>${num(state.mikvaot.filter(QUICK_FN[k]).length)}</small>` : ""}</button>`).join("")}</div>
      <label class="sel"><span>מצב</span><select data-f="status"><option value="">הכול</option>${["פעיל", ...Object.values(STATUS).slice(1), "לא פעיל"].map((s) => `<option ${status === s ? "selected" : ""}>${s}</option>`).join("")}</select></label>
      <label class="sel"><span>אזור</span><select data-f="region"><option value="">הכול</option>${regions.map((s) => `<option ${region === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
      <label class="sel"><span>מועצה</span><select data-f="council"><option value="">הכול</option>${councils.map((s) => `<option ${council === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
      <input type="search" class="inp" data-f="q" placeholder="חיפוש: שם, יישוב, מועצה, בלנית, טלפון" value="${esc(q)}" style="min-width:240px">
      <span class="viewtoggle" role="group" aria-label="תצוגה"><button type="button" data-v="cards" class="${view === "cards" ? "on" : ""}">כרטיסים</button><button type="button" data-v="table" class="${view === "table" ? "on" : ""}">טבלה</button></span>
      ${QUICK_LABEL[quick] && !QUICK.some((q) => q[0] === quick) ? `<span class="badge blue">${esc(QUICK_LABEL[quick])} <button class="x-q" data-q="" style="border:0;background:none">✕</button></span>` : ""}
    </div>`;
  host.querySelector(".filters").addEventListener("click", (e) => {
    const v = e.target.closest("[data-v]");
    if (v) { view = v.dataset.v; localStorage.setItem("live.mview", view); return draw(); }
    const b = e.target.closest("[data-q]"); if (b) { quick = b.dataset.q; history.replaceState(null, "", "#/mikvaot" + (quick ? "/" + quick : "")); draw(); } });
  host.querySelector(".filters").addEventListener("change", (e) => {
    const f = e.target.dataset.f;
    if (f === "q") return;
    if (f === "status") status = e.target.value; if (f === "region") region = e.target.value; if (f === "council") council = e.target.value;
    draw();
  });
  let timer = 0;
  const qi = host.querySelector("[data-f=q]");
  qi.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { q = qi.value.trim(); shownCards = 60; draw(); const n = host.querySelector("[data-f=q]"); n.focus(); n.setSelectionRange(q.length, q.length); }, 250); });
  host.insertAdjacentHTML("beforeend", `<p class="sub" style="margin:-4px 2px 10px;color:#5B6B7C"><b>${num(rows.length)}</b> מקוואות · <b>${num(rows.filter((m) => m.supervised !== false && listedAsActive(m)).length)}</b> בפיקוח · <b>${num(rows.filter((m) => listedAsActive(m) && m.supervised !== false && certStatus(m) === "expired").length)}</b> עם תעודה שפג תוקפה</p>`);
  if (view === "cards") return drawCards(rows, cols);
  const card = document.createElement("section");
  card.className = "card wide";
  card.appendChild(dataTable({columns: cols.view, rows}, {
    onRow: (m) => ctx.openMikveh(m.id), sortKey: null, limit: 300,
    rowClass: (m) => (m.inactive ? "dim" : ""),
    toolbar: `<button type="button" class="ghost" data-full>⬇ ייצוא מלא (כל השדות)</button>`,
    exportName: `מאגר המקוואות${quick ? " – " + (QUICK_LABEL[quick] || "") : ""}`,
  }));
  card.addEventListener("click", async (e) => {
    if (!e.target.closest("[data-full]")) return;
    const {exportXlsx} = await import("../ui.js");
    exportXlsx(`מאגר המקוואות – מלא`, [{name: "מקוואות", columns: cols.full, rows}]);
  });
  host.appendChild(card);
}

function matchQ(m) {
  if (!q) return true;
  const t = q.toLowerCase();
  return [m.name, m.city, m.address, m.councilName, m.balanitName, m.balanitPhone, m.mikvehPhone, m.councilContactName, m.code]
    .some((x) => String(x || "").toLowerCase().includes(t));
}

const CERT_COLOR = {valid: "#2E7D46", expiring: "#B7791F", expired: "#C0392B", none: "#B8C2CC"};
function drawCards(rows, cols) {
  const tasks = new Map();
  for (const t of ctx.state.tasks) if (t.status !== "done") tasks.set(t.mikvehId, (tasks.get(t.mikvehId) || 0) + 1);
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div style="display:flex;justify-content:flex-end;margin-bottom:8px"><button type="button" class="ghost" data-full>⬇ ייצוא לאקסל (כל השדות)</button></div>
    <div class="mcards">${rows.slice(0, shownCards).map((m) => {
      const cs = certStatus(m);
      const issues = (m.openIssueItems || []).length || m.openIssues || 0;
      const urgent = (m.replaceItems || []).some((x) => x.urgent);
      const nt = tasks.get(m.id) || 0;
      return `<article class="mcard" data-id="${esc(m.id)}" style="--c:${m.inactive ? "#B8C2CC" : CERT_COLOR[cs]}" tabindex="0">
        <h4>${esc(m.name)}</h4><div class="where">${esc([m.councilName, REGION[m.region], m.city !== m.name ? m.city : ""].filter(Boolean).join(" · "))}</div>
        <div class="tags">${m.inactive ? badge("לא פעיל", "gray") : m.status === "construction" || m.status === "renovation" ? badge(mikvehState(m), "blue") : ""}
          ${badge(m.supervised === false ? "לא בפיקוח" : "בפיקוח", m.supervised === false ? "gray" : "blue")}
          ${urgent ? badge("■ דחוף", "bad") : (m.replaceItems || []).length ? badge("אוצר להחלפה", "warn") : ""}
          ${issues ? badge(`▲ ${issues} תקלות`, "warn") : ""}${nt ? badge(`${nt} משימות`, "warn") : ""}</div>
        <dl><div><dt>תעודה</dt><dd style="color:${cs === "expired" ? "#A32A1E" : "inherit"}">${m.supervised === false ? "אינו בפיקוח" : m.certificateExpiry ? esc(fmtHebMonth(m.certificateExpiry)) : "—"}</dd></div>
          <div><dt>ביקור אחרון</dt><dd>${m.lastVisitAt ? esc(fmtHebShort(m.lastVisitAt)) : "—"}</dd></div>
          <div><dt>בלנית</dt><dd>${esc(m.balanitName || "—")}</dd></div></dl></article>`; }).join("")}</div>
    ${rows.length > shownCards ? `<p style="text-align:center"><button type="button" class="ghost" data-more>הצגת עוד (${num(rows.length - shownCards)})</button></p>` : ""}`;
  wrap.addEventListener("click", async (e) => {
    if (e.target.closest("[data-more]")) { shownCards += 120; return draw(); }
    if (e.target.closest("[data-full]")) { const {exportXlsx} = await import("../ui.js"); return exportXlsx("מאגר המקוואות – מלא", [{name: "מקוואות", columns: cols.full, rows}]); }
    const c = e.target.closest(".mcard"); if (c) ctx.openMikveh(c.dataset.id);
  });
  wrap.addEventListener("keydown", (e) => { const c = e.target.closest(".mcard"); if (c && e.key === "Enter") ctx.openMikveh(c.dataset.id); });
  host.appendChild(wrap);
}
