const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { DataSafetyService, diagnosticReport } = require("./data-safety.cjs");
const { atomicWriteJson } = require("./state-store.cjs");

async function readErrorLogTail(filePath) {
  if (!filePath) return "";
  let handle;
  try {
    handle = await fsp.open(filePath, "r");
    const stat = await handle.stat();
    const size = Math.min(stat.size, 64 * 1024);
    const buffer = Buffer.alloc(size);
    const { bytesRead } = await handle.read(buffer, 0, size, stat.size - size);
    return buffer.subarray(0, bytesRead).toString("utf8");
  } catch { return ""; }
  finally { await handle?.close().catch(() => undefined); }
}

function registerDataSafetyIpc({ ipcMain, dialog, app, getMainWindow, getState, commitState, stateErrorLogPath, getRuntimeDiagnostics = async () => [] }) {
  const backupDirectory = path.join(app.getPath("userData"), "backups");
  const service = new DataSafetyService({ getState, commitState, backupDirectory, appVersion: app.getVersion() });
  const guarded = (handler) => async (event, input = {}) => {
    const window = getMainWindow();
    if (!window || window.isDestroyed() || event.sender !== window.webContents || (event.senderFrame && event.senderFrame !== window.webContents.mainFrame)) {
      throw new Error("仅栖页设置界面可以管理备份");
    }
    return handler(input, window);
  };
  ipcMain.handle("data-safety:export", guarded(async (input, window) => {
    const selected = await dialog.showSaveDialog(window, { title: "导出加密应用数据", defaultPath: path.join(app.getPath("documents"), `栖页-${new Date().toISOString().slice(0, 10)}.qiyebackup`), filters: [{ name: "栖页加密备份", extensions: ["qiyebackup"] }] });
    if (selected.canceled || !selected.filePath) return { cancelled: true };
    return service.exportFile(selected.filePath, input.password);
  }));
  ipcMain.handle("data-safety:preview", guarded(async (input, window) => {
    const selected = await dialog.showOpenDialog(window, { title: "选择备份并预览恢复", defaultPath: backupDirectory, properties: ["openFile"], filters: [{ name: "栖页加密备份", extensions: ["qiyebackup"] }] });
    if (selected.canceled || !selected.filePaths?.[0]) return { cancelled: true };
    return service.previewFile(selected.filePaths[0], input.password);
  }));
  ipcMain.handle("data-safety:restore", guarded((input) => service.restore(input.previewId, input.password)));
  ipcMain.handle("data-safety:diagnostics", guarded(async (_input, window) => {
    const selected = await dialog.showSaveDialog(window, { title: "导出脱敏诊断", defaultPath: path.join(app.getPath("documents"), `栖页-诊断-${new Date().toISOString().slice(0, 10)}.json`), filters: [{ name: "诊断 JSON", extensions: ["json"] }] });
    if (selected.canceled || !selected.filePath) return { cancelled: true };
    const report = diagnosticReport({ appVersion: app.getVersion(), versions: process.versions, platform: process.platform, arch: process.arch, osRelease: os.release(), state: await getState(), errorLog: await readErrorLogTail(typeof stateErrorLogPath === "function" ? stateErrorLogPath() : stateErrorLogPath), runtimeEvents: await getRuntimeDiagnostics() });
    await atomicWriteJson(selected.filePath, report);
    return { fileName: path.basename(selected.filePath), privacy: report.privacy };
  }));
  return service;
}

module.exports = { registerDataSafetyIpc, readErrorLogTail };
