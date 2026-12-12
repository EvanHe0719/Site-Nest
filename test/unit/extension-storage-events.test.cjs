const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { installStorageEventRelay } = require("../../electron/browser/extension-storage-events-preload.cjs");

function event() {
  const listeners = new Set();
  return { addListener: fn => listeners.add(fn), removeListener: fn => listeners.delete(fn),
    emit: (...args) => [...listeners].forEach(fn => fn(...args)) };
}
function fixture() {
  const id = "a".repeat(32);
  const storage = { onChanged: event(), local: {onChanged:event()}, session: {onChanged:event()} };
  storage.sync = storage.local;
  storage.managed = storage.local;
  const runtime = { id, onConnect:event() };
  vm.runInNewContext(`(${installStorageEventRelay})(true)`, { chrome: { runtime, storage } });
  const connect = (sender = {}) => {
    const port = { name:"qiye-native-storage-events-v1", sender:{id,origin:`chrome-extension://${id}`,frameId:0,...sender},
      onMessage:event(), onDisconnect:event() };
    runtime.onConnect.emit(port);
    return port;
  };
  return { storage, connect };
}

test("storage relay preserves native change payload, area filtering and aliased events", () => {
  const { storage, connect } = fixture();
  const global = [], local = [], session = [];
  storage.onChanged.addListener((...args) => global.push(args));
  storage.local.onChanged.addListener(value => local.push(value));
  storage.session.onChanged.addListener(value => session.push(value));
  const changes = { synthetic: {oldValue:"locked",newValue:"unlocked"} };
  connect().onMessage.emit({area:"session",changes});
  assert.deepEqual(global, [[changes,"session"]]);
  assert.deepEqual(session, [changes]);
  assert.deepEqual(local, []);
});

test("storage relay rejects website, foreign extension and nested-frame senders", () => {
  const { storage, connect } = fixture();
  let calls = 0;
  storage.onChanged.addListener(() => calls++);
  for (const sender of [{origin:"https://example.invalid"},{id:"b".repeat(32)},{frameId:2},{origin:undefined}]) {
    connect(sender).onMessage.emit({area:"local",changes:{synthetic:{newValue:true}}});
  }
  assert.equal(calls, 0);
});

test("storage relay transfers a single leader and honors listener removal", () => {
  const { storage, connect } = fixture();
  let calls = 0;
  const listener = () => calls++;
  storage.local.onChanged.addListener(listener);
  storage.local.onChanged.addListener(listener);
  const first = connect(), second = connect();
  const message = {area:"local",changes:{synthetic:{newValue:true}}};
  first.onMessage.emit(message);
  second.onMessage.emit(message);
  assert.equal(calls, 1);
  first.onDisconnect.emit();
  second.onMessage.emit(message);
  assert.equal(calls, 2);
  assert.equal(storage.local.onChanged.hasListener(listener), true);
  storage.local.onChanged.removeListener(listener);
  second.onMessage.emit(message);
  assert.equal(calls, 2);
  assert.equal(storage.local.onChanged.hasListeners(), false);
});

test("storage relay contains listener errors and rejects invalid change envelopes", () => {
  const { storage, connect } = fixture();
  let calls = 0;
  storage.onChanged.addListener(() => { throw new Error("Synthetic extension listener"); });
  storage.onChanged.addListener(() => calls++);
  const port = connect();
  for (const message of [null,{area:"other",changes:{}},{area:"local",changes:[]}]) port.onMessage.emit(message);
  assert.equal(calls, 0);
  port.onMessage.emit({area:"local",changes:{}});
  assert.equal(calls, 1);
});
