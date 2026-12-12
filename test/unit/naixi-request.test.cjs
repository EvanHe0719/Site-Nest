const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { submitNaixiInPage, naixiPageRequest, NAIXI_REQUEST_WORLD_ID } = require("../../electron/automations/naixi-request.cjs");

function contentsFor(execute) {
  return { isDestroyed: () => false, getURL: () => "https://forum.naixi.net/k_misign-sign.html", executeJavaScriptInIsolatedWorld: execute };
}

test("Naixi submits only the fixed same-origin endpoint with page cookies and bounded response", async () => {
  const fetch = async (url, options) => {
    const endpoint = new URL(url);
    assert.equal(endpoint.origin, "https://forum.naixi.net");
    assert.equal(endpoint.pathname, "/plugin.php");
    assert.equal(endpoint.searchParams.get("operation"), "qiandao");
    assert.equal(endpoint.searchParams.get("formhash"), "fixture1");
    assert.equal(options.method, "GET");
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.mode, "same-origin");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers["x-requested-with"], "XMLHttpRequest");
    return { ok: true, status: 200, text: async () => "x".repeat(1800) };
  };
  const contents = contentsFor(async (world, scripts) => {
    assert.equal(world, NAIXI_REQUEST_WORLD_ID);
    assert.ok(![0, 999, 1001, 1002].includes(world));
    return vm.runInNewContext(scripts[0].code, { URL, location: { origin: "https://forum.naixi.net", href: "https://forum.naixi.net/k_misign-sign.html" }, fetch });
  });
  assert.deepEqual(await submitNaixiInPage(contents, "fixture1"), { ok: true, status: 200, text: "x".repeat(1200) });
});

test("Naixi rejects invalid tokens, closed pages, other origins and navigation races without fetching", async () => {
  const contents = contentsFor(() => { throw new Error("must not execute"); });
  await assert.rejects(submitNaixiInPage(contents, "token&redirect=evil"), /令牌格式/);
  await assert.rejects(submitNaixiInPage({ ...contents, isDestroyed: () => true }, "fixture1"), /已关闭/);
  await assert.rejects(submitNaixiInPage({ ...contents, getURL: () => "https://evil.invalid" }, "fixture1"), /离开/);
  let called = false;
  const result = await vm.runInNewContext(`(${naixiPageRequest.toString()})("fixture1")`, { location: { origin: "https://evil.invalid" }, fetch: () => { called = true; } });
  assert.equal(result.failed, true);
  assert.equal(called, false);
});

test("Naixi returns HTTP failures and rejects network, destroyed-context and cancellation outcomes", async () => {
  await assert.rejects(submitNaixiInPage(contentsFor(async () => { throw new Error("private-url-token"); }), "fixture1"), /请求已中断/);
  assert.equal((await submitNaixiInPage(contentsFor(async () => ({ ok: false, status: 403, text: "验证码" })), "fixture1")).ok, false);
  for (const response of [undefined, { failed: true }, { ok: true, status: "200", text: "" }]) {
    await assert.rejects(submitNaixiInPage(contentsFor(async () => response), "fixture1"), /请求失败/);
  }
  const controller = new AbortController();
  const contents = contentsFor(async () => {
    controller.abort(new Error("cancelled"));
    return { ok: true, status: 200, text: "签到成功" };
  });
  await assert.rejects(submitNaixiInPage(contents, "fixture1", controller.signal), /cancelled/);
  await assert.rejects(submitNaixiInPage(contentsFor(() => assert.fail("must not execute")), "fixture1", controller.signal), /cancelled/);
  const result = await vm.runInNewContext(`(${naixiPageRequest.toString()})("fixture1")`, {
    URL, location: { origin: "https://forum.naixi.net", href: "https://forum.naixi.net/k_misign-sign.html" }, fetch: async () => { throw new Error("private url or token"); },
  });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { failed: true });
});
