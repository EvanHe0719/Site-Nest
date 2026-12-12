const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fsp = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const projectRoot = path.resolve(__dirname, "../..");

test("loading feedback stays above native pages and stopping session setup prevents a late request", { timeout: 65000 }, async (t) => {
  const userData = await fsp.mkdtemp(path.join(os.tmpdir(), "qiye-load-feedback-"));
  let recoveredRequests = 0;
  const fixture = http.createServer((request, response) => {
    if (request.url.startsWith("/fail")) { request.socket.destroy(); return; }
    if (request.url.startsWith("/recover")) {
      recoveredRequests += 1;
      response.writeHead(200, { "content-type": "text/html", "cache-control": "no-store" });
      response.end("<!doctype html><title>Recovery fixture</title><h1>Recovered page</h1>");
      return;
    }
    response.writeHead(404).end();
  });
  await new Promise(resolve => fixture.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    fixture.closeAllConnections();
    await new Promise(resolve => fixture.close(resolve));
    await fsp.rm(userData, { recursive: true, force: true });
  });
  const screenshot = path.join(userData, "loading-feedback.png");
  const output = await new Promise((resolve, reject) => {
    const child = spawn(process.env.QIYE_TEST_PACKAGED_EXE || require("electron"), process.env.QIYE_TEST_PACKAGED_EXE ? [] : [projectRoot], {
      cwd: projectRoot, windowsHide: true,
      env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: "true", QIYE_TEST_USER_DATA: userData,
        QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_ROUTE: "browser-load-feedback-probe",
        QIYE_CAPTURE_PATH: screenshot, QIYE_CAPTURE_WIDTH: "1180", QIYE_CAPTURE_HEIGHT: "760",
        QIYE_TAB_PROBE_BASE_URL: `http://127.0.0.1:${fixture.address().port}` },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => { child.kill(); reject(new Error(`Loading feedback probe timeout\n${stdout}\n${stderr}`)); }, 50000);
    child.stdout.on("data", chunk => { stdout += chunk.toString(); });
    child.stderr.on("data", chunk => { stderr += chunk.toString(); });
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("exit", code => {
      clearTimeout(timer);
      if (code !== 0) reject(new Error(`Loading feedback probe failed: ${code}\n${stdout}\n${stderr}`));
      else resolve(stdout);
    });
  });
  const prefix = "QIYE_BROWSER_LOAD_FEEDBACK=";
  const line = output.split(/\r?\n/).find(value => value.startsWith(prefix));
  assert.ok(line, output);
  const payload = JSON.parse(line.slice(prefix.length));
  assert.equal(payload.sessionStopCancelled, true);
  assert.equal(payload.retryRecovered, true);
  assert.equal(payload.externalTargetMatched, true);
  assert.equal(recoveredRequests, 1, "Only the explicit retry reaches the fixture server");
  assert.ok(payload.narrow.bottom <= payload.nativeTop + 1);
  if (process.env.QIYE_TEST_ARTIFACT_DIR) {
    await fsp.mkdir(process.env.QIYE_TEST_ARTIFACT_DIR, { recursive: true });
    await fsp.copyFile(screenshot, path.join(process.env.QIYE_TEST_ARTIFACT_DIR, "browser-load-feedback.png"));
    await fsp.writeFile(path.join(process.env.QIYE_TEST_ARTIFACT_DIR, "browser-load-feedback.json"), JSON.stringify(payload, null, 2));
  }
});
