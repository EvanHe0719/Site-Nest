const assert = require("node:assert/strict");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { randomUUID } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { LibraryStore } = require("../../electron/media/library-store.cjs");
const { MediaLibraryService, splitTranscript } = require("../../electron/media/library-service.cjs");
const { byteRange, localMediaResponse, saveOfflinePage, snapshotHtml } = require("../../electron/media/offline-pages.cjs");

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-media-service-"));
  const db = new DatabaseSync(":memory:");
  const store = new LibraryStore({ db });
  const owner = { id: 10, events: [], send(event) { this.events.push(event); } };
  const enqueued = [];
  const candidate = { title: "示例视频", author: "示例作者", sourceUrl: "https://www.douyin.com/video/123456789", duration: 60,
    formats: [{ id: "default", label: "原始视频", url: "https://cdn.example/video.mp4?signature=secret", extension: "mp4", mime: "video/mp4" }], requestHeaders: { Referer: "https://www.douyin.com/" }, subtitles: [] };
  const dialog = { showSaveDialog: async () => ({ canceled: false, filePath: path.join(directory, "download.mp4") }) };
  const downloads = { list: filters => store.listItems(filters), enqueue(target, data, filePath, options) {
    enqueued.push({ target, data, filePath, options });
    return { item: store.upsertItem({ kind: "video", status: "queued", sourceUrl: data.sourceUrl, filePath, title: data.title }), duplicate: false };
  } };
  const service = new MediaLibraryService({ getStore: () => store, getDownloads: () => downloads,
    resolver: { resolve: async () => candidate }, dialog, getWindow: () => null, getSession: () => ({ downloadURL() {} }),
    app: { getPath: () => directory }, shell: {}, getAI: () => ({ run: async () => { throw new Error("AI should not be called"); } }) });
  t.after(() => { service.stop(); db.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  const preview = () => service.handle(owner, { action: "resolve", text: candidate.sourceUrl }, {});
  return { directory, db, store, service, owner, candidate, dialog, downloads, enqueued, preview };
}

test("video preview tokens bind to one window and reject expired previews", async (t) => {
  const { service, owner, preview, enqueued } = fixture(t);
  const result = await preview();
  assert.doesNotMatch(JSON.stringify(result), /signature|secret|requestHeaders/);
  await assert.rejects(service.handle({ ...owner, id: 11 }, { action: "download", token: result.token, formatId: "default" }), /失效/);
  service.tokens.get(result.token).expiresAt = Date.now() - 1;
  await assert.rejects(service.handle(owner, { action: "download", token: result.token, formatId: "default" }), /失效/);
  assert.equal(enqueued.length, 0);
});

test("cancelled save dialogs and revoked preview tokens never enqueue a transfer", async (t) => {
  const { service, owner, preview, dialog, enqueued } = fixture(t);
  const first = await preview();
  dialog.showSaveDialog = async () => ({ canceled: true });
  assert.deepEqual(await service.handle(owner, { action: "download", token: first.token, formatId: "default" }), { cancelled: true });
  const second = await preview();
  let release;
  dialog.showSaveDialog = () => new Promise(resolve => { release = resolve; });
  const pending = service.handle(owner, { action: "download", token: second.token, formatId: "default" });
  await new Promise(resolve => setImmediate(resolve));
  service.cancelOwner(owner.id);
  release({ canceled: false, filePath: path.join(os.tmpdir(), "revoked-video.mp4") });
  await assert.rejects(pending, /失效|过期|重新识别/);
  assert.equal(enqueued.length, 0);
});

test("duplicate video warning only blocks an existing file; missing completed files can be downloaded again", async (t) => {
  const { store, directory, preview, service, owner, enqueued, candidate } = fixture(t);
  const filePath = path.join(directory, "old.mp4");
  fs.writeFileSync(filePath, "existing video");
  const previous = store.upsertItem({ kind: "video", status: "completed", sourceUrl: candidate.sourceUrl, filePath });
  const result = await preview();
  const duplicate = await service.handle(owner, { action: "download", token: result.token, formatId: "default" });
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.item.id, previous.id);
  assert.equal(enqueued.length, 0);
  fs.unlinkSync(filePath);
  const replacement = await service.handle(owner, { action: "download", token: result.token, formatId: "default" });
  assert.equal(replacement.duplicate, false);
  assert.equal(enqueued.length, 1);
  assert.equal(enqueued[0].options.allowDuplicate, true, "the manager's metadata duplicate check must also be bypassed for a missing file");
});

