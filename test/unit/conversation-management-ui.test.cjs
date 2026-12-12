const test = require("node:test");
const assert = require("node:assert/strict");
const { conversationControls, conversationListMeta } = require("../../renderer/conversation-library.js");

test("a generating conversation permits the next draft but disables management, export and resending", () => {
  const controls = conversationControls({ id: "a" }, { pending: {}, draftLoaded: true });
  assert.equal(controls.canType, true);
  assert.equal(controls.canSend, false);
  assert.equal(controls.canManage, false);
  assert.equal(controls.canExport, false);
});

test("trash entries are read-only while restoration and export remain available", () => {
  const controls = conversationControls({ id: "a", deletedAt: "2026-10-05", pinned: true }, { draftLoaded: true, trash: true });
  assert.equal(controls.canType, false); assert.equal(controls.canSend, false); assert.equal(controls.canManage, false);
  assert.equal(controls.canRestore, true); assert.equal(controls.canExport, true);
});

test("a restored archived conversation still requires restoring its archive before sending", () => {
  const controls = conversationControls({ id: "a", archived: true }, { draftLoaded: true });
  assert.equal(controls.canSend, false); assert.equal(controls.canType, false);
  assert.equal(controls.canManage, true); assert.equal(controls.canRestore, false);
});

test("empty trash selection never exposes a new conversation composer", () => {
  const controls = conversationControls(null, { trash: true, draftLoaded: true });
  assert.equal(controls.canType, false); assert.equal(controls.canSend, false); assert.equal(controls.canExport, false);
  assert.equal(conversationControls(null, { draftLoaded: false }).canSend, false, "Clearing a deleted selection waits for an explicit new or existing thread");
  assert.equal(conversationControls(null, { draftLoaded: true }).canSend, true, "The existing new-draft flow remains available outside trash");
});

test("all asynchronous mutation states block repeated restore or export actions", () => {
  for (const state of ["managing", "creating", "sending", "draftLoading"]) {
    const controls = conversationControls({ deletedAt: "2026-10-05" }, { [state]: true, draftLoaded: true });
    assert.equal(controls.canRestore, false, state); assert.equal(controls.canExport, false, state);
  }
});

test("list labels distinguish trash from archive and retain pin visibility", () => {
  assert.equal(conversationListMeta({ messageCount: 4, pinned: true, archived: true }), "置顶 · 4 条消息 · 已归档");
  assert.equal(conversationListMeta({ messageCount: 4, pinned: true, archived: true, deletedAt: "2026-10-05" }), "置顶 · 4 条消息 · 回收站");
});

test("disabled history prevents saved-message export without blocking conversation organization", () => {
  const controls = conversationControls({ id: "a" }, { memoryEnabled: false, draftLoaded: true });
  assert.equal(controls.canExport, false); assert.equal(controls.canManage, true);
});
