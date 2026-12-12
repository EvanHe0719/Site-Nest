const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { createBridge, flattenTree, validateCommand, STORE_KEY } = require("../../assets/chrome-bookmark-bridge/background.js");
const manifest = require("../../assets/chrome-bookmark-bridge/manifest.json");
const { createBookmarkSyncStore } = require("../../electron/bookmarks/sync-store.cjs");
const copy = (value) => structuredClone(value);
const TOKEN = "isolated-fixture-token-01234567890123456789";

function initialNodes() {
  return [
    { id: "root-7", parentId: null, index: 0, title: "" },
    { id: "bar-42", parentId: "root-7", index: 0, title: "书签栏", folderType: "bookmarks-bar", syncing: true },
    { id: "other-8", parentId: "root-7", index: 1, title: "其他书签", folderType: "other", syncing: false },
    { id: "folder-A", parentId: "bar-42", index: 0, title: "工作" },
    { id: "one", parentId: "folder-A", index: 0, title: "原始页面", url: "https://example.com/one" },
    { id: "two", parentId: "folder-A", index: 1, title: "同网址另一项", url: "https://example.com/one" },
    { id: "managed", parentId: "other-8", index: 0, title: "企业资料", unmodifiable: "managed" },
    { id: "managed-one", parentId: "managed", index: 0, title: "企业页", url: "https://example.com/managed", unmodifiable: "managed" },
  ];
}

