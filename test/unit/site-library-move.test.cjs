const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createInitialState, moveSiteToPositionInState, moveSiteInState, migrateState, setWorkspaceBrowserTabsInState,
} = require("../../electron/state-model.cjs");
const { planSiteGroupOpen, requireSiteLibraryMainFrame } = require("../../electron/sites/group-open.cjs");
const { buildSyncEntities, applyEntityOperationToState } = require("../../electron/sync/entity-adapters.cjs");

const NOW = "2026-10-01T01:00:00.000Z";
const LATER = "2026-10-01T02:00:00.000Z";
function fixture() {
  const sites = ["a", "b", "c", "d", "e", "work", "external"].map((id, order) => ({
    id, name: id, url: `https://${id}.example/`, workspaceId: id === "work" ? "work" : "personal",
    order, pinned: id !== "d", browserProfileId: "default", openMode: id === "external" ? "external" : "internal",
  }));
  const state = createInitialState({ defaultSites: sites, now: NOW });
  state.uiSettings.siteLibrary = {
    groups: [{ id: "first", name: "一组" }, { id: "second", name: "二组" }],
    assignments: { a: "first", b: "first", c: "first", d: "first", e: "second", work: "first", external: "first" },
    collapsed: ["second"], view: "list",
  };
  return setWorkspaceBrowserTabsInState(state, "personal", {
    tabs: [{ tabId: "reading", siteId: "a", url: "https://a.example/article", homeURL: "https://a.example/", browserProfileId: "default" }], activeTabId: "reading",
  }, { now: NOW }).state;
}
function move(state, patch = {}) {
  return moveSiteToPositionInState(state, { workspaceId: "personal", siteId: "c", targetGroupId: "first", beforeSiteId: "a", ...patch }, { now: LATER });
}
function ids(state, groupId = "first") {
  return planSiteGroupOpen(state, { workspaceId: "personal", groupId }).sites.map((site) => site.id);
}

test("site drag atomically reorders and survives migration without changing page identity or history", () => {
  const state = fixture(), original = structuredClone(state);
  const { state: next, site, moved } = move(state);
  assert.equal(moved, true);
  assert.deepEqual(ids(next), ["c", "a", "b", "d"]);
  assert.deepEqual(ids(migrateState(next, { now: LATER }).state), ["c", "a", "b", "d"]);
  assert.deepEqual(next.workspaceBrowserStates, state.workspaceBrowserStates);
  assert.deepEqual(next.browserProfiles, state.browserProfiles);
  assert.deepEqual(next.recentlyClosedTabs, state.recentlyClosedTabs);
  assert.equal(site.pinned, true);
  assert.deepEqual(state, original);
  for (const before of state.sites) {
    const after = next.sites.find((item) => item.id === before.id);
    assert.deepEqual({ ...after, order: before.order, updatedAt: before.updatedAt }, before);
    if (after.order !== before.order) assert.equal(after.updatedAt, LATER);
  }
});

test("drop into group and ungrouped appends within pinned lane without touching other workspace", () => {
  const state = fixture();
  const next = move(state, { siteId: "e", beforeSiteId: undefined }).state;
  assert.deepEqual(ids(next), ["a", "b", "c", "e", "d"]);
  assert.equal(next.uiSettings.siteLibrary.assignments.e, "first");
  assert.deepEqual(next.uiSettings.siteLibrary.collapsed, ["second"]);
  assert.deepEqual(next.sites.find((site) => site.id === "work"), state.sites.find((site) => site.id === "work"));
  const ungrouped = move(next, { siteId: "e", targetGroupId: "ungrouped", beforeSiteId: undefined }).state;
  assert.deepEqual(ids(ungrouped, "ungrouped"), ["e"]);
  assert.equal(Object.hasOwn(ungrouped.uiSettings.siteLibrary.assignments, "e"), false);
  const noChange = move(ungrouped, { siteId: "e", targetGroupId: null, beforeSiteId: undefined });
  assert.equal(noChange.moved, false);
  assert.equal(noChange.state.updatedAt, ungrouped.updatedAt);
});

