// User-triggered diagnostics for the focused extension popup only.
// No remote debugging listener, login automation or console export is enabled.
const attached = new WeakSet();

function attachExtensionDevTools(popup) {
  const contents = popup?.browserWindow?.webContents;
  if (!contents || contents.isDestroyed() || attached.has(contents)) return;
  attached.add(contents);
  contents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || input.isAutoRepeat || contents.isDestroyed()) return;
    const key = String(input.key || "").toLowerCase();
    const f12 = key === "f12" && !input.control && !input.shift && !input.alt && !input.meta;
    const inspect = key === "i" && input.control && input.shift && !input.alt && !input.meta;
    if (!f12 && !inspect) return;
    let url;
    try { url = new URL(contents.getURL()); } catch { return; }
    if (url.protocol !== "chrome-extension:" || url.hostname !== popup.extensionId) return;
    event.preventDefault();
    if (contents.isDevToolsOpened()) contents.closeDevTools();
    else contents.openDevTools({ mode: "detach" });
  });
}

module.exports = { attachExtensionDevTools };
