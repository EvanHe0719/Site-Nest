const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createInitialState, normalizeStateV8 } = require("../../electron/state-model.cjs");
const { parseUserScript, upsertUserScript, rollbackUserScriptVersion, UserScriptEngine, userScriptMatches, normalizeExactUserScriptHost } = require("../../electron/userscripts/index.cjs");
const { createUserScriptScopeService } = require("../../electron/userscripts/scope-service.cjs");
const { encryptBackup, decryptBackup, restoredState } = require("../../electron/data-safety.cjs");
const { RecordSyncStore, buildSyncEntities } = require("../../electron/sync/index.cjs");

const NOW = "2026-10-05T01:00:00.000Z", LATER = "2026-10-05T02:00:00.000Z";
function source(version = "1") {
  return `// ==UserScript==
// @name Scope fixture
// @version ${version}
// @match https://*.example.com/*
// @exclude https://private.example.com/*
// @run-at document-end
// @grant GM_addStyle
// @grant GM_xmlhttpRequest
// @connect api.example.com
// ==/UserScript==
globalThis.fixture = ${JSON.stringify(version)};`;
}
function fixture() {
  const state = createInitialState({ defaultSites: [], now: NOW });
  return upsertUserScript(state, parseUserScript(source(), { id: "scope-script", sourceType: "pasted", enabled: true,
    browserProfileIds: ["default"], now: NOW }), { now: NOW }).state;
}
function harness(initial = fixture(), overrides = {}) {
  let state = initial;
  const events = [];
  let beforeCommit = () => undefined;
  const service = createUserScriptScopeService({ getState: async () => state, now: () => LATER,
    commitLatest: async (mutator, afterCommit) => {
      beforeCommit();
      const next = mutator(state); assert.equal(typeof next?.then, "undefined");
      state = normalizeStateV8(next, { now: LATER }); events.push("persist"); afterCommit();
    },
    stopInstances: (scriptId, reason) => { events.push(["stop", scriptId, reason]); return Promise.resolve({ requiresReload: true }); },
    ...overrides });
  return { service, state: () => state, events, beforeCommit: callback => { beforeCommit = callback; } };
}
const grant = (permission, value, scriptId = "scope-script") => ({ scriptId, permission, value, approvedAt: NOW });

test("exact domain blocks canonicalize hosts but never interpret URLs, wildcards or ports", () => {
  for (const [input, expected] of [[" EXAMPLE.com. ", "example.com"], ["例子.测试", "xn--fsqu00a.xn--0zwm56d"], ["127.0.0.1", "127.0.0.1"], ["::1", "[::1]"], ["[0:0:0:0:0:0:0:1]", "[::1]"]]) assert.equal(normalizeExactUserScriptHost(input), expected);
  for (const input of ["https://example.com", "example.com/", "*.example.com", "example.com:80", "example.com:443", "user@example.com", "example.com?q=x", "example.com#x", "bad host", "-bad.example", "example..com", "[::1]:80", "example.com%2f"]) assert.equal(normalizeExactUserScriptHost(input), "", input);
  const script = fixture().userScripts.find(item => item.id === "scope-script");
  const context = { workspaceId: "personal", browserProfileId: "default", blockedHosts: ["example.com"] };
  assert.equal(userScriptMatches(script, "https://EXAMPLE.com:8443/page", context).matched, false);
  assert.equal(userScriptMatches(script, "https://sub.example.com/page", context).matched, true);
  assert.equal(userScriptMatches(script, "https://sub.example.com/page", { ...context, blockedHosts: ["sub.example.com"] }).matched, false);
  assert.equal(userScriptMatches(script, "https://elsewhere.invalid/page", context).matched, false, "an exclusion does not add a match");
  assert.equal(userScriptMatches(script, "https://private.example.com/page", context).matched, false, "source @exclude still applies");
  assert.equal(userScriptMatches(script, "https://sub.example.com/login", context).matched, false, "sensitive guard still applies");
  assert.equal(userScriptMatches(script, "https://sub.example.com/page", { ...context, browserProfileId: "other" }).matched, false);
  assert.equal(userScriptMatches({ ...script, workspaceIds: ["work"] }, "https://sub.example.com/page", context).matched, false);
});

