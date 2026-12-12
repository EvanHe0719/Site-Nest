const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createTabCloseProtection } = require("../../electron/browser/tab-close-protection.cjs");
const { tabCloseDecision } = require("../../electron/browser/tab-close-policy.cjs");

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

const turn = () => new Promise((resolve) => setImmediate(resolve));

function fixture({ visible = false, holdProtection = false, confirmClose = false, protectionResults = [], dialogResponses = [] } = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../../electron/main.cjs"), "utf8");
  const protection = deferred(), confirmation = deferred();
  let ensureHook = null;
  const calls = { ensured: [], attached: [], destroyed: [], persisted: [], bounds: [], dialogs: [] };
  const makeTab = (tabId, workspaceId = "personal") => ({
    tabId, workspaceId, detached: false, attached: false, attachRequested: false, viewOwner: "none",
    view: { webContents: { isDestroyed: () => false } },
    browserState: { url: `https://fixture.invalid/${tabId}`, loading: false },
  });
  const a = makeTab("a"), b = makeTab("b"), c = makeTab("c"), other = makeTab("other", "work");
  const workspace = { workspaceId: "personal", activeTabId: "a", tabs: new Map([["a", a], ["b", b], ["c", c]]) };
  const otherWorkspace = { workspaceId: "work", activeTabId: "other", tabs: new Map([["other", other]]) };
  const workspaces = new Map([["personal", workspace], ["work", otherWorkspace]]);
  const detach = (tab) => { tab.attached = false; tab.attachRequested = false; tab.viewOwner = "none"; };
  const show = (tab) => {
    for (const entry of workspaces.values()) for (const item of entry.tabs.values()) {
      if (item.viewOwner === "main") detach(item);
    }
    tab.attached = true; tab.attachRequested = true; tab.viewOwner = "main";
  };
  if (visible) show(a);
  const context = vm.createContext({
    workspaceBrowserContexts: workspaces, activeBrowserWorkspaceId: "personal",
    mainWindow: { isDestroyed: () => false },
    tabCloseProtection: createTabCloseProtection(),
    runtimeTabProtection: () => holdProtection ? protection.promise : Promise.resolve(protectionResults.shift() || {}),
    tabCloseDecision: (input) => confirmClose ? { action: input.confirmed === true ? "close" : "confirm", reason: "fixture" } : tabCloseDecision(input),
    dialog: { showMessageBox: (...args) => {
      calls.dialogs.push(args.at(-1));
      return dialogResponses.length ? Promise.resolve({ response: dialogResponses.shift() }) : confirmation.promise;
    } },
    rememberRecentlyClosedBrowserTab: (_workspace, tab) => ({ id: `closed-${tab.tabId}` }),
    closeDetachedWindow: (tab) => { if (tab.detached) detach(tab); tab.detached = false; },
    destroySiteView: (tab) => { calls.destroyed.push(tab.tabId); detach(tab); tab.view = null; },
    persistWorkspaceBrowserWorkspace: (value) => calls.persisted.push(value.workspaceId),
    scheduleLifecycleEnforcement() {},
    ensureRuntimeTabView: (tab) => { calls.ensured.push(tab.tabId); ensureHook?.(tab); return tab; },
    attachSiteView: (tab) => { calls.attached.push(tab.tabId); show(tab); },
    applySiteViewBounds: (bounds, tab) => calls.bounds.push({ bounds, tabId: tab.tabId }),
    emitWorkspaceBrowserState: (value) => ({ workspaceId: value.workspaceId, activeTabId: value.activeTabId, tabIds: Array.from(value.tabs.keys()) }),
  });
  const extract = (first, last) => {
    const start = source.indexOf(first), end = source.indexOf(last, start);
    assert.ok(start >= 0 && end > start, `Missing production function boundary: ${first}`);
    return source.slice(start, end);
  };
  vm.runInContext(extract("function activeWorkspaceBrowserContext(", "const { liveViewContents }") +
    extract("async function closeBrowserTab(", "function rememberRecentlyClosedBrowserTab("), context);
  return {
    a, b, c, other, workspace, otherWorkspace, calls, protection, confirmation,
    close: (tabId, options = {}) => context.closeBrowserTab({ tabId, ...options }),
    hide: () => { for (const entry of workspaces.values()) for (const tab of entry.tabs.values()) detach(tab); },
    select: (tab) => { context.activeBrowserWorkspaceId = tab.workspaceId; workspaces.get(tab.workspaceId).activeTabId = tab.tabId; show(tab); },
    remove: (tab) => { workspaces.get(tab.workspaceId).tabs.delete(tab.tabId); detach(tab); tab.view = null; },
    replaceTab: (tab) => { const replacement = makeTab(tab.tabId, tab.workspaceId); workspaces.get(tab.workspaceId).tabs.set(tab.tabId, replacement); return replacement; },
    replaceWorkspace: () => { const replacement = { ...workspace, tabs: new Map(workspace.tabs) }; workspaces.set(workspace.workspaceId, replacement); return replacement; },
    onEnsure: (hook) => { ensureHook = hook; },
  };
}

