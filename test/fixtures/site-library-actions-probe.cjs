const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "../..");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function connectCdp(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Site action CDP connection timed out")), 6000);
    socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
    socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Site action CDP connection failed")); }, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  const listeners = new Map();
  socket.addEventListener("message", event => {
    const response = JSON.parse(String(event.data));
    if (response.method) for (const listener of listeners.get(response.method) || []) listener(response.params);
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id); clearTimeout(request.timer);
    if (response.error) request.reject(new Error(response.error.message));
    else request.resolve(response.result);
  });
  socket.addEventListener("close", () => {
    for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error("Site action CDP closed")); }
    pending.clear();
  });
  return {
    call(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Site action CDP timeout: ${method}`)); }, 12000);
        pending.set(id, { resolve, reject, timer });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, listener) {
      if (!listeners.has(method)) listeners.set(method, new Set());
      listeners.get(method).add(listener);
      return () => listeners.get(method).delete(listener);
    },
    close() { socket.close(); },
  };
}

async function runSiteLibraryProbe({ profile, phase }) {
  assert.ok(path.basename(profile).startsWith("qiye-site-actions-"), "An isolated profile is required");
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const args = process.env.QIYE_TEST_PACKAGED_EXE ? [] : [projectRoot];
  args.push("--disable-features=CalculateNativeWinOcclusion", "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1");
  const childEnv = { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true",
    QIYE_CAPTURE_WIDTH: phase === "reopen" ? "1060" : "1480", QIYE_CAPTURE_HEIGHT: phase === "reopen" ? "700" : "920", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" };
  delete childEnv.QIYE_CAPTURE_PATH; delete childEnv.QIYE_CAPTURE_ROUTE;
  const child = spawn(executable, args, { cwd: projectRoot, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: childEnv });
  let stdout = "", stderr = "", exited = false, spawnError, cdp;
  child.stdout.on("data", value => { stdout += value; }); child.stderr.on("data", value => { stderr += value; });
  child.once("error", error => { spawnError = error; });
  const exit = new Promise(resolve => child.once("exit", code => { exited = true; resolve(code); }));
  const artifactDir = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
  await fs.mkdir(artifactDir, { recursive: true });
  try {
    let target, debuggingHttp;
    const deadline = Date.now() + 16000;
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      assert.equal(exited, false, `Site action child exited before initialization\n${stderr}`);
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        const endpoint = new URL(match[1]);
        assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname), "CDP must be loopback only");
        debuggingHttp = `http://127.0.0.1:${endpoint.port}`;
        try {
          const targets = await (await fetch(`${debuggingHttp}/json/list`, { signal: AbortSignal.timeout(1000) })).json();
          target = targets.find(item => item.type === "page" && /renderer[\\/]index\.html(?:$|[?#])/.test(item.url));
          if (target) break;
        } catch { /* Wait for the isolated renderer to appear. */ }
      }
      await pause(60);
    }
    assert.ok(target?.webSocketDebuggerUrl, `Missing site action renderer\n${stderr}`);
    cdp = await connectCdp(target.webSocketDebuggerUrl);
    const evaluate = async expression => {
      const result = await cdp.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description || "Site action renderer threw");
      return result.result?.value;
    };
    const wait = async (expression, label = expression) => {
      const until = Date.now() + 7000;
      while (Date.now() < until) { if (await evaluate(expression)) return; await pause(40); }
      throw new Error(`Site action wait timed out: ${label}`);
    };
    await wait("typeof appInitialization !== 'undefined'", "renderer initialization starts");
    await evaluate("appInitialization.then(()=>true)");
    await cdp.call("Page.bringToFront");
    const settle = () => evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    const point = async (selector, xRatio = 0.5, yRatio = 0.5) => {
      const value = await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;el.scrollIntoView({block:'nearest',inline:'nearest'});const r=el.getBoundingClientRect();return {x:r.left+r.width*${xRatio},y:r.top+r.height*${yRatio},width:r.width,height:r.height};})()`);
      assert.ok(value?.width > 0 && value?.height > 0, `Visible interaction target: ${selector}`);
      return { x: value.x, y: value.y };
    };
    const click = async selector => {
      const location = await point(selector);
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...location });
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...location, button: "left", buttons: 1, clickCount: 1 });
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...location, button: "left", buttons: 0, clickCount: 1 });
      await settle();
    };
    const drag = async (siteId, targetSelector, xRatio = 0.5, yRatio = 0.5) => {
      const destination = await point(targetSelector, xRatio, yRatio);
      const origin = await point(`[data-site-drag-handle="${siteId}"]`);
      let dragData;
      const off = cdp.on("Input.dragIntercepted", event => { dragData = event.data; });
      await cdp.call("Input.setInterceptDrags", { enabled: true });
      try {
        await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...origin });
        await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...origin, button: "left", buttons: 1, clickCount: 1 });
        await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: origin.x + 8, y: origin.y + 3, button: "left", buttons: 1 });
        await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...destination, button: "left", buttons: 1 });
        const until = Date.now() + 3000;
        while (!dragData && Date.now() < until) await pause(25);
        assert.ok(dragData?.items?.length, "The real drag handle supplies Chromium drag data");
        for (const type of ["dragEnter", "dragOver", "drop"]) {
          await cdp.call("Input.dispatchDragEvent", { type, ...destination, data: dragData });
        }
        await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...destination, button: "left", buttons: 0, clickCount: 1 });
        await settle();
      } finally { off(); await cdp.call("Input.setInterceptDrags", { enabled: false }); }
    };
    const ids = groupId => evaluate(`[...document.querySelectorAll('[data-site-drop-group="${groupId}"] [data-library-site-id]')].map(el=>el.dataset.librarySiteId)`);
    const waitIds = (groupId, expected) => wait(`JSON.stringify([...document.querySelectorAll('[data-site-drop-group="${groupId}"] [data-library-site-id]')].map(el=>el.dataset.librarySiteId))===${JSON.stringify(JSON.stringify(expected))}`, `group ${groupId} order ${expected}`);
    const capture = async name => {
      const shot = await cdp.call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      await fs.writeFile(path.join(artifactDir, `site-actions-${phase}-${name}.png`), Buffer.from(shot.data, "base64"));
    };
    const pageValue = async expression => {
      const targets = await (await fetch(`${debuggingHttp}/json/list`, { signal: AbortSignal.timeout(1000) })).json();
      const page = targets.find(item => { try { const url = new URL(item.url); return url.hostname === "127.0.0.1" && url.pathname === "/c"; } catch { return false; } });
      assert.ok(page?.webSocketDebuggerUrl, "First group member has its own isolated renderer");
      const session = await connectCdp(page.webSocketDebuggerUrl);
      try {
        const response = await session.call("Runtime.evaluate", { expression, returnByValue: true });
        assert.ok(!response.exceptionDetails); return response.result?.value;
      } finally { session.close(); }
    };
    await click('.primary-nav [data-route="sites"]');
    if (phase === "exercise") {
      await waitIds("group-a", ["a", "b", "c", "u"]);
      assert.equal(await evaluate("document.querySelectorAll('#siteLibraryGrid article[draggable=\"true\"]').length"), 0, "Only dedicated handles are draggable, preserving card text selection");
      await drag("c", '[data-library-site-id="a"]', 0.08, 0.35);
      await waitIds("group-a", ["c", "a", "b", "u"]);
      await click('[data-site-library-view="list"]');
      await drag("c", '[data-library-site-id="a"]', 0.3, 0.85);
      await waitIds("group-a", ["a", "c", "b", "u"]);
      await drag("c", '[data-library-site-id="a"]', 0.3, 0.15);
      await waitIds("group-a", ["c", "a", "b", "u"]);
      await drag("b", '[data-site-library-group="group-b"]');
      await waitIds("group-a", ["c", "a", "u"]); await waitIds("group-b", ["b"]);
      await click('[data-site-library-view="grid"]');
      assert.equal(await evaluate("appState.sites.find(site=>site.id==='b').pinned"), true);
      assert.equal(await evaluate("appState.sites.find(site=>site.id==='b').workspaceId"), "personal");
      await capture("dragged-groups");
      await evaluate("document.getElementById('siteSearch').value='隔离站点 c';document.getElementById('siteSearch').dispatchEvent(new Event('input',{bubbles:true}));true");
      await waitIds("group-a", ["c"]);
      await click('[data-open-site-group="group-a"]');
      await wait("browserSnapshot.tabs.length===3 && browserSnapshot.title==='站点操作 /c' && !browserSnapshot.loading", "group first page opens");
      const initial = await evaluate("browserSnapshot.tabs.map(tab=>({tabId:tab.tabId,siteId:tab.siteId,webContentsId:tab.webContentsId}))");
      await fs.writeFile(path.join(artifactDir, "site-actions-first-group.json"), JSON.stringify({ tabs: initial, resources: await evaluate("window.siteNest.getBrowserResources()") }, null, 2));
      assert.equal(initial.filter(tab => tab.webContentsId !== null).length, 1, "Only the group's first page owns a webContents");
      assert.deepEqual(initial.map(tab => tab.siteId).sort(), ["a", "c", "u"], "Group opening ignores the search filter and excludes other workspaces");
      await pageValue("document.getElementById('draft').value='重复打开应保留的网页草稿';window.groupReuseSentinel='live-page-retained';true");
      await click('.primary-nav [data-route="sites"]');
      await click('[data-open-site-group="group-a"]');
      await wait("browserSnapshot.tabs.length===3 && browserSnapshot.title==='站点操作 /c' && !browserSnapshot.loading", "reopening reuses first page");
      const reused = await evaluate("browserSnapshot.tabs.map(tab=>({tabId:tab.tabId,siteId:tab.siteId,webContentsId:tab.webContentsId}))");
      assert.deepEqual(reused, initial, "Repeated group opening preserves tab identity and loaded-page identity");
      assert.deepEqual(await pageValue("({draft:document.getElementById('draft').value,sentinel:window.groupReuseSentinel})"),
        { draft: "重复打开应保留的网页草稿", sentinel: "live-page-retained" }, "Reopening the group keeps unsent page input and JavaScript state");
      const deferred = initial.find(tab => tab.siteId === "a");
      await click(`[data-browser-tab-id="${deferred.tabId}"] [data-tab-action="select"]`);
      await wait("browserSnapshot.title==='站点操作 /a' && !browserSnapshot.loading", "selecting one deferred member loads it");
      assert.equal(await evaluate("browserSnapshot.tabs.filter(tab=>tab.webContentsId!==null).length"), 2);
      assert.equal(await evaluate("browserSnapshot.tabs.find(tab=>tab.siteId==='u').webContentsId"), null);
      await capture("group-tabs");
      await click('.primary-nav [data-route="sites"]');
      await evaluate("document.getElementById('siteSearch').value='';document.getElementById('siteSearch').dispatchEvent(new Event('input',{bubbles:true}));true");
    }
    await waitIds("group-a", ["c", "a", "u"]); await waitIds("group-b", ["b"]);
    const result = {
      groupA: await ids("group-a"), groupB: await ids("group-b"),
      pinned: await evaluate("Object.fromEntries(appState.sites.map(site=>[site.id,site.pinned]))"),
      workAssignment: await evaluate("appState.uiSettings.siteLibrary.assignments.w"),
      tabs: await evaluate("browserSnapshot.tabs.map(tab=>({tabId:tab.tabId,siteId:tab.siteId,webContentsId:tab.webContentsId}))"),
    };
    await capture("final");
    if (phase === "reopen") {
      assert.ok(await evaluate("innerWidth<=1060"), "Restart uses a real narrow desktop window");
      assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"), true, "Narrow site controls do not create page overflow");
      for (const selector of ['[data-open-site-group="group-a"]', '[data-site-drag-handle="c"]']) {
        assert.ok(await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1;})()`), `${selector} remains usable in a narrow window`);
      }
      await capture("narrow");
    }
    await fs.writeFile(path.join(artifactDir, `site-actions-${phase}.json`), JSON.stringify(result, null, 2));
    return result;
  } catch (error) {
    if (cdp) {
      try { const shot = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifactDir, `site-actions-${phase}-failure.png`), Buffer.from(shot.data, "base64")); }
      catch { /* Preserve the original failure if the child has exited. */ }
    }
    throw error;
  } finally {
    cdp?.close();
    if (!exited) child.kill();
    await Promise.race([exit, pause(5000).then(() => { throw new Error("Site action child did not exit"); })]);
    await fs.writeFile(path.join(artifactDir, `site-actions-${phase}.log`), stdout + stderr);
  }
}

module.exports = { runSiteLibraryProbe };
