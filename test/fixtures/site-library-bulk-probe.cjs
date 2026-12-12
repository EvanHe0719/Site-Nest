const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "../..");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function connectCdp(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Site bulk CDP connection timed out")), 6000);
    socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
    socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Site bulk CDP connection failed")); }, { once: true });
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
    if (response.error) request.reject(new Error(response.error.message)); else request.resolve(response.result);
  });
  socket.addEventListener("close", () => {
    for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error("Site bulk CDP closed")); }
    pending.clear();
  });
  return {
    call(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Site bulk CDP timeout: ${method}`)); }, 12000);
        pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
      });
    },
    on(method, listener) {
      if (!listeners.has(method)) listeners.set(method, new Set());
      listeners.get(method).add(listener); return () => listeners.get(method).delete(listener);
    },
    close() { socket.close(); },
  };
}

async function runSiteBulkProbe({ profile, phase, baseUrl }) {
  assert.ok(path.basename(profile).startsWith("qiye-site-bulk-"), "An isolated profile is required");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1", "Only fixture pages on loopback may be opened");
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const args = process.env.QIYE_TEST_PACKAGED_EXE ? [] : [projectRoot];
  args.push("--disable-features=CalculateNativeWinOcclusion", "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1");
  const childEnv = { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true",
    QIYE_CAPTURE_WIDTH: phase === "reopen" ? "1060" : "1480", QIYE_CAPTURE_HEIGHT: phase === "reopen" ? "760" : "920", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" };
  delete childEnv.QIYE_CAPTURE_PATH; delete childEnv.QIYE_CAPTURE_ROUTE;
  const child = spawn(executable, args, { cwd: projectRoot, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: childEnv });
  let stdout = "", stderr = "", exited = false, spawnError, cdp, completed = false;
  child.stdout.on("data", value => { stdout += value; }); child.stderr.on("data", value => { stderr += value; });
  child.once("error", error => { spawnError = error; });
  const exit = new Promise(resolve => child.once("exit", code => { exited = true; resolve(code); }));
  const artifactDir = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
  await fs.mkdir(artifactDir, { recursive: true });
  try {
    let target, debuggingHttp;
    const deadline = Date.now() + 18000;
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      assert.equal(exited, false, `Site bulk child exited before initialization\n${stderr}`);
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        const endpoint = new URL(match[1]);
        assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname), "CDP must be loopback only");
        debuggingHttp = `http://127.0.0.1:${endpoint.port}`;
        try {
          const targets = await (await fetch(`${debuggingHttp}/json/list`, { signal: AbortSignal.timeout(1000) })).json();
          target = targets.find(item => item.type === "page" && /renderer[\\/]index\.html(?:$|[?#])/.test(item.url));
          if (target) break;
        } catch { /* Wait for the isolated renderer. */ }
      }
      await pause(60);
    }
    assert.ok(target?.webSocketDebuggerUrl, `Missing site bulk renderer\n${stderr}`);
    cdp = await connectCdp(target.webSocketDebuggerUrl);
    const evaluate = async expression => {
      const result = await cdp.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description || "Site bulk renderer threw");
      return result.result?.value;
    };
    const wait = async (expression, label = expression) => {
      const until = Date.now() + 8500;
      while (Date.now() < until) { if (await evaluate(expression)) return; await pause(40); }
      throw new Error(`Site bulk wait timed out: ${label}`);
    };
    const settle = () => evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    const click = async selector => {
      const point = await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;el.scrollIntoView({block:'nearest',inline:'nearest'});const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,width:r.width,height:r.height};})()`);
      assert.ok(point?.width > 0 && point?.height > 0, `Visible interaction target: ${selector}`);
      const location = { x: point.x, y: point.y };
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...location });
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...location, button: "left", buttons: 1, clickCount: 1 });
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...location, button: "left", buttons: 0, clickCount: 1 });
      await settle();
    };
    const setValue = async (selector, value, event = "change") => {
      await evaluate(`(()=>{const node=document.querySelector(${JSON.stringify(selector)});node.value=${JSON.stringify(value)};node.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));return true;})()`);
      await settle();
    };
    const capture = async name => {
      await settle();
      const shot = await cdp.call("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      await fs.writeFile(path.join(artifactDir, `site-bulk-${phase}-${name}.png`), Buffer.from(shot.data, "base64"));
    };
    const selected = () => evaluate("[...document.querySelectorAll('[data-site-bulk-checkbox]:checked')].map(node=>node.dataset.siteBulkCheckbox).sort()");
    const idle = () => wait("document.getElementById('siteBulkToolbar').getAttribute('aria-busy')!=='true' && !document.getElementById('siteBulkManage').disabled", "bulk operation finishes");
    const assignment = (id, group) => wait(`appState.uiSettings.siteLibrary.assignments[${JSON.stringify(id)}]===${JSON.stringify(group)}`, `assignment ${id} -> ${group}`);
    const undo = async () => { await wait("!document.getElementById('siteLibraryUndo').hidden && !document.getElementById('siteLibraryUndoButton').disabled", "undo is available"); await click("#siteLibraryUndoButton"); await idle(); };
    const enter = async () => { await click("#siteBulkManage"); await wait("!document.getElementById('siteBulkToolbar').hidden"); };
    const cookieValue = async () => {
      const targets = await (await fetch(`${debuggingHttp}/json/list`, { signal: AbortSignal.timeout(1000) })).json();
      const page = targets.find(item => item.url === `${baseUrl}/b`);
      assert.ok(page?.webSocketDebuggerUrl, "Restored fixture site has a real page renderer");
      const session = await connectCdp(page.webSocketDebuggerUrl);
      try {
        const response = await session.call("Runtime.evaluate", { expression: "document.cookie", returnByValue: true });
        assert.ok(!response.exceptionDetails); return response.result?.value;
      } finally { session.close(); }
    };
    await wait("typeof appInitialization !== 'undefined'", "renderer initialization starts");
    await evaluate("appInitialization.then(()=>true)");
    await cdp.call("Page.enable"); await cdp.call("Page.bringToFront");
    const dialogs = []; const answers = []; const dialogErrors = [];
    cdp.on("Page.javascriptDialogOpening", dialog => {
      dialogs.push({ type: dialog.type, message: dialog.message });
      const accept = answers.length ? answers.shift() : false;
      void cdp.call("Page.handleJavaScriptDialog", { accept }).catch(error => dialogErrors.push(error.message));
    });
    await click('.primary-nav [data-route="sites"]');
    await wait("Boolean(document.getElementById('siteBulkManage'))", "bulk management entry mounted");
    assert.equal(await evaluate("typeof window.siteNest.batchEditSites==='function' && typeof window.siteNest.undoSiteEdit==='function' && typeof window.siteNest.getSiteEditUndo==='function'"), true, "The real preload exposes scoped site mutations");
    const profilesBefore = await evaluate("appState.browserProfiles");

    if (phase === "exercise") {
      await click('[data-library-site-id="b"] .site-card-open');
      await wait("browserSnapshot.title==='批量隔离 /b' && !browserSnapshot.loading", "open the fixture's original b page");
      assert.match(await cookieValue(), /site_bulk_fixture=retained/);
      await click('.primary-nav [data-route="sites"]');
      await enter();
      await click('[data-library-site-id="a"] .site-card-open');
      await click('[data-site-bulk-checkbox="b"]');
      assert.deepEqual(await selected(), ["a", "b"]);
      assert.match(await evaluate("document.getElementById('siteBulkStatus').textContent"), /已选 2 个站点/);
      assert.equal(await evaluate("browserSnapshot.tabs.filter(tab=>tab.siteId==='a').length"), 0, "A selected card does not open its webpage");
      assert.equal(await evaluate("[...document.querySelectorAll('#siteLibraryGrid .site-card-footer button,[data-open-site-group]')].every(node=>node.disabled)"), true, "Single-site and whole-group actions are disabled during selection");
      assert.equal(await evaluate("document.querySelector('[data-site-drag-handle=\"a\"]').draggable"), false);
      await capture("wide-selection");

      await setValue("#siteSearch", "隔离站点 a", "input");
      assert.deepEqual(await selected(), [], "Changing search clears the previous selection");
      await click('[data-site-bulk-checkbox="a"]');
      await setValue("#siteSearch", "隔离站点 b", "input");
      assert.deepEqual(await selected(), [], "A filtered-out selection cannot survive invisibly");
      await setValue("#siteSearch", "", "input");
      await setValue("#siteWorkspaceFilter", "all");
      assert.equal(await evaluate("document.querySelector('[data-site-bulk-checkbox=\"w\"]').disabled"), true, "All-space browsing never permits a work-space mutation from personal space");
      await click("#siteBulkSelectAll");
      assert.deepEqual(await selected(), ["a", "b", "built", "c"]);
      assert.equal(await evaluate("document.getElementById('siteBulkDelete').disabled"), true, "A mixed selection containing a built-in cannot be partially deleted");
      assert.match(await evaluate("document.getElementById('siteBulkHint').textContent"), /内置/);
      await click("#siteBulkClear"); await setValue("#siteWorkspaceFilter", "current");
      await click('[data-site-bulk-checkbox="a"]'); await click('[data-site-bulk-checkbox="b"]');
      await setValue("#siteBulkTargetGroup", "group-b"); await click("#siteBulkMove"); await idle();
      await assignment("a", "group-b"); await assignment("b", "group-b");
      assert.equal(await evaluate("appState.uiSettings.siteLibrary.assignments.w"), "group-a");
      await undo(); await assignment("a", "group-a"); await assignment("b", "group-a");
      await click("#siteBulkUnpin"); await idle();
      assert.equal(await evaluate("appState.sites.filter(site=>['a','b'].includes(site.id)).every(site=>site.pinned===false)"), true);
      await undo();
      assert.equal(await evaluate("appState.sites.filter(site=>['a','b'].includes(site.id)).every(site=>site.pinned===true)"), true);

      answers.push(false); await click("#siteBulkDelete"); await idle();
      assert.deepEqual(await selected(), ["a", "b"], "Cancelling deletion keeps the selection");
      assert.equal(await evaluate("appState.sites.some(site=>site.id==='a') && appState.sites.some(site=>site.id==='b')"), true);
      assert.match(dialogs.at(-1)?.message || "", /隔离站点 a/); assert.match(dialogs.at(-1)?.message || "", /隔离站点 b/);
      assert.match(dialogs.at(-1)?.message || "", /2/);
      answers.push(true); await click("#siteBulkDelete"); await idle();
      assert.equal(await evaluate("appState.sites.some(site=>['a','b'].includes(site.id))"), false);
      assert.equal(await evaluate("browserSnapshot.tabs.some(tab=>tab.siteId==='b')"), false, "Deleting b closes its open page");
      await undo();
      assert.equal(await evaluate("appState.sites.filter(site=>['a','b'].includes(site.id)).length"), 2);
      assert.deepEqual(await evaluate("appState.browserProfiles"), profilesBefore, "Deletion and undo do not delete or replace browsing identities");
      assert.deepEqual(await selected(), [], "Restored sites are not silently selected");

      await click('[data-site-bulk-checkbox="c"]');
      if (await evaluate("document.getElementById('sidebarToolsList').hidden")) await click("#sidebarToolsToggle");
      await click('#sidebarToolsList [data-route="home"]');
      await click('.primary-nav [data-route="sites"]');
      assert.equal(await evaluate("document.getElementById('siteBulkToolbar').hidden"), true, "Leaving sites exits selection mode");
      assert.equal(await evaluate("document.querySelector('[data-site-drag-handle=\"c\"]').draggable"), true, "Normal dragging returns after selection exits");
      await setValue('[data-library-site-id="c"] .site-library-move', "group-b"); await assignment("c", "group-b");
      await undo(); await assignment("c", "group-a");

      await enter(); await click('[data-site-bulk-checkbox="a"]');
      answers.push(true); await click("#siteBulkDelete"); await idle();
      assert.equal(await evaluate("appState.sites.some(site=>site.id==='a')"), false, "The last delete is intentionally kept for restart verification");
      await click("#siteBulkExit");
    } else {
      assert.ok(await evaluate("innerWidth<=1060"), "Restart uses a real narrow desktop window");
      assert.equal(await evaluate("appState.sites.some(site=>site.id==='a')"), false, "Un-undone deletion survives restart");
      assert.equal(await evaluate("appState.sites.some(site=>site.id==='b')"), true, "An undone deletion survives restart as a restored site");
      await assignment("b", "group-a"); await assignment("c", "group-a");
      await enter(); await click('[data-site-bulk-checkbox="b"]');
      assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"), true, "Narrow bulk controls do not create page overflow");
      for (const selector of ["#siteBulkTargetGroup", "#siteBulkDelete", '[data-site-bulk-checkbox="b"]']) {
        assert.ok(await evaluate(`(()=>{const rect=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return rect.width>0&&rect.left>=0&&rect.right<=innerWidth+1;})()`), `${selector} remains within the narrow viewport`);
      }
      await capture("narrow-selection");
      await click("#siteBulkExit");
    }
    await click('[data-library-site-id="b"] .site-card-open');
    await wait("browserSnapshot.title==='批量隔离 /b' && !browserSnapshot.loading", "restored b can reopen");
    const cookie = await cookieValue();
    assert.match(cookie, /site_bulk_fixture=retained/, "Fixture website login cookie survives delete, undo and restart");
    await click('.primary-nav [data-route="sites"]');
    assert.deepEqual(dialogErrors, []); assert.equal(answers.length, 0, "Every requested delete confirmation was actually shown");
    const result = {
      siteIds: await evaluate("appState.sites.map(site=>site.id).sort()"),
      assignments: await evaluate("appState.uiSettings.siteLibrary.assignments"),
      profiles: await evaluate("appState.browserProfiles"),
      tabs: await evaluate("browserSnapshot.tabs.map(tab=>({siteId:tab.siteId,browserProfileId:tab.browserProfileId}))"),
      cookiePresent: /site_bulk_fixture=retained/.test(cookie), dialogs,
    };
    assert.deepEqual(result.profiles, profilesBefore);
    await capture("final");
    await fs.writeFile(path.join(artifactDir, `site-bulk-${phase}.json`), JSON.stringify(result, null, 2));
    completed = true;
    return result;
  } catch (error) {
    if (cdp) {
      try { const shot = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifactDir, `site-bulk-${phase}-failure.png`), Buffer.from(shot.data, "base64")); }
      catch { /* Keep the original error if the child has exited. */ }
    }
    throw error;
  } finally {
    if (completed && cdp && !exited) {
      // Browser.close takes the normal Electron quit path, flushing Chromium's
      // persistent Cookie store. Killing a successful child tests crash loss,
      // rather than whether site deletion preserves its browsing identity.
      try { await cdp.call("Browser.close"); } catch { /* Successful quit can close CDP before the reply. */ }
      await Promise.race([exit, pause(4000)]);
    }
    cdp?.close(); if (!exited) child.kill();
    await Promise.race([exit, pause(5000).then(() => { throw new Error("Site bulk child did not exit"); })]);
    await fs.writeFile(path.join(artifactDir, `site-bulk-${phase}.log`), stdout + stderr);
  }
}

module.exports = { runSiteBulkProbe, connectCdp };
