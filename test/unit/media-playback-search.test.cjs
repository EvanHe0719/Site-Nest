const test = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const { LibraryStore } = require("../../electron/media/library-store.cjs");
const { MediaLibraryService } = require("../../electron/media/library-service.cjs");
const { transcriptCues, searchMatch, normalizePlayback } = require("../../electron/media/content-navigation.cjs");
const { createPlaybackProgress, playMedia } = require("../../renderer/media-library.js");

test("search returns a safe matching excerpt and exact note or legacy subtitle target", () => {
  const item = { kind: "video", title: "测试视频", transcript: "[0:03] 第一段\n[1:25] 费用核对 <img onerror=alert(1)>\n[2:00] 结尾" };
  assert.deepEqual(transcriptCues(item.transcript).map(cue => cue.seconds), [3, 85, 120]);
  const match = searchMatch(item, [], "费用");
  assert.equal(match.field, "transcript"); assert.equal(match.seconds, 85); assert.equal(item.transcript.slice(match.offset, match.offset + match.length), "费用");
  const note = searchMatch(item, [{ id: "n", text: "先核对费用", seconds: 30 }], "费用");
  assert.equal(note.noteId, "n"); assert.equal(note.seconds, 30); assert.equal(note.field, "note");
  assert.equal(searchMatch({ kind: "offline", transcript: "正文费用" }, [], "费用").field, "offline");
  assert.equal(searchMatch(item, [], "不存在"), null);
  assert.equal(transcriptCues("[17s] 旧版下载字幕")[0].seconds, 17);
  const multiline = { kind: "video", transcript: "[0:03] 第一行\n换行命中\n[0:10] 下一段" };
  assert.equal(searchMatch(multiline, [], "换行命中").seconds, 3);
  assert.equal(transcriptCues(multiline.transcript)[0].text, "第一行\n换行命中");
});

test("playback validates finite positions, clears completed progress and preserves content", async t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  const store = new LibraryStore({ db });
  const item = store.upsertItem({ id: "v", kind: "video", status: "completed", transcript: "[0:17] 查找字幕", summary: "保留总结", tags: ["工作"] });
  const service = new MediaLibraryService({ getStore: () => store });
  await service.handle({}, { action: "playback-save", id: item.id, seconds: 25.125, duration: 80 });
  assert.equal(store.getItem("v").playback.seconds, 25.125);
  assert.equal(store.getItem("v").summary, "保留总结");
  assert.equal(store.listItems({ query: "查找" }).items[0].match.seconds, 17);
  assert.equal(store.listItems({ query: "查找" }).items[0].transcript, "");
  await service.handle({}, { action: "playback-save", id: item.id, seconds: 80, duration: 80, completed: true });
  assert.equal(store.getItem("v").playback.seconds, 0); assert.equal(store.getItem("v").playback.completed, true);
  for (const seconds of [NaN, Infinity, -1, 90]) await assert.rejects(service.handle({}, { action: "playback-save", id: item.id, seconds, duration: 80 }), /播放位置/);
  store.upsertItem({ id: "offline", kind: "offline", status: "completed" });
  await assert.rejects(service.handle({}, { action: "playback-save", id: "offline", seconds: 1, duration: 80 }), /已下载的视频/);
  assert.throws(() => normalizePlayback({ seconds: 0, duration: Infinity }), /播放位置/);
});

test("playback writes are throttled and shutdown drains the newest position after an in-flight write", async () => {
  let now = 0, release; const calls = [];
  const tracker = createPlaybackProgress({ now: () => now, save: async value => { calls.push(value); if (calls.length === 1) await new Promise(resolve => { release = resolve; }); } });
  tracker.record("v", { seconds: 1, duration: 80 }); tracker.record("v", { seconds: 2, duration: 80 });
  assert.equal(calls.length, 0);
  now = 5001; tracker.record("v", { seconds: 5, duration: 80 });
  assert.equal(calls.length, 1);
  tracker.record("v", { seconds: 15, duration: 80 });
  const draining = tracker.flush(); release(); assert.equal(await draining, true);
  assert.deepEqual(calls.map(value => value.seconds), [5, 15]);
  tracker.record("v", { seconds: 15, duration: 80 }); await tracker.flush(); assert.equal(calls.length, 2);
});

test("a failed playback write remains retryable without deleting the most recent position", async () => {
  let fails = true; const status = [], saved = [];
  const tracker = createPlaybackProgress({ now: () => 0, save: async value => { if (fails) throw Error("failure"); saved.push(value); }, changed: value => status.push(value) });
  tracker.record("v", { seconds: 20, duration: 80 }); assert.equal(await tracker.flush(), false);
  tracker.record("v", { seconds: 25, duration: 80 }); fails = false;
  assert.equal(await tracker.flush(), true); assert.equal(saved[0].seconds, 25); assert.equal(status.at(-1), "");
});

test("intentional pauses or changed media cancel pending play without hiding real playback errors", async () => {
  const abort = Object.assign(new Error("interrupted"), { name: "AbortError" });
  await playMedia({ paused: true, play: async () => { throw abort; } });
  await playMedia({ paused: false, play: async () => { throw abort; } }, () => false);
  await assert.rejects(playMedia({ paused: false, play: async () => { throw abort; } }), error => error === abort);
  const decode = Object.assign(new Error("unsupported"), { name: "NotSupportedError" });
  await assert.rejects(playMedia({ paused: true, play: async () => { throw decode; } }), error => error === decode);
});
