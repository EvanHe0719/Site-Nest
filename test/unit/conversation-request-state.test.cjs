const test = require("node:test");
const assert = require("node:assert/strict");
const { createConversationListReader, cancelConversationRequest } = require("../../renderer/conversation-library.js");

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const filters = (query = "", overrides = {}) => ({ workspaceId: "personal", query, archived: false, trash: false, ...overrides });
const result = limit => ({ total: 125, items: Array.from({ length: limit }, (_, id) => ({ id })) });

test("conversation loading more is single-flight and only commits its larger limit on success", async () => {
  const held = deferred(), calls = [];
  const reader = createConversationListReader(input => { calls.push(input); return calls.length === 1 ? result(50) : held.promise; });
  await reader.load(filters());
  const more = reader.more(); await reader.more(); await reader.more();
  assert.equal(calls.length, 2); assert.equal(calls[1].limit, 100);
  assert.equal(reader.snapshot().committed.limit, 50);
  held.reject(Error("read failed")); await more;
  assert.equal(reader.snapshot().committed.items.length, 50);
  await reader.more(); assert.equal(calls.length, 2, "A failed read requires retry instead of silently skipping ahead");
});

test("retry uses the failed filter and limit while changed filters start with a fresh 50", async () => {
  const calls = [];
  const reader = createConversationListReader(input => { calls.push(input); if (calls.length === 2) throw Error("fixture"); return result(input.limit); });
  await reader.load(filters("原查询")); await reader.more(); await reader.retry();
  assert.deepEqual(calls[2], calls[1]); assert.equal(reader.snapshot().committed.limit, 100);
  await reader.load(filters("新查询")); assert.equal(calls.at(-1).limit, 50);
  await reader.more(); await reader.load(filters("新查询", { workspaceId: "work" }));
  assert.equal(calls.at(-1).limit, 50); assert.equal(reader.snapshot().failure, null);
});

test("new conversation filters win over stale successful and failed reads without reporting stale errors", async () => {
  for (const failed of [false, true]) {
    const held = deferred(), notices = [];
    const reader = createConversationListReader(input => input.query === "旧" ? held.promise : result(1), value => notices.push(value));
    const old = reader.load(filters("旧")); await reader.load(filters("新"));
    const count = notices.length;
    if (failed) held.reject(Error("obsolete")); else held.resolve(result(50));
    await old;
    assert.equal(notices.length, count); assert.equal(reader.snapshot().committed.filters.query, "新");
    assert.equal(reader.snapshot().failure, null);
  }
});

test("duplicate reads deduplicate but a known metadata change can force a fresh list", async () => {
  const held = deferred(), calls = [];
  const reader = createConversationListReader(input => { calls.push(input); return held.promise; });
  const first = reader.load(filters("主题")); await reader.load(filters(" 主题 "));
  const changed = reader.load(filters("主题"), { force: true });
  assert.equal(calls.length, 2); held.resolve(result(50)); await Promise.all([first, changed]);
  assert.equal(reader.snapshot().committed.items.length, 50);
});

test("typing invalidates in-flight reads immediately before the debounce issues the new query", async () => {
  for (const failed of [false, true]) {
    const held = deferred(), calls = [];
    const reader = createConversationListReader(input => { calls.push(input); return input.query === "旧" ? held.promise : result(input.limit); });
    await reader.load(filters()); const original = reader.snapshot().committed;
    const old = reader.load(filters("旧")); reader.stage(filters("新"));
    assert.equal(reader.snapshot().pending.scheduled, true);
    await reader.more(); await reader.retry(); assert.equal(calls.length, 2, "Typing does not run a query or permit loading an old page");
    if (failed) held.reject(Error("obsolete while typing")); else held.resolve(result(1));
    await old;
    assert.equal(reader.snapshot().committed, original); assert.equal(reader.snapshot().pending.filters.query, "新");
    assert.equal(reader.snapshot().failure, null);
    await reader.load(filters("新")); assert.equal(calls.length, 3);
    assert.equal(reader.snapshot().committed.filters.query, "新");
  }
});

test("failed cancellation restores the same request for retry and ignores repeated stop clicks", async () => {
  const held = deferred(), request = { id: "first", stopping: false }; let calls = 0, updates = 0;
  const cancel = () => { calls++; return held.promise; };
  const first = cancelConversationRequest(request, cancel, item => item === request, () => updates++);
  await cancelConversationRequest(request, cancel, item => item === request, () => updates++);
  assert.equal(calls, 1); assert.equal(request.stopping, true);
  held.reject(Error("cancel failed")); await assert.rejects(first, /cancel failed/);
  assert.equal(request.stopping, false); assert.equal(updates, 2);
  await cancelConversationRequest(request, async () => { calls++; return { ok: true }; }, item => item === request);
  assert.equal(calls, 2); assert.equal(request.stopping, true);
});

test("an old cancellation failure cannot reset or report against a newer conversation request", async () => {
  const held = deferred(), old = { id: "old", stopping: false }, next = { id: "next", stopping: false };
  let current = old, updates = 0;
  const stopping = cancelConversationRequest(old, () => held.promise, item => item === current, () => updates++);
  current = next; held.reject(Error("late cancellation error")); await stopping;
  assert.equal(next.stopping, false); assert.equal(updates, 1);
});

test("a negative cancellation response is retryable instead of leaving stop permanently disabled", async () => {
  const request = { id: "negative", stopping: false };
  await assert.rejects(cancelConversationRequest(request, async () => ({ ok: false, error: { message: "未确认停止" } }), () => true), /未确认停止/);
  assert.equal(request.stopping, false);
});
