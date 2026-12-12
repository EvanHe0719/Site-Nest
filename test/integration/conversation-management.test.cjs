const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const os = require("node:os");
const { createInitialState } = require("../../electron/state-model.cjs");
const { runConversationManagementProbe } = require("../fixtures/conversation-management-probe.cjs");

test("actual conversation management preserves recycled drafts, separates archive, guards active answers and exports only the selected topic across restarts", { timeout: 180000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-conversation-management-"));
  t.after(async () => {
    const target = path.resolve(profile);
    assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
    assert.ok(path.basename(target).startsWith("qiye-conversation-management-"));
    assert.equal((await fs.lstat(target)).isSymbolicLink(), false);
    await fs.rm(target, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  });
  let requestCount = 0;
  const server = http.createServer(async (request, response) => {
    if (request.method !== "POST") { response.writeHead(404); response.end(); return; }
    let body = ""; for await (const chunk of request) body += chunk;
    const input = JSON.parse(body); assert.equal(input.stream, true); requestCount++;
    assert.equal(input.messages.at(-1).content, "生成期间禁止删除的隔离问题");
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: "隔离回答正在生成，等待停止。" } }] })}\n\n`);
    // Hold this local-only stream until the actual stop action aborts it.
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const state = createInitialState({ defaultSites: [] });
  const now = "2026-10-01T12:00:00.000Z";
  const topic = (id, title, overrides = {}) => ({ id, workspaceId: "personal", title, pinned: false, archived: false, deletedAt: null, createdAt: now, updatedAt: now, ...overrides });
  state.companionConversations = [
    topic("management-target", "管理验收唯一主题"),
    topic("management-other", "另外主题不应导出", { updatedAt: "2026-10-02T12:00:00.000Z" }),
    topic("management-stream", "生成保护验收"),
    topic("management-archive", "已归档独立主题", { archived: true }),
    topic("management-trash", "原有回收主题", { deletedAt: "2026-10-03T12:00:00.000Z" }),
    topic("management-work", "工作主题不应混入", { workspaceId: "work" }),
  ];
  const entry = (conversationId, role, content, index = 0, workspaceId = "personal") => ({
    id: `${conversationId}-${role}`, conversationId, workspaceId, turnId: `${conversationId}-turn`, role, status: "complete", action: "ask", content,
    createdAt: new Date(Date.parse(now) + index * 1000).toISOString(), updatedAt: now,
  });
  state.companionConversationEntries = [
    entry("management-target", "user", "只属于本主题的问题内容"),
    entry("management-target", "assistant", "## 独立分析\n\n**唯一回答正文**，包含中文与 Markdown。\n\n- 保留本主题消息\n- 不包含其他主题", 1),
    entry("management-other", "user", "OTHER_TOPIC_PRIVATE_SENTINEL"),
    entry("management-archive", "user", "ARCHIVED_TOPIC_PRIVATE_SENTINEL"),
    entry("management-trash", "user", "TRASH_TOPIC_PRIVATE_SENTINEL"),
    entry("management-work", "user", "WORK_TOPIC_PRIVATE_SENTINEL", 0, "work"),
  ];
  state.companionRuntimeState = { ...state.companionRuntimeState, activeConversations: { personal: "management-target", work: "management-work" } };
  state.uiSettings.companion = { ...state.uiSettings.companion, enabled: true,
    memory: { ...state.uiSettings.companion.memory, enabled: true, autoCapture: false } };
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const exercise = await runConversationManagementProbe({ profile, phase: "exercise", baseUrl });
  assert.equal(exercise.thread.deletedAt !== null, true); assert.equal(exercise.thread.pinned, true);
  const restored = await runConversationManagementProbe({ profile, phase: "restore", baseUrl });
  assert.equal(restored.thread.deletedAt, null); assert.equal(restored.thread.pinned, true);
  const reopened = await runConversationManagementProbe({ profile, phase: "verify", baseUrl });
  assert.equal(reopened.thread.deletedAt, null); assert.equal(reopened.thread.pinned, true);
  for (const result of [exercise, restored, reopened]) {
    assert.equal(result.messages.length, 2);
    assert.equal(result.draft.text, "待恢复的本机草稿\n这段尚未发送，不进入导出。");
  }
  const exports = path.join(profile, "exports");
  assert.deepEqual((await fs.readdir(exports)).sort(), ["selected-topic.md", "selected-topic.txt"]);
  for (const filename of ["selected-topic.md", "selected-topic.txt"]) {
    const body = await fs.readFile(path.join(exports, filename), "utf8");
    assert.match(body, /管理验收唯一主题/); assert.match(body, /只属于本主题的问题内容/); assert.match(body, /唯一回答正文/);
    assert.doesNotMatch(body, /OTHER_TOPIC_PRIVATE_SENTINEL|ARCHIVED_TOPIC_PRIVATE_SENTINEL|TRASH_TOPIC_PRIVATE_SENTINEL|WORK_TOPIC_PRIVATE_SENTINEL|待恢复的本机草稿/);
  }
  assert.match(await fs.readFile(path.join(exports, "selected-topic.md"), "utf8"), /\*\*唯一回答正文\*\*/);
  const mirror = JSON.parse(await fs.readFile(path.join(profile, "site-nest-data.json"), "utf8"));
  const target = mirror.companionConversations.find(item => item.id === "management-target");
  assert.equal(target.deletedAt, null); assert.equal(target.pinned, true); assert.equal(target.archived, false);
  assert.equal(mirror.companionConversations.find(item => item.id === "management-archive").archived, true);
  assert.ok(mirror.companionConversations.find(item => item.id === "management-trash").deletedAt);
  assert.equal(mirror.companionConversationEntries.filter(item => item.conversationId === target.id).length, 2);
  assert.equal(requestCount, 1, "Only the isolated generation-guard scenario sends an AI request");
});
