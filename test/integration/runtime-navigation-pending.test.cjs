const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const root = path.resolve(__dirname, "../.."), pause = ms => new Promise(resolve => setTimeout(resolve, ms)), json = JSON.stringify;

test("reselecting an uncommitted real page reuses navigation while force, new URLs, stop and destroyed views remain recoverable", { timeout: 90000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-navigation-pending-"));
  const requests = [], held = [];
  const server = http.createServer((request, response) => {
    if (!["/first", "/second"].includes(request.url)) { response.writeHead(404).end(); return; }
    const record = { path: request.url, method: request.method, destination: request.headers["sec-fetch-dest"] || "", at: Date.now() };
    requests.push(record); held.push({ record, response });
    // Hold headers so loadURL has started but Chromium has no committed URL.
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const state = createInitialState({ defaultSites: [] }), now = new Date().toISOString();
  state.sites = [{ id: "pending-site", name: "首次加载隔离站点", shortName: "测", url: `${base}/first`, workspaceId: "personal", order: 0,
    browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", color: "#278876", createdAt: now, updatedAt: now }];
  await fs.writeFile(path.join(profile, "site-nest-data.json"), json(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts"); await fs.mkdir(artifacts, { recursive: true });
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
    await fs.writeFile(path.join(artifacts, "runtime-navigation-pending.log"), log);
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot); assert.ok(path.basename(profile).startsWith("qiye-navigation-pending-"));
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
    const waitFor = async (check, label) => { for (let i = 0; i < 200; i++) { if (await check()) return; await pause(40); } throw Error(`Timed out: ${label}; requests=${json(requests)}`); };
    const wait = expression => waitFor(() => read(expression), expression);
    const count = targetPath => requests.filter(request => request.path === targetPath).length;
    const release = targetPath => {
      const entry = held.filter(item => item.record.path === targetPath).at(-1); assert.ok(entry); assert.equal(entry.response.destroyed, false);
      entry.response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      entry.response.end(`<!doctype html><title>导航复用 ${targetPath}</title><input id="fixtureDraft"><p>本机隔离网页</p>`);
    };
    await wait("typeof appInitialization!=='undefined'"); await read("appInitialization.then(()=>true)"); await wait("document.readyState==='complete'"); await cdp.call("Page.bringToFront");
    const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath,version:process.mainModule.require('electron').app.getVersion()})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile)); assert.equal(identity.version, require("../../package.json").version);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    await read("openSite(appState.sites.find(site=>site.id==='pending-site')).then(()=>true)");
    await waitFor(() => count("/first") === 1, "initial document request reaches held server");
    const tabId = await read("browserSnapshot.activeTabId"); assert.ok(tabId);
    const originalContentsId = await read("window.siteNest.getUserScriptPageStatus().then(value=>value.contentsId)"); assert.ok(originalContentsId);
    const native = expression => main(`(()=>{const contents=process.mainModule.require('electron').webContents.fromId(${originalContentsId});return ${expression};})()`);
    assert.equal(await native("contents.getURL()"), "", "The critical pre-commit interval is actually exercised");
    const reselect = () => read(`window.siteNest.selectBrowserTab(${json(tabId)},browserBounds()).then(()=>true)`);
    for (let i = 0; i < 3; i++) await reselect(); await pause(120);
    assert.equal(count("/first"), 1, "Repeated tab selection must not restart the initial HTTP document request");
    assert.equal(await read("window.siteNest.getUserScriptPageStatus().then(value=>value.contentsId)"), originalContentsId);
    const shot = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, "runtime-navigation-pending.png"), Buffer.from(shot.data, "base64"));

    await read("window.siteNest.browserAction('reload').then(()=>true)"); await waitFor(() => count("/first") === 2, "explicit reload creates a new document request");
    await read(`window.siteNest.browserAction('navigate',${json(`${base}/second`)}).then(()=>true)`);
    await waitFor(() => count("/second") === 1, "different URL supersedes the pending first page");
    await reselect(); await pause(100); assert.equal(count("/second"), 1);
    await read("window.siteNest.browserAction('stop').then(()=>true)"); await wait("browserSnapshot.navigationStopped===true&&!browserSnapshot.loading");
    await read("window.siteNest.browserAction('reload').then(()=>true)"); await waitFor(() => count("/second") === 2, "stop then retry starts a fresh navigation");
    await reselect(); await pause(100); assert.equal(count("/second"), 2);
    release("/second"); await wait(`browserSnapshot.url===${json(`${base}/second`)}&&!browserSnapshot.loading&&!browserSnapshot.error`);
    await native("contents.executeJavaScript(\"document.getElementById('fixtureDraft').value='preserved local draft';true\",false)");
    await reselect(); assert.equal(await native("contents.executeJavaScript(\"document.getElementById('fixtureDraft').value\",false)"), "preserved local draft");
    assert.equal(count("/second"), 2, "Selecting a committed page preserves its document and input");

    // Destroy only this test's owned WebContents, then restore the same tab.
    await native("(contents.close(),true)"); await wait("window.siteNest.getUserScriptPageStatus().then(value=>value.hasPage===false)");
    await reselect(); await waitFor(() => count("/second") === 3, "destroyed native view restores with a fresh navigation");
    const restoredContentsId = await read("window.siteNest.getUserScriptPageStatus().then(value=>value.contentsId)"); assert.notEqual(restoredContentsId, originalContentsId);
    await reselect(); await pause(100); assert.equal(count("/second"), 3, "The new view also shares its uncommitted navigation");
    release("/second"); await wait(`browserSnapshot.url===${json(`${base}/second`)}&&!browserSnapshot.loading&&!browserSnapshot.error`);
    assert.equal(await read("browserSnapshot.activeTabId"), tabId);
    await fs.writeFile(path.join(artifacts, "runtime-navigation-pending-result.json"), json({ identity, sameTabId: tabId, originalContentsId, restoredContentsId, requests,
      reusedUncommittedNavigation: true, explicitReload: true, differentURL: true, stopThenRetry: true, preservedCommittedDraft: true, destroyedViewRestored: true }, null, 2));
  } catch (error) {
    if (cdp) try { const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, "runtime-navigation-pending-failure.png"), Buffer.from(image.data, "base64")); } catch {}
    throw error;
  }
});
