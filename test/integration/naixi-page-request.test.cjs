const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

test("Naixi page submission sends HttpOnly cookies despite page fetch replacement and refuses redirects", { timeout: 35_000 }, async (t) => {
  const temporaryRoot = path.resolve(os.tmpdir());
  const userData = await fs.mkdtemp(path.join(temporaryRoot, "qiye-naixi-page-"));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(userData)), temporaryRoot);
    await fs.rm(userData, { recursive: true, force: true });
  });
  const output = await new Promise((resolve, reject) => {
    const child = spawn(require("electron"), [path.resolve(__dirname, "../fixtures/naixi-page-request-probe.cjs")], {
      windowsHide: true, env: { ...process.env, QIYE_TEST_USER_DATA: userData }, stdio: ["ignore", "pipe", "pipe"],
    });
    let text = "";
    child.stdout.on("data", (chunk) => { text += chunk; });
    child.stderr.on("data", (chunk) => { text += chunk; });
    const timer = setTimeout(() => { child.kill(); reject(new Error(`Page request timed out\n${text}`)); }, 30_000);
    child.on("error", (error) => { clearTimeout(timer); reject(error); });
    child.on("exit", (code) => { clearTimeout(timer); code === 0 ? resolve(text) : reject(new Error(`Page request exited ${code}\n${text}`)); });
  });
  assert.match(output, /NAIXI_PAGE_COOKIE_AND_ISOLATION_OK/);
});
