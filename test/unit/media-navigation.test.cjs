const test = require("node:test");
const assert = require("node:assert/strict");
const { mediaFilters, createMediaPager, sameNoteDraft } = require("../../renderer/media-library.js");
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

test("media paging commits only successful reads and ignores repeated pagination while waiting", async () => {
  const calls = [], hold = deferred();
  const pager = createMediaPager(input => { calls.push(input); return calls.length === 1 ? { total: 55, items: ["first"] } : hold.promise; });
  await pager.load({ author: "已应用作者" });
  const loading = pager.move(1); pager.move(1); pager.reload();
  assert.equal(calls.length, 2); assert.equal(calls[1].offset, 20); assert.equal(calls[1].author, "已应用作者");
  assert.equal(pager.snapshot().committed.request.offset, 0);
  hold.resolve({ total: 55, items: ["second"] }); await loading;
  assert.equal(pager.snapshot().committed.request.offset, 20);
});

test("media failed page keeps last result, needs explicit retry and retries exact failed request", async () => {
  const calls = []; let fail = false;
  const pager = createMediaPager(input => { calls.push(input); if (fail) throw Error("读取失败"); return { total: 55, items: [input.offset] }; });
  await pager.load({ query: "视频" }); fail = true; await pager.move(1);
  assert.equal(pager.snapshot().committed.request.offset, 0); assert.equal(pager.snapshot().failure.request.offset, 20);
  await pager.reload(); assert.equal(calls.length, 2);
  fail = false; await pager.retry(); assert.deepEqual(calls[2], calls[1]); assert.equal(pager.snapshot().committed.request.offset, 20);
});

test("new media query wins against an older response and shrinking results correct the page", async () => {
  const hold = deferred(); const calls = [];
  const pager = createMediaPager(input => { calls.push(input); return input.query === "旧" ? hold.promise : { total: 3, items: [input.query] }; });
  const old = pager.load({ query: "旧" }); await pager.load({ query: "新" }, 40);
  assert.deepEqual(calls.filter(input => input.query === "新").map(input => input.offset), [40, 0]);
  hold.resolve({ total: 90, items: ["旧"] }); await old;
  assert.equal(pager.snapshot().committed.request.query, "新"); assert.equal(pager.snapshot().committed.request.offset, 0);
});

test("media refresh keeps submitted filter snapshot and normalizes per-kind status", async () => {
  const calls = [], input = { kind: "video", query: " 城市 ", status: "failed", tags: ["旅行", "旅行"] };
  const pager = createMediaPager(request => { calls.push(request); return { total: 1, items: [] }; });
  await pager.load(input); input.query = "草稿"; input.tags.push("未提交"); await pager.reload(true);
  assert.equal(calls[1].query, "城市"); assert.deepEqual(calls[1].tags, ["旅行"]); assert.equal(calls[1].status, "completed"); assert.equal(calls[1].checkFiles, true);
  assert.equal(mediaFilters({ kind: "offline", status: "failed" }).status, "");
});

test("download change events coalesce behind a pending read and refresh the current applied page", async () => {
  const hold = deferred(), calls = [];
  const pager = createMediaPager(input => {
    calls.push(input);
    return calls.length === 2 ? hold.promise : { total: 55, items: [calls.length === 3 ? "completed" : "downloading"] };
  });
  await pager.load({ query: "视频", author: "已应用作者" });
  const moving = pager.move(1);
  pager.invalidate(); pager.invalidate(); pager.invalidate(); pager.move(1); pager.reload();
  assert.equal(calls.length, 2, "Change events do not interrupt the active read or replay page clicks");
  hold.resolve({ total: 55, items: ["downloading"] }); await moving;
  assert.equal(calls.length, 3, "The final event must cause exactly one follow-up read");
  assert.equal(calls[2].offset, 20); assert.equal(calls[2].query, "视频"); assert.equal(calls[2].author, "已应用作者");
  assert.deepEqual(pager.snapshot().committed.items, ["completed"]); assert.equal(pager.snapshot().pending, null);
});