test("notes cannot be edited or deleted using another video's item id", async (t) => {
  const { service, owner, store } = fixture(t);
  const first = store.upsertItem({ kind: "video", status: "completed" });
  const second = store.upsertItem({ kind: "video", status: "completed" });
  const note = store.addNote(first.id, { text: "原始笔记", seconds: 12 });
  await assert.rejects(service.handle(owner, { action: "note-save", id: second.id, noteId: note.id, text: "改写", seconds: 1 }), /不属于/);
  await assert.rejects(service.handle(owner, { action: "note-delete", id: second.id, noteId: note.id }), /找不到/);
  assert.equal(store.listNotes(first.id)[0].text, "原始笔记");
});

test("video summaries require subtitles and unsupported speech recognition is reported honestly", async (t) => {
  const { service, owner, store } = fixture(t);
  const video = store.upsertItem({ kind: "video", status: "completed" });
  await assert.rejects(service.handle(owner, { action: "summarize", id: video.id, requestId: "summary" }), /字幕|文字/);
  await assert.rejects(service.handle(owner, { action: "transcribe", id: video.id }), /不支持/);
  assert.equal(store.getItem(video.id).summary, "");
  assert.equal(owner.events.length, 0);
  assert.deepEqual(splitTranscript("第一段\n第二段", 4), ["第一段", "第二段"]);
});

test("summary stop is owner-scoped and keeps partial text separate from a completed summary", async (t) => {
  const { service, owner, store } = fixture(t);
  const video = store.upsertItem({ kind: "video", status: "completed", transcript: "[00:01] 视频文字" });
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  service.getAI = () => ({ run: (_key, _action, _input, options) => new Promise((_resolve, reject) => {
    options.onDelta("已经生成的片段"); started();
    options.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  }) });
  const pending = service.handle(owner, { action: "summarize", id: video.id, requestId: "summary-one" });
  await ready;
  assert.deepEqual(await service.handle({ ...owner, id: 11 }, { action: "summary-cancel", requestId: "summary-one" }), { cancelled: false });
  assert.deepEqual(await service.handle(owner, { action: "summary-cancel", requestId: "summary-one" }), { cancelled: true });
  const result = await pending;
  assert.equal(result.cancelled, true);
  assert.equal(result.item.summary, "");
  assert.equal(result.item.summaryDraftStatus, "cancelled");
  assert.match(result.item.summaryDraft, /未完成总结/);
  assert.match(result.item.summaryDraft, /已经生成的片段/);
  assert.match(result.item.summaryDraft, /未分析视频画面/);
  assert.equal(store.listItems().items[0].hasSummary, false);
  assert.equal(owner.events.at(-1).status, "cancelled");
});

test("saving identical subtitles preserves the successful summary and changed subtitles mark it stale until restored", async t => {
  const { service, owner, store } = fixture(t);
  const transcript = "[0:01] 原字幕";
  const video = store.upsertItem({ kind: "video", status: "completed", transcript, summary: "已整理的总结" });
  const save = text => service.handle(owner, { action: "transcript-save", id: video.id, text });
  const same = await save(`\r\n${transcript}\r\n`);
  assert.equal(same.item.summary, "已整理的总结");
  assert.equal(same.item.summaryStale, false);
  const changed = await save("[0:01] 修改后的字幕");
  assert.equal(changed.item.summary, "已整理的总结");
  assert.equal(changed.item.summaryStale, true);
  const savedAgain = await save("[0:01] 修改后的字幕");
  assert.equal(savedAgain.item.summaryStale, true, "saving the changed subtitles again must not bless the old summary");
  const detail = await service.detail(video.id);
  assert.equal(detail.summary, "已整理的总结"); assert.equal(detail.summaryStale, true);
  const restored = await save(transcript);
  assert.equal(restored.item.summary, "已整理的总结");
  assert.equal(restored.item.summaryStale, false);
});

