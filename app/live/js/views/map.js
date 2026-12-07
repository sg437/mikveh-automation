/** מפה: כל המקוואות לפי המיקום שבאפליקציה (נ.צ. או משוער לפי הכתובת), נקודות עניין, ומקומות חידוש התעודה. */
import {certStatus, CERT_LABEL, mikvehPoint, mikvehState, fmtDay} from "../model.js";
import {STATUS_COLOR} from "../charts.js";
import {esc, num, $} from "../ui.js";
import {REGION, POI} from "../labels.js";
import {loadLeaflet, baseLayer, wazeUrl, gmapsUrl} from "./leaflet.js";

let host, ctx, map = null, L = null, layers = null, opt = {color: "cert", est: true, pois: false, renewals: false, inactive: false, region: ""};
const DAY = 864e5;

const MODES = {
  cert: {label: "מצב התעודה", of: (m) => certStatus(m), items: [["valid", CERT_LABEL.valid, STATUS_COLOR.good], ["expiring", CERT_LABEL.expiring, STATUS_COLOR.warning],
    ["expired", CERT_LABEL.expired, STATUS_COLOR.critical], ["none", CERT_LABEL.none, STATUS_COLOR.none]]},
  visit: {label: "ביקור אחרון", of: (m) => { const t = m.lastVisitAt; if (!(t instanceof Date)) return "never"; const d = (Date.now() - t) / DAY; return d <= 31 ? "month" : d <= 92 ? "quarter" : d <= 365 ? "year" : "older"; },
    items: [["month", "בחודש האחרון", STATUS_COLOR.good], ["quarter", "1–3 חודשים", STATUS_COLOR.warning], ["year", "3–12 חודשים", STATUS_COLOR.serious],
      ["older", "יותר משנה", STATUS_COLOR.critical], ["never", "אין ביקור", STATUS_COLOR.none]]},
  issues: {label: "תקלות ואוצרות", of: (m) => ((m.replaceItems || []).some((x) => x.urgent) ? "urgent" : (m.openIssueItems || []).length || m.openIssues || (m.replaceItems || []).length ? "open" : "ok"),
    items: [["ok", "אין פתוחות", STATUS_COLOR.good], ["open", "תקלה / אוצר להחלפה", STATUS_COLOR.warning], ["urgent", "החלפה דחופה", STATUS_COLOR.critical]]},
  status: {label: "מצב המקווה", of: (m) => (m.inactive ? "inactive" : m.status || "active"),
    items: [["active", "פעיל", "#257de0"], ["construction", "בבנייה", "#f47230"], ["renovation", "בשיפוץ", "#6a4ce2"], ["inactive", "לא פעיל", STATUS_COLOR.none]]},
};

