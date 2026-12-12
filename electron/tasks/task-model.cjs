const { randomUUID } = require("node:crypto");
const { expandOccurrences } = require("../../renderer/task-calendar.js");

const TASK_STATUSES = new Set(["todo", "doing", "done", "cancelled"]);
const TASK_PRIORITIES = new Set(["low", "normal", "high", "urgent"]);
const REMINDER_STATES = new Set(["pending", "fired", "snoozed", "dismissed"]);
const TASK_RECURRENCE_FREQUENCIES = new Set(["none", "daily", "weekly", "weekdays", "monthly-date", "monthly-weekday", "yearly", "custom"]);
const TASK_RECURRENCE_UNITS = new Set(["day", "week", "month"]);
const DEFAULT_TASK_COLOR = "#23a783";
const TASK_REMINDER_LATE_GRACE_MS = 15 * 60_000;

function isoOrNull(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date.toISOString();
}

function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function normalizeReminderOffsets(value) {
  return Array.from(new Set((Array.isArray(value) ? value : [])
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item) && item >= 0 && item <= 525_600)
    .map((item) => Math.round(item))))
    .sort((left, right) => right - left)
    .slice(0, 20);
}

function normalizeTaskColor(value) {
  const color = String(value || "").trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(color) ? color : DEFAULT_TASK_COLOR;
}

function normalizeTaskRecurrence(value = {}) {
  const input = value && typeof value === "object" ? value : {};
  return {
    frequency: TASK_RECURRENCE_FREQUENCIES.has(input.frequency) ? input.frequency : "none",
    interval: Math.min(365, Math.max(1, Math.round(Number(input.interval) || 1))),
    weekdays: Array.from(new Set((Array.isArray(input.weekdays) ? input.weekdays : [])
      .map(Number)
      .filter((item) => Number.isInteger(item) && item >= 1 && item <= 7)))
      .sort((left, right) => left - right)
      .slice(0, 7),
    customUnit: TASK_RECURRENCE_UNITS.has(input.customUnit) ? input.customUnit : "week",
    until: isoOrNull(input.until),
  };
}

function normalizeLocalTask(value, options = {}) {
  const input = /** @type {any} */ (value && typeof value === "object" ? value : {});
  const now = isoOrNull(options.now) || new Date().toISOString();
  const id = String(input.id || randomUUID()).trim().slice(0, 120);
  const title = String(input.title || "").trim().slice(0, 300);
  if (!title) throw new Error("日程主题不能为空");
  const status = TASK_STATUSES.has(input.status) ? input.status : "todo";
  const startAt = isoOrNull(input.startAt);
  const dueAt = isoOrNull(input.dueAt);
  if (startAt && dueAt && Date.parse(dueAt) < Date.parse(startAt)) throw new Error("日程结束时间不能早于开始时间");
  const completedAt = status === "done"
    ? (isoOrNull(input.completedAt) || now)
    : null;
  return {
    id,
    title,
    notes: String(input.notes || "").slice(0, 5000),
    workspaceId: String(input.workspaceId || options.defaultWorkspaceId || "personal").slice(0, 120),
    status,
    priority: TASK_PRIORITIES.has(input.priority) ? input.priority : "normal",
    color: normalizeTaskColor(input.color),
    startAt,
    dueAt,
    allDay: input.allDay === true,
    recurrence: normalizeTaskRecurrence(input.recurrence),
    completedOccurrences: Object.fromEntries(Object.entries(input.completedOccurrences && typeof input.completedOccurrences === "object" ? input.completedOccurrences : {})
      .filter(([at, done]) => isoOrNull(at) && isoOrNull(done)).slice(0, 10000)
      .map(([at, done]) => [isoOrNull(at), isoOrNull(done)])),
    reminderOffsets: normalizeReminderOffsets(input.reminderOffsets),
    tags: Array.from(new Set((Array.isArray(input.tags) ? input.tags : [])
      .map((item) => String(item || "").trim().slice(0, 60))
      .filter(Boolean))).slice(0, 30),
    tagIds: Array.from(new Set((Array.isArray(input.tagIds) ? input.tagIds : [])
      .map((item) => String(item || "").trim().slice(0, 120))
      .filter(Boolean))).slice(0, 100),
    orderKey: String(input.orderKey || `${Date.parse(now)}:${id}`).slice(0, 200),
    timeZone: String(input.timeZone || options.timeZone || deviceTimeZone()).slice(0, 100),
    createdAt: isoOrNull(input.createdAt) || now,
    updatedAt: isoOrNull(input.updatedAt) || now,
    completedAt,
  };
}