test("AI failure keeps the previous successful summary and persists the incomplete attempt separately", async t => {
  const { service, owner, store } = fixture(t);
  const video = store.upsertItem({ kind: "video", status: "completed", transcript: "原字幕", summary: "上一份成功总结" });
  await service.handle(owner, { action: "transcript-save", id: video.id, text: "新字幕" });
  service.getAI = () => ({ run: async (_key, _action, _input, options) => {
    options.onDelta("本次收到的片段");
    throw Object.assign(new Error("upstream stream interrupted"), { code: "STREAM_INCOMPLETE" });
  } });
  const result = await service.handle(owner, { action: "summarize", id: video.id, requestId: "failed-replacement" });
  assert.match(result.error, /回答中断/);
  assert.equal(result.item.summary, "上一份成功总结");
  assert.equal(result.item.summaryStale, true);
  assert.equal(result.item.summaryDraftStatus, "error");
  assert.match(result.item.summaryDraft, /^生成失败，以下为未完成总结/);
  assert.match(result.item.summaryDraft, /本次收到的片段/);
  assert.equal(store.getItem(video.id).summary, "上一份成功总结");
  const event = owner.events.at(-1);
  assert.equal(event.status, "error");
  assert.equal(event.summary, "上一份成功总结"); assert.equal(event.summaryStale, true);
  assert.equal(event.summaryDraft, result.item.summaryDraft);
});

test("cancelled regeneration preserves an existing successful summary", async t => {
  const { service, owner, store } = fixture(t);
  const video = store.upsertItem({ kind: "video", status: "completed", transcript: "原字幕", summary: "原成功总结" });
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  service.getAI = () => ({ run: (_key, _action, _input, options) => new Promise((_resolve, reject) => {
    options.onDelta("重新生成的一部分"); started();
    options.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  }) });
  const pending = service.handle(owner, { action: "summarize", id: video.id, requestId: "cancel-replacement" });
  await ready;
  assert.equal(store.getItem(video.id).summary, "原成功总结", "streaming must not replace the saved successful result");
  await service.handle(owner, { action: "summary-cancel", requestId: "cancel-replacement" });
  const result = await pending;
  assert.equal(result.cancelled, true); assert.equal(result.item.summary, "原成功总结");
  assert.equal(result.item.summaryStale, false); assert.equal(result.item.summaryDraftStatus, "cancelled");
  assert.match(result.item.summaryDraft, /重新生成的一部分/);
  assert.equal(owner.events.at(-1).summary, "原成功总结");
});

test("only a completed generation replaces the successful summary and clears stale and incomplete states", async t => {
  const { service, owner, store } = fixture(t);
  const video = store.upsertItem({ kind: "video", status: "completed", transcript: "原字幕", summary: "旧总结",
    summaryDraft: "生成失败，以下为未完成总结\n旧片段", summaryDraftStatus: "error" });
  await service.handle(owner, { action: "transcript-save", id: video.id, text: "修订字幕" });
  let complete;
  service.getAI = () => ({ run: (_key, _action, input, options) => {
    assert.equal(input.page.text, "修订字幕"); options.onDelta("生成中的新内容");
    return new Promise(resolve => { complete = resolve; });
  } });
  const pending = service.handle(owner, { action: "summarize", id: video.id, requestId: "successful-replacement" });
  assert.equal(store.getItem(video.id).summary, "旧总结"); assert.equal(store.getItem(video.id).summaryStale, true);
  complete({ answer: "新的完整总结" });
  const result = await pending;
  assert.match(result.item.summary, /新的完整总结$/);
  assert.equal(result.item.summaryStale, false); assert.equal(result.item.summaryDraft, ""); assert.equal(result.item.summaryDraftStatus, "");
  assert.equal(owner.events.at(-1).status, "complete");
  assert.equal(owner.events.at(-1).summary, result.item.summary);
});

