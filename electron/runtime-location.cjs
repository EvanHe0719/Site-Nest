const path = require("node:path");

function runtimeLocation({ app, executablePath = process.execPath }) {
  const executable = path.resolve(executablePath);
  return {
    version: app.getVersion(),
    executablePath: executable,
    directory: path.dirname(executable),
    development: !app.isPackaged,
  };
}

function registerRuntimeLocationIpc({ ipcMain, app, shell, getMainWindow, executablePath = process.execPath }) {
  function requireMainFrame(event) {
    const window = getMainWindow();
    if (!window || window.isDestroyed() || event.sender !== window.webContents
      || !event.senderFrame || event.senderFrame !== event.sender.mainFrame) {
      throw new Error("只有栖页主界面可以查看或打开程序目录");
    }
  }

  ipcMain.handle("system:runtime-location", async (event) => {
    requireMainFrame(event);
    return runtimeLocation({ app, executablePath });
  });
  ipcMain.handle("system:open-runtime-directory", async (event) => {
    requireMainFrame(event);
    // The renderer cannot supply a path: always open this process's executable directory.
    const result = await shell.openPath(runtimeLocation({ app, executablePath }).directory);
    return { ok: !result, error: result || "" };
  });
}

module.exports = { runtimeLocation, registerRuntimeLocationIpc };