function fixture(options = {}) {
  let nodes = copy(options.nodes || initialNodes()), saved = { [STORE_KEY]: { clientId: "fixture-client", token: TOKEN, ...(options.state || {}) } };
  let id = 0, calls = 0, offline = false, failAfterMutation = false, requestsHeld = null, afterInflight;
  const timers = new Map(), mutations = [], requests = [], commands = [], accessLevels = [], alarms = new Map();
  const event = () => { const listeners = []; return { addListener: (fn) => listeners.push(fn), fire: (...args) => listeners.forEach((fn) => fn(...args)) }; };
  const byId = (nodeId) => nodes.find((item) => item.id === nodeId);
  const children = (parentId) => nodes.filter((node) => node.parentId === parentId).sort((a, b) => a.index - b.index);
  const reindex = (parentId, ordered) => (ordered || children(parentId)).forEach((node, index) => { node.index = index; });
  const tree = () => {
    const build = (node) => ({ ...copy(node), ...(node.url === undefined ? { children: children(node.id).map(build) } : {}) });
    return nodes.filter((node) => node.parentId === null).map(build);
  };
  const chrome = {
    runtime: { id: "jecggihbimfjanhjabedkomnpjooeodc", onStartup: event(), onInstalled: event(), onMessage: event(), getURL: (value) => `chrome-extension://jecggihbimfjanhjabedkomnpjooeodc/${value}` },
    storage: { local: {
      async get(key) { return { [key]: copy(saved[key]) }; },
      async set(data) { saved = { ...saved, ...copy(data) }; if (data[STORE_KEY]?.inflight && afterInflight) afterInflight(); },
      async setAccessLevel(value) { accessLevels.push(value); },
    } },
    alarms: { onAlarm: event(), async get(name) { return alarms.get(name); }, async create(name, value) { alarms.set(name, copy(value)); } },
    bookmarks: {
      onCreated: event(), onChanged: event(), onMoved: event(), onRemoved: event(), onChildrenReordered: event(), onImportBegan: event(), onImportEnded: event(),
      async getTree() { return tree(); },
      async create(value) {
        const node = { id: `new-${++id}`, title: value.title || "", parentId: value.parentId, index: 0, ...(value.url !== undefined ? { url: value.url } : {}) };
        const ordered = children(value.parentId); ordered.splice(value.index ?? ordered.length, 0, node);
        nodes.push(node); reindex(value.parentId, ordered); mutations.push({ type: "create", value: copy(value) });
        chrome.bookmarks.onCreated.fire(node.id, copy(node));
        if (failAfterMutation) throw new Error("isolated mutation interruption");
        return copy(node);
      },
      async update(nodeId, changes) {
        const node = byId(nodeId); Object.assign(node, changes); mutations.push({ type: "update", nodeId, changes: copy(changes) });
        chrome.bookmarks.onChanged.fire(nodeId, changes); return copy(node);
      },
      async move(nodeId, value) {
        const node = byId(nodeId), oldParentId = node.parentId;
        const ordered = children(value.parentId).filter((item) => item.id !== nodeId);
        node.parentId = value.parentId; ordered.splice(value.index ?? ordered.length, 0, node);
        reindex(oldParentId); reindex(value.parentId, ordered); mutations.push({ type: "move", nodeId, value: copy(value) });
        chrome.bookmarks.onMoved.fire(nodeId, value); return copy(node);
      },
      async remove(nodeId) {
        const parentId = byId(nodeId).parentId; nodes = nodes.filter((node) => node.id !== nodeId); reindex(parentId);
        mutations.push({ type: "remove", nodeId }); chrome.bookmarks.onRemoved.fire(nodeId, {});
      },
      async removeTree(nodeId) {
        const remove = new Set([nodeId]), parentId = byId(nodeId).parentId;
        for (let changed = true; changed;) { changed = false; for (const node of nodes) if (remove.has(node.parentId) && !remove.has(node.id)) { remove.add(node.id); changed = true; } }
        nodes = nodes.filter((node) => !remove.has(node.id)); reindex(parentId);
        mutations.push({ type: "removeTree", nodeId }); chrome.bookmarks.onRemoved.fire(nodeId, {});
      },
    },
  };
  const fetcher = async (url, init) => {
    calls++; const body = JSON.parse(init.body); requests.push({ url, body, headers: init.headers });
    if (requestsHeld) await requestsHeld;
    if (offline || (options.failAfterFirst && calls > 1)) throw new Error("isolated offline");
    if (options.exchange) {
      const output = await options.exchange(url, body);
      return { ok: true, text: async () => JSON.stringify(output) };
    }
    if (url.endsWith("/v1/pair")) return { ok: true, text: async () => JSON.stringify({ token: TOKEN }) };
    const command = commands[0];
    const result = {};
    if (body.receipt && !options.noAck) {
      result.ackReceiptId = body.receipt.id;
      if (command?.id === body.receipt.commandId) commands.shift();
    }
    if (commands[0]) result.command = copy(commands[0]);
    return { ok: true, text: async () => JSON.stringify(result) };
  };
  const config = { fetch: fetcher, uuid: () => `uuid-${++id}`, now: () => 1770000000000,
    schedule(callback, delay) { const timer = ++id; timers.set(timer, { callback, delay }); return timer; }, cancel(timer) { timers.delete(timer); } };
  let bridge = createBridge(chrome, config);
  return {
    chrome, commands, mutations, requests, accessLevels, alarms, timers,
    get bridge() { return bridge; }, get nodes() { return copy(nodes); }, get stored() { return copy(saved[STORE_KEY]); },
    node(nodeId) { return copy(byId(nodeId)); },
    subtree(nodeId) { const result = [], visit = (node) => { result.push(copy(node)); for (const child of children(node.id)) visit(child); }; visit(byId(nodeId)); return result; },
    setOffline(value) { offline = value; }, failMutation() { failAfterMutation = true; },
    alter(nodeId, changes) { Object.assign(byId(nodeId), changes); },
    onInflight(fn) { afterInflight = fn; },
    restart() { bridge = createBridge(chrome, config); return bridge; },
    hold() { let release; requestsHeld = new Promise((resolve) => { release = resolve; }); return () => { requestsHeld = null; release(); }; },
    runDebounce() { const entries = [...timers.entries()].filter(([, value]) => value.delay === 450); for (const [timer, value] of entries) { timers.delete(timer); value.callback(); } },
  };
}

test("extension has a stable public-key ID and only local bookmark permissions", () => {
  const id = crypto.createHash("sha256").update(Buffer.from(manifest.key, "base64")).digest("hex").slice(0, 32).replace(/[0-9a-f]/g, (value) => String.fromCharCode(97 + parseInt(value, 16)));
  assert.equal(id, "jecggihbimfjanhjabedkomnpjooeodc");
  assert.deepEqual(manifest.permissions, ["bookmarks", "storage", "alarms"]);
  assert.deepEqual(manifest.host_permissions, ["http://127.0.0.1:43127/*"]);
  assert.equal(manifest.content_scripts, undefined); assert.equal(manifest.externally_connectable, undefined);
});

