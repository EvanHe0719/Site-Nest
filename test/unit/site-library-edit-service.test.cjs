const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createInitialState, setWorkspaceBrowserTabsInState } = require("../../electron/state-model.cjs");
const { createSiteLibraryEditService } = require("../../electron/sites/library-edit-service.cjs");

const NOW = "2026-10-04T00:00:00.000Z";
const flush = () => new Promise((resolve) => setImmediate(resolve));
function deferred() { let resolve; const promise = new Promise((done) => { resolve = done; }); return { promise, resolve }; }
function fixture() {
  const state = createInitialState({ now: NOW, defaultSites: ["a", "b", "c"].map((id, order) => ({
    id, name: id, url: `https://${id}.example/`, source: "custom", workspaceId: "personal", pinned: true, order,
  })) });
  state.uiSettings.siteLibrary = { groups: [{ id: "g", name: "目标组" }], assignments: {}, collapsed: [], view: "grid" };
  return state;
}
function harness(overrides = {}) {
  let current = fixture();
  const commits = [], removals = [], legacy = [], updates = [];
  let failCommit = false;
  const deps = {
    getState: async () => current, getCurrentState: () => current,
    commitLatest: async (build) => {
      const next = build(current);
      if (next.changed !== false) {
        if (failCommit) throw new Error("storage unavailable");
        current = next.state;
        commits.push(structuredClone(current));
      }
      next.committed(current);
    },
    prepareRemoval: async (sites) => ({ assertCurrent() {}, remove: () => removals.push(sites.map((site) => site.id)) }),
    updateLegacyTombstones: async (input) => legacy.push(input),
    updateRuntimeSite: (...args) => updates.push(args),
    ...overrides,
  };
  return {
    service: createSiteLibraryEditService(deps), deps, commits, removals, legacy, updates,
    current: () => current, replace: (state) => { current = state; }, fail: (value) => { failCommit = value; },
  };
}

test("site edit service preserves legacy APIs and includes undo for assign, sort, move, pin and delete", async () => {
  const h = harness();
  for (const [action, input] of [
    ["organize", { action: "assign", siteId: "a", groupId: "g" }],
    ["move", { siteId: "a", workspaceId: "personal", targetGroupId: "ungrouped", afterSiteId: "c" }],
    ["reorder", { id: "b", direction: 1 }],
    ["pin", "a"],
    ["delete", "a"],
  ]) {
    const before = structuredClone(h.current());
    const edited = await h.service.handle(7, action, input);
    assert.ok(edited.undo?.undoId, action);
    assert.deepEqual(await h.service.handle(7, "get-undo"), { undo: edited.undo });
    const undone = await h.service.handle(7, "undo", edited.undo.undoId);
    assert.equal(undone.undo, null);
    assert.deepEqual(undone.state.sites.map(({ id, pinned, order }) => ({ id, pinned, order })), before.sites.map(({ id, pinned, order }) => ({ id, pinned, order })));
    assert.deepEqual(undone.state.uiSettings.siteLibrary, before.uiSettings.siteLibrary);
  }
  assert.deepEqual(h.removals, [["a"]]);
  assert.deepEqual(h.legacy, [{ deletedIds: ["a"], restoredIds: [] }, { deletedIds: [], restoredIds: ["a"] }]);
});

test("failed persistence does not destroy tabs, create undo or consume an existing undo, and later queued calls recover", async () => {
  const h = harness();
  h.fail(true);
  await assert.rejects(h.service.handle(7, "delete", "a"), /storage unavailable/);
  assert.equal(h.current().sites.length, 3);
  assert.equal(h.removals.length, 0);
  assert.equal((await h.service.handle(7, "get-undo")).undo, null);
  h.fail(false);
  const removed = await h.service.handle(7, "delete", "a");
  h.fail(true);
  await assert.rejects(h.service.handle(7, "undo", removed.undo.undoId), /storage unavailable/);
  assert.equal((await h.service.handle(7, "get-undo")).undo.undoId, removed.undo.undoId);
  h.fail(false);
  assert.equal((await h.service.handle(7, "undo", removed.undo.undoId)).state.sites.length, 3);
});

