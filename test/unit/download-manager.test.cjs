const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const { LibraryStore } = require("../../electron/media/library-store.cjs");
const { DownloadManager, normalizeDownloadHeaders } = require("../../electron/browser/download-manager.cjs");

class FakeItem extends EventEmitter {
  constructor(url, options = {}) { super(); Object.assign(this, { url, options, paused: false, received: 0, total: 1000, savePath: "" }); }
  getURL() { return this.url; }
  getURLChain() { return [this.url]; }
  getFilename() { return "video.mp4"; }
  getMimeType() { return this.options.mimeType || "video/mp4"; }
  getReceivedBytes() { return this.received; }
  getTotalBytes() { return this.total; }
  getSavePath() { return this.savePath; }
  isPaused() { return this.paused; }
  canResume() { return this.options.canResume !== false; }
  setSavePath(value) { if (this.options.pathError) throw new Error("path failure"); this.savePath = value; }
  setSaveDialogOptions(options) { this.dialogOptions = options; if (this.options.cancelDialog) this.cancel(); }
  pause() { this.paused = true; this.emit("updated", {}, "progressing"); }
  resume() { this.paused = false; this.emit("updated", {}, "progressing"); }
  cancel() { this.emit("done", {}, "cancelled"); }
  complete() { this.received = this.total; this.emit("done", {}, "completed"); }
}

function fixture(t, options = {}) {
  const db = new DatabaseSync(":memory:");
  const store = new LibraryStore({ db });
  const session = new EventEmitter();
  const items = [];
  const events = [];
  const statuses = [];
  const requests = [];
  let clock = 10000;
  const target = { id: 123, session, getURL: () => "https://www.douyin.com/video/123456789", isDestroyed: () => false,
    downloadURL(url, requestOptions) {
      requests.push({ url, ...requestOptions });
      if (options.startError) throw new Error("network secret");
      const item = new FakeItem(url, options);
      items.push(item);
      if (!options.delayed) session.emit("will-download", { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }, item, target);
    } };
  const manager = new DownloadManager({ app: { getPath: () => os.tmpdir() }, store, getWorkspace: () => "work",
    onChanged: (item) => events.push(item), onStatus: (value) => statuses.push(value), now: () => clock });
  manager.attach(session);
  t.after(() => { manager.dispose(); db.close(); });
  const enqueue = (index = 1, extra = {}) => manager.enqueue(target, { isVideo: true, sourceUrl: `https://www.douyin.com/video/12345678${index}`,
    downloadUrl: `https://cdn.example.com/${index}.mp4?signature=private`, title: `视频 ${index}`, ...extra }, path.join(os.tmpdir(), `qiye-test-${index}.mp4`));
  return { db, store, session, items, target, manager, events, statuses, requests, enqueue, advance: (milliseconds) => { clock += milliseconds; } };
}

test("explicit downloads set the selected destination synchronously and persist sanitized progress", (t) => {
  const { manager, store, items, events, enqueue, advance } = fixture(t);
  const { item } = enqueue();
  assert.equal(items[0].getSavePath(), item.filePath);
  assert.equal(manager.hasActiveDownload(123), true);
  const before = events.length;
  items[0].received = 200;
  advance(600); items[0].emit("updated", {}, "progressing");
  assert.equal(store.getItem(item.id).receivedBytes, 200);
  assert.ok(manager.list().items[0].speedBytesPerSecond > 0);
  advance(50); items[0].received = 220; items[0].emit("updated", {}, "progressing");
  assert.equal(events.length, before + 2, "progress writes and notifications are throttled");
  items[0].complete();
  assert.equal(store.getItem(item.id).status, "completed");
  assert.equal(store.getItem(item.id).receivedBytes, 1000);
  assert.equal(manager.hasActiveDownload(123), false);
  assert.doesNotMatch(JSON.stringify(store.getItem(item.id)), /signature|private|downloadUrl/);
});

test("queue keeps at most two transfers running and starts the next task on completion", (t) => {
  const { manager, items, enqueue, store } = fixture(t);
  enqueue(1); enqueue(2); const third = enqueue(3).item;
  assert.equal(items.length, 2);
  assert.equal(store.getItem(third.id).status, "queued");
  items[0].complete();
  assert.equal(items.length, 3);
  assert.equal(store.getItem(third.id).status, "downloading");
  assert.equal(manager.runningCount(), 2);
});

