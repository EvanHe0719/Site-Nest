const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { connectCdp } = require("./site-library-bulk-probe.cjs");
const projectRoot = path.resolve(__dirname, "../..");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runUserScriptEditorProbe({ profile, phase, sourceCode, invalidSource, baseUrl }) {
  assert.ok(path.basename(profile).startsWith("qiye-script-editor-"), "Editor probe requires isolated test data");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1", "The actual webpage must be a loopback fixture");
  const args = process.env.QIYE_TEST_PACKAGED_EXE ? [] : [projectRoot];
  args.push("--disable-features=CalculateNativeWinOcclusion", "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=0");
  const env = { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
    QIYE_CAPTURE_WIDTH: phase === "commit" ? "1060" : "1480", QIYE_CAPTURE_HEIGHT: phase === "commit" ? "760" : "920" };
  delete env.QIYE_CAPTURE_PATH; delete env.QIYE_CAPTURE_ROUTE;
  const child = spawn(process.env.QIYE_TEST_PACKAGED_EXE || require("electron"), args, { cwd: projectRoot, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "", exited = false, spawnError, cdp, inspector, completed = false, pageControls;
  child.stdout.on("data", value => { stdout += value; }); child.stderr.on("data", value => { stderr += value; }); child.once("error", error => { spawnError = error; });
  const exit = new Promise(resolve => child.once("exit", code => { exited = true; resolve(code); }));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile; await fs.mkdir(artifacts, { recursive: true });
  try {
    let target, inspectorURL;
    const until = Date.now() + 18000;
    while (Date.now() < until) {
      if (spawnError) throw spawnError;
      assert.equal(exited, false, stderr);
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/); inspectorURL = stderr.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (match) {
        const endpoint = new URL(match[1]); assert.equal(endpoint.hostname, "127.0.0.1");
        try {
          const targets = await (await fetch(`http://127.0.0.1:${endpoint.port}/json/list`, { signal: AbortSignal.timeout(1000) })).json();
          target = targets.find(item => /renderer[\\/]index\.html(?:$|[?#])/.test(item.url));
          if (target && inspectorURL) break;
        } catch { /* Wait for the isolated app's two debugger endpoints. */ }
      }
      await pause(50);
    }
    assert.ok(target?.webSocketDebuggerUrl, stderr); assert.ok(inspectorURL, stderr);
    assert.equal(new URL(inspectorURL).hostname, "127.0.0.1");
    cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(inspectorURL);
    const evaluateWith = async (connection, expression) => {
      const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description || "Editor probe expression failed"); return result.result?.value;
    };
    const evaluate = expression => evaluateWith(cdp, expression);
    const inspect = expression => evaluateWith(inspector, expression);
    const wait = async (expression, label = expression, main = false) => {
      const limit = Date.now() + 9000;
      while (Date.now() < limit) { if (await (main ? inspect(expression) : evaluate(expression))) return; await pause(30); }
      throw new Error(`Editor probe wait timed out: ${label}`);
    };
    const settle = () => evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    const click = async selector => {
      const rect = await evaluate(`(()=>{const node=document.querySelector(${JSON.stringify(selector)});if(!node)return null;node.scrollIntoView({block:'nearest'});const r=node.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};})()`);
      assert.ok(rect?.w && rect?.h, `Visible control ${selector}`);
      const point = { x: rect.x, y: rect.y };
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", buttons: 1, clickCount: 1 });
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", buttons: 0, clickCount: 1 }); await settle();
    };
    const fill = async (selector, value, event = "input") => { await evaluate(`(()=>{const node=document.querySelector(${JSON.stringify(selector)});node.value=${JSON.stringify(value)};node.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));return true;})()`); await settle(); };
    const key = async (key, modifiers = 0) => {
      await cdp.call("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, modifiers, windowsVirtualKeyCode: key === "Tab" ? 9 : key === "Escape" ? 27 : 0 });
      await cdp.call("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, modifiers, windowsVirtualKeyCode: key === "Tab" ? 9 : key === "Escape" ? 27 : 0 }); await settle();
    };
    const capture = async name => {
      await evaluate("Promise.all([...document.querySelectorAll('.modal-backdrop.is-open')].flatMap(node=>node.getAnimations({subtree:true})).map(animation=>animation.finished.catch(()=>{}))).then(()=>true)");
      // Called after each result/diagnostic assertion. Readable errors now stay
      // longer; dismiss their visible close controls without executing actions.
      for (let i = 0; i < 20 && await evaluate("Boolean(document.querySelector('#toastStack .toast-close'))"); i += 1) await click("#toastStack .toast-close");
      await wait("document.getElementById('toastStack').children.length===0", "transient notices finish before the review screenshot");
      await settle(); const image = await cdp.call("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(path.join(artifacts, `scripts-editor-${phase}-${name}.png`), Buffer.from(image.data, "base64"));
    };
    const read = () => evaluate("window.siteNest.getUserScriptEditor('editor-fixture')");
    const opened = () => wait("document.getElementById('userScriptEditorModal').classList.contains('is-open') && !document.getElementById('userScriptEditorSource').disabled && document.getElementById('userScriptEditorModal').getAttribute('aria-busy')==='false'", "editor loaded");
    await wait("typeof appInitialization!=='undefined'"); await evaluate("appInitialization.then(()=>true)"); await cdp.call("Page.bringToFront");
    await cdp.call("Page.enable");
    const dialogAnswers = [], dialogs = [], dialogErrors = [];
    cdp.on("Page.javascriptDialogOpening", dialog => {
      dialogs.push(dialog.message);
      void cdp.call("Page.handleJavaScriptDialog", { accept: dialogAnswers.length ? dialogAnswers.shift() : false }).catch(error => dialogErrors.push(error.message));
    });
    if (await evaluate("document.getElementById('sidebarToolsList').hidden")) await click("#sidebarToolsToggle");
    await click('#sidebarToolsList [data-route="automations"]'); await click('[data-automation-tab="scripts"]');
    await wait("Boolean(document.querySelector('[data-edit-user-script=\"editor-fixture\"]'))");
    assert.equal(await evaluate("document.querySelectorAll('[data-edit-user-script=\"builtin-restore-copy\"]').length"), 0);
    await click('[data-edit-user-script="editor-fixture"]'); await opened();
    if (phase === "draft") {
      await fill("#userScriptEditorSource", invalidSource); await click("#reviewEditedUserScript");
      await wait("!document.getElementById('userScriptEditorDiagnostic').hidden && !document.getElementById('jumpUserScriptEditorError').hidden", "syntax error exposes a line and column");
      assert.equal(await evaluate("document.getElementById('userScriptReviewModal').classList.contains('is-open')"), false);
      assert.match(await evaluate("document.getElementById('userScriptEditorDiagnostic').textContent"), /第 \d+ 行，第 \d+ 列/);
      await click("#jumpUserScriptEditorError");
      assert.equal(await evaluate("document.activeElement.id"), "userScriptEditorSource");
      await capture("syntax-line-column");
      await fill("#userScriptEditorSource", sourceCode);
      await evaluate("document.getElementById('userScriptEditorSource').focus();document.getElementById('userScriptEditorSource').setSelectionRange(0,0);true");
      await key("Tab"); assert.equal(await evaluate("document.getElementById('userScriptEditorSource').value.startsWith('  //')"), true, "Real keyboard Tab indents code");
      await key("Tab", 8); assert.equal(await evaluate("document.getElementById('userScriptEditorSource').value"), sourceCode, "Shift+Tab restores code without damaging metadata");
      await key("Escape");
      await wait("!document.getElementById('userScriptEditorModal').classList.contains('is-open')", "Esc flushes and closes the draft");
      assert.equal(await evaluate("document.activeElement.dataset.editUserScript"), "editor-fixture", "Closing returns focus to the original edit button");
      const draft = await read(); assert.equal(draft.draft.sourceCode, sourceCode); assert.equal(draft.draft.hasDraft, true);
      await click('[data-edit-user-script="editor-fixture"]'); await opened(); await capture("wide-draft"); await click("#closeUserScriptEditor");
    } else {
      assert.equal(await evaluate("document.getElementById('userScriptEditorSource').value"), sourceCode, "Unsubmitted editor source survives a full app restart");
      assert.match(await evaluate("document.getElementById('userScriptEditorDraftStatus').textContent"), /已保存/);
      assert.ok(await evaluate("(()=>{const r=document.querySelector('.userscript-editor-card').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;})()"), "Editor fits the real 1060px window");
      await capture("narrow-draft");
      await click("#reviewEditedUserScript"); await wait("document.getElementById('userScriptReviewModal').classList.contains('is-open')");
      assert.equal(await evaluate("pendingUserScriptReview.updateOf"), "editor-fixture");
      assert.match(await evaluate("document.getElementById('userScriptReviewChanges').textContent"), /GM_getValue/);
      await click('#userScriptReviewModal [data-close-modal="userScriptReviewModal"]');
      assert.equal((await read()).draft.sourceCode, sourceCode, "Cancelling permission review keeps the complete draft");
      await click('[data-edit-user-script="editor-fixture"]'); await opened(); await click("#reviewEditedUserScript");
      await wait("document.getElementById('userScriptReviewModal').classList.contains('is-open')");
      await click("#confirmUserScriptPermissions"); await click("#confirmUserScriptInstall");
      await wait("!document.getElementById('userScriptReviewModal').classList.contains('is-open') && userScriptState.scripts.some(script=>script.id==='editor-fixture'&&script.version==='2.0.0')", "confirm updates the existing script id");
      const after = await read(); assert.equal(after.sourceCode, sourceCode); assert.equal(after.draft.hasDraft, false);
      assert.equal(await evaluate("userScriptState.scripts.filter(script=>script.id==='editor-fixture').length"), 1);
      assert.equal(await evaluate("userScriptState.versions.some(version=>version.scriptId==='editor-fixture'&&version.version==='1.0.0')"), true, "Previous installed source is retained for rollback");
      assert.deepEqual(await evaluate("userScriptState.scripts.find(script=>script.id==='editor-fixture').tagIds"), ["editor-tag"]);
      assert.equal(await inspect("globalThis.__editorSyntaxExecuted === undefined"), true);
      assert.equal(await evaluate("globalThis.__editorSyntaxExecuted === undefined"), true);
      await wait("Boolean(document.getElementById('userScriptPageDiagnostics'))");
      await fill("#userScriptLogScript", "editor-fixture", "change"); await fill("#userScriptLogStatus", "errors", "change");
      await fill("#userScriptLogHost", "logs.fixture.invalid");
      assert.match(await evaluate("document.getElementById('userScriptLogCount').textContent"), /^1 \/ 3/);
      assert.match(await evaluate("document.getElementById('userScriptExecutionList').textContent"), /隔离失败记录/);
      assert.doesNotMatch(await evaluate("document.getElementById('userScriptExecutionList').textContent"), /隔离成功记录|其他脚本记录/);
      await capture("diagnostics-log-filter");

      // The stock Node inspector instruments only this temporary process. The
      // production source service still owns request identity and cancellation.
      await inspect(`(()=>{const net=process.mainModule.require('electron').net;const fixture={original:net.fetch,started:0,aborted:0,bodyCancelled:0};globalThis.__editorRemoteFixture=fixture;net.fetch=(url,options={})=>{if(String(url)!=='https://script-fixture.invalid/deferred.user.js')return fixture.original(url,options);fixture.started++;options.signal?.addEventListener('abort',()=>fixture.aborted++,{once:true});return new Promise(resolve=>{fixture.finish=()=>resolve(new Response(new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode(${JSON.stringify(sourceCode)}));},cancel(){fixture.bodyCancelled++;}}),{status:200,headers:{'content-type':'text/javascript'}}));});};return true;})()`);
      try {
        await click("#openRemoteUserScript"); await fill("#userScriptRemoteUrl", "https://script-fixture.invalid/deferred.user.js");
        await click('#userScriptInstallForm button[type="submit"]');
        await wait("globalThis.__editorRemoteFixture.started===1", "real remote source request reaches the controlled transport", true);
        await click('#userScriptInstallModal .modal-actions [data-close-modal="userScriptInstallModal"]');
        await wait("Boolean(document.querySelector('#userScriptInstallModal [data-modal-discard]'))", "changed source form requires explicit dismissal");
        assert.equal(await evaluate("document.getElementById('userScriptInstallModal').classList.contains('is-open')"), true);
        await click('#userScriptInstallModal [data-modal-discard]');
        await wait("globalThis.__editorRemoteFixture.aborted===1", "closing the source dialog aborts only its pending source operation", true);
        await inspect("globalThis.__editorRemoteFixture.finish();true");
        await wait("globalThis.__editorRemoteFixture.bodyCancelled===1", "late cancelled transport response is disposed", true);
        assert.equal(await evaluate("document.getElementById('userScriptReviewModal').classList.contains('is-open')"), false, "A late remote response cannot reopen review after cancel");
      } finally { await inspect("process.mainModule.require('electron').net.fetch=globalThis.__editorRemoteFixture.original;true"); }

      // Exercise the production browser view, page preload, main-process guard
      // and diagnostics buttons together. Only this exact localhost page is used.
      await click('.primary-nav [data-route="sites"]');
      await click('[data-library-site-id="editor-page"] .site-card-open');
      await wait("browserSnapshot.title==='脚本状态隔离网页'&&!browserSnapshot.loading", "the actual isolated website finishes loading");
      const snapshot = await evaluate("window.siteNest.getUserScriptPageStatus()");
      assert.equal(snapshot.hasPage, true); assert.equal(snapshot.hostname, "127.0.0.1");
      const page = expression => inspect(`process.mainModule.require('electron').webContents.fromId(${snapshot.contentsId}).executeJavaScript(${JSON.stringify(expression)},false)`);
      const world = expression => inspect(`process.mainModule.require('electron').webContents.fromId(${snapshot.contentsId}).executeJavaScriptInIsolatedWorld(1001,[{code:${JSON.stringify(expression)}}],false)`);
      await wait(`process.mainModule.require('electron').webContents.fromId(${snapshot.contentsId}).executeJavaScriptInIsolatedWorld(1001,[{code:'Boolean(globalThis.editorResources?.ticks>0)'}],false)`, "the successful script has live timer resources", true);
      await click("#pageActionsButton");
      if (!await evaluate("document.querySelector('[data-page-action-group=scripts]').open")) await click('[data-page-action-group="scripts"] > summary');
      await click("#openUserScriptDiagnostics");
      await wait("currentRoute==='automations'&&currentAutomationTab==='scripts'&&Boolean(document.querySelector('.userscript-diagnostic-row[data-script-id=\"editor-resources\"][data-script-status=\"success\"]'))", "webpage actions open useful current-page diagnostics");
      assert.match(await evaluate("document.getElementById('userScriptPageSummary').textContent"), /127\.0\.0\.1/);
      const row = id => `.userscript-diagnostic-row[data-script-id="${id}"]`;
      const rowText = id => evaluate(`document.querySelector(${JSON.stringify(row(id))}).textContent`);
      assert.match(await rowText("editor-disabled"), /已停用.*脚本已停用/);
      assert.match(await rowText("editor-blocked"), /未运行.*(?:排除|@exclude)/);
      dialogAnswers.push(true);
      await click('.userscript-card:has([data-edit-user-script="editor-waiting"]) .toggle-track');
      await wait("Boolean(document.querySelector('.userscript-diagnostic-row[data-script-id=\"editor-waiting\"][data-script-status=\"waiting\"]'))", "enabling a script after document-end shows waiting rather than successful execution");
      assert.match(await rowText("editor-waiting"), /等待刷新/);
      assert.equal(await page("document.body.dataset.waitingRan===undefined"), true, "Enabling does not pretend a script was injected into the existing page");
      await evaluate("document.getElementById('userScriptPageDiagnostics').scrollIntoView({block:'start'});true");
      await capture("actual-page-statuses");

      await page("document.dispatchEvent(new Event('editor-fixture-event'));true");
      assert.equal((await world("({...editorResources})")).events, 1);
      assert.equal(await page("Boolean(document.getElementById('editor-fixture-style'))"), true);
      await click(`${row("editor-resources")} button:first-child`);
      await wait("Boolean(document.querySelector('.userscript-diagnostic-row[data-script-id=\"editor-resources\"][data-script-status=\"stopped\"]'))", "stop updates the actual page status");
      const stoppedCounts = await world("({...editorResources})");
      await page("document.dispatchEvent(new Event('editor-fixture-event'));true"); await pause(160);
      assert.deepEqual(await world("({...editorResources})"), stoppedCounts, "Stopping cancels managed timers and listeners after successful execution");
      assert.equal(await page("document.getElementById('editor-fixture-style')===null"), true, "Managed styles are removed by the real stop operation");
      assert.match(await rowText("editor-resources"), /本页已停止.*刷新/);

      await page("document.getElementById('fixture-input').focus();true");
      await inspect(`process.mainModule.require('electron').webContents.fromId(${snapshot.contentsId}).insertText('local-only-unsaved-editor-fixture')`);
      await wait("window.siteNest.getBrowserResources().then(value=>value.tabs.some(tab=>/用户输入/.test(tab.reason||'')))", "trusted native input activates the actual form guard");
      const dirtyDocument = await evaluate("window.siteNest.getUserScriptPageStatus().then(value=>value.documentId)");
      dialogAnswers.push(true); await click(`${row("editor-resources")} button:first-child`);
      await wait("document.getElementById('toastStack').textContent.includes('暂不能刷新')", "dirty input causes a visible protected-refresh explanation");
      assert.match(await evaluate("document.getElementById('toastStack').textContent"), /用户输入|尚未提交/);
      assert.equal(await evaluate("userScriptState.scripts.find(script=>script.id==='editor-resources').enabled"), true, "A protected refresh must not silently disable the script");
      assert.equal(await evaluate("window.siteNest.getUserScriptPageStatus().then(value=>value.documentId)"), dirtyDocument);
      assert.equal(await page("document.getElementById('fixture-input').value"), "local-only-unsaved-editor-fixture", "The protected input remains in the original document");

      // A successful POST/redirect creates a new clean document; never clear
      // the preload's conservative dirty flag through a fixture-only escape hatch.
      await page("document.querySelector('form').requestSubmit();true");
      await wait(`window.siteNest.getUserScriptPageStatus().then(value=>value.documentId!==${JSON.stringify(dirtyDocument)}&&value.scripts.some(script=>script.scriptId==='editor-resources'&&script.status==='success'))`, "saving the local form loads a new successful document");
      await wait(`!browserSnapshot.loading&&browserSnapshot.url===${JSON.stringify(`${baseUrl}/fixture-saved`)}`, "saved fixture navigation finishes");
      await click("#refreshUserScriptPageStatus");
      await wait("Boolean(document.querySelector('.userscript-diagnostic-row[data-script-id=\"editor-resources\"][data-script-status=\"success\"]'))");
      const cleanDocument = await evaluate("window.siteNest.getUserScriptPageStatus().then(value=>value.documentId)");
      dialogAnswers.push(true); await click(`${row("editor-resources")} button:nth-child(2)`);
      await wait(`window.siteNest.getUserScriptPageStatus().then(value=>value.documentId!==${JSON.stringify(cleanDocument)}&&value.scripts.some(script=>script.scriptId==='editor-resources'&&script.status==='disabled'))`, "clean-page disable performs an actual document reload");
      await wait("!browserSnapshot.loading&&!userScriptState.scripts.find(script=>script.id==='editor-resources').enabled");
      await click("#refreshUserScriptPageStatus");
      await wait("Boolean(document.querySelector('.userscript-diagnostic-row[data-script-id=\"editor-resources\"][data-script-status=\"disabled\"]'))");
      assert.match(await rowText("editor-resources"), /已停用/);
      assert.equal(await page("Boolean(document.getElementById('editor-fixture-style'))"), false);
      assert.equal(await world("typeof globalThis.editorResources"), "undefined", "The reloaded page never runs the newly disabled script");
      assert.equal(await page("document.body.dataset.waitingRan"), "yes", "The separately enabled script runs normally on fresh documents");
      assert.equal(dialogAnswers.length, 0); assert.deepEqual(dialogErrors, []);
      assert.equal(dialogs.filter(message => /检测到未保存内容时不会刷新/.test(message)).length, 2, "Both disable operations use the real explanatory confirmation dialog");
      await evaluate("document.getElementById('userScriptPageDiagnostics').scrollIntoView({block:'start'});true");
      await capture("actual-page-disabled-after-reload");
      pageControls = { waiting: true, disabled: true, blocked: true, stoppedResources: true, protectedDirtyInput: true, reloadedCleanPage: true };
    }
    const result = { editor: await read(), scripts: await evaluate("userScriptState.scripts.map(script=>({id:script.id,version:script.version,tagIds:script.tagIds}))"), ...(pageControls ? { pageControls } : {}) };
    await fs.writeFile(path.join(artifacts, `scripts-editor-${phase}.json`), JSON.stringify(result, null, 2));
    completed = true; return result;
  } catch (error) {
    if (cdp) try { const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `scripts-editor-${phase}-failure.png`), Buffer.from(image.data, "base64")); } catch { /* Keep original test error. */ }
    throw error;
  } finally {
    inspector?.close();
    if (completed && cdp && !exited) { try { await cdp.call("Browser.close"); } catch { /* Normal app exit may close CDP first. */ } await Promise.race([exit, pause(4000)]); }
    cdp?.close(); if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, `scripts-editor-${phase}.log`), stdout + stderr);
  }
}

module.exports = { runUserScriptEditorProbe };