test("failure in a later transcript chunk never publishes early chunks as a completed summary", async t => {
  const { service, owner, store } = fixture(t);
  const video = store.upsertItem({ kind: "video", status: "completed", transcript: "字".repeat(18010), summary: "先前完整总结" });
  let calls = 0;
  service.getAI = () => ({ run: async (_key, _action, _input, options) => {
    calls += 1;
    if (calls === 1) return { answer: "第一段已完成" };
    options.onDelta("第二段未完成");
    throw new Error("network failure");
  } });
  const result = await service.handle(owner, { action: "summarize", id: video.id, requestId: "multi-chunk-failure" });
  assert.equal(calls, 2); assert.ok(result.error); assert.equal(result.item.summary, "先前完整总结");
  assert.match(result.item.summaryDraft, /第一段已完成/); assert.match(result.item.summaryDraft, /第二段未完成/);
  assert.equal(owner.events.some(event => event.status === "complete"), false);
});

test("an empty AI response does not overwrite a saved successful summary", async t => {
  const { service, owner, store } = fixture(t);
  const video = store.upsertItem({ kind: "video", status: "completed", transcript: "原字幕", summary: "有效总结" });
  service.getAI = () => ({ run: async () => ({ answer: "   " }) });
  const result = await service.handle(owner, { action: "summarize", id: video.id, requestId: "empty-response" });
  assert.match(result.error, /未返回有效总结/); assert.equal(result.item.summary, "有效总结");
  assert.equal(owner.events.at(-1).status, "error");
});

test("a subtitle picker finishing during generation cannot change its source subtitles", async t => {
  const { service, owner, store, dialog, directory } = fixture(t);
  const video = store.upsertItem({ kind: "video", status: "completed", transcript: "原字幕", summary: "旧总结" });
  const subtitlePath = path.join(directory, "new.txt"); fs.writeFileSync(subtitlePath, "新字幕");
  let finishPicker; let finishAI;
  dialog.showOpenDialog = () => new Promise(resolve => { finishPicker = resolve; });
  const importing = service.handle(owner, { action: "subtitle-import", id: video.id });
  service.getAI = () => ({ run: async () => new Promise(resolve => { finishAI = resolve; }) });
  const summarizing = service.handle(owner, { action: "summarize", id: video.id, requestId: "picker-race" });
  finishPicker({ canceled: false, filePaths: [subtitlePath] });
  await assert.rejects(importing, /请先停止总结/);
  assert.equal(store.getItem(video.id).transcript, "原字幕");
  finishAI({ answer: "原字幕总结" });
  const result = await summarizing;
  assert.match(result.item.summary, /原字幕总结/); assert.equal(result.item.summaryStale, false);
});

