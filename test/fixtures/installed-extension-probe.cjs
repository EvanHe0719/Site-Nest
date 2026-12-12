// Opt-in probe: copies no Chrome profile/vault data and uses a fresh Electron profile.
require("../../electron/stdio-guard.cjs").installStdioGuards();
const { app, BrowserWindow, session } = require("electron");
const { ElectronChromeExtensions } = require("electron-chrome-extensions");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const http = require("node:http");
const directory = process.env.QIYE_EXTENSION_PROBE_PATH;
assert.ok(directory, "QIYE_EXTENSION_PROBE_PATH required");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-extension-health-"));
app.setPath("userData", profile);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const deadline = setTimeout(() => app.exit(1), 60_000);
app.whenReady().then(async () => {
  const target = session.fromPartition("persist:probe");
  const requests = [];
  const server = http.createServer((request, response) => {
    const route = new URL(request.url, "http://localhost").pathname;
    requests.push(route);
    const headers = {"content-type":"application/json", "access-control-allow-origin":"*", "access-control-allow-headers":"*", "access-control-allow-methods":"GET,POST,OPTIONS"};
    response.writeHead(route.endsWith("/connect/token") ? 400 : 200, headers);
    response.end(JSON.stringify(route.includes("/accounts/prelogin") ? {kdf:0,kdfIterations:600000} : route.endsWith("/connect/token") ? {error:"invalid_grant",error_description:"Synthetic authentication rejection",ErrorModel:{Message:"Synthetic authentication rejection"}} : {}));
  });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const mockOrigin = `http://127.0.0.1:${server.address().port}`;
  target.webRequest.onBeforeRequest({urls:["http://*/*", "https://*/*"]}, (details, callback) => {
    const url = new URL(details.url);
    callback(url.origin === mockOrigin ? {} : {redirectURL:mockOrigin + url.pathname});
  });
  target.serviceWorkers.on("console-message", (_event, details) => console.log("WORKER", JSON.stringify(details)));
  const layer = new ElectronChromeExtensions({ license: "GPL-3.0", session: target });
  const win = new BrowserWindow({ show: false, webPreferences: { session: target, sandbox: true, contextIsolation: true } });
  layer.addTab(win.webContents, win);
  await win.loadURL("data:text/html,<title>Isolated extension test</title><input name=username autocomplete=username><input type=password autocomplete=current-password>");
  const extension = await target.extensions.loadExtension(directory);
  const popup = new BrowserWindow({ show: false, width: 420, height: 650, webPreferences: { session: target, sandbox: true, contextIsolation: true } });
  target.registerPreloadScript({type:"frame", filePath:path.join(__dirname, "extension-port-probe-preload.cjs")});
  popup.webContents.on("console-message", (_event, details) => console.log("POPUP", JSON.stringify(details)));
  await popup.loadURL(`chrome-extension://${extension.id}/${extension.manifest.action.default_popup}`);
  await wait(5000);
  console.log("HEALTH", JSON.stringify(await popup.webContents.executeJavaScript(`({ title:document.title, text:document.body.innerText.slice(0,1400), api:{tabs:typeof chrome.tabs?.query, navigation:typeof chrome.webNavigation, offscreen:typeof chrome.offscreen, extension:typeof chrome.extension}, workers:!!navigator.serviceWorker })`)));
  console.log("WORKERS", JSON.stringify(target.serviceWorkers.getAllRunning()));
  console.log("INITIAL_PORTS", JSON.stringify(await popup.webContents.executeJavaScript("window.portEvents")));
  await popup.webContents.executeJavaScript(`Array.from(document.querySelectorAll('a,button')).find(e => e.textContent.trim() === 'Log in')?.click()`);
  await wait(1000);
  await popup.webContents.executeJavaScript(`Array.from(document.querySelectorAll('button')).find(e => e.textContent.trim() === 'bitwarden.com')?.click()`);
  await wait(300);
  await popup.webContents.executeJavaScript(`Array.from(document.querySelectorAll('button')).find(e => e.textContent.trim() === 'self-hosted')?.click()`);
  await wait(300);
  console.log("ENV_UI", JSON.stringify(await popup.webContents.executeJavaScript(`({text:document.body.innerText,inputs:Array.from(document.querySelectorAll('input')).map(e=>({id:e.id,type:e.type}))})`)));
  await popup.webContents.executeJavaScript(`(() => { const input = document.querySelector('input[type=email]'); if(input) { input.value='isolated-test@example.invalid'; input.dispatchEvent(new Event('input',{bubbles:true})); } Array.from(document.querySelectorAll('button')).find(e=>e.textContent.trim()==='Continue')?.click(); })()`);
  await wait(2000);
  console.log("LOGIN_PORTS", JSON.stringify(await popup.webContents.executeJavaScript("window.portEvents")));
  const passwordPage = await popup.webContents.executeJavaScript(`Boolean(document.querySelector('input[type=password]'))`);
  console.log("PASSWORD_PAGE", passwordPage);
  if (process.env.QIYE_EXTENSION_MULTI_PROFILE === "1") {
    for (const name of ["second", "third"]) {
      const other = session.fromPartition(`persist:probe-${name}`);
      other.webRequest.onBeforeRequest({urls:["http://*/*", "https://*/*"]}, (_details, callback) => callback({cancel:true}));
      new ElectronChromeExtensions({license:"GPL-3.0", session:other});
      await other.extensions.loadExtension(directory);
    }
    await wait(2000);
  }
  if (passwordPage) {
    await popup.webContents.executeJavaScript(`(() => { const input = document.querySelector('input[type=password]'); input.value='Synthetic-test-only-123!'; input.dispatchEvent(new Event('input',{bubbles:true})); Array.from(document.querySelectorAll('button')).find(e=>e.textContent.trim()==='Log in')?.click(); })()`);
    await wait(5000);
    console.log("SUBMIT_PORTS", JSON.stringify(await popup.webContents.executeJavaScript("window.portEvents")));
    console.log("SUBMIT_RESULT", JSON.stringify(await popup.webContents.executeJavaScript(`document.body.innerText.slice(0,700)`)));
    console.log("MOCK_REQUESTS", JSON.stringify(requests));
    assert.ok(requests.some(route => route.endsWith("/connect/token")), "mock token endpoint was not reached");
  }
  await popup.webContents.executeJavaScript(`(() => {
    const resolve = (result) => { window.portHealth = result; };
    const port = chrome.runtime.connect({name:"session"});
    const timer = setTimeout(() => { port.disconnect(); resolve({timeout:true}); }, 3000);
    port.onMessage.addListener((message) => { clearTimeout(timer); resolve({received:true, action:message.action}); port.disconnect(); });
    port.onDisconnect.addListener(() => { clearTimeout(timer); resolve({disconnected:true,error:chrome.runtime.lastError?.message}); });
  })()`);
  await wait(3200);
  console.log("PORT_HEALTH", JSON.stringify(await popup.webContents.executeJavaScript("window.portHealth")));
  await wait(1000);
  const events = await popup.webContents.executeJavaScript("window.portEvents");
  console.log("IDLE_PORTS", JSON.stringify(events));
  assert.equal(events.some((event) => event.event === "disconnect"), false, "extension port disconnected before authentication");
  assert.equal((await popup.webContents.executeJavaScript("window.portHealth"))?.received, true);
  clearTimeout(deadline);
  server.closeAllConnections(); server.close();
  popup.destroy(); win.destroy(); app.exit(0);
}).catch((error) => { console.error(error); app.exit(1); });
