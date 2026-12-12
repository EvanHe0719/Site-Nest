const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeTree, subtree, nodeEquivalent, validateCommand, expectedMatches, LIMITS } = require("../../electron/bookmarks/tree.cjs");

function nodes() {
  return [
    { id: "0", parentId: null, index: 0, title: "" },
    { id: "1", parentId: "0", index: 0, title: "Bookmarks bar", folderType: "bookmarks-bar", syncing: true },
    { id: "2", parentId: "0", index: 1, title: "Other bookmarks", folderType: "other" },
    { id: "10", parentId: "1", index: 0, title: "Empty folder" },
    { id: "11", parentId: "1", index: 1, title: "First", url: "https://example.test/duplicate" },
    { id: "12", parentId: "2", index: 0, title: "Second", url: "https://example.test/duplicate" },
  ];
}
function code(expected) { return error => error.code === expected; }

test("bookmark tree preserves same URL in separate positions and empty folders while whitelisting fields", () => {
  const input = nodes(); input[4].secret = "never-store-extra";
  const result = normalizeTree(input.reverse());
  assert.equal(result.length, 6);
  assert.equal(result.filter(node => node.url === "https://example.test/duplicate").length, 2);
  assert.equal(result.find(node => node.id === "10").url, undefined);
  assert.equal(Object.hasOwn(result.find(node => node.id === "11"), "secret"), false);
  assert.deepEqual(result.map(node => node.id), ["0", "1", "10", "11", "2", "12"]);
});

test("bookmark tree rejects duplicate IDs, missing parent, URL parents, disconnected cycles and sibling position collisions", () => {
  const duplicate = nodes(); duplicate.push({ ...duplicate[4] });
  assert.throws(() => normalizeTree(duplicate), code("BOOKMARK_DUPLICATE_ID"));
  const missing = nodes(); missing[4].parentId = "missing";
  assert.throws(() => normalizeTree(missing), code("BOOKMARK_MISSING_PARENT"));
  const urlParent = nodes(); urlParent[3].parentId = "11";
  assert.throws(() => normalizeTree(urlParent), code("BOOKMARK_MISSING_PARENT"));
  const cycle = nodes(); cycle[3].parentId = "13"; cycle.push({ id: "13", parentId: "10", index: 0, title: "Cycle" });
  assert.throws(() => normalizeTree(cycle), code("BOOKMARK_TREE_CYCLE"));
  const positions = nodes(); positions[4].index = 0;
  assert.throws(() => normalizeTree(positions), code("BOOKMARK_DUPLICATE_INDEX"));
  assert.throws(() => normalizeTree([]), code("BOOKMARK_TREE_LIMIT"));
});

test("bookmark tree enforces 50000 nodes and 20 MiB before storing truncated or partial input", () => {
  assert.throws(() => normalizeTree(new Array(LIMITS.nodes + 1).fill({})), code("BOOKMARK_TREE_LIMIT"));
  const many = [nodes()[0], nodes()[1]];
  for (let index = 0; index < 23000; index++) many.push({ id: `n-${index}`, parentId: "1", index, title: "a".repeat(1000) });
  assert.throws(() => normalizeTree(many), code("BOOKMARK_TREE_LIMIT"));
});

test("bookmark commands protect roots and managed descendants but allow children under normal special roots", () => {
  const current = normalizeTree(nodes());
  for (const nodeId of ["0", "1", "2"]) {
    for (const type of ["update", "remove", "move"]) assert.throws(() => validateCommand(current, { type, nodeId, title: "Rename", parentId: "10" }), code("BOOKMARK_READ_ONLY"));
  }
  assert.throws(() => validateCommand(current, { type: "create", parentId: "0", title: "Root child" }), code("BOOKMARK_INVALID_PARENT"));
  assert.equal(Object.hasOwn(validateCommand(current, { type: "create", parentId: "1", title: "Normal folder" }), "index"), false);
  const managed = nodes(); managed[3].unmodifiable = "managed";
  managed.push({ id: "13", parentId: "10", index: 0, title: "Managed child", url: "https://example.test/managed" });
  assert.throws(() => validateCommand(normalizeTree(managed), { type: "update", nodeId: "13", title: "Change" }), code("BOOKMARK_READ_ONLY"));
  assert.throws(() => validateCommand(normalizeTree(managed), { type: "create", parentId: "10", title: "New" }), code("BOOKMARK_INVALID_PARENT"));
});