test("delete preflight blocks the complete batch and detects selected-site or runtime changes during awaited protection checks", async () => {
  const blocked = harness({ prepareRemoval: async () => { throw new Error("protected page"); } });
  await assert.rejects(blocked.service.handle(7, "batch", { workspaceId: "personal", siteIds: ["a", "b"], action: "delete" }), /protected page/);
  assert.equal(blocked.commits.length, 0);
  assert.equal(blocked.current().sites.length, 3);
  const wait = deferred();
  const stale = harness({ prepareRemoval: async () => { await wait.promise; return { assertCurrent() {}, remove() { throw new Error("must not remove"); } }; } });
  const deleting = stale.service.handle(7, "delete", "a");
  await flush();
  stale.current().sites.find((site) => site.id === "a").name = "changed by sync";
  wait.resolve();
  await assert.rejects(deleting, /检查期间站点已变化/);
  assert.equal(stale.commits.length, 0);
  const runtime = harness({ prepareRemoval: async () => ({ assertCurrent() { throw new Error("new runtime tab"); }, remove() {} }) });
  await assert.rejects(runtime.service.handle(7, "delete", "a"), /new runtime tab/);
  assert.equal(runtime.commits.length, 0);
});

test("confirmed deletion rejects stale names, URLs and incomplete selections before preflight, for both batch and single APIs", async () => {
  const snapshot = (site) => Object.fromEntries(["id", "name", "url", "workspaceId", "updatedAt"].map((field) => [field, site[field]]));
  for (const [field, changed] of [["name", "changed after confirmation"], ["url", "https://changed.example/"], ["workspaceId", "work"], ["updatedAt", "2026-10-04T00:00:01.000Z"]]) {
    for (const action of ["batch", "delete"]) {
      let preflight = false;
      const h = harness({ prepareRemoval: async () => { preflight = true; throw new Error("must not preflight stale confirmation"); } });
      const confirmedSites = h.current().sites.slice(0, action === "batch" ? 2 : 1).map(snapshot);
      h.current().sites[0][field] = changed;
      const input = action === "batch"
        ? { action: "delete", workspaceId: "personal", siteIds: ["a", "b"], confirmedSites }
        : { siteId: "a", confirmedSites };
      await assert.rejects(h.service.handle(7, action, input), /确认后站点.*重新确认/);
      assert.equal(preflight, false);
      assert.equal(h.commits.length, 0);
      assert.equal(h.current().sites.length, 3);
    }
  }
  const h = harness();
  const selected = h.current().sites.slice(0, 2).map(snapshot);
  for (const confirmedSites of [[], [selected[0]], [selected[0], selected[0]], [{ id: "a" }, selected[1]], null]) {
    await assert.rejects(h.service.handle(7, "batch", { action: "delete", workspaceId: "personal", siteIds: ["a", "b"], confirmedSites }), /重新确认/);
  }
  assert.equal(h.commits.length, 0);
  const removed = await h.service.handle(7, "delete", { siteId: "a", confirmedSites: [selected[0]] });
  assert.deepEqual(removed.deletedSites.map((site) => site.id), ["a"]);
});

test("confirmation is rechecked at the final commit after awaited page protection, preserving new state on conflict", async () => {
  const wait = deferred();
  const h = harness({ prepareRemoval: async () => { await wait.promise; return { assertCurrent() {}, remove() { throw new Error("must not remove"); } }; } });
  const site = structuredClone(h.current().sites[0]);
  const pending = h.service.handle(7, "delete", { siteId: site.id, confirmedSites: [site] });
  const failed = assert.rejects(pending, /站点已变化|确认后站点/);
  await flush();
  h.current().sites[0].name = "remote edit while checking page";
  wait.resolve();
  await failed;
  assert.equal(h.commits.length, 0);
  assert.equal(h.current().sites[0].name, "remote edit while checking page");
  assert.equal(h.current().sites.length, 3);
});

test("all site mutations share one queue and snapshot inputs; unrelated edits during preflight survive commit", async () => {
  const wait = deferred();
  const h = harness({ prepareRemoval: async (sites) => { await wait.promise; return { assertCurrent() {}, remove() {} }; } });
  const input = { workspaceId: "personal", siteIds: ["a"], action: "delete" };
  const first = h.service.handle(7, "batch", input);
  input.siteIds.push("b");
  const second = h.service.handle(7, "pin", "b");
  await flush();
  assert.equal(h.commits.length, 0);
  h.current().uiSettings.sidebarWidth = 329;
  const conversation = { id: "new-message", workspaceId: "personal", title: "新消息", archived: false, pinned: false, deletedAt: null, createdAt: NOW, updatedAt: NOW };
  h.current().companionConversations = [conversation];
  wait.resolve();
  const [deleted, pinned] = await Promise.all([first, second]);
  assert.deepEqual(deleted.deletedSites.map((site) => site.id), ["a"]);
  assert.equal(pinned.state.sites.find((site) => site.id === "b").pinned, false);
  assert.equal(pinned.state.uiSettings.sidebarWidth, 329);
  assert.deepEqual(pinned.state.companionConversations, [conversation]);
  assert.equal(h.commits.length, 2);
  assert.notEqual(deleted.undo.undoId, pinned.undo.undoId);
});