test("local media protocol validates UUID, method and path, and serves safe byte ranges", async (t) => {
  const { directory } = fixture(t);
  const id = randomUUID();
  const filePath = path.join(directory, "video.mp4");
  fs.writeFileSync(filePath, "0123456789");
  const item = { id, kind: "video", status: "completed", filePath };
  const getItem = requested => requested === id ? item : null;
  const url = `qiye-media://asset/${id}`;
  const partial = await localMediaResponse(new Request(url, { headers: { range: "bytes=2-5" } }), getItem);
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get("content-range"), "bytes 2-5/10");
  assert.equal(await partial.text(), "2345");
  const head = await localMediaResponse(new Request(url, { method: "HEAD" }), getItem);
  assert.equal(head.headers.get("content-length"), "10");
  assert.equal(await head.text(), "");
  for (const suffix of ["?file=C:/secret.mp4", "#fragment", "/extra"]) {
    assert.equal((await localMediaResponse(new Request(url + suffix), getItem)).status, 404);
  }
  assert.equal((await localMediaResponse(new Request(url, { method: "POST" }), getItem)).status, 405);
  assert.equal((await localMediaResponse(new Request(url, { headers: { range: "bytes=99-100" } }), getItem)).status, 416);
  const invalidIds = ["not-a-uuid", "..%2Fsecret", "C%3A%2Fsecret"];
  for (const invalid of invalidIds) {
    let lookedUp = false;
    assert.equal((await localMediaResponse(new Request(`qiye-media://asset/${invalid}`), () => { lookedUp = true; return item; })).status, 404);
    assert.equal(lookedUp, false);
  }
  assert.equal((await localMediaResponse(new Request(`qiye-media://asset:44/${id}`), getItem)).status, 404);
  item.filePath = path.join(directory, "program.exe");
  assert.equal((await localMediaResponse(new Request(url), getItem)).status, 415);
});

test("byte ranges reject multiple, empty, reversed and unsafe offsets", () => {
  assert.equal(byteRange(null, 10), null);
  assert.deepEqual(byteRange("bytes=-3", 10), { start: 7, end: 9 });
  assert.deepEqual(byteRange("bytes=5-999", 10), { start: 5, end: 9 });
  for (const value of ["bytes=-", "bytes=-0", "bytes=5-3", "bytes=10-11", "bytes=0-2,5-6", "bytes=999999999999999999999-"]) assert.equal(byteRange(value, 10), false);
});

test("offline snapshots escape active content and remove only their new file on commit failure", async (t) => {
  const { directory } = fixture(t);
  const preserved = path.join(directory, "keep.html");
  fs.writeFileSync(preserved, "existing file");
  const contents = { isDestroyed: () => false, getURL: () => "https://example.com/article?token=secret", getTitle: () => "文章",
    executeJavaScript: async () => ({ title: "<script>alert(1)</script>", text: '<img src="https://evil.invalid">正文', truncated: false }) };
  const html = snapshotHtml({ title: "<script>", text: "<img>", sourceUrl: "https://example.com/", savedAt: "now" });
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /<script>|<img>/);
  await assert.rejects(saveOfflinePage({ contents, format: "snapshot", directory, store: { upsertItem() { throw new Error("commit failed"); } } }), /commit failed/);
  assert.deepEqual((await fsp.readdir(directory)).sort(), ["keep.html"]);
  assert.equal(fs.readFileSync(preserved, "utf8"), "existing file");
});

test("offline save rejects pages changed during text extraction or PDF rendering before writing files", async (t) => {
  const { directory, store } = fixture(t);
  let currentUrl = "https://example.com/first";
  const contents = { isDestroyed: () => false, getURL: () => currentUrl, getTitle: () => "文章",
    executeJavaScript: async () => { currentUrl = "https://example.com/second"; return { title: "旧文章", text: "旧正文" }; } };
  await assert.rejects(saveOfflinePage({ contents, format: "snapshot", directory, store }), /网页已切换/);
  currentUrl = "https://example.com/first";
  contents.executeJavaScript = async () => ({ title: "正文", text: "正文" });
  contents.printToPDF = async () => { currentUrl = "https://example.com/second"; return Buffer.from("%PDF"); };
  await assert.rejects(saveOfflinePage({ contents, format: "pdf", directory, store }), /网页已切换/);
  assert.deepEqual(await fsp.readdir(directory), []);
  assert.equal(store.listItems().total, 0);
});

test("system player and PDF actions reject executable extensions even when metadata claims media", async (t) => {
  const { directory, store, service, owner } = fixture(t);
  const opened = [];
  service.shell.openPath = async file => { opened.push(file); return ""; };
  for (const [kind, mimeType, name] of [["video", "video/mp4", "fake-video.exe"], ["offline", "application/pdf", "fake-document.cmd"]]) {
    const filePath = path.join(directory, name);
    fs.writeFileSync(filePath, "test fixture only");
    const item = store.upsertItem({ kind, mimeType, status: "completed", filePath });
    await assert.rejects(service.handle(owner, { action: "open", id: item.id }), /文件|格式|类型|播放|支持/);
  }
  assert.deepEqual(opened, [], "a mislabeled executable must never reach shell.openPath");
});

