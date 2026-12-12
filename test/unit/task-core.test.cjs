const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const test = require("node:test");

const { createInitialState, normalizeStateV7 } = require("../../electron/state-model.cjs");
const {
  TaskReminderScheduler,
  AppBackgroundService,
  DesktopNotificationService,
  TrayService,
  addTaskToState,
  buildTaskReminders,
  isTaskReminderExpired,
  isWithinDoNotDisturb,
  nextDoNotDisturbEnd,
  normalizeTaskSettings,
  updateReminderInState,
  updateTaskInState,
} = require("../../electron/tasks/index.cjs");

const NOW = "2026-08-30T01:00:00.000Z";
const DUE = "2026-08-30T04:00:00.000Z";

function initialState() {
  return createInitialState({ now: NOW, defaultSites: [] });
}

test("local tasks store UTC timestamps, device timezone and stable reminder ids", () => {
  const result = addTaskToState(initialState(), {
    title: "回复 Zoho 工单",
    workspaceId: "work",
    dueAt: "2026-08-30T12:00:00+08:00",
    reminderOffsets: [0, 5, 10, 10, 30],
  }, { now: NOW });

  assert.equal(result.task.dueAt, DUE);
  assert.ok(result.task.timeZone);
  assert.deepEqual(result.task.reminderOffsets, [30, 10, 5, 0]);
  assert.deepEqual(
    result.state.taskReminders.map((item) => item.id),
    [30, 10, 5, 0].map((offset) => `task-reminder:${result.task.id}:${offset}`),
  );
});

test("schedule color, recurrence and date range survive task normalization", () => {
  const result = addTaskToState(initialState(), {
    title: "周五复盘",
    workspaceId: "work",
    color: "#6DD3B0",
    startAt: "2026-09-04T08:00:00.000Z",
    dueAt: "2026-09-04T09:00:00.000Z",
    recurrence: { frequency: "weekly", weekdays: [5, 5, 9], until: "2026-12-31T15:59:59.000Z" },
  }, { now: NOW });

  assert.equal(result.task.color, "#6dd3b0");
  assert.deepEqual(result.task.recurrence.weekdays, [5]);
  assert.equal(result.task.recurrence.frequency, "weekly");
  assert.equal(result.task.recurrence.interval, 1);
});

test("a schedule cannot end before it starts", () => {
  assert.throws(() => addTaskToState(initialState(), {
    title: "错误区间",
    startAt: "2026-09-04T09:00:00.000Z",
    dueAt: "2026-09-04T08:00:00.000Z",
  }, { now: NOW }), /结束时间不能早于开始时间/);
});

test("schedule reminders are based on the start time while legacy due-only tasks remain compatible", () => {
  const scheduled = addTaskToState(initialState(), {
    title: "下午会议",
    startAt: "2026-09-04T07:30:00.000Z",
    dueAt: "2026-09-04T08:30:00.000Z",
    reminderOffsets: [15],
  }, { now: NOW });
  assert.equal(scheduled.state.taskReminders[0].remindAt, "2026-09-04T07:15:00.000Z");
  const legacy = addTaskToState(initialState(), { title: "旧截止任务", dueAt: DUE, reminderOffsets: [15] }, { now: NOW });
  assert.equal(legacy.state.taskReminders[0].remindAt, "2026-08-30T03:45:00.000Z");
});

test("past schedule reminders expire after a short grace window instead of firing days later", () => {
  const task = {
    id: "past-schedule",
    status: "todo",
    startAt: "2026-09-02T07:30:00.000Z",
    dueAt: "2026-09-02T08:30:00.000Z",
    reminderOffsets: [15],
  };
  const reminder = buildTaskReminders(task)[0];
  assert.equal(isTaskReminderExpired(task, reminder, "2026-09-02T07:44:59.999Z"), false);
  assert.equal(isTaskReminderExpired(task, reminder, "2026-09-02T07:45:00.001Z"), true);
  assert.equal(isTaskReminderExpired(task, reminder, "2026-09-05T00:00:00.000Z"), true);

  const normalized = buildTaskReminders(task, [reminder], { now: "2026-09-05T00:00:00.000Z" });
  assert.equal(normalized[0].state, "dismissed");
});

