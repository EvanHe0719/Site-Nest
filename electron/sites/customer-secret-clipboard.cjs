// Own only the value written by this feature; never clear a newer clipboard.
function createCustomerSecretClipboard(clipboard, { delay = 30000, schedule = setTimeout, cancel = clearTimeout } = {}) {
  let timer = null, current = null, revision = 0;
  function clear() {
    if (timer) cancel(timer);
    timer = null;
    const previous = current; current = null;
    const captured = ++revision;
    if (previous === null) return;
    const apply = value => { if (revision === captured && value === previous) clipboard.clear(); };
    try {
      const value = clipboard.readText();
      if (value && typeof value.then === 'function') return value.then(apply).catch(() => {});
      apply(value);
    } catch { /* Clipboard may be unavailable during OS shutdown. */ }
  }
  function copy(secret) {
    const committed = () => {
      revision++;
      if (timer) cancel(timer);
      current = secret;
      timer = schedule(clear, delay); timer?.unref?.();
    };
    const result = clipboard.writeText(secret);
    if (result && typeof result.then === 'function') return result.then(committed);
    committed();
  }
  return { copy, clear };
}
module.exports = { createCustomerSecretClipboard };
