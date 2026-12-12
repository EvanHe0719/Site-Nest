// No real extension, account, remote site or application user data is used.
const { app, BrowserWindow, WebContentsView, session, screen } = require("electron");
const { ElectronChromeExtensions } = require("electron-chrome-extensions");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
// Optional package inspection: run the exact ASAR modules/preloads in Electron.
const browserModuleRoot = process.env.QIYE_TEST_EXTENSION_ASAR
  ? path.join(process.env.QIYE_TEST_EXTENSION_ASAR, "electron", "browser")
  : path.resolve(__dirname, "../../electron/browser");
const { installExtensionPopoutWindows } = require(path.join(browserModuleRoot, "extension-popup-compatibility.cjs"));
const os = require("node:os");
const http = require("node:http");
app.setPath("userData", process.env.QIYE_TEST_USER_DATA || fs.mkdtempSync(path.join(os.tmpdir(), "qiye-extension-routing-")));
const deadline = setTimeout(() => app.exit(1), 30000);
app.whenReady().then(async () => {
  const server = http.createServer((_request, response) => response.end("<!doctype html><title>Synthetic session</title><input>"));
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const contexts = [];
  for (const marker of ["first-fixture", "second-fixture"]) {
    const target = session.fromPartition(`persist:${marker}`);
    require(path.join(browserModuleRoot, "extension-storage-events.cjs")).installExtensionStorageEvents(target);
    const layer = new ElectronChromeExtensions({ license: "GPL-3.0", session: target });
    const extension = await target.extensions.loadExtension(path.join(__dirname, "browser-extension"));
    const owner = new BrowserWindow({ show: false });
    installExtensionPopoutWindows(layer, { BrowserWindow, getParent: () => owner,
      getWorkArea: bounds => screen.getDisplayMatching(bounds).workArea, attachDevTools: () => {} });
    const view = new WebContentsView({ webPreferences: { session: target, sandbox: true, contextIsolation: true } });
    owner.contentView.addChildView(view);
    layer.addTab(view.webContents, owner);
    await view.webContents.loadURL(url);
    layer.selectTab(view.webContents);
    let popup = new BrowserWindow({ show: false, webPreferences: { session: target, sandbox: true, contextIsolation: true } });
    await popup.loadURL(`chrome-extension://${extension.id}/popup.html`);
    await popup.webContents.executeJavaScript(`chrome.runtime.sendMessage({command:'fixture-session-write',marker:${JSON.stringify(marker)}})`);
    const storageEvents = await popup.webContents.executeJavaScript(`(async () => {
      const own = [];
      chrome.storage.onChanged.addListener((_changes, area) => own.push(area));
      await chrome.storage.local.set({ fixtureLocalChange: true });
      await chrome.storage.session.set({ fixtureSessionChange: true });
      for (let i = 0; i < 50; i++) {
        const changes = await chrome.runtime.sendMessage({command:'fixture-observed-changes'});
        if (changes.local.includes('fixtureLocalChange') && changes.session.includes('fixtureSessionChange')) return changes;
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      return { ...await chrome.runtime.sendMessage({command:'fixture-observed-changes'}), own };
    })()`);
    assert.ok(storageEvents.local.includes('fixtureLocalChange'), JSON.stringify(storageEvents));
    assert.ok(storageEvents.session.includes('fixtureSessionChange'), JSON.stringify(storageEvents));
    console.log("Synthetic popout: creating");
    const created = await popup.webContents.executeJavaScript(`chrome.windows.create({type:'popup',url:chrome.runtime.getURL('popup.html'),focused:false})`);
    console.log("Synthetic popout: created");
    assert.equal(created.type, "popup");
    assert.equal(BrowserWindow.fromId(created.id).webContents.session, target);
    assert.equal(layer.ctx.store.tabs.has(BrowserWindow.fromId(created.id).webContents), true);
    const beforeDenied = BrowserWindow.getAllWindows().length;
    // The compatibility preload reports rejected IPC as undefined, not a rejected Promise.
    const rejected = await popup.webContents.executeJavaScript(`chrome.windows.create({type:'popup',url:'https://example.invalid/'}).then(result => result == null, () => true)`);
    assert.equal(rejected, true);
    assert.equal(BrowserWindow.getAllWindows().length, beforeDenied);
    const createdWindow = BrowserWindow.fromId(created.id);
    const awaitState = async (contents, expected, count) => {
      const observed = await contents.executeJavaScript(`(async () => {
        for (let i=0;i<50;i++) {
          const value=await chrome.runtime.sendMessage({command:'fixture-observed-changes'});
          if(value.syntheticLockState===${JSON.stringify(expected)} && value.session.filter(key=>key==='fixtureLockState').length===${count}) return value;
          await new Promise(resolve=>setTimeout(resolve,20));
        }
        return chrome.runtime.sendMessage({command:'fixture-observed-changes'});
      })()`);
      assert.equal(observed.syntheticLockState, expected);
      assert.equal(observed.session.filter(key => key === "fixtureLockState").length, count);
    };
    await createdWindow.webContents.executeJavaScript("chrome.storage.session.set({fixtureLockState:'unlocked'})");
    await awaitState(popup.webContents, "unlocked", 1);
    // Both windows observe the native event; the worker receives exactly one copy.
    popup.destroy();
    await createdWindow.webContents.executeJavaScript("chrome.storage.session.set({fixtureLockState:'locked'})");
    await awaitState(createdWindow.webContents, "locked", 2);
    popup = new BrowserWindow({ show: false, webPreferences: { session: target, sandbox: true, contextIsolation: true } });
    await popup.loadURL(`chrome-extension://${extension.id}/popup.html`);
    await popup.webContents.executeJavaScript("chrome.storage.session.set({fixtureLockState:'unlocked'})");
    await awaitState(popup.webContents, "unlocked", 3);
    await popup.webContents.executeJavaScript("chrome.storage.session.remove('fixtureLockState')");
    await awaitState(popup.webContents, "locked", 4);
    layer.ctx.store.lastFocusedWindowId = created.id;
    await popup.webContents.executeJavaScript(`chrome.windows.remove(${created.id})`);
    assert.equal(createdWindow.isDestroyed(), true);
    assert.equal(layer.ctx.store.lastFocusedWindowId, owner.id);
    console.log("Synthetic popout: removed");
    await popup.webContents.executeJavaScript("chrome.storage.session.set({fixtureLockState:'unlocked'})");
    await awaitState(popup.webContents, "unlocked", 5);
    await popup.webContents.executeJavaScript("chrome.storage.session.clear()");
    await awaitState(popup.webContents, "locked", 6);
    contexts.push({ marker, owner, view, popup, extension });
  }
  assert.equal(contexts[0].extension.id, contexts[1].extension.id);
  const results = [];
  for (const { marker, view, popup } of contexts) {
    const result = await popup.webContents.executeJavaScript(`(async () => {
      const [tab] = await chrome.tabs.query({active:true});
      return {
        popup: await chrome.runtime.sendMessage({command:'fixture-session-read'}),
        page: await chrome.tabs.sendMessage(tab.id,{command:'fixture-page-session'}),
        tabId:tab.id
      };
    })()`);
    assert.equal(result.popup, marker);
    assert.equal(result.page, marker);
    assert.equal(result.tabId, view.webContents.id);
    results.push({ popupMatchesPage: true, isolated: true });
  }
  console.log(JSON.stringify({ extensionSessionRouting: results }));
  for (const { owner, view, popup } of contexts) { popup.destroy(); view.webContents.close(); owner.destroy(); }
  server.closeAllConnections(); server.close(); clearTimeout(deadline); app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
