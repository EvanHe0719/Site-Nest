const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createInitialState } = require("../../electron/state-model.cjs");
const { runSiteBulkProbe } = require("../fixtures/site-library-bulk-probe.cjs");

test("real Electron bulk selection respects scope, applies and undoes site edits, and persists without resetting browsing identity", { timeout: 150000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-site-bulk-"));
  t.after(async () => {
    const target = path.resolve(profile);
    assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
    assert.ok(path.basename(target).startsWith("qiye-site-bulk-"));
    await fs.rm(target, { recursive: true, force: true });
  });
  const requests = []; let seededCookie = false;
  const server = http.createServer((request, response) => {
    requests.push({ url: request.url, cookie: request.headers.cookie || "" });
    const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" };
    if (request.url === "/b" && !seededCookie) {
      seededCookie = true; headers["set-cookie"] = "site_bulk_fixture=retained; Path=/; Max-Age=86400; SameSite=Lax";
    }
    response.writeHead(200, headers);
    response.end(`<!doctype html><meta charset="utf-8"><title>批量隔离 ${request.url}</title><h1>仅本机测试站点 ${request.url}</h1><p>删除和撤销不应清除本机测试 Cookie。</p>`);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const now = new Date().toISOString();
  const site = (id, order, workspaceId = "personal", source = "custom") => ({
    id, name: `隔离站点 ${id}`, shortName: id, url: `${baseUrl}/${id}`, workspaceId, order, pinned: true,
    browserProfileId: "default", siteKind: "normal", openMode: "internal", source, color: "#278876", createdAt: now, updatedAt: now,
  });
  const state = createInitialState({ defaultSites: [] });
  state.sites = [site("a", 0), site("b", 1), site("c", 2), site("built", 3, "personal", "built-in"), site("w", 0, "work")];
  state.uiSettings.siteLibrary = {
    groups: [{ id: "group-a", name: "常用站点" }, { id: "group-b", name: "稍后处理" }],
    assignments: { a: "group-a", b: "group-a", c: "group-a", built: "group-a", w: "group-a" }, collapsed: [], view: "grid",
  };
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const first = await runSiteBulkProbe({ profile, phase: "exercise", baseUrl });
  assert.deepEqual(first.siteIds, ["b", "built", "c", "w"]);
  assert.equal(first.assignments.w, "group-a"); assert.equal(first.cookiePresent, true);
  assert.equal(first.dialogs.length, 3, "Cancel, delete-and-undo and final delete all use actual confirmation dialogs");
  const reopened = await runSiteBulkProbe({ profile, phase: "reopen", baseUrl });
  assert.deepEqual(reopened.siteIds, first.siteIds);
  assert.deepEqual(reopened.assignments, first.assignments);
  assert.deepEqual(reopened.profiles, first.profiles);
  assert.equal(reopened.cookiePresent, true);
  assert.ok(requests.filter(request => request.url === "/b" && /site_bulk_fixture=retained/.test(request.cookie)).length >= 2,
    "Reopened pages use the original fixture cookie; the server never reissues it after the first b request");
  assert.equal(requests.some(request => ["/a", "/w", "/built", "/c"].includes(request.url)), false, "Selection and batch edits never navigate any selected or foreign-space webpage");
});
