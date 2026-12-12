const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

test("Electron executes summary extraction and widget script without reading form or hidden content", { timeout: 30_000 }, async (t) => {
  const userData = await fsp.mkdtemp(path.join(os.tmpdir(), "qiye-companion-content-"));
  t.after(() => fsp.rm(userData, { recursive: true, force: true }));
  const child = spawn(require("electron"), [path.join(__dirname, "../fixtures/companion-content-probe.cjs")], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: userData },
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const timer = setTimeout(() => child.kill(), 25_000);
  try {
    const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); });
    assert.equal(code, 0, output);
    assert.match(output, /COMPANION_CONTENT_OK/);
  } finally { clearTimeout(timer); }
});
