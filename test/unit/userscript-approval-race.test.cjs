const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { parseUserScript } = require("../../electron/userscripts/metadata-parser.cjs");
const { userScriptReviewBase } = require("../../electron/userscripts/source-service.cjs");
const { assertReviewCurrent } = require("../../electron/userscripts/management-ipc.cjs");
const { updateSensitiveSiteApproval, updateLocalhostConnectApproval } = require("../../electron/userscripts/model.cjs");

const mainSource = fs.readFileSync(path.resolve(__dirname, "../../electron/main.cjs"), "utf8");
const SCRIPT = "// ==UserScript==\n// @name Approval fixture\n// @match https://accounts.example.com/*\n// @grant GM_xmlhttpRequest\n// @connect localhost\n// ==/UserScript==\nvoid 0;";
const flush = () => new Promise(resolve => setImmediate(resolve));
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }

function harness(kind) {
  const name = kind === "login" ? "userscripts:set-sensitive-site-approved" : "userscripts:set-localhost-approved";
  const next = kind === "login" ? "userscripts:remove" : "userscripts:check-update";
  const start = mainSource.indexOf(`  ipcMain.handle("${name}"`), end = mainSource.indexOf(`  ipcMain.handle("${next}"`, start);
  assert.ok(start >= 0 && end > start, "Extract the actual production authorization handler");
  const confirmation = deferred(), counts = { dialogs: 0, commits: 0, stops: 0 };
  let url = "https://accounts.example.com/login", documentId = "original-document", destroyed = false, beforeCommit;
  const contents = { id: 22, getURL: () => url, isDestroyed: () => destroyed };
  const tab = { tabId: "original-tab", workspaceId: "work", browserProfileId: "default", view: { webContents: contents } };
  let active = tab, handler;
  const script = parseUserScript(SCRIPT, { id: "custom", sourceType: "pasted", workspaceIds: ["work"], browserProfileIds: ["default"], enabled: true });
  const h = vm.createContext({ URL, structuredClone,
    cachedState: { userScripts: [script], userScriptPermissions: [], updatedAt: new Date().toISOString() },
    ipcMain: { handle: (_name, callback) => { assert.equal(_name, name); handler = callback; } },
    requireMainFrame: event => assert.equal(event.sender.id, 7),
    activeUserScriptContext: () => active, userScriptPageContext: () => ({}),
    isSensitiveUserScriptUrl: () => ({ sensitiveType: "login" }), browserOwnerWindow: () => ({}), mainWindow: {},
    getUserScriptServices: () => ({ engine: { getPageSnapshot: async () => ({ documentId }), getDocumentId: () => documentId } }),
    getState: async () => h.cachedState,
    dialog: { showMessageBox: async () => { counts.dialogs += 1; return confirmation.promise; } },
    userScriptReviewBase, assertReviewCurrent, updateSensitiveSiteApproval, updateLocalhostConnectApproval,
    commitUserScriptState: async (build, after) => {
      beforeCommit?.();
      const candidate = build(h.cachedState);
      h.cachedState = candidate; counts.commits += 1; after?.();
    },
    stopUserScriptInstances: async () => { counts.stops += 1; },
    publicUserScript: value => value,
    userScriptSnapshot: state => ({ scripts: state.userScripts, permissions: state.userScriptPermissions }),
  });
  vm.runInContext(mainSource.slice(start, end), h, { filename: "approval-handler-fixture.cjs" });
  return {
    h, tab, contents, counts, confirmation,
    run: (approved = true) => handler({ sender: { id: 7 } }, { scriptId: "custom", hostname: "localhost", approved }),
    change: patch => { h.cachedState = { ...h.cachedState, userScripts: h.cachedState.userScripts.map(item => ({ ...item, ...patch })) }; },
    remove: () => { h.cachedState = { ...h.cachedState, userScripts: [] }; },
    moveTab: () => { active = { ...tab, tabId: "another-tab" }; },
    navigateSameUrl: () => { documentId = "new-document"; },
    changeUrl: () => { url = "https://accounts.example.com/login?flow=other"; },
    replaceContents: () => { tab.view = { webContents: { ...contents, id: 23 } }; },
    destroy: () => { destroyed = true; },
    beforeCommit: callback => { beforeCommit = callback; },
  };
}

