// בדיקות ללוגיקה של מרכז הנתונים (app/live/js/model.js): node tools/live-model-test.mjs
import assert from "node:assert/strict";
import * as M from "../app/live/js/model.js";
import {generate} from "../app/live/js/demo.js";

const now = new Date("2026-12-07T10:30:00Z"); // יום שני, 12:30 בשעון ישראל
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("✓", name); };

t("dayStart בשעון ישראל", () => {
  assert.equal(M.dayStart(now).toISOString(), "2026-12-06T22:00:00.000Z");
  assert.equal(M.dayStart(new Date("2026-07-01T21:30:00Z")).toISOString(), "2026-07-01T21:00:00.000Z"); // קיץ: +3
});
t("שבוע מתחיל ביום ראשון, והשבוע הקודם עד אותה נקודה", () => {
  const r = M.range("week", now);
  assert.equal(M.weekday(r.from), 0);
  assert.equal(r.prev.to - r.prev.from, now - r.from);
});
t("חודש והחודש הקודם", () => {
  const r = M.range("month", now);
  assert.equal(M.fmtDay(r.from), "01/12/2026");
  assert.equal(M.fmtDay(r.prev.from), "01/11/2026");
});
t("טווח מותאם", () => {
  const r = M.range("custom", now, {from: new Date("2026-11-01T10:00:00Z"), to: new Date("2026-11-30T10:00:00Z")});
  assert.equal(r.days, 30);
});
t("migrateVisit הופך תקלה ישנה לרשימה", () => {
  const v = M.migrateVisit({issuesFound: "נזילה", followUpRequired: true, followUpResolved: true, resolvedByName: "יוסי",
    resolvedAt: now, workerName: "דוד", visitDate: now});
  assert.equal(v.issues.length, 1);
  assert.equal(v.issues[0].fixes[0].byName, "יוסי");
  const u = M.migrateVisit({followUpRequired: true, followUpNotes: "נדרשת החלפה דחופה של אוצר ההשקה", hashakaState: "replace", followUpResolved: true});
  assert.equal(u.issues, undefined);
  assert.equal(u.hashakaReplaced, true);
});
t("buildEvents: חידוש תעודה לא נספר פעמיים, תיקון נזקף למי שתיקן", () => {
  const data = {
    users: [{id: "a", name: "יוסף לוי", role: "worker", active: true}, {id: "b", name: "הרב משה", role: "rabbi", active: true}],
    mikvaot: [{id: "m1", name: "מקווה א", councilName: "מ\"ד", region: "north",
      checklist: {b01_1: {done: true, doneBy: "הרב משה", doneAt: now}}}],
    visits: [
      {id: "v1", mikvehId: "m1", visitDate: now, type: "חידוש תעודה", workerUid: "a"},
      {id: "v2", mikvehId: "m1", visitDate: now, type: "פיקוח מקווה, תחזוקה שוטפת", workerUid: "a",
        issues: [{id: "i", text: "נזילה", fixes: [{text: "תוקן", byName: "הרב משה", at: now.getTime()}]}], replacedItems: ["hashaka"]},
    ],
    renewals: [{id: "r1", mikvehId: "m1", at: now.getTime(), byUid: "a"}],
    tasks: [{id: "t", status: "done", assigneeUid: "a", doneAt: now, mikvehId: "m1"}],
    chat: [{id: "c", senderUid: "b", createdAt: now, text: "שלום"}],
  };
  const ev = M.buildEvents(data);
  const r = M.range("today", new Date(now.getTime() + 1000));
  const st = M.aggregate(ev, r);
  const a = st.find((s) => s.key === "a"), b = st.find((s) => s.key === "b");
  assert.equal(a.counts.visit, 1);
  assert.equal(a.counts.supervision, 1);
  assert.equal(a.counts.renewal, 1);
  assert.equal(a.counts.replace, 1);
  assert.equal(a.counts.issue, 1);
  assert.equal(a.counts.task, 1);
  assert.equal(b.counts.fix, 1);
  assert.equal(b.counts.approval, 1);
  assert.equal(b.counts.chat, 1);
  assert.equal(a.total, 5); // ביקור, חידוש, החלפה, תקלה, משימה (פיקוח לא נספר פעמיים)
  assert.equal(b.total, 2);
  assert.equal(st[0].councils["מ\"ד"] > 0, true);
});
t("change", () => {
  assert.deepEqual(M.change(5, 4).text, "+25%");
  assert.deepEqual(M.change(3, 4).text, "−25%");
  assert.deepEqual(M.change(2, 0).text, "חדש");
  assert.deepEqual(M.change(0, 0).text, "");
});
t("נתוני הדגמה עוברים בלי שגיאות", () => {
  const d = generate(now);
  const ev = M.buildEvents(d);
  const r = M.range("month", now);
  const st = M.aggregate(ev, r);
  assert.ok(M.totalOf(st) > 0);
  const ser = M.dailySeries(ev, r);
  assert.equal(ser.length, 7);
  assert.equal(ser.reduce((s, x) => s + x.total, 0), M.totalOf(st));
  const ms = M.mikvaotStats(d.mikvaot, now);
  assert.ok(ms.withLocation > 100);
  assert.ok(M.groupBy(ev, r, "council").length > 3);
});
console.log(`\n${n} בדיקות עברו`);
