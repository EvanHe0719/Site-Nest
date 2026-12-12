// Render the existing page companion, without accounts, to a transparent source asset.
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { companionWidgetInstallScript } = require("../electron/companion/page-widget.cjs");
app.setPath("userData", fs.mkdtempSync(path.join(os.tmpdir(), "qiye-orb-asset-")));
const deadline = setTimeout(() => app.exit(1), 20000);
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, transparent: true, frame: false, width: 288, height: 288, backgroundColor: "#00000000", webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, backgroundThrottling: false } });
  await win.loadURL("data:text/html,<html><body style='margin:0;background:transparent'></body></html>");
  win.webContents.setZoomFactor(4);
  await win.webContents.executeJavaScript(`{
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function(options) { const shadow = attach.call(this, options); window.sourceShadow = shadow; return shadow; };
    void 0;
  }`);
  await win.webContents.executeJavaScript(companionWidgetInstallScript({ settings: { enabled: true }, runtime: { state: "idle" } }));
  await win.webContents.executeJavaScript(`(async () => {
    const host = document.querySelector('[data-qiye-companion-host]');
    host.style.setProperty('right','12px','important');
    host.style.setProperty('bottom','12px','important');
    await new Promise(resolve => setTimeout(resolve, 100));
    for (const animation of sourceShadow.getAnimations()) { animation.pause(); animation.currentTime = animation.animationName === 'blink' || animation.animationName === 'float' ? 0 : 350; }
    // Select one phase of the existing ripple for the small, non-animated header asset.
    for (const halo of sourceShadow.querySelectorAll('.halo.h2,.halo.h3,.halo.h4')) halo.style.display = 'none';
  })()`);
  win.webContents.invalidate();
  await new Promise(resolve => setTimeout(resolve, 150));
  const result = await win.webContents.capturePage();
  fs.writeFileSync(path.join(__dirname, "../assets/companion-emerald.png"), result.toPNG());
  console.log(JSON.stringify({ size: result.getSize(), source: "existing page companion" }));
  clearTimeout(deadline);
  win.destroy(); app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
