const assert = require("node:assert/strict");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const { createHash } = require("node:crypto");
const { createInitialState, migrateState } = require("../../electron/state-model.cjs");
const model = require("../../electron/companion/conversation-model.cjs");
const { ConversationService } = require("../../electron/companion/conversation-service.cjs");
const { ConversationDraftStore } = require("../../electron/companion/conversation-draft-store.cjs");
const { buildSyncEntities, applyEntityOperationToState, stableSerialize } = require("../../electron/sync/entity-adapters.cjs");
const { createSyncEnvelope, normalizeRemoteEnvelope, createSafeSnapshot } = require("../../electron/google-drive-sync-data.cjs");
const { applyRemoteEnvelopeToState } = require("../../electron/google-sync-state.cjs");
const { encryptBackup, decryptBackup } = require("../../electron/data-safety.cjs");

const NOW = "2026-10-05T00:00:00.000Z", LATER = "2026-10-06T00:00:00.000Z";
function fixture() {
  const initial = createInitialState({ now: NOW, defaultSites: [] });
  initial.companionConversations = [
    { id: "thread-a", workspaceId: "personal", title: "保留资料", archived: false, pinned: false, deletedAt: null, createdAt: NOW, updatedAt: NOW },
    { id: "thread-b", workspaceId: "personal", title: "最近对话", archived: false, pinned: false, deletedAt: null, createdAt: NOW, updatedAt: LATER },
  ];
  initial.companionConversationEntries = [{ id: "question-a", conversationId: "thread-a", workspaceId: "personal", role: "user", content: "仅此处命中的历史关键词", status: "complete", createdAt: NOW, updatedAt: NOW }];
  initial.companionRuntimeState.activeConversations = { personal: "thread-a" };
  return initial;
}
function input(state, id = "thread-a") {
  const thread = state.companionConversations.find(item => item.id === id);
  return { id, workspaceId: thread.workspaceId, expectedUpdatedAt: thread.updatedAt };
}
function harness(t, generate = async () => ({ answer: "完成" })) {
  let state = fixture(), queue = Promise.resolve();
  const db = new DatabaseSync(":memory:"), drafts = new ConversationDraftStore({ db });
  t.after(() => db.close());
  const serialize = callback => { queue = queue.catch(() => undefined).then(callback); return queue; };
  const service = new ConversationService({ getState: async () => state, queueDraft: serialize, getDraftStore: () => drafts,
    mutate: callback => serialize(() => { state = migrateState(callback(state)).state; return state; }), generate,
    publicError: error => ({ code: error.code || "AI_ERROR", message: error.message }) });
  return { service, drafts, state: () => state, set: value => { state = value; } };
}

test("old data gains compatible defaults and message inference never revives an existing recycled thread", () => {
  const state = fixture(); delete state.companionConversations[0].pinned; delete state.companionConversations[0].deletedAt;
  const normalized = migrateState(state).state;
  assert.equal(normalized.companionConversations[0].pinned, false); assert.equal(normalized.companionConversations[0].deletedAt, null);
  normalized.companionConversations[0].deletedAt = NOW; normalized.companionConversations[0].pinned = true;
  const again = migrateState(normalized).state;
  assert.equal(again.companionConversations.filter(thread => thread.id === "thread-a").length, 1);
  assert.equal(again.companionConversations[0].deletedAt, NOW); assert.equal(again.companionConversations[0].pinned, true);
  assert.deepEqual(again.companionConversationEntries, normalized.companionConversationEntries);
});

test("pins sort first; ordinary and global-style searches exclude trash while trash includes archived records", () => {
  let state = fixture();
  state = model.updateConversation(state, { ...input(state), pinned: true }).state;
  assert.equal(model.listConversations(state).items[0].id, "thread-a");
  state = model.updateConversation(state, { ...input(state), archived: true }).state;
  state = model.deleteConversation(state, input(state)).state;
  assert.equal(model.listConversations(state, { query: "历史关键词", archived: "all" }).total, 0);
  assert.equal(model.listConversations(state, { trash: true }).items[0].id, "thread-a");
  assert.equal(model.listConversations(state, { trash: true, archived: false, query: "历史关键词" }).total, 1);
  const restored = model.restoreConversation(state, input(state));
  assert.equal(restored.thread.archived, true); assert.equal(restored.thread.pinned, true); assert.equal(restored.thread.deletedAt, null);
  assert.equal(model.listConversations(restored.state).items.some(thread => thread.id === "thread-a"), false);
  assert.equal(model.listConversations(restored.state, { archived: true }).items[0].id, "thread-a");
});

