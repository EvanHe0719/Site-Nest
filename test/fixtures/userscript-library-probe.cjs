const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { connectCdp } = require("./site-library-bulk-probe.cjs");

const projectRoot = path.resolve(__dirname, "../..");
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const literal = value => JSON.stringify(value);

async function runUserScriptLibraryProbe({ profile, phase, baseUrl }) {
  const resolvedProfile = path.resolve(profile);
  assert.equal(path.dirname(resolvedProfile), path.resolve(os.tmpdir()));
  assert.ok(path.basename(resolvedProfile).startsWith("qiye-script-library-"));
  assert.equal((await fs.lstat(resolvedProfile)).isSymbolicLink(), false);
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const args = process.env.QIYE_TEST_PACKAGED_EXE ? [] : [projectRoot];
  args.push("--disable-features=CalculateNativeWinOcclusion", "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0",
    "--host-resolver-rules=MAP localhost 127.0.0.1, MAP sub.localhost 127.0.0.1");
  const env = { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
    QIYE_CAPTURE_WIDTH: phase === "reopen" ? "1060" : "1480", QIYE_CAPTURE_HEIGHT: phase === "reopen" ? "760" : "920" };
  for (const key of ["ELECTRON_RUN_AS_NODE", "QIYE_CAPTURE_PATH", "QIYE_CAPTURE_ROUTE", "NODE_OPTIONS"]) delete env[key];
  const child = spawn(executable, args, { cwd: projectRoot, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "", exited = false, spawnError, cdp, inspector, completed = false;
  child.stdout.on("data", value => { stdout += value; }); child.stderr.on("data", value => { stderr += value; });
  const exit = new Promise(resolve => {
    child.once("error", error => { spawnError = error; exited = true; resolve(null); });
    child.once("exit", code => { exited = true; resolve(code); });
  });
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile; await fs.mkdir(artifacts, { recursive: true });
  const watchdog = setTimeout(() => { if (!exited) child.kill(); }, 80000);
  try {
    const until = Date.now() + 18000;
    let target, inspectorURL;
    while (Date.now() < until) {
      if (spawnError) throw spawnError;
      assert.equal(exited, false, stderr);
      const browserURL = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      inspectorURL = stderr.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (browserURL && inspectorURL) {
        assert.equal(new URL(browserURL).hostname, "127.0.0.1"); assert.equal(new URL(inspectorURL).hostname, "127.0.0.1");
        try {
          const targets = await (await fetch(`http://127.0.0.1:${new URL(browserURL).port}/json/list`, { signal: AbortSignal.timeout(1000) })).json();
          target = targets.find(item => item.type === "page" && /renderer[\\/]index\.html(?:$|[?#])/.test(item.url));
          if (target) break;
        } catch { /* Wait for this isolated app's inspector endpoints. */ }
      }
      await pause(50);
    }
    assert.ok(target?.webSocketDebuggerUrl && inspectorURL, stderr);
    cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(inspectorURL);
    const evaluateWith = async (connection, expression) => {
      const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description || "Library probe expression failed"); return result.result?.value;
    };
    const evaluate = expression => evaluateWith(cdp, expression), inspect = expression => evaluateWith(inspector, expression);
    const wait = async (expression, label = expression, main = false) => {
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) { if (await (main ? inspect(expression) : evaluate(expression))) return; await pause(35); }
      throw new Error(`Script library probe wait timed out: ${label}`);
    };
    const settle = () => evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    const click = async selector => {
      const rect = await evaluate(`(()=>{const node=document.querySelector(${literal(selector)});if(!node||node.disabled)return null;node.scrollIntoView({block:'nearest'});const r=node.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};})()`);
      assert.ok(rect?.w && rect?.h, `Visible enabled control: ${selector}`);
      const point = { x: rect.x, y: rect.y };
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", buttons: 1, clickCount: 1 });
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", buttons: 0, clickCount: 1 }); await settle();
    };
    const fill = async (selector, value, event = "input") => {
      await evaluate(`(()=>{const node=document.querySelector(${literal(selector)});if(!node)throw Error('Missing fixture input');node.value=${literal(value)};node.dispatchEvent(new Event(${literal(event)},{bubbles:true}));return true;})()`); await settle();
    };
    const closeModal = async () => {
      await cdp.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await cdp.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await settle();
      await wait("!document.getElementById('userScriptSettingsModal').classList.contains('is-open')", "settings dialog closes");
    };
    const capture = async (name, frameSelector) => {
      await evaluate("Promise.all([...document.querySelectorAll('.modal-backdrop.is-open')].flatMap(node=>node.getAnimations({subtree:true})).map(animation=>animation.finished.catch(()=>{}))).then(()=>true)");
      // State, permission, and protected-input assertions precede captures.
      // Close already-observed feedback explicitly; never click its action.
      for (let i = 0; i < 20 && await evaluate("Boolean(document.querySelector('#toastStack .toast-close'))"); i += 1) await click("#toastStack .toast-close");
      await wait("document.getElementById('toastStack').children.length===0", "transient notices finish");
      if (frameSelector) await evaluate(`document.querySelector(${literal(frameSelector)}).scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});true`);
      await settle(); const image = await cdp.call("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(path.join(artifacts, `scripts-library-${phase}-${name}.png`), Buffer.from(image.data, "base64"));
    };
    const readSettings = () => evaluate("window.siteNest.getUserScriptSettings('scope-fixture')");
    const settingsOpened = () => wait("document.getElementById('userScriptSettingsModal')?.classList.contains('is-open')&&document.getElementById('userScriptSettingsModal').getAttribute('aria-busy')==='false'&&Boolean(document.getElementById('userScriptScopeWorkspace-personal'))", "script settings read completely");
    const cardIds = () => evaluate("[...document.querySelectorAll('#userScriptList .userscript-card')].map(node=>node.dataset.scriptId).sort()");
    const library = async () => {
      if (await evaluate("document.getElementById('sidebarToolsList').hidden")) await click("#sidebarToolsToggle");
      await click('#sidebarToolsList [data-route="automations"]'); await click('[data-automation-tab="scripts"]');
      await wait("Boolean(document.getElementById('userScriptLibrarySearch'))&&userScriptState.scripts.length>=6", "script library loaded");
    };
    const openSite = async (workspaceId, siteId) => {
      if (await evaluate("appState.activeWorkspaceId") !== workspaceId) {
        await click(`#workspaceSwitcher [data-workspace-id="${workspaceId}"]`);
        await wait(`appState.activeWorkspaceId===${literal(workspaceId)}`, "workspace switched");
      }
      await click('.primary-nav [data-route="sites"]');
      await click(`[data-library-site-id="${siteId}"] .site-card-open`);
      await wait(`browserSnapshot.siteId===${literal(siteId)}&&browserSnapshot.title==='脚本库隔离网页'&&!browserSnapshot.loading`, "actual fixture website is ready");
      return evaluate("window.siteNest.getUserScriptPageStatus()");
    };
    const page = (contentsId, expression, isolated = false) => inspect(`process.mainModule.require('electron').webContents.fromId(${contentsId}).${isolated ? `executeJavaScriptInIsolatedWorld(1001,[{code:${literal(expression)}}],false)` : `executeJavaScript(${literal(expression)},false)`}`);
    const pageRan = async (snapshot, expected, label) => {
      if (expected) await wait(`process.mainModule.require('electron').webContents.fromId(${snapshot.contentsId}).executeJavaScriptInIsolatedWorld(1001,[{code:'Boolean(globalThis.libraryResources?.ticks>0)'}],false)`, label, true);
      else {
        await pause(100);
        assert.equal(await page(snapshot.contentsId, "typeof globalThis.libraryResources", true), "undefined", label);
        assert.equal(await page(snapshot.contentsId, "document.getElementById('library-fixture-style')===null"), true, label);
      }
    };
    await wait("typeof appInitialization!=='undefined'"); await evaluate("appInitialization.then(()=>true)"); await cdp.call("Page.bringToFront"); await cdp.call("Page.enable");
    const identity = await inspect("(()=>{const e=process.mainModule.require('electron');return {version:e.app.getVersion(),profile:e.app.getPath('userData'),exe:process.execPath};})()");
    assert.equal(path.resolve(identity.profile), resolvedProfile);
    assert.equal(identity.version, require("../../package.json").version);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(process.env.QIYE_TEST_PACKAGED_EXE));
    const answers = [], dialogs = [], dialogErrors = [];
    cdp.on("Page.javascriptDialogOpening", dialog => {
      dialogs.push(dialog.message);
      void cdp.call("Page.handleJavaScriptDialog", { accept: answers.length ? answers.shift() : false }).catch(error => dialogErrors.push(error.message));
    });
    let filteredLibrary = false, inputPreserved = false, resourcesStopped = false;
    await library();
    if (phase === "exercise") {
      assert.equal((await cardIds()).includes("trash-fixture"), false, "Installed scripts never include the recycle bin");
      await fill("#userScriptLibrarySearch", "工作阅读"); assert.deepEqual(await cardIds(), ["scope-fixture"]);
      await fill("#userScriptLibrarySearch", "search.fixture.invalid"); assert.deepEqual(await cardIds(), ["disabled-fixture"]);
      await fill("#userScriptLibrarySearch", "");
      await fill("#userScriptLibraryStatus", "enabled", "change");
      const enabled = await cardIds(); assert.ok(enabled.includes("scope-fixture") && enabled.includes("healthy-fixture")); assert.equal(enabled.includes("disabled-fixture"), false);
      await fill("#userScriptLibraryStatus", "disabled", "change");
      const disabled = await cardIds(); assert.ok(disabled.includes("disabled-fixture")); assert.equal(disabled.includes("scope-fixture"), false);
      await fill("#userScriptLibraryStatus", "errors", "change"); assert.deepEqual(await cardIds(), ["error-fixture"]);
      await fill("#userScriptLibraryStatus", "all", "change"); await fill("#userScriptLibraryTag", "fixture-tag", "change"); assert.deepEqual(await cardIds(), ["scope-fixture"]);
      await capture("wide-tag-filter", "#userScriptLibraryControls"); await click("#resetUserScriptLibraryFilter");
      await click('[data-script-library-tab="trash"]'); assert.deepEqual(await cardIds(), ["trash-fixture"]);
      await click('[data-restore-user-script="trash-fixture"]');
      await wait("userScriptState.scripts.some(script=>script.id==='trash-fixture'&&!script.deletedAt)", "restored script leaves recycle bin");
      assert.equal((await cardIds()).includes("trash-fixture"), false);
      await click('[data-script-library-tab="installed"]'); assert.ok((await cardIds()).includes("trash-fixture"));
      assert.equal(await evaluate("userScriptState.scripts.find(script=>script.id==='trash-fixture').enabled"), false);
      filteredLibrary = true;

      // Central authorization management works before there is any open website.
      assert.equal((await evaluate("window.siteNest.getUserScriptPageStatus()")).hasPage, false);
      await click('[data-script-settings="scope-fixture"]'); await settingsOpened();
      for (const [permission, value] of [["sensitive-site", "offline.fixture.invalid"], ["localhost-connect", "localhost"]]) {
        answers.push(true);
        await click(`#userScriptSettingsModal [data-revoke-script-permission="${permission}"][data-permission-value="${value}"]`);
        await wait(`window.siteNest.getUserScriptSettings('scope-fixture').then(value=>!value.authorizations.some(item=>item.permission===${literal(permission)}&&item.value===${literal(value)}))`, "offline permission is revoked");
      }
      await capture("wide-offline-authorizations"); await closeModal();

      const initial = await openSite("personal", "library-personal-ip"); await pageRan(initial, true, "script initially runs in its allowed personal space");
      await page(initial.contentsId, "document.getElementById('library-input').focus();true");
      await inspect(`process.mainModule.require('electron').webContents.fromId(${initial.contentsId}).insertText('preserve-unsaved-library-input')`);
      await click("#pageActionsButton");
      if (!await evaluate("document.querySelector('[data-page-action-group=scripts]').open")) await click('[data-page-action-group="scripts"] > summary');
      await click("#openUserScriptDiagnostics");
      // Resource diagnostics prioritize visibility while the website is shown.
      // Once this tool page hides it, the same tab exposes its dirty-form reason.
      await wait("window.siteNest.getBrowserResources().then(value=>value.tabs.some(tab=>/用户输入/.test(tab.reason||'')))", "trusted user input activates form protection");
      await wait("Boolean(document.querySelector('.userscript-diagnostic-row[data-script-id=\"scope-fixture\"]'))", "related script status is visible");
      assert.equal(await evaluate("document.getElementById('userScriptOtherPageScripts').open"), false);
      assert.equal(await evaluate("document.querySelector('.userscript-diagnostic-row[data-script-id=\"scope-fixture\"]').closest('#userScriptOtherPageScripts')===null"), true);
      assert.equal(await evaluate("Boolean(document.querySelector('#userScriptOtherPageScripts .userscript-diagnostic-row[data-script-id=\"healthy-fixture\"]'))"), true);
      await capture("wide-related-diagnostics", "#userScriptPageDiagnostics");
      await click('[data-script-settings="scope-fixture"]'); await settingsOpened();
      await click("#userScriptScopeWorkspace-personal"); await click("#userScriptScopeWorkspace-work");
      await fill("#userScriptBlockedHosts", "localhost");
      await capture("wide-scope-edit"); answers.push(true); await click("#saveUserScriptSettings");
      await wait("window.siteNest.getUserScriptSettings('scope-fixture').then(value=>value.workspaceIds.length===1&&value.workspaceIds[0]==='work'&&value.blockedHosts.length===1&&value.blockedHosts[0]==='localhost')", "scope and exact host persist");
      const changed = await evaluate("window.siteNest.getUserScriptPageStatus()");
      assert.equal(changed.contentsId, initial.contentsId); assert.equal(changed.documentId, initial.documentId, "Saving scope never refreshes the dirty document");
      assert.equal(await page(initial.contentsId, "document.getElementById('library-input').value"), "preserve-unsaved-library-input"); inputPreserved = true;
      await wait(`process.mainModule.require('electron').webContents.fromId(${initial.contentsId}).executeJavaScript("document.getElementById('library-fixture-style')===null",false)`, "scope save cleans managed page styles", true);
      const counts = await page(initial.contentsId, "({...libraryResources})", true);
      await page(initial.contentsId, "document.dispatchEvent(new Event('library-fixture-event'));true"); await pause(160);
      assert.deepEqual(await page(initial.contentsId, "({...libraryResources})", true), counts); resourcesStopped = true;
      await closeModal();

      const workIp = await openSite("work", "library-work-ip"); await pageRan(workIp, true, "exact localhost exclusion does not block the separate loopback IP");
      const workHost = await openSite("work", "library-work-host"); await pageRan(workHost, false, "the exact blocked hostname cannot execute");
      const workSubhost = await openSite("work", "library-work-subhost"); await pageRan(workSubhost, true, "exact hostname exclusion does not silently include subdomains");
      // Open a separate fresh personal document, leaving the dirty original tab intact.
      const personal = await openSite("personal", "library-personal-fresh");
      await pageRan(personal, false, "out-of-scope personal page never executes the script");
    } else {
      assert.ok((await cardIds()).includes("trash-fixture"));
      await fill("#userScriptLibraryTag", "fixture-tag", "change"); assert.deepEqual(await cardIds(), ["scope-fixture"]);
      await capture("narrow-tag-filter", "#userScriptLibraryControls"); await click("#resetUserScriptLibraryFilter");
      await click('[data-script-settings="scope-fixture"]'); await settingsOpened();
      assert.equal(await evaluate("(()=>{const r=document.querySelector('.userscript-settings-card').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;})()"), true, "Settings fit the real narrow window");
      await capture("narrow-persisted-settings");
      await capture("narrow-settings-footer", "#userScriptSettingsModal .userscript-settings-footer"); await closeModal();
      const host = await openSite("work", "library-work-host"); await pageRan(host, false, "exact domain block survives a process restart");
      const subhost = await openSite("work", "library-work-subhost"); await pageRan(subhost, true, "subdomain remains available after restart");
      await click("#pageActionsButton");
      if (!await evaluate("document.querySelector('[data-page-action-group=scripts]').open")) await click('[data-page-action-group="scripts"] > summary');
      await click("#openUserScriptDiagnostics");
      await wait("Boolean(document.getElementById('userScriptOtherPageScripts'))"); await capture("narrow-related-diagnostics", "#userScriptPageDiagnostics");
    }
    assert.equal(answers.length, 0); assert.deepEqual(dialogErrors, []);
    const result = { version: identity.version, phase, packaged: Boolean(process.env.QIYE_TEST_PACKAGED_EXE), settings: await readSettings(),
      restoredScript: await evaluate("userScriptState.scripts.some(script=>script.id==='trash-fixture'&&!script.deletedAt&&!script.enabled)"),
      filteredLibrary, inputPreserved, resourcesStopped, confirmationCount: dialogs.length };
    await fs.writeFile(path.join(artifacts, `scripts-library-${phase}.json`), JSON.stringify(result, null, 2));
    completed = true; return result;
  } catch (error) {
    if (cdp) try { const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `scripts-library-${phase}-failure.png`), Buffer.from(image.data, "base64")); } catch { /* Keep the triggering error. */ }
    throw error;
  } finally {
    clearTimeout(watchdog);
    if (completed && inspector && !exited) try { await inspector.call("Runtime.evaluate", { expression: "setImmediate(()=>process.mainModule.require('electron').app.quit());true", awaitPromise: true, returnByValue: true }); } catch { /* Quit may close the inspector immediately. */ }
    inspector?.close(); cdp?.close();
    if (!exited) await Promise.race([exit, pause(4000)]);
    if (!exited) child.kill();
    await Promise.race([exit, pause(5000).then(() => { throw new Error("Isolated script library process did not exit"); })]);
    await fs.writeFile(path.join(artifacts, `scripts-library-${phase}.log`), stdout + stderr);
  }
}

module.exports = { runUserScriptLibraryProbe };
