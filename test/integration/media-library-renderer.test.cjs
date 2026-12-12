const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

test("media renderer handles duplicate confirmation, queue controls, notes, summary stop and safe offline text", { timeout: 45000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-media-renderer-"));
  t.after(() => fs.rm(profile, { recursive: true, force: true }));
  const child = spawn(require("electron"), [path.join(__dirname, "../fixtures/media-library-renderer-probe.cjs")], {
    cwd: path.resolve(__dirname, "../.."), windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
  });
  let output = ""; child.stdout.on("data", chunk => { output += chunk; }); child.stderr.on("data", chunk => { output += chunk; });
  const timer = setTimeout(() => child.kill(), 40000);
  const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); }).finally(() => clearTimeout(timer));
  assert.equal(code, 0, output); assert.match(output, /MEDIA_RENDERER_OK/);
});
