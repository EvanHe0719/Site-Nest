const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const os = require("node:os");
const { createInitialState } = require("../../electron/state-model.cjs");
const { parseUserScript, upsertUserScript } = require("../../electron/userscripts/index.cjs");
const { runUserScriptLibraryProbe } = require("../fixtures/userscript-library-probe.cjs");

test("actual script library filters, scopes and offline authorization changes survive restart without refreshing unsaved pages", { timeout: 180000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-script-library-"));
  t.after(async () => {
    const target = path.resolve(profile);
    assert.equal(path.dirname(target), path.resolve(os.tmpdir())); assert.ok(path.basename(target).startsWith("qiye-script-library-"));
    assert.equal((await fs.lstat(target)).isSymbolicLink(), false);
    await fs.rm(target, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  });
  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push({ host: request.headers.host, pathname: new URL(request.url, "http://127.0.0.1").pathname });
    request.resume();
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end('<!doctype html><meta charset="utf-8"><title>脚本库隔离网页</title><h1>仅本机的脚本作用范围验证</h1><label>保留的网页输入<textarea id="library-input"></textarea></label><p>测试不会提交表单或访问真实账号。</p>');
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const makeScript = (id, name, matches, body = "void 0;", enabled = true, extra = "") => parseUserScript(
    `// ==UserScript==\n// @name ${name}\n// @namespace fixture.library\n// @version 1.0.0\n${matches.map(url => `// @match ${url}`).join("\n")}\n// @run-at document-end\n// @grant GM_addStyle\n${extra}// ==/UserScript==\n${body}`,
    { id, sourceType: "pasted", enabled });
  let state = createInitialState({ defaultSites: [] });
  const scope = makeScript("scope-fixture", "工作阅读助手", [`${baseUrl}/*`, `http://localhost:${port}/*`, `http://sub.localhost:${port}/*`],
    "globalThis.libraryResources={ticks:0,events:0};setInterval(()=>libraryResources.ticks++,25);document.addEventListener('library-fixture-event',()=>libraryResources.events++);GM_addStyle('body { --library-fixture-style: present; }').id='library-fixture-style';document.body.dataset.libraryScopeRan='yes';", true,
    "// @grant GM_xmlhttpRequest\n// @connect localhost\n");
  scope.workspaceIds = ["personal"]; scope.tagIds = ["fixture-tag"];
  const samples = [scope,
    makeScript("disabled-fixture", "专用搜索示例", ["https://search.fixture.invalid/*"], "void 0;", false),
    { ...makeScript("error-fixture", "异常隔离脚本", ["https://error.fixture.invalid/*"], "void 0;", false), errorCount: 1, disabledReason: "隔离异常记录", runtimeStats: { runCount: 1, failureCount: 1 } },
    makeScript("healthy-fixture", "正常独立脚本", ["https://healthy.fixture.invalid/*"]),
    { ...makeScript("trash-fixture", "回收隔离脚本", ["https://trash.fixture.invalid/*"], "void 0;", false), deletedAt: new Date().toISOString() },
  ];
  for (const script of samples) state = upsertUserScript(state, script).state;
  const now = new Date().toISOString();
  state.contentTagGroups = [{ id: "fixture-group", name: "隔离测试", createdAt: now, updatedAt: now }];
  state.contentTags = [{ id: "fixture-tag", canonicalName: "集成标签", groupId: "fixture-group", createdAt: now, updatedAt: now }];
  state.userScriptPermissions.push(
    { scriptId: scope.id, permission: "sensitive-site", value: "offline.fixture.invalid", approvedAt: now },
    { scriptId: scope.id, permission: "sensitive-site", value: "retained.fixture.invalid", approvedAt: now },
    { scriptId: scope.id, permission: "localhost-connect", value: "localhost", approvedAt: now },
  );
  state.userScriptExecutions = [{ id: "library-failed-run", scriptId: "error-fixture", hostname: "error.fixture.invalid", status: "failure", sanitizedMessage: "隔离异常记录", startedAt: now, finishedAt: now }];
  const site = (id, hostname, workspaceId, order) => ({ id, name: `脚本库 ${hostname} ${workspaceId}`, shortName: "测", url: `http://${hostname}:${port}/fixture-${id}`,
    workspaceId, order, browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", color: "#278876", createdAt: now, updatedAt: now });
  state.sites = [site("library-personal-ip", "127.0.0.1", "personal", 0), site("library-personal-fresh", "127.0.0.1", "personal", 1), site("library-work-ip", "127.0.0.1", "work", 0),
    site("library-work-host", "localhost", "work", 1), site("library-work-subhost", "sub.localhost", "work", 2)];
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));

  const exercise = await runUserScriptLibraryProbe({ profile, phase: "exercise", baseUrl });
  assert.deepEqual(exercise.settings.workspaceIds, ["work"]); assert.deepEqual(exercise.settings.blockedHosts, ["localhost"]);
  assert.equal(exercise.inputPreserved, true); assert.equal(exercise.filteredLibrary, true); assert.equal(exercise.resourcesStopped, true);
  const reopened = await runUserScriptLibraryProbe({ profile, phase: "reopen", baseUrl });
  assert.deepEqual(reopened.settings.workspaceIds, ["work"]); assert.deepEqual(reopened.settings.blockedHosts, ["localhost"]);
  assert.equal(reopened.restoredScript, true);
  for (const record of [exercise, reopened]) {
    assert.equal(record.settings.authorizations.some(item => item.permission === "sensitive-site" && item.value === "offline.fixture.invalid"), false);
    assert.equal(record.settings.authorizations.some(item => item.permission === "localhost-connect" && item.value === "localhost"), false);
    assert.equal(record.settings.authorizations.some(item => item.permission === "sensitive-site" && item.value === "retained.fixture.invalid"), true);
  }
  const mirror = JSON.parse(await fs.readFile(path.join(profile, "site-nest-data.json"), "utf8"));
  const persisted = mirror.userScripts.find(script => script.id === scope.id);
  assert.deepEqual(persisted.workspaceIds, ["work"]); assert.deepEqual(persisted.tagIds, ["fixture-tag"]); assert.equal(persisted.sourceHash, scope.sourceHash);
  assert.equal(mirror.userScriptPermissions.some(item => item.scriptId === scope.id && item.permission === "site-block" && item.value === "localhost"), true);
  assert.equal(mirror.userScripts.find(script => script.id === "trash-fixture").deletedAt, null);
  assert.equal(mirror.userScripts.find(script => script.id === "trash-fixture").enabled, false);
  assert.ok(requests.some(item => item.host.startsWith("localhost:")) && requests.some(item => item.host.startsWith("sub.localhost:")) && requests.some(item => item.host.startsWith("127.0.0.1:")));
});
