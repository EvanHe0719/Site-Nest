const { createHash, randomUUID } = require("node:crypto");

function localDateRange(startDate, endDate) {
  const parse = value => {
    if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) throw new Error("请选择有效的开始和结束日期");
    const date = new Date(value + "T00:00:00");
    const key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
    if (!Number.isFinite(date.valueOf()) || key !== value) throw new Error("日期无效");
    return date;
  };
  const start = parse(startDate);
  const end = parse(endDate);
  if (start > end) throw new Error("开始日期不能晚于结束日期");
  end.setDate(end.getDate() + 1);
  return { start: start.valueOf(), end: end.valueOf() };
}

function buckets(state, ids) {
  return [
    { key: "assistant", items: state.assistantExecutionLogs || [], set: items => { state.assistantExecutionLogs = items; } },
    { key: "userscript", items: state.userScriptExecutions || [], set: items => { state.userScriptExecutions = items; } },
    ...ids.filter(id => state.automations?.[id]).map(id => ({
      key: "checkin:" + id, items: state.automations[id].runs || [],
      set: items => { state.automations[id].runs = items; },
    })),
  ];
}

function recordTime(record, key) {
  if (!record || typeof record !== "object") return NaN;
  return Date.parse(key === "userscript" ? record.finishedAt || record.startedAt : record.timestamp || record.createdAt || record.executedAt || record.time);
}
const running = record => ["running", "pending", "queued", "in-progress"].includes(String(record.status || "").toLowerCase());
const fingerprint = record => createHash("sha256").update(JSON.stringify(record)).digest("hex");

class ExecutionLogCleanup {
  constructor({ automationIds = [], now = Date.now } = {}) {
    this.automationIds = automationIds;
    this.now = now;
    this.previews = new Map();
  }
  preview(state, request) {
    const { startDate, endDate } = request || {};
    const range = localDateRange(startDate, endDate);
    const selected = new Map();
    let count = 0;
    let protectedCount = 0;
    for (const bucket of buckets(state, this.automationIds)) {
      const records = new Map();
      for (const record of bucket.items) {
        const time = recordTime(record, bucket.key);
        if (!(time >= range.start && time < range.end)) continue;
        if (running(record)) { protectedCount++; continue; }
        const key = fingerprint(record);
        records.set(key, (records.get(key) || 0) + 1);
        count++;
      }
      selected.set(bucket.key, records);
    }
    for (const [key, preview] of this.previews) if (preview.expiresAt <= this.now()) this.previews.delete(key);
    while (this.previews.size >= 10) this.previews.delete(this.previews.keys().next().value);
    const token = randomUUID();
    this.previews.set(token, { selected, expiresAt: this.now() + 5 * 60_000 });
    return { token, count, protectedCount, startDate, endDate };
  }
  remove(state, token) {
    const preview = this.previews.get(token);
    this.previews.delete(token);
    if (!preview || preview.expiresAt <= this.now()) throw new Error("删除预览已过期，请重新选择日期并确认");
    const next = structuredClone(state);
    let deleted = 0;
    for (const bucket of buckets(next, this.automationIds)) {
      const selected = preview.selected.get(bucket.key);
      bucket.set(bucket.items.filter(record => {
        if (!record || typeof record !== "object") return true;
        if (running(record)) return true;
        const key = fingerprint(record);
        const count = selected?.get(key) || 0;
        if (!count) return true;
        selected.set(key, count - 1);
        deleted++;
        return false;
      }));
    }
    next.updatedAt = new Date(this.now()).toISOString();
    return { state: next, deleted };
  }
}
module.exports = { ExecutionLogCleanup, localDateRange };
