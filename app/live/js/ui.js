/** רכיבי ממשק משותפים: טבלה ממוינת עם ייצוא, כרטיס מדד, כרטיס גרף עם תצוגת טבלה, ובחירת טווח. */
import {range, fmtDay, fmtDateTime, fmtHeb, hebParts, gem, hebYearStart, hebMonthsOf, addDays, dayKey} from "./model.js";
import {spark, num} from "./charts.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export {num};

/** הגדרות התצוגה (נשמרות במכשיר). */
export const prefs = Object.assign({preset: "week", custom: null, region: "", council: "", role: ""},
  JSON.parse(localStorage.getItem("live.prefs") || "{}"));
if (prefs.preset === "month") prefs.preset = "hmonth";
if (prefs.preset === "year") prefs.preset = "hyear";
if (prefs.custom) prefs.custom = {from: new Date(prefs.custom.from), to: new Date(prefs.custom.to)};
export const savePrefs = () => localStorage.setItem("live.prefs", JSON.stringify(prefs));
export const currentRange = (now = new Date()) => range(prefs.preset, now, prefs.custom);

/** הכפתורים בשורת הטווח. החודש והשנה – לפי הלוח העברי. */
export function presets(now = new Date()) {
  const h = hebParts(now);
  return [["today", "היום"], ["yesterday", "אתמול"], ["week", "השבוע"], ["hmonth", h.name], ["hyear", gem(h.y)],
    ["30d", "30 יום"], ["90d", "90 יום"], ["custom", "טווח לועזי…"]];
}
/** בחירת שנה עברית שלמה או חודש עברי שלם – 3 השנים האחרונות. */
function hebPicker(now = new Date()) {
  let ys = hebYearStart(now);
  const groups = [];
  for (let i = 0; i < 3; i++) {
    const y = hebParts(ys).y;
    const months = hebMonthsOf(ys).filter((m) => m.start <= now);
    groups.push(`<optgroup label="${gem(y)}"><option value="hy:${y}">כל שנת ${gem(y)}</option>${months.reverse().map((m) =>
      `<option value="hm:${dayKey(m.start)}">${m.name} ${gem(y)}</option>`).join("")}</optgroup>`);
    ys = hebYearStart(addDays(ys, -1));
  }
  const cur = String(prefs.preset);
  return `<label class="sel"><span>שנה / חודש עברי</span><select data-heb><option value="">בחירה…</option>${groups.join("")}</select></label>`
    .replace(`value="${cur}"`, `value="${cur}" selected`);
}

const toInput = (d) => d ? new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10) : "";