test("failed Douyin retry refreshes cached signed URLs while cancelled downloads retain the normal retry path", async (t) => {
  const { directory, store, service, owner, downloads, candidate } = fixture(t);
  const calls = [];
  const resolutions = [];
  service.resolver.resolve = async input => {
    resolutions.push(input);
    return { ...candidate, formats: [{ ...candidate.formats[0], url: "https://cdn.example/refreshed.mp4?signature=fresh" }] };
  };
  downloads.action = async (id, operation, resolved) => {
    calls.push({ id, operation, resolved });
    // The live manager already has an old candidate and would otherwise retry it directly.
    return { ...store.getItem(id), status: "queued" };
  };
  const failed = store.upsertItem({ kind: "video", status: "failed", sourceUrl: candidate.sourceUrl, filePath: path.join(directory, "failed.mp4") });
  await service.handle(owner, { action: "control", operation: "retry", id: failed.id });
  assert.equal(resolutions.length, 1);
  assert.equal(resolutions[0].text, candidate.sourceUrl);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].resolved.candidate.downloadUrl, "https://cdn.example/refreshed.mp4?signature=fresh");
  assert.equal(calls[0].resolved.savePath, failed.filePath);
  const cancelled = store.upsertItem({ kind: "video", status: "cancelled", sourceUrl: candidate.sourceUrl, filePath: path.join(directory, "cancelled.mp4") });
  await service.handle(owner, { action: "control", operation: "retry", id: cancelled.id });
  assert.equal(resolutions.length, 1, "cancellation alone does not require resolving an otherwise valid URL");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].id, cancelled.id);
  assert.equal(calls[1].resolved, undefined);
});

function completedRecoveryFile(context, patch = {}) {
  const original = path.join(context.directory, "original.mp4");
  const replacement = path.join(context.directory, "moved.mp4");
  const bytes = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom-original-media")]);
  fs.writeFileSync(replacement, bytes);
  const item = context.store.upsertItem({ kind: "video", status: "completed", title: "保留资料", filePath: original, receivedBytes: bytes.length,
    tags: ["旧标签"], transcript: "[00:03] 字幕", summary: "原总结", ...patch });
  const note = context.store.addNote(item.id, { seconds: 3, text: "原笔记" });
  context.dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [replacement] });
  return { item, original, replacement, bytes, note };
}

test("missing files and unsupported local formats remain distinct and file probes do not alter completed records", async t => {
  const f = fixture(t); const { item, original } = completedRecoveryFile(f);
  const missing = await f.service.handle(f.owner, { action: "detail", id: item.id });
  assert.equal(missing.fileState.status, "missing"); assert.equal(missing.issue.code, "FILE_MISSING"); assert.equal(missing.playbackUrl, "");
  assert.equal(f.store.getItem(item.id).status, "completed");
  const first = await f.service.handle(f.owner, { action: "list" });
  assert.equal(first.items[0].issue.code, "FILE_MISSING");
  fs.writeFileSync(original, "restored");
  assert.equal((await f.service.handle(f.owner, { action: "list" })).items[0].fileState.status, "missing", "Progress refresh uses the bounded cache");
  assert.equal((await f.service.handle(f.owner, { action: "list", checkFiles: true })).items[0].fileState.status, "available");
  const mkv = path.join(f.directory, "unsupported.mkv"); fs.writeFileSync(mkv, "fixture");
  const unsupported = f.store.upsertItem({ kind: "video", status: "completed", filePath: mkv });
  assert.equal((await f.service.handle(f.owner, { action: "detail", id: unsupported.id })).issue.code, "FORMAT_UNSUPPORTED");
});

