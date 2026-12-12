const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createInitialState } = require("../../electron/state-model.cjs");

async function runProbe(profile, reopen = false) {
  const child = spawn(require("electron"), [path.join(__dirname, "../fixtures/media-library-probe.cjs")], {
    windowsHide: true, cwd: path.resolve(__dirname, "../.."), stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_MEDIA_REOPEN: String(reopen), QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
  });
  let output = ""; child.stdout.on("data", chunk => { output += chunk; }); child.stderr.on("data", chunk => { output += chunk; });
  const timer = setTimeout(() => child.kill(), reopen ? 15000 : 70000);
  const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); }).finally(() => clearTimeout(timer));
  assert.equal(code, 0, output); return output;
}

test("real main media library downloads, cancels/retries, decodes local playback, streams summaries and persists offline files", { timeout: 100000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-media-library-"));
  t.after(() => fs.rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 }));
  const state = createInitialState({ defaultSites: [] });
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  assert.match(await runProbe(profile), /MEDIA_LIBRARY_OK/);
  assert.match(await runProbe(profile, true), /MEDIA_LIBRARY_REOPEN_OK/);
});