function normalizeLocalTasks(value, options = {}) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const workspaceIds = new Set(options.workspaceIds || ["personal", "work", "research"]);
  return value.map((task) => {
    try {
      const normalized = normalizeLocalTask(task, options);
      if (seen.has(normalized.id) || !workspaceIds.has(normalized.workspaceId)) return null;
      seen.add(normalized.id);
      return normalized;
    } catch {
      return null;
    }
  }).filter(Boolean).slice(0, 20_000);
}

function normalizeTaskReminder(value) {
  const input = /** @type {any} */ (value && typeof value === "object" ? value : {});
  const id = String(input.id || "").trim().slice(0, 180);
  const taskId = String(input.taskId || "").trim().slice(0, 120);
  const remindAt = isoOrNull(input.remindAt);
  if (!id || !taskId || !remindAt) return null;
  return {
    id,
    taskId,
    remindAt,
    ...(isoOrNull(input.occurrenceAt) ? { occurrenceAt: isoOrNull(input.occurrenceAt) } : {}),
    state: REMINDER_STATES.has(input.state) ? input.state : "pending",
    firedAt: isoOrNull(input.firedAt),
    snoozedUntil: isoOrNull(input.snoozedUntil),
    notificationKey: String(input.notificationKey || id).slice(0, 200),
  };
}

function normalizeTaskReminders(value, taskIds = null) {
  if (!Array.isArray(value)) return [];
  const allowed = taskIds ? new Set(taskIds) : null;
  const seen = new Set();
  return value.map(normalizeTaskReminder).filter((reminder) => {
    if (!reminder || seen.has(reminder.id) || (allowed && !allowed.has(reminder.taskId))) return false;
    seen.add(reminder.id);
    return true;
  }).slice(0, 100_000);
}

function normalizeTaskSettings(value = {}) {
  const input = /** @type {any} */ (value && typeof value === "object" ? value : {});
  const dnd = input.doNotDisturb && typeof input.doNotDisturb === "object" ? input.doNotDisturb : {};
  const validTime = (candidate, fallback) => /^\d{2}:\d{2}$/.test(String(candidate || "")) ? String(candidate) : fallback;
  return {
    remindersEnabled: input.remindersEnabled === true,
    trayOnClose: input.trayOnClose === true,
    autoLaunch: input.autoLaunch === true,
    startMinimized: input.startMinimized === true,
    notificationSound: input.notificationSound !== false,
    pausedUntil: isoOrNull(input.pausedUntil),
    doNotDisturb: {
      enabled: dnd.enabled === true,
      start: validTime(dnd.start, "22:00"),
      end: validTime(dnd.end, "08:00"),
    },
  };
}

function isTaskReminderExpired(task, reminder, now = Date.now()) {
  if (!task || !reminder || !["pending", "snoozed"].includes(reminder.state)) return false;
  const nowMs = typeof now === "number" ? now : Date.parse(now);
  if (!Number.isFinite(nowMs)) return false;
  const occurrenceAt = Date.parse(reminder.occurrenceAt || task.startAt || task.dueAt || "");
  if (!Number.isFinite(occurrenceAt)) return false;
  const snoozedUntil = reminder.state === "snoozed" ? Date.parse(reminder.snoozedUntil || "") : NaN;
  const relevantAt = Number.isFinite(snoozedUntil) ? Math.max(occurrenceAt, snoozedUntil) : occurrenceAt;
  return nowMs > relevantAt + TASK_REMINDER_LATE_GRACE_MS;
}

