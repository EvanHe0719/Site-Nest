const test = require("node:test");
const assert = require("node:assert/strict");
const { ExecutionLogCleanup, localDateRange } = require("../../electron/automations/execution-log-cleanup.cjs");
const at = date => new Date(date).toISOString();
function fixture() {
  return {
    assistantExecutionLogs: [{ id: "a", timestamp: at("2026-09-01T00:00:00"), status: "success" }, { id: "old", timestamp: at("2026-08-31T23:59:59.999"), status: "success" }, { id: "invalid", timestamp: "bad" }],
    userScriptExecutions: [{ id: "s", startedAt: at("2026-08-31T23:59:00"), finishedAt: at("2026-09-02T23:59:59.999"), status: "success" }, { id: "running", startedAt: at("2026-09-01T12:00:00"), status: "running" }],
    automations: { naixi: { enabled: true, lastSuccessDate: "2026-09-02", lastAttemptDate: "2026-09-02", status: "success", runs: [{ timestamp: at("2026-09-02T10:00:00"), status: "success" }, { timestamp: at("2026-09-03T00:00:00"), status: "success" }] } },
    sites: [{ id: "untouched" }], userScripts: [{ id: "untouched-script" }],
  };
}
const request = { startDate: "2026-09-01", endDate: "2026-09-02" };
test("inclusive local date range removes all three sources but keeps running records, identity and check-in guards", () => {
  const service = new ExecutionLogCleanup({ automationIds: ["naixi"] });
  const state = fixture();
  const preview = service.preview(state, request);
  assert.equal(preview.count, 3); assert.equal(preview.protectedCount, 1);
  const result = service.remove(state, preview.token);
  assert.equal(result.deleted, 3);
  assert.equal(state.assistantExecutionLogs.length, 3, "source is immutable until persistence succeeds");
  assert.deepEqual(result.state.assistantExecutionLogs.map(item => item.id), ["old", "invalid"]);
  assert.equal(result.state.userScriptExecutions[0].status, "running");
  assert.equal(result.state.automations.naixi.lastSuccessDate, "2026-09-02");
  assert.equal(result.state.automations.naixi.lastAttemptDate, "2026-09-02");
  assert.equal(result.state.automations.naixi.runs.length, 1);
  assert.deepEqual(result.state.sites, state.sites); assert.deepEqual(result.state.userScripts, state.userScripts);
});
test("preview does not delete; new and changed records after preview survive confirmation", () => {
  const service = new ExecutionLogCleanup({ automationIds: ["naixi"] });
  const state = fixture();
  const preview = service.preview(state, request);
  state.assistantExecutionLogs.push({ id: "new", timestamp: at("2026-09-01T10:00:00"), status: "success" });
  state.userScriptExecutions[0].sanitizedMessage = "updated";
  const result = service.remove(state, preview.token);
  assert.equal(result.deleted, 2);
  assert.ok(result.state.assistantExecutionLogs.some(item => item.id === "new"));
  assert.ok(result.state.userScriptExecutions.some(item => item.id === "s"));
  assert.throws(() => service.remove(state, preview.token), /过期/);
});
test("invalid and reversed dates fail closed; expired tokens and no-match ranges cannot delete", () => {
  for (const range of [["", ""], ["2026-02-30", "2026-03-01"], ["2026-09-03", "2026-09-01"], ["2026-9-1", "2026-09-02"]]) assert.throws(() => localDateRange(...range));
  let now = 0;
  const service = new ExecutionLogCleanup({ now: () => now });
  const state = fixture();
  const preview = service.preview(state, request);
  now = 300000;
  assert.throws(() => service.remove(state, preview.token), /过期/);
  const none = service.preview(state, { startDate: "2020-01-01", endDate: "2020-01-02" });
  assert.equal(none.count, 0); assert.equal(service.remove(state, none.token).deleted, 0);
});
test("cleanup is not limited to the 500 displayed records", () => {
  const state = { userScriptExecutions: Array.from({ length: 700 }, (_, id) => ({ id, status: "success", finishedAt: at("2026-09-01T12:00:00") })) };
  const service = new ExecutionLogCleanup();
  const preview = service.preview(state, request);
  assert.equal(preview.count, 700);
  assert.equal(service.remove(state, preview.token).deleted, 700);
});

test("unknown legacy check-in entries are preserved without blocking deletion of valid records", () => {
  const service = new ExecutionLogCleanup({ automationIds: ["naixi"] });
  const state = fixture();
  state.automations.naixi.runs.push(null, "legacy", { timestamp: "invalid" });
  const preview = service.preview(state, request);
  assert.equal(preview.count, 3);
  const result = service.remove(state, preview.token);
  assert.equal(result.deleted, 3);
  assert.deepEqual(result.state.automations.naixi.runs.slice(-3), [null, "legacy", { timestamp: "invalid" }]);
});
