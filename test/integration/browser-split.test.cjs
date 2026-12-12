const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const root = path.resolve(__dirname, "../.."), json = JSON.stringify;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test("split view preserves both native pages, geometry, focus, local routing, workspaces and close recovery", { timeout: 90000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-browser-split-"));
  const requests = [];
  const server = http.createServer((request, response) => {
    if (!/^\/[abc]$/.test(request.url)) { response.writeHead(404).end(); return; }
    requests.push(request.url);
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><title>隔离页签 ${request.url}</title><body style="background:#d4f0f5"><h1>隔离网页 ${request.url}</h1><input id="draft"><p style="height:1600px">本机测试页面</p></body>`);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const state = createInitialState({ defaultSites: [] }), now = new Date().toISOString();
  state.sites = ["a", "b", "c"].map((id, order) => ({ id, name: `隔离站点 ${id}`, shortName: id, url: `${base}/${id}`, workspaceId: "personal", order,
    browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", color: "#278876", createdAt: now, updatedAt: now }));
  await fs.writeFile(path.join(profile, "site-nest-data.json"), json(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const env = { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1400", QIYE_CAPTURE_HEIGHT: "780" };
  delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], { cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env });
  let log = "", exited = false, spawnError, cdp, inspector;
  child.stdout.on("data", chunk => { log += chunk; }); child.stderr.on("data", chunk => { log += chunk; });
  child.once("error", error => { spawnError = error; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 80000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close(); if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, "browser-split.log"), log);
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot); assert.ok(path.basename(profile).startsWith("qiye-browser-split-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false); await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  try {
    let target, mainURL;
    for (let i = 0; i < 220; i++) {
      if (spawnError) throw spawnError; assert.equal(exited, false, log);
      const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1]; mainURL = log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (ws && mainURL) {
        try { target = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`, { signal: AbortSignal.timeout(1000) })).json()).find(item => /renderer[\\/]index\.html/.test(item.url)); } catch { /* startup */ }
        if (target) break;
      }
      await pause(70);
    }
    assert.ok(target && mainURL, log); cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
    const evaluate = async (connection, expression) => { const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value; };
    const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
    const wait = async expression => { for (let i = 0; i < 200; i++) { if (await read(expression)) return; await pause(40); } throw Error(`Timed out: ${expression}`); };
    const nativeViews = () => main("process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>/renderer[\\\\/]index\\.html/.test(w.webContents.getURL())).contentView.children.map(v=>({id:v.webContents?.id,url:v.webContents?.getURL(),bounds:v.getBounds(),visible:v.getVisible()}))");
    const open = async id => {
      await read(`openSite(appState.sites.find(site=>site.id===${json(id)})).then(()=>true)`);
      await wait(`browserSnapshot.siteId===${json(id)}&&!browserSnapshot.loading`);
      return read("browserSnapshot.activeTabId");
    };
    const close = async tabId => {
      const selector = `[data-session-focus="close:${tabId}"]`;
      const point = await read(`(()=>{const button=document.querySelector(${json(selector)});if(!button)return null;button.scrollIntoView({block:'nearest',behavior:'instant'});const rect=button.getBoundingClientRect();return{x:rect.x+rect.width/2,y:rect.y+rect.height/2};})()`);
      assert.ok(point, selector);
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 });
      await wait(`!browserSnapshot.tabs.some(tab=>tab.tabId===${json(tabId)})`);
    };
    const assertLocal = async route => {
      assert.equal(await read("currentRoute"), route);
      assert.equal(await read("dom.browserPage.classList.contains('is-visible')"), false);
      assert.deepEqual(await nativeViews(), [], "No native webpage may cover the current local page");
    };
    const enterLocal = async route => { await read(`navigateTo(${json(route)});true`); await read("window.siteNest.getState().then(()=>true)"); await assertLocal(route); };
    const screenshot = async name => { const shot = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, name), Buffer.from(shot.data, "base64")); };
    await wait("typeof appInitialization!=='undefined'"); await read("appInitialization.then(()=>true)"); await wait("document.readyState==='complete'"); await cdp.call("Page.bringToFront");
    const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath,version:process.mainModule.require('electron').app.getVersion()})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile)); assert.equal(identity.version, require("../../package.json").version);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));

    const a = await open("a"), b = await open("b");
    const original = await read("browserSnapshot.tabs.map(t=>({tabId:t.tabId,id:t.webContentsId}))");
    for (const item of original) {
      const contents = "process.mainModule.require('electron').webContents.fromId("+item.id+")";
      await main(contents+".executeJavaScript(\"document.getElementById('draft').focus();true\")");
      await main(contents+".insertText('unsent fixture reply').then(()=>true)");
      await main(contents+".executeJavaScript(\"window.scrollTo(0,190);true\")");
    }
    await pause(180);
    const count = requests.length;
    const split = input => read("window.siteNest.browserSplit("+json(input)+").then(commitBrowserTabResult)");
    await split({action:'start',leftTabId:a,rightTabId:b});
    await wait("browserSnapshot.split && !document.getElementById('browserSplitDivider').hidden");
    await pause(250);
    assert.equal(await read('browserSnapshot.activeTabId'),b,'New split starts with the requested right side active');
    const pair = await nativeViews(); assert.equal(pair.length,2);
    assert.deepEqual(pair.map(x=>x.id).sort(),original.map(x=>x.id).sort());
    const geometry = pair.toSorted((x,y)=>x.bounds.x-y.bounds.x);
    assert.equal(geometry[1].bounds.x-geometry[0].bounds.x-geometry[0].bounds.width,10);
    assert.equal(geometry[0].bounds.y,geometry[1].bounds.y);
    assert.equal(requests.length,count,'Entering split must not reload either page');
    await cdp.call('Emulation.setDeviceMetricsOverride',{width:860,height:780,deviceScaleFactor:1,mobile:false});
    await pause(220);
    assert.equal(await read("(()=>{const tools=document.querySelector('.browser-tools'),bar=document.querySelector('.browser-toolbar');return tools.scrollWidth<=tools.clientWidth+1&&tools.getBoundingClientRect().right<=bar.getBoundingClientRect().right+1&&document.getElementById('addressInput').getBoundingClientRect().width>=48;})()"),true,'Normal split toolbar remains usable at 860px');
    await cdp.call('Emulation.clearDeviceMetricsOverride'); await pause(150);
    await split({action:'resize',ratio:0.65}); await pause(100);
    const wider = (await nativeViews()).toSorted((x,y)=>x.bounds.x-y.bounds.x);
    assert.ok(wider[0].bounds.width>wider[1].bounds.width);
    const dividerPoint = await read("(()=>{const r=document.getElementById('browserSplitDivider').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+90};})()");
    await cdp.call('Input.dispatchMouseEvent',{type:'mouseMoved',...dividerPoint});
    await cdp.call('Input.dispatchMouseEvent',{type:'mousePressed',...dividerPoint,button:'left',clickCount:1});
    await pause(80);
    await cdp.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:dividerPoint.x-80,y:dividerPoint.y,button:'left',buttons:1});
    await cdp.call('Input.dispatchMouseEvent',{type:'mouseReleased',x:dividerPoint.x-80,y:dividerPoint.y,button:'left',clickCount:1});
    await wait('browserSnapshot.split.ratio<0.62');
    assert.equal(await read("document.body.classList.contains('is-split-resizing')"),false);
    assert.ok((await nativeViews()).every(view=>view.visible),'Both native pages must be visible after pointer release');
    await split({action:'swap'}); await pause(100);
    assert.equal((await nativeViews()).toSorted((x,y)=>x.bounds.x-y.bounds.x)[0].id,geometry[1].id);
    await main("process.mainModule.require('electron').webContents.fromId("+original[0].id+").focus();true");
    await wait('browserSnapshot.activeTabId==='+json(a));
    await screenshot('browser-split-layout.png');
    const nativeCapture = await main("process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>/renderer[\\\\/]index\\.html/.test(w.webContents.getURL())).capturePage().then(image=>image.toPNG().toString('base64'))");
    await fs.writeFile(path.join(artifacts,'browser-split-native.png'),Buffer.from(nativeCapture,'base64'));
    for (const item of original) assert.deepEqual(await main("process.mainModule.require('electron').webContents.fromId("+item.id+").executeJavaScript(\"[document.getElementById('draft').value.startsWith('unsent'),scrollY]\")"),[true,190]);
    assert.equal(requests.length,count);
    await enterLocal('sites');
    await read('window.siteNest.selectBrowserTab('+json(a)+',browserBounds()).then(presentTransientBrowserResult)');
    await wait("dom.browserPage.classList.contains('is-visible')"); await pause(120);
    assert.equal((await nativeViews()).length,2,'Returning from local page restores both views');
    await read("switchWorkspace('work').then(()=>true)");
    assert.equal((await nativeViews()).length,0,'Space switch hides both old pages');
    await read("switchWorkspace('personal').then(()=>true)");
    await read('window.siteNest.selectBrowserTab('+json(b)+',browserBounds()).then(presentTransientBrowserResult)');
    await pause(150); assert.equal((await nativeViews()).length,2);
    await split({action:'exit'}); await pause(100);
    assert.equal((await nativeViews()).length,1); assert.equal(await read('browserSnapshot.tabs.length'),2);
    const c = await open('c');
    await split({action:'start',leftTabId:a,rightTabId:b});
    await read('window.siteNest.selectBrowserTab('+json(c)+',browserBounds()).then(commitBrowserTabResult)');
    assert.equal(await read('browserSnapshot.split'),null); assert.equal((await nativeViews()).length,1);
    await split({action:'start',leftTabId:a,rightTabId:b});
    // The isolated drafts were programmatic and have no real user data. Confirm the native warning only here.
    await main("process.mainModule.require('electron').dialog.showMessageBox=async()=>({response:0});true");
    await close(b);
    assert.equal(await read('browserSnapshot.activeTabId'),a,'Closing one split side keeps the other side selected');
    assert.equal(await read('browserSnapshot.split'),null);
    assert.equal((await nativeViews())[0].id,original[0].id);
    await split({action:'start',leftTabId:a,rightTabId:c});
    await enterLocal('media'); await close(c); await assertLocal('media');
    await fs.writeFile(path.join(artifacts,'browser-split-result.json'),json({identity,original,geometry,drag:true,swap:true,keptFormsAndScroll:true,localAndWorkspaceRouting:true,closePreservedSurvivor:true},null,2));
  } catch (error) {
    if (cdp) try { const shot = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, "browser-split-failure.png"), Buffer.from(shot.data, "base64")); } catch {}
    throw error;
  }
});
