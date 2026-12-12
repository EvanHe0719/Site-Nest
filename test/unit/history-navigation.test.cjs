const test = require("node:test");
const assert = require("node:assert/strict");
const { createHistoryPager } = require("../../renderer/conversation-library.js");

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const page = (total, offset = 0) => ({ total, items: Array.from({ length: Math.min(50, Math.max(0, total - offset)) }, (_, i) => ({ id: offset + i })) });

test("history locks repeated page advances and commits an offset only after success", async () => {
  const held = deferred(), calls = [];
  const pager = createHistoryPager(input => { calls.push({ ...input }); return calls.length === 1 ? page(125) : held.promise; });
  await pager.load({ query: "已筛选" });
  const next = pager.move(1); await pager.move(1); await pager.move(-1);
  assert.equal(calls.length, 2); assert.equal(pager.snapshot().committed.request.offset, 0);
  held.resolve(page(125, 50)); await next;
  assert.equal(pager.snapshot().committed.request.offset, 50);
  assert.equal(calls[1].query, "已筛选");
});

test("a failed history page keeps the last successful results and retry uses the failed request", async () => {
  const calls = [], error = Error("network fixture");
  const pager = createHistoryPager(input => { calls.push({ ...input }); if (calls.length === 2) throw error; return page(125, input.offset); });
  await pager.load({ query: "订单", workspaceId: "work" });
  const previous = pager.snapshot().committed;
  await pager.move(1);
  assert.equal(pager.snapshot().committed, previous); assert.equal(pager.snapshot().failure.error, error);
  await pager.retry();
  assert.deepEqual(calls[2], calls[1]); assert.equal(pager.snapshot().committed.request.offset, 50);
  assert.equal(pager.snapshot().failure, null);
});

test("new filter submission wins over a delayed result or delayed failure", async () => {
  for (const fail of [false, true]) {
    const held = deferred();
    const pager = createHistoryPager(input => input.query === "旧" ? held.promise : page(3));
    const old = pager.load({ query: "旧" }); await pager.load({ query: "新" });
    if (fail) held.reject(Error("stale failure")); else held.resolve(page(120));
    await old;
    assert.equal(pager.snapshot().committed.request.query, "新");
    assert.equal(pager.snapshot().committed.total, 3); assert.equal(pager.snapshot().failure, null);
  }
});

test("history reload corrects a removed last page without displaying an inverted range", async () => {
  const calls = []; let remaining = 125;
  const pager = createHistoryPager(input => { calls.push({ ...input }); return page(remaining, input.offset); });
  await pager.load({ website: "example.test" }); await pager.move(1); await pager.move(1);
  remaining = 3; await pager.reload();
  assert.equal(pager.snapshot().committed.request.offset, 0);
  assert.equal(pager.snapshot().committed.items.length, 3);
  assert.deepEqual(calls.slice(-2).map(input => input.offset), [100, 0]);
  await pager.move(-1); await pager.move(1); assert.equal(calls.length, 5);
});

test("duplicate identical submissions share one pending history read while changed filters can replace it", async () => {
  const held = deferred(), calls = [];
  const pager = createHistoryPager(input => { calls.push({ ...input }); return held.promise; });
  const first = pager.load({ query: "a" }); await pager.load({ query: " a " });
  const latest = pager.load({ query: "b" });
  assert.equal(calls.length, 2); held.resolve(page(0)); await Promise.all([first, latest]);
  assert.equal(pager.snapshot().committed.request.query, "b");
  assert.equal(pager.snapshot().committed.request.offset, 0);
});
