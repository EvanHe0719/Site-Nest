const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createInitialState } = require("../../electron/state-model.cjs");

test("real Electron streaming, stop/retry, scoped conversations, archive and unified history search", { timeout: 60000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-conversation-library-"));
  t.after(() => fs.rm(profile, { recursive: true, force: true }));
  const state = createInitialState({ defaultSites: [] }); state.version = 19;
  delete state.companionConversations;
  state.companionConversationEntries = [{ id: "legacy-test", role: "user", content: "原有对话", createdAt: "2026-09-20T12:00:00.000Z" }];
  state.browsingHistory = [
    { id: "visit-work", title: "订单文档", url: "http://127.0.0.1:9/work", workspaceId: "work", lastVisitedAt: "2026-09-21T12:00:00.000Z", useCount: 2 },
    { id: "visit-personal", title: "订单个人", url: "http://127.0.0.1:9/personal", workspaceId: "personal", lastVisitedAt: "2026-09-21T12:00:00.000Z", useCount: 1 },
    { id: "visit-older", title: "订单旧记录", url: "http://127.0.0.1:9/old", workspaceId: "work", lastVisitedAt: "2026-09-20T12:00:00.000Z", useCount: 1 },
  ];
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const child = spawn(require("electron"), [path.join(__dirname, "../fixtures/conversation-library-probe.cjs")], { windowsHide: true,
    cwd: path.resolve(__dirname, "../.."), stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" } });
  let output = ""; child.stdout.on("data", chunk => { output += chunk; }); child.stderr.on("data", chunk => { output += chunk; });
  const timer = setTimeout(() => child.kill(), 55000);
  const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); }).finally(() => clearTimeout(timer));
  assert.equal(code, 0, output);
  assert.match(output, /CONVERSATION_LIBRARY_OK/);
  const persisted = JSON.parse(await fs.readFile(path.join(profile, "site-nest-data.json"), "utf8"));
  assert.equal(persisted.version, 20);
  assert.equal(persisted.companionConversations.find(item => item.title === "订单主题").archived, false);
  assert.equal(persisted.companionConversationEntries.filter(item => item.workspaceId === "work").length, 4);
  const reopened = spawn(require("electron"), [path.join(__dirname, "../fixtures/conversation-library-probe.cjs")], { windowsHide: true,
    cwd: path.resolve(__dirname, "../.."), stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_CONVERSATION_REOPEN: "true", QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" } });
  let reopenedOutput = ""; reopened.stdout.on("data", chunk => { reopenedOutput += chunk; }); reopened.stderr.on("data", chunk => { reopenedOutput += chunk; });
  const reopenTimer = setTimeout(() => reopened.kill(), 10000);
  const reopenedCode = await new Promise((resolve, reject) => { reopened.once("exit", resolve); reopened.once("error", reject); }).finally(() => clearTimeout(reopenTimer));
  assert.equal(reopenedCode, 0, reopenedOutput); assert.match(reopenedOutput, /CONVERSATION_REOPEN_OK/);
});