test("a failed media read does not automatically retry or change pages when download events arrive", async () => {
  const hold = deferred(), calls = [];
  const pager = createMediaPager(input => { calls.push(input); return calls.length === 2 ? hold.promise : { total: 55, items: [input.offset] }; });
  await pager.load({ query: "失败查询" });
  const moving = pager.move(1); pager.invalidate(); hold.reject(Error("file check failed")); await moving;
  pager.invalidate(); pager.invalidate(); await pager.reload(); await pager.move(1);
  assert.equal(calls.length, 2); assert.equal(pager.snapshot().committed.request.offset, 0);
  assert.equal(pager.snapshot().failure.request.offset, 20);
  await pager.retry(); assert.equal(calls.length, 3); assert.deepEqual(calls[2], calls[1]);
  assert.equal(pager.snapshot().failure, null); assert.equal(pager.snapshot().committed.request.offset, 20);
});

test("typing invalidates old media reads immediately and disables old page or retry actions before debounce", async () => {
  for (const failed of [false, true]) {
    const hold = deferred(), calls = [];
    const pager = createMediaPager(input => { calls.push(input); return input.query === "旧" ? hold.promise : { total: 55, items: [input.query] }; });
    await pager.load({ query: "最初" }); const original = pager.snapshot().committed;
    const old = pager.load({ query: "旧" }); pager.invalidate(); pager.stage({ query: "新" });
    pager.invalidate(); await pager.move(1); await pager.reload(); await pager.retry();
    assert.equal(calls.length, 2); assert.equal(pager.snapshot().pending.scheduled, true);
    if (failed) hold.reject(Error("obsolete")); else hold.resolve({ total: 55, items: ["旧"] });
    await old;
    assert.equal(pager.snapshot().committed, original); assert.equal(pager.snapshot().failure, null);
    assert.equal(pager.snapshot().pending.query, "新");
    await pager.load({ query: "新" });
    assert.equal(calls.length, 3); assert.equal(pager.snapshot().committed.request.query, "新");
    assert.equal(pager.snapshot().pending, null);
  }
});

test("a newer filter supersedes the queued refresh without reopening the older filter", async () => {
  const hold = deferred(), calls = [];
  const pager = createMediaPager(input => { calls.push(input); return input.query === "旧" ? hold.promise : { total: 1, items: [input.query] }; });
  const old = pager.load({ query: "旧" }); pager.invalidate();
  await pager.load({ query: "新" }); hold.resolve({ total: 1, items: ["旧"] }); await old;
  assert.deepEqual(calls.map(input => input.query), ["旧", "新"]);
  assert.equal(pager.snapshot().committed.request.query, "新");
});

test("a change during the queued follow-up is read again without losing the final download state", async () => {
  const first = deferred(), followup = deferred(), calls = [];
  const pager = createMediaPager(input => { calls.push(input); return calls.length === 1 ? first.promise : calls.length === 2 ? followup.promise : { total: 1, items: ["completed"] }; });
  const loading = pager.load({}); pager.invalidate(); first.resolve({ total: 1, items: ["queued"] });
  await new Promise(resolve => setImmediate(resolve)); assert.equal(calls.length, 2);
  pager.invalidate(); pager.invalidate(); followup.resolve({ total: 1, items: ["downloading"] }); await loading;
  assert.equal(calls.length, 3); assert.deepEqual(pager.snapshot().committed.items, ["completed"]);
});

test("saved note only clears the exact submitted draft, preserving changed text, time and edit selection", () => {
  const submitted = { noteId: "", note: "第一条笔记", seconds: "12" };
  assert.equal(sameNoteDraft(submitted, { ...submitted, seconds: 12 }), true);
  assert.equal(sameNoteDraft(submitted, { ...submitted, note: "接着写的新内容" }), false);
  assert.equal(sameNoteDraft(submitted, { ...submitted, noteId: "another" }), false);
  assert.equal(sameNoteDraft(submitted, { ...submitted, seconds: "13" }), false);
});
