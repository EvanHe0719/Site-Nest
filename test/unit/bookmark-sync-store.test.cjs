const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { createBookmarkSyncStore, MAX_TRASH } = require("../../electron/bookmarks/sync-store.cjs");

const CLIENT = "unit-chrome-profile", NOW = Date.parse("2026-10-22T00:00:00Z");
function tree() {
  return [
    { id: "0", parentId: null, index: 0, title: "" },
    { id: "1", parentId: "0", index: 0, title: "Bar", folderType: "bookmarks-bar" },
    { id: "2", parentId: "0", index: 1, title: "Other", folderType: "other" },
    { id: "10", parentId: "1", index: 0, title: "Folder" },
    { id: "11", parentId: "10", index: 0, title: "One", url: "https://example.test/same" },
    { id: "12", parentId: "2", index: 0, title: "Two", url: "https://example.test/same" },
    { id: "13", parentId: "1", index: 1, title: "Empty" },
  ];
}
function code(expected) { return error => error.code === expected; }
function fixture(t, filePath = ":memory:") {
  const store = createBookmarkSyncStore(filePath, { now: () => NOW });
  t.after(() => store.close());
  store.connect(CLIENT, "Test profile");
  return store;
}
function initial(t) { const store = fixture(t); store.receive(CLIENT, "Test profile", { nodes: tree() }); return store; }
function queue(store, input) { return store.queue(CLIENT, { revision: store.get(CLIENT).revision, ...input }); }
function receipt(command, status = "applied", overrides = {}) { return { id: randomUUID(), commandId: command.id, status, ...overrides }; }
function replaceNode(nodes, id, patch) { return nodes.map(node => node.id === id ? { ...node, ...patch } : node); }

test("first pairing preserves duplicate URLs, empty folders and old Chrome ordering without producing writes", t => {
  const store = fixture(t);
  assert.equal(store.get("missing"), null);
  const result = store.receive(CLIENT, "Test profile", { nodes: tree() });
  assert.equal(result.command, null);
  const state = store.get(CLIENT);
  assert.equal(state.initialized, true);
  assert.equal(state.nodes.length, 7);
  assert.equal(state.nodes.filter(node => node.url === "https://example.test/same").length, 2);
  assert.equal(state.nodes.find(node => node.id === "13").url, undefined);
  assert.deepEqual(state.pending, []);
  assert.deepEqual(state.trash, []);
  const revision = state.revision;
  store.receive(CLIENT, "Test profile", { nodes: [...tree()].reverse() });
  assert.equal(store.get(CLIENT).revision, revision, "heartbeat/reordered serialized list must not invalidate UI previews");
});

test("invalid snapshots and unknown profiles do not replace a saved tree", t => {
  const store = initial(t), before = store.get(CLIENT);
  assert.throws(() => store.receive("unpaired", "Unknown", { nodes: tree() }), code("BOOKMARK_CLIENT_NOT_FOUND"));
  assert.throws(() => store.receive(CLIENT, "Test", { nodes: [] }), code("BOOKMARK_TREE_LIMIT"));
  const broken = tree(); broken[4].parentId = "missing";
  assert.throws(() => store.receive(CLIENT, "Test", { nodes: broken }), code("BOOKMARK_MISSING_PARENT"));
  assert.deepEqual(store.get(CLIENT), before);
});

test("stale UI revision and repeat edits of a pending node are rejected without optimistic changes", t => {
  const store = initial(t), before = store.get(CLIENT);
  assert.throws(() => store.queue(CLIENT, { revision: before.revision - 1, type: "update", nodeId: "11", title: "Stale" }), code("BOOKMARK_STALE_REVISION"));
  queue(store, { type: "update", nodeId: "11", title: "Queued name" });
  assert.equal(store.get(CLIENT).nodes.find(node => node.id === "11").title, "One");
  assert.throws(() => queue(store, { type: "move", nodeId: "11", parentId: "2" }), code("BOOKMARK_ALREADY_QUEUED"));
  assert.equal(store.get(CLIENT).pending.length, 1);
});

