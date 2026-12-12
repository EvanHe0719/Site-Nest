const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { pathToFileURL } = require("node:url");
const { createEnglishWindowController, windowBounds, checkedContext } = require("../../electron/english/window-controller.cjs");

function fixture(options = {}) {
  const windows = [], closed = [], blocked = [];
  let quitCount = 0;
  class FakeWindow extends EventEmitter {
    constructor(config) {
      super(); this.config = config; this.destroyed = false; this.minimized = false; this.maximized = false;
      this.bounds = { x: config.x, y: config.y, width: config.width, height: config.height };
      this.shown = 0; this.focused = 0; this.loads = 0; this.url = ""; this.sent = []; this.flush = async () => true;
      this.webContents = new EventEmitter();
      Object.assign(this.webContents, {
        id: windows.length + 1, mainFrame: { url: "" },
        isDestroyed: () => this.destroyed, getURL: () => this.url,
        setWindowOpenHandler: callback => { this.openHandler = callback; },
        send: (channel, value) => { this.sent.push({ channel, value }); },
        executeJavaScript: async script => { assert.match(script, /flushDrafts/); return this.flush(); },
      });
      windows.push(this);
    }
    async loadFile(file, config) {
      this.loads += 1;
      const url = new URL(pathToFileURL(file));
      for (const [key, value] of Object.entries(config.query)) url.searchParams.set(key, value);
      this.url = url.href; this.webContents.mainFrame.url = this.url;
      if (options.loadFailure) throw new Error("load failed");
    }
    isDestroyed() { return this.destroyed; }
    isMinimized() { return this.minimized; }
    isMaximized() { return this.maximized; }
    restore() { this.minimized = false; }
    getBounds() { return { ...this.bounds }; }
    setMenu(value) { this.menu = value; }
    show() { this.shown += 1; }
    focus() { this.focused += 1; }
    close() {
      let prevented = false;
      this.emit("close", { preventDefault() { prevented = true; } });
      if (!prevented && !this.destroyed) { this.destroyed = true; this.emit("closed"); }
    }
  }
  const workArea = options.workArea || { x: 0, y: 0, width: 1400, height: 900 };
  const screen = {
    getPrimaryDisplay: () => ({ workArea }), getDisplayMatching: () => ({ workArea }),
    getCursorScreenPoint: () => ({ x: 10, y: 10 }), getDisplayNearestPoint: () => ({ workArea }),
  };
  const controller = createEnglishWindowController({
    BrowserWindow: FakeWindow, screen, app: { quit: () => { quitCount += 1; } }, iconPath: "test.ico",
    onClosed: (...values) => closed.push(values),
    onCloseBlocked: value => blocked.push(value),
    ...options,
  });
  return { controller, windows, closed, blocked, quitCount: () => quitCount };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test("independent exercises use one native resizable window per kind without replacing live context", async () => {
  const f = fixture();
  const initial = { kind: "sentence", exerciseId: "first", wordMode: "review" };
  const results = await Promise.all([f.controller.open(initial), f.controller.open({ kind: "sentence", exerciseId: "second", wordMode: "all" })]);
  assert.equal(f.windows.length, 1);
  assert.equal(results[0].existing, false); assert.equal(results[1].existing, true);
  const win = f.windows[0];
  assert.equal(win.config.frame, true); assert.equal(win.config.resizable, true);
  assert.equal(win.config.minimizable, true); assert.equal(win.config.maximizable, true);
  assert.equal(win.config.webPreferences.contextIsolation, true);
  assert.equal(win.config.webPreferences.sandbox, true);
  assert.equal(win.config.webPreferences.nodeIntegration, false);
  assert.equal(win.config.webPreferences.webviewTag, false);
  assert.equal(win.config.parent, undefined); assert.equal(win.menu, null);
  win.minimized = true;
  await f.controller.open({ kind: "sentence" });
  assert.equal(win.minimized, false);
  assert.equal(f.controller.getContext({ sender: win.webContents, senderFrame: win.webContents.mainFrame }).exerciseId, "first");
  assert.equal(f.controller.getContext({ sender: win.webContents, senderFrame: win.webContents.mainFrame }).wordMode, "review");
  await f.controller.open({ kind: "email" }); await f.controller.open({ kind: "spelling" });
  assert.equal(f.windows.length, 3);
});

test("practice windows start compact with room for their current exercise", async () => {
  const f = fixture();
  for (const kind of ["spelling", "sentence", "email"]) await f.controller.open({ kind });
  assert.deepEqual(f.windows.map(win => ({ width: win.config.width, height: win.config.height, minWidth: win.config.minWidth, minHeight: win.config.minHeight })), [
    { width: 560, height: 460, minWidth: 360, minHeight: 320 },
    { width: 720, height: 680, minWidth: 440, minHeight: 420 },
    { width: 720, height: 680, minWidth: 440, minHeight: 420 },
  ]);
});

test("bounds fit small displays and restore remembered positions inside current screen", async () => {
  const screen = { getPrimaryDisplay: () => ({ workArea: { x: -700, y: 80, width: 600, height: 400 } }) };
  assert.deepEqual(windowBounds(screen), { x: -680, y: 80, width: 560, height: 400, minWidth: 360, minHeight: 320 });
  assert.deepEqual(windowBounds(screen, undefined, "sentence"), { x: -700, y: 80, width: 600, height: 400, minWidth: 440, minHeight: 400 });
  const tinyScreen = { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 300, height: 240 } }) };
  assert.deepEqual(windowBounds(tinyScreen), { x: 0, y: 0, width: 300, height: 240, minWidth: 300, minHeight: 240 });
  const f = fixture({ workArea: { x: 20, y: 30, width: 1000, height: 700 } });
  await f.controller.open({ kind: "spelling" });
  f.windows[0].bounds = { x: 9999, y: -800, width: 600, height: 500 };
  f.windows[0].emit("move");
  assert.equal(await f.controller.closeAll(), true);
  await f.controller.open({ kind: "spelling" });
  assert.deepEqual(f.windows[1].bounds, { x: 420, y: 30, width: 600, height: 500 });
});

