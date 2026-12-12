const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createInitialState } = require("../../electron/state-model.cjs");
const { DataSafetyService, portableState, encryptBackup, decryptBackup, buildPreview, diagnosticReport, digest } = require("../../electron/data-safety.cjs");
const { registerDataSafetyIpc } = require("../../electron/data-safety-ipc.cjs");
const PASSWORD = "test-only-long-backup-password";
const NOW = "2026-09-08T08:00:00.000Z";
function sampleState() {
  const state = createInitialState({ now: NOW });
  state.uiSettings.siteLibrary.groups = [{ id: "tools", name: "工作工具" }];
  state.bookmarks = [{ id: "example", name: "私人书签", url: "https://example.com/", folder: "" }];
  state.companionMemoryFacts = [{ id: "memory-one", content: "我主动保存的测试密码 dragon-test-123", createdAt: NOW, updatedAt: NOW, source: "explicit", workspaceId: "personal" }];
  return state;
}
async function temp(t) { const directory = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-backup-test-")); t.after(() => fs.rm(directory, { recursive: true, force: true })); return directory; }

test("backup round-trips private records using authenticated encryption; no machine secrets exported", async () => {
  const state = sampleState();
  state.apiKey = "machine-api-secret";
  state.connectorConnections = [{ secretRef: "secret-location" }];
  state.uiSettings.extensionSecret = "extension-vault";
  const envelope = await encryptBackup(state, PASSWORD, { appVersion: "0.5.19", now: NOW });
  const raw = JSON.stringify(envelope);
  for (const secret of ["私人书签", "dragon-test-123", "machine-api-secret", "secret-location", "extension-vault", PASSWORD]) assert.ok(!raw.includes(secret));
  const decoded = await decryptBackup(raw, PASSWORD);
  assert.equal(decoded.appVersion, "0.5.19");
  assert.equal(decoded.state.bookmarks[0].name, "私人书签");
  assert.match(JSON.stringify(decoded.state.companionMemoryFacts), /dragon-test-123/);
  assert.equal(decoded.state.apiKey, undefined);
  assert.equal(decoded.state.connectorConnections, undefined);
  assert.equal(decoded.state.uiSettings.extensionSecret, undefined);
});

test("wrong password, tampering, bad format and short passwords fail before restore", async () => {
  const envelope = await encryptBackup(sampleState(), PASSWORD);
  await assert.rejects(decryptBackup(JSON.stringify(envelope), "wrong-password-long"), { code: "BACKUP_UNLOCK" });
  const modified = { ...envelope, data: `${envelope.data[0] === "A" ? "B" : "A"}${envelope.data.slice(1)}` };
  await assert.rejects(decryptBackup(JSON.stringify(modified), PASSWORD), { code: "BACKUP_UNLOCK" });
  await assert.rejects(decryptBackup("{}", PASSWORD), { code: "BACKUP_FORMAT" });
  await assert.rejects(encryptBackup(sampleState(), "short"), { code: "BACKUP_PASSWORD" });
});

test("backup rejects future schemas and records that migration would discard", async () => {
  const future = sampleState(); future.version = 10000;
  await assert.rejects(encryptBackup(future, PASSWORD), { code: "BACKUP_SCHEMA" });
  const invalid = sampleState(); invalid.bookmarks.push({ id: "invalid", url: "file:///private" });
  await assert.rejects(encryptBackup(invalid, PASSWORD), { code: "BACKUP_INVALID_RECORDS" });
});

test("preview describes additions, modifications and removals without returning private records", () => {
  const current = sampleState(), incoming = sampleState();
  incoming.bookmarks = [{ ...current.bookmarks[0], name: "new name" }, { id: "new", name: "added" }];
  incoming.companionMemoryFacts = [];
  const preview = buildPreview(current, portableState(incoming));
  assert.deepEqual(preview.rows.find((row) => row.key === "bookmarks"), { key: "bookmarks", label: "书签", before: 1, after: 2, added: 1, removed: 0, changed: 1 });
  assert.equal(preview.rows.find((row) => row.key === "companionMemoryFacts").removed, 1);
  assert.ok(!JSON.stringify(preview).includes("dragon-test-123"));
  assert.match(preview.warning, /替换/);
});

test("restore first writes encrypted recovery, preserves machine settings, pauses automation", async (t) => {
  const directory = await temp(t);
  let current = sampleState();
  current.connectorConnections = [{ id: "local-connection", connectorType: "zoho-desk", secretReference: "keep-on-machine" }];
  current.uiSettings.machineFlag = "keep";
  const original = structuredClone(current);
  let calls = 0;
  const service = new DataSafetyService({ getState: async () => current, commitState: async (next, options) => { assert.equal(options.expectedDigest, digest(current)); const recovery = await decryptBackup(await fs.readFile(options.recoveryPath, "utf8"), PASSWORD); assert.equal(recovery.state.bookmarks[0].name, original.bookmarks[0].name); current = next; calls++; }, backupDirectory: path.join(directory, "backups"), appVersion: "0.5.19" });
  const source = sampleState(); source.bookmarks[0].name = "另一台电脑";
  const sourceFile = path.join(directory, "transfer.qiyebackup");
  await fs.writeFile(sourceFile, JSON.stringify(await encryptBackup(source, PASSWORD)));
  const preview = await service.previewFile(sourceFile, PASSWORD);
  assert.equal(calls, 0);
  const result = await service.restore(preview.previewId, PASSWORD);
  assert.equal(calls, 1);
  assert.equal(current.bookmarks[0].name, "另一台电脑");
  assert.equal(current.connectorConnections[0].secretReference, "keep-on-machine");
  assert.equal(current.uiSettings.machineFlag, "keep");
  assert.ok(Object.values(current.automations).every((config) => config.enabled === false));
  assert.ok(current.userScripts.every((script) => script.enabled === false));
  assert.equal(result.restored, true);
  assert.equal((await fs.readdir(path.join(directory, "backups"))).length, 1);
  await assert.rejects(service.restore(preview.previewId, PASSWORD), { code: "BACKUP_EXPIRED" });
});

test("preview does not restore changed local data or expired requests", async (t) => {
  const directory = await temp(t);
  let current = sampleState(), time = 1000, calls = 0;
  const service = new DataSafetyService({ getState: async () => current, commitState: async () => { calls++; }, backupDirectory: path.join(directory, "backups"), appVersion: "0.5.19", now: () => time });
  const file = path.join(directory, "sample.qiyebackup");
  await service.exportFile(file, PASSWORD);
  let preview = await service.previewFile(file, PASSWORD);
  current.bookmarks[0].name = "刚修改";
  await assert.rejects(service.restore(preview.previewId, PASSWORD), { code: "BACKUP_STALE" });
  preview = await service.previewFile(file, PASSWORD);
  time += 10 * 60 * 1000 + 1;
  await assert.rejects(service.restore(preview.previewId, PASSWORD), { code: "BACKUP_EXPIRED" });
  assert.equal(calls, 0);
  assert.equal(current.bookmarks[0].name, "刚修改");
});

test("restore returns the host's committed state rather than an outdated draft", async (t) => {
  const directory = await temp(t);
  let current = sampleState();
  const service = new DataSafetyService({ getState: async () => current, commitState: async (next) => {
    current = { ...next, updatedAt: "2026-09-09T12:00:00.000Z" };
    return current;
  }, backupDirectory: path.join(directory, "backups"), appVersion: "0.5.19" });
  const file = path.join(directory, "committed.qiyebackup");
  await service.exportFile(file, PASSWORD);
  const preview = await service.previewFile(file, PASSWORD);
  assert.match(preview.warning, /未提交的网页表单将丢失/);
  const result = await service.restore(preview.previewId, PASSWORD);
  assert.equal(result.state.updatedAt, current.updatedAt);
});

test("failed recovery backup prevents commit", async (t) => {
  const directory = await temp(t);
  const blocked = path.join(directory, "not-a-directory"); await fs.writeFile(blocked, "blocked");
  const current = sampleState(); let calls = 0;
  const service = new DataSafetyService({ getState: async () => current, commitState: async () => { calls++; }, backupDirectory: blocked, appVersion: "0.5.19" });
  const file = path.join(directory, "sample.qiyebackup"); await service.exportFile(file, PASSWORD);
  const preview = await service.previewFile(file, PASSWORD);
  await assert.rejects(service.restore(preview.previewId, PASSWORD));
  assert.equal(calls, 0);
});

test("diagnostics omit free-form error text, secrets, URLs, paths and personal content", () => {
  const state = sampleState();
  state.automations.naixi = { enabled: true, status: "error", message: "token=never-export; https://private.example/password", runs: [{ timestamp: NOW, status: "error", errorCode: "RAW-SECRET", message: "password-secret" }] };
  const report = diagnosticReport({ appVersion: "0.5.19", versions: { electron: "44.0.0", chrome: "152.0.1", node: "24.0.0" }, platform: "win32", arch: "x64", osRelease: "10.0.12345", state, errorLog: JSON.stringify({ timestamp: NOW, phase: "save", code: "EPIPE", message: "C:\\Users\\private\\token=never-export" }), now: NOW });
  const raw = JSON.stringify(report);
  for (const secret of ["never-export", "private.example", "password-secret", "RAW-SECRET", "dragon-test", "Users", "私人书签"]) assert.ok(!raw.includes(secret));
  assert.equal(report.recentErrors[0].code, "EPIPE");
  assert.equal(report.checkins.naixi.status, "error");
  assert.equal(report.checkins.naixi.recentRuns[0].code, "UNKNOWN");
});

test("backup IPC denies external webContents and subframes before opening dialogs", async () => {
  const handlers = new Map(), frame = {}, sender = { mainFrame: frame };
  let dialogs = 0;
  registerDataSafetyIpc({ ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) }, dialog: { showSaveDialog: async () => { dialogs++; return { canceled: true }; } }, app: { getPath: () => os.tmpdir(), getVersion: () => "0.5.19" }, getMainWindow: () => ({ isDestroyed: () => false, webContents: sender }), getState: async () => sampleState(), commitState: async () => {} });
  const handler = handlers.get("data-safety:export");
  await assert.rejects(handler({ sender: {}, senderFrame: frame }), /设置界面/);
  await assert.rejects(handler({ sender, senderFrame: {} }), /设置界面/);
  assert.equal(dialogs, 0);
  assert.deepEqual(await handler({ sender, senderFrame: frame }), { cancelled: true });
  assert.equal(dialogs, 1);
});
