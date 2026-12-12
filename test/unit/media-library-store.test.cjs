const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const { RecordSyncStore } = require("../../electron/sync/record-sync-store.cjs");
const { LibraryStore, canonicalSourceUrl } = require("../../electron/media/library-store.cjs");

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-media-store-"));
  const databasePath = path.join(directory, "state.db");
  const sync = new RecordSyncStore(databasePath);
  sync.initialize({ version: 20, localTasks: [], browserTabs: [], uiSettings: {} });
  t.after(() => { sync.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  const store = new LibraryStore({ db: sync.db, databasePath });
  return { directory, databasePath, sync, store };
}

test("media migration makes a consistent WAL-aware backup and keeps sync schema and app_state unchanged", (t) => {
  const { sync, store } = fixture(t);
  assert.equal(sync.db.prepare("PRAGMA user_version").get().user_version, 2);
  assert.equal(sync.db.prepare("SELECT version FROM qiye_media_meta").get().version, 1);
  assert.ok(fs.existsSync(store.migrationBackupPath));
  const backup = new DatabaseSync(store.migrationBackupPath);
  try {
    assert.deepEqual(backup.prepare("SELECT state_json FROM app_state").get(), sync.db.prepare("SELECT state_json FROM app_state").get());
    assert.equal(backup.prepare("SELECT 1 FROM sqlite_master WHERE name='qiye_media_items'").get(), undefined);
  } finally { backup.close(); }
  const before = sync.readState();
  const outbox = sync.pendingOperations();
  store.upsertItem({ kind: "video", status: "completed", title: "本地视频", sourceUrl: "https://www.douyin.com/video/123456789", filePath: path.join(path.dirname(sync.filePath), "video.mp4") });
  assert.deepEqual(sync.readState(), before);
  assert.deepEqual(sync.pendingOperations(), outbox);
});

test("failed media DDL rolls back the complete migration and leaves a readable backup", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-media-rollback-"));
  const databasePath = path.join(directory, "state.db");
  const db = new DatabaseSync(databasePath);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA user_version=2; CREATE TABLE existing(value TEXT); INSERT INTO existing VALUES('committed WAL record');");
  t.after(() => { db.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  const failing = {
    prepare: db.prepare.bind(db),
    exec(sql) {
      if (sql.includes("CREATE TABLE IF NOT EXISTS qiye_media_meta")) {
        db.exec("CREATE TABLE qiye_media_meta(id INTEGER,version INTEGER)");
        throw new Error("injected DDL failure");
      }
      return db.exec(sql);
    },
  };
  assert.throws(() => new LibraryStore({ db: failing, databasePath }), /injected DDL failure/);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='qiye_media_meta'").get(), undefined);
  assert.equal(db.prepare("PRAGMA user_version").get().user_version, 2);
  const backupName = fs.readdirSync(directory).find((name) => name.includes("pre-media-v0"));
  const backup = new DatabaseSync(path.join(directory, backupName));
  try { assert.equal(backup.prepare("SELECT value FROM existing").get().value, "committed WAL record"); } finally { backup.close(); }
});

test("media records whitelist persisted fields and canonicalize links without cookies or signed URLs", (t) => {
  const { store, directory } = fixture(t);
  const item = store.upsertItem({ kind: "video", status: "completed", title: "演示", sourceUrl: "https://user:password@www.douyin.com/?modal_id=123456789&token=private#secret",
    downloadUrl: "https://cdn.example/video.mp4?signature=secret", headers: ["Cookie: secret"], filePath: path.join(directory, "video.mp4"),
    error: "https://example.com/?token=private Bearer secret", tags: ["教程", "教程", " 已看 "] });
  assert.equal(item.sourceUrl, "https://www.douyin.com/video/123456789");
  assert.deepEqual(item.tags, ["教程", "已看"]);
  assert.doesNotMatch(JSON.stringify(item), /private|signature|Cookie|Bearer|password|secret/);
  assert.equal(store.findCompletedBySource("https://www.douyin.com/?modal_id=123456789&tracking=abc").id, item.id);
  assert.equal(canonicalSourceUrl("https://example.com/video?id=123&signature=abc#fragment"), "https://example.com/video?id=123");
  assert.throws(() => store.upsertItem({ sourceUrl: "javascript:alert(1)" }), /仅支持/);
  assert.throws(() => store.upsertItem({ filePath: "relative.mp4" }), /绝对路径/);
});

test("media pagination and filters combine author, date, tags, workspace and kind without LIKE injection", (t) => {
  const { store } = fixture(t);
  store.upsertItem({ id: "video", kind: "video", status: "completed", title: "学习_100%", author: "作者甲", tags: ["教程"], workspaceId: "work", createdAt: "2026-09-22T08:00:00.000Z" });
  store.upsertItem({ id: "download", kind: "download", status: "failed", title: "报表", workspaceId: "personal", createdAt: "2026-09-23T08:00:00.000Z" });
  store.upsertItem({ id: "offline", kind: "offline", status: "completed", title: "文章", createdAt: "2026-09-24T08:00:00.000Z" });
  assert.equal(store.listItems({ kind: "download" }).total, 2);
  assert.equal(store.listItems({ query: "_100%", author: "甲", tags: ["教程"], workspaceId: "work", dateFrom: "2026-09-21", dateTo: "2026-09-23" }).items[0].id, "video");
  assert.equal(store.listItems({ query: "' OR 1=1 --" }).total, 0);
  const page = store.listItems({ limit: 1, offset: 1 });
  assert.equal(page.items[0].id, "download");
  assert.equal(page.total, 3);
  assert.equal(store.listItems({ limit: 999999 }).limit, 100);
  assert.equal(store.listItems({ kind: "download" }).counts.failed, 1);
});

test("notes, transcripts and summaries persist across reopening while transient tasks recover", (t) => {
  const { store, sync, databasePath } = fixture(t);
  const item = store.upsertItem({ id: "lesson", kind: "video", status: "downloading", receivedBytes: 250 });
  store.updateItem(item.id, { transcript: "第一段字幕", summary: "课程摘要" });
  const later = store.addNote(item.id, { text: "稍后复习", seconds: 90 });
  const early = store.addNote(item.id, { text: "开场", seconds: 4.5 });
  store.updateNote(early.id, { text: "开场介绍" });
  sync.close(); sync.open();
  const reopened = new LibraryStore({ db: sync.db, databasePath });
  assert.equal(reopened.getItem(item.id).status, "interrupted");
  assert.equal(reopened.getItem(item.id).receivedBytes, 250);
  assert.equal(reopened.getItem(item.id).transcript, "第一段字幕");
  assert.equal(reopened.getItem(item.id).summary, "课程摘要");
  assert.deepEqual(reopened.listNotes(item.id).map((note) => note.text), ["开场介绍", "稍后复习"]);
  assert.equal(reopened.deleteNote(later.id), true);
  assert.equal(reopened.migrationBackupPath, undefined, "opening v1 must not create another backup");
  assert.throws(() => reopened.addNote(item.id, { text: "错误时间", seconds: -1 }), /时间点/);
});

test("deleting media metadata removes attached notes but never deletes the local file", (t) => {
  const { store, directory } = fixture(t);
  const filePath = path.join(directory, "keep.mp4");
  fs.writeFileSync(filePath, "local content");
  const item = store.upsertItem({ kind: "video", status: "completed", filePath });
  store.addNote(item.id, { text: "笔记", seconds: 10 });
  assert.equal(store.deleteItem(item.id), true);
  assert.equal(store.getItem(item.id), null);
  assert.deepEqual(store.listNotes(item.id), []);
  assert.equal(fs.readFileSync(filePath, "utf8"), "local content");
});

test("date-only filters include both ends of the local day", (t) => {
  const { store } = fixture(t);
  const start = new Date("2026-09-26T00:00:00");
  const end = new Date("2026-09-26T23:59:59.999");
  store.upsertItem({ id: "start", title: "当天凌晨", createdAt: start.toISOString() });
  store.upsertItem({ id: "end", title: "当天深夜", createdAt: end.toISOString() });
  store.upsertItem({ id: "before", title: "前一天", createdAt: new Date(start.getTime() - 1).toISOString() });
  store.upsertItem({ id: "after", title: "后一天", createdAt: new Date(end.getTime() + 1).toISOString() });
  assert.deepEqual(store.listItems({ dateFrom: "2026-09-26", dateTo: "2026-09-26" }).items.map((item) => item.id).sort(), ["end", "start"]);
});

test("library search includes notes and full transcripts while list payloads remain bounded", (t) => {
  const { store } = fixture(t);
  const first = store.upsertItem({ id: "a", kind: "video", status: "completed", transcript: "字幕".repeat(10000) + "独有搜索词", summary: "摘要".repeat(500), createdAt: "2026-09-25T08:00:00.000Z" });
  const second = store.upsertItem({ id: "b", kind: "video", status: "completed", createdAt: "2026-09-26T08:00:00.000Z" });
  store.addNote(first.id, { text: "重复笔记匹配", seconds: 2 });
  store.addNote(first.id, { text: "重复笔记匹配", seconds: 3 });
  store.addNote(second.id, { text: "重复笔记匹配", seconds: 1 });
  const result = store.listItems({ query: "独有搜索词" });
  assert.equal(result.total, 1);
  assert.equal(result.items[0].transcript, "");
  assert.equal(result.items[0].hasTranscript, true);
  assert.equal(result.items[0].hasSummary, true);
  assert.equal(result.items[0].summary.length, 160);
  assert.equal(store.getItem(first.id).summary.length, 1000);
  const page = store.listItems({ query: "重复笔记匹配", offset: 1, limit: 1 });
  assert.equal(page.total, 2, "matching multiple notes must not duplicate item rows");
  assert.equal(page.items[0].id, first.id);
});

test("summary source tracking and incomplete attempts persist across reopening without changing schema", t => {
  const { store, sync, databasePath } = fixture(t);
  const item = store.upsertItem({ kind: "video", status: "completed", transcript: "原字幕", summary: "原完整总结" });
  store.updateItem(item.id, { transcript: "新字幕", summaryDraft: "生成失败，以下为未完成总结\n" + "部分结果".repeat(1000), summaryDraftStatus: "error" });
  sync.close(); sync.open();
  const reopened = new LibraryStore({ db: sync.db, databasePath });
  const detail = reopened.getItem(item.id);
  assert.equal(detail.summary, "原完整总结"); assert.equal(detail.summaryStale, true);
  assert.match(detail.summaryDraft, /部分结果/); assert.equal(detail.summaryDraftStatus, "error");
  const listed = reopened.listItems().items[0];
  assert.equal(listed.hasSummary, true); assert.equal(listed.hasSummaryDraft, true);
  assert.equal(listed.summaryStale, true); assert.equal(listed.summaryDraft, "", "download progress list must not send the full incomplete result");
  assert.equal(sync.db.prepare("SELECT version FROM qiye_media_meta").get().version, 1);
  assert.equal(reopened.migrationBackupPath, undefined, "additive item_json fields require no schema rewrite");
  assert.equal(reopened.updateItem(item.id, { transcript: "原字幕" }).summaryStale, false);
});

test("legacy successful summaries gain source tracking before the first subtitle edit", t => {
  const { store, sync } = fixture(t);
  const item = store.upsertItem({ kind: "video", status: "completed", transcript: "旧字幕", summary: "旧版本成功总结" });
  const legacy = { ...item };
  for (const key of ["summaryTranscriptHash", "summaryStale", "summaryDraft", "summaryDraftStatus"]) delete legacy[key];
  sync.db.prepare("UPDATE qiye_media_items SET item_json=? WHERE id=?").run(JSON.stringify(legacy), item.id);
  const before = sync.db.prepare("SELECT item_json FROM qiye_media_items WHERE id=?").get(item.id).item_json;
  const read = store.getItem(item.id);
  assert.equal(read.summaryStale, false); assert.equal(read.summary, "旧版本成功总结");
  assert.equal(sync.db.prepare("SELECT item_json FROM qiye_media_items WHERE id=?").get(item.id).item_json, before, "read compatibility must not rewrite historical data");
  const changed = store.updateItem(item.id, { transcript: "新字幕" });
  assert.equal(changed.summary, "旧版本成功总结"); assert.equal(changed.summaryStale, true);
});

test("legacy unfinished summaries are exposed as incomplete attempts without rewriting stored records", t => {
  const { store, sync } = fixture(t);
  for (const [label, status] of [["已停止", "cancelled"], ["生成失败", "error"]]) {
    const item = store.upsertItem({ kind: "video", status: "completed", transcript: "字幕", sourceUrl: `https://example.com/${status}` });
    const legacy = { ...item, summary: `${label}，以下为未完成总结\n基于字幕生成\n已经收到的片段` };
    for (const key of ["summaryTranscriptHash", "summaryStale", "summaryDraft", "summaryDraftStatus"]) delete legacy[key];
    sync.db.prepare("UPDATE qiye_media_items SET item_json=? WHERE id=?").run(JSON.stringify(legacy), item.id);
    const read = store.getItem(item.id);
    assert.equal(read.summary, ""); assert.equal(read.summaryStale, false);
    assert.equal(read.summaryDraft, legacy.summary); assert.equal(read.summaryDraftStatus, status);
    const listed = store.listItems().items.find(value => value.id === item.id);
    assert.equal(listed.hasSummary, false); assert.equal(listed.hasSummaryDraft, true);
    assert.equal(store.findCompletedBySource(item.sourceUrl).summaryDraft, legacy.summary);
    assert.equal(JSON.parse(sync.db.prepare("SELECT item_json FROM qiye_media_items WHERE id=?").get(item.id).item_json).summary, legacy.summary);
  }
});
