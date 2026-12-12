const test = require("node:test");
const assert = require("node:assert/strict");
const { createInstallHarness } = require("../fixtures/userscript-install-harness.cjs");

test("editing a pending local script check preserves new input and ignores its late success", async () => {
  for (const type of ["createdInApp", "pasted"]) {
    const h = createInstallHarness(); h.open(type); const pending = h.send();
    assert.equal(h.submit.disabled, true); assert.equal(h.calls[0].text, "initial source");
    h.edit("later source"); assert.equal(h.submit.disabled, false);
    h.calls[0].resolve({ name: "old source" }); await pending;
    assert.equal(h.reviews.length, 0); assert.equal(h.dom.userScriptInstallModal.classList.contains(), true);
    assert.equal(h.dom.userScriptSourceCode.value, "later source"); assert.equal(h.cancelled.length, 0);
  }
});

test("a closed local check cannot replace a newer dialog or release its pending submit", async () => {
  const h = createInstallHarness(); h.open("pasted"); const older = h.send();
  h.close(); h.open("createdInApp", "new dialog source"); const newer = h.send();
  h.calls[0].reject(Error("old failure")); await older;
  assert.equal(h.notices.length, 0); assert.equal(h.reviews.length, 0); assert.equal(h.submit.disabled, true);
  h.calls[1].resolve({ name: "new dialog source" }); await newer;
  assert.deepEqual(h.reviews, [{ name: "new dialog source" }]); assert.equal(h.submit.disabled, false);
});

test("duplicate submits share an active check and snapshot comparison catches silent value changes", async () => {
  const h = createInstallHarness(); h.open("pasted"); const pending = h.send(); await h.send();
  assert.equal(h.calls.length, 1);
  h.edit("programmatic replacement", false); h.calls[0].resolve({ name: "outdated" }); await pending;
  assert.equal(h.reviews.length, 0); assert.equal(h.submit.disabled, false);
  assert.equal(h.dom.userScriptSourceCode.value, "programmatic replacement");
  assert.match(h.notices[0][1], /重新检查/);
});

test("closing a remote check retains cancellation and late success cannot reopen review", async () => {
  const h = createInstallHarness(); h.open("remoteUrl", "https://fixture.invalid/source.user.js"); const pending = h.send();
  const id = h.calls[0].options.requestId; h.close();
  assert.deepEqual(h.cancelled, [id]); h.calls[0].resolve({ name: "cancelled remote" }); await pending;
  assert.equal(h.reviews.length, 0); assert.equal(h.submit.disabled, false);
});
