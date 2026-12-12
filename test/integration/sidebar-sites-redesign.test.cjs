const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createInitialState } = require("../../electron/state-model.cjs");

function runProbe(profile, baseUrl, reopen = false) {
  const child = spawn(require("electron"), [path.resolve(__dirname, "../fixtures/sidebar-sites-redesign-probe.cjs")], {
    cwd: path.resolve(__dirname, "../.."), windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_SIDEBAR_REOPEN: String(reopen), QIYE_SIDEBAR_BASE_URL: baseUrl,
      QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
  });
  let output = "";
  child.stdout.on("data", chunk => { output += chunk; });
  child.stderr.on("data", chunk => { output += chunk; });
  const timer = setTimeout(() => child.kill(), 45000);
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", code => {
      if (code !== 0) reject(new Error(`Sidebar probe exited ${code}\n${output}`));
      else resolve(output);
    });
  }).finally(() => clearTimeout(timer));
}

test("reference sidebar keeps navigation hierarchy and resizes without reloading live pages while preferences persist", { timeout: 100000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-sidebar-redesign-"));
  t.after(() => fs.rm(profile, { recursive: true, force: true }));
  const requests = [], requestDetails = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url);
    requestDetails.push({ path: request.url, method: request.method, destination: request.headers['sec-fetch-dest'] || '', at: Date.now() });
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end(`<!doctype html><meta charset="utf-8"><title>实际页面 ${request.url}</title><h1>本机隔离网页 ${request.url}</h1><label>隔离草稿 <input id="draft" autocomplete="off"></label>`);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const now = new Date().toISOString();
  const site = (id, name, workspaceId, order, pinned = true) => ({
    id, name, shortName: name.slice(0, 1), workspaceId, order, pinned, url: `${baseUrl}/${id}`,
    browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", color: "#278876",
    createdAt: now, updatedAt: now,
  });
  const state = createInitialState({ defaultSites: [] });
  // Array order differs from manual order, and the first manual site is not pinned.
  // Pinned sites stay first inside their own group, regardless of recent activity.
  state.sites = [site("alpha", "个人甲", "personal", 3), site("work-one", "工作入口", "work", 0),
    site("beta", "个人乙", "personal", 1), site("gamma", "个人丙", "personal", 2), site("delta", "个人丁", "personal", 0, false)];
  state.sites[0].lastOpenedAt = now;
  state.uiSettings.siteLibrary = { groups: [{ id: "saved-community", name: "原有分组" }],
    assignments: { alpha: "saved-community", beta: "saved-community", gamma: "saved-community", delta: "saved-community" }, collapsed: [], view: "grid" };
  state.browsingHistory = [
    { id: "recent-personal", title: "个人具体文章标题", url: `${baseUrl}/history-personal`, workspaceId: "personal", lastVisitedAt: now, useCount: 2 },
    { id: "recent-work", title: "工作具体文章标题", url: `${baseUrl}/history-work`, workspaceId: "work", lastVisitedAt: now, useCount: 1 },
  ];
  state.localTasks = [{ id: "sidebar-today", workspaceId: "personal", title: "今日要处理的事项", notes: "", status: "todo", priority: "medium",
    startAt: now, dueAt: now, createdAt: now, updatedAt: now, recurrence: { frequency: "none" } }];
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const first = await runProbe(profile, baseUrl);
  assert.match(first, /SIDEBAR_REDESIGN_OK/);
  assert.match(first, /SIDEBAR_RESIZE_OK/);
  assert.equal(requests.filter(url => url === "/alpha").length, 1, `Dragging, keyboard resizing, collapsing and reopening the grouped site reuse its live page without another HTTP navigation: ${JSON.stringify(requestDetails)}`);
  const reopened = await runProbe(profile, baseUrl, true);
  assert.match(reopened, /SIDEBAR_REOPEN_OK/);
  assert.ok(requests.filter(url => url === "/alpha").length >= 2, "Saved page is loaded again in the next process");
});
