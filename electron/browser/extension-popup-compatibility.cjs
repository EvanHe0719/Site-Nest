const BITWARDEN_ID = "nngceckbapebfimnlniiiahkandclblb";
const sized = new WeakSet();

function attachExtensionPopupSizing(popup, getWorkArea) {
  const win = popup?.browserWindow;
  if (!win || sized.has(popup)) return;
  sized.add(popup);
  const contents = win.webContents;
  const setSize = popup.setSize.bind(popup);
  let preferred;
  const onPreferred = (_event, size) => { preferred = { ...size }; };
  contents.prependListener("preferred-size-changed", onPreferred);
  popup.setSize = size => {
    if (win.isDestroyed()) return;
    let next = { ...size };
    // The upstream load() fallback (25x25) must not overwrite an earlier layout report.
    if (next.width <= 25 && next.height <= 25 && preferred) next = { ...preferred };
    // Bitwarden uses a viewport-sized SPA; measuring its loading skeleton traps it
    // in a short viewport. Match Chrome's full popup viewport, without reading DOM.
    if (popup.extensionId === BITWARDEN_ID) {
      next.width = Math.max(400, next.width || 0);
      next.height = Math.max(600, next.height || 0);
    }
    const area = getWorkArea(win.getBounds());
    setSize({ width: Math.min(next.width, area.width), height: Math.min(next.height, area.height) });
  };
  const clampPosition = point => {
    if (win.isDestroyed()) return;
    const bounds = win.getBounds();
    const area = getWorkArea(bounds);
    point.x = Math.max(area.x, Math.min(point.x, area.x + area.width - bounds.width));
    point.y = Math.max(area.y, Math.min(point.y, area.y + area.height - bounds.height));
  };
  popup.on("will-move", clampPosition);
  win.once("closed", () => {
    // BrowserWindow.webContents is unavailable once its native window is closed.
    contents.removeListener("preferred-size-changed", onPreferred);
    popup.removeListener("will-move", clampPosition);
  });
  void popup.whenReady().then(() => {
    if (win.isDestroyed() || popup.isDestroyed()) return;
    popup.setSize(preferred || win.getBounds());
    popup.updatePosition();
    if (popup.hidden) popup.show();
  }).catch(() => { /* Upstream owns navigation failure presentation. */ });
}

function validateExtensionPopoutUrl(extensionId, details = {}) {
  if (!/^[a-p]{32}$/.test(extensionId) || details.type !== "popup" || typeof details.url !== "string") {
    throw new Error("Only a single extension-owned popup is supported");
  }
  const url = new URL(details.url);
  if (url.protocol !== "chrome-extension:" || url.hostname !== extensionId || url.username || url.password) {
    throw new Error("Extension popup must remain within the requesting extension");
  }
  return url.href;
}

function installExtensionPopoutWindows(layer, { BrowserWindow, getWorkArea, getParent, attachDevTools }) {
  const { ctx, api } = layer;
  const owned = new Map();
  const originalDetails = api.windows.createWindowDetails.bind(api.windows);
  api.windows.createWindowDetails = win => {
    const result = originalDetails(win);
    if (owned.has(win)) result.type = "popup";
    return result;
  };
  // Register through the existing router: its extension-context/session validation stays intact.
  ctx.router.handle("windows.create", async (event, details = {}) => {
    const id = event.extension?.id;
    const url = validateExtensionPopoutUrl(id, details);
    if (!ctx.session.extensions.getExtension(id)) throw new Error("Extension is not loaded in this session");
    if (owned.size >= 4) throw new Error("Close an existing extension popup first");
    const parent = getParent();
    if (!parent || parent.isDestroyed()) throw new Error("No available application window");
    const area = getWorkArea(parent.getBounds());
    const bounded = (value, fallback, min, max) => Math.min(max, Math.max(min, Number.isFinite(value) ? Math.round(value) : fallback));
    const width = bounded(details.width, 420, Math.min(300, area.width), Math.min(800, area.width));
    const height = bounded(details.height, 600, Math.min(300, area.height), Math.min(800, area.height));
    const left = bounded(details.left, area.x + (area.width - width) / 2, area.x, area.x + area.width - width);
    const top = bounded(details.top, area.y + (area.height - height) / 2, area.y, area.y + area.height - height);
    const win = new BrowserWindow({ parent, show: false, width, height, x: left, y: top,
      title: "扩展窗口", autoHideMenuBar: true, backgroundColor: "#ffffff",
      webPreferences: { session: ctx.session, sandbox: true, contextIsolation: true, nodeIntegration: false } });
    owned.set(win, id);
    const contents = win.webContents;
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    const guard = (navigationEvent, target) => {
      try { validateExtensionPopoutUrl(id, { type: "popup", url: target }); }
      catch { navigationEvent.preventDefault(); }
    };
    contents.on("will-navigate", guard);
    contents.on("will-redirect", guard);
    layer.addTab(contents, win);
    attachDevTools({ browserWindow: win, extensionId: id });
    win.once("closed", () => {
      owned.delete(win);
      layer.removeTab(contents);
      if (ctx.store.lastFocusedWindowId === win.id) {
        const fallback = ctx.store.getWindowById(parent.id) || [...ctx.store.windows].find(candidate => !candidate.isDestroyed());
        ctx.store.lastFocusedWindowId = fallback?.id;
      }
    });
    try {
      await contents.loadURL(url);
      if (win.isDestroyed()) throw new Error("Extension popup closed during loading");
      if (details.focused === false) win.showInactive(); else win.show();
      return api.windows.createWindowDetails(win);
    } catch (error) { if (!win.isDestroyed()) win.destroy(); throw error; }
  });
  ctx.session.extensions.on("extension-unloaded", (_event, extension) => {
    for (const [win, id] of owned) if (extension.id === id && !win.isDestroyed()) win.destroy();
  });
}

module.exports = { BITWARDEN_ID, attachExtensionPopupSizing, validateExtensionPopoutUrl, installExtensionPopoutWindows };
