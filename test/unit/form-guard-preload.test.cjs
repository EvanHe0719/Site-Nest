const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../../electron/user-script-preload.cjs"), "utf8");

function fixture(mainFrame = true) {
  const listeners = new Map();
  const sent = [];
  vm.runInNewContext(source, {
    process: { isMainFrame: mainFrame },
    document: { addEventListener: (name, listener) => listeners.set(name, listener) },
    window: { addEventListener: (name, listener) => listeners.set(name, listener) },
    require: () => ({ contextBridge: { exposeInIsolatedWorld() {} }, ipcRenderer: {
      send: (channel, payload) => sent.push({ channel, payload: { ...payload } }),
    } }),
  });
  return { listeners, sent };
}

test("isolated form protection publishes only one dirty bit and never reads field values", () => {
  const { listeners, sent } = fixture();
  const field = {
    matches: selector => selector.startsWith("input,"),
    get value() { throw Error("must not read password or input"); },
    get textContent() { throw Error("must not read editable text"); },
  };
  const event = { isTrusted: true, composedPath: () => [field] };
  for (let i = 0; i < 100; i++) listeners.get("input")(event);
  assert.deepEqual(sent, [
    { channel: "browser:form-guard", payload: { dirty: false } },
    { channel: "browser:form-guard", payload: { dirty: true } },
  ]);
  assert.equal(listeners.has("submit"), false, "submit is not proof of successful saving");
  listeners.get("pageshow")();
  assert.equal(sent.at(-1).payload.dirty, true, "history restoration must retain the dirty bit");
});

test("synthetic website events and non-main frame preloads cannot reset or fake clean state", () => {
  const { listeners, sent } = fixture();
  listeners.get("change")({ isTrusted: false, composedPath: () => { throw Error("untrusted input not inspected"); } });
  assert.equal(sent.length, 1);
  assert.deepEqual(fixture(false).sent, []);
});
