// Keep a Customer page alive only while an authorized query is using it.
// Counts are ephemeral and never change the user's keep-running preference.
function createCustomerPageLease() {
  const counts = new WeakMap();
  async function run(tab, operation) {
    if (!tab || typeof tab !== 'object' || typeof operation !== 'function') {
      throw new TypeError('Customer 页面查询参数无效');
    }
    // Acquire before calling the operation or yielding to another task.
    counts.set(tab, (counts.get(tab) || 0) + 1);
    try { return await operation(); }
    finally {
      const remaining = (counts.get(tab) || 1) - 1;
      if (remaining > 0) counts.set(tab, remaining);
      else counts.delete(tab);
    }
  }
  return { run, has: tab => counts.has(tab) };
}

module.exports = { createCustomerPageLease };
