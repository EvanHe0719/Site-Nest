const path = require("node:path");
const { pathToFileURL } = require("node:url");

const KINDS = new Set(["spelling", "sentence", "email"]);
const WORD_MODES = new Set(["all", "new", "review", "wrong", "due"]);
const TITLES = { spelling: "单词拼写", sentence: "英语造句", email: "邮件练习" };
const FLUSH_SCRIPT = "Promise.resolve(window.QiyeEnglishLearning?.flushDrafts?.()).then(value => value === true)";

function checkedContext(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("请选择有效的英语练习类型。");
  const kind = String(input.kind || "spelling");
  if (!KINDS.has(kind)) throw new Error("请选择有效的英语练习类型。");
  const wordMode = String(input.wordMode || "all");
  if (!WORD_MODES.has(wordMode)) throw new Error("请选择有效的单词练习范围。");
  const context = { kind, wordMode, standalone: true };
  for (const key of ["packId", "wordId", "exerciseId"]) {
    if (typeof input[key] === "string" && input[key].length <= 160) context[key] = input[key];
  }
  return Object.freeze(context);
}

function windowBounds(screen, remembered, kind = "spelling") {
  const display = remembered && screen.getDisplayMatching
    ? screen.getDisplayMatching(remembered)
    : screen.getDisplayNearestPoint && screen.getCursorScreenPoint
      ? screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
      : screen.getPrimaryDisplay();
  const area = display.workArea || display.bounds;
  const spelling = kind === "spelling";
  const minWidth = Math.min(spelling ? 360 : 440, area.width), minHeight = Math.min(spelling ? 320 : 420, area.height);
  const width = Math.max(minWidth, Math.min(area.width, Number(remembered?.width) || (spelling ? 560 : 720)));
  const height = Math.max(minHeight, Math.min(area.height, Number(remembered?.height) || (spelling ? 460 : 680)));
  const initialX = Number.isFinite(remembered?.x) ? remembered.x : area.x + (area.width - width) / 2;
  const initialY = Number.isFinite(remembered?.y) ? remembered.y : area.y + (area.height - height) / 2;
  return {
    x: Math.round(Math.max(area.x, Math.min(area.x + area.width - width, initialX))),
    y: Math.round(Math.max(area.y, Math.min(area.y + area.height - height, initialY))),
    width: Math.round(width), height: Math.round(height), minWidth, minHeight,
  };
}