test("management requires workspace and version, rejects stale operations, and preserves messages", async t => {
  const h = harness(t), revision = input(h.state());
  await assert.rejects(h.service.manage("delete", { id: revision.id }), { code: "CONVERSATION_CONFLICT" });
  await assert.rejects(h.service.manage("delete", { ...revision, workspaceId: "work" }), { code: "CONVERSATION_NOT_FOUND" });
  await h.service.manage("update", { ...revision, pinned: true });
  await assert.rejects(h.service.manage("delete", revision), { code: "CONVERSATION_CONFLICT" });
  const before = structuredClone(h.state().companionConversationEntries);
  const removed = await h.service.manage("delete", input(h.state()));
  assert.equal(removed.readOnly, true); assert.ok(removed.thread.deletedAt); assert.deepEqual(removed.messages, before);
  assert.deepEqual(h.state().companionConversationEntries, before);
  assert.equal(h.state().companionRuntimeState.activeConversations.personal, undefined);
  assert.equal(h.service.current(h.state(), "personal").id, "thread-b");
  assert.equal(h.service.current(h.state(), "personal", "thread-a"), null);
  const selected = await h.service.manage("select", { id: "thread-a", workspaceId: "personal" });
  assert.equal(selected.readOnly, true); assert.equal(h.state().companionRuntimeState.activeConversations.personal, undefined);
  await assert.rejects(h.service.manage("update", { ...input(h.state()), pinned: false }), { code: "CONVERSATION_DELETED" });
});

test("soft deletion preserves the local draft, rejects queued writes/moves and send/retry, then restores the same draft and IDs", async t => {
  let calls = 0;
  const h = harness(t, async () => { calls++; return { answer: "完成" }; });
  const key = { id: "thread-a", workspaceId: "personal" };
  const saved = await h.service.draft("draft-set", { ...key, text: "  未发送草稿\n保留空白  ", expectedRevision: 0 });
  const deleting = h.service.manage("delete", input(h.state()));
  const writing = assert.rejects(h.service.draft("draft-set", { ...key, text: "迟到覆盖", expectedRevision: saved.revision }), { code: "CONVERSATION_DELETED" });
  await deleting; await writing;
  assert.equal((await h.service.draft("draft-get", key)).text, saved.text);
  await assert.rejects(h.service.draft("draft-move", { ...key, expectedRevision: 0, expectedTargetRevision: saved.revision }), { code: "CONVERSATION_DELETED" });
  for (const extra of [{ question: "禁止发送" }, { retryMessageId: "failed-answer" }]) {
    const response = await h.service.run({ id: 7, send() {} }, { requestId: "deleted-send", conversationId: key.id, workspaceId: key.workspaceId, ...extra });
    assert.equal(response.error.code, "CONVERSATION_DELETED");
  }
  assert.equal(calls, 0);
  const restored = await h.service.manage("restore", input(h.state()));
  assert.equal(restored.thread.id, key.id); assert.equal(restored.readOnly, false);
  const draft = await h.service.draft("draft-get", key);
  assert.equal(draft.text, saved.text); assert.equal(draft.revision, saved.revision);
  assert.equal((await h.service.draft("draft-set", { ...key, text: "恢复后修改", expectedRevision: draft.revision })).applied, true);
  assert.equal((await h.service.run({ id: 7, send() {} }, { requestId: "restored-send", conversationId: key.id, workspaceId: key.workspaceId, question: "继续" })).ok, true);
  assert.equal(calls, 1);
});

test("active plus archived threads enforce the 200 limit while trash is retained without counting toward it", () => {
  const state = fixture(), base = state.companionConversations[0];
  state.companionConversations = Array.from({ length: 200 }, (_, index) => ({ ...base, id: `live-${index}`, archived: true }));
  state.companionConversations.push({ ...base, id: "recycled", pinned: true, deletedAt: NOW });
  assert.throws(() => model.createConversation(state, { workspaceId: "personal" }), { code: "CONVERSATION_LIMIT" });
  assert.throws(() => model.restoreConversation(state, input(state, "recycled")), { code: "CONVERSATION_LIMIT" });
  assert.equal(state.companionConversations.at(-1).deletedAt, NOW);
  const freed = model.deleteConversation(state, input(state, "live-0")).state;
  const created = model.createConversation(freed, { workspaceId: "personal" });
  assert.equal(created.state.companionConversations.length, 202);
  assert.equal(created.state.companionConversations.filter(thread => thread.deletedAt).length, 2);
  const restored = model.restoreConversation(freed, input(freed, "recycled"));
  assert.equal(restored.state.companionConversations.length, 201); assert.equal(restored.thread.pinned, true);
});

test("generation busy locks reject delete, restore and pin until cancellation releases the thread", async t => {
  let ready;
  const started = new Promise(resolve => { ready = resolve; });
  const h = harness(t, async () => { ready(); return new Promise(() => {}); });
  const pending = h.service.run({ id: 8, send() {} }, { requestId: "busy-test", workspaceId: "personal", conversationId: "thread-a", question: "等待" });
  await started;
  for (const action of ["delete", "restore", "update"]) await assert.rejects(h.service.manage(action, { ...input(h.state()), pinned: true }), { code: "CONVERSATION_BUSY" });
  assert.equal(h.service.cancel(8, "busy-test"), true);
  await pending;
  assert.equal(h.service.busy.size, 0);
  assert.ok((await h.service.manage("delete", input(h.state()))).thread.deletedAt);
});

