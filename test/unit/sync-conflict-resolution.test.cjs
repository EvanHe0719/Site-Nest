const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const { RecordSyncStore } = require("../../electron/sync/record-sync-store.cjs");

function baseState() {
  return { version: 17, updatedAt: "2026-09-01T00:00:00.000Z", localTasks: [
    { id: "meeting", title: "会面", notes: "原始内容", reminderOffsets: [15], updatedAt: "2026-09-01T00:00:00.000Z" },
    { id: "unrelated", title: "不相关日程", updatedAt: "2026-09-01T00:00:00.000Z" },
  ], uiSettings: { googleSync: { plans: true, settings: true } } };
}

function devices(t, count = 2) {
  return Array.from({ length: count }, (_, index) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-conflict-"));
    const store = new RecordSyncStore(path.join(directory, "state.db"), { deviceName: `Device ${index}` });
    store.initialize(baseState());
    t.after(() => { store.close(); fs.rmSync(directory, { recursive: true, force: true }); });
    return store;
  });
}

function state(store) { return JSON.parse(store.db.prepare("SELECT state_json FROM app_state WHERE id='primary'").get().state_json); }
function edit(store, text) {
  const changed = state(store);
  changed.localTasks[0].notes = text;
  store.commitState(changed);
  return store.pendingOperations().filter((item) => item.entityId === "meeting").at(-1);
}
function remove(store) {
  const changed = state(store);
  changed.localTasks = changed.localTasks.filter((item) => item.id !== "meeting");
  store.commitState(changed);
  return store.pendingOperations().filter((item) => item.entityId === "meeting").at(-1);
}
function resolve(store, strategy) {
  const conflict = store.listConflicts()[0];
  return store.resolveConflict({ id: conflict.id, strategy, reviewToken: conflict.reviewToken });
}

for (const strategy of ["local", "remote", "both"]) {
  test(`two devices converge after ${strategy} record resolution, without overwriting unrelated data`, (t) => {
    const [a, b] = devices(t);
    const left = edit(a, "A 修改");
    const right = edit(b, "B 修改");
    a.applyRemoteOperations([right]);
    b.applyRemoteOperations([left]);
    assert.equal(a.listConflicts().length, 1);
    assert.equal(b.listConflicts().length, 1);
    const result = resolve(a, strategy);
    assert.equal(result.conflicts.length, 0);
    assert.equal(result.queuedCount, strategy === "both" ? 2 : 1);
    const propagated = b.applyRemoteOperations(a.pendingOperations());
    assert.equal(propagated.conflictCount, 0);
    assert.equal(b.listConflicts().length, 0);
    assert.deepEqual(state(b).localTasks, state(a).localTasks);
    assert.equal(state(b).localTasks.find((item) => item.id === "unrelated").title, "不相关日程");
    assert.equal(state(b).localTasks[0].notes, strategy === "remote" ? "B 修改" : "A 修改");
    if (strategy === "both") {
      const duplicate = state(b).localTasks.find((item) => !["meeting", "unrelated"].includes(item.id));
      assert.equal(duplicate.notes, "B 修改");
      assert.deepEqual(duplicate.reminderOffsets, [], "copy must not unexpectedly duplicate reminder notifications");
    }
    assert.equal(b.applyRemoteOperations(a.pendingOperations()).appliedCount, 0);
  });
}

for (const strategy of ["local", "remote"]) {
  test(`delete/update conflict supports ${strategy} choice and survives delayed old edits`, (t) => {
    const [a, b, late] = devices(t, 3);
    const deletion = remove(a);
    const update = edit(b, "另一设备编辑");
    a.applyRemoteOperations([update]);
    b.applyRemoteOperations([deletion]);
    assert.equal(a.listConflicts()[0].localVersion, null);
    assert.equal(b.listConflicts()[0].remoteVersion, null);
    assert.equal(a.listConflicts()[0].canKeepBoth, false);
    resolve(a, strategy);
    b.applyRemoteOperations(a.pendingOperations());
    assert.deepEqual([...state(a).localTasks].sort((x, y) => x.id.localeCompare(y.id)), [...state(b).localTasks].sort((x, y) => x.id.localeCompare(y.id)));
    const resolution = a.pendingOperations().at(-1);
    late.applyRemoteOperations([resolution]);
    late.applyRemoteOperations([update, deletion]);
    assert.equal(late.listConflicts().length, 0);
    assert.equal(state(late).localTasks.some((item) => item.id === "meeting"), strategy === "remote");
    assert.equal(b.listConflicts().length, 0);
  });
}