function createEnglishWindowController({ BrowserWindow, screen, app, iconPath, onClosed = () => {}, onBeforeClose, onCloseBlocked, flushTimeoutMs = 3000 }) {
  const entries = new Map(), remembered = new Map();
  const htmlPath = path.resolve(__dirname, "../../renderer/english-window.html");
  const timeoutMs = Math.max(10, Math.min(3000, Number(flushTimeoutMs) || 3000));

  function live(entry) { return Boolean(entry && !entry.window.isDestroyed()); }
  function trustedEntry(event) {
    if (!event?.sender || !event.senderFrame) return null;
    for (const entry of entries.values()) {
      const sender = entry.window.webContents;
      if (!live(entry) || sender.isDestroyed() || sender !== event.sender || event.senderFrame !== sender.mainFrame) continue;
      if (sender.getURL() === entry.url && event.senderFrame.url === entry.url) return entry;
    }
    return null;
  }
  function notifyBlocked(entry, reason) {
    if (!live(entry)) return;
    if (!entry.window.webContents.isDestroyed()) entry.window.webContents.send("english:window-close-blocked", { reason });
    try { Promise.resolve(onCloseBlocked?.({ window: entry.window, reason })).catch(() => {}); } catch { /* Keep the unsaved window open even if reporting fails. */ }
  }
  function flush(entry) {
    if (!live(entry) || entry.crashed) return Promise.resolve(true);
    if (entry.flushing) return entry.flushing;
    entry.flushing = (async () => {
      let timer;
      try {
        const work = (async () => {
          await entry.ready;
          if (!live(entry)) return true;
          if (!await entry.window.webContents.executeJavaScript(FLUSH_SCRIPT, true)) return false;
          return onBeforeClose ? await onBeforeClose({ window: entry.window, reason: "close" }) !== false : true;
        })();
        const result = await Promise.race([work, new Promise(resolve => { timer = setTimeout(() => resolve(false), timeoutMs); })]);
        if (result !== true) notifyBlocked(entry, "草稿尚未保存，窗口已保留。请重试保存后再关闭。");
        return result === true;
      } catch {
        notifyBlocked(entry, "草稿保存失败，窗口已保留。请重试保存后再关闭。");
        return false;
      } finally { clearTimeout(timer); entry.flushing = null; }
    })();
    return entry.flushing;
  }
  async function open(input) {
    const context = checkedContext(input);
    const existing = entries.get(context.kind);
    if (live(existing)) {
      if (existing.crashed && !existing.recovering) {
        existing.recovering = true;
        existing.context = Object.freeze({ ...existing.context, recovered: true });
        existing.ready = Promise.resolve().then(() => existing.window.loadFile(htmlPath, { query: { mode: context.kind } }))
          .then(() => { existing.crashed = false; })
          .finally(() => { existing.recovering = false; });
      }
      await existing.ready;
      if (existing.window.isMinimized()) existing.window.restore();
      existing.window.show(); existing.window.focus();
      return { opened: true, existing: true };
    }
    const url = new URL(pathToFileURL(htmlPath)); url.searchParams.set("mode", context.kind);
    const window = new BrowserWindow({
      ...windowBounds(screen, remembered.get(context.kind), context.kind),
      title: `${TITLES[context.kind]} · 栖页`, icon: iconPath,
      show: false, frame: true, resizable: true, minimizable: true, maximizable: true,
      autoHideMenuBar: true, backgroundColor: "#f3f2ee",
      webPreferences: {
        preload: path.join(__dirname, "window-preload.cjs"),
        contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false,
      },
    });
    window.setMenu?.(null);
    const entry = { window, context, url: url.href, ready: null, flushing: null, allowClose: false, crashed: false, recovering: false };
    entries.set(context.kind, entry);
    const senderId = window.webContents.id;
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", event => event.preventDefault());
    window.webContents.on("will-frame-navigate", event => event.preventDefault());
    window.webContents.on("will-attach-webview", event => event.preventDefault());
    window.webContents.on("render-process-gone", () => { entry.crashed = true; onClosed(senderId, "crashed"); });
    window.on("close", event => {
      // A crashed renderer no longer contains unsaved input to protect. Keeping it
      // open cannot recover that input and would prevent the whole app from exiting.
      if (entry.allowClose || entry.crashed) return;
      event.preventDefault();
      void flush(entry).then(ok => {
        if (!ok || !live(entry)) return;
        entry.allowClose = true;
        window.close();
      });
    });
    const remember = () => {
      if (live(entry) && !window.isMinimized() && !window.isMaximized()) remembered.set(context.kind, window.getBounds());
    };
    window.on("resize", remember); window.on("move", remember);
    window.on("closed", () => {
      if (entries.get(context.kind) === entry) entries.delete(context.kind);
      onClosed(senderId, "closed");
    });
    entry.ready = window.loadFile(htmlPath, { query: { mode: context.kind } });
    try {
      await entry.ready;
      if (!live(entry)) throw new Error("练习窗口已关闭，请重新打开。");
      window.show(); window.focus();
      return { opened: true, existing: false };
    } catch (error) {
      // No renderer can have accepted input when its initial document failed to load.
      if (live(entry)) { entry.allowClose = true; window.close(); }
      throw new Error("英语练习窗口加载失败，请重试。", { cause: error });
    }
  }
  async function flushAll() {
    const results = await Promise.all([...entries.values()].map(flush));
    return results.every(Boolean);
  }
  return {
    open,
    isTrusted: event => Boolean(trustedEntry(event)),
    getContext(event) {
      const entry = trustedEntry(event);
      if (!entry) throw new Error("此窗口不能读取英语练习上下文。");
      return { ...entry.context };
    },
    broadcast(channel, value) {
      if (!["english:changed", "english:review-progress"].includes(channel)) return;
      for (const entry of entries.values()) if (live(entry) && !entry.window.webContents.isDestroyed()) entry.window.webContents.send(channel, value);
    },
    flushAll,
    async closeAll() {
      if (!await flushAll()) return false;
      for (const entry of entries.values()) if (live(entry)) { entry.allowClose = true; entry.window.close(); }
      return true;
    },
    windows: () => [...entries.values()].filter(live).map(entry => entry.window),
  };
}

module.exports = { createEnglishWindowController, windowBounds, checkedContext };
