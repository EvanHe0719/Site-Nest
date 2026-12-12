const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const { ConnectorSecretStore } = require('../connectors/secret-store.cjs');
const { createBookmarkBridge } = require('./bridge.cjs');
const { createBookmarkSyncStore } = require('./sync-store.cjs');

function registerBookmarkSyncIpc({ ipcMain, app, shell, safeStorage, getMainWindow }) {
  let store, bridge, initializing;
  const secretPath = path.join(app.getPath('userData'), 'chrome-bookmark-pairing.json');
  const extensionPath = path.join(app.getPath('userData'), 'ChromeBookmarkExtension');
  function notify(input) {
    const window = getMainWindow();
    if (window && !window.isDestroyed()) window.webContents.send('chrome-bookmarks:changed', input);
  }
  function services() {
    if (!bridge) {
      store = createBookmarkSyncStore(path.join(app.getPath('userData'), 'chrome-bookmark-sync.db'));
      bridge = createBookmarkBridge({ store, secretStore: new ConnectorSecretStore({ filePath: secretPath, safeStorage }), onChange: notify });
    }
    return bridge;
  }
  async function ready() {
    const current = services();
    if (!initializing) initializing = current.start().catch(() => current.status()).finally(() => { initializing = null; });
    await initializing;
    return current;
  }
  function snapshot(clientId) { return { ...services().status(clientId), extensionPath }; }
  function requireMainFrame(event) {
    const window = getMainWindow();
    if (!window || window.isDestroyed() || event.sender !== window.webContents || !event.senderFrame || event.senderFrame !== event.sender.mainFrame) throw new Error('只有栖页主界面可以管理 Chrome 书签同步');
  }
  async function installFiles() {
    const source = app.isPackaged ? path.join(process.resourcesPath, 'chrome-bookmark-bridge') : path.join(__dirname, '../../assets/chrome-bookmark-bridge');
    // A stable directory keeps an unpacked extension installed across app updates.
    // Copy only our known package files, never remove unrelated user paths.
    await fsp.mkdir(extensionPath, { recursive: true });
    if ((await fsp.lstat(extensionPath)).isSymbolicLink()) throw new Error('扩展目录不能是链接');
    for (const name of ['manifest.json', 'background.js', 'popup.html', 'popup.js', 'popup.css', 'README.md']) {
      const target = path.join(extensionPath, name);
      try { if ((await fsp.lstat(target)).isSymbolicLink()) throw new Error('扩展目录存在链接，请选择安全的本机目录'); } catch (failure) { if (failure.code !== 'ENOENT') throw failure; }
      await fsp.copyFile(path.join(source, name), target);
    }
    return extensionPath;
  }
  ipcMain.handle('chrome-bookmarks:sync', async (event, input = {}) => {
    requireMainFrame(event);
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('书签操作无效');
    const current = await ready(), clientId = input.clientId;
    switch (input.action) {
      case 'status': case 'refresh': return snapshot(clientId);
      case 'pair': return { ...await current.pair(), extensionPath };
      case 'open-extension': {
        const directory = await installFiles();
        const failure = await shell.openPath(directory);
        if (failure) throw new Error('扩展目录打开失败，请通过显示的路径打开');
        return snapshot(clientId);
      }
      case 'disconnect': await current.disconnect(clientId); return snapshot(clientId);
      case 'queue': store.queue(clientId, input.input); notify({ clientId }); return snapshot(clientId);
      case 'resolve': store.resolve(clientId, input.commandId, input.choice, input.revision); notify({ clientId }); return snapshot(clientId);
      case 'purge-trash': store.purgeTrash(clientId, input.trashId, input.revision); notify({ clientId }); return snapshot(clientId);
      default: throw new Error('不支持的书签操作');
    }
  });
  return {
    start: async () => { if (fs.existsSync(secretPath)) await ready(); },
    close: async () => { if (bridge) await bridge.stop(); store?.close(); },
  };
}

module.exports = { registerBookmarkSyncIpc };