test("durable command and idempotent receipt survive app restart without duplicate writes", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-bookmark-unit-"));
  let store;
  t.after(() => {
    store?.close();
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("qiye-bookmark-unit-"));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const filename = path.join(directory, "bookmarks.db");
  store = createBookmarkSyncStore(filename, { now: () => NOW });
  store.connect(CLIENT, "Test"); store.receive(CLIENT, "Test", { nodes: tree() });
  queue(store, { type: "update", nodeId: "11", title: "Renamed" });
  const first = store.receive(CLIENT, "Test", { nodes: tree() }).command;
  assert.equal(first.type, "update"); store.close();
  store = createBookmarkSyncStore(filename, { now: () => NOW + 1000 });
  assert.equal(store.receive(CLIENT, "Test", { nodes: tree() }).command.id, first.id);
  const acknowledged = receipt(first), changed = replaceNode(tree(), "11", { title: "Renamed" });
  assert.equal(store.receive(CLIENT, "Test", { nodes: changed, receipt: acknowledged }).ackReceiptId, acknowledged.id);
  assert.equal(store.get(CLIENT).pending.length, 0);
  const revision = store.get(CLIENT).revision;
  assert.equal(store.receive(CLIENT, "Test", { nodes: changed, receipt: acknowledged }).ackReceiptId, acknowledged.id);
  assert.equal(store.get(CLIENT).revision, revision);
  assert.throws(() => store.receive(CLIENT, "Test", { nodes: changed, receipt: { ...acknowledged, status: "failed" } }), code("BOOKMARK_RECEIPT_MISMATCH"));
  assert.equal(store.get(CLIENT).pending.length, 0);
});

test("commands are dispatched serially and the next starts only after first receipt", t => {
  const store = initial(t);
  queue(store, { type: "update", nodeId: "11", title: "One updated" });
  queue(store, { type: "update", nodeId: "12", title: "Two updated" });
  const first = store.receive(CLIENT, "Test profile", { nodes: tree() }).command;
  assert.equal(first.nodeId, "11");
  assert.equal(store.receive(CLIENT, "Test profile", { nodes: tree() }).command.id, first.id);
  const result = store.receive(CLIENT, "Test profile", { nodes: replaceNode(tree(), "11", { title: "One updated" }), receipt: receipt(first) });
  assert.equal(result.command.nodeId, "12");
  assert.equal(store.get(CLIENT).pending.length, 1);
});

test("Chrome edit before dispatch becomes a conflict and queue pauses until explicit version checked resolution", t => {
  const store = initial(t);
  queue(store, { type: "update", nodeId: "11", title: "Qiye edit" });
  queue(store, { type: "update", nodeId: "12", title: "Waiting" });
  const changed = replaceNode(tree(), "11", { title: "Chrome edit" });
  assert.equal(store.receive(CLIENT, "Test profile", { nodes: changed }).command, null);
  let state = store.get(CLIENT);
  assert.equal(state.pending[0].state, "conflict");
  assert.throws(() => store.resolve(CLIENT, state.pending[0].id, "retry-qiye", state.revision - 1), code("BOOKMARK_STALE_REVISION"));
  const previousId = state.pending[0].id;
  state = store.resolve(CLIENT, previousId, "retry-qiye", state.revision);
  assert.notEqual(state.pending[0].id, previousId, "explicit replacement is a new operation, not an old receipt replay");
  assert.equal(state.pending[0].expected.title, "Chrome edit");
  assert.equal(store.receive(CLIENT, "Test profile", { nodes: changed }).command.title, "Qiye edit");
});

