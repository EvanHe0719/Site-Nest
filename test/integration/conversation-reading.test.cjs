const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { DatabaseSync } = require("node:sqlite");
const { createInitialState } = require("../../electron/state-model.cjs");

test("real Electron preserves scoped drafts across restarts and never steals an older-message reading position", { timeout: 100000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-conversation-reading-"));
  t.after(async () => {
    const target = path.resolve(profile); assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
    assert.ok(path.basename(target).startsWith("qiye-conversation-reading-")); await fs.rm(target, { recursive: true, force: true });
  });
  const state = createInitialState({ defaultSites: [] });
  const now = "2026-09-25T12:00:00.000Z";
  state.companionConversations = [
    { id: "reading-personal-a", workspaceId: "personal", title: "个人阅读主题", archived: false, createdAt: now, updatedAt: now },
    { id: "reading-personal-b", workspaceId: "personal", title: "个人另一主题", archived: false, createdAt: now, updatedAt: now },
    { id: "reading-work", workspaceId: "work", title: "工作独立主题", archived: false, createdAt: now, updatedAt: now },
  ];
  state.companionConversationEntries = Array.from({ length: 6 }, (_, index) => ({
    id: `reading-seed-${index}`, conversationId: "reading-personal-a", workspaceId: "personal", turnId: `reading-turn-${Math.floor(index / 2)}`,
    role: index % 2 ? "assistant" : "user", status: "complete", action: "ask",
    content: index % 2 ? `## 较早的回答 ${index}\n\n` + Array.from({ length: 22 }, (_unused, row) => `第 ${row + 1} 段历史内容：阅读旧消息时，新的回答不应改变正在看的位置。`).join("\n\n") : `历史问题 ${index}`,
    createdAt: new Date(Date.parse(now) + index * 1000).toISOString(), updatedAt: now,
  }));
  state.companionRuntimeState = { ...state.companionRuntimeState, activeConversations: { personal: "reading-personal-a", work: "reading-work" } };
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const run = async phase => {
    const child = spawn(require("electron"), [path.join(__dirname, "../fixtures/conversation-reading-probe.cjs")], {
      windowsHide: true, cwd: path.resolve(__dirname, "../.."), stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_READING_PHASE: phase,
        QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
    });
    let output = ""; child.stdout.on("data", chunk => { output += chunk; }); child.stderr.on("data", chunk => { output += chunk; });
    const timer = setTimeout(() => child.kill(), phase === "exercise" ? 45000 : 22000);
    const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); }).finally(() => clearTimeout(timer));
    assert.equal(code, 0, output); assert.match(output, new RegExp(`CONVERSATION_READING_${phase.toUpperCase()}_OK`));
  };
  await run("seed");
  const saved = JSON.parse(await fs.readFile(path.join(profile, "site-nest-data.json"), "utf8"));
  assert.equal(saved.companionConversationEntries.length, 6, "Unsent drafts do not create messages or alter existing history");
  await run("exercise");
  await run("verify");
  const meta = JSON.parse(await fs.readFile(path.join(profile, "google-sync-meta.json"), "utf8"));
  const deleted = new Set(meta.tombstones.map(item => `${item.module}:${item.id}`));
  for (const id of ["reading-personal-a", "reading-personal-b", "reading-work"]) {
    assert.ok(deleted.has(`companionConversations:${id}`), `Clearing preserves the topic deletion marker for ${id}`);
  }
  for (let index = 0; index < 6; index++) {
    assert.ok(deleted.has(`companionConversationEntries:reading-seed-${index}`), `Clearing preserves historical message deletion marker ${index}`);
  }
  const db = new DatabaseSync(path.join(profile, "site-nest.db"), { readOnly: true });
  try {
    const rows = db.prepare("SELECT workspace_id,conversation_id,text,revision FROM qiye_conversation_drafts").all();
    assert.ok(rows.length >= 7, "Cleared conversation and new-space drafts keep revision tombstones");
    assert.ok(rows.every(row => row.text === "" && row.revision > 0), "No orphaned draft body remains in the local database after confirmed clear");
  } finally { db.close(); }
});