test("site URL updates preserve runtime identity, cross-space update preflights removal, sync metadata failures are explicit after local success", async () => {
  const h = harness({ updateLegacyTombstones: async () => { throw new Error("old metadata unavailable"); } });
  h.replace(setWorkspaceBrowserTabsInState(h.current(), "personal", {
    tabs: [{ tabId: "reading-a", siteId: "a", url: "https://a.example/article", homeURL: "https://a.example/" }], activeTabId: "reading-a",
  }).state);
  const updated = await h.service.handle(7, "update", { id: "a", url: "https://a.example/new-home" });
  assert.equal(updated.site.url, "https://a.example/new-home");
  assert.equal(h.removals.length, 0);
  assert.equal(h.updates[0][0].url, "https://a.example/");
  assert.equal(updated.state.workspaceBrowserStates.personal.tabs[0].homeURL, "https://a.example/new-home");
  assert.equal(h.commits.at(-1).workspaceBrowserStates.personal.tabs[0].homeURL, "https://a.example/new-home");
  assert.equal(updated.state.workspaceBrowserStates.personal.tabs[0].url, "https://a.example/article");
  const moved = await h.service.handle(7, "update", { id: "a", workspaceId: "work" });
  assert.equal(moved.site.workspaceId, "work");
  assert.deepEqual(h.removals, [["a"]]);
  const removed = await h.service.handle(7, "delete", "a");
  assert.equal(removed.state.sites.some((site) => site.id === "a"), false);
  assert.match(removed.syncWarning, /站点已保存/);
  assert.ok(removed.undo.undoId);
});

const mainSource = fs.readFileSync(path.join(__dirname, "../../electron/main.cjs"), "utf8");
const commitSource = mainSource.slice(mainSource.indexOf("async function commitSiteLibraryMutation("), mainSource.indexOf("async function prepareSiteLibraryRemoval("));
test("actual main transaction drains a changing write queue, builds from latest cache, and never replaces later data after mirror completes", async () => {
  const first = deferred(), second = deferred(), mirror = deferred();
  const committed = [], built = [];
  const context = vm.createContext({
    cachedState: { value: "original", edits: [] }, writeQueue: first.promise, DEFAULT_SITES: [], structuredClone,
    migrateState: (state) => ({ state: structuredClone(state) }),
    getRecordSyncStore: () => ({ commitState: (state) => committed.push(structuredClone(state)) }),
    mirrorCompatibilityState: async () => mirror.promise, scheduleIncrementalGoogleSync() {},
  });
  vm.runInContext(commitSource, context);
  const saving = context.commitSiteLibraryMutation((latest) => {
    built.push(latest.value);
    return { state: { ...latest, value: "site-edit" }, committed() {} };
  });
  context.cachedState = { value: "newer-before-drain", edits: ["other-domain"] };
  context.writeQueue = second.promise;
  first.resolve();
  await flush();
  assert.equal(built.length, 0);
  second.resolve();
  await flush();
  assert.deepEqual(built, ["newer-before-drain"]);
  assert.equal(committed[0].value, "site-edit");
  context.cachedState.edits.push("arrived-during-mirror");
  mirror.resolve();
  await saving;
  assert.deepEqual(context.cachedState.edits, ["other-domain", "arrived-during-mirror"]);
});

test("actual main transaction never publishes a failed SQLite commit or runs runtime/history callbacks", async () => {
  let finalized = false;
  const context = vm.createContext({
    cachedState: { original: true }, writeQueue: Promise.resolve(), DEFAULT_SITES: [], structuredClone,
    migrateState: (state) => ({ state }), getRecordSyncStore: () => ({ commitState() { throw new Error("sqlite failed"); } }),
    mirrorCompatibilityState() { throw new Error("must not mirror"); }, scheduleIncrementalGoogleSync() {},
  });
  vm.runInContext(commitSource, context);
  await assert.rejects(context.commitSiteLibraryMutation(() => ({ state: { original: false }, committed() { finalized = true; } })), /sqlite failed/);
  assert.deepEqual(context.cachedState, { original: true });
  assert.equal(finalized, false);
});

