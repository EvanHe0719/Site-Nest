const assert = require("node:assert/strict");
const test = require("node:test");
const { createInitialState, migrateState } = require("../../electron/state-model.cjs");
const model = require("../../electron/companion/conversation-model.cjs");
const { ConversationService } = require("../../electron/companion/conversation-service.cjs");
const { queryBrowsingHistory } = require("../../electron/browser/history-service.cjs");
const { buildSyncEntities, applyEntityOperationToState } = require("../../electron/sync/entity-adapters.cjs");
const { createSafeSnapshot } = require("../../electron/google-drive-sync-data.cjs");
const { portableState } = require("../../electron/data-safety.cjs");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { RecordSyncStore } = require("../../electron/sync/record-sync-store.cjs");

test("v19 conversation migration preserves IDs and content in a stable personal history thread", () => {
  const old = createInitialState(); old.version = 19; delete old.companionConversations;
  old.companionConversationEntries = [{ id: "old-message", role: "user", content: "原有对话", createdAt: "2026-09-20T00:00:00Z" }];
  const result = migrateState(old);
  assert.equal(result.state.version, 20);
  assert.equal(result.state.companionConversations[0].id, "legacy-personal");
  assert.equal(result.state.companionConversationEntries[0].id, "old-message");
  assert.equal(result.state.companionConversationEntries[0].content, "原有对话");
  assert.deepEqual(migrateState(result.state).state, result.state);
});

test("threads isolate history by workspace and retry replaces the failed answer without duplicating the question", () => {
  let { state, thread } = model.createConversation(createInitialState(), { workspaceId: "work", title: "排错" });
  const turn = model.beginConversationTurn(state, { conversationId: thread.id, workspaceId: "work", question: "检查订单" });
  state = model.finishConversationTurn(turn.state, turn.assistant.id, { content: "部分回答", status: "cancelled" });
  const retry = model.beginConversationTurn(state, { conversationId: thread.id, workspaceId: "work", retryMessageId: turn.assistant.id });
  assert.equal(retry.state.companionConversationEntries.length, 2);
  assert.equal(retry.question, "检查订单");
  assert.equal(retry.assistant.id, turn.assistant.id);
  assert.equal(retry.history.length, 0);
  assert.throws(() => model.beginConversationTurn(state, { conversationId: thread.id, workspaceId: "personal", question: "越界" }));
  state = model.updateConversation(state, { id: thread.id, archived: true }).state;
  assert.equal(model.listConversations(state, { workspaceId: "work" }).total, 0);
  assert.equal(model.listConversations(state, { query: "部分回答", archived: "all" }).total, 1);
  assert.throws(() => model.beginConversationTurn(state, { conversationId: thread.id, workspaceId: "work", question: "归档" }));
});

test("conversation names, archive flags and message membership survive sync and backup allowlists", () => {
  let { state, thread } = model.createConversation(createInitialState(), { workspaceId: "work", title: "客户支持" });
  state = model.beginConversationTurn(state, { conversationId: thread.id, workspaceId: "work", question: "接口测试" }).state;
  state = model.updateConversation(state, { id: thread.id, archived: true }).state;
  const snapshot = createSafeSnapshot(state);
  assert.equal(snapshot.companionConversations[0].archived, true);
  assert.equal(snapshot.companionConversationEntries[0].conversationId, thread.id);
  assert.equal(snapshot.companionConversationEntries[0].workspaceId, "work");
  assert.equal(portableState(state).companionConversations[0].title, "客户支持");
  const entity = buildSyncEntities(state).get(`companionConversation:${thread.id}`);
  const remote = applyEntityOperationToState(createInitialState(), { entityType: entity.entityType, entityId: entity.entityId, operation: "upsert", payload: entity.payload });
  assert.equal(remote.companionConversations[0].archived, true);
});

test("conversation search identifies the matching message and includes a distant match in its excerpt", () => {
  let { state, thread } = model.createConversation(createInitialState(), { workspaceId: "work", title: "独立主题" });
  const turn = model.beginConversationTurn(state, { conversationId: thread.id, workspaceId: "work", question: "最初的问题" });
  state = model.finishConversationTurn(turn.state, turn.assistant.id, { content: "很长的开头。".repeat(100) + "命中关键词" + "后文".repeat(100), status: "complete" });
  const result = model.listConversations(state, { workspaceId: "work", query: "命中关键词" });
  assert.equal(result.items[0].matchMessageId, turn.assistant.id);
  assert.match(result.items[0].excerpt, /命中关键词/);
  assert.ok(result.items[0].excerpt.length <= 141);
  assert.equal(model.listConversations(state, { query: "独立主题" }).items[0].matchMessageId, undefined, "A title-only result does not invent a message target");
  assert.equal(model.listConversations(state, { query: "" }).items[0].matchMessageId, undefined);
  state.uiSettings.companion.memory.enabled = false;
  assert.equal(model.listConversations(state, { query: "命中关键词" }).total, 0, "Disabled memory does not leak text hits");
});

