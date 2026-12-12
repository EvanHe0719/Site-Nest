const test = require("node:test");
const assert = require("node:assert/strict");
const { createCustomerContextService, isZohoCustomerPage } = require("../../electron/sites/customer-context-service.cjs");

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function fixture(overrides = {}) {
  let clock = 1000, company = { status: "detected", name: "测试公司" }, destroyed = false, active;
  let directoryHook = async () => ({ status: "ok", items: [{ id: "169", name: "测试公司" }] });
  let companyHook = async () => company;
  let credentialsHook = async () => ({ status: "ok", items: [{ id: "501", loginName: "test-user" }] });
  let secretHook = async () => ({ status: "ok", secret: "fixture-secret", message: "密码已显示" });
  const calls = { directory: [], open: [], credentials: [], secret: [], copy: [], invalidated: [], scans: 0 };
  const contents = { isDestroyed: () => destroyed, executeJavaScript: async () => { calls.scans++; return companyHook(); } };
  const source = { tabId: "source", workspaceId: "work", url: "https://desk.zoho.com.cn/agent/example/tickets/123", navigationDocumentId: 1, view: { webContents: contents } };
  const tabs = new Map([[source.tabId, source]]);
  active = source;
  const service = createCustomerContextService({
    activeTab: () => active, findTab: id => tabs.get(id), currentUrl: tab => tab.url, now: () => clock,
    directory: async (...args) => { calls.directory.push(args); return directoryHook(...args); },
    openTarget: async (...args) => { calls.open.push(args); return { opened: true }; },
    listCredentials: async (...args) => { calls.credentials.push(args); return credentialsHook(...args); },
    readSecret: async (...args) => { calls.secret.push(args); return secretHook(...args); },
    copySecret: async secret => { calls.copy.push(secret); },
    invalidate: value => { calls.invalidated.push(value); },
    ...overrides,
  });
  return { service, source, contents, tabs, calls,
    advance: value => { clock += value; }, setActive: value => { active = value; },
    setCompany: value => { company = typeof value === "string" ? { status: "detected", name: value } : value; },
    setDestroyed: () => { destroyed = true; }, setDirectory: fn => { directoryHook = fn; }, setCompanyHook: fn => { companyHook = fn; },
    setCredentials: fn => { credentialsHook = fn; }, setSecret: fn => { secretHook = fn; },
  };
}

test("context accepts only supported HTTPS Zoho hosts and the requested active tab", async () => {
  assert.equal(isZohoCustomerPage("https://desk.zoho.com.cn/agent/example/tickets/1"), true);
  for (const url of ["http://desk.zoho.com/", "https://desk.zoho.com.evil.example/", "file:///ticket", "bad-url"]) {
    assert.equal(isZohoCustomerPage(url), false);
  }
  const f = fixture();
  assert.equal((await f.service.scan({ tabId: "other" })).status, "unavailable");
  f.source.url = "https://customer.example/";
  assert.equal((await f.service.scan()).status, "unavailable");
  assert.equal(f.calls.directory.length, 0);
});

test("successful scan publishes an opaque token and opens only an explicit returned customer", async () => {
  const f = fixture(), value = await f.service.scan();
  assert.equal(value.companyName, "测试公司"); assert.equal(value.sourceTabId, "source");
  assert.match(value.token, /^[a-f0-9-]{36}$/);
  assert.deepEqual(f.calls.directory[0].slice(1), ["测试公司", { connect: false }]);
  assert.deepEqual(await f.service.open({ token: value.token, customerId: 169 }), { opened: true });
  assert.equal(f.calls.open[0][0], f.source); assert.equal(f.calls.open[0][2].id, "169");
  await f.service.open({ token: value.token, directory: true });
  assert.equal(f.calls.open[1][2], null);
});

test("cache rechecks the current company without repeating directory calls and force/connect bypass it", async () => {
  const f = fixture(), first = await f.service.scan();
  const initialScans = f.calls.scans;
  const second = await f.service.scan();
  assert.equal(second.token, first.token); assert.equal(f.calls.directory.length, 1); assert.equal(f.calls.scans, initialScans + 1);
  f.advance(60000);
  const expiredCache = await f.service.scan();
  assert.notEqual(expiredCache.token, first.token); assert.equal(f.calls.directory.length, 2);
  await f.service.scan({ force: true }); assert.equal(f.calls.directory.length, 3);
  await f.service.scan({ connect: true }); assert.equal(f.calls.directory.length, 4);
  assert.deepEqual(f.calls.directory.at(-1)[2], { connect: true });
});