test("word practice scopes are validated and returned with the original window context", async () => {
  for (const wordMode of ["all", "new", "review", "wrong", "due"]) {
    const f = fixture();
    await f.controller.open({ kind: "spelling", packId: "daily", wordId: "daily-morning", wordMode });
    const win = f.windows[0];
    assert.deepEqual(f.controller.getContext({ sender: win.webContents, senderFrame: win.webContents.mainFrame }), {
      kind: "spelling", standalone: true, packId: "daily", wordId: "daily-morning", wordMode,
    });
  }
  assert.equal(checkedContext({ kind: "spelling" }).wordMode, "all");
  assert.throws(() => checkedContext({ kind: "spelling", wordMode: "unexpected" }), /有效的单词练习范围/);
  assert.throws(() => checkedContext({ kind: "spelling", wordMode: {} }), /有效的单词练习范围/);
});

test("only the exact controlled file and main frame can use privileged learning IPC", async () => {
  const f = fixture(); await f.controller.open({ kind: "spelling" });
  const sender = f.windows[0].webContents, mainFrame = sender.mainFrame;
  assert.equal(f.controller.isTrusted({ sender, senderFrame: mainFrame }), true);
  assert.equal(f.controller.isTrusted({ sender, senderFrame: { url: mainFrame.url } }), false);
  assert.equal(f.controller.isTrusted({ sender: { ...sender }, senderFrame: mainFrame }), false);
  assert.equal(f.controller.isTrusted({ sender }), false);
  f.windows[0].url += "&unexpected=true";
  assert.equal(f.controller.isTrusted({ sender, senderFrame: mainFrame }), false);
  assert.throws(() => f.controller.getContext({ sender, senderFrame: mainFrame }), /不能读取/);
  assert.throws(() => checkedContext({ kind: "../settings" }), /有效/);
  assert.throws(() => checkedContext(null), /有效/);
});