test("history filters intersect dates, domain, workspace and text, with bounded pages", () => {
  const history = [{ id: "a", title: "订单说明", url: "https://example.test/a", workspaceId: "work", lastVisitedAt: "2026-09-21T12:00:00" },
    { id: "b", title: "订单说明", url: "https://example.test/b", workspaceId: "personal", lastVisitedAt: "2026-09-21T12:00:00" },
    { id: "c", title: "旧说明", url: "https://example.test/c", workspaceId: "work", lastVisitedAt: "2026-09-20T12:00:00" }];
  assert.deepEqual(queryBrowsingHistory(history, { from: "2026-09-21", to: "2026-09-21", website: "example.test", workspaceId: "work", query: "订单" }).items.map(item => item.id), ["a"]);
  assert.equal(queryBrowsingHistory(history, { limit: 1, offset: 1 }).items.length, 1);
  assert.throws(() => queryBrowsingHistory(history, { from: "2026-09-22", to: "2026-09-21" }));
});

test("a streaming request emits before completion; cancellation is owner-scoped and partial text is retained", async () => {
  let state = createInitialState(); let started;
  const ready = new Promise(resolve => { started = resolve; });
  const events = [];
  const service = new ConversationService({ getState: async () => state, mutate: async fn => { state = migrateState(fn(state)).state; return state; },
    publicError: error => ({ code: error.code || "AI_ERROR", message: error.message }),
    generate: async (_id, _question, _context, options) => {
      options.onDelta("已经生成");
      await new Promise(resolve => setTimeout(resolve, 60)); started();
      await new Promise((_resolve, reject) => options.signal.addEventListener("abort", () => reject(Object.assign(new Error("stop"), { code: "CANCELLED" })), { once: true }));
    },
  });
  const promise = service.run({ id: 1, send: value => events.push(value) }, { requestId: "request-one", workspaceId: "work", question: "你好" });
  await ready;
  assert.equal(events.at(-1).text, "已经生成");
  assert.equal(service.cancel(2, "request-one"), false);
  assert.equal(service.cancel(1, "request-one"), true);
  const result = await promise;
  assert.equal(result.error.code, "CANCELLED");
  assert.equal(result.value.messages.at(-1).content, "已经生成");
  assert.equal(result.value.messages.at(-1).status, "cancelled");
  assert.equal(service.pending.size, 0);
  assert.equal(service.busy.size, 0);
});

test("SQLite v19 migration has a consistent old-state backup and rolls back failed commits", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-thread-migration-"));
  const filename = path.join(directory, "state.db");
  let db = new RecordSyncStore(filename, { schemaVersion: 19 });
  t.after(() => { db.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  const old = createInitialState(); old.version = 19; delete old.companionConversations;
  old.companionConversationEntries = [{ id: "preserved", role: "user", content: "旧对话", createdAt: "2026-09-21T00:00:00Z" }];
  db.initialize(old);
  const backup = db.backupBeforeStateMigration(20);
  assert.ok(backup && fs.existsSync(backup));
  const prior = new RecordSyncStore(backup, { schemaVersion: 19 });
  assert.deepEqual(prior.initialize({}).state, old); prior.close();
  const migrated = migrateState(old).state;
  const replaceShortcuts = db._replaceShortcutTables;
  db._replaceShortcutTables = () => { throw new Error("injected disk failure"); };
  assert.throws(() => db.commitState(migrated), /injected disk failure/);
  assert.deepEqual(db.initialize({}).state, old);
  db._replaceShortcutTables = replaceShortcuts;
  db.commitState(migrated); db.close(); db = new RecordSyncStore(filename, { schemaVersion: 20 });
  assert.deepEqual(db.initialize({}).state, migrated);
  assert.equal(db.backupBeforeStateMigration(20), null);
});

test("stop returns even while AI preparation waits and clearing memory cannot resurrect the pending turn", async () => {
  let state = createInitialState(); let begin;
  const ready = new Promise(resolve => { begin = resolve; });
  let complete;
  const blocked = new Promise(resolve => { complete = resolve; });
  const service = new ConversationService({ getState: async () => state, mutate: async fn => { state = fn(state); return state; },
    publicError: error => ({ code: "AI_ERROR", message: error.message }), generate: async () => { begin(); return blocked; } });
  const pending = service.run({ id: 1, send() {} }, { requestId: "prepare", workspaceId: "personal", question: "等待设置" });
  await ready;
  state = { ...state, companionConversations: [], companionConversationEntries: [] };
  service.cancelAll();
  const result = await pending;
  assert.equal(result.error.code, "CANCELLED"); assert.deepEqual(state.companionConversationEntries, []);
  complete({ answer: "迟到的回答" });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(state.companionConversationEntries, []); assert.equal(service.pending.size, 0);
});
