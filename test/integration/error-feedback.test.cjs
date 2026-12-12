const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const root = path.resolve(__dirname, "../.."), pause = ms => new Promise(resolve => setTimeout(resolve, ms)), literal = JSON.stringify;

test("error feedback hides raw IPC details, preserves live inputs and retries read actions only after explicit clicks", { timeout: 90000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-error-feedback-"));
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(createInitialState({ defaultSites: [] })));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1060", QIYE_CAPTURE_HEIGHT: "820" },
  });
  let log = "", exited = false, spawnError, cdp, inspector;
  child.stdout.on("data", data => { log += data; }); child.stderr.on("data", data => { log += data; }); child.once("error", error => { spawnError = error; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 80000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, "error-feedback.log"), log);
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-error-feedback-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  let target, mainURL;
  for (let i = 0; i < 220; i++) {
    if (spawnError) throw spawnError; assert.equal(exited, false, log);
    const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1]; mainURL = log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
    if (ws && mainURL) { const pages = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json(); target = pages.find(page => /renderer[\\/]index\.html/.test(page.url)); if (target) break; }
    await pause(80);
  }
  assert.ok(target && mainURL, log); cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
  const evaluate = async (connection, expression) => { const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value; };
  const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
  const wait = async (expression, onMain = false) => { for (let i = 0; i < 180; i++) { if (await (onMain ? main(expression) : read(expression))) return; await pause(40); } throw new Error("Timed out: " + expression); };
  const click = async selector => {
    const point = await read(`(()=>{const e=document.querySelector(${literal(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`); assert.ok(point, selector);
    for (const type of ["mousePressed", "mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 }); await pause(70);
  };
  const capture = async name => { const result = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `error-feedback-${name}.png`), Buffer.from(result.data, "base64")); };
  const noRaw = message => assert.doesNotMatch(message, /remote method|Error:|C:[\\/]|fixture-secret|fixture\.invalid|token=|401|Unexpected/);
  try {
    await wait("typeof appInitialization!=='undefined'"); await read("appInitialization.then(()=>true)");
    const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile));
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    // Read-only IPC failures are injected solely in this isolated child process.
    // The real settings, customer save and authorization handlers are never run.
    await main(`(()=>{
      const ipc=process.mainModule.require('electron').ipcMain;
      globalThis.__errors={runtimeMode:'fail',listMode:'hold',auditMode:'hold',runtime:0,list:0,audit:0,saves:0};
      for(const [kind,channel] of [['runtime','system:runtime-location'],['list','customer-shortcuts:list'],['audit','ui-actions:audit']]){
        const original=ipc._invokeHandlers.get(channel);if(!original)throw Error('Missing '+channel);
        ipc.removeHandler(channel);ipc.handle(channel,async(event,input)=>{
          __errors[kind]++;while(__errors[kind+'Mode']==='hold')await new Promise(r=>setTimeout(r,20));
          if(__errors[kind+'Mode']==='fail')throw Error(kind==='audit'?'HTTP 401 Unauthorized https://fixture.invalid/?token=fixture-secret':'Unexpected 读取失败 C:/fixture-secret/data.json');
          return original(event,input);
        });
      }
      const original=ipc._invokeHandlers.get('customer-shortcuts:save');
      ipc.removeHandler('customer-shortcuts:save');ipc.handle('customer-shortcuts:save',async(event,input)=>{__errors.saves++;return original(event,input);});
      return true;
    })()`);
    await cdp.call("Page.reload", {});
    await wait("__errors.runtime===1", true);
    await wait("typeof appInitialization!=='undefined'"); await read("appInitialization.then(()=>true)");
    await read("navigateTo('settings?section=about&panel=runtime-location');true");
    await wait("document.getElementById('retryRuntimeLocationButton')?.checkVisibility()&&!document.getElementById('retryRuntimeLocationButton').disabled");
    let feedback = await read("document.getElementById('runtimeLocationStatus').textContent");
    assert.match(feedback, /程序位置读取失败.*重试读取程序位置/); noRaw(feedback);
    assert.doesNotMatch(feedback, /已保存|已保留|网络|授权/);
    assert.equal(await main("__errors.runtime"), 1);
    await pause(250); assert.equal(await main("__errors.runtime"), 1, "failure must not retry itself");
    await main("__errors.runtimeMode='hold';true"); await click("#retryRuntimeLocationButton");
    assert.equal(await main("__errors.runtime"), 2);
    assert.equal(await read("document.getElementById('retryRuntimeLocationButton').disabled"), true);
    await read("document.getElementById('retryRuntimeLocationButton').click();true");
    assert.equal(await main("__errors.runtime"), 2, "duplicate retry must not run another request");
    await main("__errors.runtimeMode='fail';true");
    await wait("!document.getElementById('retryRuntimeLocationButton').disabled&&document.getElementById('runtimeLocationStatus').textContent.includes('读取失败')");
    await capture("runtime-retry");
    await main("__errors.runtimeMode='pass';true"); await click("#retryRuntimeLocationButton");
    await wait("document.getElementById('retryRuntimeLocationButton').hidden&&!document.getElementById('openRuntimeDirectoryButton').disabled");
    assert.equal(await main("__errors.runtime"), 3);

    await read("window.QiyeCustomerShortcuts.show({query:'搜索条件',add:true});true");
    await read("window.QiyeFormDrafts.session(document.getElementById('customerShortcutsModal')).ready.then(()=>true)");
    await read("document.getElementById('customerShortcutName').value='未提交的客户';document.getElementById('customerShortcutUrl').value='http://127.0.0.1:4174/?appPage=credentials&customerId=167';document.getElementById('customerShortcutName').dispatchEvent(new Event('input',{bubbles:true}));true");
    await wait("document.querySelector('#customerShortcutList[aria-busy=true]')!==null");
    await main("__errors.listMode='fail';true");
    await wait("document.querySelector('[data-customer-feedback-action=retry-list]:not(:disabled)')!==null");
    feedback = await read("document.getElementById('customerShortcutFeedback').textContent");
    assert.match(feedback, /客户入口读取失败.*搜索条件已保留.*重试读取/); noRaw(feedback);
    assert.equal(await read("document.getElementById('customerShortcutName').value"), "未提交的客户");
    assert.equal(await read("document.getElementById('customerShortcutSearch').value"), "搜索条件");
    assert.equal(await main("__errors.saves"), 0);
    await main("__errors.listMode='hold';true"); await click("[data-customer-feedback-action=retry-list]");
    await wait("__errors.list===2", true);
    await read("document.querySelector('[data-customer-feedback-action=retry-list]')?.click();true");
    assert.equal(await main("__errors.list"), 2);
    await main("__errors.listMode='fail';true");
    await wait("document.querySelector('[data-customer-feedback-action=retry-list]:not(:disabled)')!==null");
    await capture("customer-input");
    await main("__errors.listMode='pass';true"); await click("[data-customer-feedback-action=retry-list]");
    await wait("!document.getElementById('customerShortcutList').hasAttribute('aria-busy')&&document.getElementById('customerShortcutFeedback').hidden");
    assert.equal(await read("document.getElementById('customerShortcutName').value"), "未提交的客户");
    assert.equal(await main("__errors.saves"), 0);

    // Toast uses the common formatter and the existing action execution guard.
    // No input is saved or discarded by a read retry.
    await read(`showToast('界面检查未完成',${literal("Error invoking remote method 'ui-actions:audit': Error: HTTP 401 Unauthorized https://fixture.invalid/?token=fixture-secret")},'error',{key:'safe-error',actionLabel:'重试检查',actionCallback:()=>window.siteNest.auditUIActions()});true`);
    feedback = await read("document.querySelector('[data-toast-key=safe-error]').textContent");
    noRaw(feedback); assert.match(feedback, /授权未通过/); assert.doesNotMatch(feedback, /已保存|已保留/);
    assert.equal(await main("__errors.audit"), 0);
    await click("[data-toast-key=safe-error] .toast-action");
    await read("document.querySelector('[data-toast-key=safe-error] .toast-action').click();true");
    assert.equal(await main("__errors.audit"), 1);
    assert.equal(await read("document.querySelector('[data-toast-key=safe-error]').getAttribute('aria-busy')"), "true");
    await main("__errors.auditMode='fail';true");
    await wait("!document.querySelector('[data-toast-key=safe-error] .toast-action').disabled");
    feedback = await read("document.querySelector('[data-toast-key=safe-error]').textContent"); noRaw(feedback);
    assert.match(feedback, /授权未通过.*点击按钮重试/);
    assert.equal(await read("document.getElementById('customerShortcutName').value"), "未提交的客户");
    await main("__errors.auditMode='pass';true"); await click("[data-toast-key=safe-error] .toast-action");
    await wait("!document.querySelector('[data-toast-key=safe-error]')");
    assert.equal(await main("__errors.audit"), 2);
    assert.equal(await main("__errors.saves"), 0);
    await fs.writeFile(path.join(artifacts, "error-feedback-result.json"), JSON.stringify({ passed: true, version: require("../../package.json").version, isolated: true, identity }, null, 2));
    await main("setImmediate(()=>process.mainModule.require('electron').app.quit());true"); inspector.close(); inspector = null;
    await Promise.race([exit, pause(7000)]); assert.equal(exited, true, "isolated app must exit normally");
  } catch (error) { if (cdp) try { await capture("failure"); } catch {} throw error; }
});
