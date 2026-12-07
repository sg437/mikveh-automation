/** טעינת Leaflet (מפות) רק כשצריך. */
let p = null;
export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!p) p = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    s.crossOrigin = "";
    s.onload = () => res(window.L);
    s.onerror = rej;
    document.head.appendChild(s);
  });
  return p;
}
export function baseLayer(L) {
  return L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 19, attribution: "© OpenStreetMap"});
}
export const wazeUrl = (lat, lng) => `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
export const gmapsUrl = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
