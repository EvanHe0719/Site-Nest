const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const assert = require("node:assert/strict");
const { createInitialState } = require("../../electron/state-model.cjs");
const { registerDataSafetyIpc } = require("../../electron/data-safety-ipc.cjs");
const { decryptBackup } = require("../../electron/data-safety.cjs");
const testDirectory = process.env.QIYE_BACKUP_TEST_DIRECTORY;
if (!testDirectory) throw new Error("Test directory is required");
app.setPath("userData", path.join(testDirectory, "profile"));
let window;
app.whenReady().then(async () => {
  let current = createInitialState();
  current.uiSettings.siteLibrary.groups = [{ id: "fixture", name: "我的分组" }];
  let commits = 0;
  const backupFile = path.join(testDirectory, "data.qiyebackup");
  const diagnosticsFile = path.join(testDirectory, "diagnostics.json");
  registerDataSafetyIpc({ ipcMain, app, getMainWindow: () => window, getState: async () => current, commitState: async (next) => { current = next; commits++; }, dialog: {
    showSaveDialog: async (_window, options) => ({ filePath: options.title.includes("诊断") ? diagnosticsFile : backupFile }),
    showOpenDialog: async () => ({ filePaths: [backupFile] }),
  } });
  window = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, "data-safety-preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent('<!doctype html><html><head><meta charset="utf-8"></head><body><article data-settings-panel="local-data"><div class="settings-card-copy"></div></article></body></html>')}`);
  await window.webContents.executeJavaScript(await fs.readFile(path.join(__dirname, "../../renderer/data-safety.js"), "utf8"));
  await window.webContents.executeJavaScript(`
    window.waitFor = async (condition) => { for (let i=0;i<100;i++) { if (condition()) return; await new Promise(resolve=>setTimeout(resolve,20)); } throw new Error('UI condition timed out'); };
    document.getElementById('exportEncryptedBackupButton').click();
    const passwordInputs = document.querySelectorAll('#dataSafetyDialog input');
    passwordInputs[0].value = 'backup-test-password-only';
    passwordInputs[1].value = 'does-not-match';
    document.querySelector('#dataSafetyDialog .primary-button').click();
    if (!document.querySelector('#dataSafetyDialog [role="alert"]').textContent.includes('不一致')) throw new Error('Password confirmation missing');
    passwordInputs[1].value = 'backup-test-password-only';
    document.querySelector('#dataSafetyDialog .primary-button').click();
    waitFor(()=>!document.getElementById('dataSafetyDialog').open);
  `);
  const exported = await decryptBackup(await fs.readFile(backupFile, "utf8"), "backup-test-password-only");
  assert.equal(exported.state.uiSettings.siteLibrary.groups[0].name, "我的分组");
  current.uiSettings.siteLibrary.groups = [];
  await window.webContents.executeJavaScript(`
    document.getElementById('previewEncryptedBackupButton').click();
    document.querySelector('#dataSafetyDialog input').value = 'backup-test-password-only';
    document.querySelector('#dataSafetyDialog .primary-button').click();
    waitFor(()=>document.querySelector('#dataSafetyDialog .primary-button').textContent.includes('确认替换'));
  `);
  assert.equal(commits, 0, "Preview must never commit");
  assert.equal(await window.webContents.executeJavaScript("document.querySelectorAll('#dataSafetyDialog table tr').length > 2"), true);
  await window.webContents.executeJavaScript(`
    document.querySelector('#dataSafetyDialog .primary-button').click();
    waitFor(()=>!document.getElementById('dataSafetyDialog').open);
  `);
  assert.equal(commits, 1);
  assert.equal(current.uiSettings.siteLibrary.groups[0].name, "我的分组");
  assert.equal((await fs.readdir(path.join(app.getPath("userData"), "backups"))).length, 1);
  assert.equal(await window.webContents.executeJavaScript("document.querySelector('#dataSafetyDialog input').value"), "");
  await window.webContents.executeJavaScript(`document.getElementById('exportSafeDiagnosticsButton').click(); waitFor(()=>!document.getElementById('exportSafeDiagnosticsButton').disabled);`);
  assert.equal(JSON.parse(await fs.readFile(diagnosticsFile, "utf8")).format, "qiye-private-diagnostics");
  process.stdout.write("QIYE_DATA_SAFETY_UI_OK\n");
  window.destroy();
  app.exit(0);
}).catch((error) => { process.stderr.write(String(error.stack)); app.exit(1); });