test("relocation preserves identity, notes, transcript, summary and concurrently edited tags", async t => {
  const f = fixture(t); const { item, replacement, note } = completedRecoveryFile(f);
  f.dialog.showOpenDialog = async () => {
    f.store.updateItem(item.id, { tags: ["修改后的标签"], summary: "更新后的总结" });
    return { canceled: false, filePaths: [replacement] };
  };
  const result = await f.service.handle(f.owner, { action: "file-relocate", id: item.id });
  assert.equal(result.relocated, true); assert.equal(result.item.id, item.id); assert.equal(result.item.filePath, await fsp.realpath(replacement));
  assert.equal(result.item.createdAt, item.createdAt); assert.equal(result.item.completedAt, item.completedAt);
  assert.deepEqual(result.item.tags, ["修改后的标签"]); assert.equal(result.item.summary, "更新后的总结"); assert.equal(result.item.transcript, item.transcript);
  assert.deepEqual(f.store.listNotes(item.id), [note]);
  assert.equal((await f.service.handle(f.owner, { action: "file-check", id: item.id })).fileState.status, "available");
});

test("cancelled relocation and owner cancellation never update the path", async t => {
  const f = fixture(t); const { item, replacement } = completedRecoveryFile(f);
  f.dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [replacement] });
  assert.deepEqual(await f.service.handle(f.owner, { action: "file-relocate", id: item.id }), { cancelled: true });
  assert.deepEqual(f.store.getItem(item.id), item);
  f.dialog.showOpenDialog = async () => { f.service.cancelOwner(f.owner.id); return { canceled: false, filePaths: [replacement] }; };
  assert.deepEqual(await f.service.handle(f.owner, { action: "file-relocate", id: item.id }), { cancelled: true });
  assert.deepEqual(f.store.getItem(item.id), item);
});

test("relocation rejects renderer paths, unfinished downloads, directory paths, wrong size and renamed non-media", async t => {
  const f = fixture(t); const { item, replacement, bytes } = completedRecoveryFile(f);
  for (const input of [{ path: replacement }, { filePath: replacement }]) await assert.rejects(f.service.handle(f.owner, { action: "file-relocate", id: item.id, ...input }), { code: "FILE_MISMATCH" });
  for (const status of ["queued", "downloading", "paused", "failed", "interrupted", "cancelled"]) {
    f.store.updateItem(item.id, { status });
    await assert.rejects(f.service.handle(f.owner, { action: "file-relocate", id: item.id }), { code: "FILE_PENDING" });
  }
  f.store.updateItem(item.id, { status: "completed" });
  for (const selected of ["relative.mp4", path.join(f.directory, "program.exe"), `${replacement}\0`, f.directory]) {
    f.dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selected] });
    await assert.rejects(f.service.handle(f.owner, { action: "file-relocate", id: item.id }), { code: "FILE_MISMATCH" });
  }
  f.dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [replacement] });
  fs.writeFileSync(replacement, "wrong size");
  await assert.rejects(f.service.handle(f.owner, { action: "file-relocate", id: item.id }), { code: "FILE_MISMATCH" });
  fs.writeFileSync(replacement, Buffer.alloc(bytes.length, "X"));
  await assert.rejects(f.service.handle(f.owner, { action: "file-relocate", id: item.id }), { code: "FILE_MISMATCH" });
  assert.equal(f.store.getItem(item.id).filePath, item.filePath);
});

test("only one relocation can run per record and stale dialogs cannot overwrite a newer path", async t => {
  const f = fixture(t); const { item, replacement } = completedRecoveryFile(f);
  let release; f.dialog.showOpenDialog = () => new Promise(resolve => { release = resolve; });
  const pending = f.service.handle(f.owner, { action: "file-relocate", id: item.id });
  await assert.rejects(f.service.handle({ id: 99 }, { action: "file-relocate", id: item.id }), { code: "RELOCATION_BUSY" });
  const newer = path.join(f.directory, "newer.mp4"); f.store.updateItem(item.id, { filePath: newer });
  release({ canceled: false, filePaths: [replacement] });
  await assert.rejects(pending, { code: "FILE_CHANGED" });
  assert.equal(f.store.getItem(item.id).filePath, newer); assert.equal(f.service.relocations.size, 0);
});

