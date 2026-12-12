const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { createInitialState } = require("../../electron/state-model.cjs");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const root = path.resolve(__dirname, "../.."), pause = ms => new Promise(resolve => setTimeout(resolve, ms)), literal = JSON.stringify;

test("site cards return to exact live tabs, keep form input, restore sleeping tabs and reject changed Customer targets", { timeout: 95000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-site-sessions-"));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-site-sessions-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url); response.setHeader("Content-Type", "text/html; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.end('<!doctype html><title>隔离本地网页</title><h1>隔离网页</h1><input id="draft" value=""><p>用于验证切回保留输入</p>');
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const base = `http://127.0.0.1:${server.address().port}`;
  const state = createInitialState({ defaultSites: [] }), now = new Date().toISOString();
  // Keep both fixture tabs live when the sites page is visible. Sleeping
  // recovery is exercised below through the explicit suspend action.
  state.uiSettings.browserMemory = { mode: "performance", inactiveMinutes: 15 };
  const urls = { primary: `${base}/site`, customer: `${base}/?appPage=credentials&customerId=167`,
    other: `${base}/?appPage=credentials&customerId=168`, external: `${base}/external` };
  state.sites = Object.entries(urls).map(([id, url], order) => ({ id, url, name: id === "primary" ? "日常站点" : id === "customer" ? "客户一" : id === "other" ? "客户二" : "外部站点",
    workspaceId: "personal", browserProfileId: "default", pinned: true, order, siteKind: "normal", openMode: id === "external" ? "external" : "internal", source: "custom", color: "#278876", createdAt: now, updatedAt: now }));
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
      QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1240", QIYE_CAPTURE_HEIGHT: "850" },
  });
  let log = "", cdp, pageCdp, exited = false;
  child.stdout.on("data", chunk => { log += chunk; }); child.stderr.on("data", chunk => { log += chunk; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 85000);
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile; await fs.mkdir(artifacts, { recursive: true });
  try {
    let target, debugPort;
    for (let attempt = 0; attempt < 180; attempt++) {
      const socket = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      if (socket) { debugPort = new URL(socket).port;
        const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
        target = targets.find(item => /renderer[\\/]index\.html/.test(item.url)); if (target) break;
      }
      await pause(80);
    }
    assert.ok(target, log); cdp = await connectCdp(target.webSocketDebuggerUrl);
    const readWith = async (client, expression) => {
      const result = await client.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }).catch(error => { throw new Error(`${error.message}: ${expression}`); });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value;
    };
    const read = expression => readWith(cdp, expression);
    const wait = async expression => { for (let attempt = 0; attempt < 180; attempt++) { if (await read(expression)) return; await pause(50); } throw new Error(`Timed out: ${expression}`); };
    const click = async selector => {
      const point = await read(`(()=>{const e=document.querySelector(${literal(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'nearest',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};})()`);
      assert.ok(point, selector); for (const type of ["mousePressed", "mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
    };
    const shot = async name => { await pause(150); const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, name), Buffer.from(image.data, "base64")); };
    const row = id => `[data-site-session-status="${id}"]`;
    const returning = id => `${row(id)} .site-session-return`;
    const targets = async () => (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    await wait("typeof appInitialization !== 'undefined'"); await read("appInitialization.then(()=>true)");
    await read("navigateTo('sites');true"); await cdp.call("Page.bringToFront");
    assert.equal(await read(`document.querySelector('${row("primary")}').dataset.sessionCount`), "0");
    assert.equal(await read(`document.querySelector('${row("external")}').textContent.includes('外部浏览器打开')`), true);
    await click(`${row("primary")} .site-session-open`);
    await wait(`browserSnapshot.url===${literal(urls.primary)}&&!browserSnapshot.loading`);
    const originalId = await read("browserSnapshot.activeTabId");
    const originalTarget = (await targets()).find(item => item.url === urls.primary); assert.ok(originalTarget);
    pageCdp = await connectCdp(originalTarget.webSocketDebuggerUrl);
    await readWith(pageCdp, "document.getElementById('draft').value='保留这段未发送内容';true");
    await read(`duplicateExistingBrowserTab(${literal(originalId)}).then(()=>true)`);
    await wait("browserSnapshot.tabs.length===2&&!browserSnapshot.loading");
    const secondId = await read("browserSnapshot.activeTabId"); assert.notEqual(secondId, originalId);
    await read("navigateTo('sites');true");
    await wait(`document.querySelector('${row("primary")}').dataset.sessionCount==='2'`);
    const beforeSwitch = requests.filter(url => url === "/site").length;
    await click(returning("primary")); await wait("document.querySelector('#siteSessionPicker.is-open')&&document.querySelectorAll('#siteSessionPicker [data-site-session-tab]').length===2");
    await shot("site-session-picker.png");
    await click(`[data-site-session-tab="${originalId}"]`);
    await wait(`browserSnapshot.activeTabId===${literal(originalId)}&&!document.querySelector('#siteSessionPicker.is-open')`);
    assert.equal(await readWith(pageCdp, "document.getElementById('draft').value"), "保留这段未发送内容");
    assert.equal(requests.filter(url => url === "/site").length, beforeSwitch, "Switching to a live tab must not reload it");
    await read("navigateTo('sites');document.querySelector('[data-site-library-focus=\"edit:primary\"]').focus();true");
    await read(`window.siteNest.suspendBrowserTab(${literal(secondId)}).then(()=>true)`);
    await wait(`document.querySelector('${row("primary")}').dataset.sleepingCount==='1'`);
    assert.equal(await read("document.activeElement.dataset.siteLibraryFocus"), "edit:primary", "Runtime status refresh does not rebuild or steal card focus");
    assert.equal(await read(`document.querySelector('${row("primary")}').textContent.includes('其中 1 页已休眠')`), true);
    await shot("site-session-mixed.png");

    // A rejected selection stays in the chooser, with the same tabs available to retry.
    await click(returning("primary")); await wait("document.querySelector('#siteSessionPicker.is-open')");
    await read("window.originalPrepareSiteSession=prepareBrowserWorkspace;prepareBrowserWorkspace=async()=>{throw new Error('隔离测试：暂时无法切回');};true");
    await click(`[data-site-session-tab="${secondId}"]`);
    await wait("document.querySelector('#siteSessionPicker .site-session-picker-message').textContent.includes('无法切回')&&!document.querySelector('#siteSessionPicker').hasAttribute('aria-busy')");
    assert.equal(await read("document.querySelector('#siteSessionPicker').classList.contains('is-open')"), true);
    await read("prepareBrowserWorkspace=window.originalPrepareSiteSession;true");
    await click(`[data-site-session-tab="${secondId}"]`);
    await wait(`browserSnapshot.activeTabId===${literal(secondId)}&&!browserSnapshot.loading&&!document.querySelector('#siteSessionPicker.is-open')`);
    assert.equal(requests.filter(url => url === "/site").length, beforeSwitch + 1, "Only a sleeping tab reloads to restore its page");

    // Close the live second page and suspend the original only after clearing our fixture's draft.
    await readWith(pageCdp, "document.getElementById('draft').value='';true");
    await read(`closeSessionFromSidebar({tabId:${literal(secondId)}}).then(()=>true)`);
    await read("navigateTo('sites');true");
    await read(`window.siteNest.suspendBrowserTab(${literal(originalId)}).then(()=>true)`);
    await wait(`document.querySelector('${row("primary")}').dataset.sessionCount==='1'&&document.querySelector('${row("primary")}').dataset.sleepingCount==='1'`);
    assert.equal(await read(`document.querySelector('${row("primary")}').textContent.includes('已休眠 1 页')`), true);
    pageCdp.close(); pageCdp = null;
    await click(returning("primary")); await wait(`browserSnapshot.activeTabId===${literal(originalId)}&&!browserSnapshot.loading`);
    assert.equal(await read("Boolean(document.querySelector('#siteSessionPicker.is-open'))"), false, "A single tab returns directly");

    // Detached tabs stay detached, and returning to them does not create another tab or reload.
    await read(`window.siteNest.detachBrowserTab(${literal(originalId)},{x:160,y:160,width:700,height:500}).then(r=>{commitBrowserTabResult(r);return true;})`);
    await read("navigateTo('sites');true"); await cdp.call("Page.bringToFront");
    const beforeDetached = requests.filter(url => url === "/site").length;
    await click(returning("primary")); await wait(`allCurrentSessions().find(s=>s.tabId===${literal(originalId)})?.detached===true`);
    assert.equal(requests.filter(url => url === "/site").length, beforeDetached);
    assert.equal(await read("allCurrentSessions().length"), 1);
    await read(`window.siteNest.reattachBrowserTab(${literal(originalId)},browserBounds()).then(r=>{commitBrowserTabResult(r);return true;})`);
    await read("navigateTo('sites');true"); await cdp.call("Page.bringToFront");
    await click(`${row("customer")} .site-session-open`);
    await wait(`browserSnapshot.url===${literal(urls.customer)}&&!browserSnapshot.loading`);
    const customerTarget = (await targets()).find(item => item.url === urls.customer); assert.ok(customerTarget);
    pageCdp = await connectCdp(customerTarget.webSocketDebuggerUrl);
    await readWith(pageCdp, `history.pushState({},'',${literal(urls.other)});true`);
    await wait(`browserSnapshot.url===${literal(urls.other)}`);
    await read("navigateTo('sites');true");
    assert.equal(await read(`document.querySelector('${row("customer")}').dataset.sessionCount`), "0", "The original Customer card cannot switch to the other customer's page");
    assert.equal(await read(`document.querySelector('${row("other")}').dataset.sessionCount`), "0", "A different saved site cannot borrow another site's binding");
    await shot("site-session-cards.png");
    await cdp.call("Emulation.setDeviceMetricsOverride", { width: 860, height: 740, deviceScaleFactor: 1, mobile: false });
    assert.equal(await read("document.documentElement.scrollWidth<=innerWidth"), true);
    await shot("site-session-cards-narrow.png");
    await click('[data-site-library-view="list"]');
    await wait("dom.siteLibraryGrid.classList.contains('is-list')");
    assert.equal(await read("document.documentElement.scrollWidth<=innerWidth"), true);
    await shot("site-session-list-narrow.png");
    await fs.writeFile(path.join(artifacts, "site-session-result.json"), JSON.stringify({ passed: true, executable,
      checks: ["precise counts", "multi-page picker", "live form preserved without reload", "incremental focus-safe status", "sleeping restore", "selection failure retry", "single direct return", "detached focus", "changed Customer exclusion", "narrow cards"] }, null, 2));
  } finally {
    clearTimeout(watchdog); pageCdp?.close(); cdp?.close(); if (!exited) child.kill();
    await Promise.race([exit, pause(5000)]); await fs.writeFile(path.join(artifacts, "site-session.log"), log);
  }
});
