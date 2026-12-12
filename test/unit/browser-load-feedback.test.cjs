const assert = require("node:assert/strict");
const test = require("node:test");
const { feedback, failureDetail, SLOW_LOAD_MS } = require("../../renderer/browser-load-feedback.js");

test("slow feedback distinguishes session setup, website response and remaining resources", () => {
  const state = { hasOpenPage: true, loading: true, loadStartedAt: 1000 };
  assert.equal(feedback(state, 1000 + SLOW_LOAD_MS - 1), null);
  for (const [phase, expected] of [["preparing", /浏览身份/], ["connecting", /网站响应/], ["rendering", /资源/]]) {
    const model = feedback({ ...state, loadPhase: phase }, 1000 + SLOW_LOAD_MS);
    assert.equal(model.kind, "slow");
    assert.match(model.detail, expected);
    assert.deepEqual(model.actions, ["stop", "external"]);
  }
  assert.equal(feedback({ ...state, loading: false }, 10000), null);
  assert.equal(feedback({ ...state, loadStartedAt: undefined }, 10000), null);
  assert.equal(feedback({ ...state, hasOpenPage: false, error: "ERR_FAILED" }), null);
});

test("loading failure explanations do not disclose failed URL parameters or guess unknown causes", () => {
  assert.match(failureDetail("ERR_NAME_NOT_RESOLVED (-105)"), /DNS/);
  assert.match(failureDetail("ERR_PROXY_CONNECTION_FAILED"), /代理/);
  assert.match(failureDetail("ERR_CERT_AUTHORITY_INVALID"), /安全连接/);
  const privateError = "ERR_FAILED (-2) loading 'https://user:secret@example.com/private?token=my-token#email=my-mail'";
  const model = feedback({ hasOpenPage: true, error: privateError });
  assert.equal(model.kind, "error");
  assert.match(model.detail, /ERR_FAILED/);
  assert.doesNotMatch(JSON.stringify(model), /secret|token|example\.com|my-mail|private/);
  assert.deepEqual(model.actions, ["reload", "external"]);
  assert.doesNotMatch(failureDetail("arbitrary message"), /代理|DNS/);
});

test("stop is recoverable and existing site-specific notices remain visible", () => {
  const state = { hasOpenPage: true, loading: false, navigationStopped: true };
  assert.equal(feedback(state).kind, "stopped");
  assert.deepEqual(feedback(state).actions, ["reload", "external"]);
  assert.match(feedback({ ...state, error: "网站返回 HTTP 403", siteIssue: "nodeseek-forbidden" }).detail, /HTTP 403/);
  assert.equal(feedback({ ...state, navigationStopped: false }), null);
});
