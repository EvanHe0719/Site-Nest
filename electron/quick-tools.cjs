const path = require('node:path');
const fs = require('node:fs/promises');
const { captureTarget, fillTarget } = require('./mail/fill-target.cjs');
const { createCustomerSecretClipboard } = require('./sites/customer-secret-clipboard.cjs');
function downloadSummary(items) {
  const active = items.filter(i => ['queued','downloading','paused'].includes(i.status));
  const progressing = active.filter(i => i.status !== 'paused');
  const known = active.length > 0 && active.every(i => i.totalBytes > 0);
  const total = active.reduce((n, i) => n + i.totalBytes, 0), received = active.reduce((n, i) => n + i.receivedBytes, 0);
  return { active: active.length, paused: active.length > 0 && !progressing.length,
    percent: known ? Math.min(100, Math.floor(received / total * 100)) : null,
    speed: progressing.reduce((n, i) => n + (i.speedBytesPerSecond || 0), 0) };
}
function createQuickTools({ electron, root, icon, getMainWindow, getTarget, getTargetOwner = getMainWindow, getMail, getDownloads }) {
  const { app, BrowserWindow, ipcMain, globalShortcut, screen, shell, clipboard } = electron;
  const windows = new Map(), secretClipboard = createCustomerSecretClipboard(clipboard, { delay: 60000 });
  let target = null, publishTimer, shortcut = '', disposed = false;
  const shortcutLabel = () => shortcut.replace('CommandOrControl', process.platform === 'darwin' ? 'Command' : 'Ctrl');
  const send = (window, channel, value) => { if (window && !window.isDestroyed() && !window.webContents.isDestroyed()) window.webContents.send(channel, value); };
  function downloads() {
    const manager = getDownloads();
    const recent = manager.list({ kind: 'download', limit: 30 }).items.filter(i => i.kind !== 'offline');
    const active = [...manager.entries.values()].filter(e => !e.finished).map(e => manager.record(e.id)).filter(Boolean);
    const items = [...new Map([...active, ...recent].map(i => [i.id, { ...i, speedBytesPerSecond: manager.entries.get(i.id)?.speedBytesPerSecond || 0 }])).values()];
    items.sort((a, b) => Number(['queued','downloading','paused'].includes(b.status)) - Number(['queued','downloading','paused'].includes(a.status)) || b.createdAt.localeCompare(a.createdAt));
    return { items: items.slice(0, 40), summary: downloadSummary(items), mailShortcut: shortcutLabel() };
  }
  function publishDownloads() {
    if (disposed || publishTimer) return;
    publishTimer = setTimeout(() => {
      publishTimer = null;
      if (disposed) return;
      const state = downloads();
      send(getMainWindow(), 'quick-tools:downloads', state);
      send(windows.get('downloads'), 'quick-tools:changed', state);
      const main = getMainWindow();
      if (main && !main.isDestroyed()) main.setProgressBar(!state.summary.active ? -1 : state.summary.percent === null ? 2 : state.summary.percent / 100,
        { mode: state.summary.paused ? 'paused' : state.summary.percent === null ? 'indeterminate' : 'normal' });
    }, 120);
    publishTimer.unref?.();
  }
  function publishMail() { send(windows.get('mail'), 'quick-tools:changed', mailSnapshot()); }
  function mailSnapshot() { return { ...getMail().snapshot(), targetHost: target ? new URL(target.url).host : '', canFill: Boolean(target && !target.contents.isDestroyed() && getTarget() === target.contents), shortcutAvailable: Boolean(shortcut), shortcut: shortcutLabel() }; }
  async function open(mode, { fromShortcut = false } = {}) {
    if (!['mail','downloads'].includes(mode)) throw new Error('未知工具');
    if (mode === 'mail') {
      const focused = BrowserWindow.getFocusedWindow();
      target = (!fromShortcut || focused) ? await captureTarget(getTarget()) : null;
    }
    let window = windows.get(mode);
    if (!window || window.isDestroyed()) {
      const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
      window = new BrowserWindow({ title: mode === 'mail' ? '验证码助手 · 栖页' : '下载进度 · 栖页', width: 470, height: 570,
        minWidth: 380, minHeight: 320, x: Math.max(area.x, area.x + area.width - 490), y: area.y + 90,
        show: false, autoHideMenuBar: true, skipTaskbar: true, alwaysOnTop: true, icon, backgroundColor: '#f5f8f8',
        webPreferences: { preload: path.join(root, 'electron/quick-tools-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      window.webContents.on('will-navigate', event => event.preventDefault());
      windows.set(mode, window);
      window.on('closed', () => { windows.delete(mode); if (mode === 'mail') target = null; });
      await window.loadFile(path.join(root, 'renderer/quick-tools.html'), { query: { mode } });
    }
    window.show(); window.focus();
    if (mode === 'mail') { publishMail(); void getMail().refresh(undefined, true); }
    else publishDownloads();
    return { opened: true };
  }
  function senderMode(event) {
    if (event.senderFrame !== event.sender.mainFrame) throw new Error('不允许网页调用此功能');
    if (event.sender === getMainWindow()?.webContents) return 'main';
    for (const [mode, window] of windows) if (!window.isDestroyed() && event.sender === window.webContents) return mode;
    throw new Error('不允许网页调用此功能');
  }
  ipcMain.handle('quick-tools:action', async (event, input = {}) => {
    try {
      const mode = senderMode(event);
      if (input.action === 'open' && mode === 'main') return { ok: true, value: await open(input.mode) };
      if (input.action === 'downloads' && mode === 'main') return { ok: true, value: downloads() };
      if (mode === 'main') throw new Error('请从工具浮窗操作');
      let value;
      if (input.action === 'close') { windows.get(mode)?.hide(); if (mode === 'mail') target = null; }
      else if (mode === 'mail') {
        const service = getMail();
        if (input.action === 'snapshot') value = mailSnapshot();
        else if (input.action === 'refresh') { await service.refresh(undefined, true); value = mailSnapshot(); }
        else if (input.action === 'save') { value = await service.save(input.account); void service.refresh(value.id, true); }
        else if (input.action === 'remove') await service.remove(String(input.id));
        else if (input.action === 'authorize') { void service.connect(String(input.id)).catch(() => {}); }
        else if (input.action === 'cancel-authorize') service.cancelAuthorization(String(input.id));
        else if (input.action === 'copy') { await secretClipboard.copy(service.getCode(input.id).code); value = { copied: true }; }
        else if (input.action === 'fill') {
          await fillTarget(target, service.getCode(input.id).code, getTarget());
          windows.get('mail').hide(); const owner = getTargetOwner(target.contents); owner?.show(); owner?.focus(); target.contents.focus(); target = null; value = { filled: true };
        } else throw new Error('不支持的邮箱操作');
      } else if (mode === 'downloads') {
        if (input.action === 'snapshot') value = downloads();
        else if (input.action === 'control' && ['pause','resume','cancel','retry'].includes(input.command)) { await getDownloads().action(String(input.id), input.command); publishDownloads(); }
        else if (['open-file','reveal'].includes(input.action)) {
          const item = getDownloads().record(String(input.id));
          if (!item || item.status !== 'completed' || !item.filePath || !(await fs.stat(item.filePath)).isFile()) throw new Error('文件不存在或尚未下载完成');
          if (input.action === 'reveal') shell.showItemInFolder(item.filePath);
          else { const error = await shell.openPath(item.filePath); if (error) throw new Error('无法打开文件，请在文件夹中检查'); }
        } else throw new Error('不支持的下载操作');
      }
      return { ok: true, value };
    } catch (error) { return { ok: false, error: error.code === 'ENOENT' ? '文件已移动或删除' : String(error.message || '操作失败').slice(0, 200) }; }
  });
  function start() {
    for (const candidate of ['CommandOrControl+Alt+M','CommandOrControl+Alt+Shift+M','CommandOrControl+Shift+Y']) {
      if (globalShortcut.register(candidate, () => { void open('mail', { fromShortcut: true }).catch(() => {}); })) { shortcut = candidate; break; }
    }
  }
  function dispose() { disposed = true; clearTimeout(publishTimer); if (shortcut) globalShortcut.unregister(shortcut); secretClipboard.clear(); for (const window of windows.values()) if (!window.isDestroyed()) window.destroy(); windows.clear(); ipcMain.removeHandler('quick-tools:action'); }
  return { open, start, dispose, publishMail, publishDownloads, downloads, windows };
}
module.exports = { createQuickTools, downloadSummary };