test("polling the same company keeps the current credentials visible without invalidation", async () => {
  const f = fixture(), first = await f.service.scan();
  await f.service.credentials({ token: first.token, customerId: "169" });
  for (let index = 0; index < 3; index++) assert.equal((await f.service.scan()).token, first.token);
  assert.equal(f.calls.directory.length, 1);
  assert.deepEqual(f.calls.invalidated, []);
  await f.service.scan({ force: true });
  assert.deepEqual(f.calls.invalidated, [], "refreshing the unchanged company does not clear a displayed password unnecessarily");
});

test("a changed company invalidates displayed credentials before its slow directory lookup completes", async () => {
  const f = fixture(); await f.service.scan();
  const held = deferred(); let completed = false;
  f.setCompany("另一家公司");
  f.setDirectory(() => {
    assert.deepEqual(f.calls.invalidated, [{ sourceTabId: "source" }], "the notification must precede the new directory request");
    return held.promise;
  });
  const operation = f.service.scan().then(result => { completed = true; return result; });
  await new Promise(resolve => setImmediate(resolve));
  try {
    assert.deepEqual(f.calls.invalidated, [{ sourceTabId: "source" }]);
    assert.equal(f.calls.directory.length, 2);
    assert.equal(completed, false, "old credentials can be cleared while the new customer is still loading");
  } finally {
    held.resolve({ status: "ok", items: [{ id: "170", name: "另一家公司" }] });
  }
  assert.equal((await operation).companyName, "另一家公司");
});

test("a secret request detecting a changed company notifies the renderer before rejecting", async () => {
  for (const action of ["reveal", "copy"]) {
    const f = fixture(), value = await f.service.scan();
    await f.service.credentials({ token: value.token, customerId: "169" });
    f.setCompany("另一家公司");
    await assert.rejects(f.service.secret({ token: value.token, customerId: "169", credentialId: "501", action }), error => {
      assert.deepEqual(f.calls.invalidated, [{ sourceTabId: "source" }], "the old password is invalidated before the rejection reaches the caller");
      return /公司已变化/.test(error.message);
    });
    assert.equal(f.calls.secret.length, 0);
    assert.equal(f.calls.copy.length, 0);
  }
});

test("same-document company changes invalidate cached results and old tokens", async () => {
  const f = fixture(), first = await f.service.scan();
  f.setCompany("另一家公司");
  await assert.rejects(f.service.open({ token: first.token, customerId: "169" }), /公司已变化/);
  f.setDirectory(async () => ({ status: "ok", items: [{ id: "170", name: "另一家公司" }] }));
  const second = await f.service.scan();
  assert.equal(second.companyName, "另一家公司"); assert.equal(f.calls.directory.length, 2);
  await assert.rejects(f.service.open({ token: first.token, customerId: "169" }), /已过期/);
  await f.service.open({ token: second.token, customerId: "170" });
  assert.equal(f.calls.open.length, 1); assert.equal(f.calls.open[0][2].id, "170");
});

test("company changes during the directory request cannot publish a stale association", async () => {
  const f = fixture(), held = deferred();
  f.setDirectory(() => held.promise);
  const operation = f.service.scan();
  await new Promise(resolve => setImmediate(resolve));
  f.setCompany("另一家公司");
  held.resolve({ status: "ok", items: [{ id: "169", name: "测试公司" }] });
  await assert.rejects(operation, /公司已变化/);
  assert.equal(f.calls.open.length, 0);
});

test("source URL, document, renderer, active tab and runtime identity changes reject previously issued tokens", async () => {
  const changes = [
    f => { f.source.url += "?changed=1"; },
    f => { f.source.navigationDocumentId++; },
    f => { f.source.view.webContents = { ...f.contents }; },
    f => { f.setActive({ tabId: "other" }); },
    f => { f.tabs.delete(f.source.tabId); },
    f => { f.tabs.set(f.source.tabId, { ...f.source }); },
    f => { f.setDestroyed(); },
  ];
  for (const change of changes) {
    const f = fixture(), value = await f.service.scan();
    change(f);
    await assert.rejects(f.service.open({ token: value.token, customerId: "169" }), /已变化/);
    assert.equal(f.calls.open.length, 0);
  }
});

test("source changes while extraction or directory is pending cannot publish results", async () => {
  for (const stage of ["company", "directory"]) {
    const f = fixture(), held = deferred();
    if (stage === "company") f.setCompanyHook(() => held.promise); else f.setDirectory(() => held.promise);
    const operation = f.service.scan();
    await new Promise(resolve => setImmediate(resolve));
    f.source.navigationDocumentId++;
    held.resolve(stage === "company" ? { status: "detected", name: "测试公司" } : { status: "ok", items: [{ id: "169", name: "测试公司" }] });
    await assert.rejects(operation, /工单已变化/);
    assert.equal(f.calls.open.length, 0);
  }
});

