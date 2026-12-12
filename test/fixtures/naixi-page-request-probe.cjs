const { app, BrowserWindow, session } = require("electron");
const http = require("node:http");
const assert = require("node:assert/strict");
const { naixiPageRequest, NAIXI_REQUEST_WORLD_ID } = require("../../electron/automations/naixi-request.cjs");
if (!process.env.QIYE_TEST_USER_DATA) throw new Error("Isolated test data required");
app.setPath("userData", process.env.QIYE_TEST_USER_DATA);
app.whenReady().then(async () => {
  let mode = "success";
  let submits = 0;
  let redirectedRequests = 0;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://fixture.invalid");
    if (url.pathname === "/redirected") { redirectedRequests += 1; response.end("must not follow"); return; }
    if (url.pathname === "/plugin.php") {
      submits += 1;
      const valid = request.headers.cookie?.includes("qiye_fixture_session=local-only")
        && request.headers["x-requested-with"] === "XMLHttpRequest"
        && request.headers.referer === `${origin}/k_misign-sign.html`
        && request.method === "GET" && url.searchParams.get("id") === "k_misign:sign"
        && url.searchParams.get("operation") === "qiandao" && url.searchParams.get("formhash") === "fixture1";
      if (!valid) { response.writeHead(403); response.end("fixture identity mismatch"); return; }
      if (mode === "redirect") { response.writeHead(302, { location: `${origin}/redirected` }); response.end(); return; }
      response.writeHead(mode === "error" ? 500 : 200, { "content-type": "text/plain; charset=utf-8" });
      response.end(mode === "error" ? "failure" : mode === "captcha" ? "验证码" : "签到成功");
      return;
    }
    response.setHeader("content-type", "text/html");
    response.end('<!doctype html><script>window.fetch = () => { throw new Error("Page fetch replaced"); };</script><p>fixture</p>');
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const targetSession = session.fromPartition("persist:naixi-request-fixture");
  await targetSession.cookies.set({ url: origin, name: "qiye_fixture_session", value: "local-only", httpOnly: true });
  const win = new BrowserWindow({ show: false, webPreferences: { session: targetSession, nodeIntegration: false, contextIsolation: true, sandbox: true } });
  try {
    await win.loadURL(`${origin}/k_misign-sign.html`);
    // Substitute only the allowed origin in this isolated test copy. Production
    // continues to accept exclusively https://forum.naixi.net.
    const source = naixiPageRequest.toString().replace('"https://forum.naixi.net"', JSON.stringify(origin));
    assert.notEqual(source, naixiPageRequest.toString());
    const submit = () => win.webContents.executeJavaScriptInIsolatedWorld(NAIXI_REQUEST_WORLD_ID, [{ code: `(${source})("fixture1")` }]);
    assert.deepEqual(await submit(), { ok: true, status: 200, text: "签到成功" });
    mode = "error";
    assert.deepEqual(await submit(), { ok: false, status: 500, text: "failure" });
    mode = "captcha";
    assert.deepEqual(await submit(), { ok: true, status: 200, text: "验证码" });
    mode = "redirect";
    assert.deepEqual(await submit(), { failed: true });
    assert.equal(submits, 4);
    assert.equal(redirectedRequests, 0);
    console.log("NAIXI_PAGE_COOKIE_AND_ISOLATION_OK");
  } finally {
    win.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
  app.exit(0);
}).catch((error) => { console.error(error); app.exit(1); });