test("remove captures full subtree and rejects a new Chrome child before it can be deleted", t => {
  const store = initial(t);
  queue(store, { type: "remove", nodeId: "10" });
  assert.equal(store.get(CLIENT).trash[0].nodes.length, 2);
  const changed = [...tree(), { id: "14", parentId: "10", index: 1, title: "New important child", url: "https://example.test/new" }];
  assert.equal(store.receive(CLIENT, "Test profile", { nodes: changed }).command, null);
  const state = store.get(CLIENT);
  assert.equal(state.pending[0].state, "conflict");
  assert.equal(state.trash[0].restorable, false);
  store.resolve(CLIENT, state.pending[0].id, "keep-chrome", state.revision);
  assert.equal(store.get(CLIENT).nodes.length, 8);
  assert.equal(store.get(CLIENT).trash.length, 0, "no deletion happened; reserved backup is released explicitly");
});

test("confirmed remove keeps recoverable subtree and restore uses new Chrome IDs without replaying old IDs", t => {
  const store = initial(t);
  queue(store, { type: "remove", nodeId: "10" });
  const command = store.receive(CLIENT, "Test profile", { nodes: tree() }).command;
  const removed = replaceNode(tree().filter(node => !["10", "11"].includes(node.id)), "13", { index: 0 });
  store.receive(CLIENT, "Test profile", { nodes: removed, receipt: receipt(command) });
  const trash = store.get(CLIENT).trash[0];
  assert.equal(trash.status, "deleted"); assert.equal(trash.restorable, true);
  queue(store, { type: "restore", trashId: trash.id, parentId: "2", index: 1 });
  const restore = store.receive(CLIENT, "Test profile", { nodes: removed }).command;
  assert.equal(restore.parentId, "2"); assert.deepEqual(restore.subtree.map(node => node.id), ["10", "11"]);
  const restored = [...removed,
    { id: "20", parentId: "2", index: 1, title: "Folder" },
    { id: "21", parentId: "20", index: 0, title: "One", url: "https://example.test/same" },
  ];
  store.receive(CLIENT, "Test profile", { nodes: restored, receipt: receipt(restore) });
  const final = store.get(CLIENT);
  assert.equal(final.trash[0].status, "restored"); assert.equal(final.trash[0].restorable, false);
  assert.equal(final.nodes.some(node => ["10", "11"].includes(node.id)), false);
  assert.equal(final.nodes.some(node => node.id === "21"), true);
  assert.throws(() => queue(store, { type: "restore", trashId: trash.id, parentId: "2" }), code("BOOKMARK_TRASH_UNAVAILABLE"));
});

test("restoring after original parent vanished requires a live writable destination", t => {
  const store = initial(t);
  queue(store, { type: "remove", nodeId: "11" });
  const remove = store.receive(CLIENT, "Test profile", { nodes: tree() }).command;
  const after = replaceNode(tree().filter(node => !["10", "11"].includes(node.id)), "13", { index: 0 });
  store.receive(CLIENT, "Test profile", { nodes: after, receipt: receipt(remove) });
  const entry = store.get(CLIENT).trash[0];
  assert.throws(() => queue(store, { type: "restore", trashId: entry.id }), code("BOOKMARK_INVALID_PARENT"));
  assert.equal(queue(store, { type: "restore", trashId: entry.id, parentId: "2" }).pending[0].parentId, "2");
});

test("restoring to the original folder uses the original position when it is still available", t => {
  const store = initial(t);
  queue(store, { type: "remove", nodeId: "10" });
  const remove = store.receive(CLIENT, "Test profile", { nodes: tree() }).command;
  const after = replaceNode(tree().filter(node => !["10", "11"].includes(node.id)), "13", { index: 0 });
  store.receive(CLIENT, "Test profile", { nodes: after, receipt: receipt(remove) });
  const entry = store.get(CLIENT).trash[0];
  const queued = queue(store, { type: "restore", trashId: entry.id });
  assert.equal(queued.pending[0].parentId, "1");
  assert.equal(queued.pending[0].index, 0);
});