test("expired or forged tokens and customer IDs outside directory results never open a target", async () => {
  const f = fixture(), value = await f.service.scan();
  for (const customerId of ["170", "169&accountId=1", "", null]) {
    await assert.rejects(f.service.open({ token: value.token, customerId }), /不在当前匹配结果/);
  }
  await assert.rejects(f.service.open({ token: "forged", customerId: "169" }), /已过期/);
  f.advance(5 * 60000);
  await assert.rejects(f.service.open({ token: value.token, customerId: "169" }), /已过期/);
  assert.equal(f.calls.open.length, 0);
});

test("missing and ambiguous contacts never search the directory and concurrent scans coalesce", async () => {
  const f = fixture();
  for (const status of ["missing", "ambiguous"]) {
    f.setCompany({ status, candidates: [] });
    const value = await f.service.scan();
    assert.equal(value.status, status); assert.deepEqual(value.items, []);
  }
  assert.equal(f.calls.directory.length, 0);
  f.setCompany("测试公司");
  const held = deferred(); f.setDirectory(() => held.promise);
  const first = f.service.scan(), second = f.service.scan();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.calls.directory.length, 1);
  held.resolve({ status: "ok", items: [{ id: "169", name: "测试公司" }] });
  assert.equal((await first).token, (await second).token);
});

test("credentials and secret reads use only the matched customer and never cache a revealed password", async () => {
  const f = fixture(), value = await f.service.scan();
  const input = { token: value.token, customerId: "169" };
  assert.deepEqual(await f.service.credentials(input), { status: "ok", items: [{ id: "501", loginName: "test-user" }] });
  assert.equal(f.calls.credentials[0][0], f.source);
  assert.equal(f.calls.credentials[0][1].token, value.token);
  assert.equal(f.calls.credentials[0][2].id, "169");
  const reveal = { ...input, credentialId: "501", action: "reveal" };
  const revealed = await f.service.secret(reveal);
  assert.equal(revealed.status, "ok"); assert.equal(revealed.secret, "fixture-secret");
  assert.equal(typeof revealed.message, "string"); assert.ok(revealed.message.length > 0);
  assert.deepEqual(Object.keys(revealed).sort(), ["message", "secret", "status"]);
  assert.equal(f.calls.secret[0][0], f.source);
  assert.equal(f.calls.secret[0][2].id, "169");
  assert.deepEqual(f.calls.secret[0][3], { credentialId: "501", action: "reveal" });
  await f.service.secret(reveal);
  assert.equal(f.calls.secret.length, 2, "every password reveal checks the Customer permission again");
  assert.equal(f.calls.copy.length, 0);
  assert.equal(JSON.stringify(await f.service.scan()).includes("fixture-secret"), false, "the cached association never retains the revealed password");
});

test("password copy returns only its acknowledgement and clears its renderer-facing secret", async () => {
  const f = fixture(), value = await f.service.scan();
  await f.service.credentials({ token: value.token, customerId: "169" });
  const result = await f.service.secret({ token: value.token, customerId: "169", credentialId: "501", action: "copy" });
  assert.deepEqual(f.calls.copy, ["fixture-secret"]);
  assert.deepEqual(result, { status: "ok", message: "密码已复制，30秒后自动清除", clearAfterSeconds: 30 });
  assert.equal(Object.hasOwn(result, "secret"), false);
  assert.equal(JSON.stringify(result).includes("fixture-secret"), false);
});

test("forged or expired associations and customers outside the match never request credentials or secrets", async () => {
  for (const method of ["credentials", "secret"]) {
    const f = fixture(), value = await f.service.scan();
    if (method === "secret") await f.service.credentials({ token: value.token, customerId: "169" });
    const previousCredentials = f.calls.credentials.length;
    const base = { token: value.token, customerId: "169", credentialId: "501", action: "reveal" };
    for (const customerId of ["170", "169&accountId=1", "", null]) {
      await assert.rejects(f.service[method]({ ...base, customerId }));
    }
    await assert.rejects(f.service[method]({ ...base, token: "forged" }));
    f.advance(5 * 60000);
    await assert.rejects(f.service[method](base));
    assert.equal(f.calls.credentials.length, previousCredentials);
    assert.equal(f.calls.secret.length, 0);
    assert.equal(f.calls.copy.length, 0);
  }
});

test("invalid secret action or credential ID is rejected before accessing Customer", async () => {
  const f = fixture(), value = await f.service.scan();
  await f.service.credentials({ token: value.token, customerId: "169" });
  const base = { token: value.token, customerId: "169", credentialId: "501", action: "reveal" };
  for (const action of [undefined, "", "delete", "COPY", null]) await assert.rejects(f.service.secret({ ...base, action }));
  for (const credentialId of [undefined, "", "0", "-1", "0501", "1.5", "501&customerId=170", "9007199254740992", {}, null]) {
    await assert.rejects(f.service.secret({ ...base, credentialId }));
  }
  assert.equal(f.calls.secret.length, 0);
  assert.equal(f.calls.copy.length, 0);
});