test("save changes only scope, uses the latest state, and stops live instances only after durable commit", async () => {
  const h = harness();
  const original = structuredClone(h.state().userScripts.find(item => item.id === "scope-script"));
  const read = await h.service.read("scope-script");
  assert.equal(read.editable, true); assert.equal(Object.hasOwn(read, "sourceCode"), false);
  h.beforeCommit(() => { h.state().bookmarks.push({ id: "concurrent", name: "Keep another domain", url: "https://kept.invalid" }); });
  const result = await h.service.save({ scriptId: read.scriptId, revision: read.revision, workspaceIds: ["work"], blockedHosts: ["Docs.Example.com", "docs.example.com"] });
  assert.deepEqual(result.settings.workspaceIds, ["work"]); assert.deepEqual(result.settings.blockedHosts, ["docs.example.com"]);
  assert.equal(result.changed, true); assert.equal(result.requiresReload, true);
  assert.deepEqual(h.events, ["persist", ["stop", "scope-script", "scope-changed"]]);
  assert.equal(h.state().bookmarks[0].id, "concurrent");
  const updated = h.state().userScripts.find(item => item.id === "scope-script");
  for (const key of ["sourceCode", "enabled", "browserProfileIds", "grants", "connects", "matches", "excludes"]) assert.deepEqual(updated[key], original[key], key);
  assert.equal(h.state().userScriptPermissions.some(item => item.permission === "site"), false, "saving never grants a site");
});

test("scope revision ignores execution statistics but rejects source, enable, permission and workspace-directory changes at commit time", async () => {
  const harmless = harness();
  const read = await harmless.service.read("scope-script");
  harmless.beforeCommit(() => { const script = harmless.state().userScripts.find(item => item.id === read.scriptId); script.updatedAt = LATER; script.lastRunAt = LATER; script.runtimeStats.runCount += 1; });
  await harmless.service.save({ scriptId: read.scriptId, revision: read.revision, workspaceIds: [], blockedHosts: ["docs.example.com"] });
  for (const change of [
    state => { state.userScripts.find(item => item.id === "scope-script").sourceCode = source("changed"); },
    state => { state.userScripts.find(item => item.id === "scope-script").enabled = false; },
    state => { state.userScriptPermissions.push(grant("sensitive-site", "accounts.example.com")); },
    state => { state.workspaces.push({ id: "new-space", name: "New" }); },
  ]) {
    const h = harness(), current = await h.service.read("scope-script");
    h.beforeCommit(() => change(h.state()));
    await assert.rejects(h.service.save({ scriptId: current.scriptId, revision: current.revision, workspaceIds: ["work"], blockedHosts: [] }), { code: "USERSCRIPT_SCOPE_CONFLICT" });
    assert.deepEqual(h.events, []);
  }
});

test("deleted scripts, built-in scope changes and invalid inputs never persist or stop anything", async () => {
  for (const edit of [
    { workspaceIds: ["gone"], blockedHosts: [] }, { workspaceIds: [], blockedHosts: ["https://example.com"] },
    { workspaceIds: [], blockedHosts: ["example.com:80"] }, { workspaceIds: null, blockedHosts: [] },
    { workspaceIds: [], blockedHosts: Array(101).fill("example.com") },
  ]) {
    const h = harness(), current = await h.service.read("scope-script");
    await assert.rejects(h.service.save({ scriptId: current.scriptId, revision: current.revision, ...edit }), { code: "USERSCRIPT_SCOPE_INVALID" });
    assert.deepEqual(h.events, []);
  }
  const h = harness(), current = await h.service.read("scope-script");
  h.beforeCommit(() => { h.state().userScripts.find(item => item.id === current.scriptId).deletedAt = LATER; });
  await assert.rejects(h.service.save({ scriptId: current.scriptId, revision: current.revision, workspaceIds: [], blockedHosts: [] }), { code: "USERSCRIPT_SCOPE_NOT_FOUND" });
  assert.deepEqual(h.events, []);
  const builtin = harness(), settings = await builtin.service.read("builtin-restore-copy");
  assert.equal(settings.editable, false);
  await assert.rejects(builtin.service.save({ scriptId: settings.scriptId, revision: settings.revision, workspaceIds: [], blockedHosts: [] }), { code: "USERSCRIPT_SCOPE_READ_ONLY" });
  assert.deepEqual(builtin.events, []);
});

