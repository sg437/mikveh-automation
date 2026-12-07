/** עזרים משותפים למסכים. */
import {PALETTE} from "../charts.js";
import {prefs, esc, ago} from "../ui.js";
import {CAT_LABEL, fmtDay, fmtDateTime, addDays, dayStart, ilParts} from "../model.js";

/** קבוצות הפעולות בגרפים המוערמים – 8 לכל היותר, צבע קבוע לכל קבוצה. */
export const GROUPS = [
  {key: "visit", label: "ביקורים", cats: ["visit"]},
  {key: "renewal", label: "חידושי תעודה", cats: ["renewal"]},
  {key: "otzar", label: "החלפה / זריעה לאוצר", cats: ["replace", "zria"]},
  {key: "issue", label: "תקלות שדווחו", cats: ["issue"]},
  {key: "fix", label: "תקלות שטופלו", cats: ["fix"]},
  {key: "task", label: "משימות שבוצעו", cats: ["task"]},
  {key: "approval", label: "אישורי שלבי פיקוח", cats: ["approval"]},
  {key: "plug", label: "פקק בגג", cats: ["plug"]},
].map((g, i) => ({...g, color: PALETTE[i]}));
export const CAT_COLOR = Object.fromEntries(GROUPS.flatMap((g) => g.cats.map((c) => [c, g.color])));
CAT_COLOR.supervision = CAT_COLOR.visit; CAT_COLOR.followup = "#f18a59"; CAT_COLOR.chat = "#8593a3";

/** מסנן אזור / מועצה לפי ההגדרות. */
export const placeFilter = () => (e) => (!prefs.region || e.region === prefs.region) && (!prefs.council || e.council === prefs.council);

/** סדרה יומית ⇠ עמודות לפי יום / שבוע / חודש (לפי אורך הטווח), עם הקבוצות. */
export function bucketRows(daily, r) {
  const days = daily.length;
  const unit = days > 400 ? "month" : days > 62 ? "week" : "day";
  const out = [];
  let cur = null;
  for (const d of daily) {
    const dt = new Date(d.date);
    const p = ilParts(dt);
    const key = unit === "day" ? d.key : unit === "week" ? weekKey(dt) : `${p.y}-${p.m}`;
    if (!cur || cur.key !== key) {
      cur = {key, date: dt, total: 0, ...Object.fromEntries(GROUPS.map((g) => [g.key, 0]))};
      cur.label = unit === "day" ? `${String(p.d).padStart(2, "0")}/${String(p.m).padStart(2, "0")}` : unit === "week" ? `${p.d}/${p.m}` : `${p.m}/${String(p.y).slice(2)}`;
      cur.tipLabel = unit === "day" ? fmtDay(dt) : unit === "week" ? `שבוע מ-${fmtDay(dt)}` : `חודש ${p.m}/${p.y}`;
      out.push(cur);
    }
    for (const g of GROUPS) for (const c of g.cats) cur[g.key] += d[c] || 0;
    cur.total += d.total;
  }
  return {rows: out, unit};
}
const weekKey = (d) => { const s = dayStart(d); const p = ilParts(s); const wd = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); return fmtDay(addDays(s, -wd)); };

/** שורה בפיד הפעילות. */
export function feedItem(e, worker, isNew = false) {
  return `<li class="${isNew ? "new" : ""}" data-m="${esc(e.mikvehId)}"><span class="dot" style="background:${CAT_COLOR[e.cat] || "#999"}" aria-hidden="true"></span>
    <div class="what"><b>${esc(worker ? worker.name : "")}</b> · ${esc(e.label)}${e.n > 1 ? ` (${e.n})` : ""}${e.mikveh ? ` · <a href="#" data-mk="${esc(e.mikvehId)}">${esc(e.mikveh)}</a>` : ""}
    ${e.detail || e.city ? `<small>${esc([e.city, e.detail].filter(Boolean).join(" · "))}</small>` : ""}</div>
    <time datetime="${e.at.toISOString()}" title="${esc(fmtDateTime(e.at))}">${esc(ago(e.at))}</time></li>`;
}
export {CAT_LABEL};
