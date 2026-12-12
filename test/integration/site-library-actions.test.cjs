const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createInitialState } = require("../../electron/state-model.cjs");
const { runSiteLibraryProbe } = require("../fixtures/site-library-actions-probe.cjs");

test("real Electron drags site order and groups, persists them, and opens groups without eager loads or duplicates", { timeout: 110000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-site-actions-"));
  t.after(async () => {
    const target = path.resolve(profile);
    assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
    assert.ok(path.basename(target).startsWith("qiye-site-actions-"));
    await fs.rm(target, { recursive: true, force: true });
  });
  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url);
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end(`<!doctype html><meta charset="utf-8"><title>站点操作 ${request.url}</title><h1>隔离站点 ${request.url}</h1><input id="draft" autocomplete="off">`);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const now = new Date().toISOString();
  const site = (id, order, pinned = true, workspaceId = "personal") => ({
    id, name: `隔离站点 ${id}`, shortName: id, url: `${baseUrl}/${id}`, workspaceId, order, pinned,
    browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", color: "#278876",
    createdAt: now, updatedAt: now,
  });
  const state = createInitialState({ defaultSites: [] });
  state.sites = [site("a", 0), site("b", 1), site("c", 2), site("u", 3, false), site("w", 0, true, "work")];
  state.uiSettings.siteLibrary = {
    groups: [{ id: "group-a", name: "常用站点" }, { id: "group-b", name: "稍后处理" }],
    assignments: { a: "group-a", b: "group-a", c: "group-a", u: "group-a", w: "group-a" }, collapsed: [], view: "grid",
  };
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const first = await runSiteLibraryProbe({ profile, phase: "exercise" });
  assert.deepEqual(first.groupA, ["c", "a", "u"]);
  assert.deepEqual(first.groupB, ["b"]);
  assert.equal(first.tabs.length, 3);
  assert.deepEqual(first.tabs.map(tab => tab.siteId).sort(), ["a", "c", "u"]);
  assert.equal(requests.filter(url => url === "/c").length, 1, "Opening the same group again reuses its live first page");
  assert.equal(requests.filter(url => url === "/a").length, 1, "Selecting a deferred member loads only that member");
  assert.equal(requests.filter(url => url === "/u").length, 0, "The unselected member never makes a request");
  assert.equal(requests.filter(url => url === "/b").length, 0, "A site moved out of the group does not open");
  assert.equal(requests.filter(url => url === "/w").length, 0, "Opening a group does not cross workspace boundaries");
  const reopened = await runSiteLibraryProbe({ profile, phase: "reopen" });
  assert.deepEqual(reopened.groupA, first.groupA);
  assert.deepEqual(reopened.groupB, first.groupB);
  assert.equal(reopened.pinned.b, true, "Moving between groups retains a site's existing pin");
  assert.equal(reopened.pinned.u, false);
  assert.equal(reopened.workAssignment, "group-a");
});