test("offline revoke is limited to existing authorizations, retains unrelated grants and blocks, and disables a built-in after its last site is revoked", async () => {
  for (const [permission, value, id] of [["sensitive-site", "accounts.example.com", "scope-script"], ["localhost-connect", "127.0.0.1", "scope-script"], ["site", "offline.example.com", "builtin-restore-copy"]]) {
    const state = fixture(); state.userScriptPermissions.push(grant(permission, value, id), grant("site-block", "docs.example.com", id));
    state.userScripts.find(item => item.id === id).enabled = true;
    const h = harness(state), read = await h.service.read(id), beforeSource = h.state().userScripts.find(item => item.id === id).sourceCode;
    assert.ok(read.authorizations.some(item => item.permission === permission && item.value === value));
    const result = await h.service.revoke({ scriptId: id, revision: read.revision, permission, value });
    assert.equal(result.changed, true); assert.equal(result.requiresReload, true);
    assert.equal(h.state().userScriptPermissions.some(item => item.scriptId === id && item.permission === permission && item.value === value), false);
    assert.equal(h.state().userScriptPermissions.some(item => item.scriptId === id && item.permission === "site-block"), true);
    assert.equal(h.state().userScripts.find(item => item.id === id).sourceCode, beforeSource);
    assert.equal(h.state().userScripts.find(item => item.id === id).enabled, id !== "builtin-restore-copy");
    assert.deepEqual(h.events, ["persist", ["stop", id, "permission-revoked"]]);
  }
  for (const permission of ["grant", "connect", "site-block", "new-permission"]) {
    const h = harness(), read = await h.service.read("scope-script");
    await assert.rejects(h.service.revoke({ scriptId: read.scriptId, revision: read.revision, permission, value: "GM_addStyle" }), { code: "USERSCRIPT_SCOPE_INVALID" });
    assert.deepEqual(h.events, []);
  }
  const h = harness(), read = await h.service.read("scope-script");
  await assert.rejects(h.service.revoke({ scriptId: read.scriptId, revision: read.revision, permission: "site", value: "new.example.com" }), { code: "USERSCRIPT_SCOPE_CONFLICT" });
  assert.deepEqual(h.events, []);
});

test("cancelled stale revoke, failed persistence and no-op saves do not stop scripts; a failed stop reports the already-saved setting", async () => {
  const state = fixture(); state.userScriptPermissions.push(grant("sensitive-site", "accounts.example.com"));
  const stale = harness(state), read = await stale.service.read("scope-script");
  stale.beforeCommit(() => { stale.state().userScripts.find(item => item.id === read.scriptId).workspaceIds = ["work"]; });
  await assert.rejects(stale.service.revoke({ scriptId: read.scriptId, revision: read.revision, permission: "sensitive-site", value: "accounts.example.com" }), { code: "USERSCRIPT_SCOPE_CONFLICT" });
  assert.equal(stale.state().userScriptPermissions.some(item => item.permission === "sensitive-site"), true); assert.deepEqual(stale.events, []);
  let stopped = false;
  const failing = harness(fixture(), { commitLatest: async (mutator) => { mutator(fixture()); throw new Error("disk failed"); }, stopInstances: () => { stopped = true; } });
  const pending = await failing.service.read("scope-script");
  await assert.rejects(failing.service.save({ scriptId: pending.scriptId, revision: pending.revision, workspaceIds: ["work"], blockedHosts: [] }), /disk failed/); assert.equal(stopped, false);
  const noop = harness(), initial = await noop.service.read("scope-script");
  assert.equal((await noop.service.save({ scriptId: initial.scriptId, revision: initial.revision, workspaceIds: [], blockedHosts: [] })).changed, false);
  assert.deepEqual(noop.events, ["persist"]);
  const allSpaces = harness(), allInitial = await allSpaces.service.read("scope-script");
  const unchanged = await allSpaces.service.save({ scriptId: allInitial.scriptId, revision: allInitial.revision, workspaceIds: allInitial.workspaces.map(item => item.id), blockedHosts: [] });
  assert.equal(unchanged.changed, false); assert.deepEqual(unchanged.settings.workspaceIds, []);
  assert.deepEqual(allSpaces.events, ["persist"]);
  const stopFailure = harness(fixture(), { stopInstances: async () => { throw new Error("renderer stuck"); } });
  const fresh = await stopFailure.service.read("scope-script");
  const saved = await stopFailure.service.save({ scriptId: fresh.scriptId, revision: fresh.revision, workspaceIds: ["work"], blockedHosts: [] });
  assert.equal(saved.changed, true); assert.equal(saved.requiresReload, true); assert.match(saved.message, /设置已保存/);
  assert.deepEqual(stopFailure.state().userScripts.find(item => item.id === fresh.scriptId).workspaceIds, ["work"]);
});