test("external navigation, subframe navigation and popup windows are denied", async () => {
  const f = fixture(); await f.controller.open({ kind: "email" });
  const win = f.windows[0];
  for (const type of ["will-navigate", "will-frame-navigate", "will-attach-webview"]) {
    let prevented = false;
    win.webContents.emit(type, { preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
  }
  assert.deepEqual(win.openHandler({ url: "https://example.test" }), { action: "deny" });
  f.controller.broadcast("state:changed", { secret: true });
  assert.equal(win.sent.length, 0);
  f.controller.broadcast("english:changed", { reason: "practice" });
  assert.equal(win.sent[0].channel, "english:changed");
});

test("close keeps failed drafts visible and later successful retry closes only that window", async () => {
  const f = fixture(); await f.controller.open({ kind: "sentence" });
  const win = f.windows[0]; win.flush = async () => false;
  win.close(); await tick();
  assert.equal(win.destroyed, false); assert.equal(f.blocked.length, 1);
  assert.equal(win.sent.at(-1).channel, "english:window-close-blocked");
  win.flush = async () => true;
  win.close(); await tick();
  assert.equal(win.destroyed, true);
  assert.equal(f.controller.windows().length, 0);
  assert.deepEqual(f.closed, [[1, "closed"]]);
  assert.equal(f.quitCount(), 0);
});

test("close guard is bounded and does not close later after an expired save resolves", async () => {
  const f = fixture({ flushTimeoutMs: 15 }); await f.controller.open({ kind: "email" });
  let resolve;
  const win = f.windows[0]; win.flush = () => new Promise(done => { resolve = done; });
  assert.equal(await f.controller.flushAll(), false);
  assert.equal(win.destroyed, false); assert.equal(f.blocked.length, 1);
  resolve(true); await tick();
  assert.equal(win.destroyed, false);
  win.flush = async () => true;
  assert.equal(await f.controller.closeAll(), true);
  assert.equal(win.destroyed, true);
});

test("app-wide close preserves all windows when any draft cannot be persisted", async () => {
  const f = fixture(); await f.controller.open({ kind: "sentence" }); await f.controller.open({ kind: "email" });
  f.windows[1].flush = async () => { throw new Error("database unavailable"); };
  assert.equal(await f.controller.closeAll(), false);
  assert.equal(f.controller.windows().length, 2);
  f.windows[1].flush = async () => true;
  assert.equal(await f.controller.closeAll(), true);
  assert.equal(f.controller.windows().length, 0);
});

test("load failures leave no orphan window and crashes notify the owner cancellation hook", async () => {
  const failing = fixture({ loadFailure: true });
  await assert.rejects(failing.controller.open({ kind: "sentence" }), /加载失败/);
  assert.equal(failing.controller.windows().length, 0);
  const f = fixture(); await f.controller.open({ kind: "sentence" });
  f.windows[0].webContents.emit("render-process-gone", {}, { reason: "crashed" });
  assert.deepEqual(f.closed, [[1, "crashed"]]);
});

test("a crashed renderer can close and does not block whole-app draft-safe shutdown", async () => {
  const f = fixture(); await f.controller.open({ kind: "sentence" });
  const win = f.windows[0];
  win.flush = async () => { throw new Error("Renderer no longer exists"); };
  win.webContents.emit("render-process-gone", {}, { reason: "crashed" });
  assert.equal(await f.controller.flushAll(), true);
  win.close();
  assert.equal(win.destroyed, true); assert.equal(f.blocked.length, 0);
  assert.equal(f.quitCount(), 0);
});

test("reopening a crashed exercise reloads its saved context once and restores normal draft guards", async () => {
  const f = fixture(); await f.controller.open({ kind: "email", exerciseId: "saved-exercise" });
  const win = f.windows[0];
  win.webContents.emit("render-process-gone", {}, { reason: "crashed" });
  await Promise.all([f.controller.open({ kind: "email", exerciseId: "different" }), f.controller.open({ kind: "email" })]);
  assert.equal(f.windows.length, 1); assert.equal(win.loads, 2);
  const context = f.controller.getContext({ sender: win.webContents, senderFrame: win.webContents.mainFrame });
  assert.equal(context.exerciseId, "saved-exercise"); assert.equal(context.recovered, true);
  win.flush = async () => false;
  win.close(); await tick();
  assert.equal(win.destroyed, false); assert.equal(f.blocked.length, 1);
});
