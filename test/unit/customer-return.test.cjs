const test = require("node:test");
const assert = require("node:assert/strict");
const { createCustomerReturnService } = require("../../electron/sites/customer-return.cjs");

function fixture() {
  let clock = 1000;
  const source = { tabId: "source", workspaceId: "work", url: "https://desk.zoho.com/agent/example/tickets/15?view=detail" };
  const target = { tabId: "target", workspaceId: "work", url: "http://localhost:4174/?appPage=credentials&customerId=167" };
  const tabs = new Map([[source.tabId, source], [target.tabId, target]]);
  const service = createCustomerReturnService({ findTab: id => tabs.get(id), currentUrl: tab => tab.url, now: () => clock });
  return { service, source, target, tabs, advance: time => { clock += time; } };
}

test("Customer return stores runtime identity and hashes without exposing URLs in its snapshot", () => {
  const { service, source, target } = fixture();
  const origin = service.capture(source);
  assert.equal(Object.hasOwn(origin, "url"), false);
  service.link(target, origin);
  assert.deepEqual(service.snapshot(target), { targetTabId: "target", label: "返回原工单", available: true, message: "切回之前的标签，保留页面状态" });
  assert.equal(service.sourceForReturn(target), source);
  assert.equal(service.snapshot(source), null);
});

test("closed, replaced and navigated sources never return to another customer or a recycled tab id", () => {
  const { service, source, target, tabs } = fixture();
  service.link(target, service.capture(source));
  const oldUrl = source.url; source.url = oldUrl.replace("15?", "16?");
  assert.equal(service.snapshot(target).available, false);
  assert.throws(() => service.sourceForReturn(target), /切换到其他页面/);
  source.url = oldUrl; assert.equal(service.sourceForReturn(target), source);
  tabs.delete(source.tabId); assert.throws(() => service.sourceForReturn(target), /已关闭/);
  tabs.set(source.tabId, { ...source }); assert.throws(() => service.sourceForReturn(target), /已关闭/);
});

test("Customer target navigation hides the origin link until the same target is shown again", () => {
  const { service, source, target, tabs } = fixture();
  service.link(target, service.capture(source));
  const oldUrl = target.url; target.url = oldUrl.replace("167", "168");
  assert.equal(service.snapshot(target), null);
  assert.throws(() => service.sourceForReturn(target), /没有可返回/);
  target.url = oldUrl; assert.equal(service.snapshot(target).available, true);
  tabs.set(target.tabId, { ...target }); assert.equal(service.snapshot(target), null);
});

test("picker source tokens keep the explicit source, expire and never guess from a later active tab", () => {
  const { service, source, target, advance } = fixture();
  const token = service.issue(source);
  assert.match(token, /^[a-f\d-]{36}$/);
  service.link(target, service.resolve(token));
  assert.equal(service.sourceForReturn(target), source);
  advance(30 * 60_000);
  assert.throws(() => service.resolve(token), /已过期/);
  assert.throws(() => service.resolve("forged"), /已过期/);
  assert.equal(service.issue(null), "");
});

test("opening from another explicit source replaces only that target's previous origin", () => {
  const { service, source, target, tabs } = fixture();
  const second = { ...source, tabId: "second", url: "https://example.com/help" }; tabs.set(second.tabId, second);
  service.link(target, service.capture(source));
  service.link(target, null); assert.equal(service.sourceForReturn(target), source);
  service.link(target, service.capture(target)); assert.equal(service.sourceForReturn(target), source);
  service.link(target, service.capture(second));
  assert.equal(service.snapshot(target).label, "返回原页面");
  assert.equal(service.sourceForReturn(target), second);
});

test("runtime return associations do not carry into a new service instance after restart", () => {
  const { service, source, target, tabs } = fixture();
  service.link(target, service.capture(source));
  const restarted = createCustomerReturnService({ findTab: id => tabs.get(id), currentUrl: tab => tab.url });
  assert.equal(restarted.snapshot(target), null);
});
