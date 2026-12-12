const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

test("Naixi real runner submits a local fixture and closes its hidden window without exiting the shell", { timeout: 60_000 }, async (t) => {
  const root = path.resolve(__dirname, "../..");
  const temporaryRoot = path.resolve(os.tmpdir());
  const userData = await fsp.mkdtemp(path.join(temporaryRoot, "qiye-naixi-runner-"));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(userData)), temporaryRoot);
    await fsp.rm(userData, { recursive: true, force: true });
  });
  const output = await new Promise((resolve, reject) => {
    const child = spawn(process.env.QIYE_TEST_PACKAGED_EXE || require("electron"), process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root], {
      cwd: root, windowsHide: true,
      env: {
        ...process.env,
        QIYE_TEST_USER_DATA: userData,
        QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true",
        QIYE_NAIXI_FIXTURE: "true",
        QIYE_CAPTURE_PATH: path.join(userData, "probe.png"),
        QIYE_CAPTURE_ROUTE: "automation-run",
        QIYE_EXTENSION_PROBE_PATH: path.join(root, "test/fixtures/browser-extension"),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => { child.kill(); reject(new Error(`Naixi runner timed out\n${stdout}\n${stderr}`)); }, 45_000);
    child.stdout.on("data", (data) => { stdout += data; });
    child.stderr.on("data", (data) => { stderr += data; });
    child.on("error", (error) => { clearTimeout(timer); reject(error); });
    child.on("exit", (code) => {
      clearTimeout(timer);
      if (code !== 0) reject(new Error(`Naixi runner exited ${code}\n${stdout}\n${stderr}`));
      else resolve(stdout);
    });
  });
  const records = output.split(/\r?\n/).filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
  assert.ok(records.some((record) => record.naixiProbe === "window-created" && record.sameSession));
  const stages = records.map((record) => record.naixiProbe).filter(Boolean);
  assert.ok(stages.includes("fixture-submit"));
  assert.equal(stages.filter((stage) => stage === "fixture-page").length, 2);
  assert.ok(stages.includes("window-closed"));
  assert.ok(stages.includes("contents-destroyed"));
  assert.ok(records.some((record) => record.automationStatus === "success"));
  assert.ok((await fsp.stat(path.join(userData, "probe.png"))).size > 1000);
  const trace = await fsp.readFile(path.join(userData, "checkin-stage.log"), "utf8");
  const breadcrumbs = trace.trim().split(/\r?\n/).map((line) => JSON.parse(line));
  const expected = ["process-start", "runner-start", "session-wait", "session-ready", "window-created", "load-begin", "load-complete", "inspect-begin", "inspect-complete", "submit-begin", "submit-page-response", "submit-body", "verify-load-begin", "verify-load-complete", "verify-inspect-begin", "verify-inspect-complete", "cleanup-begin", "window-destroy-begin", "window-closed", "window-destroy-return", "cleanup-complete", "scheduler-published"];
  let previous = -1;
  for (const stage of expected) {
    const next = breadcrumbs.findIndex((entry, index) => index > previous && entry.stage === stage);
    assert.ok(next > previous, `Missing or unordered breadcrumb: ${stage}`);
    previous = next;
  }
  assert.equal(breadcrumbs[previous].status, "success");
  assert.ok(breadcrumbs.some((entry) => entry.stage === "contents-destroyed"));
  assert.doesNotMatch(trace, /fixture1|formhash|https?:|password|Cookie|签到成功/);
  if (process.env.QIYE_TEST_ARTIFACT_DIR) {
    await fsp.mkdir(process.env.QIYE_TEST_ARTIFACT_DIR, { recursive: true });
    await fsp.copyFile(path.join(userData, "checkin-stage.log"), path.join(process.env.QIYE_TEST_ARTIFACT_DIR, "fixture-checkin-stage.log"));
  }
});