test("daily reminders roll forward across sleep/restart with occurrence-specific identities", () => {
  const task = { id: "daily", status: "todo", startAt: "2026-09-02T07:30:00Z", dueAt: "2026-09-02T08:30:00Z", reminderOffsets: [15], recurrence: { frequency: "daily" } };
  const first = buildTaskReminders(task, [], { now: "2026-09-08T06:00:00Z" });
  const today = first.find((item) => item.occurrenceAt === "2026-09-08T07:30:00.000Z");
  assert.ok(today);
  assert.equal(today.remindAt, "2026-09-08T07:15:00.000Z");
  today.state = "fired";
  const restarted = buildTaskReminders(task, first, { now: "2026-09-08T07:20:00Z" });
  assert.equal(restarted.find((item) => item.id === today.id).state, "fired");
  const next = buildTaskReminders(task, restarted, { now: "2026-09-09T06:00:00Z" });
  assert.ok(next.some((item) => item.occurrenceAt === "2026-09-09T07:30:00.000Z" && item.state === "pending"));
  assert.equal(next.some((item) => item.state === "pending" && item.occurrenceAt < "2026-09-09"), false);
});

test("weekly/monthly recurrence and until date reuse calendar rules for reminders", () => {
  const task = { id: "weekly", status: "todo", startAt: "2026-09-02T07:30:00Z", reminderOffsets: [0], recurrence: { frequency: "weekly", weekdays: [3], until: "2026-09-10T00:00:00Z" } };
  const reminders = buildTaskReminders(task, [], { now: "2026-09-08T06:00:00Z" });
  assert.deepEqual(reminders.map((item) => item.occurrenceAt), ["2026-09-09T07:30:00.000Z"]);
  assert.deepEqual(buildTaskReminders(task, [], { now: "2026-09-11T06:00:00Z" }), []);
});

test("editing recurring reminders removes snoozes for disabled offsets, moved dates and removed recurrence days", () => {
  const now = "2026-09-08T01:05:00.000Z";
  const added = addTaskToState(initialState(), {
    id: "snoozed-recurrence", title: "重复日程", startAt: "2026-09-08T01:00:00.000Z", dueAt: "2026-09-08T02:00:00.000Z",
    recurrence: { frequency: "daily" }, reminderOffsets: [0],
  }, { now });
  const occurrence = added.state.taskReminders.find((item) => item.occurrenceAt === added.task.startAt);
  const snoozed = updateReminderInState(added.state, occurrence.id, { state: "snoozed", snoozedUntil: "2026-09-08T03:00:00.000Z" }, { now }).state;
  assert.deepEqual(updateTaskInState(snoozed, { id: added.task.id, reminderOffsets: [] }, { now }).state.taskReminders, []);
  for (const patch of [
    { reminderOffsets: [15] },
    { startAt: "2026-09-08T01:30:00.000Z", dueAt: "2026-09-08T02:30:00.000Z" },
    { startAt: "2026-09-09T01:00:00.000Z", dueAt: "2026-09-09T02:00:00.000Z" },
    { recurrence: { frequency: "weekly", weekdays: [3] } },
    { recurrence: { frequency: "daily", until: "2026-09-07T15:00:00.000Z" } },
  ]) {
    const updated = updateTaskInState(snoozed, { id: added.task.id, ...patch }, { now });
    assert.equal(updated.state.taskReminders.some((item) => item.id === occurrence.id), false, JSON.stringify(patch));
  }
});

