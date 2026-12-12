const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  applySiteBulkEdit, createSiteLibraryEditHistory, MAX_BULK_SITES, UNDO_TTL_MS,
} = require("../../electron/sites/library-edit-history.cjs");
const {
  createInitialState, setWorkspaceBrowserTabsInState, moveSiteInState, moveSiteToPositionInState, setSitePinnedInState,
} = require("../../electron/state-model.cjs");
const { RecordSyncStore } = require("../../electron/sync/record-sync-store.cjs");

const BEFORE = "2026-10-03T00:00:00.000Z";
const EDITED = "2026-10-03T00:01:00.000Z";
const UNDONE = "2026-10-03T00:02:00.000Z";
const OWNER = 42;
const siteById = (state, id) => state.sites.find((site) => site.id === id);
const groupOf = (state, id) => state.uiSettings.siteLibrary.assignments[id] || "";
function fixture() {
  const sites = ["a", "b", "c", "d", "e", "f", "builtin", "work"].map((id, order) => ({
    id, name: id, url: `https://${id}.example/`, source: id === "builtin" ? "built-in" : "custom",
    workspaceId: id === "work" ? "work" : "personal", order, pinned: !["d", "f"].includes(id), browserProfileId: "default",
  }));
  let state = createInitialState({ defaultSites: sites, now: BEFORE });
  state.uiSettings.siteLibrary = {
    groups: [{ id: "one", name: "学习" }, { id: "two", name: "工具" }],
    assignments: { a: "one", b: "one", c: "one", d: "one", e: "two", f: "two", work: "one" },
    collapsed: ["two"], view: "list",
  };
  state = setWorkspaceBrowserTabsInState(state, "personal", {
    tabs: ["a", "b", "c"].map((id) => ({ tabId: `tab-${id}`, siteId: id, url: `https://${id}.example/page`, homeURL: `https://${id}.example/`, browserProfileId: "default" })), activeTabId: "tab-a",
  }, { now: BEFORE }).state;
  state = setWorkspaceBrowserTabsInState(state, "work", {
    tabs: [{ tabId: "tab-work", siteId: "work", url: "https://work.example/draft", homeURL: "https://work.example/", browserProfileId: "default" }], activeTabId: "tab-work",
  }, { now: BEFORE }).state;
  siteById(state, "a").tagIds = ["tag-reading"];
  state.recentlyClosedTabs = [{ id: "existing-history", siteId: "a", title: "旧记录" }];
  return state;
}
function batch(state, input) {
  return applySiteBulkEdit(state, { workspaceId: "personal", siteIds: ["a", "b"], ...input }, { now: EDITED });
}
function placements(state, groupId) {
  return state.sites.filter((site) => site.workspaceId === "personal" && groupOf(state, site.id) === groupId)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order).map((site) => site.id);
}
function record(before, after, action = "move", siteIds = ["a", "b"]) {
  const history = createSiteLibraryEditHistory({ now: () => Date.parse(EDITED) });
  const undo = history.record(before, after, { ownerId: OWNER, label: "批量整理站点", action, siteIds });
  return { history, undo, input: { ownerId: OWNER, undoId: undo.undoId } };
}
function libraryValues(state) {
  return state.sites.map(({ id, order, pinned, workspaceId }) => ({ id, order, pinned, workspaceId, groupId: groupOf(state, id) }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

test("bulk move validates a complete selection and appends each lane in original order without moving existing group members", () => {
  const state = fixture(), original = structuredClone(state);
  const result = batch(state, { action: "move", siteIds: ["d", "b", "e", "a"], targetGroupId: "two" });
  assert.equal(result.changed, true);
  assert.deepEqual(placements(result.state, "two"), ["e", "a", "b", "f", "d"]);
  assert.deepEqual(placements(result.state, "one"), ["c"]);
  assert.equal(siteById(result.state, "d").pinned, false);
  assert.equal(siteById(result.state, "a").pinned, true);
  assert.deepEqual(result.state.workspaceBrowserStates, state.workspaceBrowserStates);
  assert.deepEqual(result.state.browserProfiles, state.browserProfiles);
  assert.deepEqual(siteById(result.state, "work"), siteById(state, "work"));
  assert.deepEqual(result.state.recentlyClosedTabs, state.recentlyClosedTabs);
  assert.deepEqual(state, original);
  const ungrouped = batch(result.state, { action: "move", siteIds: ["b", "a"], targetGroupId: null });
  assert.deepEqual(placements(ungrouped.state, ""), ["builtin", "a", "b"]);
  assert.equal(Object.hasOwn(ungrouped.state.uiSettings.siteLibrary.assignments, "a"), false);
});

test("invalid, stale, cross-space and protected built-in batches reject entirely and retain original state", () => {
  const state = fixture(), original = structuredClone(state);
  const invalid = [
    { siteIds: [] }, { siteIds: ["a", "missing"] }, { siteIds: ["a", "a"] },
    { siteIds: ["a", "work"] }, { siteIds: ["a", 0] }, { siteIds: ["x".repeat(201)] },
    { siteIds: Array.from({ length: MAX_BULK_SITES + 1 }, (_, i) => String(i)) },
    { workspaceId: "missing" }, { action: "untrusted" }, { targetGroupId: "missing" },
    { targetGroupId: { id: "two" } }, { action: "pin", pinned: "false" },
    { action: "delete", siteIds: ["a", "builtin"] },
  ];
  for (const input of invalid) {
    assert.throws(() => batch(state, { action: "move", targetGroupId: "two", ...input }));
    assert.deepEqual(state, original);
  }
  assert.throws(() => batch(state, { action: "move" }), /目标分组/);
  assert.throws(() => batch(state, { action: "delete", siteIds: ["a", "builtin"] }), (error) => {
    assert.equal(error.code, "BUILT_IN_SITE_DELETE");
    assert.deepEqual(error.details.blockedSiteIds, ["builtin"]);
    return true;
  });
});

test("bulk pin and unpin keep group placement and avoid writes for an unchanged operation", () => {
  const state = fixture();
  assert.equal(batch(state, { action: "pin", pinned: true }).changed, false);
  assert.equal(batch(state, { action: "move", targetGroupId: "one" }).changed, false);
  const result = batch(state, { action: "pin", siteIds: ["a", "d", "builtin"], pinned: false });
  assert.equal(result.changed, true);
  assert.equal(siteById(result.state, "builtin").pinned, false);
  assert.equal(siteById(result.state, "d").updatedAt, siteById(state, "d").updatedAt);
  assert.deepEqual(result.state.uiSettings, state.uiSettings);
  assert.deepEqual(result.state.workspaceBrowserStates, state.workspaceBrowserStates);
  assert.deepEqual(result.state.sites.map((site) => site.order), state.sites.map((site) => site.order));
});

test("batch delete removes only selected site records, assignments and their saved tabs while keeping identities and other records", () => {
  const state = fixture(), original = structuredClone(state);
  const result = batch(state, { action: "delete" });
  assert.equal(result.changed, true);
  assert.deepEqual(result.deletedSites, [siteById(state, "a"), siteById(state, "b")]);
  assert.deepEqual(result.state.workspaceBrowserStates.personal.tabs.map((tab) => tab.tabId), ["tab-c"]);
  assert.equal(result.state.workspaceBrowserStates.personal.activeTabId, "tab-c");
  assert.deepEqual(result.state.workspaceBrowserStates.work, state.workspaceBrowserStates.work);
  assert.equal(Object.hasOwn(result.state.uiSettings.siteLibrary.assignments, "a"), false);
  assert.deepEqual(result.state.browserProfiles, state.browserProfiles);
  assert.deepEqual(result.state.recentlyClosedTabs, state.recentlyClosedTabs);
  assert.deepEqual(state, original);
});

test("delete undo restores original IDs, tags and groups, never revives tabs or rolls back later settings and conversation data", () => {
  const state = fixture(), removed = batch(state, { action: "delete" }).state;
  const { history, input } = record(state, removed, "delete");
  const live = structuredClone(removed);
  live.uiSettings.sidebarWidth = 333;
  live.uiSettings.siteLibrary.groups.find((group) => group.id === "one").name = "重命名的分组";
  live.companionConversations = [{ id: "new-conversation", messages: [{ text: "保留新消息" }] }];
  live.workspaceBrowserStates.work.tabs[0].title = "尚未保存的工作页";
  siteById(live, "c").description = "后续修改的描述";
  const beforeUndo = structuredClone(live);
  const undone = history.prepareUndo(live, input, { now: UNDONE });
  assert.deepEqual(libraryValues(undone.state), libraryValues(state));
  assert.deepEqual(undone.restoredSiteIds, ["a", "b"]);
  assert.deepEqual(siteById(undone.state, "a"), { ...siteById(state, "a"), updatedAt: UNDONE });
  assert.equal(siteById(undone.state, "c").description, "后续修改的描述");
  assert.deepEqual(undone.state.workspaceBrowserStates, live.workspaceBrowserStates);
  assert.deepEqual(undone.state.browserProfiles, live.browserProfiles);
  assert.deepEqual(undone.state.companionConversations, live.companionConversations);
  assert.equal(undone.state.uiSettings.sidebarWidth, 333);
  assert.equal(undone.state.uiSettings.siteLibrary.groups[0].name, "重命名的分组");
  assert.deepEqual(live, beforeUndo);
  history.commitUndo(undone.undoId, OWNER);
  assert.equal(history.peek(OWNER), null);
});

test("both existing drag and keyboard sort operations can be undone without overwriting new site metadata or browsing activity", () => {
  for (const edit of [
    (state) => moveSiteToPositionInState(state, { workspaceId: "personal", siteId: "b", targetGroupId: "two", beforeSiteId: "e" }, { now: EDITED }),
    (state) => moveSiteInState(state, { id: "b", direction: -1 }, { now: EDITED }),
  ]) {
    const state = fixture(), edited = edit(state).state;
    const { history, input } = record(state, edited, "move", ["b"]);
    const live = structuredClone(edited);
    siteById(live, "b").name = "新的站点名称";
    siteById(live, "b").lastOpenedAt = UNDONE;
    siteById(live, "work").order = 88;
    live.uiSettings.siteLibrary.assignments.work = "two";
    live.uiSettings.siteLibrary.view = "grid";
    const undone = history.prepareUndo(live, input, { now: UNDONE }).state;
    assert.deepEqual(libraryValues(undone).filter((site) => site.workspaceId === "personal"), libraryValues(state).filter((site) => site.workspaceId === "personal"));
    assert.equal(siteById(undone, "b").name, "新的站点名称");
    assert.equal(siteById(undone, "b").lastOpenedAt, UNDONE);
    assert.deepEqual(siteById(undone, "work"), siteById(live, "work"));
    assert.equal(groupOf(undone, "work"), "two");
    assert.equal(undone.uiSettings.siteLibrary.view, "grid");
  }
});

test("pin undo patches only the owned pin field, preserving independent group and metadata changes", () => {
  const state = fixture(), edited = setSitePinnedInState(state, "a", false, { now: EDITED }).state;
  const { history, input } = record(state, edited, "pin", ["a"]);
  const live = structuredClone(edited);
  live.uiSettings.siteLibrary.assignments.a = "two";
  siteById(live, "a").description = "later edit";
  siteById(live, "b").pinned = false;
  const undone = history.prepareUndo(live, input).state;
  assert.equal(siteById(undone, "a").pinned, true);
  assert.equal(siteById(undone, "a").description, "later edit");
  assert.equal(groupOf(undone, "a"), "two");
  assert.equal(siteById(undone, "b").pinned, false);
  live.uiSettings.siteLibrary.groups = live.uiSettings.siteLibrary.groups.filter((group) => group.id !== "one");
  assert.equal(siteById(history.prepareUndo(live, input).state, "a").pinned, true);
});

test("a single-site group assignment can be undone independently while retaining unrelated group assignments", () => {
  const state = fixture(), edited = structuredClone(state);
  edited.uiSettings.siteLibrary.assignments.a = "two";
  const { history, input } = record(state, edited, "assign", ["a"]);
  const live = structuredClone(edited);
  live.uiSettings.siteLibrary.assignments.c = "two";
  const undone = history.prepareUndo(live, input).state;
  assert.equal(groupOf(undone, "a"), "one");
  assert.equal(groupOf(undone, "c"), "two");
  assert.deepEqual(undone.sites.map((site) => site.order), live.sites.map((site) => site.order));
  live.uiSettings.siteLibrary.assignments.a = "";
  assert.throws(() => history.prepareUndo(live, input), { code: "SITE_UNDO_CONFLICT" });
});

test("undo rejects later ordering, assignment, deletion and pinned-state conflicts without changing current data", () => {
  const state = fixture(), edited = batch(state, { action: "move", targetGroupId: "two" }).state;
  for (const later of [
    (live) => { siteById(live, "e").order += 10; },
    (live) => { live.uiSettings.siteLibrary.assignments.a = "one"; },
    (live) => { live.sites = live.sites.filter((site) => site.id !== "c"); },
    (live) => { siteById(live, "a").workspaceId = "work"; },
    (live) => { siteById(live, "c").pinned = false; },
    (live) => { live.uiSettings.siteLibrary.groups = live.uiSettings.siteLibrary.groups.filter((group) => group.id !== "one"); },
    (live) => { live.sites.push({ ...siteById(live, "a"), id: "new", url: "https://new.example/", order: 99 }); },
  ]) {
    const { history, input } = record(state, edited);
    const live = structuredClone(edited);
    later(live);
    const beforeUndo = structuredClone(live);
    assert.throws(() => history.prepareUndo(live, input), { code: "SITE_UNDO_CONFLICT" });
    assert.deepEqual(live, beforeUndo);
    assert.notEqual(history.peek(OWNER), null);
  }
  const pinned = batch(state, { action: "pin", pinned: false }).state;
  const { history, input } = record(state, pinned, "pin");
  siteById(pinned, "a").pinned = true;
  assert.throws(() => history.prepareUndo(pinned, input), { code: "SITE_UNDO_CONFLICT" });
});

test("delete undo rejects missing identity, workspace and duplicate site destinations, never silently recreates them", () => {
  const state = fixture(), removed = batch(state, { action: "delete" }).state;
  for (const later of [
    (live) => { live.browserProfiles = live.browserProfiles.filter((profile) => profile.id !== "default"); },
    (live) => { live.workspaces = live.workspaces.filter((workspace) => workspace.id !== "personal"); },
    (live) => { siteById(live, "c").url = siteById(state, "a").url; },
    (live) => { live.sites.push(structuredClone(siteById(state, "a"))); },
  ]) {
    const { history, input } = record(state, removed, "delete");
    const live = structuredClone(removed);
    later(live);
    assert.throws(() => history.prepareUndo(live, input), { code: "SITE_UNDO_CONFLICT" });
  }
});

test("undo is owner-scoped, opaque, expires after five minutes and only the latest successful edit remains", () => {
  let time = Date.parse(EDITED);
  const history = createSiteLibraryEditHistory({ now: () => time });
  const state = fixture(), first = batch(state, { action: "pin", pinned: false }).state;
  const undo = history.record(state, first, { ownerId: OWNER, action: "pin", label: "取消置顶", siteIds: ["a", "b"] });
  assert.match(undo.undoId, /^[0-9a-f-]{36}$/);
  assert.equal(Date.parse(undo.expiresAt), time + UNDO_TTL_MS);
  assert.equal(history.peek(OWNER + 1), null);
  assert.deepEqual(Object.keys(undo).sort(), ["action", "count", "expiresAt", "label", "undoId"]);
  assert.throws(() => history.prepareUndo(first, { ownerId: OWNER + 1, undoId: undo.undoId }), { code: "SITE_UNDO_UNAVAILABLE" });
  assert.throws(() => history.prepareUndo(first, { ownerId: OWNER, undoId: "invented" }), { code: "SITE_UNDO_UNAVAILABLE" });
  assert.throws(() => history.peek("42"), { code: "SITE_UNDO_OWNER" });
  assert.deepEqual(history.record(first, first, { ownerId: OWNER, label: "noop" }), undo);
  const second = batch(first, { action: "move", targetGroupId: "two" }).state;
  const latest = history.record(first, second, { ownerId: OWNER, action: "move", siteIds: ["a", "b"] });
  assert.notEqual(latest.undoId, undo.undoId);
  assert.throws(() => history.prepareUndo(second, { ownerId: OWNER, undoId: undo.undoId }), { code: "SITE_UNDO_UNAVAILABLE" });
  time += UNDO_TTL_MS;
  assert.equal(history.peek(OWNER), null);
  assert.throws(() => history.prepareUndo(second, { ownerId: OWNER, undoId: latest.undoId }), { code: "SITE_UNDO_UNAVAILABLE" });
});

test("preparing undo never consumes it, allowing a failed persistence attempt to retry; commit consumes once across expiry", () => {
  let time = Date.parse(EDITED);
  const state = fixture(), after = batch(state, { action: "delete" }).state;
  const history = createSiteLibraryEditHistory({ now: () => time, ttlMs: 1000 });
  const undo = history.record(state, after, { ownerId: OWNER, action: "delete", siteIds: ["a", "b"] });
  const input = { ownerId: OWNER, undoId: undo.undoId };
  const first = history.prepareUndo(after, input);
  const retry = history.prepareUndo(after, input);
  assert.deepEqual(first.state, retry.state);
  assert.deepEqual(history.peek(OWNER), undo);
  time += 1001;
  history.commitUndo(first.undoId, OWNER);
  assert.equal(history.peek(OWNER), null);
  assert.throws(() => history.commitUndo(first.undoId, OWNER), { code: "SITE_UNDO_UNAVAILABLE" });
});

test("SQLite batch and undo persist atomically, remove tombstones on restore and keep history local", () => {
  const temporaryRoot = path.resolve(os.tmpdir());
  const directory = fs.mkdtempSync(path.join(temporaryRoot, "qiye-site-edit-history-"));
  const store = new RecordSyncStore(path.join(directory, "site-nest.db"), { deviceName: "isolated-unit", schemaVersion: 20 });
  try {
    const state = fixture(), deleted = batch(state, { action: "delete" }).state;
    store.initialize(state);
    store.commitState(deleted);
    assert.deepEqual(store.readState().sites, deleted.sites);
    assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM sync_tombstones WHERE entity_type='site' AND entity_id IN ('a', 'b')").get().count, 2);
    const { history, input } = record(state, deleted, "delete");
    const candidate = history.prepareUndo(store.readState(), input, { now: UNDONE });
    const beforeOutbox = store.pendingOperations();
    assert.throws(() => store.commitState(candidate.state, { beforeCommit: () => { throw new Error("simulated storage failure"); } }), /simulated storage failure/);
    assert.deepEqual(store.readState().sites, deleted.sites);
    assert.deepEqual(store.pendingOperations(), beforeOutbox);
    assert.notEqual(history.peek(OWNER), null);
    const retry = history.prepareUndo(store.readState(), input, { now: UNDONE });
    store.commitState(retry.state);
    history.commitUndo(retry.undoId, OWNER);
    assert.deepEqual(libraryValues(store.readState()), libraryValues(state));
    assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM sync_tombstones WHERE entity_type='site' AND entity_id IN ('a', 'b')").get().count, 0);
    assert.equal(JSON.stringify(store.readState()).includes(input.undoId), false);
    assert.equal(JSON.stringify(store.pendingOperations()).includes(input.undoId), false);
    const latestA = store.pendingOperations().filter((item) => item.entityType === "site" && item.entityId === "a").at(-1);
    assert.notEqual(latestA.operation, "delete");
    assert.equal(latestA.payload.id, "a");
    assert.deepEqual(store.readState().workspaceBrowserStates, deleted.workspaceBrowserStates);
  } finally {
    store.close();
    assert.equal(path.dirname(path.resolve(directory)), temporaryRoot);
    assert.ok(path.basename(directory).startsWith("qiye-site-edit-history-"));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