test("uncertain create cannot blindly retry and selecting Chrome preserves already-created bookmark", t => {
  const store = initial(t);
  queue(store, { type: "create", parentId: "2", title: "New bookmark", url: "https://example.test/new" });
  const command = store.receive(CLIENT, "Test profile", { nodes: tree() }).command;
  const changed = [...tree(), { id: "22", parentId: "2", index: 1, title: "New bookmark", url: "https://example.test/new" }];
  store.receive(CLIENT, "Test profile", { nodes: changed, receipt: receipt(command, "uncertain", { code: "INTERRUPTED" }) });
  const state = store.get(CLIENT);
  assert.throws(() => store.resolve(CLIENT, command.id, "retry-qiye", state.revision), code("BOOKMARK_UNCERTAIN_CREATE"));
  const resolved = store.resolve(CLIENT, command.id, "keep-chrome", state.revision);
  assert.equal(resolved.nodes.find(node => node.id === "22").title, "New bookmark");
  assert.equal(resolved.pending.length, 0);
});

test("explicit disconnect blocks mutations and snapshots but keeps data and unsent queue for reconnect", t => {
  const store = initial(t);
  const queued = queue(store, { type: "update", nodeId: "11", title: "Offline edit" });
  assert.equal(queued.connected, true, "Chrome need not be online to queue edits");
  const disconnected = store.disconnect(CLIENT);
  assert.equal(disconnected.connected, false);
  assert.equal(disconnected.nodes.length, 7);
  assert.equal(disconnected.pending.length, 1);
  assert.throws(() => queue(store, { type: "update", nodeId: "12", title: "Disallowed" }), code("BOOKMARK_DISCONNECTED"));
  assert.throws(() => store.receive(CLIENT, "Test", { nodes: tree() }), code("BOOKMARK_DISCONNECTED"));
  store.connect(CLIENT, "Reconnected");
  assert.equal(store.receive(CLIENT, "Reconnected", { nodes: tree() }).command.id, queued.pending[0].id);
  assert.equal(store.get(CLIENT).nodes.length, 7);
});

test("receipt for unrelated command cannot consume pending work or replace actual tree", t => {
  const store = initial(t);
  queue(store, { type: "update", nodeId: "11", title: "Queued" });
  const before = store.get(CLIENT), changed = replaceNode(tree(), "11", { title: "Wrong update" });
  assert.throws(() => store.receive(CLIENT, "Test", { nodes: changed, receipt: { id: randomUUID(), commandId: randomUUID(), status: "applied" } }), code("BOOKMARK_UNEXPECTED_RECEIPT"));
  assert.deepEqual(store.get(CLIENT), before);
});

test("trash reaching its bounded limit refuses a new delete instead of dropping recovery records", t => {
  const store = initial(t);
  const persisted = JSON.parse(store.db.prepare("SELECT payload_json FROM qiye_bookmark_clients WHERE client_id=?").get(CLIENT).payload_json);
  persisted.trash = Array.from({ length: MAX_TRASH }, (_, index) => ({ id: `archive-${index}`, status: "deleted", restorable: true, nodes: [tree()[4]], title: "Kept backup" }));
  store.db.prepare("UPDATE qiye_bookmark_clients SET payload_json=? WHERE client_id=?").run(JSON.stringify(persisted), CLIENT);
  const before = store.get(CLIENT);
  assert.throws(() => queue(store, { type: "remove", nodeId: "12" }), code("BOOKMARK_TRASH_FULL"));
  assert.deepEqual(store.get(CLIENT), before);
});

