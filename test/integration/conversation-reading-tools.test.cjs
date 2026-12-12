const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createInitialState } = require("../../electron/state-model.cjs");

test("real Electron focuses AI reading, locates safe search matches and restores local reading preferences", { timeout: 65000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-reading-tools-"));
  t.after(async () => {
    const target = path.resolve(profile);
    assert.equal(path.dirname(target), path.resolve(os.tmpdir())); assert.ok(path.basename(target).startsWith("qiye-reading-tools-"));
    await fs.rm(target, { recursive: true, force: true });
  });
  const state = createInitialState({ defaultSites: [] });
  const now = "2026-10-01T00:00:00.000Z";
  state.companionConversations = [{ id: "reading-tools", workspaceId: "personal", title: "阅读与查找验证", archived: false, createdAt: now, updatedAt: now }];
  state.companionConversationEntries = Array.from({ length: 6 }, (_, index) => ({
    id: `tools-message-${index}`, conversationId: "reading-tools", workspaceId: "personal", turnId: `tools-turn-${Math.floor(index / 2)}`,
    role: index % 2 ? "assistant" : "user", status: "complete", action: "ask", createdAt: new Date(Date.parse(now) + index * 1000).toISOString(), updatedAt: now,
    content: index % 2 ? `## 历史回答 ${index}\n\n` + "一段保留阅读位置的历史内容。\n\n".repeat(22) + (index === 1 ?
      "定位示例第一处。\n\n跨段**样式**能够安全查找。\n\n定位示例第二处。\n\n```sql\nSELECT '<img onerror=alert(1)>' AS Description;\n```\n\n|一|二|三|四|五|六|七|八|九|十|\n|---|---|---|---|---|---|---|---|---|---|\n|值|值|值|值|值|值|值|值|值|最右列定位|\n\n[安全链接](https://example.test/only-in-target)\n\n" : index === 5 ? "另一个回答正文也含 only-in-target，但它不是指定的搜索目标。\n\n" : "") + "结尾文字。" : `历史问题 ${index}`,
  }));
  state.companionRuntimeState = { ...state.companionRuntimeState, activeConversations: { personal: "reading-tools" } };
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  for (const phase of ["exercise", "reopen"]) {
    const child = spawn(require("electron"), [path.join(__dirname, "../fixtures/conversation-reading-tools-probe.cjs")], {
      windowsHide: true, cwd: path.resolve(__dirname, "../.."), stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_READING_TOOLS_PHASE: phase,
        QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
    });
    let output = ""; child.stdout.on("data", chunk => { output += chunk; }); child.stderr.on("data", chunk => { output += chunk; });
    const timer = setTimeout(() => child.kill(), 27000);
    const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); }).finally(() => clearTimeout(timer));
    assert.equal(code, 0, output); assert.match(output, new RegExp(`CONVERSATION_READING_TOOLS_${phase.toUpperCase()}_OK`));
  }
});
