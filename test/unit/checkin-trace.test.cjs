const test = require("node:test");
const assert = require("node:assert/strict");
const { createCheckinTrace, MAX_BYTES } = require("../../electron/checkin-trace.cjs");

function memoryIO() {
  const files = new Map();
  return {
    files,
    existsSync: (file) => files.has(file),
    statSync: (file) => ({ size: Buffer.byteLength(files.get(file)) }),
    copyFileSync: (from, to) => files.set(to, files.get(from)),
    writeFileSync: (file, text) => files.set(file, text),
    appendFileSync: (file, text, options) => {
      assert.equal(options.flush, true);
      files.set(file, (files.get(file) || "") + text);
    },
  };
}

test("check-in breadcrumbs synchronously flush only whitelisted fields, never content", () => {
  const io = memoryIO();
  const record = createCheckinTrace("trace", { io, version: "0.5.22", pid: 123, now: () => new Date("2026-09-09T00:00:00Z") });
  assert.equal(record("inspect-complete", { signed: true, hasButton: false, formhash: "SECRET", password: "SECRET", url: "https://private.invalid", message: "SECRET", stack: "SECRET", status: "SECRET", httpStatus: 200, exitCode: -36861 }), true);
  const text = io.files.get("trace");
  assert.doesNotMatch(text, /SECRET|formhash|password|private.invalid|stack|message/);
  const value = JSON.parse(text);
  assert.equal(value.stage, "inspect-complete");
  assert.equal(value.signed, true);
  assert.equal(value.hasButton, false);
  assert.equal(value.exitCode, -36861);
  assert.equal(value.version, "0.5.22");
  assert.equal(record("SECRET"), false);
  assert.equal(io.files.get("trace"), text);
});

test("check-in breadcrumbs retain one previous bounded log and never throw on disk errors", () => {
  const io = memoryIO();
  io.files.set("trace", "x".repeat(MAX_BYTES));
  const record = createCheckinTrace("trace", { io });
  assert.equal(record("window-destroy-begin"), true);
  assert.equal(io.files.get("trace.previous").length, MAX_BYTES);
  assert.equal(JSON.parse(io.files.get("trace")).stage, "window-destroy-begin");
  assert.equal(io.files.size, 2);
  const broken = createCheckinTrace("trace", { io: { existsSync: () => { throw new Error("disk unavailable"); } } });
  assert.equal(broken("load-begin"), false);
});
