const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createInitialState } = require("../../electron/state-model.cjs");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const root = path.resolve(__dirname, "../..");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test("site moves reveal their destination and preserve keyboard continuity without taking newer user focus", { timeout: 65000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-site-focus-"));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-site-focus-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const state = createInitialState({ defaultSites: [] });
  const now = new Date().toISOString();
  state.sites = ["a", "b", "c", ...Array.from({ length: 18 }, (_, i) => `filler-${i}`)].map((id, order) => ({
    id, name: `隔离站点 ${id}`, url: `http://127.0.0.1:9/${id}`, shortName: id.slice(0, 2),
    workspaceId: "personal", pinned: true, order, browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", color: "#278876", createdAt: now, updatedAt: now,
  }));
  state.uiSettings.siteLibrary = { groups: [{ id: "g-a", name: "日常" }, { id: "g-b", name: "归档" }],
    assignments: Object.fromEntries(state.sites.map(site => [site.id, site.id === "c" ? "g-b" : "g-a"])), collapsed: ["g-b"], view: "grid" };
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
      QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1240", QIYE_CAPTURE_HEIGHT: "850" },
  });
  let log = "", cdp, exited = false;
  child.stdout.on("data", chunk => { log += chunk; }); child.stderr.on("data", chunk => { log += chunk; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 58000);
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
  await fs.mkdir(artifacts, { recursive: true });
  try {
    let target;
    for (let attempt = 0; attempt < 160; attempt++) {
      const socket = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      if (socket) {
        const targets = await (await fetch(`http://127.0.0.1:${new URL(socket).port}/json/list`)).json();
        target = targets.find(item => /renderer[\\/]index\.html/.test(item.url)); if (target) break;
      }
      await pause(80);
    }
    assert.ok(target, log); cdp = await connectCdp(target.webSocketDebuggerUrl);
    const read = async expression => {
      const result = await cdp.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value;
    };
    const wait = async expression => {
      for (let attempt = 0; attempt < 160; attempt++) { if (await read(expression)) return; await pause(40); }
      throw new Error(`Timed out: ${expression}`);
    };
    const click = async selector => {
      const point = await read(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el||el.disabled||!el.checkVisibility())return null;el.scrollIntoView({block:'nearest',behavior:'instant'});const r=el.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};})()`);
      assert.ok(point, selector);
      for (const type of ["mousePressed", "mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
    };
    const key = async (key, code) => {
      for (const type of ["keyDown", "keyUp"]) await cdp.call("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code });
    };
    const focus = () => read("document.activeElement.dataset.siteLibraryFocus || document.activeElement.id || document.activeElement.tagName");
    const select = async (siteId, direction) => {
      await read(`document.querySelector('[data-site-library-focus="move:${siteId}"]').focus();true`);
      await key(direction, direction === "ArrowDown" ? 40 : 38);
    };
    await wait("typeof appInitialization !== 'undefined'"); await read("appInitialization.then(()=>true)");
    await read("navigateTo('sites');true"); await cdp.call("Page.bringToFront");
    await select("a", "ArrowDown");
    await wait("appState.uiSettings.siteLibrary.assignments.a==='g-b' && !document.querySelector('[data-site-library-focus=" + JSON.stringify("move:a") + "]').disabled");
    assert.equal(await focus(), "move:a");
    assert.equal(await read("document.querySelector('[data-library-site-id=\"a\"]').checkVisibility()"), true);
    assert.equal(await read("document.querySelector('[data-library-site-id=\"a\"]').classList.contains('is-site-move-revealed')"), true);
    await read("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    const movedBounds = await read("(()=>{const r=document.querySelector('[data-library-site-id=\"a\"]').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:innerHeight,scroll:document.querySelector('#sitesPage .page-scroll').scrollTop};})()");
    assert.ok(movedBounds.bottom <= movedBounds.height + 1 && movedBounds.top >= 0, `The moved card is actually scrolled into view: ${JSON.stringify(movedBounds)}`);
    assert.equal(await read("selectedSiteLibraryGroup"), "all");
    const shot = await cdp.call("Page.captureScreenshot", { format: "png" });
    await fs.writeFile(path.join(artifacts, "site-focus-moved.png"), Buffer.from(shot.data, "base64"));

    await click('[data-site-library-focus="heading:g-b"]');
    await wait("document.querySelector('[data-site-library-focus=\"heading:g-b\"]').getAttribute('aria-expanded')==='false'");
    assert.equal(await focus(), "heading:g-b");
    await click('[data-site-library-focus="heading:g-b"]');
    await wait("!appState.uiSettings.siteLibrary.collapsed.includes('g-b')");
    assert.equal(await focus(), "heading:g-b");
    await read("document.querySelector('[data-site-library-focus=\"edit:a\"]').focus();true");
    const scrollTop = await read("document.querySelector('#sitesPage .page-scroll').scrollTop");
    await read("renderSiteLibrary();true"); assert.equal(await focus(), "edit:a");
    assert.equal(await read("document.querySelector('#sitesPage .page-scroll').scrollTop"), scrollTop);

    await click('[data-site-library-focus="filter:g-a"]');
    assert.equal(await focus(), "filter:g-a");
    await select("b", "ArrowDown");
    await wait("appState.uiSettings.siteLibrary.assignments.b==='g-b'");
    assert.equal(await focus(), "move:b"); assert.equal(await read("selectedSiteLibraryGroup"), "g-b");

    // Delay the same production operation to test a user focusing another field before persistence completes.
    await read("window.originalSiteOrganize=organizeSiteLibrary;organizeSiteLibrary=async(...args)=>{await new Promise(r=>setTimeout(r,450));return window.originalSiteOrganize(...args);};true");
    await select("c", "ArrowUp"); await click("#siteSearch");
    await wait("appState.uiSettings.siteLibrary.assignments.c==='g-a'");
    assert.equal(await focus(), "siteSearch", "A completed asynchronous move cannot steal a newer user focus");
    assert.equal(await read("selectedSiteLibraryGroup"), "g-b", "A background completion does not change the user's active group filter");
    await read("organizeSiteLibrary=window.originalSiteOrganize;true");
    await click("#siteLibraryUndoButton"); await wait("appState.uiSettings.siteLibrary.assignments.c==='g-b'");
    assert.equal(await read("document.querySelector('[data-library-site-id=\"c\"]').checkVisibility()"), true);

    await click("#siteBulkManage"); await click('[data-site-bulk-checkbox="a"]');
    await read("renderSiteLibrary();true");
    assert.equal(await read("document.activeElement.dataset.siteBulkCheckbox"), "a");
    assert.equal(await read("document.activeElement.checked"), true);
    await click("#siteBulkExit");

    await read("organizeSiteLibrary=async()=>{throw new Error('隔离失败示例');};true");
    await select("a", "ArrowUp");
    await wait("!document.querySelector('[data-site-library-focus=\"move:a\"]').disabled");
    assert.equal(await focus(), "move:a");
    assert.equal(await read("document.querySelector('[data-site-library-focus=\"move:a\"]').value"), "g-b");
    await read("organizeSiteLibrary=window.originalSiteOrganize;true");
    await click('[data-site-library-focus="filter:all"]');
    await click("#siteSearch");
    await read("document.getElementById('siteSearch').value='日常';document.getElementById('siteSearch').dispatchEvent(new Event('input',{bubbles:true}));true");
    await select("filler-0", "ArrowDown");
    await wait("appState.uiSettings.siteLibrary.assignments['filler-0']==='g-b'");
    assert.equal(await read("document.getElementById('siteSearch').value"), "日常", "An excluded move does not silently clear the user's query");
    assert.equal(await read("Boolean(document.querySelector('[data-library-site-id=\"filler-0\"]'))"), false);
    await wait("document.querySelector('[data-toast-key=\"site-move-filtered\"]')?.textContent.includes('当前筛选未显示它')");
    assert.equal(await focus(), "heading:g-a", "A hidden moved card falls back to the visible originating group heading");
    await click('[data-toast-key="site-move-filtered"] .toast-action');
    await wait("document.activeElement.dataset.siteLibraryFocus==='open:filler-0'");
    assert.equal(await read("document.getElementById('siteSearch').value"), "");
    assert.equal(await read("document.getElementById('siteFilter').value"), "all");
    assert.equal(await read("document.querySelector('[data-library-site-id=\"filler-0\"]').checkVisibility()"), true);
    assert.equal(await read("document.querySelector('[data-library-site-id=\"filler-0\"]').classList.contains('is-site-move-revealed')"), true);
    assert.equal(await read("browserSnapshot.hasOpenPage"), false, "Focus checks never load any customer or remote webpage");
    await fs.writeFile(path.join(artifacts, "site-focus-result.json"), JSON.stringify({ passed: true, executable, checks: ["native select move", "destination visibility and highlight", "group collapse", "rerender scroll", "group filter follow", "newer focus respected", "undo", "bulk checkbox", "failure retry focus", "filtered move notice and explicit reveal"] }, null, 2));
  } finally {
    clearTimeout(watchdog); cdp?.close(); if (!exited) child.kill();
    await Promise.race([exit, pause(5000)]); await fs.writeFile(path.join(artifacts, "site-focus.log"), log);
  }
});
