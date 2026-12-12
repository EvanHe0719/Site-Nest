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

test("closing sidebar tabs preserves local routes and visible tabs while closing the displayed tab reveals its neighbour", { timeout: 90000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-tab-close-visibility-"));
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
  const env = { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1180", QIYE_CAPTURE_HEIGHT: "780" };
  delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], { cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env });
  let log = "", exited = false, spawnError, cdp, inspector;
  child.stdout.on("data", chunk => { log += chunk; }); child.stderr.on("data", chunk => { log += chunk; });
  child.once("error", error => { spawnError = error; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 80000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close(); if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, "tab-close-visibility.log"), log);
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot); assert.ok(path.basename(profile).startsWith("qiye-tab-close-visibility-"));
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
    const nativeViews = () => main("process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>/renderer[\\\\/]index\\.html/.test(w.webContents.getURL())).contentView.children.map(v=>({id:v.webContents?.id,url:v.webContents?.getURL(),bounds:v.getBounds()}))");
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

    const a = await open("a"), b = await open("b"), c = await open("c");
    await enterLocal("sites"); await close(a); await assertLocal("sites");
    await screenshot("tab-close-sites.png");
    await enterLocal("conversations"); await close(c); await assertLocal("conversations");
    assert.equal(await read("browserSnapshot.activeTabId"), b, "Logical fallback can change without displaying a webpage");
    await enterLocal("media"); await close(b); await assertLocal("media");
    assert.equal(await read("browserSnapshot.tabs.length"), 0);

    const visibleA = await open("a"), visibleB = await open("b");
    const before = await nativeViews(); assert.equal(before.length, 1);
    const contentsId = before[0].id;
    await main(`process.mainModule.require('electron').webContents.fromId(${contentsId}).executeJavaScript("document.getElementById('draft').value='kept input';window.scrollTo(0,200);true")`);
    const requestCount = requests.length;
    await close(visibleA);
    assert.deepEqual(await nativeViews(), before, "Closing a background tab must preserve the displayed native view");
    assert.deepEqual(await main(`process.mainModule.require('electron').webContents.fromId(${contentsId}).executeJavaScript("[document.getElementById('draft').value,scrollY]")`), ["kept input", 200]);
    assert.equal(requests.length, requestCount, "Closing a background tab must not reload the displayed page");
    const visibleC = await open("c"); await close(visibleC);
    assert.equal(await read("browserSnapshot.activeTabId"), visibleB);
    const fallback = await nativeViews(); assert.equal(fallback.length, 1); assert.equal(fallback[0].id, contentsId);
    assert.equal(await read("dom.browserPage.classList.contains('is-visible')"), true);
    await screenshot("tab-close-neighbour.png");
    await fs.writeFile(path.join(artifacts, "tab-close-visibility-result.json"), json({ identity, localRoutes: ["sites", "conversations", "media"], hiddenActiveClose: true, lastHiddenClose: true, backgroundPreservedViewId: contentsId, backgroundPreservedDraftAndScroll: true, displayedCloseRevealedNeighbour: true, requests }, null, 2));
  } catch (error) {
    if (cdp) try { const shot = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, "tab-close-visibility-failure.png"), Buffer.from(shot.data, "base64")); } catch {}
    throw error;
  }
});