/** שורת הסינון שמעל הגרפים: טווח זמן + מסננים נוספים ([extra] – HTML). */
export function filterBar(onChange, extra = "") {
  const div = document.createElement("div");
  div.className = "filters";
  const r = currentRange();
  div.innerHTML = `
    <div class="seg" role="group" aria-label="טווח זמן">${presets().map(([k, l]) =>
      `<button type="button" data-p="${k}" class="${prefs.preset === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <span class="custom ${prefs.preset === "custom" ? "" : "hidden"}">
      <input type="date" name="from" value="${toInput(prefs.custom && prefs.custom.from)}" aria-label="מתאריך">
      <span>עד</span>
      <input type="date" name="to" value="${toInput(prefs.custom && prefs.custom.to)}" aria-label="עד תאריך"></span>
    ${hebPicker()}
    ${extra}
    <span class="range-note"><b>${esc(r.label)}</b> · ${esc(fmtHeb(r.from, false))} – ${esc(fmtHeb(new Date(r.to - 1)))} · משווה ל${esc(r.prevLabel)}</span>`;
  div.addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]");
    if (!b) return;
    prefs.preset = b.dataset.p;
    if (prefs.preset === "custom" && !prefs.custom) { const t = new Date(); prefs.custom = {from: new Date(t - 30 * 864e5), to: t}; }
    savePrefs(); onChange();
  });
  div.addEventListener("change", (e) => {
    const t = e.target;
    if (t.name === "from" || t.name === "to") {
      const f = $("[name=from]", div).value, to = $("[name=to]", div).value;
      if (f && to) { prefs.custom = {from: new Date(f + "T12:00:00"), to: new Date(to + "T12:00:00")}; savePrefs(); onChange(); }
      return;
    }
    if (t.dataset.heb != null && t.value) { prefs.preset = t.value; savePrefs(); onChange(); return; }
    if (t.dataset.pref) { prefs[t.dataset.pref] = t.value; savePrefs(); onChange(); }
  });
  return div;
}
export const selectPref = (key, label, options) =>
  `<label class="sel"><span>${esc(label)}</span><select data-pref="${key}"><option value="">הכול</option>${options.map((o) =>
    `<option ${prefs[key] === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;

/** סמלים קטנים לכרטיסי המדדים (SVG, קו 2px). */
const ICONS = {
  total: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
  visit: '<path d="M3 11 12 4l9 7"/><path d="M5 10v9h14v-9"/><path d="M10 19v-5h4v5"/>',
  renewal: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h5"/><circle cx="15" cy="16" r="2"/>',
  fix: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8V20h3.2l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.6-.6-.6-2.6z"/>',
  otzar: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  approval: '<path d="M12 3l2.4 1.6 2.9-.2.9 2.8 2.3 1.8-1 2.7 1 2.7-2.3 1.8-.9 2.8-2.9-.2L12 21l-2.4-1.6-2.9.2-.9-2.8-2.3-1.8 1-2.7-1-2.7 2.3-1.8.9-2.8 2.9.2z"/><path d="m9 12 2 2 4-4"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  cert: '<circle cx="12" cy="9" r="5"/><path d="m9 13-2 8 5-3 5 3-2-8"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  build: '<path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  install: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
};
export const icon = (k) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ICONS.total}</svg>`;

/** כרטיס מדד: מספר גדול, שינוי מול התקופה הקודמת (חץ + טקסט, לא צבע בלבד), וקו מגמה. */
export function kpi({label, value, ch = null, series = null, color = "#257de0", ic = "", note = "", status = "", onClick = null, goodWhenUp = true, hero = false}) {
  const dirCls = ch && ch.dir ? ((ch.dir > 0) === goodWhenUp ? "up" : "down") : "flat";
  const arrow = ch && ch.dir > 0 ? "▲" : ch && ch.dir < 0 ? "▼" : "";
  const c = status === "bad" ? "#dc3c3d" : status === "warn" ? "#e29a00" : status === "ok" ? "#0aac23" : color;
  return `<div class="kpi ${hero ? "hero-k" : ""} ${status ? "st-" + status : ""} ${onClick ? "click" : ""}" style="--c:${c}" ${onClick ? `data-go="${esc(onClick)}" tabindex="0"` : ""}>
    <div class="k-top">${ic ? `<span class="k-ic">${icon(ic)}</span>` : ""}<span class="k-label">${esc(label)}</span></div>
    <div class="k-row"><div class="k-value">${typeof value === "number" ? num(value) : esc(value)}</div>${series && series.length > 1 ? spark(series, hero ? "#E8C15A" : c, hero ? 120 : 96, hero ? 36 : 28) : ""}</div>
    <div class="k-foot">${ch && ch.text ? `<span class="chg ${dirCls}">${arrow} <bdi dir="ltr">${esc(ch.text)}</bdi></span>` : ""}<span class="k-note">${esc(note)}</span></div>
  </div>`;
}

/**
 * כרטיס גרף: כותרת, כפתור "טבלה" (אותו מידע בטבלה – נגישות), וכפתור ייצוא.
 * draw(host) מצייר את הגרף; table = {columns, rows} לתצוגת הטבלה ולייצוא.
 */
export function chartCard(title, draw, table, {sub = "", legendHtml = "", wide = false, exportName = title} = {}) {
  const c = document.createElement("section");
  c.className = `card${wide ? " wide" : ""}`;
  c.innerHTML = `<header><div><h3>${esc(title)}</h3>${sub ? `<p class="sub">${esc(sub)}</p>` : ""}</div>
    <div class="tools">${table ? `<button type="button" class="ghost" data-t="table" aria-pressed="false">טבלה</button>
    <button type="button" class="ghost" data-t="xls" title="ייצוא לאקסל">⬇ אקסל</button>` : ""}</div></header>
    ${legendHtml}<div class="plot"></div><div class="tbl hidden"></div>`;
  const plot = $(".plot", c), tbl = $(".tbl", c);
  c._draw = () => draw(plot);
  c.addEventListener("click", (e) => {
    const b = e.target.closest("[data-t]");
    if (!b) return;
    if (b.dataset.t === "xls") return exportXlsx(exportName, [{name: title, ...table}]);
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", on);
    b.textContent = on ? "גרף" : "טבלה";
    plot.classList.toggle("hidden", on); tbl.classList.toggle("hidden", !on);
    if (on && !tbl.firstChild) tbl.appendChild(dataTable(table, {exportName}));
  });
  return c;
}

/**
 * טבלה ממוינת. columns: [{key, label, get?(row), fmt?(v,row), html?(row), num?, cls?}]
 * opts: {onRow(row), search, exportName, limit, sortKey, sortDir, toolbar}
 */
export function dataTable({columns, rows}, opts = {}) {
  const wrap = document.createElement("div");
  wrap.className = "dt";
  let sortKey = opts.sortKey || null, dir = opts.sortDir || -1, q = "", shown = opts.limit || 200;
  const val = (c, r) => (c.get ? c.get(r) : r[c.key]);
  const text = (c, r) => { const v = val(c, r); return c.fmt ? c.fmt(v, r) : v instanceof Date ? fmtDateTime(v) : Array.isArray(v) ? v.join(", ") : v ?? ""; };
  wrap.innerHTML = `<div class="dt-bar">
      ${opts.search !== false ? `<input type="search" placeholder="חיפוש בטבלה…" aria-label="חיפוש בטבלה">` : ""}
      <span class="count"></span>${opts.toolbar || ""}
      ${opts.exportName ? `<button type="button" class="ghost" data-x>⬇ ייצוא לאקסל</button>` : ""}</div>
    <div class="dt-body"></div>`;
  const body = $(".dt-body", wrap);
  function render() {
    let list = rows;
    if (q) { const s = q.toLowerCase(); list = list.filter((r) => columns.some((c) => String(text(c, r)).toLowerCase().includes(s))); }
    if (sortKey) {
      const c = columns.find((x) => x.key === sortKey);
      list = [...list].sort((a, b) => {
        const x = val(c, a), y = val(c, b);
        if (x == null || x === "") return 1;
        if (y == null || y === "") return -1;
        return (x instanceof Date || typeof x === "number" ? x - y : String(x).localeCompare(String(y), "he")) * dir;
      });
    }
    $(".count", wrap).textContent = `${num(list.length)} שורות`;
    const idx = new Map(rows.map((r, i) => [r, i]));
    body.innerHTML = `<div class="dt-scroll"><table><thead><tr>${columns.map((c) =>
        `<th data-k="${c.key}" class="${c.num ? "n" : ""} ${sortKey === c.key ? (dir > 0 ? "asc" : "desc") : ""}" scope="col" tabindex="0">${esc(c.label)}</th>`).join("")}</tr></thead>
      <tbody>${list.slice(0, shown).map((r) => `<tr data-i="${idx.get(r)}" class="${opts.onRow ? "click" : ""} ${opts.rowClass ? opts.rowClass(r) : ""}">${columns.map((c) =>
        `<td class="${c.num ? "n" : ""} ${c.cls || ""}">${c.html ? c.html(r) : esc(text(c, r))}</td>`).join("")}</tr>`).join("")}</tbody></table>
      ${list.length ? "" : `<p class="empty">אין שורות</p>`}</div>
      ${list.length > shown ? `<button type="button" class="more ghost">הצגת עוד (${num(list.length - shown)})</button>` : ""}`;
  }
  let timer = 0;
  wrap.addEventListener("input", (e) => { if (e.target.type === "search") { clearTimeout(timer); timer = setTimeout(() => { q = e.target.value.trim(); render(); }, 150); } });
  const sortBy = (k) => { if (sortKey === k) dir = -dir; else { sortKey = k; dir = -1; } render(); };
  wrap.addEventListener("keydown", (e) => { const th = e.target.closest("th[data-k]"); if (th && e.key === "Enter") sortBy(th.dataset.k); });
  wrap.addEventListener("click", (e) => {
    const th = e.target.closest("th[data-k]");
    if (th) return sortBy(th.dataset.k);
    if (e.target.closest(".more")) { shown += 500; return render(); }
    if (e.target.closest("[data-x]")) return exportXlsx(opts.exportName, [{name: opts.exportName, columns, rows}]);
    const tr = e.target.closest("tr[data-i]");
    if (tr && opts.onRow && !e.target.closest("a,button")) opts.onRow(rows[+tr.dataset.i]);
  });
  render();
  return wrap;
}

// ---------- ייצוא לאקסל (SheetJS, נטען רק כשצריך) ----------

let XLSX = null;
/** sheets: [{name, columns, rows}] – קובץ אחד עם לשונית לכל טבלה, מימין לשמאל. */
export async function exportXlsx(fileName, sheets) {
  if (!XLSX) XLSX = await import("https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs");
  const wb = XLSX.utils.book_new();
  wb.Workbook = {Views: [{RTL: true}]};
  const used = new Set();
  for (const sh of sheets) {
    const aoa = [sh.columns.map((c) => c.label)];
    for (const r of sh.rows) {
      aoa.push(sh.columns.map((c) => {
        const v = c.get ? c.get(r) : r[c.key];
        if (c.xls) return c.xls(v, r);
        if (v instanceof Date) return v;
        if (Array.isArray(v)) return v.join(", ");
        if (typeof v === "boolean") return v ? "כן" : "לא";
        return c.fmt && typeof v !== "number" ? c.fmt(v, r) : v ?? "";
      }));
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa, {cellDates: true, dateNF: "dd/mm/yyyy hh:mm"});
    ws["!cols"] = sh.columns.map((c, i) => ({wch: Math.min(60, Math.max(8, c.label.length + 2, ...aoa.slice(1, 200).map((row) => String(row[i] ?? "").length * 0.9)))}));
    ws["!autofilter"] = {ref: ws["!ref"]};
    let name = String(sh.name || "גיליון").replace(/[\\/?*[\]:]/g, " ").slice(0, 31);
    while (used.has(name)) name = name.slice(0, 28) + "_" + used.size;
    used.add(name);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  const data = XLSX.write(wb, {bookType: "xlsx", type: "array", cellDates: true});
  const url = URL.createObjectURL(new Blob([data], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileName} ${fmtDay(new Date()).replace(/\//g, "-")}.xlsx`.replace(/[\\/:*?"<>|]/g, " ");
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** תג מצב – תמיד עם טקסט (לא צבע בלבד). */
export const badge = (text, kind = "") => `<span class="badge ${kind}">${esc(text)}</span>`;
export const ago = (d) => {
  if (!(d instanceof Date)) return "";
  const s = (Date.now() - d) / 1000;
  if (s < 60) return "עכשיו";
  if (s < 3600) return `לפני ${Math.round(s / 60)} דק'`;
  if (s < 86400) return `לפני ${Math.round(s / 3600)} שע'`;
  if (s < 86400 * 30) return `לפני ${Math.round(s / 86400)} ימים`;
  return fmtDay(d);
};