test("changed company, source document or active tab blocks metadata and password reads before the request", async () => {
  for (const method of ["credentials", "secret"]) {
    for (const change of [f => f.setCompany("另一家公司"), f => { f.source.navigationDocumentId++; }, f => f.setActive({ tabId: "other" })]) {
      const f = fixture(), value = await f.service.scan();
      if (method === "secret") await f.service.credentials({ token: value.token, customerId: "169" });
      const previousCredentials = f.calls.credentials.length;
      change(f);
      await assert.rejects(f.service[method]({ token: value.token, customerId: "169", credentialId: "501", action: "copy" }), /已变化/);
      assert.equal(f.calls.credentials.length, previousCredentials);
      assert.equal(f.calls.secret.length, 0);
      assert.equal(f.calls.copy.length, 0);
    }
  }
});

test("company, document and active-tab changes during a request reject metadata and secrets without copying", async () => {
  const operations = [
    { method: "credentials", hook: "setCredentials", result: { status: "ok", items: [{ id: "501", loginName: "test-user" }] } },
    { method: "secret", hook: "setSecret", action: "reveal", result: { status: "ok", secret: "fixture-secret" } },
    { method: "secret", hook: "setSecret", action: "copy", result: { status: "ok", secret: "fixture-secret" } },
  ];
  for (const operation of operations) {
    for (const change of [f => f.setCompany("另一家公司"), f => { f.source.navigationDocumentId++; }, f => f.setActive({ tabId: "other" })]) {
      const f = fixture(), value = await f.service.scan(), held = deferred();
      if (operation.method === "secret") await f.service.credentials({ token: value.token, customerId: "169" });
      f[operation.hook](() => held.promise);
      const request = f.service[operation.method]({ token: value.token, customerId: "169", credentialId: "501", action: operation.action });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(f.calls[operation.method].length, 1, "the source changes only after the actual read started");
      change(f);
      held.resolve(operation.result);
      await assert.rejects(request, /已变化/);
      assert.equal(f.calls.copy.length, 0, "a stale password cannot reach the clipboard");
    }
  }
});

test("a forbidden or failed password response never copies or returns its secret", async () => {
  for (const action of ["reveal", "copy"]) {
    const f = fixture(), value = await f.service.scan();
    await f.service.credentials({ token: value.token, customerId: "169" });
    f.setSecret(async () => ({ status: "forbidden", message: "403：没有访问权限", secret: "must-not-leak" }));
    const result = await f.service.secret({ token: value.token, customerId: "169", credentialId: "501", action });
    assert.equal(result.status, "forbidden");
    assert.equal(JSON.stringify(result).includes("must-not-leak"), false);
    assert.equal(Object.hasOwn(result, "secret"), false);
    assert.equal(f.calls.copy.length, 0);
    f.setSecret(async () => { throw new Error("403 forbidden"); });
    await assert.rejects(f.service.secret({ token: value.token, customerId: "169", credentialId: "501", action }), /403/);
    assert.equal(f.calls.copy.length, 0);
  }
});

test("missing credential or password callbacks fail closed without copying", async () => {
  for (const [method, dependency] of [["credentials", "listCredentials"], ["secret", "readSecret"], ["secret", "copySecret"]]) {
    const f = fixture({ [dependency]: undefined }), value = await f.service.scan();
    if (method === "secret") await f.service.credentials({ token: value.token, customerId: "169" });
    const input = { token: value.token, customerId: "169", credentialId: "501", action: "copy" };
    let result;
    try { result = await f.service[method](input); } catch (error) { assert.ok(error instanceof Error); }
    assert.notEqual(result?.status, "ok");
    assert.equal(Object.hasOwn(result || {}, "secret"), false);
    assert.equal(f.calls.copy.length, 0);
  }
});

test("secrets require a previously returned credential ID and failed reloads revoke old IDs", async () => {
  const f = fixture(), value = await f.service.scan();
  const input = { token: value.token, customerId: "169", credentialId: "501", action: "reveal" };
  await assert.rejects(f.service.secret(input));
  assert.equal(f.calls.secret.length, 0, "even a real ID needs an authorized directory result first");
  await f.service.credentials({ token: value.token, customerId: "169" });
  await assert.rejects(f.service.secret({ ...input, credentialId: "502" }));
  assert.equal(f.calls.secret.length, 0, "a forged but syntactically valid ID never reaches the read callback");
  f.setCredentials(async () => ({ status: "forbidden", message: "403：没有访问权限" }));
  assert.equal((await f.service.credentials({ token: value.token, customerId: "169" })).status, "forbidden");
  await assert.rejects(f.service.secret(input));
  assert.equal(f.calls.secret.length, 0, "permission loss invalidates the previous allowed IDs");
  assert.equal(f.calls.copy.length, 0);
});
