const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const { UserScriptEngine, parseUserScript, upsertUserScript } = require("../../electron/userscripts/index.cjs");

const profile = path.resolve(process.env.QIYE_TEST_USER_DATA || "");
assert.equal(path.dirname(profile), path.resolve(os.tmpdir()));
assert.ok(path.basename(profile).startsWith("qiye-userscript-lifecycle-"));
app.setPath("userData", profile);
app.disableHardwareAcceleration();
const baseUrl = new URL(process.env.QIYE_TAB_PROBE_BASE_URL);
assert.equal(baseUrl.hostname, "127.0.0.1");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  await app.whenReady();
  let state = { userScripts: [], userScriptPermissions: [], userScriptExecutions: [], userScriptValues: {}, userScriptVersions: [] };
  const logs = [];
  const install = (id, body) => {
    const source = `// ==UserScript==
// @name ${id}
// @match ${baseUrl.origin}/*
// @run-at document-end
// @grant GM_addStyle
// @grant GM_registerMenuCommand
// ==/UserScript==
${body}`;
    state = upsertUserScript(state, parseUserScript(source, { id, sourceType: "pasted", enabled: true })).state;
  };
  const engine = new UserScriptEngine({ getState: async () => state, recordExecution: async (record) => logs.push(record),
    executionTimeoutMs: 800, commandTimeoutMs: 80, cleanupTimeoutMs: 500, batchTimeoutMs: 1500 });
  const window = new BrowserWindow({ show: false, webPreferences: {
    contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false,
    preload: path.resolve(__dirname, "../../electron/user-script-preload.cjs"),
  } });
  const contents = window.webContents;
  ipcMain.handle("userscripts:runtime", (event, request) => {
    assert.equal(event.sender.id, contents.id);
    assert.equal(event.senderFrame, event.sender.mainFrame);
    return engine.handleRuntimeRequest(event.sender, request);
  });
  contents.on("did-start-navigation", (_event, _url, inPlace, isMainFrame) => { if (isMainFrame && !inPlace) engine.cleanup(contents); });
  contents.on("destroyed", () => engine.cleanup(contents));
  const world = (code) => contents.executeJavaScriptInIsolatedWorld(1001, [{ code }], false);
  const waitFor = async (code) => {
    const deadline = Date.now() + 1500;
    while (Date.now() < deadline) { if (await world(code)) return; await pause(10); }
    throw new Error("Lifecycle fixture readiness timed out");
  };
  const context = { tabId: "fixture-tab", workspaceId: "personal", browserProfileId: "default" };
  try {
    install("resources", `
      globalThis.lifecycleCounts={timer:0,interval:0,frame:0,event:0,observer:0};
      setTimeout(()=>lifecycleCounts.timer++,300);
      setInterval(()=>lifecycleCounts.interval++,10);
      const frame=()=>{lifecycleCounts.frame++;requestAnimationFrame(frame)};requestAnimationFrame(frame);
      document.addEventListener('lifecycle-event',()=>lifecycleCounts.event++);
      new MutationObserver(()=>lifecycleCounts.observer++).observe(document.body,{attributes:true,attributeFilter:['data-wake']});
      GM_addStyle('body { --lifecycle-style: present; }').id='lifecycle-style';
      GM_registerMenuCommand('resource-command',()=>17);
    `);
    install("other", `globalThis.otherEvents=0;document.addEventListener('lifecycle-event',()=>otherEvents++);`);
    install("menu", `GM_registerMenuCommand('answer',()=>42);GM_registerMenuCommand('slow',()=>new Promise(()=>{}));`);
    await contents.loadURL(new URL("/lifecycle?private_query=must-not-log", baseUrl).toString());
    assert.ok((await engine.runAt(contents, context, "document-end")).every((item) => item.ok));
    await waitFor("lifecycleCounts.interval>0");
    assert.equal(engine.commandsFor(contents.id).length, 3);
    assert.equal(await contents.executeJavaScript("typeof globalThis.qiyeUserScriptHost"), "undefined");
    await contents.executeJavaScript("document.dispatchEvent(new Event('lifecycle-event'));document.body.dataset.wake='before';");
    await waitFor("lifecycleCounts.event===1&&lifecycleCounts.observer>0");
    const snapshot = await engine.getPageSnapshot(contents, context);
    const stopped = await engine.stopScript(contents, "resources", { documentId: snapshot.documentId });
    assert.equal(stopped.cleaned, true); assert.equal(stopped.requiresReload, true);
    const stoppedCounts = await world("({...lifecycleCounts})");
    await contents.executeJavaScript("document.dispatchEvent(new Event('lifecycle-event'));document.body.dataset.wake='after';");
    await pause(360);
    assert.deepEqual(await world("({...lifecycleCounts})"), stoppedCounts);
    assert.equal(await contents.executeJavaScript("document.getElementById('lifecycle-style')===null"), true);
    assert.equal(await world("otherEvents"), 2);
    assert.equal(engine.commandsFor(contents.id).some((item) => item.scriptId === "resources"), false);

    const commands = engine.commandsFor(contents.id);
    assert.equal(await engine.executeCommand(contents, "menu", commands.find((item) => item.name === "answer").commandId), 42);
    const slow = commands.find((item) => item.name === "slow").commandId;
    const running = engine.executeCommand(contents, "menu", slow);
    const timedOut = assert.rejects(running, { code: "USERSCRIPT_TIMEOUT" });
    await assert.rejects(engine.executeCommand(contents, "menu", slow), { code: "USERSCRIPT_COMMAND_BUSY" });
    await timedOut;
    assert.equal((await engine.getPageSnapshot(contents, context)).scripts.find((item) => item.scriptId === "menu").status, "timeout");

    install("late", `await new Promise(resolve=>globalThis.releaseLate=resolve);
      document.addEventListener('late-event',()=>globalThis.lateFired=true);
      try { setInterval(()=>{},10); } catch { globalThis.lateTimerBlocked=true; }
      try { GM_addStyle('body{color:red}'); } catch { globalThis.lateStyleBlocked=true; }`);
    const late = engine.runAt(contents, context, "document-end");
    await waitFor("typeof releaseLate==='function'");
    await engine.stopScript(contents, "late");
    await world("releaseLate()");
    await late;
    await waitFor("Boolean(globalThis.lateTimerBlocked&&globalThis.lateStyleBlocked)");
    await contents.executeJavaScript("document.dispatchEvent(new Event('late-event'))");
    assert.equal(await world("Boolean(lateTimerBlocked&&lateStyleBlocked&&!globalThis.lateFired)"), true);

    const oldDocumentId = engine.getDocumentId(contents);
    await contents.loadURL(contents.getURL());
    const refreshed = await engine.getPageSnapshot(contents, context);
    assert.notEqual(refreshed.documentId, oldDocumentId);
    await assert.rejects(engine.stopScript(contents, "other", { documentId: oldDocumentId }), /页面已变化/);
    assert.equal(refreshed.scripts.every((item) => item.status === "waiting"), true);
    assert.doesNotMatch(JSON.stringify(logs), /private_query|must-not-log/);
    console.log(JSON.stringify({ lifecycleProbe: { stoppedResources: true, isolatedOtherScript: true, preservedCommandResult: true,
      commandTimedOut: true, blockedLateResources: true, sameUrlDocumentChanged: true, executionRecords: logs.length } }));
  } finally {
    engine.cleanup(contents);
    if (!window.isDestroyed()) window.destroy();
    ipcMain.removeHandler("userscripts:runtime");
  }
}

run().then(() => app.exit(0), (error) => { console.error(error); app.exit(1); });