function buildTaskReminders(task, existing = [], options = {}) {
  const reminderBase = task?.startAt || task?.dueAt;
  if (!reminderBase || !Array.isArray(task.reminderOffsets) || !task.reminderOffsets.length || ["done", "cancelled"].includes(task.status)) return [];
  const due = Date.parse(reminderBase);
  if (!Number.isFinite(due)) return [];
  if (task.recurrence?.frequency && task.recurrence.frequency !== "none") {
    const now = new Date(options.now || Date.now());
    const lookAhead = 8 + Math.ceil(Math.max(0, ...task.reminderOffsets) / 1440);
    const end = new Date(now.valueOf() + Math.min(374, lookAhead) * 86_400_000);
    const occurrences = expandOccurrences([task], now, end, { limit: 500 }).filter(item => !item.completed);
    const byId = new Map(existing.map((item) => [item.id, item]));
    const result = occurrences.flatMap((occurrence) => {
      const occurrenceAt = occurrence.start.toISOString();
      return buildTaskReminders({ ...task, startAt: occurrenceAt, dueAt: occurrence.end.toISOString(), recurrence: { frequency: "none" } }, [], options)
        .map((reminder) => {
          const id = `${reminder.id}:${occurrenceAt}`;
          const previous = byId.get(id) || (occurrenceAt === new Date(due).toISOString() ? byId.get(reminder.id) : null);
          const next = previous?.remindAt === reminder.remindAt ? { ...previous, id, notificationKey: id, occurrenceAt } : { ...reminder, id, notificationKey: id, occurrenceAt };
          if (isTaskReminderExpired(task, next, now.valueOf())) return { ...next, state: "dismissed", snoozedUntil: null };
          return next;
        });
    });
    // A snooze may outlive the rolling window, but not an edit which removed
    // its offset, start time, recurrence weekday, or recurrence end date.
    const ids = new Set(result.map((item) => item.id));
    for (const reminder of existing) {
      if (reminder.taskId !== task.id || reminder.state !== "snoozed" || ids.has(reminder.id) || isTaskReminderExpired(task, reminder, now.valueOf())) continue;
      const occurrenceAt = isoOrNull(reminder.occurrenceAt || reminderBase);
      if (!occurrenceAt) continue;
      if (task.completedOccurrences?.[occurrenceAt]) continue;
      const offset = task.reminderOffsets.find((value) => reminder.id === `task-reminder:${task.id}:${value}:${occurrenceAt}`
        || (!reminder.occurrenceAt && reminder.id === `task-reminder:${task.id}:${value}`));
      if (offset === undefined || Date.parse(reminder.remindAt) !== Date.parse(occurrenceAt) - offset * 60_000) continue;
      const id = `task-reminder:${task.id}:${offset}:${occurrenceAt}`;
      if (ids.has(id)) continue;
      // Only the occurrence's start is relevant; a zero-duration eligibility
      // probe avoids scanning all overlapping days of a long event.
      const eligible = expandOccurrences([{ ...task, startAt: reminderBase, dueAt: reminderBase }], occurrenceAt, occurrenceAt, { limit: 8 })
        .some((occurrence) => occurrence.start.toISOString() === occurrenceAt);
      if (eligible) { result.push({ ...reminder, id, notificationKey: id, occurrenceAt }); ids.add(id); }
    }
    return result;
  }
  const byId = new Map(existing.map((item) => [item.id, item]));
  return task.reminderOffsets.map((offset) => {
    const id = `task-reminder:${task.id}:${offset}`;
    const remindAt = new Date(due - offset * 60_000).toISOString();
    const previous = byId.get(id);
    const unchanged = previous?.remindAt === remindAt;
    const reminder = {
      id,
      taskId: task.id,
      remindAt,
      state: unchanged && REMINDER_STATES.has(previous.state) ? previous.state : "pending",
      firedAt: unchanged ? previous.firedAt || null : null,
      snoozedUntil: unchanged ? previous.snoozedUntil || null : null,
      notificationKey: id,
    };
    if (options.now && isTaskReminderExpired(task, reminder, options.now)) {
      reminder.state = "dismissed";
      reminder.snoozedUntil = null;
    }
    return reminder;
  });
}

function cloneState(state) {
  return typeof structuredClone === "function" ? structuredClone(state) : JSON.parse(JSON.stringify(state));
}

function refreshTaskReminders(state, taskId, options = {}) {
  const task = state.localTasks.find((item) => item.id === taskId);
  const existing = state.taskReminders.filter((item) => item.taskId === taskId);
  state.taskReminders = [
    ...state.taskReminders.filter((item) => item.taskId !== taskId),
    ...(task ? buildTaskReminders(task, existing, options) : []),
  ];
}

function addTaskToState(state, input, options = {}) {
  const next = cloneState(state);
  const now = isoOrNull(options.now) || new Date().toISOString();
  const workspaceIds = new Set(next.workspaces.map((item) => item.id));
  const task = normalizeLocalTask({ ...input, id: input?.id || randomUUID(), createdAt: now, updatedAt: now }, {
    now,
    defaultWorkspaceId: next.activeWorkspaceId,
    timeZone: next.timeZone || deviceTimeZone(),
  });
  if (!workspaceIds.has(task.workspaceId)) throw new Error("日程所属空间不存在");
  next.localTasks.push(task);
  refreshTaskReminders(next, task.id, { now });
  next.updatedAt = now;
  return { state: next, task };
}

