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

test("page action groups support mouse and keyboard, keep all actions, survive refresh and restart", { timeout: 90000 }, async t => {
  const temp = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temp, "qiye-action-groups-"));
  const server = http.createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/html;charset=utf-8" });
    response.end("<!doctype html><title>分组测试页面</title><h1>仅本地测试，不含客户资料</h1>");
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const state = createInitialState({ defaultSites: [] }), now = new Date().toISOString();
  state.sites = [{ id: "group-page", name: "分组测试页面", shortName: "组", url, workspaceId: "personal", browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", color: "#278876", createdAt: now, updatedAt: now }];
  await fs.writeFile(path.join(profile, "site-nest-data.json"), json(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  let child, cdp, inspector, exited = true, exit, log = "";
  const env = { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1250", QIYE_CAPTURE_HEIGHT: "850" };
  delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
  async function stop() {
    cdp?.close(); inspector?.close(); cdp = null; inspector = null;
    if (!exited) child.kill();
    if (exit) await Promise.race([exit, pause(5000)]);
  }
  const watchdog = setTimeout(() => child?.kill(), 80000);
  t.after(async () => {
    clearTimeout(watchdog); await stop();
    await fs.writeFile(path.join(artifacts, "page-action-groups.log"), log);
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    assert.equal(path.dirname(path.resolve(profile)), temp);
    assert.ok(path.basename(profile).startsWith("qiye-action-groups-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const evaluate = async (connection, expression) => {
    const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
    return result.result?.value;
  };
  const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
  const wait = async expression => { for (let i = 0; i < 220; i++) { if (await read(expression)) return; await pause(40); } throw Error(`Timed out: ${expression}`); };
  async function launch() {
    let currentLog = "", spawnError;
    exited = false;
    child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], { cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env });
    const record = chunk => { currentLog += chunk; log += chunk; };
    child.stdout.on("data", record); child.stderr.on("data", record); child.once("error", error => { spawnError = error; });
    exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
    let target, mainURL;
    for (let i = 0; i < 220; i++) {
      if (spawnError) throw spawnError; assert.equal(exited, false, currentLog);
      const ws = currentLog.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      mainURL = currentLog.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (ws && mainURL) {
        try { target = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`, { signal: AbortSignal.timeout(1000) })).json()).find(item => /renderer[\\/]index\.html/.test(item.url)); } catch { /* startup */ }
        if (target) break;
      }
      await pause(70);
    }
    assert.ok(target && mainURL, currentLog);
    cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
    await wait("typeof appInitialization!=='undefined'"); await read("appInitialization.then(()=>true)");
    assert.equal(path.resolve(await main("process.mainModule.require('electron').app.getPath('userData')")), path.resolve(profile));
    await read("openSite(appState.sites.find(site=>site.id==='group-page')).then(()=>true)");
    await wait("browserSnapshot.siteId==='group-page'&&!browserSnapshot.loading");
    await read("setPageActionPanelOpen(true);true");
    await wait("Boolean(document.querySelector('[data-page-action-group=general]'))");
  }
  const group = key => `document.querySelector('[data-page-action-group=${key}]')`;
  async function clickSummary(key) {
    const point = await read(`(()=>{const e=${group(key)}.querySelector('summary');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    for (const type of ["mousePressed", "mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
    await pause(60);
  }
  await launch();
  assert.equal(await read(`${group("general")}.open`), false);
  assert.equal(await read("document.querySelectorAll('#pageActionList .page-action-item').length"), 5);
  assert.equal(await read(`${group("general")}.querySelector('button').checkVisibility()`), false);
  await clickSummary("general");
  await wait(`${group("general")}.open`);
  assert.equal(await read(`${group("general")}.querySelector('button').checkVisibility()`), true);
  await read(`${group("scripts")}.querySelector('summary').scrollIntoView({block:'center',behavior:'instant'});${group("scripts")}.querySelector('summary').focus();true`);
  await cdp.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", text: "\r", windowsVirtualKeyCode: 13 });
  await cdp.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await wait(`${group("scripts")}.open`);
  assert.equal(await read("document.getElementById('openUserScriptDiagnostics').checkVisibility()"), true);
  await read("refreshPageActions().then(()=>true)");
  assert.equal(await read(`${group("general")}.open`), true);
  await read("window.QiyePageActionGroups.flush().then(()=>true)");
  await wait("window.siteNest.getState().then(state=>state.uiSettings.pageActionGroups.general&&state.uiSettings.pageActionGroups.scripts)");
  assert.equal(await read("window.siteNest.getState().then(state=>state.uiSettings.pageActionGroups.general&&state.uiSettings.pageActionGroups.scripts)"), true);
  await stop();
  await launch();
  assert.equal(await read(`${group("general")}.open`), true);
  assert.equal(await read(`${group("scripts")}.open`), true);
  await read("renderPageActions({context:{url:'https://desk.zoho.com/agent/tickets/details/173520000037682800',title:'隔离工单'},assistants:[{id:'generic-page-actions',name:'通用助手'},{id:'zoho-desk-ticket',name:'工单助手'}],actions:[{assistantId:'generic-page-actions',id:'copy-page-url',name:'复制页面地址'},{assistantId:'zoho-desk-ticket',id:'copy-ticket-link',name:'复制工单链接'},{assistantId:'zoho-desk-ticket',id:'draft-customer-reply',name:'生成回复草稿',disabled:true}]});renderZohoTicketContext('173520000037682800',null,'隔离测试未连接');true");
  assert.equal(await read("document.querySelectorAll('#pageActionList > details').length"), 2);
  assert.equal(await read(`${group("zoho")}.querySelector('.status-pill').textContent`), "2 项");
  assert.equal(await read(`${group("zoho")}.open`), false);
  assert.equal(await read("document.getElementById('pageCustomerContext').getBoundingClientRect().top < document.getElementById('pageActionList').getBoundingClientRect().top"), true);
  await clickSummary("zoho");
  assert.equal(await read(`${group("zoho")}.querySelectorAll('button:disabled').length`), 1);
  await read("document.getElementById('pageActionPanel').scrollTop=0;true");
  const screenshot = await cdp.call("Page.captureScreenshot", { format: "png" });
  await fs.writeFile(path.join(artifacts, "page-action-groups.png"), Buffer.from(screenshot.data, "base64"));
  await fs.writeFile(path.join(artifacts, "page-action-groups-result.json"), json({ passed: true, isolated: true, version: require("../../package.json").version, restart: true, keyboard: true }));
});