test("explicit purge frees local recovery capacity without changing Chrome tree and protects pending backups", t => {
  const store = initial(t);
  queue(store, { type: "remove", nodeId: "11" });
  let state = store.get(CLIENT), entry = state.trash[0];
  assert.throws(() => store.purgeTrash(CLIENT, entry.id, state.revision), code("BOOKMARK_TRASH_IN_USE"));
  const command = store.receive(CLIENT, "Test profile", { nodes: tree() }).command;
  const removed = tree().filter(node => node.id !== "11");
  store.receive(CLIENT, "Test profile", { nodes: removed, receipt: receipt(command) });
  state = store.get(CLIENT); entry = state.trash[0];
  assert.throws(() => store.purgeTrash(CLIENT, entry.id, state.revision - 1), code("BOOKMARK_STALE_REVISION"));
  const result = store.purgeTrash(CLIENT, entry.id, state.revision);
  assert.equal(result.trash.length, 0);
  assert.deepEqual(result.nodes, state.nodes);
  assert.deepEqual(result.pending, []);
  assert.equal(store.receive(CLIENT, "Test profile", { nodes: removed }).command, null);
});

test("a restore with uncertain partial creation keeps its backup and cannot be purged or blindly repeated", t => {
  const store = initial(t);
  queue(store, { type: "remove", nodeId: "10" });
  const remove = store.receive(CLIENT, "Test profile", { nodes: tree() }).command;
  const removed = replaceNode(tree().filter(node => !["10", "11"].includes(node.id)), "13", { index: 0 });
  store.receive(CLIENT, "Test profile", { nodes: removed, receipt: receipt(remove) });
  const archiveId = store.get(CLIENT).trash[0].id;
  queue(store, { type: "restore", trashId: archiveId, parentId: "2" });
  const restore = store.receive(CLIENT, "Test profile", { nodes: removed }).command;
  const partial = [...removed, { id: "20", parentId: "2", index: 1, title: "Folder" }];
  store.receive(CLIENT, "Test profile", { nodes: partial, receipt: receipt(restore, "uncertain", { code: "INTERRUPTED" }) });
  let state = store.get(CLIENT);
  assert.throws(() => store.resolve(CLIENT, restore.id, "retry-qiye", state.revision), code("BOOKMARK_UNCERTAIN_CREATE"));
  assert.throws(() => store.purgeTrash(CLIENT, archiveId, state.revision), code("BOOKMARK_TRASH_IN_USE"));
  state = store.resolve(CLIENT, restore.id, "keep-chrome", state.revision);
  assert.equal(state.trash[0].status, "uncertain");
  assert.throws(() => store.purgeTrash(CLIENT, archiveId, state.revision), code("BOOKMARK_TRASH_IN_USE"));
  assert.throws(() => queue(store, { type: "restore", trashId: archiveId, parentId: "2" }), code("BOOKMARK_TRASH_UNAVAILABLE"));
});

test("commands cannot target children or create destinations already queued for subtree deletion", t => {
  const store = initial(t);
  queue(store, { type: "remove", nodeId: "10" });
  assert.throws(() => queue(store, { type: "update", nodeId: "11", title: "Too late" }), code("BOOKMARK_ALREADY_QUEUED"));
  assert.throws(() => queue(store, { type: "create", parentId: "10", title: "Too late" }), code("BOOKMARK_ALREADY_QUEUED"));
  assert.equal(store.get(CLIENT).pending.length, 1);
});

test("connection cap counts current authorizations while retaining disconnected profile data", t => {
  const store = initial(t);
  for (let index = 1; index < 8; index++) store.connect(`profile-${index}`, `Profile ${index}`);
  assert.throws(() => store.connect("profile-new", "New"), code("BOOKMARK_CLIENT_LIMIT"));
  const previous = store.disconnect(CLIENT);
  store.connect("profile-new", "New");
  assert.equal(store.list().filter(item => item.connected).length, 8);
  assert.deepEqual(store.get(CLIENT).nodes, previous.nodes);
  assert.throws(() => store.connect(CLIENT, "Reconnected"), code("BOOKMARK_CLIENT_LIMIT"));
  store.disconnect("profile-new");
  assert.equal(store.connect(CLIENT, "Reconnected").nodes.length, 7);
});