function updateTaskInState(state, input, options = {}) {
  const next = cloneState(state);
  const now = isoOrNull(options.now) || new Date().toISOString();
  const id = String(input?.id || "");
  const index = next.localTasks.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("找不到指定日程");
  const task = normalizeLocalTask({ ...next.localTasks[index], ...input, id, updatedAt: now }, { now, timeZone: next.timeZone });
  if (!next.workspaces.some((item) => item.id === task.workspaceId)) throw new Error("日程所属空间不存在");
  next.localTasks[index] = task;
  refreshTaskReminders(next, id, { now });
  next.updatedAt = now;
  return { state: next, task };
}

function deleteTaskFromState(state, taskId, options = {}) {
  const next = cloneState(state);
  const id = String(taskId || "");
  const index = next.localTasks.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("找不到指定日程");
  const [task] = next.localTasks.splice(index, 1);
  next.taskReminders = next.taskReminders.filter((item) => item.taskId !== id);
  next.updatedAt = isoOrNull(options.now) || new Date().toISOString();
  return { state: next, task };
}

function setTaskOccurrenceInState(state, input, options = {}) {
  const task = state.localTasks.find(item => item.id === input?.taskId);
  if (!task || !task.recurrence?.frequency || task.recurrence.frequency === "none") throw new Error("此日程不是重复日程");
  if (["done", "cancelled"].includes(task.status)) throw new Error("请先恢复此日程系列");
  const at = isoOrNull(input.occurrenceAt);
  if (!at || ![true, false].includes(input.completed)) throw new Error("本次日期或完成状态无效");
  const eligible = expandOccurrences([{ ...task, dueAt: task.startAt || task.dueAt }], at, at, { limit: 8 })
    .some(item => item.start.toISOString() === at);
  if (!eligible) throw new Error("所选日期不在此日程的重复规则内");
  const completedOccurrences = { ...task.completedOccurrences };
  if (input.completed) {
    if (!completedOccurrences[at] && Object.keys(completedOccurrences).length >= 10000) throw new Error("本系列完成记录已达上限，请创建新系列");
    completedOccurrences[at] ||= isoOrNull(options.now) || new Date().toISOString();
  } else delete completedOccurrences[at];
  return updateTaskInState(state, { id: task.id, completedOccurrences }, options);
}

function updateTaskSettingsInState(state, patch, options = {}) {
  const next = cloneState(state);
  next.taskSettings = normalizeTaskSettings({
    ...next.taskSettings,
    ...(patch || {}),
    doNotDisturb: { ...next.taskSettings?.doNotDisturb, ...(patch?.doNotDisturb || {}) },
  });
  next.updatedAt = isoOrNull(options.now) || new Date().toISOString();
  return { state: next, taskSettings: next.taskSettings };
}

function updateReminderInState(state, reminderId, patch, options = {}) {
  const next = cloneState(state);
  const index = next.taskReminders.findIndex((item) => item.id === String(reminderId || ""));
  if (index < 0) throw new Error("找不到指定提醒");
  const reminder = normalizeTaskReminder({ ...next.taskReminders[index], ...patch });
  if (!reminder) throw new Error("提醒数据无效");
  next.taskReminders[index] = reminder;
  next.updatedAt = isoOrNull(options.now) || new Date().toISOString();
  return { state: next, reminder };
}

module.exports = {
  DEFAULT_TASK_COLOR,
  TASK_REMINDER_LATE_GRACE_MS,
  TASK_PRIORITIES,
  TASK_RECURRENCE_FREQUENCIES,
  TASK_STATUSES,
  addTaskToState,
  buildTaskReminders,
  deleteTaskFromState,
  deviceTimeZone,
  isTaskReminderExpired,
  normalizeLocalTask,
  normalizeLocalTasks,
  normalizeReminderOffsets,
  normalizeTaskColor,
  normalizeTaskRecurrence,
  normalizeTaskReminders,
  normalizeTaskSettings,
  updateReminderInState,
  updateTaskInState,
  setTaskOccurrenceInState,
  updateTaskSettingsInState,
};
