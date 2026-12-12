const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

test("AI panel startup is lazy and preserves conversation and draft when opened", { timeout: 30_000 }, async (t) => {
  const userData = await fsp.mkdtemp(path.join(os.tmpdir(), "qiye-companion-startup-"));
  t.after(() => fsp.rm(userData, { recursive: true, force: true }));
  const child = spawn(require("electron"), [path.join(__dirname, "../fixtures/companion-startup-probe.cjs")], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: userData, ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
  });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk; });
  child.stderr.on("data", chunk => { output += chunk; });
  const timer = setTimeout(() => child.kill(), 25_000);
  try {
    const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); });
    assert.equal(code, 0, output);
    assert.match(output, /COMPANION_STARTUP_OK/);
    console.log(output.split(/\r?\n/).find(line => line.startsWith("COMPANION_STARTUP=")));
  } finally { clearTimeout(timer); }
});