test("snapshot retains duplicate URLs, account roots and non-http bookmarks without assuming root IDs", async () => {
  const f = fixture(); f.alter("two", { url: "chrome://settings/" });
  await f.bridge.sync();
  assert.equal(f.requests[0].body.nodes.length, 8);
  assert.equal(f.requests[0].body.nodes.find((node) => node.id === "root-7").parentId, null);
  assert.equal(f.requests[0].body.nodes.find((node) => node.id === "two").url, "chrome://settings/");
  assert.equal(f.requests[0].body.nodes.find((node) => node.id === "bar-42").syncing, true);
  assert.deepEqual(f.accessLevels, [{ accessLevel: "TRUSTED_CONTEXTS" }]);
  assert.equal([...f.alarms.values()][0].periodInMinutes, 0.5);
  assert.equal(f.mutations.length, 0);
});

test("create, update, move and delete preserve a Chrome tree and report receipts before progressing", async () => {
  const f = fixture();
  f.commands.push({ id: "create-1", type: "create", parentId: "folder-A", index: 1, title: "新增", url: "https://example.com/new", expected: f.node("folder-A") });
  await f.bridge.sync();
  const created = f.nodes.find((node) => node.title === "新增");
  assert.equal(created.index, 1);
  f.commands.push({ id: "update-1", type: "update", nodeId: created.id, title: "改名", url: created.url, expected: created });
  await f.bridge.sync();
  f.commands.push({ id: "move-1", type: "move", nodeId: created.id, parentId: "other-8", index: 0, expected: f.node(created.id) });
  await f.bridge.sync(); assert.equal(f.node(created.id).parentId, "other-8");
  f.commands.push({ id: "delete-1", type: "remove", nodeId: created.id, expected: f.node(created.id), expectedSubtree: f.subtree(created.id) });
  await f.bridge.sync(); assert.equal(f.nodes.some((node) => node.id === created.id), false);
  assert.deepEqual(f.mutations.map((entry) => entry.type), ["create", "update", "move", "remove"]);
  assert.deepEqual(f.requests.filter((entry) => entry.body.receipt).map((entry) => entry.body.receipt.status), ["applied", "applied", "applied", "applied"]);
  assert.equal(f.stored.receipt, null); assert.equal(f.stored.inflight, null);
});

test("changed nodes and changed deletion descendants are conflicts without touching Chrome", async () => {
  const f = fixture();
  const expected = f.node("one"); f.alter("one", { title: "Chrome 刚刚改名" });
  f.commands.push({ id: "stale-update", type: "update", nodeId: "one", title: "旧修改", url: expected.url, expected });
  await f.bridge.sync();
  const oldSubtree = f.subtree("folder-A"); f.alter("two", { url: "https://example.com/changed" });
  f.commands.push({ id: "stale-remove", type: "remove", nodeId: "folder-A", expected: f.node("folder-A"), expectedSubtree: oldSubtree });
  await f.bridge.sync();
  assert.equal(f.mutations.length, 0);
  assert.deepEqual(f.requests.filter((entry) => entry.body.receipt).map((entry) => [entry.body.receipt.status, entry.body.receipt.code]), [["conflict", "CHANGED"], ["conflict", "SUBTREE_CHANGED"]]);
});

test("protected roots and managed nodes cannot mutate; root folders still accept child bookmarks", async () => {
  const f = fixture();
  for (const nodeId of ["root-7", "bar-42", "managed", "managed-one"]) {
    const expected = f.node(nodeId);
    assert.throws(() => validateCommand({ id: nodeId, type: "remove", nodeId, expected, expectedSubtree: f.subtree(nodeId) }, f.nodes), /READ_ONLY/);
  }
  const oldNodes = f.nodes.map(({ folderType, ...node }) => node);
  assert.throws(() => validateCommand({ id: "older", type: "update", nodeId: "bar-42", title: "不可改", expected: oldNodes.find((node) => node.id === "bar-42") }, oldNodes), /READ_ONLY/);
  f.commands.push({ id: "add-under-bar", type: "create", parentId: "bar-42", title: "允许", url: "https://example.com/", expected: f.node("bar-42") });
  await f.bridge.sync(); assert.equal(f.mutations.length, 1);
});

test("lost response or ACK resends the same receipt without replaying Chrome writes", async () => {
  const f = fixture({ noAck: true });
  f.commands.push({ id: "once", type: "create", parentId: "folder-A", title: "一次", url: "https://example.com/once", expected: f.node("folder-A") });
  await f.bridge.sync(); const receipt = f.stored.receipt;
  assert.equal(receipt.status, "applied"); assert.equal(f.mutations.length, 1);
  await f.bridge.sync(); await f.restart().sync();
  assert.equal(f.mutations.length, 1);
  assert.ok(f.requests.filter((entry) => entry.body.receipt).every((entry) => entry.body.receipt.id === receipt.id));
});

