const test = require("node:test");
const assert = require("node:assert/strict");
const { createTabCloseProtection } = require("../../electron/browser/tab-close-protection.cjs");

function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

test("a hung page gets a bounded result and retry waits for the same probe", async () => {
  const guard = createTabCloseProtection({ timeoutMs: 20 }), page = {}, pending = deferred();
  let calls = 0;
  const check = () => { calls++; return pending.promise; };
  assert.deepEqual(await guard.probe(page, check), { status: "timeout" });
  const retry = guard.probe(page, check);
  pending.resolve({ hasBeforeUnload: true });
  assert.deepEqual(await retry, { status: "complete", value: { hasBeforeUnload: true } });
  assert.equal(calls, 1, "Waiting again must not enqueue scripts into a frozen renderer");
  assert.deepEqual(await guard.probe(page, () => ({ fresh: true })), { status: "complete", value: { fresh: true } });
});

test("failure after timeout is handled and a fresh check can run", async () => {
  const guard = createTabCloseProtection({ timeoutMs: 20 }), page = {}, pending = deferred();
  assert.equal((await guard.probe(page, () => pending.promise)).status, "timeout");
  const retry = guard.probe(page, () => assert.fail("must reuse pending check"));
  pending.reject(new Error("untrusted page text must not escape the probe"));
  assert.deepEqual(await retry, { status: "error" });
  assert.equal((await guard.probe(page, () => false)).status, "complete");
});

test("a stuck page cannot block another page's safety check", async () => {
  const guard = createTabCloseProtection({ timeoutMs: 20 });
  const hung = guard.probe({}, () => new Promise(() => {}));
  assert.deepEqual(await guard.probe({}, () => ({ safe: true })), { status: "complete", value: { safe: true } });
  assert.equal((await hung).status, "timeout");
});

test("concurrent close requests share one action and cancelling permits a later retry", async () => {
  const guard = createTabCloseProtection(), tab = {}, pending = deferred();
  let calls = 0;
  const first = guard.close(tab, () => { calls++; return pending.promise; });
  const second = guard.close(tab, () => assert.fail("duplicate close"));
  assert.equal(first, second);
  pending.resolve({ closeCancelled: true });
  assert.deepEqual(await second, { closeCancelled: true });
  assert.equal(calls, 1);
  assert.equal(await guard.close(tab, () => "retry"), "retry");
});

test("failed close requests release the pending slot", async () => {
  const guard = createTabCloseProtection(), tab = {};
  await assert.rejects(guard.close(tab, () => { throw new Error("stale tab"); }), /stale/);
  assert.equal(await guard.close(tab, () => "fresh"), "fresh");
});
