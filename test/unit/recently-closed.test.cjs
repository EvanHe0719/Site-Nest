const assert = require("node:assert/strict");
const test = require("node:test");
const { hostname, closedTime, selectRecords } = require("../../renderer/recently-closed.js");

test("recently closed filtering preserves explicit identities, scope and newest-first order without mutating records", () => {
  const records = [
    { id: "older", workspaceId: "personal", title: "文章", url: "https://example.test/old", closedAt: "2026-10-01T01:00:00Z" },
    { id: "work", workspaceId: "work", title: "项目 Alpha", url: "https://work.test/ALPHA?q=private", closedAt: "2026-10-01T03:00:00Z" },
    { id: "newer", workspaceId: "personal", title: "文章二", url: "https://example.test/new", closedAt: "2026-10-01T02:00:00Z" },
  ];
  const snapshot = JSON.stringify(records);
  assert.deepEqual(selectRecords(records).map(record => record.id), ["newer", "older"]);
  assert.deepEqual(selectRecords(records, { scope: "all" }).map(record => record.id), ["work", "newer", "older"]);
  assert.deepEqual(selectRecords(records, { scope: "all", query: "  alpha   WORK.test " }).map(record => record.id), ["work"]);
  assert.deepEqual(selectRecords(records, { scope: "all", query: "q=private" }).map(record => record.id), ["work"], "Full URL remains locally searchable");
  assert.equal(selectRecords(records, { workspaceId: "research" }).length, 0);
  assert.equal(JSON.stringify(records), snapshot);
  assert.deepEqual(selectRecords([null, {}, records[0], records[0]], { scope: "all" }).map(record => record.id), ["older"]);
});

test("recently closed metadata discloses only the host and uses bounded relative times", () => {
  assert.equal(hostname("https://user:password@example.test/path?token=private#email"), "example.test");
  assert.equal(hostname("javascript:alert(1)"), "网页");
  assert.equal(hostname("not-a-url"), "网页");
  const now = Date.parse("2026-10-01T10:00:00Z");
  assert.equal(closedTime("2026-10-01T10:01:00Z", now), "刚刚关闭");
  assert.equal(closedTime("2026-10-01T09:57:00Z", now), "3 分钟前");
  assert.equal(closedTime("2026-10-01T08:00:00Z", now), "2 小时前");
  assert.equal(closedTime("2026-09-29T10:00:00Z", now), "2 天前");
  assert.equal(closedTime(null, now), "关闭时间未知");
});