test("worker interrupted with inflight command reports uncertain and does not execute its repeated create", async () => {
  const f = fixture({ state: { inflight: { commandId: "interrupted" } }, noAck: true });
  f.commands.push({ id: "interrupted", type: "create", parentId: "folder-A", title: "不能重建", expected: f.node("folder-A") });
  await f.bridge.sync();
  assert.equal(f.requests[0].body.receipt.status, "uncertain");
  assert.equal(f.requests[0].body.receipt.code, "INTERRUPTED");
  assert.equal(f.mutations.length, 0);
});

test("Chrome edits during journal persistence are rechecked before mutation", async () => {
  const f = fixture(); const expected = f.node("one");
  f.commands.push({ id: "race", type: "update", nodeId: "one", title: "栖页改名", url: expected.url, expected });
  f.onInflight(() => f.alter("one", { title: "Chrome 同时改名" }));
  await f.bridge.sync();
  assert.equal(f.mutations.length, 0);
  assert.equal(f.requests.find((entry) => entry.body.receipt).body.receipt.status, "conflict");
  assert.equal(f.node("one").title, "Chrome 同时改名");
});

test("failure after attempting Chrome mutation is uncertain and not replayed", async () => {
  const f = fixture({ noAck: true }); f.failMutation();
  f.commands.push({ id: "partial", type: "create", parentId: "folder-A", title: "可能已创建", expected: f.node("folder-A") });
  await f.bridge.sync(); await f.bridge.sync();
  assert.equal(f.stored.receipt.status, "uncertain"); assert.equal(f.mutations.length, 1);
});

test("restore creates a fresh hierarchy in correct child order and delete checks full subtree", async () => {
  const f = fixture(); const old = f.subtree("folder-A");
  f.commands.push({ id: "remove-folder", type: "remove", nodeId: "folder-A", expected: f.node("folder-A"), expectedSubtree: old });
  await f.bridge.sync(); assert.equal(f.nodes.some((node) => node.id === "one"), false);
  f.commands.push({ id: "restore-folder", type: "restore", parentId: "bar-42", index: 0, expected: f.node("bar-42"), subtree: old });
  await f.bridge.sync();
  const folder = f.nodes.find((node) => node.title === "工作"); assert.notEqual(folder.id, "folder-A");
  const children = f.nodes.filter((node) => node.parentId === folder.id).sort((a, b) => a.index - b.index);
  assert.deepEqual(children.map((node) => node.title), ["原始页面", "同网址另一项"]);
  assert.ok(children.every((node) => !["one", "two"].includes(node.id)));
});

test("unsafe restore is rejected before first write and unsafe deletion remains recoverable", async () => {
  const f = fixture(); const old = f.subtree("folder-A"); old[2].url = "javascript:alert(1)";
  f.commands.push({ id: "unsafe-restore", type: "restore", parentId: "bar-42", index: 0, expected: f.node("bar-42"), subtree: old });
  await f.bridge.sync(); assert.equal(f.mutations.length, 0);
  f.alter("two", { url: "javascript:alert(1)" });
  f.commands.push({ id: "unsafe-remove", type: "remove", nodeId: "folder-A", expected: f.node("folder-A"), expectedSubtree: f.subtree("folder-A") });
  await f.bridge.sync(); assert.equal(f.mutations.length, 0);
  assert.ok(f.requests.filter((entry) => entry.body.receipt).every((entry) => entry.body.receipt.status === "failed"));
});

test("parallel sync coalesces and bookmark events caused by own writes do not loop", async () => {
  const f = fixture(); f.bridge.register(); await f.bridge.sync();
  const initialCalls = f.requests.length;
  const release = f.hold(); const first = f.bridge.sync(); const second = f.bridge.sync();
  release(); await Promise.all([first, second]);
  assert.equal(f.requests.length, initialCalls + 1);
  f.runDebounce(); await f.bridge.sync();
  f.commands.push({ id: "event-create", type: "create", parentId: "folder-A", title: "事件", expected: f.node("folder-A") });
  await f.bridge.sync();
  assert.equal(f.mutations.length, 1);
  const before = f.requests.length; f.runDebounce();
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(f.requests.length <= before + 1);
});

