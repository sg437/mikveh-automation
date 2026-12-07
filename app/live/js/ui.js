/** רכיבי ממשק משותפים: טבלה ממוינת עם ייצוא, כרטיס מדד, כרטיס גרף עם תצוגת טבלה, ובחירת טווח. */
import {range, fmtDay, fmtDateTime} from "./model.js";
import {spark, num} from "./charts.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export {num};

/** הגדרות התצוגה (נשמרות במכשיר). */
export const prefs = Object.assign({preset: "week", custom: null, region: "", council: "", role: ""},
  JSON.parse(localStorage.getItem("live.prefs") || "{}"));
if (prefs.custom) prefs.custom = {from: new Date(prefs.custom.from), to: new Date(prefs.custom.to)};
export const savePrefs = () => localStorage.setItem("live.prefs", JSON.stringify(prefs));
export const currentRange = (now = new Date()) => range(prefs.preset, now, prefs.custom);

export const PRESETS = [["today", "היום"], ["yesterday", "אתמול"], ["week", "השבוע"], ["month", "החודש"], ["7d", "7 ימים"],
  ["30d", "30 יום"], ["90d", "90 יום"], ["year", "השנה"], ["custom", "טווח…"]];

const toInput = (d) => d ? new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10) : "";

/** שורת הסינון שמעל הגרפים: טווח זמן + מסננים נוספים ([extra] – HTML). */
export function filterBar(onChange, extra = "") {
  const div = document.createElement("div");
  div.className = "filters";
  const r = currentRange();
  div.innerHTML = `
    <div class="seg" role="group" aria-label="טווח זמן">${PRESETS.map(([k, l]) =>
      `<button type="button" data-p="${k}" class="${prefs.preset === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <span class="custom ${prefs.preset === "custom" ? "" : "hidden"}">
      <input type="date" name="from" value="${toInput(prefs.custom && prefs.custom.from)}" aria-label="מתאריך">
      <span>עד</span>
      <input type="date" name="to" value="${toInput(prefs.custom && prefs.custom.to)}" aria-label="עד תאריך"></span>
    ${extra}
    <span class="range-note">${esc(r.label)} · משווה ל${esc(r.prevLabel)}</span>`;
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
    if (t.dataset.pref) { prefs[t.dataset.pref] = t.value; savePrefs(); onChange(); }
  });
  return div;
}
export const selectPref = (key, label, options) =>
  `<label class="sel"><span>${esc(label)}</span><select data-pref="${key}"><option value="">הכול</option>${options.map((o) =>
    `<option ${prefs[key] === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;

/** כרטיס מדד: מספר גדול, שינוי מול התקופה הקודמת (חץ + טקסט, לא צבע בלבד), וקו מגמה. */
export function kpi({label, value, ch = null, series = null, color, note = "", status = "", onClick = null, goodWhenUp = true}) {
  const dirCls = ch && ch.dir ? ((ch.dir > 0) === goodWhenUp ? "up" : "down") : "flat";
  const arrow = ch && ch.dir > 0 ? "▲" : ch && ch.dir < 0 ? "▼" : "";
  return `<div class="kpi ${status ? "st-" + status : ""} ${onClick ? "click" : ""}" ${onClick ? `data-go="${esc(onClick)}" tabindex="0"` : ""}>
    <div class="k-label">${esc(label)}</div>
    <div class="k-row"><div class="k-value">${typeof value === "number" ? num(value) : esc(value)}</div>${series ? spark(series, color) : ""}</div>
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