test("a slow legacy sidecar returns an explicit warning within the bound and does not block following site edits", async () => {
  const pending = deferred();
  const h = harness({ legacyWriteTimeoutMs: 5, updateLegacyTombstones: async () => pending.promise });
  // Keep a ref'ed timer in this Node-only test; the Electron app itself owns its
  // event loop and the production timeout deliberately does not prevent exit.
  const [removed] = await Promise.all([h.service.handle(7, "delete", "a"), new Promise((resolve) => setTimeout(resolve, 15))]);
  assert.match(removed.syncWarning, /站点已保存/);
  assert.equal(h.current().sites.length, 2);
  const pinned = await h.service.handle(7, "pin", "b");
  assert.equal(pinned.site.pinned, false);
  pending.resolve();
});

const removalSource = mainSource.slice(mainSource.indexOf("async function prepareSiteLibraryRemoval("), mainSource.indexOf("function getSiteLibraryEditService("));
function removalHarness() {
  const makeTab = (id) => {
    const contents = { getURL: () => `https://${id}.example/`, isLoading: () => false, isCurrentlyAudible: () => false };
    return { tabId: `tab-${id}`, currentSiteId: id, workspaceId: "personal", view: { webContents: contents }, formGuardReady: true };
  };
  const a = makeTab("a"), b = makeTab("b"), c = makeTab("c");
  const workspace = { workspaceId: "personal", tabs: new Map([a, b, c].map((tab) => [tab.tabId, tab])), activeTabId: a.tabId };
  const closed = [];
  const context = vm.createContext({
    workspaceBrowserContexts: new Map([["personal", workspace]]),
    allRuntimeTabs: () => [...workspace.tabs.values()], runtimeTabURL: (tab) => tab.view?.webContents.getURL(),
    runtimeTabProtection: async () => ({ protected: false }), liveViewContents: (view) => view?.webContents,
    isAuthenticationUrl: () => false, downloadManager: null,
    closeDetachedWindow() {}, destroySiteView: (tab) => {
      assert.equal(workspace.tabs.has(a.tabId), false);
      assert.equal(workspace.tabs.has(b.tabId), false);
      closed.push(tab.tabId);
    },
    emitWorkspaceBrowserState() {}, scheduleLifecycleEnforcement() {},
    cachedState: { workspaceBrowserStates: { personal: { activeTabId: c.tabId } } }, console, setTimeout, clearTimeout,
  });
  vm.runInContext(removalSource, context);
  return { context, workspace, a, b, c, closed };
}

test("actual main runtime preflight rejects protected or newly changed pages and removes all selected tabs before any native close callback", async () => {
  const h = removalHarness();
  h.context.runtimeTabProtection = async (tab) => ({ protected: tab === h.b, reason: "待发送的表单" });
  await assert.rejects(h.context.prepareSiteLibraryRemoval([{ id: "a" }, { id: "b" }]), /本次未作更改/);
  assert.equal(h.workspace.tabs.size, 3);
  h.context.runtimeTabProtection = async () => ({ protected: false });
  const guard = await h.context.prepareSiteLibraryRemoval([{ id: "a" }, { id: "b" }]);
  h.a.formDirty = true;
  assert.throws(() => guard.assertCurrent(), /关联网页已变化/);
  h.a.formDirty = false;
  const extra = { ...h.a, tabId: "new-a" };
  h.workspace.tabs.set(extra.tabId, extra);
  assert.throws(() => guard.assertCurrent(), /关联网页已变化/);
  h.workspace.tabs.delete(extra.tabId);
  guard.assertCurrent();
  guard.remove();
  assert.deepEqual(h.closed, ["tab-a", "tab-b"]);
  assert.deepEqual([...h.workspace.tabs.keys()], ["tab-c"]);
  assert.equal(h.workspace.activeTabId, "tab-c");
});

