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
const json = JSON.stringify;

async function probe({ profile, artifacts, phase, requests, expected }) {
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
      QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1200", QIYE_CAPTURE_HEIGHT: "800" },
  });
  let log = "", cdp, inspector, exited = false;
  child.stdout.on("data", data => { log += data; }); child.stderr.on("data", data => { log += data; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 65000);
  try {
    let target;
    for (let attempt = 0; attempt < 180; attempt++) {
      const endpoint = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      if (endpoint && log.includes("Debugger listening on")) {
        const targets = await (await fetch(`http://127.0.0.1:${new URL(endpoint).port}/json/list`)).json();
        target = targets.find(item => /renderer[\\/]index\.html/.test(item.url)); if (target) break;
      }
      await pause(70);
    }
    assert.ok(target, log); cdp = await connectCdp(target.webSocketDebuggerUrl);
    inspector = await connectCdp(log.match(/Debugger listening on (ws:\/\/[^\s]+)/)[1]);
    const read = async expression => {
      const response = await cdp.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!response.exceptionDetails, response.exceptionDetails?.exception?.description); return response.result?.value;
    };
    const wait = async expression => {
      for (let attempt = 0; attempt < 200; attempt++) { if (await read(expression)) return; await pause(40); }
      const state = await read("({route:currentRoute,active:browserSnapshot.activeTabId,loading:browserSnapshot.loading,tabs:browserSnapshot.tabs,focus:document.activeElement?.outerHTML,overlay:[...document.querySelectorAll('.modal-backdrop.is-open')].map(x=>x.id),clickProbe:window.sidebarClickProbe})");
      throw new Error(`Timed out: ${expression}; state=${json(state)}; requests=${json(requests)}`);
    };
    const click = async (selector, { refreshWhilePressed = false } = {}) => {
      const point = await read(`(()=>{const e=document.querySelector(${json(selector)});if(!e||!e.checkVisibility())return null;e.scrollIntoView({block:'nearest',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      assert.ok(point, selector);
      if (refreshWhilePressed) {
        await read(`(()=>{
          const button=document.querySelector(${json(selector)});
          window.sidebarPressedNode=button;
          window.sidebarClickProbe={key:button.dataset.sessionFocus,beforeConnected:button.isConnected,clicks:[]};
          window.sidebarClickRecorder=event=>sidebarClickProbe.clicks.push({key:event.target.closest?.('[data-session-focus]')?.dataset.sessionFocus||null,connected:event.target.isConnected});
          document.addEventListener('click',window.sidebarClickRecorder,true);return true;
        })()`);
      }
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
      if (refreshWhilePressed) {
        // Reproduce an ordinary browser status event between real mouse down/up.
        // This must not replace the pressed row or swallow its native click.
        await read(`(()=>{
          handleBrowserState({...browserSnapshot});
          const current=document.querySelector(${json(selector)});
          sidebarClickProbe.whilePressedConnected=sidebarPressedNode.isConnected;
          sidebarClickProbe.whilePressedSameNode=current===sidebarPressedNode;
          sidebarClickProbe.whilePressedFocus=document.activeElement?.dataset.sessionFocus;return true;
        })()`);
      }
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 });
      if (refreshWhilePressed) {
        const evidence = await read(`(()=>{
          document.removeEventListener('click',window.sidebarClickRecorder,true);
          sidebarClickProbe.afterReleaseConnected=sidebarPressedNode.isConnected;
          sidebarClickProbe.afterReleaseSameNode=document.querySelector(${json(selector)})===sidebarPressedNode;
          return sidebarClickProbe;
        })()`);
        await fs.writeFile(path.join(artifacts, `sidebar-order-click-${phase}.json`), json(evidence, null, 2));
      }
    };
    const sidebar = () => read("[...dom.currentSessionList.querySelectorAll('[data-session-id]')].map(e=>e.dataset.sessionId)");
    const top = () => read("[...dom.browserTabList.querySelectorAll('[data-browser-tab-id]')].map(e=>e.dataset.browserTabId)");
    await wait("typeof appInitialization!=='undefined'"); await read("appInitialization.then(()=>true)");
    await cdp.call("Page.bringToFront");
    if (phase === "exercise") {
      for (const id of ["a", "b", "c"]) {
        await read(`openSite(appState.sites.find(s=>s.id===${json(id)})).then(()=>true)`);
        await wait(`browserSnapshot.siteId===${json(id)}&&!browserSnapshot.loading`);
      }
      const ids = await read("Object.fromEntries(browserSnapshot.tabs.map(t=>[t.siteId,t.tabId]))");
      const original = [ids.a, ids.b, ids.c]; assert.deepEqual(await top(), original); assert.deepEqual(await sidebar(), original);
      const beforeRequests = requests.length;
      for (const id of [ids.a, ids.c, ids.b]) {
        await click(`[data-session-id="${id}"] .current-session-main`, { refreshWhilePressed: id === ids.a });
        await wait(`browserSnapshot.activeTabId===${json(id)}&&!browserSnapshot.loading`);
        if (id === ids.a) {
          assert.equal(await read('sidebarClickProbe.whilePressedConnected'), true, 'The pressed button remains connected through status refresh');
          assert.equal(await read('sidebarClickProbe.whilePressedSameNode'), true, 'Status refresh retains the actual pressed node');
          assert.equal(await read("sidebarClickProbe.clicks.filter(event=>event.key===sidebarClickProbe.key).length"), 1, "A browser status refresh during mouse down must deliver exactly one row click");
        }
        assert.deepEqual(await sidebar(), original, "Activating a page must not move its sidebar row");
        assert.deepEqual(await sidebar(), await top(), "Sidebar order follows the top tab strip");
        assert.equal(await read("allCurrentSessions()[0].tabId"), id, "Recent-page consumers still use recency");
        assert.equal(await read("document.activeElement.dataset.sessionFocus"), `open:${id}`, "Sidebar refresh preserves the selected control");
      }
      assert.equal(requests.length, beforeRequests, `Switching among existing pages must not reload them: ${json(requests)}`);
      const releaseChecks = [];
      for (const eventType of ['pointercancel', 'blur', 'dragstart']) {
        // Synthetic terminal events exercise cleanup without changing desktop
        // focus or starting an OS drag; pointerup above uses a real mouse click.
        const held = await read(`(()=>{
          const button=dom.currentSessionList.querySelector('.current-session-main');
          window.sidebarCleanupNode=button;
          button.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:73,button:0}));
          handleBrowserState({...browserSnapshot});
          const held=button.isConnected;
          if(${json(eventType)}==='pointercancel')window.dispatchEvent(new PointerEvent('pointercancel',{pointerId:73}));
          else if(${json(eventType)}==='blur')window.dispatchEvent(new Event('blur'));
          else button.dispatchEvent(new Event('dragstart',{bubbles:true}));
          return held;
        })()`);
        assert.equal(held, true, `${eventType}: retain the pressed node before cleanup`);
        await wait('!sidebarCleanupNode.isConnected&&currentSessionPointerId===null&&currentSessionReleaseTimer===null');
        assert.deepEqual(await sidebar(), original, `${eventType}: pending rendering is released without changing order`);
        releaseChecks.push(eventType);
      }
      const keyboardImmediate = await read(`(()=>{
        const button=dom.currentSessionList.querySelector('[data-session-focus="open:${ids.c}"]');
        button.focus();handleBrowserState({...browserSnapshot});
        return !button.isConnected&&document.activeElement.dataset.sessionFocus==='open:${ids.c}';
      })()`);
      assert.equal(keyboardImmediate, true, 'Without a pointer press, status rendering and keyboard focus restoration are immediate');
      for (const type of ['keyDown', 'keyUp']) await cdp.call('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined });
      await wait(`browserSnapshot.activeTabId===${json(ids.c)}&&!browserSnapshot.loading`);
      assert.deepEqual(await sidebar(), original, 'Keyboard activation preserves row order');
      assert.equal(requests.length, beforeRequests, 'Cleanup and keyboard activation do not reload live pages');
      await fs.writeFile(path.join(artifacts, 'sidebar-order-release.json'), json({ passed: true, releaseChecks, keyboardImmediate }, null, 2));
      await read(`window.siteNest.createTabGroup({workspaceId:'personal',name:'固定顺序示例',tabIds:${json([ids.a, ids.c])}}).then(r=>{commitTabOrganizationResult(r);return true;})`);
      await wait("browserSnapshot.tabGroups.length===1");
      await read(`window.siteNest.reorderBrowserTabs('personal',${json([ids.c, ids.a, ids.b])}).then(r=>{commitTabOrganizationResult(r);return true;})`);
      await wait(`dom.currentSessionList.querySelector('[data-session-id]')?.dataset.sessionId===${json(ids.c)}`);
      const ordered = [ids.c, ids.a, ids.b]; assert.deepEqual(await sidebar(), ordered); assert.deepEqual(await top(), ordered);
      await click(`[data-session-id="${ids.a}"] .current-session-main`);
      await wait(`browserSnapshot.activeTabId===${json(ids.a)}`); assert.deepEqual(await sidebar(), ordered);
      const group = await read("browserSnapshot.tabGroups[0].id");
      await click(`[data-tab-group-id="${group}"] .current-session-group-label`);
      await wait("dom.currentSessionList.querySelectorAll('[data-session-id]').length===1");
      await click(`[data-tab-group-id="${group}"] .current-session-group-label`);
      await wait("dom.currentSessionList.querySelectorAll('[data-session-id]').length===3");
      assert.deepEqual(await sidebar(), ordered); assert.deepEqual(await sidebar(), await top());
      expected = ordered;
    } else {
      await wait("dom.currentSessionList.querySelectorAll('[data-session-id]').length===3");
      assert.deepEqual(await sidebar(), expected, "Explicit order survives a normal restart");
      await click(`[data-session-id="${expected[2]}"] .current-session-main`, { refreshWhilePressed: true });
      await wait(`browserSnapshot.activeTabId===${json(expected[2])}&&!browserSnapshot.loading`);
      assert.equal(await read('sidebarClickProbe.whilePressedSameNode'), true);
      assert.equal(await read("sidebarClickProbe.clicks.filter(event=>event.key===sidebarClickProbe.key).length"), 1, 'A restored suspended page receives exactly one native click');
      assert.deepEqual(await sidebar(), expected); assert.deepEqual(await top(), expected);
      await click(`[data-session-focus="close:${expected[1]}"]`);
      await wait("dom.currentSessionList.querySelectorAll('[data-session-id]').length===2");
      assert.deepEqual(await sidebar(), [expected[0], expected[2]], "Closing a page preserves neighboring order");
      await read("navigateTo('sites');true");
    }
    await pause(150);
    const screenshot = await cdp.call("Page.captureScreenshot", { format: "png" });
    await fs.writeFile(path.join(artifacts, `sidebar-order-${phase}.png`), Buffer.from(screenshot.data, "base64"));
    await fs.writeFile(path.join(artifacts, `sidebar-order-${phase}.json`), json({ passed: true, executable, phase, expected, checks: ["activation stable", "top strip agrees", "explicit reorder", "group collapse", "restart", "close neighbors"] }, null, 2));
    await inspector.call("Runtime.evaluate", { expression: "setImmediate(()=>process.mainModule.require('electron').app.quit());true" });
    inspector.close(); inspector = null;
    await Promise.race([exit, pause(6000)]); assert.ok(exited, "Normal exit flushes tab organization");
    return expected;
  } finally {
    clearTimeout(watchdog); cdp?.close(); inspector?.close(); if (!exited) child.kill();
    await Promise.race([exit, pause(5000)]); await fs.writeFile(path.join(artifacts, `sidebar-order-${phase}.log`), log);
  }
}

test("sidebar page positions follow tab order across selection, grouping, restart and close", { timeout: 140000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-sidebar-order-"));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-sidebar-order-")); assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile; await fs.mkdir(artifacts, { recursive: true });
  const requests = [], server = http.createServer((req, res) => {
    if (req.url === "/favicon.ico") { res.writeHead(204); res.end(); return; }
    requests.push(req.url); res.writeHead(200, { "content-type": "text/html;charset=utf-8", "cache-control": "no-store" });
    res.end(`<!doctype html><title>顺序测试 ${req.url}</title><h1>隔离页签顺序验证</h1><textarea aria-label="示例输入"></textarea>`);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const state = createInitialState({ defaultSites: [] }), now = new Date().toISOString(); state.uiSettings.sessionVisibility = "workspace";
  // Keep all three pages live while testing order; the default one-page warm
  // pool intentionally suspends older background pages and is tested separately.
  state.uiSettings.browserMemory = { mode: "performance", inactiveMinutes: 15 };
  state.sites = ["a", "b", "c"].map((id, order) => ({ id, name: `顺序示例 ${id}`, url: `http://127.0.0.1:${server.address().port}/${id}`, workspaceId: "personal", browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", order, createdAt: now, updatedAt: now }));
  await fs.writeFile(path.join(profile, "site-nest-data.json"), json(state));
  const expected = await probe({ profile, artifacts, phase: "exercise", requests });
  await probe({ profile, artifacts, phase: "reopen", requests, expected });
});