for (const kind of ["login", "localhost"]) {
  test(`${kind} approval rejects source, deletion and scope changes while the native confirmation is open`, async () => {
    const changes = [
      value => value.change({ sourceHash: "different-source-hash" }),
      value => value.change({ deletedAt: "2026-10-04T00:00:00.000Z" }),
      value => value.remove(),
      value => value.change({ workspaceIds: ["personal"] }),
      value => value.change({ browserProfileIds: ["another-identity"] }),
      value => value.change({ sourceType: "remoteUrl", sourceUrl: "https://other.example/source.user.js" }),
    ];
    for (const change of changes) {
      const value = harness(kind), pending = value.run();
      const rejected = assert.rejects(pending, /已被更新、移除或调整作用范围/);
      await flush(); assert.equal(value.counts.dialogs, 1);
      change(value); value.confirmation.resolve({ response: 1, checkboxChecked: true });
      await rejected;
      assert.equal(value.counts.commits, 0); assert.equal(value.counts.stops, 0);
      assert.deepEqual(value.h.cachedState.userScriptPermissions, []);
    }
  });

  test(`${kind} approval accepts unchanged source after confirmation and preserves unrelated runtime metadata`, async () => {
    const value = harness(kind), pending = value.run(); await flush();
    value.change({ runtimeStats: { runCount: 12 }, errorCount: 2, tagIds: ["keep"] });
    value.confirmation.resolve({ response: 1, checkboxChecked: true });
    const result = await pending;
    assert.equal(value.counts.commits, 1); assert.equal(value.counts.stops, 0);
    const grant = value.h.cachedState.userScriptPermissions[0];
    assert.equal(grant.permission, kind === "login" ? "sensitive-site" : "localhost-connect");
    assert.equal(grant.value, kind === "login" ? "accounts.example.com" : "localhost");
    assert.equal(result.scripts[0].runtimeStats.runCount, 12); assert.deepEqual(result.scripts[0].tagIds, ["keep"]);
  });

  test(`${kind} approval cancellation or unchecked risk acknowledgement never persists a grant`, async () => {
    for (const answer of [{ response: 0, checkboxChecked: true }, { response: 1, checkboxChecked: false }]) {
      const value = harness(kind), pending = value.run();
      const rejected = assert.rejects(pending, /未完成/); await flush();
      value.confirmation.resolve(answer); await rejected;
      assert.equal(value.counts.commits, 0); assert.deepEqual(value.h.cachedState.userScriptPermissions, []);
    }
  });

  test(`${kind} revocation remains possible when the source changes while the state writer is pending`, async () => {
    const value = harness(kind), permission = kind === "login" ? "sensitive-site" : "localhost-connect";
    value.h.cachedState.userScriptPermissions.push({ scriptId: "custom", permission, value: kind === "login" ? "accounts.example.com" : "localhost" });
    value.beforeCommit(() => value.change({ sourceHash: "new-source-before-revocation", workspaceIds: ["personal"] }));
    const result = await value.run(false);
    assert.equal(value.counts.dialogs, 0); assert.equal(value.counts.commits, 1); assert.equal(value.counts.stops, 1);
    assert.deepEqual(result.permissions, []); assert.equal(result.scripts[0].sourceHash, "new-source-before-revocation");
  });
}

test("login approval rejects same-URL navigation, another tab, changed contents, changed URL and destroyed page during confirmation", async () => {
  for (const operation of ["navigateSameUrl", "moveTab", "replaceContents", "changeUrl", "destroy"]) {
    const value = harness("login"), pending = value.run();
    const rejected = assert.rejects(pending, /登录页面已变化/); await flush();
    value[operation](); value.confirmation.resolve({ response: 1, checkboxChecked: true });
    await rejected;
    assert.equal(value.counts.commits, 0); assert.deepEqual(value.h.cachedState.userScriptPermissions, []);
  }
});

test("login approval rechecks page generation after pending state writes, not only when the dialog closes", async () => {
  const value = harness("login"), pending = value.run(); await flush();
  value.beforeCommit(value.navigateSameUrl);
  const rejected = assert.rejects(pending, /登录页面已变化/);
  value.confirmation.resolve({ response: 1, checkboxChecked: true }); await rejected;
  assert.equal(value.counts.commits, 0);
});

test("localhost approval rechecks the latest declared connect range before granting access", async () => {
  const value = harness("localhost"), pending = value.run(); await flush();
  // A malformed external snapshot may retain its sourceHash; still fail closed on the range.
  value.change({ connects: [] });
  const rejected = assert.rejects(pending, /本机访问范围已变化/);
  value.confirmation.resolve({ response: 1, checkboxChecked: true }); await rejected;
  assert.equal(value.counts.commits, 0); assert.deepEqual(value.h.cachedState.userScriptPermissions, []);
});