test("bookmark move prevents own subtree destinations and respects target child positions", () => {
  const current = nodes(); current.push({ id: "13", parentId: "10", index: 0, title: "Nested" });
  const tree = normalizeTree(current);
  for (const parentId of ["10", "13"]) assert.throws(() => validateCommand(tree, { type: "move", nodeId: "10", parentId }), code("BOOKMARK_MOVE_CYCLE"));
  assert.equal(Object.hasOwn(validateCommand(tree, { type: "move", nodeId: "11", parentId: "1" }), "index"), false);
  assert.throws(() => validateCommand(tree, { type: "move", nodeId: "11", parentId: "2", index: 9 }), code("BOOKMARK_INVALID_INDEX"));
});

test("bookmark expected subtree prevents deleting children added by Chrome since preview", () => {
  const current = normalizeTree(nodes());
  const command = validateCommand(current, { type: "remove", nodeId: "10" });
  assert.equal(expectedMatches(current, command), true);
  const added = normalizeTree([...nodes(), { id: "13", parentId: "10", index: 0, title: "Important new child", url: "https://example.test/new" }]);
  assert.equal(expectedMatches(added, command), false);
  assert.deepEqual(subtree(added, "10").map(node => node.id), ["10", "13"]);
});

test("bookmark tree preserves unsupported existing URL but does not create or irreversibly delete it", () => {
  const current = nodes(); current[4].url = "javascript:alert(1)";
  const tree = normalizeTree(current);
  assert.equal(tree.find(node => node.id === "11").url, "javascript:alert(1)");
  assert.throws(() => validateCommand(tree, { type: "remove", nodeId: "11" }), code("BOOKMARK_INVALID_URL"));
  for (const url of ["javascript:alert(1)", "file:///C:/secret", "https://user:pass@example.test/"]) {
    assert.throws(() => validateCommand(tree, { type: "create", parentId: "1", title: "Blocked", url }), code("BOOKMARK_INVALID_URL"));
  }
  assert.equal(validateCommand(tree, { type: "update", nodeId: "11", title: "Only rename" }).title, "Only rename");
});

test("node comparison ignores extra and derived fields but detects changes in Chrome writable state", () => {
  const original = nodes()[4];
  assert.equal(nodeEquivalent(original, { ...original, readOnly: false, ignored: "metadata" }), true);
  assert.equal(nodeEquivalent(original, { ...original, title: "Changed" }), false);
  assert.equal(nodeEquivalent(original, { ...original, unmodifiable: "managed" }), false);
});

test("deep trees and moves that would exceed the extension restore depth are rejected before modification", () => {
  const deep = [nodes()[0], nodes()[1]];
  for (let depth = 2; depth <= 100; depth++) deep.push({ id: `d-${depth}`, parentId: depth === 2 ? "1" : `d-${depth - 1}`, index: 0, title: `Depth ${depth}` });
  const valid = normalizeTree(deep);
  assert.equal(valid.length, 101);
  assert.throws(() => validateCommand(valid, { type: "create", parentId: "d-100", title: "Too deep" }), code("BOOKMARK_TREE_DEPTH"));
  const excessive = [...deep, { id: "d-101", parentId: "d-100", index: 0, title: "Too deep" }];
  assert.throws(() => normalizeTree(excessive), code("BOOKMARK_TREE_DEPTH"));
  const branch = [...deep, { id: "moving", parentId: "1", index: 1, title: "Two levels" }, { id: "child", parentId: "moving", index: 0, title: "Child" }];
  assert.throws(() => validateCommand(normalizeTree(branch), { type: "move", nodeId: "moving", parentId: "d-99" }), code("BOOKMARK_TREE_DEPTH"));
});

