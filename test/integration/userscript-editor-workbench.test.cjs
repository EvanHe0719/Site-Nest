const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const os = require("node:os");
const { createInitialState } = require("../../electron/state-model.cjs");
const { parseUserScript, upsertUserScript } = require("../../electron/userscripts/index.cjs");
const { runUserScriptEditorProbe } = require("../fixtures/userscript-editor-workbench-probe.cjs");

test("real editor preserves drafts, reviews updates, cancels source requests and controls scripts on a protected actual webpage", { timeout: 150000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-script-editor-"));
  t.after(async () => { const target = path.resolve(profile); assert.equal(path.dirname(target), path.resolve(os.tmpdir())); assert.ok(path.basename(target).startsWith("qiye-script-editor-")); await fs.rm(target, { recursive: true, force: true }); });
  let savedForms = 0;
  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push({ method: request.method, pathname: new URL(request.url, "http://127.0.0.1").pathname });
    request.resume();
    request.on("end", () => {
      if (request.method === "POST" && request.url === "/fixture-saved") { savedForms++; response.writeHead(303, { location: "/fixture-saved" }); response.end(); return; }
      response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      response.end('<!doctype html><meta charset="utf-8"><title>脚本状态隔离网页</title><h1>仅本机的脚本状态验证</h1><form method="post" action="/fixture-saved"><label>隔离测试草稿<textarea id="fixture-input" name="draft"></textarea></label><button id="fixture-save" type="submit">保存本机测试内容</button></form>');
    });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const source = (version, grant = "none", body = "// Installed fixture") => `// ==UserScript==\n// @name 编辑器隔离脚本\n// @namespace fixture.editor\n// @version ${version}\n// @match https://editor.fixture.invalid/*\n// @grant ${grant}\n// ==/UserScript==\n\n${body}\n`;
  let state = createInitialState({ defaultSites: [] });
  const script = { ...parseUserScript(source("1.0.0"), { id: "editor-fixture", sourceType: "createdInApp", enabled: false }), tagIds: ["editor-tag"] };
  state = upsertUserScript(state, script).state;
  state.userScripts.find(item => item.id === script.id).tagIds = ["editor-tag"];
  state.userScriptValues[script.id] = { preserved: { theme: "green", count: 7 } };
  const other = parseUserScript(source("1.0.0").replace("编辑器隔离脚本", "日志隔离脚本"), { id: "editor-other", sourceType: "pasted", enabled: false });
  state = upsertUserScript(state, other).state;
  const now = new Date().toISOString();
  state.userScriptExecutions = [
    { id: "editor-log-fail", scriptId: script.id, hostname: "logs.fixture.invalid", status: "failure", sanitizedMessage: "隔离失败记录", startedAt: now, finishedAt: now },
    { id: "editor-log-ok", scriptId: script.id, hostname: "logs.fixture.invalid", status: "success", sanitizedMessage: "隔离成功记录", startedAt: now, finishedAt: now },
    { id: "editor-log-other", scriptId: other.id, hostname: "other.fixture.invalid", status: "failure", sanitizedMessage: "其他脚本记录", startedAt: now, finishedAt: now },
  ];
  const pageScript = (id, name, body, enabled = true, metadata = "") => parseUserScript(`// ==UserScript==\n// @name ${name}\n// @match ${baseUrl}/*\n// @run-at document-end\n// @grant GM_addStyle\n${metadata}// ==/UserScript==\n${body}`, { id, sourceType: "pasted", enabled });
  for (const item of [
    pageScript("editor-resources", "可停止的隔离脚本", "globalThis.editorResources={ticks:0,events:0};setInterval(()=>editorResources.ticks++,25);document.addEventListener('editor-fixture-event',()=>editorResources.events++);GM_addStyle('body { --editor-fixture-style: present; }').id='editor-fixture-style';"),
    pageScript("editor-waiting", "等待刷新的隔离脚本", "document.body.dataset.waitingRan='yes';", false),
    pageScript("editor-disabled", "保持停用的隔离脚本", "throw new Error('disabled script must not run');", false),
    pageScript("editor-blocked", "排除网页的隔离脚本", "throw new Error('excluded script must not run');", true, `// @exclude ${baseUrl}/*\n`),
  ]) state = upsertUserScript(state, item).state;
  state.sites = [{ id: "editor-page", name: "脚本状态隔离网页", shortName: "测", url: `${baseUrl}/fixture`, workspaceId: "personal", order: 0,
    browserProfileId: "default", siteKind: "normal", openMode: "internal", source: "custom", color: "#278876", createdAt: now, updatedAt: now }];
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const sourceCode = source("2.0.0", "GM_getValue", "globalThis.__editorSyntaxExecuted = true;\nthrow new Error('Checking this source must never execute it');");
  const invalidSource = source("2.0.0", "none", "function broken( {");
  const draft = await runUserScriptEditorProbe({ profile, phase: "draft", sourceCode, invalidSource, baseUrl });
  assert.equal(draft.editor.draft.sourceCode, sourceCode); assert.equal(draft.editor.draft.hasDraft, true);
  assert.equal(draft.editor.sourceCode, script.sourceCode, "Closing a draft does not install it");
  const committed = await runUserScriptEditorProbe({ profile, phase: "commit", sourceCode, invalidSource, baseUrl });
  assert.equal(committed.editor.sourceCode, sourceCode); assert.equal(committed.editor.draft.hasDraft, false);
  const mirror = JSON.parse(await fs.readFile(path.join(profile, "site-nest-data.json"), "utf8"));
  assert.deepEqual(mirror.userScriptValues[script.id], { preserved: { theme: "green", count: 7 } });
  assert.deepEqual(mirror.userScripts.find(item => item.id === script.id).tagIds, ["editor-tag"]);
  assert.equal(mirror.userScripts.filter(item => item.id === script.id).length, 1);
  assert.ok(mirror.userScriptVersions.some(item => item.scriptId === script.id && item.version === "1.0.0"));
  assert.equal(mirror.userScripts.find(item => item.id === "editor-resources").enabled, false, "The successful clean-page disable is durable");
  assert.equal(savedForms, 1, "The dirty document is cleared by an actual fixture form submission, never by a test-only state reset");
  assert.ok(requests.some(request => request.method === "GET" && request.pathname === "/fixture-saved"), "Disable-and-refresh sends a real subsequent page request");
  assert.deepEqual(committed.pageControls, { waiting: true, disabled: true, blocked: true, stoppedResources: true, protectedDirtyInput: true, reloadedCleanPage: true });
});
