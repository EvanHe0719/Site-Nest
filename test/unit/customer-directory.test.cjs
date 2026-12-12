const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { EventEmitter } = require("node:events");
const {
  DEFAULT_CUSTOMER_BASE_URL: baseUrl, parseCustomerBaseUrl, customerDeepLink,
  normalizeCustomerName, rankCustomerMatches, searchCustomerDirectory,
} = require("../../electron/sites/customer-directory.cjs");

function browserFixture({ rows = [], status = 200, token = "fixture-session", fetchImpl, href = baseUrl, body } = {}) {
  const wc = new EventEmitter(), calls = [];
  wc.href = href;
  wc.isDestroyed = () => false;
  wc.getURL = () => wc.href;
  const location = { get href() { return wc.href; }, get origin() { return new URL(wc.href).origin; } };
  wc.executeJavaScript = script => vm.runInNewContext(script, {
    location, URL, AbortController, setTimeout, clearTimeout,
    localStorage: { getItem(key) { assert.equal(key, "handover_token"); return token; } },
    fetch: async (url, options) => {
      calls.push({ url, options });
      if (fetchImpl) return fetchImpl(url, options);
      return { status, ok: status >= 200 && status < 300, text: async () => body ?? JSON.stringify(rows) };
    },
  });
  return { wc, calls };
}

test("Customer directory validates a credentials base and constructs only safe explicit deep links", () => {
  assert.deepEqual(parseCustomerBaseUrl(baseUrl), { url: baseUrl, origin: "http://127.0.0.1:4174" });
  assert.equal(parseCustomerBaseUrl(baseUrl + "&customerId=169&accountId=2").url, baseUrl);
  assert.equal(customerDeepLink(baseUrl, 169), baseUrl + "&customerId=169");
  assert.equal(customerDeepLink(baseUrl, "9007199254740991"), baseUrl + "&customerId=9007199254740991");
  for (const invalid of ["javascript:alert(1)", baseUrl + "&token=secret", baseUrl + "#secret", baseUrl + "&appPage=credentials",
    baseUrl.replace("127.0.0.1", "user:pass@127.0.0.1"), baseUrl.replace("/?", "/other?"), baseUrl.replace("credentials", "dashboard"),
    baseUrl + "&customerId=1e2", baseUrl + "&customerId=9007199254740992"]) assert.equal(parseCustomerBaseUrl(invalid), null);
  for (const id of [0, -1, 1.5, "01", "1e2", "169,", "169&accountId=4", Number.MAX_SAFE_INTEGER + 1, {}, null]) {
    assert.throws(() => customerDeepLink(baseUrl, id), /无效/);
  }
});

test("matching normalizes full width and spacing but never drops company suffixes or resolves collisions", () => {
  assert.equal(normalizeCustomerName(" ＡＢＣ （上海） 有限公司 "), "abc(上海)有限公司");
  const rows = [{ value: 1, label: "测试公司", shortName: "TC" }, { value: 2, label: "测试公司服务中心", shortName: "测试" }];
  const exact = rankCustomerMatches(rows, " 测试 公司 ");
  assert.equal(exact.exactMatchId, "1"); assert.equal(exact.requiresChoice, false);
  assert.equal(exact.items[0].match, "name");
  const short = rankCustomerMatches(rows, "ＴＣ");
  assert.equal(short.exactMatchId, "1"); assert.equal(short.items[0].match, "shortName");
  assert.equal(rankCustomerMatches(rows, "测试公司服务").requiresChoice, true);
  assert.equal(rankCustomerMatches([{ value: 1, label: "总部", shortName: "测试公司" }, { value: 2, label: "测试公司" }], "测试公司").exactMatchId, null);
  assert.equal(rankCustomerMatches([{ value: 1, label: "测试公司" }, { value: 2, label: "测试公司" }], "测试公司").requiresChoice, true);
  assert.equal(rankCustomerMatches([], "测试公司").requiresChoice, false);
});