test("unknown sizes allow explicit original-file selection without claiming content identity", async t => {
  const f = fixture(t); const { item } = completedRecoveryFile(f, { receivedBytes: 0, totalBytes: 0 });
  const result = await f.service.handle(f.owner, { action: "file-relocate", id: item.id });
  assert.equal(result.validation, "format-readable");
  assert.equal(f.store.getItem(item.id).receivedBytes, 0);
});

test("recovery responses preserve structured resolver categories without private exception text", async t => {
  const f = fixture(t);
  for (const [code, category] of [["RESOLVE_TIMEOUT", "network"], ["DRM_VIDEO", "format"], ["SEGMENTED_VIDEO", "format"], ["INVALID_SHARE_LINK", "resolve"]]) {
    f.service.resolver.resolve = async () => { throw Object.assign(new Error("C:\\private\\secret https://site.test/?token=abc"), { code }); };
    const result = await f.service.handle(f.owner, { action: "resolve", text: "untrusted", recoverable: true });
    assert.equal(result.ok, false); assert.equal(result.issue.code, code); assert.equal(result.issue.category, category);
    assert.doesNotMatch(JSON.stringify(result), /private|secret|token|abc/);
  }
  f.service.resolver.resolve = async () => { throw new Error("C:\\private\\secret"); };
  assert.equal((await f.service.handle(f.owner, { action: "resolve", recoverable: true })).issue.code, "RESOLVE_FAILED");
});

test("opening failed share sources accepts only one validated Douyin page and preserves the workspace", async t => {
  const f = fixture(t); const opened = []; f.service.openSource = async (...args) => opened.push(args);
  await f.service.handle(f.owner, { action: "share-source", text: "复制此分享 https://v.douyin.com/abc123/" }, { workspaceId: "work" });
  assert.deepEqual(opened, [["https://v.douyin.com/abc123/", "work"]]);
  for (const text of ["file:///C:/secret", "javascript:alert(1)", "https://evil.test/", "https://v.douyin.com/abc123/ https://v.douyin.com/xyz456/"]) await assert.rejects(f.service.handle(f.owner, { action: "share-source", text }));
  assert.equal(opened.length, 1);
});

test("known user guidance survives recovery wrapping but unexpected native paths stay private", async t => {
  const f = fixture(t); const item = f.store.upsertItem({ kind: "video", status: "completed" });
  const noTranscript = await f.service.handle(f.owner, { action: "summarize", id: item.id, requestId: "test-guidance", recoverable: true });
  assert.match(noTranscript.issue.message, /请先导入字幕|粘贴视频文字/);
  const { item: relocation } = completedRecoveryFile(f);
  f.dialog.showOpenDialog = async () => { throw new Error("C:\\private\\account-name.mp4 EACCES"); };
  const nativeError = await f.service.handle(f.owner, { action: "file-relocate", id: relocation.id, recoverable: true });
  assert.equal(nativeError.ok, false); assert.doesNotMatch(nativeError.issue.message, /private|account-name|EACCES/);
});

test("existing MKV files can use the system player while executables remain denied", async t => {
  const f = fixture(t); const opened = []; f.service.shell.openPath = async file => { opened.push(file); return ""; };
  const filePath = path.join(f.directory, "system-player.mkv"); fs.writeFileSync(filePath, "\x1aE\xdf\xa3fixture", "binary");
  const item = f.store.upsertItem({ kind: "video", status: "completed", filePath });
  const detail = await f.service.handle(f.owner, { action: "detail", id: item.id });
  assert.equal(detail.issue.code, "FORMAT_UNSUPPORTED");
  await f.service.handle(f.owner, { action: "open", id: item.id });
  assert.deepEqual(opened, [filePath]);
});
