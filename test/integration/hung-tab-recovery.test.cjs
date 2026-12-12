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

test("a real blocked webpage can be cancelled, waited for, forced closed, and reopened without disturbing its neighbour", { timeout: 90000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-hung-tab-"));
  const requests = [];
  const server = http.createServer((request, response) => {
    if (!/^\/[ab]$/.test(request.url)) { response.writeHead(404).end(); return; }
    requests.push(request.url);
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><title>关闭恢复 ${request.url}</title><body><h1>隔离关闭恢复 ${request.url}</h1><p>本机合成页面</p></body>`);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const state = createInitialState({ defaultSites: [] }), now = new Date().toISOString();
  state.sites = ["a", "b"].map((id, order) => ({ id, name: `恢复测试 ${id}`, shortName: id, url: `${base}/${id}`, workspaceId: "personal", order,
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
    await fs.writeFile(path.join(artifacts, "hung-tab-recovery.log"), log);
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot); assert.ok(path.basename(profile).startsWith("qiye-hung-tab-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false); await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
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
  const nativeViews = () => main("process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>/renderer[\\\\/]index\\.html/.test(w.webContents.getURL())).contentView.children.map(v=>v.webContents?.id)");
  const open = async id => {
    await read(`openSite(appState.sites.find(site=>site.id===${json(id)})).then(()=>true)`);
    await wait(`browserSnapshot.siteId===${json(id)}&&!browserSnapshot.loading`);
    return { tabId: await read("browserSnapshot.activeTabId"), contentsId: (await nativeViews())[0] };
  };
  await wait("typeof appInitialization!=='undefined'"); await read("appInitialization.then(()=>true)"); await wait("document.readyState==='complete'");
  const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath,version:process.mainModule.require('electron').app.getVersion()})");
  assert.equal(path.resolve(identity.profile), path.resolve(profile)); assert.equal(identity.version, require("../../package.json").version);
  if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
  const a = await open("a"), b = await open("b");
  await main(`process.mainModule.require('electron').webContents.fromId(${b.contentsId}).executeJavaScript("window.neighbourState='kept';true")`);
  // The page's renderer really blocks when the production protection script
  // dispatches beforeunload. Only the native dialog answers are automated.
  await main(`process.mainModule.require('electron').webContents.fromId(${a.contentsId}).executeJavaScript("window.addEventListener('beforeunload',()=>{const end=Date.now()+20000;while(Date.now()<end){}});true")`);
  await read("navigateTo('sites');true"); await read("window.siteNest.getState().then(()=>true)");
  await pause(350);
  await main("global.__hungDialogs=[];global.__hungResponses=[2];process.mainModule.require('electron').dialog.showMessageBox=async(...args)=>{global.__hungDialogs.push(args.at(-1));return {response:global.__hungResponses.shift()??2};};true");
  const started = Date.now();
  const cancelled = await read(`window.siteNest.closeBrowserTab(${json(a.tabId)}).then(result=>{commitBrowserTabResult(result);return result})`);
  const cancelledAfterMs = Date.now() - started;
  assert.equal(cancelled.closeCancelled, true);
  assert.ok(cancelledAfterMs >= 2500 && cancelledAfterMs < 10000, `Bounded check elapsed ${cancelledAfterMs}ms`);
  assert.equal(await read(`browserSnapshot.tabs.some(tab=>tab.tabId===${json(a.tabId)})`), true);
  assert.equal(await read("currentRoute"), "sites"); assert.deepEqual(await nativeViews(), []);
  const prompts = await main("global.__hungDialogs");
  assert.equal(prompts.length, 1); assert.deepEqual(prompts[0].buttons, ["继续等待", "强制关闭此页签", "取消"]);
  await main("global.__hungResponses=[0,1];true");
  const forced = await read(`window.siteNest.closeBrowserTab(${json(a.tabId)}).then(result=>{commitBrowserTabResult(result);return result})`);
  assert.ok(forced.recentlyClosedId);
  assert.equal(await main("global.__hungDialogs.length"), 3, "Continue waits again before offering force");
  assert.equal(await main(`Boolean(process.mainModule.require('electron').webContents.fromId(${a.contentsId}))`), false);
  assert.equal(await read(`browserSnapshot.tabs.some(tab=>tab.tabId===${json(b.tabId)})`), true);
  assert.equal(await main(`process.mainModule.require('electron').webContents.fromId(${b.contentsId}).executeJavaScript("window.neighbourState")`), "kept");
  assert.equal(await read("currentRoute"), "sites"); assert.deepEqual(await nativeViews(), []);
  assert.deepEqual(requests, ["/a", "/b"], "Closing must not reload the neighbour");
  const closedShot = await cdp.call("Page.captureScreenshot", { format: "png" });
  await fs.writeFile(path.join(artifacts, "hung-tab-closed.png"), Buffer.from(closedShot.data, "base64"));
  await read(`restoreRecentlyClosedBrowserTab(${json(forced.recentlyClosedId)}).then(()=>true)`);
  await wait("browserSnapshot.url.endsWith('/a')&&!browserSnapshot.loading");
  const restoredIds = await nativeViews(); assert.equal(restoredIds.length, 1); assert.notEqual(restoredIds[0], a.contentsId);
  assert.equal(await main(`process.mainModule.require('electron').webContents.fromId(${restoredIds[0]}).executeJavaScript("document.querySelector('h1').textContent")`), "隔离关闭恢复 /a");
  const restoredShot = await cdp.call("Page.captureScreenshot", { format: "png" });
  await fs.writeFile(path.join(artifacts, "hung-tab-restored.png"), Buffer.from(restoredShot.data, "base64"));
  await fs.writeFile(path.join(artifacts, "hung-tab-recovery-result.json"), json({ identity, cancelledAfterMs, nativeDialogsAutomated: true, rendererReallyBlocked: true, cancelRetainedTab: true, continueWaitedAgain: true, targetContentsDestroyed: true, neighbourContentsId: b.contentsId, neighbourStatePreserved: true, localRoutePreserved: true, restoredContentsId: restoredIds[0], requests }, null, 2));
});
