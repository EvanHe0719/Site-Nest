const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const root = path.resolve(__dirname, "../.."), pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test("conversation lists retain honest state across read failures and cancellation failures stay retryable in the actual renderer", { timeout: 100000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-conversation-requests-"));
  const state = createInitialState({ defaultSites: [] });
  state.companionConversations = Array.from({ length: 125 }, (_, i) => ({ id: `topic-${i}`, workspaceId: "personal", title: `${i < 3 ? "特别" : "普通"}主题 ${i}`, pinned: false, archived: false, deletedAt: null,
    createdAt: new Date(Date.UTC(2026, 8, 21, 12) - i * 1000).toISOString(), updatedAt: new Date(Date.UTC(2026, 8, 21, 12) - i * 1000).toISOString() }));
  state.companionRuntimeState = { ...state.companionRuntimeState, activeConversations: { personal: "topic-0" } };
  state.uiSettings.companion.memory.enabled = true;
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts"); await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const env = { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1060", QIYE_CAPTURE_HEIGHT: "760" };
  delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env,
  });
  let log = "", exited = false, cdp, inspector;
  child.stdout.on("data", chunk => { log += chunk; }); child.stderr.on("data", chunk => { log += chunk; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 90000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, "conversation-request-state.log"), log);
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot);
    assert.ok(path.basename(profile).startsWith("qiye-conversation-requests-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  let target, mainURL;
  for (let i = 0; i < 220; i++) {
    assert.equal(exited, false, log);
    const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1]; mainURL = log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
    if (ws && mainURL) { const targets = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json(); target = targets.find(item => /renderer[\\/]index\.html/.test(item.url)); if (target) break; }
    await pause(80);
  }
  assert.ok(target && mainURL, log); cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
  cdp.on("Runtime.exceptionThrown", event => { log += `\nRenderer exception: ${event.exceptionDetails?.exception?.description || event.exceptionDetails?.text || "unknown"}\n`; });
  await cdp.call("Runtime.enable");
  const evaluate = async (connection, expression) => { const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value; };
  const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
  const wait = async (expression, inMain = false) => { for (let i = 0; i < 220; i++) { if (await (inMain ? main(expression) : read(expression))) return; await pause(40); } throw Error(`Timed out: ${expression}; ${JSON.stringify(await read("({list:document.getElementById('conversationListStatus').textContent,status:document.getElementById('conversationStatus').textContent,draft:document.getElementById('conversationDraftStatus').textContent,library:typeof QiyeLibrary,route:currentRoute})"))}`); };
  const edit = (id, value) => read(`(()=>{const field=document.getElementById(${JSON.stringify(id)});field.value=${JSON.stringify(value)};field.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  const click = id => read(`document.getElementById(${JSON.stringify(id)}).click();true`);
  const capture = async name => { const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `${name}.png`), Buffer.from(image.data, "base64")); };
  const count = "document.querySelectorAll('#conversationList [data-conversation-id]').length";
  await cdp.call("Page.bringToFront");
  await wait("typeof appInitialization !== 'undefined'"); await read("appInitialization.then(()=>true)");
  // app.js initializes before the later library scripts finish loading. Wait
  // for the actual UI module, otherwise an early navigateTo uses its optional
  // activation hook before it exists and leaves an unopened empty list.
  await wait("document.readyState==='complete'&&typeof window.QiyeLibrary?.activate==='function'");
  const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath,version:process.mainModule.require('electron').app.getVersion()})");
  assert.equal(path.resolve(identity.profile), path.resolve(profile)); assert.equal(identity.version, require("../../package.json").version);
  if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
  // Delay/fail only isolated IPC reads. The original conversation service still
  // supplies every list, selection, draft and metadata mutation below.
  await main(`(()=>{
    const ipc=process.mainModule.require('electron').ipcMain,original=ipc._invokeHandlers.get('companion:conversations');
    globalThis.__conversationRequests={mode:'pass',calls:[],release:[],asks:[],cancelCalls:0,cancelMode:'fail',cancelRelease:[]};
    ipc.removeHandler('companion:conversations');ipc.handle('companion:conversations',async(event,input)=>{
      if(input.action!=='list')return original(event,input);
      const mode=__conversationRequests.mode;__conversationRequests.calls.push(input);
      if(mode.startsWith('hold'))await new Promise(resolve=>__conversationRequests.release.push(resolve));
      if(mode.includes('fail'))throw Error('Isolated read failure C:\\fixture\\internal.json');
      return original(event,input);
    });
    // Deterministic held answers test renderer recovery without an external AI
    // account. The normal cancellation service has separate integration coverage.
    ipc.removeHandler('companion:ask');ipc.handle('companion:ask',async(event,input)=>new Promise(resolve=>{
      __conversationRequests.asks.push({input,finish:async()=>resolve({ok:false,error:{code:'CANCELLED',message:'已停止生成'},value:await original(event,{action:'detail',id:input.conversationId,workspaceId:input.workspaceId})})});
      event.sender.send('companion:chat-progress',{requestId:input.requestId,conversationId:input.conversationId,workspaceId:input.workspaceId,text:'隔离回答正在生成，等候停止。'});
    }));
    ipc.removeHandler('companion:cancel-ai');ipc.handle('companion:cancel-ai',async()=>{
      __conversationRequests.cancelCalls++;const mode=__conversationRequests.cancelMode;
      if(mode==='hold-fail')await new Promise(resolve=>__conversationRequests.cancelRelease.push(resolve));
      if(mode.includes('fail'))throw Error('Isolated cancellation failure C:\\fixture\\private.json');
      await __conversationRequests.asks.at(-1).finish();return {ok:true,cancelled:true};
    });return true;
  })()`);
  await read("navigateTo('conversations');true"); await wait(`${count}===50&&!document.getElementById('conversationInput').disabled`);
  const firstCalls = await main("__conversationRequests.calls.length");
  await main("__conversationRequests.mode='hold-fail';true");
  await read("document.getElementById('moreConversations').click();document.getElementById('moreConversations').click();true");
  await wait("document.getElementById('conversationList').inert");
  assert.equal(await main("__conversationRequests.calls.length"), firstCalls + 1);
  assert.equal(await read(count), 50); assert.equal(await read("document.getElementById('moreConversations').disabled"), true);
  await capture("conversation-list-loading");
  await main("__conversationRequests.release.splice(0).forEach(resolve=>resolve());true");
  await wait("!document.getElementById('retryConversationList').hidden");
  assert.equal(await read(count), 50);
  const failedLimit = await main("__conversationRequests.calls.at(-1).limit"); assert.equal(failedLimit, 100);
  await main("__conversationRequests.mode='hold';true"); await click("retryConversationList"); await click("retryConversationList");
  assert.equal(await main("__conversationRequests.calls.length"), firstCalls + 2);
  await main("__conversationRequests.mode='pass';__conversationRequests.release.splice(0).forEach(resolve=>resolve());true");
  await wait(`${count}===100&&!document.getElementById('conversationList').inert`);
  await main("__conversationRequests.mode='fail';true");
  const inputState = await read(`(()=>{
    const field=document.getElementById('conversationSearch'),list=document.getElementById('conversationList'),more=document.getElementById('moreConversations');
    const before=document.getElementById('conversationTitle').textContent;
    field.value='特别';field.dispatchEvent(new Event('input',{bubbles:true}));
    list.querySelectorAll('[data-conversation-id]')[1].click();more.click();
    return {inert:list.inert,moreDisabled:more.disabled,status:document.getElementById('conversationListStatus').textContent,title:document.getElementById('conversationTitle').textContent,before};
  })()`);
  assert.equal(inputState.inert, true); assert.equal(inputState.moreDisabled, true);
  assert.match(inputState.status, /输入完成后搜索/); assert.equal(inputState.title, inputState.before);
  await wait("!document.getElementById('retryConversationList').hidden");
  assert.equal(await read(count), 100); assert.match(await read("document.getElementById('conversationListStatus').textContent"), /上次列表/);
  assert.equal(await read("document.getElementById('conversationListStatus').textContent.includes('fixture')"), false);
  await capture("conversation-list-query-error");
  await main("__conversationRequests.mode='pass';true"); await click("retryConversationList"); await wait(`${count}===3&&!document.getElementById('conversationList').inert`);
  assert.equal(await main("__conversationRequests.calls.at(-1).limit"), 50);
  await main("__conversationRequests.mode='hold-fail';true"); await edit("conversationSearch", "普通"); await wait("__conversationRequests.release.length===1", true);
  await main("__conversationRequests.mode='pass';true"); await edit("conversationSearch", "特别"); await wait(`${count}===3&&!document.getElementById('conversationList').inert`);
  await main("__conversationRequests.release.splice(0).forEach(resolve=>resolve());true"); await pause(150);
  assert.equal(await read("document.getElementById('retryConversationList').hidden"), true);
  // The metadata write succeeds even if its subsequent list refresh fails.
  await main("__conversationRequests.mode='fail';true"); await click("pinConversation");
  await wait("!document.getElementById('retryConversationList').hidden&&!document.getElementById('pinConversation').disabled");
  assert.match(await read("document.getElementById('conversationStatus').textContent"), /已置顶/);
  assert.equal(await read("window.siteNest.conversations({action:'detail',id:'topic-0',workspaceId:'personal'}).then(value=>value.thread.pinned)"), true);
  await main("__conversationRequests.mode='pass';true"); await click("retryConversationList"); await wait("!document.getElementById('conversationList').inert");
  const send = async text => { await edit("conversationInput", text); await read("document.getElementById('conversationForm').requestSubmit();true"); await wait("!document.getElementById('stopConversation').hidden"); };
  await send("停止失败后可重试的隔离问题"); await wait("__conversationRequests.asks.length===1", true);
  await click("stopConversation"); await wait("!document.getElementById('stopConversation').disabled&&document.getElementById('conversationStatus').textContent.includes('再次点击')");
  assert.equal(await read("document.getElementById('conversationStatus').textContent.includes('fixture')"), false);
  await capture("conversation-stop-retry");
  await main("__conversationRequests.cancelMode='pass';true"); await click("stopConversation"); await wait("document.getElementById('stopConversation').hidden");
  await send("旧取消请求稍后失败"); await wait("__conversationRequests.asks.length===2", true);
  await main("__conversationRequests.cancelMode='hold-fail';true"); await click("stopConversation"); await wait("__conversationRequests.cancelRelease.length===1", true);
  await main("__conversationRequests.asks.at(-1).finish().then(()=>true)"); await wait("document.getElementById('stopConversation').hidden");
  await send("新一轮不受旧取消错误影响"); await wait("__conversationRequests.asks.length===3", true);
  await main("__conversationRequests.cancelRelease.splice(0).forEach(resolve=>resolve());true"); await pause(150);
  assert.equal(await read("document.getElementById('stopConversation').disabled"), false);
  assert.match(await read("document.getElementById('conversationStatus').textContent"), /正在生成/);
  await main("__conversationRequests.cancelMode='pass';true"); await click("stopConversation"); await wait("document.getElementById('stopConversation').hidden");
  assert.equal(await read("document.documentElement.scrollWidth<=innerWidth"), true);
  await main("process.mainModule.require('electron').app.quit();true"); inspector.close(); inspector = null;
});
