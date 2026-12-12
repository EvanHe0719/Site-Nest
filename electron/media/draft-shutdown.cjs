const FLUSH_SCRIPT = `(async () => {
  const library = window.siteNestMediaLibrary;
  const english = window.QiyeEnglishLearning;
  const context = window.siteNestSiteLibraryContext;
  let timer;
  const positions = typeof context?.flush === "function" ? Promise.race([
    Promise.resolve().then(() => context.flush()).catch(() => undefined),
    new Promise(resolve => { timer = setTimeout(resolve, 500); }),
  ]).finally(() => clearTimeout(timer)) : Promise.resolve();
  const media = typeof library?.flushDrafts === "function" ? Promise.resolve().then(() => library.flushDrafts()) : Promise.resolve(true);
  const learning = typeof english?.flushDrafts === "function" ? Promise.resolve().then(() => english.flushDrafts()) : Promise.resolve(true);
  const [saved, learned] = await Promise.all([media, learning, positions]);
  return saved === true && learned === true;
})()`;

function liveWindow(window) {
  return Boolean(window && !window.isDestroyed() && window.webContents && !window.webContents.isDestroyed());
}

function createMediaDraftShutdownGuard({ timeoutMs = 3000, onFailure = () => {} } = {}) {
  const pending = new WeakMap();
  function flush(window) {
    if (!liveWindow(window) || !window.webContents.getURL()) return Promise.resolve(true);
    if (pending.has(window)) return pending.get(window);
    let timer;
    const operation = Promise.race([
      Promise.resolve().then(() => window.webContents.executeJavaScript(FLUSH_SCRIPT))
        .then(saved => saved === true ? "saved" : "failed", () => "failed"),
      new Promise(resolve => { timer = setTimeout(() => resolve("timeout"), timeoutMs); }),
    ]).then(result => {
      if (result === "saved" || !liveWindow(window)) return true;
      // Never print the renderer error: it may include draft text. A cancelled
      // exit keeps the original input and lets the user retry after recovery.
      try { Promise.resolve(onFailure(window, result)).catch(() => undefined); } catch { /* Reporting cannot turn failure into permission to close. */ }
      return false;
    }).finally(() => {
      clearTimeout(timer);
      if (pending.get(window) === operation) pending.delete(window);
    });
    pending.set(window, operation);
    return operation;
  }
  return { flush };
}

module.exports = { createMediaDraftShutdownGuard };
