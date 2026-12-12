// Opt-in diagnostic: extension code only, fresh profile, synthetic form, no remote requests.
require("../../electron/stdio-guard.cjs").installStdioGuards();
const { app, BrowserWindow, WebContentsView, session } = require("electron");
const { ElectronChromeExtensions } = require("electron-chrome-extensions");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
assert.ok(process.env.QIYE_EXTENSION_PROBE_PATH, "Extension code path required");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-autofill-probe-"));
app.setPath("userData", profile);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const deadline = setTimeout(() => app.exit(1), 45000);
app.whenReady().then(async () => {
  const server = http.createServer((_request, response) => {
    response.setHeader("content-type", "text/html");
    response.end('<!doctype html><title>Synthetic login</title><form><input autocomplete="username" name="username"><input type="password" autocomplete="current-password" name="password"></form>');
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const target = session.fromPartition("persist:autofill-probe");
  if (!process.env.QIYE_TEST_NATIVE_STORAGE_EVENTS) {
    require("../../electron/browser/extension-storage-events.cjs").installExtensionStorageEvents(target);
  }
  target.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (details, callback) => {
    callback({ cancel: new URL(details.url).origin !== origin });
  });
  const layer = new ElectronChromeExtensions({ license: "GPL-3.0", session: target });
  const extension = await target.extensions.loadExtension(process.env.QIYE_EXTENSION_PROBE_PATH);
  const win = new BrowserWindow({ show: false });
  const view = new WebContentsView({ webPreferences: { session: target, sandbox: true, contextIsolation: true } });
  win.contentView.addChildView(view);
  layer.addTab(view.webContents, win);
  await view.webContents.loadURL(origin);
  layer.selectTab(view.webContents);
  await delay(2500);
  const popup = new BrowserWindow({ show: false, webPreferences: { session: target, sandbox: true, contextIsolation: true } });
  await popup.loadURL(`chrome-extension://${extension.id}/${extension.manifest.action.default_popup}`);
  await delay(2000);
  const result = await popup.webContents.executeJavaScript(`(async () => {
    const [tab] = await chrome.tabs.query({ active: true });
    const summary = { tabFound: Boolean(tab), tabId: tab?.id, expectedId: ${view.webContents.id} };
    summary.frames = await chrome.webNavigation.getAllFrames({tabId:tab.id});
    summary.frames = summary.frames.map(frame => ({frameId:frame.frameId, parentFrameId:frame.parentFrameId}));
    window.collectionProbe = [];
    chrome.runtime.onMessage.addListener((message, sender) => {
      if (message.command === 'collectPageDetailsResponse') window.collectionProbe.push({ frameId:sender.frameId, fieldCount:message.details?.fields?.length });
    });
    const collect = () => new Promise(resolve => chrome.tabs.sendMessage(tab.id, {command:'collectPageDetails', tab, sender:'collectPageDetailsFromTabObservable'}, undefined, response => resolve({error:chrome.runtime.lastError?.message || '', response: Boolean(response)})));
    summary.before = await collect();
    try {
      summary.inject = await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},files:['content/bootstrap-autofill.js'],injectImmediately:true,world:chrome.scripting.ExecutionWorld.ISOLATED});
      summary.inject = summary.inject.map(item => ({frameId:item.frameId}));
    } catch(error) { summary.injectError = error.message; }
    await chrome.tabs.sendMessage(tab.id, {command:'startAutofillMonitors'}, {frameId:0});
    summary.after = await collect();
    try {
      const details = await chrome.tabs.sendMessage(tab.id, {command:'collectPageDetailsImmediately'}, {frameId:0});
      summary.direct = {fieldCount:details?.fields?.length};
    } catch(error) { summary.directError = error.message; }
    await new Promise(resolve => setTimeout(resolve, 500));
    summary.collections = window.collectionProbe;
    return summary;
  })()`);
  assert.equal(result.tabId, result.expectedId, "Extension must target the registered web view");
  assert.equal(result.direct?.fieldCount, 2, "Synthetic login fields must be detected");
  assert.ok(result.collections.some(item => item.frameId === 0 && item.fieldCount === 2), "Field discovery must return through extension messaging");
  console.log(JSON.stringify({ autofillProbe: result }));
  popup.destroy();
  view.webContents.close();
  win.destroy();
  server.closeAllConnections();
  server.close();
  clearTimeout(deadline);
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
