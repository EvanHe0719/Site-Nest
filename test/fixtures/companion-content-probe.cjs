const assert = require("node:assert/strict");
const { app, BrowserWindow } = require("electron");
const { CompanionPageSummaryExtractor } = require("../../electron/companion/page-summary-extractor.cjs");
const { companionWidgetInstallScript, COMPANION_WIDGET_WORLD_ID } = require("../../electron/companion/page-widget.cjs");

assert.ok(process.env.QIYE_TEST_USER_DATA, "An isolated user-data directory is required");
app.setPath("userData", process.env.QIYE_TEST_USER_DATA);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent('<title>正文测试</title><h1>测试文章</h1><p>明天  上海  将有阵雨。</p><input value="input-secret"><textarea>textarea-secret</textarea><div hidden>hidden-secret</div><div style="display:none">style-secret</div><div contenteditable>editable-secret</div><div data-qiye-companion-host>widget-secret</div>')}`);
    await win.webContents.executeJavaScriptInIsolatedWorld(COMPANION_WIDGET_WORLD_ID, [{ code: companionWidgetInstallScript({ ai: { configured: true } }) }]);
    const extracted = await new CompanionPageSummaryExtractor().extract(win.webContents);
    assert.match(extracted.text, /明天 上海 将有阵雨/);
    assert.doesNotMatch(extracted.text, /secret|我在这里|总结当前网页/);
    assert.equal(extracted.title, "正文测试");
    console.log("COMPANION_CONTENT_OK");
  } finally { win.destroy(); }
  app.exit(0);
}).catch((error) => { console.error(error); app.exit(1); });