export function mount(el, c) {
  host = el; ctx = c;
  host.innerHTML = `<div class="page-title"><h2>מפה</h2><span class="sub" id="map-count"></span></div>
    <div class="filters">
      <label class="sel"><span>צבע לפי</span><select data-o="color">${Object.entries(MODES).map(([k, v]) => `<option value="${k}" ${opt.color === k ? "selected" : ""}>${v.label}</option>`).join("")}</select></label>
      <label class="sel"><span>אזור</span><select data-o="region"><option value="">הכול</option>${Object.values(REGION).map((r) => `<option ${opt.region === r ? "selected" : ""}>${r}</option>`).join("")}</select></label>
      <label class="sel"><input type="checkbox" data-o="est" ${opt.est ? "checked" : ""}> מיקום משוער (קו מקווקו)</label>
      <label class="sel"><input type="checkbox" data-o="pois" ${opt.pois ? "checked" : ""}> נקודות עניין</label>
      <label class="sel"><input type="checkbox" data-o="renewals" ${opt.renewals ? "checked" : ""}> מקום חידוש התעודה</label>
      <label class="sel"><input type="checkbox" data-o="inactive" ${opt.inactive ? "checked" : ""}> כולל לא פעילים</label>
    </div><div id="map"></div>`;
  host.querySelector(".filters").addEventListener("change", (e) => {
    const k = e.target.dataset.o;
    if (!k) return;
    opt[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    paint(k === "region");
  });
  loadLeaflet().then((LL) => {
    L = LL;
    map = L.map("map", {preferCanvas: true}).setView([31.7, 35.0], 8);
    baseLayer(L).addTo(map);
    layers = {mk: L.layerGroup().addTo(map), extra: L.layerGroup().addTo(map)};
    const lg = L.control({position: "bottomright"});
    lg.onAdd = () => { const d = L.DomUtil.create("div", "map-legend"); d.id = "map-legend"; return d; };
    lg.addTo(map);
    map.on("popupopen", (e) => {
      const b = e.popup.getElement().querySelector("[data-open]");
      if (b) b.onclick = () => ctx.openMikveh(b.dataset.open);
    });
    paint(true);
  }).catch(() => { $("#map").innerHTML = `<p class="empty">לא הצלחנו לטעון את המפה</p>`; });
}
export function update() { if (map) paint(false); }
export function unmount() { if (map) map.remove(); map = null; }

function paint(fit) {
  const {state} = ctx;
  const mode = MODES[opt.color];
  const colors = Object.fromEntries(mode.items.map(([k, , c]) => [k, c]));
  const counts = Object.fromEntries(mode.items.map(([k]) => [k, 0]));
  layers.mk.clearLayers(); layers.extra.clearLayers();
  const pts = [];
  let shown = 0, missing = 0;
  for (const m of state.mikvaot) {
    if (m.inactive && !opt.inactive) continue;
    if (opt.region && REGION[m.region] !== opt.region) continue;
    const p = mikvehPoint(m);
    if (!p) { missing++; continue; }
    if (!p.exact && !opt.est) continue;
    const k = mode.of(m);
    counts[k] = (counts[k] || 0) + 1;
    shown++;
    pts.push([p.lat, p.lng]);
    const cs = certStatus(m);
    const issues = (m.openIssueItems || []).length || m.openIssues || 0;
    L.circleMarker([p.lat, p.lng], {radius: 7, color: "#fff", weight: 2, fillColor: colors[k] || "#888", fillOpacity: p.exact ? 1 : 0.75, dashArray: p.exact ? null : "2 3"})
      .bindPopup(`<b>${esc(m.name)}</b><br>${esc([m.city, m.address].filter(Boolean).join(", "))}<br>
        ${esc(mikvehState(m))} · תעודה: ${esc(CERT_LABEL[cs])}${m.certificateExpiry ? " (" + esc(fmtDay(m.certificateExpiry)) + ")" : ""}<br>
        ביקור אחרון: ${m.lastVisitAt ? esc(fmtDay(m.lastVisitAt)) + " · " + esc(m.lastVisitBy || "") : "אין"}<br>
        ${issues ? `תקלות פתוחות: ${issues}<br>` : ""}${(m.replaceItems || []).length ? `אוצרות להחלפה: ${m.replaceItems.length}<br>` : ""}
        ${p.exact ? "" : "<i>מיקום משוער לפי הכתובת</i><br>"}${m.locationNote ? esc(m.locationNote) + "<br>" : ""}
        <a href="${wazeUrl(p.lat, p.lng)}" target="_blank" rel="noopener">Waze</a> · <a href="${gmapsUrl(p.lat, p.lng)}" target="_blank" rel="noopener">Google Maps</a><br>
        <button class="primary" style="margin-top:6px" data-open="${esc(m.id)}">כרטיס המקווה</button>`)
      .bindTooltip(m.name)
      .addTo(layers.mk);
    if (opt.pois) for (const x of m.pois || []) if (x.lat != null) {
      L.circleMarker([x.lat, x.lng], {radius: 5, color: "#fff", weight: 1.5, fillColor: "#f47230", fillOpacity: 1})
        .bindTooltip(`${label2(x)} · ${m.name}`).addTo(layers.extra);
    }
  }
  if (opt.renewals) {
    for (const r of state.renewals) {
      if (r.lat == null) continue;
      const m = state.mikvaot.find((x) => x.id === r.mikvehId);
      const p = m && mikvehPoint(m);
      if (p && r.distanceM > 500) L.polyline([[p.lat, p.lng], [r.lat, r.lng]], {color: "#6a4ce2", weight: 1.5, dashArray: "4 4"}).addTo(layers.extra);
      L.circleMarker([r.lat, r.lng], {radius: 4, color: "#fff", weight: 1, fillColor: "#6a4ce2", fillOpacity: 0.9})
        .bindTooltip(`חידוש תעודה: ${r.mikvehName || ""} · ${r.byName || ""} · ${r.at ? fmtDay(new Date(r.at)) : ""}${r.distanceM != null ? ` · ${Math.round(r.distanceM)} מ' מהמקווה` : ""}`)
        .addTo(layers.extra);
    }
  }
  $("#map-count").textContent = `${num(shown)} מקוואות על המפה · ${num(missing)} בלי מיקום באפליקציה`;
  const lg = document.getElementById("map-legend");
  if (lg) lg.innerHTML = `<b>${esc(mode.label)}</b><br>${mode.items.map(([k, l, c]) => `<i style="background:${c}"></i>${esc(l)} (${num(counts[k] || 0)})`).join("<br>")}
    ${opt.pois ? `<br><i style="background:#f47230"></i>נקודת עניין` : ""}${opt.renewals ? `<br><i style="background:#6a4ce2"></i>מקום חידוש תעודה` : ""}`;
  if (fit && pts.length) map.fitBounds(pts, {padding: [20, 20], maxZoom: 13});
}
const label2 = (x) => [POI[x.type], x.name].filter(Boolean).join(" ");
