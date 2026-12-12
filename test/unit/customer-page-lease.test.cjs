const test = require('node:test');
const assert = require('node:assert/strict');
const { createCustomerPageLease } = require('../../electron/sites/customer-page-lease.cjs');

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('Customer query lease is acquired synchronously before work and preserves its result', async () => {
  const lease = createCustomerPageLease(), tab = { keepRunning: false }, wait = deferred();
  const pending = lease.run(tab, () => {
    assert.equal(lease.has(tab), true);
    return wait.promise;
  });
  assert.equal(lease.has(tab), true, 'Protection is present before the caller can schedule another task');
  assert.deepEqual(tab, { keepRunning: false }, 'The lease cannot mutate user preferences');
  wait.resolve('query-result');
  assert.equal(await pending, 'query-result'); assert.equal(lease.has(tab), false);
  assert.equal(lease.has(null), false);
});

test('nested queries retain the outer lease when the inner query finishes', async () => {
  const lease = createCustomerPageLease(), tab = {}, outerWait = deferred();
  const outer = lease.run(tab, async () => {
    const result = await lease.run(tab, () => {
      assert.equal(lease.has(tab), true); return 42;
    });
    assert.equal(result, 42); assert.equal(lease.has(tab), true);
    await outerWait.promise;
  });
  await Promise.resolve(); assert.equal(lease.has(tab), true);
  outerWait.resolve(); await outer; assert.equal(lease.has(tab), false);
});

test('concurrent same-page reads release independently and never protect another tab', async () => {
  const lease = createCustomerPageLease(), tab = {}, other = {}, firstWait = deferred(), secondWait = deferred(), otherWait = deferred();
  const first = lease.run(tab, () => firstWait.promise);
  const second = lease.run(tab, () => secondWait.promise);
  assert.equal(lease.has(other), false);
  const otherRead = lease.run(other, () => otherWait.promise);
  firstWait.resolve(); await first;
  assert.equal(lease.has(tab), true); assert.equal(lease.has(other), true);
  otherWait.resolve(); await otherRead;
  assert.equal(lease.has(other), false); assert.equal(lease.has(tab), true);
  secondWait.resolve(); await second; assert.equal(lease.has(tab), false);
});

test('synchronous and asynchronous failures release only their own lease', async () => {
  const lease = createCustomerPageLease(), tab = {}, wait = deferred();
  await assert.rejects(lease.run(tab, () => { throw new Error('fixture-sync'); }), /fixture-sync/);
  assert.equal(lease.has(tab), false);
  const held = lease.run(tab, () => wait.promise);
  await assert.rejects(lease.run(tab, async () => { throw new Error('fixture-async'); }), /fixture-async/);
  assert.equal(lease.has(tab), true);
  const rejected = assert.rejects(held, /fixture-pending/);
  wait.reject(new Error('fixture-pending')); await rejected;
  assert.equal(lease.has(tab), false);
  await assert.rejects(lease.run(null, () => {}), /参数无效/);
  await assert.rejects(lease.run(tab, null), /参数无效/);
  assert.equal(lease.has(tab), false);
});
