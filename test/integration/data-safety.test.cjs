const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

test("encrypted backup UI requires password confirmation, previews before restore, keeps recovery and exports private diagnostics", { timeout: 30000 }, async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-data-safety-ui-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const child = spawn(require("electron"), [path.join(__dirname, "../fixtures/data-safety-electron.cjs")], { windowsHide: true, env: { ...process.env, QIYE_BACKUP_TEST_DIRECTORY: directory, ELECTRON_DISABLE_SECURITY_WARNINGS: "true" }, stdio: ["ignore", "pipe", "pipe"] });
  let output = "", errors = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { errors += chunk; });
  const timer = setTimeout(() => child.kill(), 25000);
  const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); });
  clearTimeout(timer);
  assert.equal(code, 0, errors);
  assert.match(output, /QIYE_DATA_SAFETY_UI_OK/);
});
