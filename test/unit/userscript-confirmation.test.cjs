const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function harness({ failRender = false } = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../../renderer/app.js"), "utf8");
  const first = source.indexOf('  dom.confirmUserScriptPermissions.addEventListener("change"');
  const last = source.indexOf('  dom.runRestoreCopyScript.addEventListener("click"', first);
  assert.ok(first >= 0 && last > first);
  const handlers = {}, calls = [], notices = [], states = [];
  const permissions = { checked: true, disabled: false, addEventListener: (event, fn) => { handlers.change = fn; } };
  const confirm = { disabled: false, addEventListener: (event, fn) => { handlers.confirm = fn; } };
  const modal = { open: true, classList: { contains: () => modal.open } };
  const retry = { hidden: true };
  let busy = false;
  const actions = { begin() { if (busy) return false; busy = true; confirm.disabled = true; return true; },
    saved(message) { busy = false; states.push({ kind: "saved", message }); },
    failed(error, details) { busy = false; states.push({ kind: "failed", error, details }); } };
  const context = vm.createContext({
    dom: { confirmUserScriptPermissions: permissions, confirmUserScriptInstall: confirm, userScriptReviewModal: modal },
    pendingUserScriptReview: { reviewToken: "fresh-token", name: "fixture", compatibility: { compatible: true } },
    pendingUserScriptReviewRetry: () => {}, userScriptReviewConfirmBusy: false, userScriptReviewNeedsCheck: false,
    userScriptReviewActions: () => actions,
    document: { getElementById: () => retry },
    window: { siteNest: { confirmUserScriptInstall: token => new Promise((resolve, reject) => calls.push({ token, resolve, reject })) } },
    applyUserScriptSnapshot() { if (failRender) throw Error("isolated render failure"); },
    userScriptEditor: { reviewCommitted: async () => {} },
    closeModal: () => { modal.open = false; }, showToast: (...args) => notices.push(args),
  });
  vm.runInContext(source.slice(first, last), context);
  return { context, modal, permissions, confirm, retry, calls, notices, states,
    submit: () => handlers.confirm(), change: () => handlers.change(), busy: () => busy };
}

test("a pending install confirmation rejects reentry and permission changes cannot release its button", async () => {
  const h = harness(); const pending = h.submit(); await h.submit(); h.change();
  assert.equal(h.calls.length, 1); assert.equal(h.confirm.disabled, true); assert.equal(h.busy(), true);
  h.calls[0].resolve({ installed: { name: "fixture" } }); await pending;
  assert.equal(h.context.pendingUserScriptReview, null); assert.equal(h.modal.open, false); assert.equal(h.busy(), false);
});

test("an installation error requires a fresh check instead of reusing a possibly consumed token", async () => {
  const h = harness(); const pending = h.submit(); h.calls[0].reject(Error("isolated installation failure")); await pending;
  assert.equal(h.busy(), false); assert.equal(h.context.userScriptReviewConfirmBusy, false);
  assert.equal(h.context.userScriptReviewNeedsCheck, true); assert.equal(h.permissions.checked, false);
  assert.equal(h.permissions.disabled, true); assert.equal(h.confirm.disabled, true); assert.equal(h.retry.hidden, false);
  h.permissions.checked = true; h.change(); await h.submit();
  assert.equal(h.calls.length, 1); assert.equal(h.confirm.disabled, true); assert.equal(h.modal.open, true);
  assert.match(h.states[0].details.nextStep, /重新检查/);
});

test("a confirmed install followed by renderer failure reports saved and cannot offer a duplicate install", async () => {
  const h = harness({ failRender: true }); const pending = h.submit();
  h.calls[0].resolve({ installed: { name: "fixture" } }); await pending;
  assert.equal(h.context.pendingUserScriptReview, null); assert.equal(h.context.pendingUserScriptReviewRetry, null);
  assert.equal(h.modal.open, false); assert.equal(h.context.userScriptReviewConfirmBusy, false);
  assert.equal(h.states[0].kind, "saved"); assert.match(h.states[0].message, /脚本已保存/);
  await h.submit(); assert.equal(h.calls.length, 1); assert.match(h.notices[0][1], /无需重复安装/);
});
