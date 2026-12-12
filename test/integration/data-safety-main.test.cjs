const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

async function probe(t, route, key) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), `qiye-${route}-`));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const child = spawn(process.env.QIYE_TEST_PACKAGED_EXE || require("electron"), process.env.QIYE_TEST_PACKAGED_EXE ? [] : [path.resolve(__dirname, "../..")], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
      QIYE_TEST_USER_DATA: directory, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
      QIYE_CAPTURE_ROUTE: route, QIYE_CAPTURE_WIDTH: "1060", QIYE_CAPTURE_HEIGHT: "850",
      QIYE_CAPTURE_PATH: path.join(directory, "result.png") },
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, 50_000);
  try {
    const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); });
    assert.equal(code, 0, `${timedOut ? `${route} exceeded 50 seconds. Last completed fixture steps:\n` : ""}${output}`);
    const line = output.split(/\r?\n/).find((item) => item.startsWith(`{"${key}":`));
    assert.ok(line, output);
    if (process.env.QIYE_TEST_ARTIFACT_DIR) {
      await fs.mkdir(process.env.QIYE_TEST_ARTIFACT_DIR, { recursive: true });
      await fs.copyFile(path.join(directory, "result.png"), path.join(process.env.QIYE_TEST_ARTIFACT_DIR, `${route}.png`));
    }
    return JSON.parse(line)[key];
  } finally { clearTimeout(timer); }
}

test("actual main restore IPC updates SQLite, keeps encrypted rollback, destroys old pages and keeps cookies", { timeout: 60_000 }, async (t) => {
  const result = await probe(t, "data-safety-main-probe", "dataSafetyMainProbe");
  assert.equal(result.buttons.length, 3);
  assert.ok(result.buttons.every((button) => button.visible), "backup actions must be mounted in the actual settings registry");
  assert.equal(result.restored, true);
  assert.equal(result.notes, "备份中的原文");
  for (const key of ["paused", "scriptsPaused", "oldPageDestroyed", "cookiePreserved", "recoveryExists", "cacheMatchesDatabase"]) assert.equal(result[key], true, key);
});

test("actual main sync merges into cache before cloud wait and preserves local IPC edits during that wait", { timeout: 60_000 }, async (t) => {
  const result = await probe(t, "sync-race-probe", "syncRaceProbe");
  assert.equal(result.cacheBeforeEdit, "远端合并内容");
  assert.equal(result.remoteNotes, "远端合并内容");
  assert.equal(result.localNotes, "网络等待期间本机编辑");
  assert.equal(result.returnedLocalNotes, "网络等待期间本机编辑");
  assert.equal(result.cacheMatchesDatabase, true);
  assert.equal(result.restoreWaitedForSync, true, "restore must wait on the same synchronization lock");
  assert.match(result.staleRestoreMessage, /变化/, "a local edit while restore waits requires a new preview");
});