test("pause frees a transfer slot and resume waits behind other running transfers", async (t) => {
  const { manager, enqueue, items, store } = fixture(t);
  const first = enqueue(1).item; enqueue(2); enqueue(3);
  await manager.action(first.id, "pause");
  assert.equal(items.length, 3);
  assert.equal(store.getItem(first.id).status, "paused");
  await manager.action(first.id, "resume");
  assert.equal(store.getItem(first.id).status, "queued");
  assert.equal(items[0].isPaused(), true);
  items[1].complete();
  assert.equal(items[0].isPaused(), false);
  assert.equal(store.getItem(first.id).status, "downloading");
});

test("generic browser dialog cancellation is observed before any path selection and releases lifecycle protection", (t) => {
  const { session, target, manager, store, statuses } = fixture(t);
  const item = new FakeItem("https://example.com/video.mp4?secret=1", { cancelDialog: true });
  session.emit("will-download", { defaultPrevented: false }, item, target);
  assert.equal(store.listItems().items[0].status, "cancelled");
  assert.equal(manager.hasActiveDownload(target.id), false);
  assert.equal(statuses.length, 1);
  assert.ok(path.isAbsolute(item.dialogOptions.defaultPath));
});

test("cancel before will-download suppresses the late native download without opening a new save dialog", async (t) => {
  const { manager, enqueue, session, target, items, store } = fixture(t, { delayed: true });
  const item = enqueue().item;
  await manager.action(item.id, "cancel");
  const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  session.emit("will-download", event, items[0], target);
  assert.equal(event.defaultPrevented, true);
  assert.equal(items[0].dialogOptions, undefined);
  assert.equal(store.listItems().total, 1);
  assert.equal(store.getItem(item.id).status, "cancelled");
});

test("path and network errors fail once and release the protected contents", (t) => {
  for (const options of [{ pathError: true }, { startError: true }]) {
    const { manager, enqueue, store, statuses } = fixture(t, options);
    const item = enqueue().item;
    assert.equal(store.getItem(item.id).status, "failed");
    assert.equal(manager.hasActiveDownload(123), false);
    assert.equal(statuses.length, 1);
    assert.doesNotMatch(store.getItem(item.id).error, /secret/);
  }
});

test("retry reuses the record and notes; completed sources require duplicate override", async (t) => {
  const { manager, enqueue, store, items } = fixture(t);
  const original = enqueue().item;
  store.addNote(original.id, { text: "保留笔记", seconds: 1 });
  items[0].emit("done", {}, "interrupted");
  const retry = await manager.action(original.id, "retry");
  assert.equal(retry.id, original.id);
  assert.equal(store.listItems().total, 1);
  assert.equal(store.listNotes(original.id)[0].text, "保留笔记");
  items[1].complete();
  assert.equal(enqueue().duplicate, true);
  assert.equal(items.length, 2);
});

test("interrupted network can resume and a restart requires re-resolving the transfer URL", async (t) => {
  const { manager, enqueue, items, store, db, target } = fixture(t);
  const item = enqueue().item;
  items[0].paused = true;
  items[0].emit("updated", {}, "interrupted");
  assert.equal(store.getItem(item.id).status, "paused");
  assert.equal(store.getItem(item.id).errorCode, "TRANSFER_INTERRUPTED");
  await manager.action(item.id, "resume");
  assert.equal(store.getItem(item.id).status, "downloading");
  assert.equal(store.getItem(item.id).errorCode, "");
  manager.dispose();
  const reopenedStore = new LibraryStore({ db });
  const fresh = new DownloadManager({ app: { getPath: () => os.tmpdir() }, store: reopenedStore });
  t.after(() => fresh.dispose());
  await assert.rejects(fresh.action(item.id, "retry"), (error) => error.code === "RESOLVE_REQUIRED");
  assert.equal(reopenedStore.getItem(item.id).status, "interrupted");
  assert.equal(target.id, 123);
});