test("site drag rejects stale cross-group, cross-space, pin-lane and nonadjacent anchors atomically", () => {
  const state = fixture(), original = structuredClone(state);
  for (const patch of [
    { siteId: "missing" }, { workspaceId: "missing" }, { workspaceId: "work" },
    { targetGroupId: "missing" }, { beforeSiteId: "missing" }, { beforeSiteId: "work" },
    { beforeSiteId: "e" }, { beforeSiteId: "d" }, { beforeSiteId: "c" },
    { beforeSiteId: "a", afterSiteId: "b" }, { beforeSiteId: "b", afterSiteId: "b" },
  ]) {
    assert.throws(() => move(state, patch));
    assert.deepEqual(state, original);
  }
  assert.throws(() => moveSiteToPositionInState(state, { siteId: "a", workspaceId: "personal" }), /目标分组/);
  const next = move(state, { beforeSiteId: "b", afterSiteId: "a" }).state;
  assert.deepEqual(ids(next), ["a", "c", "b", "d"]);
});

test("unchanged placement is a no-op and after-anchor supports forward and backward moves", () => {
  const state = fixture();
  assert.equal(move(state, { siteId: "a", beforeSiteId: "b" }).moved, false);
  const forward = move(state, { siteId: "a", beforeSiteId: undefined, afterSiteId: "c" }).state;
  assert.deepEqual(ids(forward), ["b", "c", "a", "d"]);
  const backward = move(forward, { siteId: "a", beforeSiteId: "b" }).state;
  assert.deepEqual(ids(backward), ["a", "b", "c", "d"]);
});

test("keyboard menu arrows skip other groups and pin lanes and stop at visible lane boundaries", () => {
  const state = fixture();
  // Interleave another group's site and an unpinned site in the global order.
  state.sites.find((site) => site.id === "e").order = 0.5;
  state.sites.find((site) => site.id === "d").order = 1.5;
  const next = moveSiteInState(state, { id: "b", direction: -1 }, { now: LATER }).state;
  assert.deepEqual(ids(next), ["b", "a", "c", "d"]);
  assert.equal(moveSiteInState(next, { id: "b", direction: -1 }).moved, false);
  assert.equal(moveSiteInState(next, { id: "d", direction: -1 }).moved, false);
  assert.equal(moveSiteInState(next, { id: "e", direction: 1 }).moved, false);
  assert.equal(next.sites.find((site) => site.id === "d").pinned, false);
  assert.equal(next.uiSettings.siteLibrary.assignments.e, "second");
});

test("drag order and group assignment both travel through sync entity adapters", () => {
  const next = move(fixture(), { siteId: "e", beforeSiteId: "a" }).state;
  let remote = fixture();
  for (const [key, entity] of buildSyncEntities(next)) {
    if (key.startsWith("site:") || key === "applicationSetting:shared") {
      remote = applyEntityOperationToState(remote, { ...entity, operation: "upsert" });
    }
  }
  assert.deepEqual(ids(remote), ["e", "a", "b", "c", "d"]);
  assert.equal(remote.uiSettings.siteLibrary.assignments.e, "first");
});

test("group plan reads persisted membership and workspace, reports external, rejects removed groups", () => {
  const state = fixture(), original = structuredClone(state);
  const plan = planSiteGroupOpen(state, { workspaceId: "personal", groupId: "first", siteIds: ["work"] });
  assert.deepEqual(plan.sites.map((site) => site.id), ["a", "b", "c", "d"]);
  assert.deepEqual(plan.skipped, [{ siteId: "external", name: "external", reason: "external" }]);
  assert.deepEqual(planSiteGroupOpen(state, { workspaceId: "work", groupId: "first" }).sites.map((site) => site.id), ["work"]);
  assert.throws(() => planSiteGroupOpen(state, { workspaceId: "personal", groupId: "all" }));
  assert.throws(() => planSiteGroupOpen(state, { workspaceId: "missing", groupId: "first" }));
  assert.throws(() => planSiteGroupOpen(state, { groupId: "first" }));
  assert.deepEqual(state, original);
});

test("site and restore handlers require existing main-window frame, never a page or iframe", () => {
  const mainFrame = {}, sender = { mainFrame };
  const mainWindow = { isDestroyed: () => false, webContents: sender };
  assert.doesNotThrow(() => requireSiteLibraryMainFrame({ sender, senderFrame: mainFrame }, mainWindow));
  for (const event of [{ sender }, { sender, senderFrame: {} }, { sender: { mainFrame }, senderFrame: mainFrame }, null]) {
    assert.throws(() => requireSiteLibraryMainFrame(event, mainWindow));
  }
  assert.throws(() => requireSiteLibraryMainFrame({ sender, senderFrame: mainFrame }, null));
  assert.throws(() => requireSiteLibraryMainFrame({ sender, senderFrame: mainFrame }, { ...mainWindow, isDestroyed: () => true }));
});
