const path = require("node:path");
const installed = new WeakSet();

function installExtensionStorageEvents(targetSession) {
  if (installed.has(targetSession)) return;
  installed.add(targetSession);
  // Re-evaluate the native regression test when upgrading Electron.
  if (Number(process.versions.electron?.split(".")[0]) !== 44) return;
  const filePath = path.join(__dirname, "extension-storage-events-preload.cjs");
  for (const type of ["frame", "service-worker"]) {
    targetSession.registerPreloadScript({ id: `qiye-storage-events-${type}`, type, filePath });
  }
}

module.exports = { installExtensionStorageEvents };
