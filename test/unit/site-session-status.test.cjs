const test = require("node:test");
const assert = require("node:assert/strict");
const { matchingSessions, summary } = require("../../renderer/site-session-status.js");

const site = { id: "saved", url: "https://example.test/start", workspaceId: "work", browserProfileId: "staff" };
const tab = (id, patch = {}) => ({ tabId: id, siteId: "saved", url: "https://example.test/next", workspaceId: "work", browserProfileId: "staff", ...patch });

test("site status matches saved identity and space/profile, without borrowing another site's host", () => {
  const sessions = [tab("page"), tab("wrong-space", { workspaceId: "personal" }), tab("wrong-profile", { browserProfileId: "default" }),
    tab("wrong-site", { siteId: "another", url: site.url }), tab("same-host", { siteId: null }),
    tab("direct", { siteId: null, url: site.url }), tab("page")];
  assert.deepEqual(matchingSessions(site, sessions).map(item => item.tabId), ["direct", "page"]);
  assert.deepEqual(matchingSessions({ ...site, openMode: "external" }, sessions), []);
});

test("Customer cards cannot switch to another customer even when the original siteId persists", () => {
  const customer = { ...site, url: "http://127.0.0.1:4174/?appPage=credentials&customerId=167&accountId=1" };
  const sessions = [tab("right", { url: customer.url }), tab("another-customer", { url: customer.url.replace("167", "168") }),
    tab("another-account", { url: customer.url.replace("accountId=1", "accountId=2") }), tab("another-page", { url: "http://127.0.0.1:4174/" })];
  assert.deepEqual(matchingSessions(customer, sessions).map(item => item.tabId), ["right"]);
});

test("unbound tabs need the full URL including query and hash; defaults cover legacy records", () => {
  const shortcut = { id: "shortcut", url: "https://example.test/?customer=1#record" };
  const sessions = [{ tabId: "same", url: shortcut.url }, { tabId: "query", url: "https://example.test/?customer=2#record" },
    { tabId: "hash", url: "https://example.test/?customer=1#other" }];
  assert.deepEqual(matchingSessions(shortcut, sessions).map(item => item.tabId), ["same"]);
  assert.deepEqual(matchingSessions({ ...shortcut, url: "bad value" }, [{ tabId: "invalid", url: "bad value" }]), []);
});

test("session summary distinguishes all asleep, mixed and open state without mutating input order", () => {
  const list = [tab("b", { lifecycleState: "suspended", createdAt: "2026-10-12T02:00:00Z" }),
    tab("a", { lifecycleState: "warm", createdAt: "2026-10-12T01:00:00Z" })];
  const source = JSON.stringify(list);
  assert.deepEqual(summary(matchingSessions(site, list)), { title: "已打开 2 页", detail: "其中 1 页已休眠", total: 2, sleeping: 1 });
  assert.deepEqual(summary([list[0]]), { title: "已休眠 1 页", detail: "切回时恢复网页", total: 1, sleeping: 1 });
  assert.equal(summary([]).title, "未打开"); assert.equal(summary([], true).title, "外部浏览器打开");
  assert.equal(JSON.stringify(list), source);
  assert.deepEqual(matchingSessions(site, list).map(item => item.tabId), ["a", "b"]);
});