test("valid recurring snooze survives crossing midnight but not a later schedule edit", () => {
  const task = { id: "cross-day", status: "todo", startAt: "2026-09-08T01:00:00.000Z", dueAt: "2026-09-08T02:00:00.000Z", reminderOffsets: [0], recurrence: { frequency: "daily" } };
  const original = buildTaskReminders(task, [], { now: "2026-09-08T01:05:00.000Z" }).find((item) => item.occurrenceAt === task.startAt);
  const snoozed = { ...original, state: "snoozed", snoozedUntil: "2026-09-09T03:00:00.000Z" };
  const now = "2026-09-09T01:05:00.000Z";
  const rebuilt = buildTaskReminders(task, [snoozed], { now });
  assert.equal(rebuilt.filter((item) => item.id === snoozed.id).length, 1);
  assert.equal(rebuilt.find((item) => item.id === snoozed.id).state, "snoozed");
  assert.equal(buildTaskReminders({ ...task, recurrence: { frequency: "weekly", weekdays: [3] } }, [snoozed], { now }).some((item) => item.id === snoozed.id), false);
  assert.equal(buildTaskReminders({ ...task, startAt: "2026-09-08T01:30:00.000Z" }, [snoozed], { now }).some((item) => item.id === snoozed.id), false);
});

test("legacy recurring reminders migrate their original fired or snoozed state without duplicate notifications", () => {
  const task = { id: "legacy-daily", status: "todo", startAt: "2026-09-08T01:00:00.000Z", dueAt: "2026-09-08T02:00:00.000Z", reminderOffsets: [0], recurrence: { frequency: "daily" } };
  const legacy = buildTaskReminders({ ...task, recurrence: { frequency: "none" } })[0];
  const fired = buildTaskReminders(task, [{ ...legacy, state: "fired", firedAt: task.startAt }], { now: "2026-09-08T01:05:00.000Z" });
  const original = fired.filter((item) => item.occurrenceAt === task.startAt);
  assert.equal(original.length, 1);
  assert.equal(original[0].state, "fired");
  assert.equal(original[0].id, `${legacy.id}:${task.startAt}`);
  const snoozed = { ...legacy, state: "snoozed", snoozedUntil: "2026-09-09T03:00:00.000Z" };
  const duringDay = buildTaskReminders(task, [snoozed], { now: "2026-09-08T01:05:00.000Z" });
  assert.equal(duringDay.filter((item) => item.occurrenceAt === task.startAt).length, 1);
  assert.equal(duringDay.find((item) => item.occurrenceAt === task.startAt).state, "snoozed");
  const nextDay = buildTaskReminders(task, [snoozed], { now: "2026-09-09T01:05:00.000Z" });
  assert.equal(nextDay.filter((item) => item.occurrenceAt === task.startAt).length, 1);
  assert.equal(nextDay.find((item) => item.occurrenceAt === task.startAt).state, "snoozed");
  const changed = buildTaskReminders({ ...task, startAt: "2026-09-08T01:30:00.000Z" }, [snoozed], { now: "2026-09-09T01:05:00.000Z" });
  assert.equal(changed.some((item) => item.state === "snoozed"), false);
});

test("an explicit snooze remains valid until its own grace window expires", () => {
  const task = {
    id: "snoozed-schedule",
    status: "todo",
    startAt: "2026-09-02T07:30:00.000Z",
    dueAt: "2026-09-02T08:30:00.000Z",
    reminderOffsets: [15],
  };
  const reminder = {
    ...buildTaskReminders(task)[0],
    state: "snoozed",
    snoozedUntil: "2026-09-02T08:00:00.000Z",
  };
  assert.equal(isTaskReminderExpired(task, reminder, "2026-09-02T08:10:00.000Z"), false);
  assert.equal(isTaskReminderExpired(task, reminder, "2026-09-02T08:16:00.000Z"), true);
});