test("remote deletion prevents a late answer from changing recycled messages or the deletion timestamp", () => {
  const turn = model.beginConversationTurn(fixture(), { conversationId: "thread-a", workspaceId: "personal", question: "在途问题" });
  const removed = model.deleteConversation(turn.state, input(turn.state)).state;
  assert.equal(model.finishConversationTurn(removed, turn.assistant.id, { content: "迟到回答", status: "complete" }), removed);
  assert.equal(removed.companionConversationEntries.at(-1).content, "");
});

test("record sync keeps omitted legacy fields but accepts explicit restore/unpin and preserves trash on a new device", () => {
  const state = fixture(); state.companionConversations[0].pinned = true; state.companionConversations[0].deletedAt = NOW;
  const entity = buildSyncEntities(state).get("companionConversation:thread-a");
  assert.equal(entity.payload.pinned, true); assert.equal(entity.payload.deletedAt, NOW);
  const legacy = { ...entity.payload, title: "旧客户端修改", updatedAt: LATER }; delete legacy.pinned; delete legacy.deletedAt;
  const operation = { entityType: entity.entityType, entityId: entity.entityId, operation: "update", payload: legacy };
  const merged = applyEntityOperationToState(state, operation);
  assert.equal(merged.companionConversations[0].pinned, true); assert.equal(merged.companionConversations[0].deletedAt, NOW);
  const restored = applyEntityOperationToState(merged, { ...operation, payload: { ...legacy, pinned: false, deletedAt: null } });
  assert.equal(restored.companionConversations[0].pinned, false); assert.equal(restored.companionConversations[0].deletedAt, null);
  let fresh = applyEntityOperationToState(createInitialState(), { ...operation, payload: entity.payload });
  fresh.companionConversationEntries = state.companionConversationEntries;
  fresh = migrateState(fresh).state;
  assert.equal(fresh.companionConversations[0].deletedAt, NOW); assert.equal(model.listConversations(fresh, { archived: "all" }).total, 0);
});

test("legacy cloud manifests remain valid, omitted flags do not restore trash, and explicit restore crosses both merge modes", () => {
  const local = fixture(); local.companionConversations[0].pinned = true; local.companionConversations[0].deletedAt = NOW;
  const remote = fixture(); remote.updatedAt = LATER; remote.companionConversations[0].updatedAt = LATER;
  for (const thread of remote.companionConversations) { delete thread.pinned; delete thread.deletedAt; }
  const envelope = createSyncEnvelope(remote);
  assert.equal(Object.hasOwn(envelope.snapshot.companionConversations[0], "deletedAt"), false);
  // This reproduces the old fingerprint directly from its normalized shape,
  // rather than trusting the new snapshotFingerprint to agree with itself.
  envelope.manifest.revision = createHash("sha256").update(stableSerialize(envelope.snapshot)).digest("hex");
  envelope.manifest.checksums.snapshot = envelope.manifest.revision;
  assert.doesNotThrow(() => normalizeRemoteEnvelope(JSON.stringify(envelope)));
  for (const mode of ["merge", "replace"]) {
    const merged = applyRemoteEnvelopeToState(local, envelope, { mode }).state;
    const thread = merged.companionConversations.find(item => item.id === "thread-a");
    assert.equal(thread.deletedAt, NOW); assert.equal(thread.pinned, true);
    remote.companionConversations[0].pinned = false; remote.companionConversations[0].deletedAt = null;
    const restored = applyRemoteEnvelopeToState(local, createSyncEnvelope(remote), { mode }).state;
    assert.equal(restored.companionConversations.find(item => item.id === "thread-a").deletedAt, null);
    assert.equal(restored.companionConversations.find(item => item.id === "thread-a").pinned, false);
  }
});

test("encrypted backup and cloud snapshot retain recycled content and pinned flags", async () => {
  const state = fixture(); state.companionConversations[0].pinned = true; state.companionConversations[0].deletedAt = NOW;
  const snapshot = createSafeSnapshot(state);
  assert.equal(snapshot.companionConversations[0].deletedAt, NOW); assert.equal(snapshot.companionConversations[0].pinned, true);
  const encrypted = await encryptBackup(state, "conversation-backup-password");
  const decoded = await decryptBackup(JSON.stringify(encrypted), "conversation-backup-password");
  assert.equal(decoded.state.companionConversations[0].deletedAt, NOW); assert.equal(decoded.state.companionConversations[0].pinned, true);
  assert.deepEqual(decoded.state.companionConversationEntries, migrateState(state).state.companionConversationEntries);
});
