const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { guardOutputStream } = require("../../electron/stdio-guard.cjs");

test("disconnected output ignores synchronous and asynchronous EPIPE without repeated writes", async () => {
  for (const asynchronous of [false, true]) {
    const stream = new EventEmitter();
    let writes = 0;
    stream.write = () => {
      writes += 1;
      const error = Object.assign(new Error("broken pipe"), { code: "EPIPE" });
      if (asynchronous) stream.emit("error", error);
      else throw error;
      return true;
    };
    guardOutputStream(stream);
    guardOutputStream(stream);
    assert.equal(stream.listenerCount("error"), 1);
    assert.doesNotThrow(() => stream.write("warning"));
    let completed = false;
    stream.write("next warning", () => { completed = true; });
    await Promise.resolve();
    assert.equal(writes, 1);
    assert.equal(completed, true);
  }
});

test("output guards preserve working output and do not hide unrelated errors", () => {
  const stream = new EventEmitter();
  stream.write = function (chunk) { assert.equal(this, stream); return chunk; };
  guardOutputStream(stream);
  assert.equal(stream.write("visible"), "visible");
  const error = Object.assign(new Error("disk failure"), { code: "EIO" });
  assert.throws(() => stream.emit("error", error), (value) => value === error);
  const failing = new EventEmitter();
  failing.write = () => { throw error; };
  guardOutputStream(failing);
  assert.throws(() => failing.write("test"), (value) => value === error);
});