test("an unchanged reminder keeps its fired state across normalization and restart", () => {
  const task = {
    id: "task-a",
    title: "已有任务",
    workspaceId: "personal",
    status: "todo",
    dueAt: DUE,
    reminderOffsets: [10],
  };
  const reminder = buildTaskReminders(task)[0];
  reminder.state = "fired";
  reminder.firedAt = NOW;
  const restored = normalizeStateV7({
    ...initialState(),
    localTasks: [task],
    taskReminders: [reminder],
  }, { now: NOW, defaultSites: [] });

  assert.equal(restored.taskReminders.length, 1);
  assert.equal(restored.taskReminders[0].state, "fired");
  assert.equal(restored.taskReminders[0].firedAt, NOW);
});

test("changing due time resets reminder while completing a task removes pending reminders", () => {
  const added = addTaskToState(initialState(), {
    title: "改期任务",
    dueAt: DUE,
    reminderOffsets: [15],
  }, { now: NOW });
  const reminderId = added.state.taskReminders[0].id;
  const fired = updateReminderInState(added.state, reminderId, {
    state: "fired",
    firedAt: NOW,
  }).state;
  const moved = updateTaskInState(fired, {
    id: added.task.id,
    dueAt: "2026-08-30T06:00:00.000Z",
  }, { now: "2026-08-30T01:10:00.000Z" });
  assert.equal(moved.state.taskReminders[0].state, "pending");
  assert.equal(moved.state.taskReminders[0].firedAt, null);

  const completed = updateTaskInState(moved.state, {
    id: added.task.id,
    status: "done",
  }, { now: "2026-08-30T01:20:00.000Z" });
  assert.equal(completed.task.completedAt, "2026-08-30T01:20:00.000Z");
  assert.equal(completed.state.taskReminders.length, 0);
});

test("isolated packaged probes never change Windows login registration", () => {
  const calls = [];
  const app = { isPackaged: true, setLoginItemSettings: (value) => calls.push(value) };
  new AppBackgroundService({ app, isolated: true }).applyLoginSettings({ autoLaunch: false });
  new AppBackgroundService({ app, isolated: true }).applyLoginSettings({ autoLaunch: true });
  assert.equal(calls.length, 0);
  const previous = process.env.QIYE_TEST_USER_DATA;
  process.env.QIYE_TEST_USER_DATA = "isolated-test-fixture";
  try { new AppBackgroundService({ app }).applyLoginSettings({ autoLaunch: false }); }
  finally {
    if (previous === undefined) delete process.env.QIYE_TEST_USER_DATA;
    else process.env.QIYE_TEST_USER_DATA = previous;
  }
  assert.equal(calls.length, 0, "default construction must honor the isolation environment");
  new AppBackgroundService({ app, isolated: false }).applyLoginSettings({ autoLaunch: true });
  assert.equal(calls.length, process.platform === "win32" ? 1 : 0);
});

test("task settings keep behavioral changes opt-in", () => {
  assert.deepEqual(normalizeTaskSettings(), {
    remindersEnabled: false,
    trayOnClose: false,
    autoLaunch: false,
    startMinimized: false,
    notificationSound: true,
    pausedUntil: null,
    doNotDisturb: { enabled: false, start: "22:00", end: "08:00" },
  });
});

test("do-not-disturb handles overnight ranges and calculates the next local end", () => {
  const settings = normalizeTaskSettings({
    doNotDisturb: { enabled: true, start: "22:00", end: "08:00" },
  });
  const late = new Date(2026, 7, 30, 23, 30, 0);
  const morning = new Date(2026, 7, 31, 7, 30, 0);
  const noon = new Date(2026, 7, 31, 12, 0, 0);
  assert.equal(isWithinDoNotDisturb(settings, late), true);
  assert.equal(isWithinDoNotDisturb(settings, morning), true);
  assert.equal(isWithinDoNotDisturb(settings, noon), false);
  const end = new Date(nextDoNotDisturbEnd(settings, late));
  assert.equal(end.getDate(), 31);
  assert.equal(end.getHours(), 8);
  assert.equal(end.getMinutes(), 0);
});

