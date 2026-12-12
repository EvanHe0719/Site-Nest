const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");
const { runtimeLocation, registerRuntimeLocationIpc } = require("../../electron/runtime-location.cjs");

function harness() {
  const handlers = new Map();
  const calls = [];
  const frame = {};
  const contents = { mainFrame: frame };
  const mainWindow = { webContents: contents, isDestroyed: () => false };
  const executablePath = path.resolve("release", "0.5.41", "win-unpacked", "栖页.exe");
  const app = { getVersion: () => "0.5.41", isPackaged: true };
  const shell = { openPath: async (directory) => { calls.push(directory); return ""; } };
  registerRuntimeLocationIpc({ app, executablePath, shell, getMainWindow: () => mainWindow,
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) } });
  return { handlers, calls, executablePath, app, shell, mainWindow, event: { sender: contents, senderFrame: frame } };
}

test("runtime location reports the currently running executable, including development mode", () => {
  const h = harness();
  assert.deepEqual(runtimeLocation(h), { version: "0.5.41", executablePath: h.executablePath,
    directory: path.dirname(h.executablePath), development: false });
  h.app.isPackaged = false;
  assert.equal(runtimeLocation(h).development, true);
});

test("runtime directory IPC rejects webpage, subframe and missing-frame callers", async () => {
  const h = harness();
  for (const handler of h.handlers.values()) {
    await assert.rejects(handler({ sender: {}, senderFrame: {} }), /只有栖页主界面/);
    await assert.rejects(handler({ ...h.event, senderFrame: {} }), /只有栖页主界面/);
    await assert.rejects(handler({ sender: h.event.sender }), /只有栖页主界面/);
  }
  h.mainWindow.isDestroyed = () => true;
  await assert.rejects(h.handlers.get("system:runtime-location")(h.event), /只有栖页主界面/);
  assert.deepEqual(h.calls, []);
});

test("open runtime directory ignores renderer-supplied paths and reports shell failures", async () => {
  const h = harness();
  const read = await h.handlers.get("system:runtime-location")(h.event);
  assert.equal(read.directory, path.dirname(h.executablePath));
  const open = h.handlers.get("system:open-runtime-directory");
  assert.deepEqual(await open(h.event, { path: "C:\\untrusted" }), { ok: true, error: "" });
  assert.deepEqual(h.calls, [path.dirname(h.executablePath)]);
  h.shell.openPath = async () => "folder unavailable";
  assert.deepEqual(await open(h.event), { ok: false, error: "folder unavailable" });
});

test("runtime settings retains detached card references and safely displays/open the actual directory", async () => {
  const source = fs.readFileSync(path.join(__dirname, "../../renderer/runtime-location.js"), "utf8");
  const createElement = () => ({ textContent: "", handlers: {}, attributes: {}, dataset: {},
    after(element) { this.following = element; }, addEventListener(name, handler) { this.handlers[name] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; } });
  const elements = new Map(["runtimeVersionDisplay", "runtimeExecutableDirectory", "openRuntimeDirectoryButton", "runtimeLocationStatus"]
    .map((id) => [id, createElement()]));
  const retained = Object.fromEntries(elements);
  let resolveLocation;
  let opens = 0;
  const api = { getRuntimeLocation: () => new Promise((resolve) => { resolveLocation = resolve; }),
    openRuntimeDirectory: async () => { opens += 1; return { ok: true }; } };
  vm.runInNewContext(source, { document: { getElementById: (id) => elements.get(id), createElement }, window: { siteNest: api, QiyeErrorFeedback: require("../../renderer/error-feedback.js") } });
  assert.equal(retained.openRuntimeDirectoryButton.disabled, true);
  elements.clear(); // app.js keeps the same nodes in its detached settings registry.
  resolveLocation({ version: "0.5.41", directory: "C:\\<folder>&name", executablePath: "C:\\<folder>&name\\栖页.exe" });
  await new Promise(setImmediate);
  assert.equal(retained.runtimeVersionDisplay.textContent, "0.5.41");
  assert.equal(retained.runtimeExecutableDirectory.textContent, "C:\\<folder>&name");
  assert.equal(retained.openRuntimeDirectoryButton.disabled, false);
  await retained.openRuntimeDirectoryButton.handlers.click();
  assert.equal(opens, 1);
  assert.equal(retained.runtimeLocationStatus.textContent, "已打开当前运行版本的程序目录。");
  api.openRuntimeDirectory = async () => { throw new Error("try later"); };
  await retained.openRuntimeDirectoryButton.handlers.click();
  assert.equal(retained.runtimeLocationStatus.textContent, "程序目录打开未完成。请点击“打开程序目录”重试。");
  assert.equal(retained.openRuntimeDirectoryButton.disabled, false);
});

test("runtime read retry is explicit, suppresses duplicates, and stays available after another failure", async () => {
  const source = fs.readFileSync(path.join(__dirname, "../../renderer/runtime-location.js"), "utf8");
  const createElement = () => ({ textContent: "", handlers: {}, attributes: {}, dataset: {},
    after(element) { this.following = element; }, addEventListener(name, handler) { this.handlers[name] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; } });
  const elements = new Map(["runtimeVersionDisplay", "runtimeExecutableDirectory", "openRuntimeDirectoryButton", "runtimeLocationStatus"]
    .map(id => [id, createElement()]));
  let requests = 0, settle;
  const api = { getRuntimeLocation: () => { requests++; return new Promise((resolve, reject) => { settle = { resolve, reject }; }); }, openRuntimeDirectory: async () => ({ ok: true }) };
  vm.runInNewContext(source, { document: { getElementById: id => elements.get(id), createElement }, window: { siteNest: api, QiyeErrorFeedback: require("../../renderer/error-feedback.js") } });
  const status = elements.get("runtimeLocationStatus"), retry = status.following;
  settle.reject(new Error("Error invoking remote method 'system:runtime-location': Error: 无法读取 C:/fixture-secret/data.json"));
  await new Promise(setImmediate);
  assert.equal(requests, 1); assert.equal(retry.hidden, false); assert.equal(retry.disabled, false);
  assert.equal(status.textContent, "程序位置读取失败。请点击“重试读取程序位置”。");
  retry.handlers.click(); retry.handlers.click();
  assert.equal(requests, 2); assert.equal(retry.disabled, true);
  settle.reject(new Error("unknown failure")); await new Promise(setImmediate);
  assert.equal(retry.hidden, false); assert.equal(retry.disabled, false);
  retry.handlers.click(); assert.equal(requests, 3);
  settle.resolve({ version: "0.5.51", directory: "C:/fixture", executablePath: "C:/fixture/栖页.exe" });
  await new Promise(setImmediate);
  assert.equal(retry.hidden, true); assert.equal(elements.get("openRuntimeDirectoryButton").disabled, false);
});
