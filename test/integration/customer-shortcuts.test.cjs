const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const root = path.resolve(__dirname, "../..");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const literal = JSON.stringify;

async function probe(profile, base, phase, artifacts, requests) {
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
      QIYE_CAPTURE_WIDTH: phase === "exercise" ? "1480" : "1060", QIYE_CAPTURE_HEIGHT: "820", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "" },
  });
  let stdout = "", stderr = "", exited = false, cdp, inspector, splitVerification;
  child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
  const exit = new Promise(resolve => child.once("exit", code => { exited = true; resolve(code); }));
  const watchdog = setTimeout(() => child.kill(), 100000);
  try {
    let target, mainURL;
    const until = Date.now() + 20000;
    while (Date.now() < until) {
      assert.equal(exited, false, stderr);
      const browserURL = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      mainURL = stderr.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (browserURL && mainURL) {
        const targets = await (await fetch(`http://127.0.0.1:${new URL(browserURL).port}/json/list`)).json();
        target = targets.find(item => /renderer[\\/]index\.html/.test(item.url));
        if (target) break;
      }
      await pause(80);
    }
    assert.ok(target && mainURL, stderr);
    cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
    const evaluateWith = async (connection, expression) => {
      const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
      return result.result?.value;
    };
    const evaluate = expression => evaluateWith(cdp, expression), inspect = expression => evaluateWith(inspector, expression);
    const wait = async (expression, main = false) => {
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) { if (await (main ? inspect(expression) : evaluate(expression))) return; await pause(60); }
      throw new Error(`Timed out: ${expression}`);
    };
    const click = async selector => {
      const box = await evaluate(`(()=>{const e=document.querySelector(${literal(selector)});if(!e||e.disabled)return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      assert.ok(box, selector);
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...box, button: "left", clickCount: 1 });
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...box, button: "left", clickCount: 1 });
      await pause(60);
    };
    const fill = (id, text) => evaluate(`(()=>{const e=document.getElementById(${literal(id)});e.value=${literal(text)};e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
    const capture = async name => {
      await pause(220);
      const image = await cdp.call("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(path.join(artifacts, `${phase}-${name}.png`), Buffer.from(image.data, "base64"));
    };
    async function inspectReturnToolbarWidths() {
      const measurements = [];
      const measure = `(()=>{
        const rect=selector=>{const e=document.querySelector(selector),r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth};};
        const toolbar=rect('.browser-toolbar'),back=rect('#customerReturnButton'),address=rect('#addressField'),tools=rect('.browser-tools');
        const controls=[...document.querySelectorAll('.browser-tools button')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>({id:e.id,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right}));
        return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,toolbar,back,address,input:rect('#addressInput'),tools,controls};
      })()`;
      try {
        for (const width of [1060, 860]) {
          await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 820, deviceScaleFactor: 1, mobile: false });
          await pause(150);
          const actual = await evaluate(measure);
          // Baseline is diagnostic only: keep the no-overflow requirement for
          // the real toolbar with the new return button visible.
          await evaluate("document.getElementById('customerReturnButton').hidden=true;true");
          const baseline = await evaluate(measure);
          await evaluate("document.getElementById('customerReturnButton').hidden=false;true");
          measurements.push({ width, actual, baseline });
          await capture(`return-toolbar-${width}`);
        }
      } finally { await cdp.call("Emulation.clearDeviceMetricsOverride"); }
      await fs.writeFile(path.join(artifacts, `${phase}-return-toolbar-widths.json`), JSON.stringify(measurements, null, 2));
      for (const { width, actual } of measurements) {
        const failure = JSON.stringify(actual);
        assert.ok(actual.back.width > 0 && actual.back.left >= actual.toolbar.left && actual.back.right <= actual.address.left + 1, `Return button must fit at ${width}: ${failure}`);
        assert.ok(actual.address.width >= 100 && actual.address.right <= actual.tools.left + 1, `Address must remain usable at ${width}: ${failure}`);
        assert.ok(actual.input.width >= 48, `Address text must retain visible input space at ${width}: ${failure}`);
        assert.ok(actual.tools.right <= actual.toolbar.right + 1 && actual.tools.scrollWidth <= actual.tools.clientWidth + 1, `Right toolbar must not overflow at ${width}: ${failure}`);
        assert.ok(actual.controls.every(control => control.left >= actual.tools.left - 1 && control.right <= actual.toolbar.right + 1), `Toolbar controls must remain within the viewport at ${width}: ${failure}`);
        assert.ok(actual.documentWidth <= width + 1, `Document must not overflow at ${width}: ${failure}`);
      }
    }
    const detachedContents = id => `process.mainModule.require('electron').BrowserWindow.fromId(${id}).webContents`;
    const readDetached = (id, expression) => inspect(`${detachedContents(id)}.executeJavaScript(${literal(expression)})`);
    async function clickDetachedReturn(id) {
      await wait(`Boolean(process.mainModule.require('electron').BrowserWindow.fromId(${id}))`, true);
      await inspect(`(()=>{const win=process.mainModule.require('electron').BrowserWindow.fromId(${id});win.show();win.focus();win.webContents.focus();return true;})()`);
      await wait(`${detachedContents(id)}.executeJavaScript("Boolean(document.getElementById('detachedCustomerReturnButton')&&!document.getElementById('detachedCustomerReturnButton').hidden&&!document.getElementById('detachedCustomerReturnButton').disabled)")`, true);
      const box = await readDetached(id, "(()=>{const r=document.getElementById('detachedCustomerReturnButton').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()");
      await inspect(`(()=>{const w=${detachedContents(id)};w.sendInputEvent({type:'mouseDown',x:${box.x},y:${box.y},button:'left',clickCount:1});w.sendInputEvent({type:'mouseUp',x:${box.x},y:${box.y},button:'left',clickCount:1});return true;})()`);
    }
    await wait("typeof appInitialization!=='undefined'"); await evaluate("appInitialization.then(()=>true)");
    assert.equal(await evaluate("typeof window.QiyeCustomerShortcuts?.show"), "function");
    await cdp.call("Runtime.enable");
    cdp.on("Runtime.exceptionThrown", value => { stderr += `\nRenderer exception: ${JSON.stringify(value)}\n`; });
    const identity = await inspect("({profile:process.mainModule.require('electron').app.getPath('userData'),version:process.mainModule.require('electron').app.getVersion(),exe:process.execPath})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile));
    assert.equal(identity.version, require("../../package.json").version);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    const savedUrl = `${base}/?appPage=credentials&customerId=167`;
    const otherUrl = `${base}/?appPage=credentials&customerId=168`;
    const current = () => evaluate("browserSnapshot.url");
    // Capture the native menu only in this isolated process. Its real event
    // handler and real callbacks are exercised, without opening live accounts.
    await inspect("(()=>{const Menu=process.mainModule.require('electron').Menu;globalThis.__originalMenuPopup=Menu.prototype.popup;Menu.prototype.popup=function(){globalThis.__customerMenu=this;};return true;})()");
    const sourceWC = `process.mainModule.require('electron').webContents.getAllWebContents().find(w=>w.getURL().startsWith(${literal(base + "/tickets/source")}))`;
    async function menu(selection = false) {
      // Navigation completion can precede the shell's first bounds update.
      // Native input must target an attached, visible view with usable bounds.
      await wait(`(()=>{const w=${sourceWC};const e=process.mainModule.require('electron');const owner=e.BrowserWindow.getAllWindows().find(win=>win.contentView.children.some(v=>v.webContents===w));const view=owner?.contentView.children.find(v=>v.webContents===w);return Boolean(view&&view.getBounds().width>500&&view.getBounds().height>200);})()`, true);
      await inspect(`(()=>{const w=${sourceWC};const e=process.mainModule.require('electron');const owner=e.BrowserWindow.getAllWindows().find(win=>win.contentView.children.some(v=>v.webContents===w));owner.show();owner.focus();w.focus();return true;})()`);
      await inspect(`${sourceWC}.executeJavaScript("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))")`);
      await inspect("globalThis.__customerMenu=null;true");
      await inspect(`(async()=>{const w=${sourceWC};if(!w)throw Error('Missing fixture source');await w.executeJavaScript(${literal(selection
        ? "(()=>{const r=document.createRange();r.selectNodeContents(document.getElementById('customer-name'));const s=getSelection();s.removeAllRanges();s.addRange(r);return true;})()"
        : "getSelection().removeAllRanges();true")});w.sendInputEvent({type:'mouseDown',x:${selection ? 55 : 500},y:${selection ? 30 : 180},button:'right',clickCount:1});w.sendInputEvent({type:'mouseUp',x:${selection ? 55 : 500},y:${selection ? 30 : 180},button:'right',clickCount:1});return true;})()`);
      await wait("Boolean(globalThis.__customerMenu)", true);
    }
    if (phase === "exercise") {
      await evaluate(`openGeneralInput(${literal(base + "/tickets/source")})`);
      await wait(`browserSnapshot.url===${literal(base + "/tickets/source")}&&!browserSnapshot.loading`);
      await menu();
      const sourceTabId = await evaluate("browserSnapshot.activeTabId");
      const sourceContentsId = await inspect(`${sourceWC}.id`);
      const sourceLoads = requests.filter(url => url === "/tickets/source").length;
      await inspect(`${sourceWC}.executeJavaScript("document.getElementById('reply').value='等待客户确认的回复';true")`);
      await inspect("globalThis.__customerMenu.items.find(i=>i.label==='添加到我的站点').click();true");
      await wait(`appState.sites.some(s=>s.url===${literal(base + "/tickets/source")})`);
      assert.equal(await evaluate("document.getElementById('sidebarSiteCount').textContent"), "1");
      await menu(); await inspect("globalThis.__customerMenu.items.find(i=>i.label==='添加到我的站点').click();true");
      await pause(100);
      assert.equal(await evaluate(`window.siteNest.getState().then(s=>s.sites.filter(i=>i.url===${literal(base + "/tickets/source")}).length)`), 1);
      await menu(true);
      assert.equal(await inspect("globalThis.__customerMenu.items.find(i=>i.label==='Customer 客户资料').submenu.items[0].enabled"), false);
      await inspect("globalThis.__customerMenu.items.find(i=>i.label==='Customer 客户资料').submenu.items.at(-1).click();true");
      await wait("document.getElementById('customerShortcutsModal').classList.contains('is-open')");
      assert.equal(await evaluate("document.getElementById('customerShortcutName').value"), "赢胜公司");
      await fill("customerShortcutUrl", savedUrl); await click("#saveCustomerShortcut");
      await wait("document.querySelectorAll('[data-customer-shortcut-open]').length===1");
      assert.equal(await evaluate("appState.sites.some(s=>s.name==='赢胜公司'&&s.url.includes('customerId=167'))"), true);
      await capture("saved-shortcut");
      // The picker carries its explicit originating tab even though it hides
      // that browser view while the user creates and selects an entry.
      await click("[data-customer-shortcut-open]");
      await wait(`browserSnapshot.url===${literal(savedUrl)}&&!browserSnapshot.loading`);
      await wait("!document.getElementById('customerReturnButton').hidden");
      assert.equal(await evaluate("document.getElementById('customerReturnButton').textContent"), "返回原工单");
      await capture("return-to-ticket");
      await wait("!document.getElementById('browserCustomerSplit').hidden");
      const splitCustomerTabId = await evaluate("browserSnapshot.activeTabId");
      const splitCustomerContentsId = await evaluate("browserSnapshot.tabs.find(t=>t.tabId===browserSnapshot.activeTabId).webContentsId");
      const splitCustomerLoads = requests.filter(url => url === "/?appPage=credentials&customerId=167").length;
      const mainWindowExpression = "process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>/renderer[\\\\/]index\\.html/.test(w.webContents.getURL()))";
      const nativeViewsExpression = `${mainWindowExpression}.contentView.children.map(v=>({id:v.webContents.id,url:v.webContents.getURL(),bounds:v.getBounds()}))`;
      await click("#browserCustomerSplit");
      await wait(`browserSnapshot.split?.leftTabId===${literal(sourceTabId)}&&browserSnapshot.split?.rightTabId===${literal(splitCustomerTabId)}`);
      await wait(`${mainWindowExpression}.contentView.children.length===2`, true);
      await pause(180);
      const pair = (await inspect(nativeViewsExpression)).sort((a, b) => a.bounds.x - b.bounds.x);
      assert.deepEqual(pair.map(view => view.id), [sourceContentsId, splitCustomerContentsId], "Customer split reuses the original ticket and Customer page on the correct sides");
      assert.equal(await evaluate("browserSnapshot.activeTabId"), splitCustomerTabId, "Entering Customer split keeps the Customer page as the active operation target");
      assert.equal(pair[1].bounds.x - pair[0].bounds.x - pair[0].bounds.width, 10);
      assert.equal(await inspect(`${sourceWC}.executeJavaScript("document.getElementById('reply').value")`), "等待客户确认的回复");
      assert.equal(requests.filter(url => url === "/tickets/source").length, sourceLoads);
      assert.equal(requests.filter(url => url === "/?appPage=credentials&customerId=167").length, splitCustomerLoads);
      const splitImage = await inspect(`${mainWindowExpression}.capturePage().then(image=>image.toPNG().toString('base64'))`);
      await fs.writeFile(path.join(artifacts, "exercise-customer-split-shell.png"), Buffer.from(splitImage, "base64"));
      for (const [index, view] of pair.entries()) {
        const pageImage = await inspect(`process.mainModule.require('electron').webContents.fromId(${view.id}).capturePage().then(image=>image.toPNG().toString('base64'))`);
        await fs.writeFile(path.join(artifacts, `exercise-customer-split-pane-${index + 1}.png`), Buffer.from(pageImage, "base64"));
      }
      await click("#browserSplitRight");
      await wait(`browserSnapshot.activeTabId===${literal(splitCustomerTabId)}`);
      await click("#browserSplitExit");
      await wait("browserSnapshot.split===null");
      assert.deepEqual((await inspect(nativeViewsExpression)).map(view => view.id), [splitCustomerContentsId], "Exit keeps the Customer tab without recreating it");
      splitVerification = { pair, sourceUnsentReplyPreserved: true, sourceLoads, customerLoads: splitCustomerLoads, exitRetainedCustomerContents: true };
      await inspectReturnToolbarWidths();
      await click("#customerReturnButton");
      await wait(`browserSnapshot.activeTabId===${literal(sourceTabId)}&&!browserSnapshot.loading`);
      assert.equal(await inspect(`${sourceWC}.executeJavaScript("document.getElementById('reply').value")`), "等待客户确认的回复");
      assert.equal(requests.filter(url => url === "/tickets/source").length, sourceLoads, "Returning must reuse the source without an HTTP reload");
      await menu(true);
      await inspect("globalThis.__customerMenu.items.find(i=>i.label==='Customer 客户资料').submenu.items[0].click();true");
      await wait(`browserSnapshot.url===${literal(savedUrl)}&&!browserSnapshot.loading`);
      assert.equal(await current(), savedUrl);
      assert.equal(await inspect(`${sourceWC}.executeJavaScript("document.getElementById('customer-name').getAttribute('href')")`), "/zoho-customer");
      const customerTabId = await evaluate("browserSnapshot.activeTabId");
      const explicitSource = `process.mainModule.require('electron').webContents.fromId(${sourceContentsId})`;
      const customerLoads = requests.filter(url => url === "/?appPage=credentials&customerId=167").length;
      const detachedCustomer = await evaluate(`window.siteNest.detachBrowserTab(${literal(customerTabId)},{width:720,height:520})`);
      await clickDetachedReturn(detachedCustomer.detachedWindowId);
      await wait(`browserSnapshot.activeTabId===${literal(sourceTabId)}`);
      assert.equal(requests.filter(url => url === "/tickets/source").length, sourceLoads, "Detached Customer returns without reloading its embedded source");
      assert.equal(await inspect(`${explicitSource}.executeJavaScript("document.getElementById('reply').value")`), "等待客户确认的回复");
      assert.equal(await inspect(`Boolean(process.mainModule.require('electron').BrowserWindow.fromId(${detachedCustomer.detachedWindowId}))`), true, "Returning does not close the detached Customer window");
      await evaluate(`window.siteNest.reattachBrowserTab(${literal(customerTabId)},browserBounds()).then(presentTransientBrowserResult)`);
      const detachedSource = await evaluate(`window.siteNest.detachBrowserTab(${literal(sourceTabId)},{width:720,height:520})`);
      await evaluate(`window.siteNest.selectBrowserTab(${literal(customerTabId)},browserBounds()).then(presentTransientBrowserResult)`);
      await cdp.call("Page.bringToFront"); await click("#customerReturnButton");
      await wait(`process.mainModule.require('electron').BrowserWindow.fromId(${detachedSource.detachedWindowId}).isFocused()`, true);
      assert.equal(await evaluate("browserSnapshot.activeTabId"), sourceTabId, "A detached origin keeps its window and tab identity");
      assert.equal(requests.filter(url => url === "/tickets/source").length, sourceLoads);
      assert.equal(requests.filter(url => url === "/?appPage=credentials&customerId=167").length, customerLoads);
      await evaluate(`window.siteNest.reattachBrowserTab(${literal(sourceTabId)},browserBounds()).then(presentTransientBrowserResult)`);
      await evaluate(`window.siteNest.selectBrowserTab(${literal(customerTabId)},browserBounds()).then(presentTransientBrowserResult)`);
      await cdp.call("Page.bringToFront");
      await inspect(`${explicitSource}.executeJavaScript("history.pushState({},'', '/tickets/other');true")`);
      await click("#customerReturnButton");
      await wait("document.getElementById('toastStack').textContent.includes('切换到其他页面')");
      assert.equal(await evaluate("browserSnapshot.activeTabId"), customerTabId, "A changed source must not jump to another ticket");
      await inspect(`${explicitSource}.executeJavaScript("history.replaceState({},'', '/tickets/source');true")`);
      await evaluate(`window.siteNest.closeBrowserTab(${literal(sourceTabId)},browserBounds())`);
      await click("#customerReturnButton");
      await wait("document.getElementById('toastStack').textContent.includes('标签已关闭')");
      assert.equal(await evaluate("browserSnapshot.activeTabId"), customerTabId, "Closed sources are reported instead of silently reopening");
      await capture("closed-ticket-feedback");
      const detachedClosedOrigin = await evaluate(`window.siteNest.detachBrowserTab(${literal(customerTabId)},{width:720,height:520})`);
      await clickDetachedReturn(detachedClosedOrigin.detachedWindowId);
      await wait(`${detachedContents(detachedClosedOrigin.detachedWindowId)}.executeJavaScript("!document.querySelector('.customer-return-feedback').hidden&&document.querySelector('.customer-return-feedback').textContent.includes('标签已关闭')")`, true);
      assert.equal(await readDetached(detachedClosedOrigin.detachedWindowId, "document.querySelector('.customer-return-feedback').getBoundingClientRect().bottom<=56"), true, "Detached feedback must stay above the native page surface");
      const detachedImage = await inspect(`${detachedContents(detachedClosedOrigin.detachedWindowId)}.capturePage().then(image=>image.toPNG().toString('base64'))`);
      await fs.writeFile(path.join(artifacts, "exercise-detached-closed-origin.png"), Buffer.from(detachedImage, "base64"));
      await evaluate(`window.siteNest.reattachBrowserTab(${literal(customerTabId)},browserBounds()).then(presentTransientBrowserResult)`);
      await cdp.call("Page.bringToFront");
      // Navigate the opened Customer tab elsewhere, then open the same shortcut.
      // The original deep link must not deduplicate to this different customer.
      await evaluate(`window.siteNest.browserAction('navigate',${literal(otherUrl)})`);
      await wait(`browserSnapshot.url===${literal(otherUrl)}&&!browserSnapshot.loading`);
      const target = await evaluate("window.siteNest.listCustomerShortcuts('赢胜').then(items=>items[0])");
      await evaluate(`window.siteNest.openCustomerShortcut(${literal({ id: target.id, expectedUrl: target.url })})`);
      await wait(`browserSnapshot.url===${literal(savedUrl)}&&!browserSnapshot.loading`);
      const count = await evaluate("browserSnapshot.tabs.length");
      await evaluate(`window.siteNest.openCustomerShortcut(${literal({ id: target.id, expectedUrl: target.url })})`);
      assert.equal(await evaluate("browserSnapshot.tabs.length"), count, "Repeated shortcut reuses only its exact current target");
      const stale = await evaluate(`window.siteNest.openCustomerShortcut(${literal({ id: target.id, expectedUrl: otherUrl })}).then(()=>false,()=>true)`);
      assert.equal(stale, true);
      await evaluate(`window.siteNest.browserAction('navigate',${literal(otherUrl)})`);
      await wait(`browserSnapshot.url===${literal(otherUrl)}&&!browserSnapshot.loading`);
      await evaluate(`showSite(appState.sites.find(s=>s.id===${literal(target.id)}))`);
      await wait(`browserSnapshot.url===${literal(savedUrl)}&&!browserSnapshot.loading`);
      // Exercise the lazily mounted Settings entry with actual pointer input.
      await evaluate("navigateTo('settings?section=connections&panel=connections')");
      await wait("Boolean(document.getElementById('manageCustomerShortcuts')?.getClientRects().length)");
      await click("#manageCustomerShortcuts");
      await wait("document.getElementById('customerShortcutsModal').classList.contains('is-open')");
      await fill("customerShortcutSearch", "赢胜");
      await wait("document.querySelectorAll('[data-customer-shortcut-open]').length===1");
      assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
      await capture("chosen-customer");
    } else {
      assert.equal(await evaluate("window.siteNest.getCustomerReturn()"), null, "Runtime source association is not restored after restart");
      await evaluate("window.QiyeCustomerShortcuts.show({query:'赢胜'})");
      await wait("document.querySelectorAll('[data-customer-shortcut-open]').length===1");
      assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
      await capture("restored-shortcut"); await click("[data-customer-shortcut-open]");
      await wait(`browserSnapshot.url===${literal(savedUrl)}&&!browserSnapshot.loading`);
      assert.equal(await current(), savedUrl);
    }
    await fs.writeFile(path.join(artifacts, `${phase}-result.json`), JSON.stringify({ identity, target: await current(), splitVerification, passed: true }, null, 2));
    await inspect("process.mainModule.require('electron').Menu.prototype.popup=globalThis.__originalMenuPopup;setImmediate(()=>process.mainModule.require('electron').app.quit());true");
  } catch (error) {
    if (cdp) try { const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `${phase}-failure.png`), Buffer.from(image.data, "base64")); } catch {}
    throw error;
  } finally {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) await Promise.race([exit, pause(1500)]);
    if (!exited) child.kill();
    await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, `${phase}.log`), stdout + stderr);
  }
}

test("real native context menu saves sites and opens manually saved Customer links without changing the source link, preserving queries across restart", { timeout: 160000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-customer-shortcuts-"));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-customer-shortcuts-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end('<!doctype html><meta charset="utf-8"><title>隔离工单</title><style>body{margin:0}a{display:block;padding:10px;height:40px;width:180px}</style><a id="customer-name" href="/zoho-customer">赢胜公司</a><p>隔离测试网页，不包含任何账号密码。</p><textarea id="reply">未提交回复</textarea>');
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const base = `http://127.0.0.1:${server.address().port}`;
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(createInitialState({ defaultSites: [] })));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts"); await fs.mkdir(artifacts, { recursive: true });
  await probe(profile, base, "exercise", artifacts, requests);
  await probe(profile, base, "reopen", artifacts, requests);
  assert.ok(requests.includes("/?appPage=credentials&customerId=167"));
  assert.ok(requests.includes("/?appPage=credentials&customerId=168"));
  assert.ok(!requests.includes("/zoho-customer"));
});
