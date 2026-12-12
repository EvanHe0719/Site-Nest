const assert = require("node:assert/strict");
const { app, BrowserWindow } = require("electron");
const { companionWidgetInstallScript, companionWidgetUpdateScript, normalizeCompanionWidgetSnapshot, COMPANION_WIDGET_WORLD_ID } = require("../../electron/companion/page-widget.cjs");

assert.ok(process.env.QIYE_TEST_USER_DATA, "An isolated user-data directory is required");
app.setPath("userData", process.env.QIYE_TEST_USER_DATA);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const execute = code => win.webContents.executeJavaScriptInIsolatedWorld(COMPANION_WIDGET_WORLD_ID, [{ code }]);
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent('<title>Startup fixture</title><h1>网页正文</h1>')}`);
    const input = { settings: { enabled: true, memory: { enabled: true } }, ai: { configured: true },
      memory: { enabled: true, revision: "history-1", count: 400, messages: Array.from({ length: 400 }, (_, index) => ({ id: String(index), role: index % 2 ? "assistant" : "user", content: `fixture-${index} ` + "测试对话。".repeat(200) })) } };
    await execute(`globalThis.statusCalls = 0; globalThis.qiyeCompanionHost = { invoke: async action => { if (action === 'status') { globalThis.statusCalls++; return { ok:true, value:${JSON.stringify(normalizeCompanionWidgetSnapshot(input))} }; } } }; true;`);
    const started = performance.now();
    await execute(companionWidgetInstallScript(input));
    const installMs = performance.now() - started;
    await new Promise(resolve => setTimeout(resolve, 120));
    const beforeOpen = await execute(`({ ...globalThis.__qiyeXiaoxuWidget.inspect(), statusCalls:globalThis.statusCalls })`);
    const initialFrames = win.webContents.mainFrame.framesInSubtree.length;
    console.log(`COMPANION_STARTUP=${JSON.stringify({ installMs, initialFrames, memoryMessages: beforeOpen.memoryMessageCount, statusCalls: beforeOpen.statusCalls })}`);
    assert.equal(initialFrames, 1, "Opening a webpage must not create the unused AI composer frame");
    assert.equal(beforeOpen.memoryMessageCount, 0, "Closed AI panel must not build the conversation DOM");
    assert.equal(beforeOpen.statusCalls, 0, "AI status should be read when the panel is opened");
    await execute("globalThis.__qiyeXiaoxuWidget.togglePanel()");
    await new Promise(resolve => setTimeout(resolve, 150));
    const opened = await execute("globalThis.__qiyeXiaoxuWidget.inspect()");
    assert.equal(opened.memoryMessageCount, 400);
    assert.equal(opened.panelOpen, true);
    assert.equal(win.webContents.mainFrame.framesInSubtree.length, 2);
    assert.equal(await execute("globalThis.statusCalls"), 1);
    await execute(companionWidgetUpdateScript({ settings: input.settings, runtime: { state: "idle" } }));
    assert.equal((await execute("globalThis.__qiyeXiaoxuWidget.inspect()")).memoryMessageCount, 400, "Lightweight runtime updates must preserve loaded conversation history");
    await execute("globalThis.__qiyeXiaoxuWidget.probe('type', {value:'尚未发送的草稿'})");
    await execute("globalThis.__qiyeXiaoxuWidget.togglePanel(); globalThis.__qiyeXiaoxuWidget.togglePanel()");
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal((await execute("globalThis.__qiyeXiaoxuWidget.inspect()")).askValue, "尚未发送的草稿");
    assert.equal(win.webContents.mainFrame.framesInSubtree.length, 2, "Reopening must reuse the composer");
    console.log("COMPANION_STARTUP_OK");
  } finally { win.destroy(); }
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
