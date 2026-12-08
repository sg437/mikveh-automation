/**
 * גרפים ב-SVG, בלי ספריות: עמודות (אופקיות ומוערמות), קווים להשוואה, מפת חום וסרגל מצב.
 * כללי העיצוב: סימונים דקים עם קצה מעוגל 4px, רווח 2px בין מקטעים, קו 2px, רשת עדינה, ציר אחד בלבד,
 * מקרא כשיש 2 סדרות ומעלה, חלונית מידע במעבר עכבר / נגיעה, וטבלה חלופית לכל גרף.
 */

/** הפלטה הקטגורית (נבדקה לעיוורון צבעים) – לפי סדר קבוע, אף פעם לא במחזור. */
export const PALETTE = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
/** צבעי מצב – שמורים למצב בלבד, תמיד עם תווית. */
export const STATUS_COLOR = {good: "#0aac23", warning: "#fbb315", serious: "#f18a59", critical: "#dc3c3d", none: "#a7b0ba"};
/** רמפה סדרתית (גוון אחד, בהיר ⇠ כהה) למפות חום. */
export const SEQ = ["#eef4fd", "#cfe1f8", "#a3c7f1", "#6fa6e8", "#3d84dd", "#1f63b8", "#154a8a"];

const NS = "http://www.w3.org/2000/svg";
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
export const num = (n) => (n == null || isNaN(n) ? "" : Number(n).toLocaleString("he-IL"));

// ---------- חלונית מידע ----------

let tipEl = null;
function tip() {
  if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "chart-tip"; tipEl.setAttribute("role", "status"); document.body.appendChild(tipEl); }
  return tipEl;
}
export function showTip(evt, html) {
  const t = tip();
  t.innerHTML = html;
  t.style.display = "block";
  const p = evt.touches ? evt.touches[0] : evt;
  const w = t.offsetWidth, h = t.offsetHeight;
  let x = p.clientX + 14, y = p.clientY - h - 10;
  if (x + w > innerWidth - 8) x = p.clientX - w - 14;
  if (y < 8) y = p.clientY + 16;
  t.style.left = `${Math.max(8, x)}px`; t.style.top = `${y}px`;
}
export function hideTip() { if (tipEl) tipEl.style.display = "none"; }
const tipRow = (color, label, value) =>
  `<div class="tr">${color ? `<i style="background:${color}"></i>` : ""}<span>${esc(label)}</span><b>${esc(value)}</b></div>`;