test("closing a background tab from a local page leaves every webpage hidden", async () => {
  const h = fixture();
  const result = await h.close("b");
  assert.equal(result.activeTabId, "a");
  assert.equal(result.recentlyClosedId, "closed-b");
  assert.deepEqual(h.calls.destroyed, ["b"]);
  assert.deepEqual(h.calls.ensured, [], "A local page must not resume a hidden webpage");
  assert.deepEqual(h.calls.attached, [], "A background close must not overlay the local page");
  assert.equal(h.a.viewOwner, "none");
  assert.equal(h.a.attachRequested, false);
});

test("closing the logical active tab from a local page selects a hidden fallback", async () => {
  const h = fixture();
  const result = await h.close("a");
  assert.equal(result.activeTabId, "b");
  assert.deepEqual(h.calls.ensured, []);
  assert.deepEqual(h.calls.attached, []);
  assert.equal(h.b.viewOwner, "none");
  assert.equal(h.b.attachRequested, false);
});

test("closing the visible active webpage displays its neighboring fallback", async () => {
  const h = fixture({ visible: true });
  const bounds = { x: 200, y: 80, width: 900, height: 600 };
  const result = await h.close("a", { bounds });
  assert.equal(result.activeTabId, "b");
  assert.deepEqual(h.calls.ensured, ["b"]);
  assert.deepEqual(h.calls.attached, ["b"]);
  assert.equal(h.b.viewOwner, "main");
  assert.equal(h.b.attachRequested, true);
  assert.deepEqual(h.calls.bounds, [{ bounds, tabId: "b" }]);
});

test("closing a background tab does not reload or reattach the visible webpage", async () => {
  const h = fixture({ visible: true });
  const activeView = h.a.view;
  await h.close("b");
  assert.equal(h.workspace.activeTabId, "a");
  assert.equal(h.a.view, activeView);
  assert.equal(h.a.viewOwner, "main");
  assert.deepEqual(h.calls.ensured, []);
  assert.deepEqual(h.calls.attached, []);
});

test("moving to a local page while the close safety check waits prevents fallback display", async () => {
  const h = fixture({ visible: true, holdProtection: true });
  const closing = h.close("a");
  await turn();
  assert.deepEqual(h.calls.destroyed, []);
  h.hide(); h.protection.resolve({});
  await closing;
  assert.equal(h.workspace.activeTabId, "b");
  assert.deepEqual(h.calls.ensured, []);
  assert.deepEqual(h.calls.attached, []);
  assert.equal(h.b.attachRequested, false);
});

test("a hide triggered while initializing the fallback prevents its display", async () => {
  const h = fixture({ visible: true });
  h.onEnsure(() => h.hide());
  await h.close("a");
  assert.deepEqual(h.calls.ensured, ["b"]);
  assert.deepEqual(h.calls.attached, []);
  assert.equal(h.b.viewOwner, "none");
  assert.equal(h.b.attachRequested, false);
});

test("a new webpage selection during fallback initialization is preserved", async () => {
  const h = fixture({ visible: true });
  h.onEnsure(() => h.select(h.c));
  await h.close("a");
  assert.equal(h.workspace.activeTabId, "c");
  assert.equal(h.c.viewOwner, "main");
  assert.equal(h.b.viewOwner, "none");
  assert.deepEqual(h.calls.attached, []);
});

test("a space switch during fallback initialization is preserved", async () => {
  const h = fixture({ visible: true });
  h.onEnsure(() => h.select(h.other));
  await h.close("a");
  assert.equal(h.other.viewOwner, "main");
  assert.equal(h.b.viewOwner, "none");
  assert.deepEqual(h.calls.attached, []);
});

test("a fallback removed during initialization cannot be attached after its close", async () => {
  const h = fixture({ visible: true });
  h.onEnsure(() => { h.remove(h.b); h.workspace.activeTabId = "c"; });
  await h.close("a");
  assert.deepEqual(h.calls.attached, []);
  assert.equal(h.workspace.tabs.has("b"), false);
});

test("closing a detached tab from a local page does not reveal another webpage", async () => {
  const h = fixture();
  h.a.detached = true; h.a.attached = true; h.a.viewOwner = "detached";
  await h.close("a");
  assert.equal(h.workspace.activeTabId, "b");
  assert.deepEqual(h.calls.ensured, []);
  assert.deepEqual(h.calls.attached, []);
});

test("closing the last visible tab leaves an empty workspace without a fallback", async () => {
  const h = fixture({ visible: true });
  h.remove(h.b); h.remove(h.c);
  const result = await h.close("a");
  assert.equal(result.activeTabId, null);
  assert.equal(h.workspace.tabs.size, 0);
  assert.deepEqual(h.calls.ensured, []);
  assert.deepEqual(h.calls.attached, []);
});

test("closing a crashed webpage that still owns the browser route reveals its fallback", async () => {
  const h = fixture({ visible: true });
  h.a.view = null; h.a.attached = false; h.a.viewOwner = "none";
  assert.equal(h.a.attachRequested, true);
  await h.close("a");
  assert.deepEqual(h.calls.ensured, ["b"]);
  assert.deepEqual(h.calls.attached, ["b"]);
  assert.equal(h.b.viewOwner, "main");
});