test("source updates and version rollback preserve local blocks without preserving old advanced approvals", () => {
  let state = fixture(); const old = state.userScripts.find(item => item.id === "scope-script");
  state.userScriptPermissions.push(grant("site-block", "docs.example.com"), grant("sensitive-site", "accounts.example.com"), grant("localhost-connect", "127.0.0.1"));
  state = upsertUserScript(state, { ...old, sourceCode: source("2"), workspaceIds: ["work"] }, { now: LATER }).state;
  assert.equal(state.userScriptPermissions.some(item => item.permission === "site-block"), true);
  assert.equal(state.userScriptPermissions.some(item => ["sensitive-site", "localhost-connect"].includes(item.permission)), false);
  state = rollbackUserScriptVersion(state, old.id, old.sourceHash, { now: LATER }).state;
  assert.equal(state.userScriptPermissions.some(item => item.permission === "site-block"), true);
  assert.deepEqual(state.userScripts.find(item => item.id === old.id).workspaceIds, ["work"]);
});

test("engine enforces the block for execution and explains it in current-page diagnostics", async () => {
  const state = fixture(); state.userScriptPermissions.push(grant("site-block", "docs.example.com"));
  let executions = 0;
  const contents = { id: 54, isDestroyed: () => false, getURL: () => "https://docs.example.com:443/article?secret=not-diagnostic",
    executeJavaScriptInIsolatedWorld: async () => { executions++; return { ok: true }; } };
  const engine = new UserScriptEngine({ getState: async () => state });
  const context = { workspaceId: "personal", browserProfileId: "default" };
  assert.deepEqual(await engine.runAt(contents, context, "document-end"), []); assert.equal(executions, 0);
  const snapshot = await engine.getPageSnapshot(contents, context);
  assert.equal(snapshot.scripts.find(item => item.scriptId === "scope-script").reason, "已在此域名排除该脚本");
  assert.doesNotMatch(JSON.stringify(snapshot), /secret=|not-diagnostic/);
});

test("local exclusions survive normalization, encrypted backup and restore without resuming scripts", async () => {
  const state = fixture(); state.userScriptPermissions.push(grant("site-block", "DOCS.EXAMPLE.COM."), grant("site-block", "docs.example.com"), grant("site-block", "https://invalid.example.com"));
  const normalized = normalizeStateV8(state, { now: NOW });
  assert.deepEqual(normalized.userScriptPermissions.filter(item => item.permission === "site-block").map(item => item.value), ["docs.example.com"]);
  const encrypted = await encryptBackup(normalized, "isolated-backup-password");
  const decoded = await decryptBackup(JSON.stringify(encrypted), "isolated-backup-password");
  const restored = restoredState(fixture(), decoded.state);
  assert.deepEqual(restored.userScriptPermissions.filter(item => item.permission === "site-block").map(item => item.value), ["docs.example.com"]);
  assert.equal(restored.userScripts.find(item => item.id === "scope-script").enabled, false);
});

test("SQLite reload and ordinary record sync retain local blocks without syncing exclusions or advanced grants", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-script-scope-"));
  const left = new RecordSyncStore(path.join(directory, "left.db")), right = new RecordSyncStore(path.join(directory, "right.db"));
  try {
    const local = fixture(), remote = fixture();
    local.userScriptPermissions.push(grant("site-block", "docs.example.com"), grant("sensitive-site", "accounts.example.com"));
    left.initialize(local); right.initialize(remote);
    assert.equal(left.readState().userScriptPermissions.some(item => item.permission === "site-block"), true);
    const outbound = JSON.stringify([...buildSyncEntities(local).values()]);
    assert.doesNotMatch(outbound, /site-block|sensitive-site|accounts.example.com|docs.example.com/);
    remote.userScripts.find(item => item.id === "scope-script").workspaceIds = ["work"];
    remote.userScripts.find(item => item.id === "scope-script").updatedAt = LATER;
    right.commitState(remote);
    const result = left.applyRemoteOperations(right.pendingOperations(), { batchId: "scope-metadata-fixture" });
    assert.equal(result.appliedCount, 1);
    const normalized = normalizeStateV8(result.state, { now: LATER });
    assert.equal(normalized.userScriptPermissions.some(item => item.permission === "site-block" && item.value === "docs.example.com"), true);
    assert.equal(normalized.userScriptPermissions.some(item => item.permission === "sensitive-site"), true);
    assert.deepEqual(normalized.userScripts.find(item => item.id === "scope-script").workspaceIds, ["work"]);
  } finally {
    left.close(); right.close();
    const target = path.resolve(directory); assert.equal(path.dirname(target), path.resolve(os.tmpdir())); assert.ok(path.basename(target).startsWith("qiye-script-scope-"));
    fs.rmSync(target, { recursive: true, force: true });
  }
});
