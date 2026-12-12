const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { editMemoryFact } = require("../../electron/companion/memory-model.cjs");
const { CompanionSummaryDrafts, summaryDraft } = require("../../electron/companion/summary-drafts.cjs");
const { createSafeSnapshot, createSyncEnvelope } = require("../../electron/google-drive-sync-data.cjs");
const { applyRemoteEnvelopeToState } = require("../../electron/google-sync-state.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const { normalizeCompanionSettings } = require("../../electron/companion/index.cjs");

const NOW = "2026-09-08T06:00:00.000Z";
const BEFORE = "2026-09-07T06:00:00.000Z";
const old = { id: "city-fact", workspaceId: "personal", content: "我住在上海", source: "automatic", createdAt: BEFORE, updatedAt: BEFORE };
const change = { id: old.id, content: "我现在住在杭州", expectedUpdatedAt: BEFORE, expectedContent: old.content, confirmReplace: true };

test("memory correction replaces selected fact preserving its identity and creation time", () => {
  const facts = editMemoryFact([old], change, { now: NOW });
  assert.equal(facts.length, 1);
  assert.equal(facts[0].id, old.id);
  assert.equal(facts[0].createdAt, BEFORE);
  assert.equal(facts[0].updatedAt, NOW);
  assert.equal(facts[0].content, change.content);
  assert.equal(facts[0].source, "explicit");
  assert.equal(facts[0].workspaceId, "personal");
  assert.equal(old.content, "我住在上海");
  assert.equal(editMemoryFact(facts, { ...change, expectedUpdatedAt: NOW, expectedContent: change.content }, { now: BEFORE })[0].updatedAt, "2026-09-08T06:00:00.001Z");
});

test("memory correction requires confirmation and rejects stale, missing, duplicate or empty edits", () => {
  assert.throws(() => editMemoryFact([old], { ...change, confirmReplace: false }), { code: "MEMORY_CONFIRM_REQUIRED" });
  assert.throws(() => editMemoryFact([old], { ...change, expectedUpdatedAt: NOW }), { code: "MEMORY_CONFLICT" });
  assert.throws(() => editMemoryFact([old], { ...change, expectedContent: "其他内容" }), { code: "MEMORY_CONFLICT" });
  assert.throws(() => editMemoryFact([], change), { code: "MEMORY_NOT_FOUND" });
  assert.throws(() => editMemoryFact([old], { ...change, content: " " }), { code: "INVALID_INPUT" });
  assert.throws(() => editMemoryFact([old], { ...change, content: "x".repeat(1001) }), { code: "INVALID_INPUT" });
  assert.throws(() => editMemoryFact([old, { ...old, id: "other", content: change.content }], change), { code: "MEMORY_DUPLICATE" });
  assert.equal(editMemoryFact([old], { ...change, content: "我的测试站密码是 test-only" })[0].sensitive, true);
});

test("corrected fact syncs under the same id and remote merge does not resurrect its old content", () => {
  const local = createInitialState({ now: BEFORE, defaultSites: [] });
  local.uiSettings.companion = normalizeCompanionSettings({ memory: { enabled: true, syncEnabled: true } });
  local.companionMemoryFacts = [old];
  const remote = structuredClone(local);
  remote.updatedAt = NOW;
  remote.companionMemoryFacts = editMemoryFact(remote.companionMemoryFacts, change, { now: NOW });
  assert.equal(createSafeSnapshot(remote).companionMemoryFacts[0].updatedAt, NOW);
  const merged = applyRemoteEnvelopeToState(local, createSyncEnvelope(remote), { mode: "merge" }).state;
  assert.equal(merged.companionMemoryFacts.length, 1);
  assert.equal(merged.companionMemoryFacts[0].id, old.id);
  assert.equal(merged.companionMemoryFacts[0].content, change.content);
});

const summary = { answer: "测试文章的总结", source: { title: "文章标题", url: "https://example.com/article" } };
test("summary creates personal source-linked drafts with no guessed date or automatic reminder", () => {
  const record = summaryDraft(summary, "timeline", { now: NOW });
  assert.equal(record.workspaceId, "personal");
  assert.equal(record.trackId, "personal");
  assert.equal(record.sourceType, "webpage");
  assert.equal(record.sourceUrl, summary.source.url);
  assert.equal(record.sourceTitle, summary.source.title);
  assert.equal(record.summary, summary.answer);
  const task = summaryDraft(summary, "task");
  assert.equal(task.workspaceId, "personal");
  assert.match(task.notes, /https:\/\/example.com\/article/);
  for (const field of ["id", "startAt", "dueAt", "reminderOffsets"]) assert.equal(Object.hasOwn(task, field), false);
});

test("summary draft cache is bounded, expires and rejects other webpages and payload types", () => {
  let now = 1000;
  const drafts = new CompanionSummaryDrafts({ now: () => now, maxEntries: 2, ttlMs: 100 });
  const first = drafts.remember(1, summary);
  assert.equal(drafts.draft(first, "timeline", 1).sourceUrl, summary.source.url);
  assert.throws(() => drafts.draft(first, "timeline", 2));
  assert.throws(() => drafts.draft(first, "execute", 1));
  now += 101;
  assert.throws(() => drafts.draft(first, "task", 1));
  drafts.remember(1, summary);
  drafts.remember(1, summary);
  assert.equal(drafts.entries.size, 2);
  assert.equal(drafts.entries.has(first), false);
});

test("summary widget exposes only draft actions and trusted renderer opens confirmation forms", () => {
  const source = fs.readFileSync(path.join(__dirname, "../../renderer/app.js"), "utf8");
  const handler = source.slice(source.indexOf("function openCompanionDraft("), source.indexOf("async function askCompanionFromQuickBox"));
  assert.match(handler, /openTimelineEventModal/);
  assert.match(handler, /openTaskModal\(\)/);
  assert.doesNotMatch(handler, /addTask|addTimelineEvent|requestSubmit|\.submit\(/);
  assert.match(source, /companionMemorySearch\?\.addEventListener\("input", renderCompanionMemoryFacts\)/);
  const provider = fs.readFileSync(path.join(__dirname, "../../electron/translation/openai-compatible-provider.cjs"), "utf8");
  assert.match(provider, /prefer their current content over contradictory older conversation history/);
});
