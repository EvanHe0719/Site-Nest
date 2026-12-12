const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { BITWARDEN_ID, attachExtensionPopupSizing, validateExtensionPopoutUrl } = require("../../electron/browser/extension-popup-compatibility.cjs");

function fakePopup(extensionId = "fixture") {
  const contents = new EventEmitter();
  const win = new EventEmitter();
  let bounds = { x: 0, y: 0, width: 25, height: 25 };
  Object.assign(win, { webContents: contents, isDestroyed: () => false, getBounds: () => bounds });
  const popup = new EventEmitter();
  Object.assign(popup, { browserWindow: win, extensionId, hidden: true,
    setSize: size => { bounds = { ...bounds, ...size }; },
    whenReady: () => Promise.resolve(), isDestroyed: () => false,
    updatePosition: () => {}, show: () => { popup.hidden = false; } });
  return popup;
}
const workArea = () => ({ x: -1280, y: 0, width: 1280, height: 720 });

test("late initial popup reset preserves the earlier preferred dimensions", async () => {
  const popup = fakePopup();
  attachExtensionPopupSizing(popup, workArea);
  attachExtensionPopupSizing(popup, workArea);
  popup.browserWindow.webContents.emit("preferred-size-changed", {}, {width:400,height:580});
  popup.setSize({width:25,height:25});
  await Promise.resolve();
  assert.equal(popup.browserWindow.getBounds().height,580);
  assert.equal(popup.hidden,false);
  assert.equal(popup.browserWindow.webContents.listenerCount("preferred-size-changed"),1);
  const contents = popup.browserWindow.webContents;
  Object.defineProperty(popup.browserWindow, "webContents", { get() { throw new Error("Object has been destroyed"); } });
  popup.browserWindow.emit("closed");
  assert.equal(contents.listenerCount("preferred-size-changed"),0);
});

test("Bitwarden skeleton cannot collapse viewport; monitor coordinates are bounded", async () => {
  const popup = fakePopup(BITWARDEN_ID);
  attachExtensionPopupSizing(popup, workArea);
  for (const height of [25,200,580,180]) {
    popup.setSize({width:400,height});
    assert.equal(popup.browserWindow.getBounds().height,600);
  }
  const position = {x:200,y:500}; popup.emit("will-move",position);
  assert.deepEqual(position,{x:-400,y:120});
  const small = fakePopup(BITWARDEN_ID);
  attachExtensionPopupSizing(small, () => ({x:0,y:0,width:350,height:450}));
  small.setSize({width:400,height:200});
  assert.deepEqual(small.browserWindow.getBounds(),{x:0,y:0,width:350,height:450});
  await Promise.resolve();
});

test("popout URLs allow only a single page owned by the authenticated extension", () => {
  const url = `chrome-extension://${BITWARDEN_ID}/popup/index.html#/lock`;
  assert.equal(validateExtensionPopoutUrl(BITWARDEN_ID,{type:"popup",url}),url);
  for (const details of [
    {type:"popup",url:"https://example.test"},
    {type:"popup",url:`chrome-extension://${"a".repeat(32)}/popup.html`},
    {type:"popup",url:[url]}, {type:"normal",url}, {type:"popup",url:"file:///C:/test"},
  ]) assert.throws(() => validateExtensionPopoutUrl(BITWARDEN_ID,details));
});
