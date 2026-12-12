const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createInitialState } = require("../../electron/state-model.cjs");

test("recently closed picker restores the chosen page and guards native layering, stale records and duplicate selection", { timeout: 65000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-recently-closed-"));
  t.after(async () => {
    const resolved = path.resolve(profile);
    assert.equal(path.dirname(resolved), path.resolve(os.tmpdir()));
    assert.ok(path.basename(resolved).startsWith("qiye-recently-closed-"));
    await fs.rm(resolved, { recursive: true, force: true });
  });
  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url);
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end("<!doctype html><meta charset=utf-8><title>隔离恢复网页</title><h1>本机最近关闭验证</h1><label>隔离草稿 <input id=draft autocomplete=off></label>");
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const base = `http://127.0.0.1:${server.address().port}`;
  const state = createInitialState({ defaultSites: [] });
  state.sites = [{ id: "recently-closed-saved-site", workspaceId: "personal", name: "隔离已保存站点", url: `${base}/active`,
    browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", pinned: true, order: 0 }];
  const record = (id, workspaceId, title, seconds) => ({ id, tabId: `tab-${id}`, workspaceId, title,
    url: `${base}/${id}?private-token=local-only`, browserProfileId: "default", closedAt: new Date(Date.now() - seconds * 1000).toISOString() });
  state.recentlyClosedTabs = [record("closed-personal-old", "personal", "个人旧文章", 300),
    record("closed-work-new", "work", "工作项目 Alpha", 10), record("closed-personal-new", "personal", "个人新文章", 60)];
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const child = spawn(require("electron"), [path.resolve(__dirname, "../fixtures/recently-closed-ui-probe.cjs")], {
    cwd: path.resolve(__dirname, "../.."), windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_RECENTLY_CLOSED_BASE_URL: base,
      QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
  });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk; }); child.stderr.on("data", chunk => { output += chunk; });
  const timer = setTimeout(() => child.kill(), 55000);
  const code = await new Promise((resolve, reject) => { child.once("exit", resolve); child.once("error", reject); }).finally(() => clearTimeout(timer));
  assert.equal(code, 0, output);
  assert.match(output, /RECENTLY_CLOSED_UI_OK/);
  assert.equal(requests.filter(url => url.startsWith("/closed-personal-old?")).length, 1, "The explicit older personal page is restored once");
  assert.equal(requests.filter(url => url.startsWith("/closed-work-new?")).length, 1, "The explicit work page is restored into its workspace");
  assert.equal(requests.some(url => url.startsWith("/closed-personal-new")), false, "An unselected newer page is never restored as a fallback");
  assert.equal(requests.filter(url => url === "/active").length, 2, "Opening and dismissing the picker never reloads either duplicate saved-site tab");
});
