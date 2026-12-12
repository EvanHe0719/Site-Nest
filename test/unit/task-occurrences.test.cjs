const test = require("node:test");
const assert = require("node:assert/strict");
const { createInitialState, normalizeStateV7 } = require("../../electron/state-model.cjs");
const { addTaskToState, setTaskOccurrenceInState, buildTaskReminders, updateTaskInState } = require("../../electron/tasks/task-model.cjs");
const { expandOccurrences } = require("../../renderer/task-calendar.js");
const { buildSyncEntities } = require("../../electron/sync/entity-adapters.cjs");

const now = "2026-09-12T00:00:00.000Z";
const today = "2026-09-12T04:00:00.000Z";
const tomorrow = "2026-09-13T04:00:00.000Z";
function fixture(frequency = "daily") {
  return addTaskToState(createInitialState({ now, defaultSites: [] }), {
    title: "每日复盘", startAt: today, dueAt: today, recurrence: { frequency },
    reminderOffsets: [0, 5],
  }, { now });
}

test("complete one occurrence keeps the series and later reminders; undo and normalization retain semantics", () => {
  const added = fixture();
  const input = { taskId: added.task.id, occurrenceAt: today, completed: true };
  const done = setTaskOccurrenceInState(added.state, input, { now });
  assert.equal(done.task.status, "todo");
  assert.equal(done.task.completedAt, null);
  assert.equal(done.task.completedOccurrences[today], now);
  assert.ok(done.state.taskReminders.some(item => item.occurrenceAt === tomorrow));
  assert.ok(!done.state.taskReminders.some(item => item.occurrenceAt === today));
  const same = setTaskOccurrenceInState(done.state, input, { now: tomorrow });
  assert.equal(same.task.completedOccurrences[today], now);
  const normalized = normalizeStateV7(done.state);
  assert.equal(normalized.localTasks.find(item => item.id === added.task.id).completedOccurrences[today], now);
  const entries = expandOccurrences([done.task], today, tomorrow);
  assert.equal(entries[0].completed, true);
  assert.equal(entries[1].completed, false);
  const sync = buildSyncEntities(done.state).get("task:" + done.task.id);
  assert.equal(sync.payload.completedOccurrences[today], now);
  const undo = setTaskOccurrenceInState(done.state, { ...input, completed: false }, { now });
  assert.ok(!undo.task.completedOccurrences[today]);
  assert.ok(undo.state.taskReminders.some(item => item.occurrenceAt === today && item.state === "pending"));
});

test("invalid occurrence, non-recurring and ended series cannot silently complete another date", () => {
  const added = fixture("weekly");
  assert.throws(() => setTaskOccurrenceInState(added.state, { taskId: added.task.id, occurrenceAt: tomorrow, completed: true }, { now }), /重复规则/);
  assert.throws(() => setTaskOccurrenceInState(added.state, { taskId: added.task.id, occurrenceAt: "invalid", completed: true }), /无效/);
  const single = fixture("none");
  assert.throws(() => setTaskOccurrenceInState(single.state, { taskId: single.task.id, occurrenceAt: today, completed: true }), /不是重复/);
  const ended = updateTaskInState(added.state, { id: added.task.id, status: "done" }, { now });
  assert.throws(() => setTaskOccurrenceInState(ended.state, { taskId: added.task.id, occurrenceAt: today, completed: true }), /恢复/);
});

test("completed occurrences suppress snoozed reminders outside the rolling window", () => {
  const added = fixture();
  const snoozed = added.state.taskReminders.map(item => ({ ...item, state: "snoozed", snoozedUntil: "2026-10-01T00:00:00.000Z" }));
  const task = { ...added.task, completedOccurrences: { [today]: now } };
  const reminders = buildTaskReminders(task, snoozed, { now: "2026-09-25T00:00:00.000Z" });
  assert.ok(!reminders.some(item => item.occurrenceAt === today));
});
