const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("independent-window preload exposes learning-only methods and removable subscriptions", async () => {
  let api;
  const calls = [], listeners = new Map();
  const electron = {
    contextBridge: { exposeInMainWorld(name, value) { assert.equal(name, "siteNest"); api = value; } },
    ipcRenderer: {
      invoke(channel, input) { calls.push({ channel, input }); return Promise.resolve(true); },
      on(channel, fn) { listeners.set(channel, fn); },
      removeListener(channel, fn) { assert.equal(listeners.get(channel), fn); listeners.delete(channel); },
    },
  };
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, "../../electron/english/window-preload.cjs"), "utf8"), { require(name) { assert.equal(name, "electron"); return electron; } });
  assert.equal(api.getState, undefined); assert.equal(api.addSite, undefined); assert.equal(api.googleSignIn, undefined);
  assert.equal(api.openExternal, undefined);
  await api.getEnglishLearning(); await api.getEnglishWindowContext(); await api.openEnglishWindow({ kind: "email" });
  assert.deepEqual(calls.map(item => item.channel), ["english:snapshot", "english:window-context", "english:window-open"]);
  let received;
  const off = api.onEnglishChanged(value => { received = value; });
  listeners.get("english:changed")({ sender: "not exposed" }, { reason: "practice" });
  assert.deepEqual(received, { reason: "practice" });
  off(); assert.equal(listeners.size, 0);
  assert.throws(() => api.onEnglishChanged("invalid"), /回调/);
});
