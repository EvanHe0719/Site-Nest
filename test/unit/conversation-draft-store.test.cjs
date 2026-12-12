const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const { RecordSyncStore } = require("../../electron/sync/record-sync-store.cjs");
const { ConversationDraftStore, MAX_DRAFT_LENGTH } = require("../../electron/companion/conversation-draft-store.cjs");
const { ConversationService } = require("../../electron/companion/conversation-service.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const { buildSyncEntities } = require("../../electron/sync/entity-adapters.cjs");
const { createSafeSnapshot } = require("../../electron/google-drive-sync-data.cjs");
const { portableState } = require("../../electron/data-safety.cjs");

function fixture(t, { drafts = true, generate = async () => ({ answer: "隔离回答" }) } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-conversation-drafts-"));
  const filePath = path.join(directory, "site-nest.db");
  const initial = createInitialState({ defaultSites: [] });
  initial.companionConversations = [
    { id: "personal-a", workspaceId: "personal", title: "个人A", archived: false },
    { id: "personal-b", workspaceId: "personal", title: "个人B", archived: false },
    { id: "work-a", workspaceId: "work", title: "工作A", archived: false },
  ].map(thread => ({ ...thread, createdAt: "2026-10-01T00:00:00.000Z", updatedAt: "2026-10-01T00:00:00.000Z" }));
  const value = { directory, filePath, state: initial, primary: new RecordSyncStore(filePath), drafts: null };
  let pending = Promise.resolve();
  value.queue = operation => { pending = pending.catch(() => undefined).then(operation); return pending; };
  value.primary.initialize(initial);
  const makeDraftStore = () => new ConversationDraftStore({ db: value.primary.open(), databasePath: filePath });
  if (drafts) value.drafts = makeDraftStore();
  value.reopen = () => {
    value.primary.close();
    value.primary = new RecordSyncStore(filePath);
    value.state = value.primary.initialize({}).state;
    value.drafts = makeDraftStore();
  };
  value.service = new ConversationService({
    getState: async () => value.state,
    mutate: fn => value.queue(() => {
      const state = fn(value.state);
      value.primary.commitState(state);
      value.state = state;
      return state;
    }),
    getDraftStore: () => value.drafts,
    queueDraft: value.queue,
    generate,
    publicError: error => ({ code: "AI_ERROR", message: error.message }),
  });
  t.after(() => { value.primary.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  return value;
}

test("drafts persist by workspace and conversation without entering app state, sync or portable data", async t => {
  const value = fixture(t);
  const stateBefore = JSON.stringify(value.primary.readState());
  const cases = [
    { workspaceId: "personal", id: "personal-a", text: "本机草稿-个人A-secret" },
    { workspaceId: "personal", id: "personal-b", text: "本机草稿-个人B-secret" },
    { workspaceId: "work", id: "work-a", text: "本机草稿-工作A-secret" },
    { workspaceId: "personal", text: "本机草稿-未建个人-secret" },
    { workspaceId: "work", text: "本机草稿-未建工作-secret" },
    { workspaceId: "research", text: "本机草稿-未建研究-secret" },
  ];
  for (const item of cases) {
    const saved = await value.service.draft("draft-set", { ...item, expectedRevision: 0 });
    assert.equal(saved.applied, true);
    assert.equal(saved.revision, 1);
    assert.equal(saved.localOnly, true);
  }
  assert.equal(JSON.stringify(value.primary.readState()), stateBefore, "Autosave does not mutate synchronized application state");
  assert.deepEqual(value.primary.pendingOperations(), [], "Draft autosave does not enqueue a cloud operation");
  for (const serialized of [
    JSON.stringify([...buildSyncEntities(value.state).values()]),
    JSON.stringify(createSafeSnapshot(value.state)),
    JSON.stringify(portableState(value.state)),
  ]) assert.equal(serialized.includes("本机草稿-"), false);
  const backups = fs.readdirSync(value.directory).filter(name => name.includes(".pre-conversation-drafts-"));
  assert.equal(backups.length, 1);
  value.reopen();
  for (const item of cases) {
    const restored = await value.service.draft("draft-get", item);
    assert.equal(restored.text, item.text);
    assert.equal(restored.revision, 1);
    assert.ok(restored.updatedAt);
  }
  assert.equal(fs.readdirSync(value.directory).filter(name => name.includes(".pre-conversation-drafts-")).length, 1, "Reopening an up-to-date local schema creates no redundant migration backup");
  assert.equal(value.primary.db.prepare("PRAGMA user_version").get().user_version, 2, "The independent local schema leaves the record-sync schema version unchanged");
});

test("draft compare-and-swap rejects late saves and stale clear operations, including after restart", t => {
  const value = fixture(t);
  const key = { workspaceId: "personal", id: "personal-a" };
  const original = value.drafts.set({ ...key, text: "即将发送", expectedRevision: 0 });
  const newer = value.drafts.set({ ...key, text: "发送期间输入的新草稿", expectedRevision: original.revision });
  const staleClear = value.drafts.set({ ...key, text: "", expectedRevision: original.revision });
  assert.equal(staleClear.applied, false);
  assert.equal(staleClear.conflict, true);
  assert.equal(staleClear.text, newer.text);
  const cleared = value.drafts.set({ ...key, text: "", expectedRevision: newer.revision });
  value.reopen();
  const lateSave = value.drafts.set({ ...key, text: newer.text, expectedRevision: newer.revision });
  assert.equal(lateSave.applied, false);
  assert.equal(lateSave.text, "");
  assert.equal(lateSave.revision, cleared.revision);
  const emptyKey = { workspaceId: "research" };
  const emptyClear = value.drafts.set({ ...emptyKey, text: "", expectedRevision: 0 });
  assert.equal(emptyClear.revision, 1, "Even clearing an initially empty editor records a revision barrier");
  assert.equal(value.drafts.set({ ...emptyKey, text: "迟到的首稿", expectedRevision: 0 }).applied, false);
});

test("draft storage preserves original whitespace and enforces explicit length and revision boundaries", t => {
  const { drafts } = fixture(t);
  const key = { workspaceId: "personal" };
  const text = " \n" + "稿".repeat(MAX_DRAFT_LENGTH - 4) + "\t ";
  assert.equal(text.length, MAX_DRAFT_LENGTH);
  const saved = drafts.set({ ...key, text, expectedRevision: 0 });
  assert.equal(saved.text, text);
  assert.throws(() => drafts.set({ ...key, text: text + "多", expectedRevision: saved.revision }), { code: "DRAFT_TOO_LONG" });
  assert.equal(drafts.get(key).text, text, "An oversized save does not truncate or replace the existing draft");
  for (const invalid of [undefined, null, 123, {}]) {
    assert.throws(() => drafts.set({ ...key, text: invalid, expectedRevision: saved.revision }), { code: "INVALID_DRAFT_TEXT" });
  }
  for (const expectedRevision of [undefined, -1, 1.5, "1", Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => drafts.set({ ...key, text: "", expectedRevision }), { code: "INVALID_DRAFT_REVISION" });
  }
  assert.equal(drafts.get(key).revision, saved.revision);
});

test("draft service rejects invalid scopes and cross-workspace ownership for reads, writes and moves", async t => {
  const { service, drafts } = fixture(t);
  await service.draft("draft-set", { workspaceId: "work", id: "work-a", text: "工作区私有草稿", expectedRevision: 0 });
  for (const action of ["draft-get", "draft-set", "draft-move"]) {
    await assert.rejects(service.draft(action, { workspaceId: "personal", id: "work-a", text: "越界", expectedRevision: 1, expectedTargetRevision: 0 }), { code: "CONVERSATION_NOT_FOUND" });
    await assert.rejects(service.draft(action, { workspaceId: "work", id: "missing", text: "不存在", expectedRevision: 0, expectedTargetRevision: 0 }), { code: "CONVERSATION_NOT_FOUND" });
    await assert.rejects(service.draft(action, { workspaceId: "unknown", id: "work-a" }), { code: "INVALID_WORKSPACE" });
  }
  await assert.rejects(service.draft("draft-get", { workspaceId: "personal", id: "../work-a" }), { code: "INVALID_DRAFT_ID" });
  await assert.rejects(service.draft("draft-get", { workspaceId: "personal", id: 42 }), { code: "INVALID_DRAFT_ID" });
  await assert.rejects(service.draft("draft-move", { workspaceId: "personal", expectedRevision: 0, expectedTargetRevision: 0 }), { code: "INVALID_DRAFT_ID" });
  assert.equal(drafts.get({ workspaceId: "work", id: "work-a" }).text, "工作区私有草稿");
});

test("archiving and disabling saved history retain local drafts, and draft input is never supplied to AI", async t => {
  const generated = [];
  const value = fixture(t, { generate: async (_id, question, _context, options) => {
    generated.push({ question, history: options.history });
    throw new Error("隔离连接失败");
  } });
  const key = { workspaceId: "personal", id: "personal-a" };
  const saved = await value.service.draft("draft-set", { ...key, text: "仅保存在本机的未发送问题", expectedRevision: 0 });
  await value.service.manage("update", { ...key, expectedUpdatedAt: value.state.companionConversations.find(thread => thread.id === key.id).updatedAt, archived: true });
  const lateSave = await value.service.draft("draft-set", { ...key, text: "归档前在途的草稿修改", expectedRevision: saved.revision });
  assert.equal(lateSave.applied, true, "An archive action does not silently discard a save already queued by the editor");
  await value.service.manage("update", { ...key, expectedUpdatedAt: value.state.companionConversations.find(thread => thread.id === key.id).updatedAt, archived: false });
  value.state = { ...value.state, uiSettings: { ...value.state.uiSettings, companion: { ...value.state.uiSettings.companion, memory: { ...value.state.uiSettings.companion.memory, enabled: false } } } };
  value.primary.commitState(value.state);
  value.reopen();
  assert.equal((await value.service.draft("draft-get", key)).text, lateSave.text);
  const response = await value.service.run({ id: 1, send() {} }, { requestId: "draft-is-not-a-prompt", workspaceId: key.workspaceId, conversationId: key.id, question: "明确提交的问题" });
  assert.equal(response.ok, false);
  assert.deepEqual(generated, [{ question: "明确提交的问题", history: [] }]);
  assert.equal((await value.service.draft("draft-get", key)).text, lateSave.text, "A failed send does not clear or replace unsent local input");
  assert.deepEqual(value.state.companionConversationEntries, []);
});

test("moving an unthreaded draft is atomic and never overwrites a destination or resurrects the source", t => {
  const { drafts } = fixture(t);
  const sourceKey = { workspaceId: "personal" };
  const targetKey = { workspaceId: "personal", id: "personal-a" };
  const source = drafts.set({ ...sourceKey, text: "未建主题草稿", expectedRevision: 0 });
  const originalWrite = drafts._write;
  drafts._write = function (key, ...args) {
    if (!key.id) throw new Error("injected source-clear failure");
    return originalWrite.call(this, key, ...args);
  };
  assert.throws(() => drafts.move({ ...targetKey, expectedRevision: source.revision, expectedTargetRevision: 0 }), /injected source-clear failure/);
  drafts._write = originalWrite;
  assert.equal(drafts.get(sourceKey).text, source.text);
  assert.equal(drafts.get(targetKey).revision, 0, "Failure after copying the destination rolls back that write too");
  const moved = drafts.move({ ...targetKey, expectedRevision: source.revision, expectedTargetRevision: 0 });
  assert.equal(moved.applied, true);
  assert.equal(moved.source.text, "");
  assert.equal(moved.draft.text, source.text);
  assert.equal(drafts.set({ ...sourceKey, text: "迟到的旧稿", expectedRevision: source.revision }).applied, false);
  const nextSource = drafts.set({ ...sourceKey, text: "另一份草稿", expectedRevision: moved.source.revision });
  const conflict = drafts.move({ ...targetKey, expectedRevision: nextSource.revision, expectedTargetRevision: moved.draft.revision });
  assert.equal(conflict.applied, false, "Even the matching destination revision cannot authorize overwriting its existing draft");
  assert.equal(drafts.get(sourceKey).text, nextSource.text);
  assert.equal(drafts.get(targetKey).text, source.text);
});

test("draft migration backs up committed WAL state and rolls back all schema changes on failure", t => {
  const value = fixture(t, { drafts: false });
  value.primary.db.exec("CREATE TABLE draft_migration_wal_fixture(value TEXT); INSERT INTO draft_migration_wal_fixture VALUES('committed-in-WAL');");
  const realDb = value.primary.db;
  const failingDb = {
    prepare: sql => realDb.prepare(sql),
    exec: sql => {
      realDb.exec(sql);
      if (sql.includes("CREATE TABLE IF NOT EXISTS qiye_conversation_drafts")) throw new Error("injected migration failure");
    },
  };
  assert.throws(() => new ConversationDraftStore({ db: failingDb, databasePath: value.filePath }), /injected migration failure/);
  assert.equal(realDb.prepare("SELECT 1 FROM sqlite_master WHERE name='qiye_conversation_draft_meta'").get(), undefined);
  assert.equal(realDb.prepare("SELECT 1 FROM sqlite_master WHERE name='qiye_conversation_drafts'").get(), undefined);
  assert.deepEqual(value.primary.readState(), value.state);
  const backups = fs.readdirSync(value.directory).filter(name => name.includes(".pre-conversation-drafts-"));
  assert.equal(backups.length, 1);
  const prior = new DatabaseSync(path.join(value.directory, backups[0]), { readOnly: true });
  try {
    assert.equal(prior.prepare("SELECT value FROM draft_migration_wal_fixture").get().value, "committed-in-WAL");
    assert.equal(prior.prepare("SELECT 1 FROM sqlite_master WHERE name='qiye_conversation_drafts'").get(), undefined);
    assert.deepEqual(JSON.parse(prior.prepare("SELECT state_json FROM app_state WHERE id='primary'").get().state_json), value.state);
  } finally { prior.close(); }
  value.drafts = new ConversationDraftStore({ db: realDb, databasePath: value.filePath });
  assert.equal(value.drafts.get({ workspaceId: "personal" }).text, "");
});

test("clearing drafts retains revision barriers for all new spaces and reports counts without text", t => {
  const value = fixture(t);
  const keys = [{ workspaceId: "personal", id: "personal-a" }, { workspaceId: "work" }];
  for (const key of keys) value.drafts.set({ ...key, text: "未发送内容", expectedRevision: 0 });
  assert.equal(value.drafts.countNonEmpty(), 2);
  assert.equal(value.drafts.countNonEmpty("personal"), 1);
  assert.equal(value.drafts.countNonEmpty("research"), 0);
  assert.throws(() => value.drafts.countNonEmpty("invalid"), { code: "INVALID_WORKSPACE" });
  assert.deepEqual(value.drafts.clearAll(), { clearedCount: 2 });
  assert.equal(value.drafts.countNonEmpty(), 0);
  value.reopen();
  for (const key of keys) {
    const cleared = value.drafts.get(key);
    assert.equal(cleared.text, "");
    assert.equal(cleared.revision, 2);
    assert.equal(value.drafts.set({ ...key, text: "迟到旧内容", expectedRevision: 1 }).applied, false);
  }
  for (const workspaceId of ["personal", "work", "research"]) {
    const cleared = value.drafts.get({ workspaceId });
    assert.equal(cleared.text, "");
    assert.ok(cleared.revision >= 1);
    assert.equal(value.drafts.set({ workspaceId, text: "迟到未建草稿", expectedRevision: 0 }).applied, false);
  }
});

test("draft cleanup and removal of conversation state commit together or roll back together", t => {
  const value = fixture(t);
  const key = { workspaceId: "personal", id: "personal-a" };
  const saved = value.drafts.set({ ...key, text: "和主题一起清除的草稿", expectedRevision: 0 });
  const clearedState = { ...value.state, companionConversations: [], companionConversationEntries: [], companionMemoryFacts: [] };
  assert.throws(() => value.primary.commitState(clearedState, { beforeCommit: () => {
    value.drafts.clearAll();
    throw new Error("injected clear transaction failure");
  } }), /injected clear transaction failure/);
  assert.deepEqual(value.primary.readState(), value.state);
  assert.deepEqual(value.drafts.get(key), { text: saved.text, revision: saved.revision, updatedAt: saved.updatedAt, localOnly: true, maxLength: 4000 });
  assert.equal(value.drafts.get({ workspaceId: "research" }).revision, 0, "Failed outer commit also rolls back newly created clear barriers");
  value.primary.commitState(clearedState, { beforeCommit: () => value.drafts.clearAll() });
  assert.deepEqual(value.primary.readState().companionConversations, []);
  assert.equal(value.drafts.countNonEmpty(), 0);
  assert.equal(value.drafts.get(key).revision, saved.revision + 1);
});

test("queued draft requests validate ownership after clear and cannot resurrect any cleared new-space input", async t => {
  const value = fixture(t);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  value.queue(() => gate);
  const firstSave = value.service.draft("draft-set", { workspaceId: "personal", id: "personal-a", text: "清除前已排队", expectedRevision: 0 });
  const clear = value.queue(() => {
    const state = { ...value.state, companionConversations: [], companionConversationEntries: [], companionMemoryFacts: [] };
    value.primary.commitState(state, { beforeCommit: () => value.drafts.clearAll() });
    value.state = state;
  });
  const lateThread = value.service.draft("draft-set", { workspaceId: "personal", id: "personal-a", text: "清除后到达", expectedRevision: 1 });
  const lateRead = value.service.draft("draft-get", { workspaceId: "personal", id: "personal-a" });
  const lateNew = value.service.draft("draft-set", { workspaceId: "research", text: "旧页面尚未保存的草稿", expectedRevision: 0 });
  const rejectedThread = assert.rejects(lateThread, { code: "CONVERSATION_NOT_FOUND" });
  const rejectedRead = assert.rejects(lateRead, { code: "CONVERSATION_NOT_FOUND" });
  release();
  assert.equal((await firstSave).applied, true);
  await clear;
  await Promise.all([rejectedThread, rejectedRead]);
  assert.equal((await lateNew).applied, false);
  assert.equal(value.drafts.countNonEmpty(), 0);
});