test("newer remote causal updates apply before older batches without creating conflicts", (t) => {
  const [a, b] = devices(t);
  const first = edit(a, "第一次");
  const second = edit(a, "第二次");
  b.applyRemoteOperations([second, first]);
  assert.equal(state(b).localTasks[0].notes, "第二次");
  assert.equal(b.listConflicts().length, 0);
});

test("conflict preview tokens reject stale local edits and invalid strategies without writes", (t) => {
  const [a, b] = devices(t);
  edit(a, "本机");
  a.applyRemoteOperations([edit(b, "远端")]);
  const preview = a.listConflicts()[0];
  edit(a, "预览后新增修改");
  const pendingBefore = a.pendingOperations().length;
  assert.throws(() => a.resolveConflict({ id: preview.id, strategy: "remote", reviewToken: preview.reviewToken }), { code: "SYNC_CONFLICT_STALE" });
  assert.throws(() => a.resolveConflict({ id: preview.id, strategy: "overwrite-database" }));
  assert.equal(a.pendingOperations().length, pendingBefore);
  assert.equal(state(a).localTasks[0].notes, "预览后新增修改");
  assert.equal(a.listConflicts().length, 1);
  assert.equal(a.listConflicts()[0].localVersion.notes, "预览后新增修改");
});

test("resolution transaction rolls back state, queue and conflict marker together", (t) => {
  const [a, b] = devices(t);
  edit(a, "本机");
  a.applyRemoteOperations([edit(b, "远端")]);
  const before = state(a);
  const pending = a.pendingOperations();
  a.db.exec("CREATE TRIGGER fail_resolution BEFORE UPDATE ON sync_conflicts BEGIN SELECT RAISE(ABORT, 'test failure'); END");
  assert.throws(() => resolve(a, "remote"), /test failure/);
  assert.deepEqual(state(a), before);
  assert.deepEqual(a.pendingOperations(), pending);
  assert.equal(a.listConflicts().length, 1);
});

test("simultaneous different resolutions become a new reviewable conflict instead of silently winning", (t) => {
  const [a, b] = devices(t);
  const left = edit(a, "A");
  const right = edit(b, "B");
  a.applyRemoteOperations([right]);
  b.applyRemoteOperations([left]);
  resolve(a, "local");
  resolve(b, "local");
  a.applyRemoteOperations(b.pendingOperations());
  b.applyRemoteOperations(a.pendingOperations());
  assert.equal(a.listConflicts().length, 1);
  assert.equal(b.listConflicts().length, 1);
  resolve(a, "remote");
  b.applyRemoteOperations(a.pendingOperations());
  assert.deepEqual(state(a).localTasks, state(b).localTasks);
  assert.equal(b.listConflicts().length, 0);
});

test("reviewing the newest branch closes superseded older conflicts but preserves an unreviewed third device", (t) => {
  const [a, b, c] = devices(t, 3);
  edit(a, "本机");
  a.applyRemoteOperations([edit(b, "B 第一次"), edit(b, "B 第二次"), edit(c, "C 独立修改")]);
  assert.equal(a.listConflicts().length, 3);
  const newestB = a.listConflicts().find((item) => item.remoteVersion.notes === "B 第二次");
  a.resolveConflict({ id: newestB.id, strategy: "remote", reviewToken: newestB.reviewToken });
  assert.equal(a.listConflicts().length, 1);
  assert.equal(a.listConflicts()[0].remoteVersion.notes, "C 独立修改");
  assert.equal(state(a).localTasks[0].notes, "B 第二次");
});

test("causal metadata persists through reopen and snapshots, including tombstones", (t) => {
  const [a, b] = devices(t);
  const earlier = edit(a, "旧内容");
  remove(a);
  a.close();
  a.open();
  const snapshot = { ...a.createSnapshot(), id: "test-snapshot" };
  assert.ok(snapshot.tombstones[0].versionVector);
  b.applySnapshot(snapshot);
  b.applyRemoteOperations([earlier]);
  assert.equal(state(b).localTasks.some((item) => item.id === "meeting"), false);
  assert.equal(b.listConflicts().length, 0);
});

function downgradeFixtureToV1(store) {
  for (const table of ["sync_entities", "sync_tombstones", "sync_outbox"]) store.db.exec(`ALTER TABLE ${table} DROP COLUMN vector_json`);
  store.db.exec("PRAGMA user_version=1");
}

