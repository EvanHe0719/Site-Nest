const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const { parseUserScript, upsertUserScript } = require("../../electron/userscripts/index.cjs");
const root = path.resolve(__dirname, "../.."), pause = ms => new Promise(resolve => setTimeout(resolve, ms)), json = JSON.stringify;
const source = name => `// ==UserScript==\n// @name ${name}\n// @namespace fixture.continuity\n// @version 1.0.0\n// @match https://script-continuity.fixture.invalid/*\n// @grant none\n// ==/UserScript==\n// This disabled synthetic script is never executed.\nvoid 0;`;

test("script drafts recover after oversize input and obsolete checks or installation confirmations cannot interrupt newer edits", { timeout: 120000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-script-continuity-"));
  let state = createInitialState({ defaultSites: [] });
  state = upsertUserScript(state, parseUserScript(source("草稿恢复隔离脚本"), { id: "script-continuity", sourceType: "createdInApp", enabled: false })).state;
  await fs.writeFile(path.join(profile, "site-nest-data.json"), json(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts"); await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const env = { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1100", QIYE_CAPTURE_HEIGHT: "780" };
  delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env,
  });
  let log = "", exited = false, spawnError, cdp, inspector;
  child.stdout.on("data", chunk => { log += chunk; }); child.stderr.on("data", chunk => { log += chunk; });
  child.once("error", error => { spawnError = error; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 110000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, "userscript-input-continuity.log"), log);
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot); assert.ok(path.basename(profile).startsWith("qiye-script-continuity-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  try {
    let target, mainURL;
    for (let i = 0; i < 220; i++) {
      if (spawnError) throw spawnError;
      assert.equal(exited, false, log);
      const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1]; mainURL = log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (ws && mainURL) {
        try { target = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`, { signal: AbortSignal.timeout(1000) })).json()).find(item => /renderer[\\/]index\.html/.test(item.url)); } catch { /* startup */ }
        if (target) break;
      }
      await pause(80);
    }
    assert.ok(target && mainURL, log); cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
    cdp.on("Runtime.exceptionThrown", event => { log += `\nRenderer exception: ${event.exceptionDetails?.exception?.description || event.exceptionDetails?.text}\n`; });
    await cdp.call("Runtime.enable");
    const evaluate = async (connection, expression) => { const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value; };
    const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
    const wait = async (expression, inMain = false) => { for (let i = 0; i < 220; i++) { if (await (inMain ? main(expression) : read(expression))) return; await pause(40); } throw Error(`Timed out: ${expression}`); };
    const edit = (selector, value) => read(`(()=>{const e=document.querySelector(${json(selector)});e.focus();e.value=${json(value)};e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
    const click = async selector => {
      const point = await read(`(()=>{const e=document.querySelector(${json(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      assert.ok(point, selector); for (const type of ["mousePressed", "mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 }); await pause(70);
    };
    const dismissNotices = async () => { for (let i = 0; i < 12 && await read("Boolean(document.querySelector('#toastStack .toast-close'))"); i++) await click("#toastStack .toast-close"); };
    const capture = async name => {
      await read("Promise.all([...document.querySelectorAll('.modal-backdrop.is-open')].flatMap(e=>e.getAnimations({subtree:true})).map(a=>a.finished.catch(()=>{}))).then(()=>true)");
      const shot = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `${name}.png`), Buffer.from(shot.data, "base64"));
    };
    await wait("typeof appInitialization!=='undefined'"); await read("appInitialization.then(()=>true)"); await wait("document.readyState==='complete'"); await cdp.call("Page.bringToFront");
    const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath,version:process.mainModule.require('electron').app.getVersion()})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile)); assert.equal(identity.version, require("../../package.json").version);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    await read("navigateTo('automations');selectAutomationTab('scripts');true"); await wait("Boolean(document.querySelector('[data-edit-user-script=script-continuity]'))");
    await click('[data-edit-user-script="script-continuity"]');
    await wait("document.getElementById('userScriptEditorModal').getAttribute('aria-busy')==='false'&&!document.getElementById('userScriptEditorSource').disabled");
    // Real renderer validation sees a >1MB draft; no partial source reaches IPC.
    await read("(()=>{const e=document.getElementById('userScriptEditorSource');e.value='x'.repeat(1048577);e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()");
    await wait("document.getElementById('userScriptEditorDraftStatus').textContent.includes('超过')&&!document.getElementById('retryUserScriptEditorDraft').disabled");
    assert.equal((await read("window.siteNest.getUserScriptEditor('script-continuity')")).draft.hasDraft, false);
    await capture("script-oversize-retry");
    const recovered = source("草稿恢复隔离脚本") + "\n// recovered draft";
    await edit("#userScriptEditorSource", recovered);
    await wait("document.getElementById('userScriptEditorDraftStatus').textContent.includes('草稿已保存在本机')");
    assert.equal((await read("window.siteNest.getUserScriptEditor('script-continuity')")).draft.sourceCode, recovered);
    await click("#closeUserScriptEditor"); await wait("!document.getElementById('userScriptEditorModal').classList.contains('is-open')");
    await click('[data-edit-user-script="script-continuity"]');
    await wait(`document.getElementById('userScriptEditorSource').value===${json(recovered)}&&!document.getElementById('userScriptEditorSource').disabled`);
    await capture("script-draft-recovered"); await click("#closeUserScriptEditor");

    // Only this isolated process holds local source-review IPC. The original
    // parser/review service returns each result; nothing installs or runs code.
    await main(`(()=>{const ipc=process.mainModule.require('electron').ipcMain;globalThis.__scriptContinuity={calls:[]};
      for(const channel of ['userscripts:review-created','userscripts:review-pasted']){
        const original=ipc._invokeHandlers.get(channel);ipc.removeHandler(channel);ipc.handle(channel,async(event,payload)=>{
          const call={channel,payload,finished:false};__scriptContinuity.calls.push(call);
          try{await new Promise((resolve,reject)=>{call.release=resolve;call.reject=()=>reject(Error('Isolated obsolete check failed'));});return await original(event,payload);}finally{call.finished=true;}
        });
      }return true;})()`);
    const submit = '#userScriptInstallForm button[type="submit"]';
    const formOpen = "document.getElementById('userScriptInstallModal').classList.contains('is-open')";
    const reviewOpen = "document.getElementById('userScriptReviewModal').classList.contains('is-open')";
    await click("#openCreatedUserScript"); await edit("#userScriptSourceCode", source("第一次新建检查")); await click(submit);
    await wait("__scriptContinuity.calls.length===1", true);
    await edit("#userScriptSourceCode", source("编辑后的新源码"));
    assert.equal(await read("document.querySelector('#userScriptInstallForm button[type=submit]').disabled"), false);
    await click(submit); await wait("__scriptContinuity.calls.length===2", true);
    await main("__scriptContinuity.calls[0].release();true"); await wait("__scriptContinuity.calls[0].finished", true); await pause(100);
    assert.equal(await read(formOpen), true); assert.equal(await read(reviewOpen), false);
    assert.equal(await read("document.querySelector('#userScriptInstallForm button[type=submit]').disabled"), true, "An old completion does not unlock the newer check");
    assert.equal(await read("document.getElementById('userScriptSourceCode').value"), source("编辑后的新源码"));
    await main("__scriptContinuity.calls[1].release();true"); await wait(reviewOpen);
    assert.equal(await read("pendingUserScriptReview.name"), "编辑后的新源码");
    await dismissNotices(); await capture("script-current-source-review");
    await click('#userScriptReviewModal .modal-actions [data-close-modal="userScriptReviewModal"]');

    await click("#openPastedUserScript"); await edit("#userScriptSourceCode", source("将关闭的粘贴检查")); await click(submit);
    await wait("__scriptContinuity.calls.length===3", true);
    await click('#userScriptInstallModal .modal-actions [data-close-modal="userScriptInstallModal"]');
    await wait("Boolean(document.querySelector('#userScriptInstallModal [data-modal-discard]'))");
    await click('#userScriptInstallModal [data-modal-discard]'); await wait(`!(${formOpen})`);
    await click("#openCreatedUserScript"); await edit("#userScriptSourceCode", source("关闭后新建检查")); await click(submit);
    await wait("__scriptContinuity.calls.length===4", true);
    await main("__scriptContinuity.calls[2].reject();true"); await wait("__scriptContinuity.calls[2].finished", true); await pause(100);
    assert.equal(await read(formOpen), true); assert.equal(await read(reviewOpen), false);
    assert.equal(await read("document.querySelector('#userScriptInstallForm button[type=submit]').disabled"), true);
    assert.equal(await read("document.getElementById('toastStack').textContent.includes('脚本检查失败')"), false, "Obsolete failures do not interrupt a newer form");
    await main("__scriptContinuity.calls[3].release();true"); await wait(reviewOpen);
    assert.equal(await read("pendingUserScriptReview.name"), "关闭后新建检查");
    assert.equal(await read("userScriptState.scripts.filter(script=>script.id==='script-continuity'&&script.enabled===false).length"), 1);
    assert.equal(await read("userScriptState.scripts.some(script=>['编辑后的新源码','关闭后新建检查'].includes(script.name))"), false, "Review never silently installs a script");

    // Hold only this isolated confirmation IPC. The failure happens before the
    // original handler; the UI still treats the one-shot token as spent because
    // a real write failure may occur after the main process consumed it.
    await main(`(()=>{const ipc=process.mainModule.require('electron').ipcMain,original=ipc._invokeHandlers.get('userscripts:confirm-install');
      __scriptContinuity.confirmations=[];ipc.removeHandler('userscripts:confirm-install');ipc.handle('userscripts:confirm-install',async(event,token)=>{
        const call={token,finished:false};__scriptContinuity.confirmations.push(call);
        try{const outcome=await new Promise(resolve=>{call.release=resolve;});if(outcome==='fail')throw Error('Isolated installation failure');return await original(event,token);}finally{call.finished=true;}
      });return true;})()`);
    const initialToken = await read("pendingUserScriptReview.reviewToken");
    await click("#confirmUserScriptPermissions"); await click("#confirmUserScriptInstall");
    await wait("__scriptContinuity.confirmations.length===1", true);
    assert.equal(await read("document.getElementById('userScriptReviewModal').getAttribute('aria-busy')"), "true");
    await read("document.getElementById('confirmUserScriptInstall').dispatchEvent(new MouseEvent('click',{bubbles:true}));true");
    await read("window.QiyeModals.requestClose(dom.userScriptReviewModal).then(()=>true)");
    await read("closeModal(dom.userScriptReviewModal);true");
    assert.equal(await read(reviewOpen), true);
    assert.equal(await read("openUserScriptInstall('pasted')"), false);
    assert.equal(await read("renderUserScriptReview({...pendingUserScriptReview,name:'不应替换审核'})"), false);
    assert.equal(await read("pendingUserScriptReview.reviewToken"), initialToken);
    assert.equal(await main("__scriptContinuity.confirmations.length"), 1);
    await capture("script-install-confirmation-pending");
    await main("__scriptContinuity.confirmations[0].release('fail');true");
    await wait("!document.getElementById('retryUserScriptReview').hidden&&!userScriptReviewConfirmBusy");
    assert.equal(await read(reviewOpen), true);
    assert.equal(await read("document.getElementById('confirmUserScriptPermissions').checked"), false);
    assert.equal(await read("document.getElementById('confirmUserScriptInstall').disabled"), true);
    await read("document.getElementById('confirmUserScriptInstall').dispatchEvent(new MouseEvent('click',{bubbles:true}));true");
    assert.equal(await main("__scriptContinuity.confirmations.length"), 1, "An exhausted review never retries its old token");
    await capture("script-install-recheck-required");
    await click("#retryUserScriptReview"); await wait(formOpen);
    assert.equal(await read("document.getElementById('userScriptSourceCode').value"), source("关闭后新建检查"), "Recheck restores the submitted source, not a truncated preview");
    await click(submit); await wait("__scriptContinuity.calls.length===5", true);
    await main("__scriptContinuity.calls[4].release();true"); await wait(reviewOpen);
    const renewedToken = await read("pendingUserScriptReview.reviewToken");
    assert.notEqual(renewedToken, initialToken);
    assert.equal(await read("document.getElementById('confirmUserScriptPermissions').checked"), false);
    assert.equal(await read("document.getElementById('confirmUserScriptInstall').disabled"), true, "Fresh checks still require explicit approval");
    await click("#confirmUserScriptPermissions"); await click("#confirmUserScriptInstall");
    await wait("__scriptContinuity.confirmations.length===2", true);
    assert.equal(await main("__scriptContinuity.confirmations[1].token"), renewedToken);
    // A successful install followed by a rendering failure must not offer
    // another install. Restore the rendering hook after checking that contract.
    await read("window.__originalScriptSnapshot=applyUserScriptSnapshot;applyUserScriptSnapshot=()=>{throw Error('Isolated renderer failure after install');};true");
    await main("__scriptContinuity.confirmations[1].release('pass');true");
    await wait(`!(${reviewOpen})&&!userScriptReviewConfirmBusy`);
    assert.equal(await read("pendingUserScriptReview"), null);
    assert.match(await read("document.querySelector('#userScriptReviewModal .form-save-status').textContent"), /脚本已保存/);
    const installed = await read("window.siteNest.getState().then(state=>state.userScripts.filter(script=>script.name==='关闭后新建检查'))");
    assert.equal(installed.length, 1); assert.equal(installed[0].enabled, false);
    await read("applyUserScriptSnapshot=window.__originalScriptSnapshot;window.siteNest.getUserScripts().then(applyUserScriptSnapshot).then(()=>true)");
    assert.equal(await main("__scriptContinuity.confirmations.length"), 2);
    await fs.writeFile(path.join(artifacts, "userscript-input-continuity-result.json"), json({ version: identity.version, isolatedProfile: true, oversizeRecovery: true, createdCheckIgnoresLaterEdits: true, closedPastedFailureCannotInterruptNewForm: true,
      confirmationExclusive: true, failedInstallRequiresFreshReviewAndConsent: true, savedInstallNeverOfferedAgainAfterRenderFailure: true, syntheticInstallRemainsDisabled: true, noFixtureCodeExecuted: true }));
  } catch (error) {
    if (cdp) try { const shot = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, "userscript-input-continuity-failure.png"), Buffer.from(shot.data, "base64")); } catch {}
    throw error;
  }
});
