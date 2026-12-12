const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

test("conflict dialog reviews per-field differences and resolves through actual Electron IPC", { timeout: 60_000 }, async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-conflict-ui-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const child = spawn(process.env.QIYE_TEST_PACKAGED_EXE || require("electron"), process.env.QIYE_TEST_PACKAGED_EXE ? [] : [path.resolve(__dirname, "../..")], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
      QIYE_TEST_USER_DATA: directory, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
      QIYE_CAPTURE_ROUTE: "sync-conflict-probe", QIYE_CAPTURE_WIDTH: "1060", QIYE_CAPTURE_HEIGHT: "850",
      QIYE_CAPTURE_PATH: path.join(directory, "conflicts.png") },
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const timer = setTimeout(() => child.kill(), 50_000);
  try {
    const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); });
    assert.equal(code, 0, output);
    const line = output.split(/\r?\n/).find((item) => item.startsWith('{"syncConflictProbe":'));
    assert.ok(line, output);
    const result = JSON.parse(line).syncConflictProbe;
    assert.match(result.diff, /本机更新的备注/);
    assert.match(result.diff, /另一设备更新的备注/);
    assert.deepEqual(result.actions, ["保留本机", "保留另一设备", "保留两份"]);
    assert.equal(result.completed, true);
    assert.equal(result.notes, "另一设备更新的备注");
    assert.equal(result.conflicts, 0);
    assert.ok(result.pending >= 2);
    assert.ok((await fs.stat(path.join(directory, "conflicts.png"))).size > 1000);
  } finally { clearTimeout(timer); }
});