test("schema 1 migration first makes a consistent local backup including committed WAL records", (t) => {
  const [store] = devices(t, 1);
  edit(store, "升级前的重要内容");
  downgradeFixtureToV1(store);
  store._migrate();
  assert.equal(store.db.prepare("PRAGMA user_version").get().user_version, 2);
  assert.ok(store.migrationBackupPath.startsWith(store.filePath + ".pre-migration-v1-"));
  const backup = new DatabaseSync(store.migrationBackupPath, { readOnly: true });
  try {
    assert.equal(backup.prepare("PRAGMA user_version").get().user_version, 1);
    const oldState = JSON.parse(backup.prepare("SELECT state_json FROM app_state WHERE id='primary'").get().state_json);
    assert.equal(oldState.localTasks[0].notes, "升级前的重要内容");
    assert.equal(backup.prepare("SELECT COUNT(*) count FROM sync_outbox").get().count, 1);
    assert.equal(backup.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  } finally { backup.close(); }
  const backupPath = store.migrationBackupPath;
  store._migrate();
  assert.equal(store.migrationBackupPath, backupPath, "opening the current schema must not create another migration backup");
});

test("failed schema migration rolls back every column and version change while preserving its backup", (t) => {
  const [store] = devices(t, 1);
  downgradeFixtureToV1(store);
  const prepare = store.db.prepare.bind(store.db);
  store.db.prepare = (sql) => {
    if (sql === "PRAGMA table_info(sync_tombstones)") throw new Error("injected DDL failure");
    return prepare(sql);
  };
  assert.throws(() => store._migrate(), /injected DDL failure/);
  store.db.prepare = prepare;
  assert.equal(store.db.prepare("PRAGMA user_version").get().user_version, 1);
  for (const table of ["sync_entities", "sync_tombstones", "sync_outbox"]) {
    assert.equal(store.db.prepare(`PRAGMA table_info(${table})`).all().some((column) => column.name === "vector_json"), false);
  }
  assert.ok(fs.existsSync(store.migrationBackupPath));
  assert.equal(state(store).localTasks[0].notes, "原始内容");
});

test("turning off a sync category never turns its records into cloud deletions", (t) => {
  const [a, b] = devices(t);
  const disabled = state(a);
  disabled.uiSettings.googleSync.plans = false;
  a.commitState(disabled);
  assert.equal(a.pendingOperations().some((operation) => operation.entityType === "task"), false);
  b.applyRemoteOperations(a.pendingOperations());
  assert.equal(state(b).localTasks.length, 2);
  disabled.localTasks[0].notes = "暂停同步期间修改";
  a.commitState(disabled);
  assert.equal(a.pendingOperations().some((operation) => operation.entityType === "task"), false);
  disabled.uiSettings.googleSync.plans = true;
  a.commitState(disabled);
  const task = a.pendingOperations().find((operation) => operation.entityType === "task");
  assert.equal(task.operation, "update");
  assert.equal(task.payload.notes, "暂停同步期间修改");
});

test("disabling a category pauses pre-existing outbox edits until it is enabled again", (t) => {
  const [a] = devices(t, 1);
  const original = edit(a, "待上传修改");
  const disabled = state(a);
  disabled.uiSettings.googleSync.plans = false;
  a.commitState(disabled);
  assert.equal(a.pendingOperations().some((operation) => operation.operationId === original.operationId), false);
  assert.equal(a.createSnapshot().entities.some((entity) => entity.entityType === "task"), false, "snapshot creation must not bypass upload pause");
  assert.equal(a.runtimeSummary().pausedUploadCount, 1);
  disabled.uiSettings.googleSync.plans = true;
  a.commitState(disabled);
  assert.equal(a.pendingOperations().some((operation) => operation.operationId === original.operationId), true);
  assert.equal(a.runtimeSummary().pausedUploadCount, 0);
});

test("disabled category defers incoming edits, survives restart, and replays after re-enable", (t) => {
  const [a, b] = devices(t);
  const disabled = state(a);
  disabled.uiSettings.googleSync.plans = false;
  a.commitState(disabled);
  const remote = edit(b, "关闭期间远端编辑");
  assert.equal(a.applyRemoteOperations([remote]).appliedCount, 0);
  assert.equal(state(a).localTasks[0].notes, "原始内容");
  assert.equal(a.hasAppliedOperation(remote.operationId), false);
  assert.equal(a.runtimeSummary().pendingApplyCount, 1);
  a.close(); a.open();
  assert.equal(a.applyDeferredOperations().appliedCount, 0);
  const enabled = state(a);
  enabled.uiSettings.googleSync.plans = true;
  a.commitState(enabled);
  const replay = a.applyDeferredOperations();
  assert.equal(replay.appliedCount, 1);
  assert.equal(replay.state.localTasks[0].notes, "关闭期间远端编辑");
  assert.equal(a.hasAppliedOperation(remote.operationId), true);
  assert.equal(a.runtimeSummary().pendingApplyCount, 0);
  assert.equal(a.applyRemoteOperations([remote]).appliedCount, 0);
});
