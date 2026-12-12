const test = require("node:test");
const assert = require("node:assert/strict");
const { createCustomerSecretClipboard } = require("../../electron/sites/customer-secret-clipboard.cjs");

test('Electron 44 asynchronous clipboard writes and reads clear only owned values', async () => {
  let value = '', expired;
  const service = createCustomerSecretClipboard({writeText:async text=>{value=text;},readText:async()=>value,clear:()=>{value='';}},
    {schedule:fn=>{expired=fn;return 1;},cancel:()=>{}});
  await service.copy('fixture-otp'); assert.equal(value,'fixture-otp'); await expired(); assert.equal(value,'');
  await service.copy('fixture-otp'); value='new user copy'; await expired(); assert.equal(value,'new user copy');
});

function fixture() {
  let now = 0, value = "existing clipboard", writeFailure = false, readFailure = false, clearFailure = false;
  const timers = new Set(), calls = { writes: [], clears: 0, cancellations: 0 };
  const clipboard = {
    writeText(secret) {
      if (writeFailure) throw new Error("clipboard unavailable");
      calls.writes.push(secret); value = secret;
    },
    readText() { if (readFailure) throw new Error("clipboard closing"); return value; },
    clear() { if (clearFailure) throw new Error("clipboard closing"); calls.clears++; value = ""; },
  };
  const service = createCustomerSecretClipboard(clipboard, {
    schedule(callback, delay) {
      const timer = { callback, due: now + delay, unreferenced: false, unref() { this.unreferenced = true; } };
      timers.add(timer); return timer;
    },
    cancel(timer) { calls.cancellations++; timers.delete(timer); },
  });
  return {
    service, calls, timers,
    get value() { return value; },
    externalCopy(next) { value = next; },
    failWrite() { writeFailure = true; },
    failRead() { readFailure = true; },
    failClear() { clearFailure = true; },
    tick(milliseconds) {
      now += milliseconds;
      for (const timer of [...timers].sort((left, right) => left.due - right.due)) {
        if (timer.due <= now && timers.delete(timer)) timer.callback();
      }
    },
  };
}

test("a copied password is cleared after 30 seconds and its timer does not keep the app open", () => {
  const f = fixture();
  f.service.copy("fixture-secret");
  assert.equal(f.value, "fixture-secret");
  assert.equal(f.timers.size, 1);
  assert.equal([...f.timers][0].unreferenced, true);
  f.tick(29999); assert.equal(f.value, "fixture-secret"); assert.equal(f.calls.clears, 0);
  f.tick(1); assert.equal(f.value, ""); assert.equal(f.calls.clears, 1);
  assert.equal(f.timers.size, 0);
  f.tick(30000); assert.equal(f.calls.clears, 1);
});

test("expiry and explicit cleanup preserve a newer user clipboard value", () => {
  for (const explicit of [false, true]) {
    const f = fixture(); f.service.copy("fixture-secret");
    f.tick(15000); f.externalCopy("a newer user copy");
    if (explicit) f.service.clear(); else f.tick(15000);
    assert.equal(f.value, "a newer user copy");
    assert.equal(f.calls.clears, 0);
    assert.equal(f.timers.size, 0);
  }
});

test("a second password copy starts a fresh 30-second interval and cancels the prior expiry", () => {
  const f = fixture(); f.service.copy("first-secret"); f.tick(10000);
  f.service.copy("second-secret");
  assert.equal(f.timers.size, 1); assert.equal(f.calls.cancellations, 1);
  f.tick(20000); assert.equal(f.value, "second-secret", "the first copy's deadline cannot clear the new password");
  f.tick(9999); assert.equal(f.value, "second-secret");
  f.tick(1); assert.equal(f.value, ""); assert.equal(f.calls.clears, 1);
});

test("a failed clipboard write leaves the prior password cleanup scheduled", () => {
  const f = fixture(); f.service.copy("first-secret"); f.tick(10000); f.failWrite();
  assert.throws(() => f.service.copy("failed-secret"), /clipboard unavailable/);
  assert.deepEqual(f.calls.writes, ["first-secret"]);
  assert.equal(f.calls.cancellations, 0); assert.equal(f.timers.size, 1);
  assert.equal(f.value, "first-secret");
  f.tick(19999); assert.equal(f.value, "first-secret");
  f.tick(1); assert.equal(f.value, ""); assert.equal(f.calls.clears, 1);
});

test("exit cleanup is idempotent and tolerates clipboard read or clear failures", () => {
  const healthy = fixture();
  assert.doesNotThrow(() => healthy.service.clear());
  assert.equal(healthy.value, "existing clipboard");
  healthy.service.copy("fixture-secret"); healthy.service.clear(); healthy.service.clear();
  assert.equal(healthy.calls.clears, 1); assert.equal(healthy.timers.size, 0);
  for (const failure of ["failRead", "failClear"]) {
    const f = fixture(); f.service.copy("fixture-secret"); f[failure]();
    assert.doesNotThrow(() => f.service.clear());
    assert.equal(f.timers.size, 0);
    assert.doesNotThrow(() => f.service.clear());
    assert.doesNotThrow(() => f.tick(30000));
  }
});
