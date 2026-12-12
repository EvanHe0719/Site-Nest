const test = require("node:test");
const assert = require("node:assert/strict");
const { filterScripts, hasIssues } = require("../../renderer/userscript-library.js");
const { relevantToPage } = require("../../renderer/userscript-diagnostics.js");

const scripts = [
  { id: "enabled", name: "Support helper", enabled: true, matches: ["https://Desk.Example.com/*"], tagIds: ["work"] },
  { id: "disabled", name: "Reading", enabled: false, includes: ["https://books.example/*"], tagIds: ["read"] },
  { id: "error", name: "Needs attention", enabled: false, errorCount: 3, disabledReason: "连续严重错误 3 次，已自动暂停", tagIds: ["work"] },
  { id: "recovered", name: "Recovered", enabled: true, errorCount: 0, runtimeStats: { failureCount: 5 } },
  { id: "trash", name: "Support deleted", enabled: true, deletedAt: "2026-10-05", matches: ["https://desk.example.com/*"], tagIds: ["work"] },
];
const ids = values => values.map(value => value.id);

test("installed and trash are disjoint before applying combined filters", () => {
  assert.deepEqual(ids(filterScripts(scripts)), ["enabled", "disabled", "error", "recovered"]);
  assert.deepEqual(ids(filterScripts(scripts, { tab: "trash", search: "DESK.EXAMPLE.COM", tagId: "work" })), ["trash"]);
  assert.deepEqual(ids(filterScripts(scripts, { search: "support", status: "enabled", tagId: "work" })), ["enabled"]);
  assert.equal(scripts.length, 5, "Filtering leaves installed and deleted records untouched");
});

test("name and declared domain searches ignore casing and outside whitespace", () => {
  assert.deepEqual(ids(filterScripts(scripts, { search: "  desk.EXAMPLE.com  " })), ["enabled"]);
  assert.deepEqual(ids(filterScripts(scripts, { search: "reading" })), ["disabled"]);
  assert.deepEqual(ids(filterScripts(scripts, { search: "books.example" })), ["disabled"]);
});

test("error filtering reflects current problems rather than lifetime error counters", () => {
  assert.deepEqual(ids(filterScripts(scripts, { status: "errors" })), ["error"]);
  assert.equal(hasIssues({ compatibility: { compatible: false } }), true);
  assert.equal(hasIssues(scripts[3]), false);
  assert.deepEqual(ids(filterScripts(scripts, { status: "disabled", tagId: "read" })), ["disabled"]);
});

test("page diagnostics keep matched and stopped or failed runs visible", () => {
  for (const status of ["running", "success", "failure", "timeout", "stopped", "denied"]) assert.equal(relevantToPage({ status }), true, status);
  assert.equal(relevantToPage({ status: "waiting", matched: true }), true);
  assert.equal(relevantToPage({ status: "blocked", requiresReload: true }), true);
  assert.equal(relevantToPage({ status: "disabled", canStop: true }), true);
  assert.equal(relevantToPage({ status: "disabled", matched: false }), false);
  assert.equal(relevantToPage({ status: "blocked", matched: false }), false);
});
