const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const root = path.resolve(__dirname, "../.."), pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test("history keeps submitted filters and valid pagination across slow reads, failures, retries and empty results", { timeout: 90000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-history-navigation-"));
  const state = createInitialState({ defaultSites: [] });
  state.browsingHistory = Array.from({ length: 125 }, (_, i) => ({ id: `history-${i}`, title: `${i < 3 ? "特别" : "普通"}历史记录 ${i}`,
    url: `http://127.0.0.1:9/history-${i}`, workspaceId: "personal", lastVisitedAt: new Date(Date.UTC(2026, 8, 21, 12, 0, 0) - i * 1000).toISOString(), useCount: 1 }));
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts"); await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1060", QIYE_CAPTURE_HEIGHT: "760" },
  });
  let log = "", exited = false, cdp, inspector;
  child.stdout.on("data", chunk => { log += chunk; }); child.stderr.on("data", chunk => { log += chunk; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 80000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, "history-navigation.log"), log);
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot);
    assert.ok(path.basename(profile).startsWith("qiye-history-navigation-"));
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
  const evaluate = async (connection, expression) => { const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value; };
  const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
  const wait = async expression => { for (let i = 0; i < 220; i++) { if (await read(expression)) return; await pause(40); } throw Error(`Timed out: ${expression}; ${await read("document.getElementById('historyStatus').textContent")}`); };
  const edit = (id, value) => read(`(()=>{const field=document.getElementById(${JSON.stringify(id)});field.value=${JSON.stringify(value)};field.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  const click = id => read(`document.getElementById(${JSON.stringify(id)}).click();true`);
  const submit = () => read("document.getElementById('historyFilters').requestSubmit();true");
  const capture = async name => { const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `${name}.png`), Buffer.from(image.data, "base64")); };
  await cdp.call("Page.bringToFront");
  await wait("typeof appInitialization !== 'undefined'"); await read("appInitialization.then(()=>true)");
  const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath})");
  assert.equal(path.resolve(identity.profile), path.resolve(profile));
  if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
  await main(`(()=>{
    const ipc=process.mainModule.require('electron').ipcMain,original=ipc._invokeHandlers.get('history:query');
    globalThis.__historyProbe={mode:'pass',calls:[],release:[]};
    ipc.removeHandler('history:query');ipc.handle('history:query',async(event,input)=>{
      const mode=__historyProbe.mode;__historyProbe.calls.push(input);
      if(mode==='hold')await new Promise(resolve=>__historyProbe.release.push(resolve));
      if(mode==='fail')throw Error('Isolated read failure C:\\fixture\\internal.json');
      if(mode==='empty')return {total:0,items:[]};
      return original(event,input);
    });return true;
  })()`);
  await read("navigateTo('history');true"); await wait("document.getElementById('historyPagination').textContent==='1–50 / 125'");
  await edit("historyQuery", "特别");
  assert.match(await read("document.getElementById('historyFilterHint').textContent"), /尚未|已修改/);
  const initialCalls = await main("__historyProbe.calls.length");
  await main("__historyProbe.mode='hold';true");
  await read("document.getElementById('nextHistory').click();document.getElementById('nextHistory').click();true");
  await wait("document.getElementById('historyList').inert");
  assert.equal(await main("__historyProbe.calls.length"), initialCalls + 1);
  assert.deepEqual(await main("({query:__historyProbe.calls.at(-1).query,offset:__historyProbe.calls.at(-1).offset})"), { query: "", offset: 50 });
  assert.equal(await read("document.getElementById('historyPagination').textContent"), "1–50 / 125");
  assert.equal(await read("document.getElementById('previousHistory').disabled && document.getElementById('nextHistory').disabled"), true);
  await capture("history-loading");
  await main("__historyProbe.mode='pass';__historyProbe.release.splice(0).forEach(resolve=>resolve());true");
  await wait("document.getElementById('historyPagination').textContent==='51–100 / 125'");
  assert.equal(await read("document.getElementById('historyQuery').value"), "特别");
  await click("nextHistory"); await wait("document.getElementById('historyPagination').textContent==='101–125 / 125'");
  // A newer submitted query wins over an earlier request finishing later.
  await main("__historyProbe.mode='hold';true"); await edit("historyQuery", "普通"); await submit();
  await wait("document.getElementById('historyList').inert");
  await main("__historyProbe.mode='pass';true"); await edit("historyQuery", "特别"); await submit();
  await wait("document.getElementById('historyPagination').textContent==='1–3 / 3'");
  await main("__historyProbe.release.splice(0).forEach(resolve=>resolve());true"); await pause(150);
  assert.equal(await read("document.getElementById('historyPagination').textContent"), "1–3 / 3");
  // Failed queries keep both typed filters and the last successful result.
  await main("__historyProbe.mode='fail';true"); await edit("historyQuery", "历史"); await submit();
  await wait("!document.getElementById('retryHistory').hidden");
  assert.equal(await read("document.getElementById('historyPagination').textContent"), "1–3 / 3");
  assert.equal(await read("document.getElementById('historyQuery').value"), "历史");
  assert.equal(await read("document.getElementById('historyStatus').textContent.includes('fixture')"), false);
  await capture("history-read-error");
  const failedCalls = await main("__historyProbe.calls.length");
  await main("__historyProbe.mode='hold';true"); await click("retryHistory"); await click("retryHistory");
  assert.equal(await main("__historyProbe.calls.length"), failedCalls + 1);
  await main("__historyProbe.mode='pass';__historyProbe.release.splice(0).forEach(resolve=>resolve());true");
  await wait("document.getElementById('historyPagination').textContent==='1–50 / 125'");
  // Invalid dates stop at the form rather than issuing a failing IPC query.
  const validCalls = await main("__historyProbe.calls.length");
  await edit("historyFrom", "2026-09-22"); await edit("historyTo", "2026-09-21"); await submit();
  assert.equal(await main("__historyProbe.calls.length"), validCalls);
  assert.equal(await read("document.getElementById('historyTo').validity.customError"), true);
  assert.match(await read("document.getElementById('historyStatus').textContent"), /结束日期不能早于/);
  await click("resetHistory"); await wait("document.getElementById('historyList').getAttribute('aria-busy')==='false'");
  await edit("historyQuery", "没有这条网页记录"); await submit();
  await wait("document.getElementById('historyPagination').textContent==='0–0 / 0'");
  assert.match(await read("document.getElementById('historyList').textContent"), /没有符合条件/);
  await capture("history-empty-compact");
  assert.equal(await read("document.documentElement.scrollWidth <= innerWidth"), true);
  await read("document.querySelector('[data-action-id=\"history.reset-empty\"]').click();true");
  await wait("document.getElementById('historyPagination').textContent==='1–50 / 125'");
  assert.equal(await read("document.getElementById('historyQuery').value"), "");
  await capture("history-restored-compact");
  await main("__historyProbe.mode='empty';true"); await click("resetHistory");
  await wait("document.getElementById('historyPagination').textContent==='0–0 / 0'");
  assert.match(await read("document.getElementById('historyList').textContent"), /还没有浏览记录/);
  assert.equal(await read("Boolean(document.querySelector('[data-action-id=\"history.reset-empty\"]'))"), false);
  await main("process.mainModule.require('electron').app.quit();true"); inspector.close(); inspector = null;
});
