// A webContents can stay alive while its renderer stops answering JavaScript.
// Keep one probe in flight per page so retries do not enqueue more scripts.
function createTabCloseProtection({ timeoutMs = 3000 } = {}) {
  const probes = new WeakMap();
  const closes = new WeakMap();

  async function probe(contents, check) {
    let operation = probes.get(contents);
    if (!operation) {
      operation = Promise.resolve().then(check).then(
        value => ({ status: "complete", value }),
        () => ({ status: "error" }),
      ).finally(() => {
        if (probes.get(contents) === operation) probes.delete(contents);
      });
      probes.set(contents, operation);
    }
    let timer;
    try {
      return await Promise.race([
        operation,
        new Promise(resolve => { timer = setTimeout(() => resolve({ status: "timeout" }), timeoutMs); }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  function close(tab, action) {
    if (closes.has(tab)) return closes.get(tab);
    const operation = Promise.resolve().then(action).finally(() => {
      if (closes.get(tab) === operation) closes.delete(tab);
    });
    closes.set(tab, operation);
    return operation;
  }

  return { probe, close };
}

module.exports = { createTabCloseProtection };
