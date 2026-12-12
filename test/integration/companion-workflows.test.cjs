const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

test("Electron memory correction, search and source-linked summary drafts require explicit saving", { timeout: 45_000 }, async (t) => {
  const userData = await fsp.mkdtemp(path.join(os.tmpdir(), "qiye-companion-workflow-"));
  t.after(() => fsp.rm(userData, { recursive: true, force: true }));
  const root = path.resolve(__dirname, "../..");
  const child = spawn(process.env.QIYE_TEST_PACKAGED_EXE || require("electron"), process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: userData, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_ROUTE: "companion-workflow-probe", QIYE_CAPTURE_PATH: path.join(userData, "draft.png"), ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
  });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk; });
  child.stderr.on("data", chunk => { output += chunk; });
  const timer = setTimeout(() => child.kill(), 40_000);
  try {
    const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); });
    assert.equal(code, 0, output);
    const line = output.split(/\r?\n/).find(entry => entry.includes('"companionWorkflowProbe"'));
    assert.ok(line, output);
    const probe = JSON.parse(line).companionWorkflowProbe;
    assert.equal(probe.filtered, 1);
    assert.equal(probe.corrected, "我现在住在杭州");
    assert.equal(probe.sameId, true);
    assert.equal(probe.updated, true);
    assert.equal(probe.facts, 2);
    assert.equal(probe.staleRejected, true);
    assert.deepEqual(probe.recordDraft, { title: "测试文章", workspace: "personal", url: "https://example.com/article", summary: "文章总结内容" });
    assert.equal(probe.taskDraft.workspace, "personal");
    assert.equal(probe.taskDraft.title, "测试文章");
    assert.match(probe.taskDraft.notes, /https:\/\/example.com\/article/);
    assert.equal(probe.taskDraft.newId, "");
    assert.equal(probe.taskDraft.reminders, 0);
    assert.equal(probe.noAutoSave, true);
  } finally { clearTimeout(timer); }
});