test("scheduler owns one timer, selects the nearest reminder and reschedules after firing", async () => {
  const reminders = [
    { id: "later", remindAt: "2026-08-30T01:20:00.000Z", state: "pending" },
    { id: "soon", remindAt: "2026-08-30T01:05:00.000Z", state: "pending" },
  ];
  const timers = [];
  const cleared = [];
  const fired = [];
  const scheduler = new TaskReminderScheduler({
    listPending: async () => reminders.filter((item) => item.state === "pending"),
    fireReminder: async (id) => {
      fired.push(id);
      const reminder = reminders.find((item) => item.id === id);
      reminder.state = "fired";
    },
    now: () => Date.parse(NOW),
    setTimer: (callback, delay) => {
      const timer = { callback, delay, unref() {} };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => cleared.push(timer),
  });

  const first = await scheduler.start();
  assert.equal(first.id, "soon");
  assert.equal(timers.at(-1).delay, 5 * 60_000);
  await scheduler.trigger("soon");
  assert.deepEqual(fired, ["soon"]);
  assert.equal(timers.at(-1).delay, 20 * 60_000);

  await scheduler.reschedule();
  assert.ok(cleared.length >= 1);
  assert.equal(timers.at(-1).delay, 20 * 60_000);
  scheduler.stop();
  assert.equal(scheduler.timer, null);
});

test("overdue reminders are scheduled immediately after startup or resume", async () => {
  let delay = null;
  const scheduler = new TaskReminderScheduler({
    listPending: async () => [{ id: "missed", remindAt: "2026-08-29T23:00:00.000Z" }],
    fireReminder: async () => undefined,
    now: () => Date.parse(NOW),
    setTimer: (_callback, value) => ({ delay: (delay = value), unref() {} }),
    clearTimer: () => undefined,
  });
  await scheduler.start();
  assert.equal(delay, 0);
  scheduler.stop();
});

test("obsolete queued timers never fire and failed notifications back off instead of spinning", async () => {
  const timers = [];
  let fireCount = 0;
  const scheduler = new TaskReminderScheduler({
    listPending: async () => [{ id: "a", remindAt: NOW }],
    fireReminder: async () => { fireCount += 1; throw new Error("notification unavailable"); },
    now: () => Date.parse(NOW),
    setTimer: (callback, delay) => { const timer = { callback, delay, unref() {} }; timers.push(timer); return timer; },
    clearTimer: () => {},
  });
  await scheduler.start();
  const obsolete = timers[0];
  await scheduler.reschedule();
  obsolete.callback();
  assert.equal(fireCount, 0);
  await scheduler.trigger("a");
  assert.equal(fireCount, 1);
  assert.equal(timers.at(-1).delay, 60_000);
  scheduler.stop();
});

test("background and tray behavior remains explicit and tray menu exposes required actions", () => {
  const loginCalls = [];
  const development = new AppBackgroundService({
    app: { isPackaged: false, setLoginItemSettings: (value) => loginCalls.push(value) },
  });
  development.applyLoginSettings({ autoLaunch: true, startMinimized: true });
  assert.equal(loginCalls.length, 0);
  assert.equal(development.shouldHideOnClose({ trayOnClose: false }, false), false);
  assert.equal(development.shouldHideOnClose({ trayOnClose: true }, false), true);
  assert.equal(development.shouldHideOnClose({ trayOnClose: true }, true), false);

  const calls = [];
  class FakeTray extends EventEmitter {
    setToolTip(value) { calls.push(["tooltip", value]); }
    setContextMenu(value) { this.menu = value; }
    destroy() { calls.push(["destroy"]); }
  }
  const tray = new TrayService({
    Tray: FakeTray,
    Menu: { buildFromTemplate: (template) => template },
    icon: "icon.png",
    onOpen: () => calls.push(["open"]),
    onToday: () => calls.push(["today"]),
    onAdd: () => calls.push(["add"]),
    onPause: (value) => calls.push(["pause", value]),
    onQuit: () => calls.push(["quit"]),
  });
  const instance = tray.ensure();
  assert.deepEqual(instance.menu.filter((item) => item.label).map((item) => item.label), [
    "打开栖页", "今天的日程", "创建日程", "暂停提醒 1 小时", "退出",
  ]);
  instance.menu.find((item) => item.label === "今天的日程").click();
  instance.menu.find((item) => item.label === "暂停提醒 1 小时").click();
  assert.deepEqual(calls.slice(-2), [["today"], ["pause", true]]);
  tray.destroy();
  assert.equal(tray.tray, null);
});

test("desktop notification maps click, complete and 5/10/30 minute snooze actions", () => {
  class FakeNotification extends EventEmitter {
    static isSupported() { return true; }
    constructor(options) { super(); this.options = options; }
    show() { this.shown = true; }
    close() { this.emit("close"); }
  }
  const calls = [];
  const service = new DesktopNotificationService({
    Notification: FakeNotification,
    icon: "icon.png",
    onOpenTask: (id) => calls.push(["open", id]),
    onComplete: (id) => calls.push(["complete", id]),
    onSnooze: (id, minutes) => calls.push(["snooze", id, minutes]),
  });
  const task = { id: "task-a", title: "提醒测试", priority: "high", dueAt: DUE };
  const reminder = { id: "r-a", notificationKey: "n-a" };
  assert.deepEqual(service.show(task, reminder), { supported: true });
  const notification = service.active.get("n-a");
  assert.equal(notification.options.actions.length, 4);
  notification.emit("click");
  notification.emit("action", {}, 0);
  notification.emit("action", {}, 1);
  notification.emit("action", {}, 2);
  notification.emit("action", {}, 3);
  assert.deepEqual(calls, [
    ["open", "task-a"],
    ["complete", "task-a"],
    ["snooze", "r-a", 5],
    ["snooze", "r-a", 10],
    ["snooze", "r-a", 30],
  ]);
  service.closeAll();
  assert.equal(service.active.size, 0);
});

test("desktop notification service exposes habit open, complete, snooze and skip actions", () => {
  class FakeNotification extends EventEmitter {
    static isSupported() { return true; }
    constructor(options) { super(); this.options = options; }
    show() { this.shown = true; }
    close() { this.emit("close"); }
  }
  const calls = [];
  const service = new DesktopNotificationService({
    Notification: FakeNotification,
    icon: "icon.png",
    onOpenHabit: (id, date) => calls.push(["open-habit", id, date]),
    onCompleteHabit: (id, date) => calls.push(["complete-habit", id, date]),
    onSnoozeHabit: (id, minutes) => calls.push(["snooze-habit", id, minutes]),
    onSkipHabit: (id, date) => calls.push(["skip-habit", id, date]),
  });
  const habit = { id: "habit-a", name: "阅读" };
  const reminder = { id: "hr-a", notificationKey: "hn-a", localDate: "2026-08-31" };
  assert.deepEqual(service.showHabit(habit, reminder), { supported: true });
  const notification = service.active.get("hn-a");
  assert.deepEqual(notification.options.actions.map((item) => item.text), ["今日完成", "延后 10 分钟", "今日跳过"]);
  notification.emit("click");
  notification.emit("action", {}, 0);
  notification.emit("action", {}, 1);
  notification.emit("action", {}, 2);
  assert.deepEqual(calls, [
    ["open-habit", "habit-a", "2026-08-31"],
    ["complete-habit", "habit-a", "2026-08-31"],
    ["snooze-habit", "hr-a", 10],
    ["skip-habit", "habit-a", "2026-08-31"],
  ]);
});