test("create and restore cannot make an otherwise valid 50000-node Chrome snapshot impossible to read", () => {
  const full = [nodes()[0], nodes()[1]];
  for (let index = 0; index < LIMITS.nodes - 2; index++) full.push({ id: `n-${index}`, parentId: "1", index, title: "Folder" });
  const current = normalizeTree(full);
  assert.throws(() => validateCommand(current, { type: "create", parentId: "1", title: "Over capacity" }), code("BOOKMARK_TREE_LIMIT"));
  const trash = [{ id: "archive", status: "deleted", restorable: true, parentId: "1", index: 0,
    nodes: [{ id: "removed", parentId: "1", index: 0, title: "Restored folder" }] }];
  assert.throws(() => validateCommand(current, { type: "restore", trashId: "archive" }, trash), code("BOOKMARK_TREE_LIMIT"));
  const before = current.slice(0, -1);
  const queued = validateCommand(before, { type: "create", parentId: "1", title: "Queued when capacity existed" });
  assert.equal(expectedMatches(current, queued), false, "dispatch must recheck capacity occupied by a prior queued create or Chrome edit");
});

test("near-limit tree reserves new Chrome ID size and refuses expanding create, restore and update commands", () => {
  const filled = [nodes()[0], nodes()[1]];
  let size = Buffer.byteLength(JSON.stringify(filled));
  for (let index = 0; ; index++) {
    const node = { id: `n-${index}`, parentId: "1", index, title: "x".repeat(LIMITS.title) };
    const baseBytes = Buffer.byteLength(JSON.stringify({ ...node, title: "" })) + 1;
    const remaining = LIMITS.bytes - 128 - size - baseBytes;
    if (remaining < 0) break;
    node.title = "x".repeat(Math.min(LIMITS.title, remaining));
    filled.push(node); size += baseBytes + node.title.length;
    if (remaining <= LIMITS.title) break;
  }
  const current = normalizeTree(filled);
  assert.ok(Buffer.byteLength(JSON.stringify(current)) <= LIMITS.bytes);
  const newEntry = { type: "create", parentId: "1", title: "New" };
  assert.throws(() => validateCommand(current, newEntry), code("BOOKMARK_TREE_LIMIT"), "even a short title needs capacity for its not-yet-known Chrome ID");
  const last = current.at(-1);
  assert.ok(last.title.length < LIMITS.title);
  assert.throws(() => validateCommand(current, { type: "update", nodeId: last.id, title: "x".repeat(LIMITS.title) }), code("BOOKMARK_TREE_LIMIT"));
  const trash = [{ id: "archive", status: "deleted", restorable: true, parentId: "1", index: 0,
    nodes: [{ id: "removed", parentId: "1", index: 0, title: "Restored" }] }];
  assert.throws(() => validateCommand(current, { type: "restore", trashId: "archive" }, trash), code("BOOKMARK_TREE_LIMIT"));
  assert.equal(validateCommand(current, { type: "update", nodeId: last.id, title: "Shorter" }).title, "Shorter", "shrinking a bookmark must remain possible");
});

test("URL canonicalization cannot expand a queued URL past the next snapshot length limit", () => {
  const url = `https://example.test/${"中".repeat(1000)}`;
  assert.ok(url.length < LIMITS.url);
  assert.ok(new URL(url).href.length > LIMITS.url);
  const current = normalizeTree(nodes());
  assert.throws(() => validateCommand(current, { type: "create", parentId: "1", title: "URL expansion", url }), code("BOOKMARK_INVALID_URL"));
  assert.throws(() => validateCommand(current, { type: "update", nodeId: "11", url }), code("BOOKMARK_INVALID_URL"));
});

test("offline append commands retain omitted positions so consecutive creates keep their execution order", () => {
  const current = normalizeTree(nodes());
  const first = validateCommand(current, { type: "create", parentId: "1", title: "First queued" });
  const second = validateCommand(current, { type: "create", parentId: "1", title: "Second queued" });
  assert.equal(Object.hasOwn(first, "index"), false);
  assert.equal(Object.hasOwn(second, "index"), false);
  const moved = validateCommand(current, { type: "move", nodeId: "11", parentId: "2" });
  assert.equal(Object.hasOwn(moved, "index"), false);
  assert.equal(validateCommand(current, { type: "create", parentId: "1", title: "Explicit first", index: 0 }).index, 0);
  assert.equal(validateCommand(current, { type: "move", nodeId: "11", parentId: "2", index: 0 }).index, 0);
});