test("moving to a local page while a close confirmation waits does not reveal the fallback", async () => {
  const h = fixture({ visible: true, confirmClose: true });
  const closing = h.close("a", { userInitiated: true });
  await turn();
  assert.deepEqual(h.calls.destroyed, []);
  h.hide(); h.confirmation.resolve({ response: 0 });
  await closing;
  assert.equal(h.workspace.activeTabId, "b");
  assert.deepEqual(h.calls.ensured, []);
  assert.deepEqual(h.calls.attached, []);
});

test("a tab removed while its protection check waits is not closed a second time", async () => {
  const h = fixture({ visible: true, holdProtection: true });
  const closing = h.close("a");
  await turn();
  h.remove(h.a); h.workspace.activeTabId = "b"; h.protection.resolve({});
  await assert.rejects(closing, /已关闭|已更新/);
  assert.deepEqual(h.calls.destroyed, []);
  assert.deepEqual(h.calls.persisted, []);
  assert.deepEqual(h.calls.attached, []);
});

test("a replacement tab is not destroyed by a previous tab's pending close", async () => {
  const h = fixture({ visible: true, holdProtection: true });
  const closing = h.close("a");
  await turn();
  const replacement = h.replaceTab(h.a); h.protection.resolve({});
  await assert.rejects(closing, /已关闭|已更新/);
  assert.equal(h.workspace.tabs.get("a"), replacement);
  assert.ok(replacement.view);
  assert.deepEqual(h.calls.destroyed, []);
  assert.deepEqual(h.calls.persisted, []);
});

test("a replaced workspace is not written by its previous pending close", async () => {
  const h = fixture({ visible: true, holdProtection: true });
  const closing = h.close("a");
  await turn();
  const replacement = h.replaceWorkspace(); h.protection.resolve({});
  await assert.rejects(closing, /已关闭|已更新/);
  assert.equal(replacement.tabs.has("a"), true);
  assert.deepEqual(h.calls.destroyed, []);
  assert.deepEqual(h.calls.persisted, []);
});

const timeoutProtection = { protected: true, timedOut: true, reason: "网页响应超时" };

test("a timed out user close can be cancelled without destroying its tab", async () => {
  const h = fixture({ visible: true, protectionResults: [timeoutProtection], dialogResponses: [2] });
  const result = await h.close("a", { userInitiated: true });
  assert.equal(result.closeCancelled, true);
  assert.deepEqual(h.calls.destroyed, []);
  assert.equal(h.a.viewOwner, "main");
  assert.deepEqual(Array.from(h.calls.dialogs[0].buttons), ["继续等待", "强制关闭此页签", "取消"]);
  assert.equal(h.calls.dialogs[0].cancelId, 2);
});

test("continuing a timed out close rechecks protection before closing", async () => {
  const h = fixture({ protectionResults: [timeoutProtection, { protected: true, reason: "仍有草稿" }], dialogResponses: [0, 1] });
  const result = await h.close("a", { userInitiated: true });
  assert.equal(result.closeCancelled, true);
  assert.equal(h.calls.dialogs.length, 2);
  assert.equal(h.calls.dialogs[1].title, "关闭页签");
  assert.deepEqual(h.calls.destroyed, []);
});

test("forcing a timed out close destroys only its target and keeps a local page visible", async () => {
  const h = fixture({ protectionResults: [timeoutProtection], dialogResponses: [1] });
  await h.close("a", { userInitiated: true });
  assert.deepEqual(h.calls.destroyed, ["a"]);
  assert.ok(h.b.view && h.c.view);
  assert.deepEqual(h.calls.attached, []);
  assert.equal(h.calls.dialogs.length, 1, "Force choice is already the user's confirmation");
});

test("a replacement tab cannot be force closed after the timeout dialog", async () => {
  const h = fixture({ protectionResults: [timeoutProtection] });
  const operation = h.close("a", { userInitiated: true });
  await turn();
  const replacement = h.replaceTab(h.a);
  h.confirmation.resolve({ response: 1 });
  await assert.rejects(operation, /已关闭|已更新/);
  assert.equal(h.workspace.tabs.get("a"), replacement);
  assert.deepEqual(h.calls.destroyed, []);
});

test("automatic closes block on a timed out protection probe without prompting", async () => {
  const h = fixture({ protectionResults: [timeoutProtection] });
  await assert.rejects(h.close("a"), /暂不能关闭.*响应超时/);
  assert.deepEqual(h.calls.dialogs, []);
  assert.deepEqual(h.calls.destroyed, []);
});

test("cancelling an obsolete timeout dialog cannot emit stale workspace state", async () => {
  const h = fixture({ protectionResults: [timeoutProtection] });
  const operation = h.close("a", { userInitiated: true });
  await turn();
  h.replaceWorkspace(); h.confirmation.resolve({ response: 2 });
  await assert.rejects(operation, /已关闭|已更新/);
  assert.deepEqual(h.calls.destroyed, []);
  assert.deepEqual(h.calls.persisted, []);
});
