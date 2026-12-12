const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { createInitialState } = require("../../electron/state-model.cjs");
const { parseUserScript, upsertUserScript, appendUserScriptExecution } = require("../../electron/userscripts/index.cjs");

const main = fs.readFileSync(path.resolve(__dirname, "../../electron/main.cjs"), "utf8");
const section = (start, end) => {
  const first = main.indexOf(start), last = main.indexOf(end, first);
  assert.ok(first >= 0 && last > first, `Actual main implementation found: ${start}`);
  return main.slice(first, last);
};
const NOW = "2026-10-05T01:00:00.000Z";
function fixture() {
  const source = `// ==UserScript==
// @name Log race fixture
// @match https://example.com/*
// @grant GM_addStyle
// ==/UserScript==
void 0;`;
  const state = upsertUserScript(createInitialState({ defaultSites: [], now: NOW }),
    parseUserScript(source, { id: "scope-log-race", sourceType: "pasted", enabled: true, now: NOW }), { now: NOW }).state;
  state.userScriptPermissions.push({ scriptId: "scope-log-race", permission: "sensitive-site", value: "accounts.example.com", approvedAt: NOW });
  return state;
}

test("actual execution callback uses the latest cache after awaiting getState, preserving an intervening scope save and grant revoke", async () => {
  const oldState = fixture();
  let capturedState, scheduled = 0;
  const h = vm.createContext({ cachedState: oldState,
    getState: async () => { capturedState = h.cachedState; return capturedState; },
    appendUserScriptExecution, scheduleUserScriptMetricsPersist: () => { scheduled++; }, mainWindow: null,
    Notification: { isSupported: () => false },
  });
  const callback = section("    recordExecution: async (execution) => {", "    openTab: async (runtime, payload) => {")
    .replace(/^\s*recordExecution:\s*/, "").replace(/,\s*$/, "");
  vm.runInContext(`globalThis.recordExecution = ${callback}`, h);
  const committed = structuredClone(oldState);
  const script = committed.userScripts.find(item => item.id === "scope-log-race");
  script.workspaceIds = ["work"]; script.enabled = false;
  committed.userScriptPermissions = committed.userScriptPermissions.filter(item => item.permission !== "sensitive-site");
  committed.userScriptPermissions.push({ scriptId: script.id, permission: "site-block", value: "docs.example.com", approvedAt: NOW });
  committed.bookmarks = [{ id: "concurrent-bookmark", name: "Keep concurrent work", url: "https://kept.example.com" }];
  // The log starts with oldState. A queued synchronous commit runs before the
  // await continuation; the callback must then read cachedState again.
  queueMicrotask(() => { h.cachedState = committed; });
  const recording = h.recordExecution({ id: "scope-race-log", scriptId: script.id, hostname: "example.com", status: "success",
    startedAt: NOW, finishedAt: NOW, sanitizedMessage: "脚本执行完成", durationMs: 1 });
  assert.equal(capturedState, oldState);
  await recording;
  const result = h.cachedState;
  assert.deepEqual(result.userScripts.find(item => item.id === script.id).workspaceIds, ["work"]);
  assert.equal(result.userScripts.find(item => item.id === script.id).enabled, false);
  assert.equal(result.userScriptPermissions.some(item => item.permission === "site-block" && item.value === "docs.example.com"), true);
  assert.equal(result.userScriptPermissions.some(item => item.permission === "sensitive-site"), false);
  assert.equal(result.bookmarks[0].id, "concurrent-bookmark");
  assert.equal(result.userScriptExecutions.at(-1).id, "scope-race-log");
  assert.equal(result.userScripts.find(item => item.id === script.id).runtimeStats.runCount, 1);
  assert.equal(scheduled, 1);
});

test("actual stop-all aggregation ignores absent instances and flags unconfirmed cleanup or rejected stops", async () => {
  const cases = [
    { results: [{ stopped: false, cleaned: false, requiresReload: false }], failed: false, reload: false },
    { results: [{ stopped: true, cleaned: true, requiresReload: true }], failed: false, reload: true },
    { results: [{ stopped: false, cleaned: false, requiresReload: false }, { stopped: true, cleaned: false, requiresReload: true }], failed: true, reload: true },
    { results: [new Error("isolated cleanup failure")], failed: true, reload: true },
  ];
  for (const fixture of cases) {
    const calls = [];
    const tabs = fixture.results.map((result, id) => ({ view: { id, result } }));
    const h = vm.createContext({ allRuntimeTabs: () => [...tabs, { view: null }], liveViewContents: view => view,
      userScriptEngine: { stopScript: async (contents, scriptId, options) => {
        calls.push({ scriptId, reason: options.reason });
        if (contents.result instanceof Error) throw contents.result;
        return contents.result;
      } },
    });
    vm.runInContext(section("async function stopUserScriptInstances(", "function userScriptPageContext("), h);
    const result = await h.stopUserScriptInstances("fixture-script", "permission-revoked");
    assert.equal(result.cleanupFailed, fixture.failed);
    assert.equal(result.requiresReload, fixture.reload);
    assert.equal(calls.length, fixture.results.length);
    assert.ok(calls.every(call => call.scriptId === "fixture-script" && call.reason === "permission-revoked"));
  }
});
