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

test("group saves lock their editor and retain failures; search folding stays local to the query", { timeout: 65000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-group-interactions-"));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-group-interactions-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const state = createInitialState({ defaultSites: [] });
  const now = new Date().toISOString();
  state.sites = ["a", "b"].map((id, order) => ({
    id, name: `匹配站点 ${id}`, url: `http://127.0.0.1:9/${id}`, shortName: id,
    workspaceId: "personal", pinned: true, order, browserProfileId: "default", siteKind: "normal", openMode: "internal",
    source: "custom", color: "#278876", createdAt: now, updatedAt: now,
  }));
  state.uiSettings.siteLibrary = {
    groups: [{ id: "group-a", name: "默认展开" }, { id: "group-b", name: "默认折叠" }],
    assignments: { a: "group-a", b: "group-b" }, collapsed: ["group-b"], view: "grid",
  };
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1240", QIYE_CAPTURE_HEIGHT: "850" },
  });
  let log = "", cdp, exited = false;
  child.stdout.on("data", chunk => { log += chunk; }); child.stderr.on("data", chunk => { log += chunk; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 58000);
  try {
    let target;
    for (let i = 0; i < 200; i++) {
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
      for (let i = 0; i < 180; i++) { if (await read(expression)) return; await pause(40); }
      throw new Error(`Timed out: ${expression}`);
    };
    const click = async selector => {
      const point = await read(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'nearest',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
      assert.ok(point, selector);
      for (const type of ["mousePressed", "mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
    };
    const fill = async (id, value) => read(`(()=>{const e=document.getElementById(${JSON.stringify(id)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
    const expanded = group => read(`document.querySelector('[data-site-library-focus="heading:${group}"]').getAttribute('aria-expanded')==='true'`);
    const screenshot = async name => {
      const shot = await cdp.call("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(path.join(artifacts, name), Buffer.from(shot.data, "base64"));
    };
    await wait("typeof appInitialization !== 'undefined'"); await read("appInitialization.then(()=>true)");
    await read("navigateTo('sites');true"); await cdp.call("Page.bringToFront");
    // The gate delays this isolated renderer's normal operation. Successful
    // requests still use the production IPC; failures occur before any write.
    await read(`window.groupInteractionProbe={calls:[],release:null};window.originalGroupOrganize=organizeSiteLibrary;organizeSiteLibrary=async(...args)=>{const p=window.groupInteractionProbe;p.calls.push(args[0]);if(['create','rename'].includes(args[0].action)){const fail=await new Promise(resolve=>{p.release=resolve;});p.release=null;if(fail)throw new Error('ENOSPC C:\\\\private\\\\groups.sqlite token=do-not-display');}return window.originalGroupOrganize(...args);};true`);
    await click("#createSiteLibraryGroup");
    await fill("siteLibraryGroupName", "隔离新增分组");
    await click('#siteLibraryGroupForm [type="submit"]');
    await wait("document.getElementById('siteLibraryGroupModal').getAttribute('aria-busy')==='true'");
    assert.equal(await read("document.getElementById('siteLibraryGroupName').inert"), true);
    assert.equal(await read("document.querySelector('#siteLibraryGroupForm [data-close-modal]').disabled"), true);
    await read("document.getElementById('siteLibraryGroupForm').dispatchEvent(new SubmitEvent('submit',{bubbles:true,cancelable:true}));true");
    await read("window.QiyeModals.requestClose(document.getElementById('siteLibraryGroupModal')).then(()=>true)");
    assert.equal(await read("document.getElementById('siteLibraryGroupModal').classList.contains('is-open')"), true);
    assert.equal(await read("Boolean(document.querySelector('#siteLibraryGroupModal .modal-close-guard'))"), false);
    assert.equal(await read("openSiteLibraryGroupEditor({id:'group-b',name:'不能覆盖正在保存的输入'})"), false);
    assert.equal(await read("document.getElementById('siteLibraryGroupName').value"), "隔离新增分组");
    assert.equal(await read("window.groupInteractionProbe.calls.length"), 1);
    await read("window.groupInteractionProbe.release(true);true");
    await wait("document.querySelector('#siteLibraryGroupModal .form-save-status').dataset.state==='error'");
    assert.equal(await read("document.getElementById('siteLibraryGroupName').value"), "隔离新增分组");
    assert.equal(await read("document.getElementById('siteLibraryGroupName').inert"), false);
    const failureText = await read("document.querySelector('#siteLibraryGroupModal .form-save-status').textContent");
    assert.match(failureText, /空间不足/); assert.doesNotMatch(failureText, /private|token|ENOSPC/);
    assert.equal(await read("appState.uiSettings.siteLibrary.groups.length"), 2);
    await screenshot("group-retained-failure.png");
    await click('#siteLibraryGroupForm [type="submit"]');
    await wait("typeof window.groupInteractionProbe.release==='function'");
    await read("window.groupInteractionProbe.release(false);true");
    await wait("!document.getElementById('siteLibraryGroupModal').classList.contains('is-open')");
    assert.equal(await read("appState.uiSettings.siteLibrary.groups.filter(g=>g.name==='隔离新增分组').length"), 1);
    assert.equal(await read("window.groupInteractionProbe.calls.length"), 2, "retry performs one additional explicit save");
    await read("openSiteLibraryGroupEditor(appState.uiSettings.siteLibrary.groups.find(g=>g.name==='隔离新增分组'));true");
    assert.equal(await read("document.querySelector('#siteLibraryGroupModal .form-save-status').dataset.state"), "clean");
    assert.equal(await read("document.querySelector('#siteLibraryGroupForm [type=submit]').textContent"), "保存");
    await fill("siteLibraryGroupName", "隔离更名分组");
    await click('#siteLibraryGroupForm [data-close-modal]');
    await wait("Boolean(document.querySelector('#siteLibraryGroupModal .modal-close-guard'))");
    await click('#siteLibraryGroupModal [data-modal-continue]');
    await click('#siteLibraryGroupForm [type="submit"]');
    await wait("typeof window.groupInteractionProbe.release==='function'");
    await read("window.groupInteractionProbe.release(false);true");
    await wait("!document.getElementById('siteLibraryGroupModal').classList.contains('is-open')");
    assert.equal(await read("appState.uiSettings.siteLibrary.groups.some(g=>g.name==='隔离更名分组')"), true);
    assert.equal(await expanded("group-a"), true); assert.equal(await expanded("group-b"), false);
    const beforeSearch = await read("window.groupInteractionProbe.calls.length");
    await fill("siteSearch", "匹配");
    assert.equal(await expanded("group-a"), true); assert.equal(await expanded("group-b"), true);
    await click('[data-site-library-focus="heading:group-a"]');
    assert.equal(await expanded("group-a"), false);
    assert.equal(await read("document.querySelector('[data-library-site-id=a]').checkVisibility()"), false);
    await read("renderSiteLibrary();true");
    assert.equal(await expanded("group-a"), false, "background rendering preserves the search fold");
    await click('[data-site-library-focus="heading:group-a"]');
    assert.equal(await expanded("group-a"), true);
    await click('[data-site-library-focus="heading:group-b"]');
    assert.equal(await expanded("group-b"), false);
    await fill("siteSearch", "匹配站点");
    assert.equal(await expanded("group-b"), true, "changing keywords expands matching groups again");
    await click('[data-site-library-focus="heading:group-a"]');
    await fill("siteSearch", "");
    assert.equal(await expanded("group-a"), true); assert.equal(await expanded("group-b"), false);
    assert.deepEqual(await read("appState.uiSettings.siteLibrary.collapsed"), ["group-b"]);
    assert.equal(await read("window.groupInteractionProbe.calls.length"), beforeSearch, "search folding does not persist unwanted preferences");
    assert.equal(await read("browserSnapshot.hasOpenPage"), false);
    await screenshot("group-search-restored.png");
    await fs.writeFile(path.join(artifacts, "group-interactions-result.json"), JSON.stringify({ passed: true, executable,
      checks: ["busy fields and close guard", "duplicate submit", "failed input retention", "explicit retry", "clean reopen and rename", "local search folding", "normal fold restoration"] }, null, 2));
  } catch (error) {
    if (cdp) try {
      const shot = await cdp.call("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(path.join(artifacts, "group-interactions-failure.png"), Buffer.from(shot.data, "base64"));
    } catch { /* Preserve the assertion failure. */ }
    throw error;
  } finally {
    clearTimeout(watchdog); cdp?.close(); if (!exited) child.kill();
    await Promise.race([exit, pause(5000)]); await fs.writeFile(path.join(artifacts, "group-interactions.log"), log);
  }
});