test("a never-resolving page protection probe times out with no deletion and releases the shared edit queue", async () => {
  const runtime = removalHarness();
  const timers = new Map();
  let timerId = 0;
  runtime.context.Date = { now: () => 1000 };
  runtime.context.setTimeout = (callback, delay) => { const id = ++timerId; timers.set(id, { callback, delay }); return id; };
  runtime.context.clearTimeout = (id) => timers.delete(id);
  runtime.context.runtimeTabProtection = () => new Promise(() => {});
  const edits = harness({ prepareRemoval: (sites) => runtime.context.prepareSiteLibraryRemoval(sites) });
  const deleting = edits.service.handle(7, "batch", { action: "delete", siteIds: ["a", "b"], workspaceId: "personal" });
  const failed = assert.rejects(deleting, /先处理或关闭无响应网页.*本次未作更改/);
  const queuedPin = edits.service.handle(7, "pin", "c");
  await flush();
  assert.equal(timers.size, 1);
  assert.equal([...timers.values()][0].delay, 8000);
  assert.equal(edits.commits.length, 0);
  [...timers.values()][0].callback();
  await failed;
  assert.equal((await queuedPin).site.pinned, false);
  assert.equal(edits.current().sites.length, 3);
  assert.equal(runtime.workspace.tabs.size, 3);
  assert.equal(runtime.closed.length, 0);
  assert.equal(edits.removals.length, 0);
  assert.equal(edits.commits.length, 1, "only the subsequent pin is committed");
  assert.equal(timers.size, 0);
});

test("page protection shares a total deadline across the batch and a late probe result never continues deletion", async () => {
  const runtime = removalHarness();
  const late = deferred();
  const timers = new Map(), delays = [], probed = [];
  let timerId = 0, time = 0;
  runtime.context.Date = { now: () => time };
  runtime.context.setTimeout = (callback, delay) => { const id = ++timerId; delays.push(delay); timers.set(id, callback); return id; };
  runtime.context.clearTimeout = (id) => timers.delete(id);
  runtime.context.runtimeTabProtection = async (tab) => {
    probed.push(tab.currentSiteId);
    if (tab === runtime.a) { time += 6000; return { protected: false }; }
    return late.promise;
  };
  const pending = runtime.context.prepareSiteLibraryRemoval([{ id: "a" }, { id: "b" }, { id: "c" }]);
  const failed = assert.rejects(pending, /没有及时响应/);
  await flush();
  assert.deepEqual(delays, [8000, 2000]);
  [...timers.values()][0]();
  await failed;
  late.resolve({ protected: false });
  await flush();
  assert.deepEqual(probed, ["a", "b"]);
  assert.equal(runtime.workspace.tabs.size, 3);
  assert.equal(runtime.closed.length, 0);
  assert.equal(timers.size, 0);
  const resolvedLate = removalHarness();
  let lateTime = 0;
  resolvedLate.context.Date = { now: () => lateTime };
  resolvedLate.context.runtimeTabProtection = async () => { lateTime = 9000; return { protected: false }; };
  await assert.rejects(resolvedLate.context.prepareSiteLibraryRemoval([{ id: "a" }]), /没有及时响应/);
  assert.equal(resolvedLate.workspace.tabs.size, 3);
});

test("actual legacy tombstone queue preserves delete then undo ordering without waiting for network sync", async () => {
  const firstWrite = deferred();
  const writes = [];
  const context = vm.createContext({
    googleTombstoneQueue: Promise.resolve(), googleSyncMeta: { tombstones: [] },
    googleSyncQueue: new Promise(() => {}),
    loadGoogleSyncMeta: async () => context.googleSyncMeta,
    saveGoogleSyncMeta: async (patch) => {
      context.googleSyncMeta = { ...context.googleSyncMeta, ...patch };
      writes.push(structuredClone(patch.tombstones));
      if (writes.length === 1) await firstWrite.promise;
      return context.googleSyncMeta;
    },
  });
  const start = mainSource.indexOf("function mutateGoogleTombstones(");
  vm.runInContext(mainSource.slice(start, mainSource.indexOf("function friendlyGoogleSyncError(", start)), context);
  const deletion = context.appendGoogleTombstones("sites", ["a", "b"]);
  const restoration = context.mutateGoogleTombstones((items) => items.filter((item) => item.module !== "sites" || item.id !== "a"));
  await flush();
  assert.equal(writes.length, 1);
  firstWrite.resolve();
  await Promise.all([deletion, restoration]);
  assert.deepEqual(Array.from(context.googleSyncMeta.tombstones, (item) => item.id), ["b"]);
  assert.equal(writes.length, 2);
});
