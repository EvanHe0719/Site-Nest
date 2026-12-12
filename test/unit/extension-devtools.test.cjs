const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { attachExtensionDevTools } = require("../../electron/browser/extension-devtools.cjs");

test("extension popup diagnostics require a shortcut and matching extension origin", () => {
  const contents = new EventEmitter();
  let opened = false;
  let prevented = 0;
  let url = "chrome-extension://fixture/popup.html";
  let destroyed = false;
  Object.assign(contents, {
    isDestroyed: () => destroyed,
    getURL: () => url,
    isDevToolsOpened: () => opened,
    openDevTools: (options) => { assert.equal(options.mode, "detach"); opened = true; },
    closeDevTools: () => { opened = false; },
  });
  const popup = { extensionId: "fixture", browserWindow: { webContents: contents } };
  attachExtensionDevTools(popup);
  attachExtensionDevTools(popup);
  assert.equal(contents.listenerCount("before-input-event"), 1);
  const key = (input) => contents.emit("before-input-event", { preventDefault: () => prevented++ }, {type:"keyDown", ...input});
  assert.equal(opened, false);
  key({key:"F12"}); assert.equal(opened, true);
  key({key:"F12",isAutoRepeat:true}); assert.equal(opened, true);
  key({key:"F12",type:"keyUp"}); assert.equal(opened, true);
  key({key:"i",control:true,shift:true}); assert.equal(opened, false);
  url = "https://example.com"; key({key:"F12"}); assert.equal(opened, false);
  url = "chrome-extension://other/popup.html"; key({key:"F12"}); assert.equal(opened, false);
  url = "chrome-extension://fixture/popup.html";
  key({key:"F12",alt:true}); assert.equal(opened, false);
  destroyed = true; key({key:"F12"}); assert.equal(opened, false);
  assert.equal(prevented, 2);
});