test("offline reconnect and local disconnect keep profile identity and receipt private", async () => {
  const f = fixture(); f.setOffline(true);
  await f.bridge.sync(); assert.equal((await f.bridge.status()).status, "offline");
  f.setOffline(false); await f.bridge.sync(); assert.equal((await f.bridge.status()).status, "connected");
  assert.equal((await f.bridge.status()).token, undefined); assert.equal((await f.bridge.status()).clientId, undefined);
  await f.bridge.disconnect(); const count = f.requests.length;
  await f.bridge.sync(); assert.equal(f.requests.length, count); assert.equal(f.stored.clientId, "fixture-client");
  await f.bridge.pair("ABCD-EFGH", "工作 Chrome");
  assert.equal(f.requests.at(-1).body.clientId, "fixture-client"); assert.equal(f.stored.label, "工作 Chrome");
});

test("snapshot rejects duplicate IDs instead of transmitting a partial tree", () => {
  assert.throws(() => flattenTree([{ id: "root", title: "", children: [{ id: "root", title: "duplicate" }] }]), /INVALID_TREE/);
});

test("real SQLite store and mock Chrome exchange partial updates, remove and restore end to end", async (t) => {
  const store = createBookmarkSyncStore(":memory:"); t.after(() => store.close());
  store.connect("fixture-client", "隔离 Chrome");
  const f = fixture({ exchange: (_url, body) => store.receive(body.clientId, "隔离 Chrome", body) });
  await f.bridge.sync();
  assert.equal(f.mutations.length, 0, "first snapshot must never write to Chrome");
  assert.equal(store.get("fixture-client").initialized, true);
  const queue = (command) => store.queue("fixture-client", { revision: store.get("fixture-client").revision, ...command });
  queue({ type: "update", nodeId: "one", title: "只改名称" });
  await f.bridge.sync();
  assert.equal(f.node("one").title, "只改名称"); assert.equal(f.node("one").url, "https://example.com/one");
  assert.equal(store.get("fixture-client").pending.length, 0);
  queue({ type: "update", nodeId: "one", url: "https://example.com/updated" });
  await f.bridge.sync();
  assert.equal(f.node("one").title, "只改名称"); assert.equal(f.node("one").url, "https://example.com/updated");
  assert.equal(store.get("fixture-client").pending.length, 0);
  queue({ type: "create", parentId: "folder-A", title: "新建书签", url: "https://example.com/new" });
  await f.bridge.sync();
  const created = f.nodes.find((node) => node.title === "新建书签");
  assert.ok(created); assert.equal(store.get("fixture-client").nodes.some((node) => node.id === created.id), true);
  queue({ type: "move", nodeId: created.id, parentId: "other-8", index: 0 });
  await f.bridge.sync(); assert.equal(f.node(created.id).parentId, "other-8");
  queue({ type: "remove", nodeId: "folder-A" });
  await f.bridge.sync();
  const deleted = store.get("fixture-client").trash[0];
  assert.equal(deleted.status, "deleted"); assert.equal(deleted.restorable, true);
  assert.equal(f.nodes.some((node) => node.id === "folder-A"), false);
  queue({ type: "restore", trashId: deleted.id });
  await f.bridge.sync();
  const current = store.get("fixture-client");
  assert.equal(current.pending.length, 0); assert.equal(current.trash[0].status, "restored");
  const restored = f.nodes.find((node) => node.title === "工作");
  assert.ok(restored); assert.notEqual(restored.id, "folder-A");
  assert.deepEqual(f.nodes.filter((node) => node.parentId === restored.id).sort((a, b) => a.index - b.index).map((node) => node.title), ["只改名称", "同网址另一项"]);
  assert.equal(f.requests.filter((entry) => entry.body.receipt).length, 6);
});

test("Chrome ancestor protection is checked again even when target has no managed flag", () => {
  const f = fixture(); f.alter("folder-A", { unmodifiable: "managed" });
  assert.throws(() => validateCommand({ id: "ancestor", type: "update", nodeId: "one", title: "不允许", expected: f.node("one") }, f.nodes), /READ_ONLY/);
  assert.throws(() => validateCommand({ id: "ancestor-create", type: "create", parentId: "folder-A", title: "不允许", expected: f.node("folder-A") }, f.nodes), /INVALID_PARENT/);
});