test("video request headers allow only Referer and User-Agent and reject multiline injection", (t) => {
  const { enqueue, requests, store } = fixture(t);
  const item = enqueue(1, { requestHeaders: { Referer: "https://www.douyin.com/", "User-Agent": "Test Browser", Cookie: "never persist or forward" } }).item;
  assert.deepEqual(requests[0].headers, { Referer: "https://www.douyin.com/", "User-Agent": "Test Browser" });
  assert.doesNotMatch(JSON.stringify(store.getItem(item.id)), /Test Browser|Cookie/);
  assert.deepEqual(normalizeDownloadHeaders(["Referer: https://example.com/", "Cookie: dropped"]), { Referer: "https://example.com/" });
  assert.throws(() => normalizeDownloadHeaders({ "User-Agent": "test\r\nCookie: injected" }), /无效字符/);
  assert.throws(() => normalizeDownloadHeaders({ Referer: "file:///secret" }), /来源无效/);
});

test("HTML login responses and zero byte completions are failed instead of recorded as downloaded videos", (t) => {
  const html = fixture(t, { mimeType: "text/html; charset=utf-8" });
  const htmlItem = html.enqueue().item;
  assert.equal(html.store.getItem(htmlItem.id).status, "failed");
  assert.match(html.store.getItem(htmlItem.id).error, /不是视频/);
  assert.equal(html.store.getItem(htmlItem.id).errorCode, "RESOLVE_REQUIRED");
  assert.equal(html.manager.hasActiveDownload(123), false);
  const empty = fixture(t);
  const emptyItem = empty.enqueue().item;
  empty.items[0].total = 0;
  empty.items[0].complete();
  assert.equal(empty.store.getItem(emptyItem.id).status, "failed");
  assert.match(empty.store.getItem(emptyItem.id).error, /为空/);
  assert.equal(empty.store.getItem(emptyItem.id).errorCode, "RESOLVE_REQUIRED");
});

test("immediate retry retains the cancelled request identity until its late native event arrives", async (t) => {
  const { manager, enqueue, session, target, items, store } = fixture(t, { delayed: true });
  const item = enqueue().item;
  await manager.action(item.id, "cancel");
  await manager.action(item.id, "retry");
  assert.equal(items.length, 2);
  const oldEvent = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  session.emit("will-download", oldEvent, items[0], target);
  assert.equal(oldEvent.defaultPrevented, true);
  const retryEvent = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  session.emit("will-download", retryEvent, items[1], target);
  assert.equal(retryEvent.defaultPrevented, false);
  assert.equal(store.getItem(item.id).status, "downloading");
  items[1].complete();
  assert.equal(store.listItems().total, 1);
  assert.equal(store.getItem(item.id).status, "completed");
  assert.equal(manager.hasActiveDownload(123), false);
});

test("generic browser HTTP downloads retain same-session retry data only in memory", async (t) => {
  const { session, target, manager, store, items } = fixture(t);
  const original = new FakeItem("https://files.example/video.mp4?signature=private");
  session.emit("will-download", { defaultPrevented: false }, original, target);
  original.savePath = path.join(os.tmpdir(), "generic-retry.mp4");
  original.emit("done", {}, "interrupted");
  const record = store.listItems().items[0];
  assert.doesNotMatch(JSON.stringify(record), /signature|private/);
  const retry = await manager.action(record.id, "retry");
  assert.equal(retry.id, record.id);
  assert.equal(items.length, 1);
  assert.equal(items[0].getURL(), original.getURL());
  items[0].complete();
  assert.equal(store.getItem(record.id).status, "completed");
});

test("retrying a cancelled native dialog prompts for a path and can be cancelled again", async (t) => {
  const { session, target, manager, store, items } = fixture(t);
  const original = new FakeItem("https://files.example/video.mp4", { cancelDialog: true });
  session.emit("will-download", { defaultPrevented: false }, original, target);
  const record = store.listItems().items[0];
  manager.dialog = { showSaveDialog: async () => ({ canceled: true }) };
  await manager.action(record.id, "retry");
  assert.equal(items.length, 0);
  assert.equal(store.getItem(record.id).status, "cancelled");
  manager.dialog = { showSaveDialog: async () => ({ canceled: false, filePath: path.join(os.tmpdir(), "generic-chosen.mp4") }) };
  await manager.action(record.id, "retry");
  assert.equal(items.length, 1);
  assert.equal(store.getItem(record.id).filePath, path.join(os.tmpdir(), "generic-chosen.mp4"));
});
