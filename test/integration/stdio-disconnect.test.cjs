const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

test("Electron survives launcher stdout/stderr disconnect and repeated extension warnings", { timeout: 20000 }, async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-stdio-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const result = path.join(directory, "result.json");
  await new Promise((resolve, reject) => {
    const child = spawn(require("electron"), [path.resolve(__dirname, "../fixtures/stdio-disconnect-probe.cjs")], {
      windowsHide: true,
      env: { ...process.env, QIYE_TEST_USER_DATA: directory, QIYE_STDIO_RESULT: result },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let ready = false;
    const timer = setTimeout(() => { child.kill(); reject(new Error("断开日志管道后程序未正常完成")); }, 15000);
    child.stdout.on("data", (data) => {
      if (data.toString().includes("PIPE_PROBE_READY")) {
        ready = true;
        child.stdout.destroy();
        child.stderr.destroy();
      }
    });
    child.stderr.resume();
    child.once("error", (error) => { clearTimeout(timer); reject(error); });
    child.once("exit", (code) => {
      clearTimeout(timer);
      if (!ready || code !== 0) reject(new Error(`日志断开回归失败：ready=${ready}, code=${code}`));
      else resolve();
    });
  });
  assert.deepEqual(JSON.parse(await fs.readFile(result, "utf8")), { alive: true });
});
