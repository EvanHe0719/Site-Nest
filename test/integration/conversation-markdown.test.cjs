const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createInitialState } = require("../../electron/state-model.cjs");

test("real Electron Markdown streams safely, copies exact source, fits narrow layouts and survives reopening", { timeout: 60000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-conversation-markdown-"));
  t.after(async () => {
    const target = path.resolve(profile);
    assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
    assert.ok(path.basename(target).startsWith("qiye-conversation-markdown-"));
    await fs.rm(target, { recursive: true, force: true });
  });
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(createInitialState({ defaultSites: [] })));
  const run = async reopened => {
    const child = spawn(require("electron"), [path.join(__dirname, "../fixtures/conversation-markdown-probe.cjs")], {
      windowsHide: true, cwd: path.resolve(__dirname, "../.."), stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_MARKDOWN_REOPEN: String(reopened),
        QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
    });
    let output = "";
    child.stdout.on("data", chunk => { output += chunk; }); child.stderr.on("data", chunk => { output += chunk; });
    const timer = setTimeout(() => child.kill(), reopened ? 15000 : 40000);
    const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); }).finally(() => clearTimeout(timer));
    assert.equal(code, 0, output);
    assert.match(output, reopened ? /CONVERSATION_MARKDOWN_REOPEN_OK/ : /CONVERSATION_MARKDOWN_OK/);
  };
  await run(false);
  const expected = JSON.parse(await fs.readFile(path.join(profile, "markdown-expectation.json"), "utf8"));
  const persisted = JSON.parse(await fs.readFile(path.join(profile, "site-nest-data.json"), "utf8"));
  const entries = persisted.companionConversationEntries.filter(item => item.conversationId === expected.id);
  assert.equal(entries.length, 2);
  assert.equal(entries.find(item => item.role === "assistant").content, expected.source, "Compatibility storage retains Markdown, never generated HTML");
  await run(true);
});
