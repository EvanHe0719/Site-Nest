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
const json = JSON.stringify;

test("site-library context survives spaces, hidden renders and a full application restart", { timeout: 100000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-site-context-"));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  await fs.mkdir(artifacts, { recursive: true });
  const initial = createInitialState({ defaultSites: [] }), now = new Date().toISOString();
  initial.sites = ["personal", "work", "research"].flatMap(workspaceId => Array.from({ length: 36 }, (_, order) => ({
    id: `${workspaceId}-${order}`, name: `${workspaceId} 查询 ${order}`, url: `http://127.0.0.1:9/${workspaceId}/${order}`,
    shortName: "测", workspaceId, pinned: true, order, browserProfileId: "default", siteKind: "normal",
    openMode: "internal", source: "custom", color: "#278876", createdAt: now, updatedAt: now,
  })));
  initial.uiSettings.siteLibrary = { groups: [{ id: "g-one", name: "主要" }, { id: "g-two", name: "次要" }],
    assignments: Object.fromEntries(initial.sites.map(site => [site.id, site.order < 30 ? "g-one" : "g-two"])), collapsed: [], view: "grid" };
  await fs.writeFile(path.join(profile, "site-nest-data.json"), json(initial));
  const sessions = [];
  t.after(async () => {
    for (const session of sessions) {
      session.cdp?.close(); session.inspector?.close();
      if (!session.exited) session.child.kill();
      await Promise.race([session.exit, pause(5000)]);
      await fs.writeFile(path.join(artifacts, `site-context-${session.number}.log`), session.log);
    }
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot);
    assert.ok(path.basename(profile).startsWith("qiye-site-context-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const launch = async () => {
    const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
    const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]),
      "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], {
      cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true",
        QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1240", QIYE_CAPTURE_HEIGHT: "850" },
    });
    const session = { child, number: sessions.length + 1, log: "", exited: false }; sessions.push(session);
    child.stdout.on("data", chunk => { session.log += chunk; }); child.stderr.on("data", chunk => { session.log += chunk; });
    child.once("error", error => { session.spawnError = error; });
    session.exit = new Promise(resolve => child.once("exit", () => { session.exited = true; resolve(); }));
    let target, mainURL;
    for (let i = 0; i < 240; i++) {
      if (session.spawnError) throw session.spawnError;
      assert.equal(session.exited, false, session.log);
      const ws = session.log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      mainURL = session.log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (ws && mainURL) {
        const pages = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json();
        target = pages.find(page => /renderer[\\/]index\.html/.test(page.url)); if (target) break;
      }
      await pause(60);
    }
    assert.ok(target && mainURL, session.log);
    session.cdp = await connectCdp(target.webSocketDebuggerUrl); session.inspector = await connectCdp(mainURL);
    const evaluate = async (connection, expression) => {
      const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value;
    };
    session.read = expression => evaluate(session.cdp, expression);
    session.main = expression => evaluate(session.inspector, expression);
    session.wait = async expression => { for (let i = 0; i < 220; i++) { if (await session.read(expression)) return; await pause(35); } throw new Error(`Timed out: ${expression}`); };
    session.settle = () => session.read("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    session.click = async selector => {
      const point = await session.read(`(()=>{const e=document.querySelector(${json(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'nearest',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
      assert.ok(point, selector);
      for (const type of ["mousePressed", "mouseReleased"]) await session.cdp.call("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
      await session.settle();
    };
    session.fields = () => session.read("({query:dom.siteSearch.value,filter:dom.siteFilter.value,workspaceFilter:dom.siteWorkspaceFilter.value,groupId:selectedSiteLibraryGroup,scrollTop:document.querySelector('#sitesPage .page-scroll').scrollTop})");
    session.switch = async id => { await session.click(`#workspaceSwitcher [data-workspace-id="${id}"]`); await session.wait(`!workspaceSwitchInProgress && activeWorkspaceId()===${json(id)}`); await session.settle(); };
    session.quit = async () => {
      await session.main("setImmediate(()=>process.mainModule.require('electron').app.quit());true");
      session.inspector.close(); session.inspector = null;
      await Promise.race([session.exit, pause(10000)]); assert.equal(session.exited, true);
      session.cdp.close(); session.cdp = null;
    };
    await session.wait("typeof appInitialization!=='undefined'"); await session.read("appInitialization.then(()=>true)");
    await session.cdp.call("Page.bringToFront");
    const identity = await session.main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath,version:process.mainModule.require('electron').app.getVersion()})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile)); assert.equal(identity.version, require("../../package.json").version);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    await session.settle(); return session;
  };

  let current = await launch();
  const expected = {};
  for (const [id, filter, workspaceFilter, top] of [["personal", "pinned", "all", 730], ["work", "custom", "current", 520], ["research", "all", "current", 310]]) {
    if (id !== "personal") await current.switch(id);
    await current.click("#siteSearch");
    await current.cdp.call("Input.insertText", { text: `${id} 查询` });
    await current.read(`dom.siteFilter.value=${json(filter)};dom.siteFilter.dispatchEvent(new Event('change',{bubbles:true}));dom.siteWorkspaceFilter.value=${json(workspaceFilter)};dom.siteWorkspaceFilter.dispatchEvent(new Event('change',{bubbles:true}));true`);
    await current.click('[data-site-library-group="g-one"]');
    await current.read(`document.querySelector('#sitesPage .page-scroll').scrollTop=${top};true`); await current.settle();
    expected[id] = await current.fields();
    assert.ok(expected[id].scrollTop >= top - 1, "Fixture must be long enough to scroll");
  }
  await current.switch("personal"); assert.deepEqual(await current.fields(), expected.personal);
  await current.read("navigateTo('home');renderSiteLibrary();true");
  await current.switch("work"); await current.read("navigateTo('sites');true"); await current.settle();
  assert.deepEqual(await current.fields(), expected.work, "Hidden renders must not overwrite the saved position");
  await current.read("switchWorkspace('research');switchWorkspace('personal');workspaceSwitchChain.then(()=>true)"); await current.settle();
  assert.deepEqual(await current.fields(), expected.personal, "Superseded switches cannot restore another space's position");
  await current.switch("work");
  await current.quit();

  current = await launch();
  assert.equal(await current.read("activeWorkspaceId()"), "work");
  assert.deepEqual(await current.fields(), expected.work);
  await current.switch("personal"); assert.deepEqual(await current.fields(), expected.personal);
  await current.switch("research"); assert.deepEqual(await current.fields(), expected.research);
  assert.equal(await current.read("browserSnapshot.hasOpenPage"), false, "All checks stay local without loading account pages");
  const image = await current.cdp.call("Page.captureScreenshot", { format: "png" });
  await fs.writeFile(path.join(artifacts, "site-context-reopened.png"), Buffer.from(image.data, "base64"));
  await fs.writeFile(path.join(artifacts, "site-context-result.json"), json({ passed: true, expected, checks: ["three isolated contexts", "hidden render", "rapid switch", "real process restart", "encrypted primary IPC"] }));
  await current.quit();
});