function svg(w, h) {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", `0 0 ${w} ${h}`); s.setAttribute("width", w); s.setAttribute("height", h);
  s.setAttribute("role", "img");
  // בתוך דף RTL העיגון של טקסט ב-SVG מתהפך; קובעים LTR לחישוב המיקומים (העברית עצמה עדיין מוצגת נכון)
  s.style.direction = "ltr";
  return s;
}
const el = (tag, attrs = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
};
/** מלבן עם קצה מעוגל רק בצד הנתון (הצד שמול הבסיס). dir: up | right | left */
function barPath(x, y, w, h, dir, r = 4) {
  r = Math.max(0, Math.min(r, (dir === "up" ? w : h) / 2, dir === "up" ? h : w));
  if (dir === "up") return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  if (dir === "left") return `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w}Z`;
  return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
}
/** קו בסיס נעים: 0, ומקסימום "עגול". */
function niceMax(v) {
  if (v <= 4) return 4; // ספירות – תמיד מספרים שלמים בציר
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
function ticks(max) {
  const n = [4, 5, 3, 2, 6].find((k) => max >= k && Number.isInteger(max / k)) || 4;
  return Array.from({length: n + 1}, (_, i) => Math.round((max / n) * i * 100) / 100);
}

/** מקרא (HTML) – זהות הסדרה לא נשענת על צבע בלבד: יש תמיד שם. */
export function legend(items) {
  return `<div class="legend">${items.map((i) => `<span><i style="background:${i.color}${i.dash ? ";background:repeating-linear-gradient(90deg," + i.color + " 0 4px,transparent 4px 7px)" : ""}"></i>${esc(i.label)}</span>`).join("")}</div>`;
}

// ---------- עמודות אופקיות (דירוג) ----------

/**
 * data: [{label, value, color?, sub?, id?}]. הצבע לפי הישות (לא לפי המקום בדירוג). opts: {format, onClick, max}
 * בעברית העמודות יוצאות מימין (הבסיס בצד ימין, כמו הטקסט).
 */
export function hbars(host, data, opts = {}) {
  const fmt = opts.format || num;
  host.innerHTML = "";
  if (!data.length) { host.innerHTML = `<p class="empty">אין נתונים בטווח הזה</p>`; return; }
  const W = Math.max(280, host.clientWidth || 600);
  const labelW = Math.min(170, Math.round(W * 0.34)), valW = 56, rowH = 30, bar = 14;
  const H = data.length * rowH + 4;
  const s = svg(W, H);
  const max = opts.max || Math.max(...data.map((d) => d.value), 1);
  const plotW = W - labelW - valW - 8;
  data.forEach((d, i) => {
    const y = i * rowH + 2;
    const g = el("g", {class: "hit", tabindex: 0});
    g.appendChild(el("rect", {x: 0, y, width: W, height: rowH, fill: "transparent"}));
    g.appendChild(el("text", {x: W - 4, y: y + rowH / 2 + 4, "text-anchor": "end", class: "lbl"}, clip(d.label, labelW)));
    const w = d.value > 0 ? Math.max(3, (d.value / max) * plotW) : 0;
    const x0 = W - labelW - 6;
    if (w) g.appendChild(el("path", {d: barPath(x0 - w, y + (rowH - bar) / 2, w, bar, "left"), fill: d.color || PALETTE[0]}));
    g.appendChild(el("text", {x: x0 - w - 6, y: y + rowH / 2 + 4, "text-anchor": "end", class: "val"}, fmt(d.value)));
    const html = `<b>${esc(d.label)}</b>${tipRow(d.color || PALETTE[0], opts.valueLabel || "סה\"כ", fmt(d.value))}${d.sub ? `<div class="sub">${esc(d.sub)}</div>` : ""}`;
    g.addEventListener("pointermove", (e) => showTip(e, html));
    g.addEventListener("pointerleave", hideTip);
    if (opts.onClick) { g.style.cursor = "pointer"; g.addEventListener("click", () => opts.onClick(d)); g.addEventListener("keydown", (e) => e.key === "Enter" && opts.onClick(d)); }
    s.appendChild(g);
  });
  host.appendChild(s);
}
function clip(s, px) {
  const max = Math.max(4, Math.floor(px / 7.2));
  s = String(s || "");
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

// ---------- עמודות מוערמות לאורך זמן ----------

/**
 * rows: [{date, label, ...values}]; series: [{key, label, color}].
 * עמודה לכל יום / שבוע; רווח 2px בין המקטעים; קצה מעוגל רק למקטע העליון.
 */
export function stacked(host, rows, series, opts = {}) {
  host.innerHTML = "";
  if (!rows.some((r) => series.some((se) => r[se.key] > 0))) { host.innerHTML = `<p class="empty">${opts.emptyText || "אין פעילות בטווח הזה"}</p>`; return; }
  const W = Math.max(300, host.clientWidth || 700), H = opts.height || 240;
  const m = {t: 10, r: 8, b: 26, l: 36};
  const s = svg(W, H);
  const totals = rows.map((r) => series.reduce((n, se) => n + (r[se.key] || 0), 0));
  const max = niceMax(Math.max(...totals, 1));
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const step = pw / Math.max(rows.length, 1);
  const bw = Math.max(2, Math.min(24, step * 0.62));
  for (const tv of ticks(max)) {
    const y = m.t + ph - (tv / max) * ph;
    s.appendChild(el("line", {x1: m.l, x2: W - m.r, y1: y, y2: y, class: tv ? "grid" : "axis"}));
    s.appendChild(el("text", {x: m.l - 6, y: y + 4, "text-anchor": "end", class: "tick"}, num(tv)));
  }
  const every = Math.ceil(rows.length / Math.max(1, Math.floor(pw / 74)));
  rows.forEach((r, i) => {
    const cx = m.l + step * i + step / 2;
    const g = el("g", {class: "hit"});
    g.appendChild(el("rect", {x: cx - step / 2, y: m.t, width: step, height: ph, fill: "transparent"}));
    let y = m.t + ph;
    const parts = series.filter((se) => r[se.key] > 0);
    parts.forEach((se, k) => {
      const h = (r[se.key] / max) * ph;
      const top = k === parts.length - 1;
      const hh = Math.max(1, h - (k ? 2 : 0)); // רווח 2px מהמקטע שמתחת
      y -= h;
      g.appendChild(top ? el("path", {d: barPath(cx - bw / 2, y + (k ? 2 : 0), bw, hh, "up"), fill: se.color})
        : el("rect", {x: cx - bw / 2, y: y + (k ? 2 : 0), width: bw, height: hh, fill: se.color}));
    });
    if (i % every === 0) s.appendChild(el("text", {x: cx, y: H - 8, "text-anchor": "middle", class: "tick"}, r.label));
    const html = `<b>${esc(r.tipLabel || r.label)}</b>` + series.filter((se) => r[se.key]).reverse().map((se) => tipRow(se.color, se.label, num(r[se.key]))).join("")
      + `<div class="tr total"><span>סה"כ</span><b>${num(totals[i])}</b></div>`;
    g.addEventListener("pointermove", (e) => showTip(e, html));
    g.addEventListener("pointerleave", hideTip);
    if (opts.onClick) { g.style.cursor = "pointer"; g.addEventListener("click", () => opts.onClick(r)); }
    s.appendChild(g);
  });
  host.appendChild(s);
}

// ---------- קווים (תקופה נוכחית מול קודמת) ----------

/** xs: תוויות לציר; series: [{label, values, color, dash}]. מצביע אנכי + חלונית לכל הסדרות. */
export function lines(host, xs, series, opts = {}) {
  host.innerHTML = "";
  const W = Math.max(300, host.clientWidth || 700), H = opts.height || 220;
  const m = {t: 12, r: 12, b: 26, l: 36};
  const s = svg(W, H);
  const max = niceMax(Math.max(1, ...series.flatMap((se) => se.values.filter((v) => v != null))));
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const X = (i) => m.l + (xs.length < 2 ? pw / 2 : (pw * i) / (xs.length - 1));
  const Y = (v) => m.t + ph - (v / max) * ph;
  for (const tv of ticks(max)) {
    s.appendChild(el("line", {x1: m.l, x2: W - m.r, y1: Y(tv), y2: Y(tv), class: tv ? "grid" : "axis"}));
    s.appendChild(el("text", {x: m.l - 6, y: Y(tv) + 4, "text-anchor": "end", class: "tick"}, num(tv)));
  }
  const every = Math.ceil(xs.length / Math.max(1, Math.floor(pw / 74)));
  xs.forEach((x, i) => { if (i % every === 0) s.appendChild(el("text", {x: X(i), y: H - 8, "text-anchor": "middle", class: "tick"}, x)); });
  for (const se of series) {
    let d = "";
    se.values.forEach((v, i) => { if (v != null) d += `${d ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; });
    s.appendChild(el("path", {d, fill: "none", stroke: se.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round",
      "stroke-dasharray": se.dash ? "5 4" : null}));
  }
  const cross = el("line", {y1: m.t, y2: m.t + ph, class: "cross", visibility: "hidden"});
  s.appendChild(cross);
  const dots = series.map((se) => { const c = el("circle", {r: 4, fill: se.color, stroke: "#fff", "stroke-width": 2, visibility: "hidden"}); s.appendChild(c); return c; });
  const ov = el("rect", {x: m.l, y: m.t, width: pw, height: ph, fill: "transparent"});
  ov.addEventListener("pointermove", (e) => {
    const r = s.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(xs.length - 1, Math.round(((px - m.l) / pw) * (xs.length - 1))));
    cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("visibility", "visible");
    series.forEach((se, k) => {
      const v = se.values[i];
      dots[k].setAttribute("visibility", v == null ? "hidden" : "visible");
      if (v != null) { dots[k].setAttribute("cx", X(i)); dots[k].setAttribute("cy", Y(v)); }
    });
    showTip(e, `<b>${esc((opts.tipLabels || xs)[i])}</b>` + series.map((se) => tipRow(se.color, se.label, se.values[i] == null ? "–" : num(se.values[i]))).join(""));
  });
  ov.addEventListener("pointerleave", () => { hideTip(); cross.setAttribute("visibility", "hidden"); dots.forEach((d) => d.setAttribute("visibility", "hidden")); });
  s.appendChild(ov);
  host.appendChild(s);
}

// ---------- מפת חום (יום בשבוע × שעה) ----------

export function heatmap(host, grid, rowLabels, colLabels, opts = {}) {
  host.innerHTML = "";
  const W = Math.max(300, host.clientWidth || 700);
  const lw = 56, cols = colLabels.length, cw = Math.max(10, Math.floor((W - lw - 4) / cols)), ch = 22;
  const H = rowLabels.length * ch + 22;
  const s = svg(lw + cw * cols + 4, H);
  const max = Math.max(1, ...grid.flat());
  grid.forEach((row, r) => {
    s.appendChild(el("text", {x: lw - 6, y: r * ch + ch / 2 + 4, "text-anchor": "end", class: "tick"}, rowLabels[r]));
    row.forEach((v, c) => {
      const lvl = v ? Math.min(SEQ.length - 1, 1 + Math.floor((v / max) * (SEQ.length - 1.01))) : 0;
      const rect = el("rect", {x: lw + c * cw + 1, y: r * ch + 1, width: cw - 2, height: ch - 2, rx: 3, fill: v ? SEQ[lvl] : "#f3f5f7"});
      rect.addEventListener("pointermove", (e) => showTip(e, `<b>${esc(rowLabels[r])} · ${esc(colLabels[c])}</b>${tipRow("", opts.valueLabel || "פעולות", num(v))}`));
      rect.addEventListener("pointerleave", hideTip);
      s.appendChild(rect);
    });
  });
  colLabels.forEach((l, c) => { if (c % 2 === 0) s.appendChild(el("text", {x: lw + c * cw + cw / 2, y: H - 6, "text-anchor": "middle", class: "tick"}, l)); });
  host.appendChild(s);
  host.insertAdjacentHTML("beforeend", `<div class="scale"><span>פחות</span>${SEQ.slice(1).map((c) => `<i style="background:${c}"></i>`).join("")}<span>יותר</span></div>`);
}

// ---------- סרגל מצב (התפלגות) ----------

/** parts: [{label, value, color}] – סרגל אחד מחולק, עם מקרא ומספרים (לא צבע בלבד). */
export function meter(host, parts, opts = {}) {
  const total = parts.reduce((n, p) => n + p.value, 0) || 1;
  const segs = parts.filter((p) => p.value > 0);
  host.innerHTML = `<div class="meter">${segs.map((p, i) =>
    `<span data-i="${i}" style="flex:${p.value};background:${p.color}"></span>`).join("")}</div>
    <div class="meter-legend">${parts.map((p) => `<button type="button" class="ml" data-k="${esc(p.key || "")}"><i style="background:${p.color}"></i>${esc(p.label)} <b>${num(p.value)}</b> <small>${Math.round((p.value / total) * 100)}%</small></button>`).join("")}</div>`;
  host.querySelectorAll(".meter span").forEach((sp) => {
    const p = segs[+sp.dataset.i];
    sp.addEventListener("pointermove", (e) => showTip(e, `${tipRow(p.color, p.label, `${num(p.value)} (${Math.round((p.value / total) * 100)}%)`)}`));
    sp.addEventListener("pointerleave", hideTip);
  });
  if (opts.onClick) host.querySelectorAll(".ml").forEach((b) => b.addEventListener("click", () => opts.onClick(b.dataset.k)));
}

// ---------- קו זעיר לכרטיס מדד ----------

export function spark(values, color = PALETTE[0], w = 96, h = 28) {
  if (!values.length) return "";
  const max = Math.max(1, ...values);
  const X = (i) => (values.length < 2 ? w / 2 : (i * (w - 4)) / (values.length - 1) + 2);
  const Y = (v) => h - 3 - (v / max) * (h - 6);
  const d = values.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(values.length - 1)}" cy="${Y(values[values.length - 1])}" r="3" fill="${color}"/></svg>`;
}

/** מצייר מחדש כשהרוחב משתנה. */
export function responsive(host, draw) {
  let w = 0;
  const ro = new ResizeObserver(() => { if (Math.abs(host.clientWidth - w) > 4) { w = host.clientWidth; draw(); } });
  ro.observe(host);
  draw();
  return () => ro.disconnect();
}

// ---------- עמודות אופקיות מוערמות (השוואה בין עובדים לפי סוג) ----------

/** rows: [{label, id, ...values}]; series: [{key, label, color}]. בסיס בצד ימין. */
export function hstacked(host, rows, series, opts = {}) {
  host.innerHTML = "";
  if (!rows.length) { host.innerHTML = `<p class="empty">אין נתונים בטווח הזה</p>`; return; }
  const W = Math.max(300, host.clientWidth || 700);
  const labelW = Math.min(160, Math.round(W * 0.3)), valW = 44, rowH = 28, bar = 14;
  const s = svg(W, rows.length * rowH + 4);
  const totals = rows.map((r) => series.reduce((n, se) => n + (r[se.key] || 0), 0));
  const max = Math.max(1, ...totals);
  const plotW = W - labelW - valW - 10;
  rows.forEach((r, i) => {
    const y = i * rowH + 2, x0 = W - labelW - 6;
    const g = el("g", {class: "hit", tabindex: 0});
    g.appendChild(el("rect", {x: 0, y, width: W, height: rowH, fill: "transparent"}));
    g.appendChild(el("text", {x: W - 4, y: y + rowH / 2 + 4, "text-anchor": "end", class: "lbl"}, clip(r.label, labelW)));
    let x = x0;
    const parts = series.filter((se) => r[se.key] > 0);
    parts.forEach((se, k) => {
      const w = Math.max(2, (r[se.key] / max) * plotW);
      const last = k === parts.length - 1;
      const ww = Math.max(1, w - (k ? 2 : 0));
      x -= w;
      g.appendChild(last ? el("path", {d: barPath(x, y + (rowH - bar) / 2, ww, bar, "left"), fill: se.color})
        : el("rect", {x, y: y + (rowH - bar) / 2, width: ww, height: bar, fill: se.color}));
    });
    g.appendChild(el("text", {x: x - 6, y: y + rowH / 2 + 4, "text-anchor": "end", class: "val"}, num(totals[i])));
    const html = `<b>${esc(r.label)}</b>` + parts.map((se) => tipRow(se.color, se.label, num(r[se.key]))).join("")
      + `<div class="tr total"><span>סה"כ</span><b>${num(totals[i])}</b></div>`;
    g.addEventListener("pointermove", (e) => showTip(e, html));
    g.addEventListener("pointerleave", hideTip);
    if (opts.onClick) { g.style.cursor = "pointer"; g.addEventListener("click", () => opts.onClick(r)); g.addEventListener("keydown", (e) => e.key === "Enter" && opts.onClick(r)); }
    s.appendChild(g);
  });
  host.appendChild(s);
}
