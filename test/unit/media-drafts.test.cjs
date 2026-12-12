const test = require("node:test");
const assert = require("node:assert/strict");
const { createMediaDrafts } = require("../../renderer/media-drafts.js");
const base = { tags: "", transcript: "已保存", note: "", seconds: "0", noteId: "" };
const key = { kind: "media", workspaceId: "personal", id: "video-a" };
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };
function setup(saved = null) {
  let record = { revision: 0, data: saved }, writes = [], failure = false, hold;
  const api = {
    getFormDraft: async () => structuredClone(record),
    saveFormDraft: async input => {
      writes.push(structuredClone(input));
      if (hold) { const pending = hold; hold = null; await pending.promise; }
      if (failure) throw Error("isolated write failure");
      assert.equal(input.revision, record.revision);
      record = { revision: record.revision + 1, data: structuredClone(input.data) };
      return { revision: record.revision };
    },
  };
  const controller = () => createMediaDrafts({ api, delay: 100000 });
  return { controller, api, writes, get record() { return record; }, fail: value => { failure = value; }, hold: value => { hold = value; } };
}
test("media drafts restore only changed fields and preserve newer formal fields", async () => {
  const env = setup({ base, values: { ...base, note: "草稿" } });
  const store = env.controller(), entry = await store.open(key, { ...base, transcript: "新正式字幕" });
  assert.equal(entry.values.note, "草稿"); assert.equal(entry.values.transcript, "新正式字幕");
  assert.equal(entry.conflict, null); assert.equal(entry.restored, true);
  assert.equal(await store.flushAll(), true);
});
test("changed formal and draft copies require an explicit recovery choice", async () => {
  const env = setup({ base, values: { ...base, transcript: "旧草稿" } });
  const store = env.controller(), entry = await store.open(key, { ...base, transcript: "别人修改" });
  assert.equal(entry.values.transcript, "别人修改"); assert.equal(entry.conflict.transcript, "旧草稿");
  assert.equal(await store.flushAll(), false); assert.equal(env.writes.length, 0);
  store.restore(entry); assert.equal(await store.flushAll(), true); assert.equal(env.record.data.values.transcript, "旧草稿");
});
test("typing while a draft write is pending survives ordered saves and restart", async () => {
  const env = setup(), store = env.controller(), entry = await store.open(key, base), pending = deferred();
  store.set(entry, { ...base, note: "第一句" }); env.hold(pending);
  const first = store.flush(entry); await new Promise(resolve => setImmediate(resolve));
  store.set(entry, { ...base, note: "第一句，第二句" }); const last = store.flushAll();
  pending.resolve(); await first; assert.equal(await last, true);
  const reopened = await env.controller().open(key, base);
  assert.equal(reopened.values.note, "第一句，第二句"); assert.equal(env.record.revision, 2);
});
test("formal save clears its field only and does not erase edits after submit", async () => {
  const env = setup(), store = env.controller(), entry = await store.open(key, base);
  store.set(entry, { ...base, transcript: "新字幕之后继续输入", note: "未保存笔记" });
  store.rebase(entry, { transcript: "新字幕" }); await store.flushAll();
  assert.equal(env.record.data.values.note, "未保存笔记");
  assert.equal(env.record.data.values.transcript, "新字幕之后继续输入");
  store.set(entry, { ...entry.values, transcript: "新字幕", note: "" }); await store.flushAll();
  assert.equal(env.record.data, null);
});
test("discard tombstone survives restart, but later typing is retained", async () => {
  const env = setup(), store = env.controller(), entry = await store.open(key, base);
  store.set(entry, { ...base, note: "旧草稿" }); await store.flushAll();
  const pending = deferred(); env.hold(pending); const discarded = store.discard(entry);
  await new Promise(resolve => setImmediate(resolve));
  store.set(entry, { ...entry.values, note: "弃稿后新输入" }); const flushed = store.flushAll();
  pending.resolve(); await discarded; await flushed;
  assert.equal((await env.controller().open(key, base)).values.note, "弃稿后新输入");
  await store.discard(entry); await store.flushAll();
  assert.equal((await env.controller().open(key, base)).values.note, "");
});
test("failed persistence keeps input and blocks successful exit until retried", async () => {
  const env = setup(), store = env.controller(), entry = await store.open(key, base);
  store.set(entry, { ...base, note: "保留输入" }); env.fail(true);
  assert.equal(await store.flushAll(), false); assert.equal(entry.values.note, "保留输入");
  assert.match(entry.error, /未能保存/); env.fail(false); await store.retry(entry);
  assert.equal(env.record.data.values.note, "保留输入"); assert.equal(await store.flushAll(), true);
});
test("retry after a previously successful save keeps newer failed input", async () => {
  const env = setup(), store = env.controller(), entry = await store.open(key, base);
  store.set(entry, { ...base, note: "第一句" }); await store.flushAll();
  store.set(entry, { ...base, note: "第二句" }); env.fail(true); assert.equal(await store.flushAll(), false);
  env.fail(false); await store.retry(entry);
  assert.equal(entry.conflict, null); assert.equal(env.record.data.values.note, "第二句");
  await store.flushAll();
});
test("exit flush drains input typed during an outstanding storage write", async () => {
  const env = setup(), store = env.controller(), entry = await store.open(key, base), pending = deferred();
  store.set(entry, { ...base, note: "退出前输入" }); env.hold(pending);
  const leaving = store.flushAll(); await new Promise(resolve => setImmediate(resolve));
  store.set(entry, { ...base, note: "等待保存时继续输入" });
  pending.resolve(); assert.equal(await leaving, true);
  assert.equal(env.record.data.values.note, "等待保存时继续输入");
});
test("reopening after the formal record changes exposes the conflicting cached draft", async () => {
  const env = setup(), store = env.controller(), entry = await store.open(key, base);
  store.set(entry, { ...base, transcript: "本地草稿" }); await store.flushAll();
  await store.open(key, { ...base, transcript: "新正式文字" });
  assert.equal(entry.values.transcript, "新正式文字"); assert.equal(entry.conflict.transcript, "本地草稿");
  assert.equal(await store.flushAll(), false);
  store.keep(entry); await store.flushAll(); assert.equal(env.record.data, null);
});
test("exit waits for a discard queued while its draft write is pending", async () => {
  const env = setup(), store = env.controller(), entry = await store.open(key, base), pending = deferred();
  store.set(entry, { ...base, note: "待丢弃" }); env.hold(pending);
  const leaving = store.flushAll(); await new Promise(resolve => setImmediate(resolve));
  const discarded = store.discard(entry); pending.resolve();
  assert.equal(await leaving, true); await discarded;
  assert.equal(env.record.data, null);
});