test("fixed same-origin directory query keeps bearer in page and strips all unrelated response fields", async () => {
  const { wc, calls } = browserFixture({ rows: [
    { value: 169, label: "测试公司", shortName: "测试", loginName: "must-not-return", secret: "must-not-return" },
    { value: 169, label: "重复" }, { value: "9007199254740992", label: "不安全ID" }, { value: 5, label: "控制\u202e字符" },
  ] });
  const value = await searchCustomerDirectory(wc, { query: "测试公司" });
  assert.equal(value.status, "ok"); assert.equal(value.exactMatchId, "169");
  assert.deepEqual(value.items, [{ id: "169", name: "测试公司", shortName: "测试", match: "name", exactMatch: true }]);
  const query = new URL(calls[0].url);
  assert.equal(query.origin, "http://127.0.0.1:4174");
  assert.equal(query.pathname, "/api/credential-vault/customers");
  assert.deepEqual([...query.searchParams], [["search", "测试公司"], ["activeOnly", "false"]]);
  assert.equal(calls[0].options.headers.Authorization, "Bearer fixture-session");
  assert.equal(calls[0].options.method, "GET"); assert.equal(calls[0].options.redirect, "error");
  assert.equal(JSON.stringify(value).includes("fixture-session"), false);
  assert.equal(JSON.stringify(value).includes("must-not-return"), false);
  assert.equal(wc.listenerCount("did-start-navigation"), 0);
});

test("missing or invalid queries and wrong-origin pages never issue a directory request", async () => {
  const { wc, calls } = browserFixture();
  for (const query of ["", "x", "a".repeat(121), "测试\n公司", null]) {
    assert.equal((await searchCustomerDirectory(wc, { query })).status, "invalid-query");
  }
  assert.equal((await searchCustomerDirectory(wc, { query: "测试公司", baseUrl: baseUrl + "&password=x" })).status, "invalid-base-url");
  wc.href = "https://unrelated.example/";
  assert.equal((await searchCustomerDirectory(wc, { query: "测试公司" })).status, "stale-page");
  assert.equal(calls.length, 0);
});

test("directory reports login, permission, unavailable and malformed response states without server data", async () => {
  for (const [options, expected] of [
    [{ token: "" }, "login-required"], [{ status: 401 }, "login-required"], [{ status: 403 }, "forbidden"],
    [{ status: 503 }, "offline"], [{ status: 404 }, "invalid-response"], [{ body: "<html>error</html>" }, "invalid-response"],
    [{ rows: { items: [] } }, "invalid-response"], [{ body: "x".repeat(200001) }, "invalid-response"],
    [{ fetchImpl: async () => { throw new Error("must-not-return-server-detail"); } }, "offline"],
  ]) {
    const { wc, calls } = browserFixture(options);
    const value = await searchCustomerDirectory(wc, { query: "测试公司" });
    assert.equal(value.status, expected); assert.deepEqual(value.items, []);
    assert.equal(JSON.stringify(value).includes("must-not-return"), false);
    if (options.token === "") assert.equal(calls.length, 0);
  }
});

test("returned directory is bounded and the query is encoded as data", async () => {
  const { wc, calls } = browserFixture({ rows: Array.from({ length: 90 }, (_, i) => ({ value: i + 1, label: `公司${i}` })) });
  const query = "测试'公司);throw Error('x')";
  const value = await searchCustomerDirectory(wc, { query });
  assert.equal(value.items.length, 50); assert.equal(value.exactMatchId, null); assert.equal(value.requiresChoice, true);
  assert.equal(new URL(calls[0].url).searchParams.get("search"), query);
});

test("timeouts bound both fetch and an unresponsive Customer renderer", async () => {
  const { wc } = browserFixture({ fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  }) });
  assert.equal((await searchCustomerDirectory(wc, { query: "测试公司", timeoutMs: 50 })).status, "timeout");
  wc.executeJavaScript = () => new Promise(() => {});
  assert.equal((await searchCustomerDirectory(wc, { query: "测试公司", timeoutMs: 50 })).status, "timeout");
});

test("navigation discards in-flight results even if the document returns to the same URL", async () => {
  let release;
  const { wc } = browserFixture({ fetchImpl: () => new Promise(resolve => { release = resolve; }) });
  const request = searchCustomerDirectory(wc, { query: "测试公司", timeoutMs: 50 });
  await new Promise(resolve => setImmediate(resolve));
  wc.emit("did-start-navigation", {}, baseUrl, false, true);
  const value = await request;
  release({ status: 200, ok: true, text: async () => JSON.stringify([{ value: 169, label: "测试公司" }]) });
  assert.equal(value.status, "stale-page"); assert.deepEqual(value.items, []);
  assert.equal(wc.listenerCount("did-start-navigation"), 0); assert.equal(wc.listenerCount("destroyed"), 0);
});
