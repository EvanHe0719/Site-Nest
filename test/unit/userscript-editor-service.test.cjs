const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { UserScriptDraftStore } = require("../../electron/userscripts/draft-store.cjs");
const { createUserScriptEditorService, checkUserScriptSyntax } = require("../../electron/userscripts/editor-service.cjs");
const { UserScriptSourceService, MAX_SOURCE_BYTES } = require("../../electron/userscripts/source-service.cjs");
const { parseUserScript, sourceHash } = require("../../electron/userscripts/metadata-parser.cjs");

const SOURCE = "// ==UserScript==\n// @name Editor fixture\n// @version 1.0.0\n// @match https://example.com/*\n// ==/UserScript==\nvoid 0;";
function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-userscript-editor-"));
  const filePath = path.join(directory, "user-script-drafts.db");
  const value = { directory, filePath, state: { userScripts: [parseUserScript(SOURCE, { id: "editable", sourceType: "remoteUrl", sourceUrl: "https://example.com/code.user.js", workspaceIds: ["work"], browserProfileIds: ["profile-a"], enabled: true })] } };
  value.store = new UserScriptDraftStore({ filePath });
  value.sources = new UserScriptSourceService({ fetchFn: () => { throw new Error("Editor review must not fetch"); } });
  value.service = createUserScriptEditorService({ getState: async () => value.state, getDraftStore: () => value.store, sources: value.sources });
  value.input = (sourceCode = SOURCE + "\nvoid 1;", expectedRevision = 0) => ({ id: "editable", baseHash: value.state.userScripts[0].sourceHash, sourceCode, expectedRevision });
  value.reopen = () => { value.store.close(); value.store = new UserScriptDraftStore({ filePath }); };
  t.after(() => {
    value.store.close();
    const resolved = path.resolve(directory);
    assert.equal(path.dirname(resolved), path.resolve(os.tmpdir())); assert.ok(path.basename(resolved).startsWith("qiye-userscript-editor-")); assert.equal(fs.lstatSync(resolved).isSymbolicLink(), false);
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  return value;
}

test("editor reads full existing code and draft persists separately through reopening without state mutation", async t => {
  const value = fixture(t), before = JSON.stringify(value.state);
  const opened = await value.service.read({ id: "editable" });
  assert.equal(opened.sourceCode, SOURCE); assert.equal(opened.draft.revision, 0); assert.equal(opened.draft.hasDraft, false);
  const source = SOURCE + "\n// full text " + "x".repeat(6000);
  const saved = await value.service.saveDraft(value.input(source));
  assert.equal(saved.revision, 1); assert.equal(saved.sourceCode, source); assert.equal(saved.hasDraft, true);
  value.reopen();
  const { applied, ...persisted } = saved; assert.equal(applied, true);
  assert.deepEqual((await value.service.read({ id: "editable" })).draft, { ...persisted, conflict: false });
  assert.equal(JSON.stringify(value.state), before);
  assert.equal(fs.existsSync(path.join(value.directory, "site-nest.db")), false);
});

test("serial CAS saves reject delayed writes without losing the newest draft after restart", async t => {
  const value = fixture(t);
  const results = await Promise.allSettled([value.service.saveDraft(value.input("first")), value.service.saveDraft(value.input("late"))]);
  assert.equal(results[0].status, "fulfilled"); assert.equal(results[1].status, "rejected"); assert.equal(results[1].reason.code, "USERSCRIPT_DRAFT_CONFLICT");
  await value.service.saveDraft(value.input("newest", 1)); value.reopen();
  const draft = (await value.service.read({ id: "editable" })).draft;
  assert.equal(draft.sourceCode, "newest"); assert.equal(draft.revision, 2);
});

test("empty unsaved code remains a draft; discard keeps a revision barrier", async t => {
  const value = fixture(t);
  await value.service.saveDraft(value.input("")); value.reopen();
  assert.equal((await value.service.read({ id: "editable" })).draft.hasDraft, true);
  const cleared = await value.service.discardDraft(value.input("", 1)); assert.equal(cleared.hasDraft, false); assert.equal(cleared.revision, 2);
  await assert.rejects(value.service.saveDraft(value.input("old", 1)), error => error.code === "USERSCRIPT_DRAFT_CONFLICT");
  assert.equal(value.store.get("editable").hasDraft, false);
});

test("changed source preserves old draft but rejects stale saves and reviews until it is explicitly discarded", async t => {
  const value = fixture(t), original = value.input();
  await value.service.saveDraft(original);
  value.state.userScripts[0] = { ...value.state.userScripts[0], sourceCode: SOURCE + "\nvoid 5;", sourceHash: sourceHash(SOURCE + "\nvoid 5;") };
  const current = await value.service.read({ id: "editable" });
  assert.equal(current.draft.conflict, true); assert.equal(current.draft.sourceCode, original.sourceCode);
  await assert.rejects(value.service.saveDraft({ ...original, expectedRevision: 1 }), error => error.code === "USERSCRIPT_EDIT_CONFLICT");
  await assert.rejects(value.service.review({ ...original, expectedRevision: 1 }), error => error.code === "USERSCRIPT_EDIT_CONFLICT");
  await assert.rejects(value.service.saveDraft(value.input("new source", 1)), error => error.code === "USERSCRIPT_EDIT_CONFLICT");
  await value.service.discardDraft({ ...original, expectedRevision: 1 });
  assert.equal((await value.service.saveDraft(value.input("new source", 2))).sourceCode, "new source");
});

test("draft bounds reject UTF-8 overflow, invalid revisions and malicious identifiers without truncation", async t => {
  const value = fixture(t);
  await value.service.saveDraft(value.input("kept"));
  for (const patch of [{ sourceCode: "中".repeat(Math.floor(MAX_SOURCE_BYTES / 3) + 1) }, { expectedRevision: -1 }, { expectedRevision: 0.5 }, { sourceCode: {} }]) {
    await assert.rejects(value.service.saveDraft({ ...value.input("changed", 1), ...patch }));
    assert.equal(value.store.get("editable").sourceCode, "kept");
  }
  assert.throws(() => value.store.get("bad\u0000id"));
});

test("syntax checking supports async script bodies but does not execute any code", () => {
  delete globalThis.editorSyntaxExecuted;
  assert.deepEqual(checkUserScriptSyntax({ sourceCode: "globalThis.editorSyntaxExecuted = true; await Promise.resolve(); return;" }), { valid: true, diagnostics: [] });
  assert.equal(globalThis.editorSyntaxExecuted, undefined);
  const checked = checkUserScriptSyntax("// first line\nconst = 'PRIVATE_CODE';");
  assert.equal(checked.valid, false); assert.equal(checked.diagnostics[0].line, 2); assert.ok(checked.diagnostics[0].column >= 1);
  assert.doesNotMatch(JSON.stringify(checked), /PRIVATE_CODE|qiye-userscript|const =/);
});

test("reviewed edits retain ID, source, scope and base version without fetching or committing", async t => {
  const value = fixture(t), input = value.input(SOURCE.replace("1.0.0", "1.1.0") + "\nawait Promise.resolve();");
  const before = JSON.stringify(value.state);
  await value.service.saveDraft(input);
  const review = await value.service.review({ ...input, expectedRevision: 1 }, { owner: 7, requestId: "edit" });
  assert.equal(review.updateOf, input.id); assert.equal(review.previousHash, input.baseHash); assert.equal(review.diff.addedLines > 0, true);
  const consumed = value.sources.consume(review.reviewToken, { owner: 7 });
  assert.equal(consumed.baseHash, input.baseHash); assert.equal(consumed.editorDraftRevision, 1); assert.equal(consumed.edited, true);
  assert.equal(consumed.script.id, input.id); assert.equal(consumed.script.sourceType, "remoteUrl"); assert.equal(consumed.script.sourceUrl, value.state.userScripts[0].sourceUrl);
  assert.deepEqual(consumed.script.workspaceIds, ["work"]); assert.deepEqual(consumed.script.browserProfileIds, ["profile-a"]);
  assert.equal(consumed.script.lastCheckedAt, null);
  assert.equal(JSON.stringify(value.state), before);
});

test("reviewing an emptied app-created script cannot replace it with an invented template", async t => {
  const value = fixture(t); value.state.userScripts[0].sourceType = "createdInApp";
  await value.service.saveDraft(value.input(""));
  await assert.rejects(value.service.review(value.input("", 1)), /不能为空/);
  assert.equal(value.sources.reviews.size, 0); assert.equal(value.store.get("editable").sourceCode, "");
});

test("editor review requires the exact persisted revision and refuses syntax errors without tokens", async t => {
  const value = fixture(t);
  await value.service.saveDraft(value.input());
  await assert.rejects(value.service.review(value.input()), error => error.code === "USERSCRIPT_DRAFT_CONFLICT");
  await assert.rejects(value.service.review(value.input("different", 1)), error => error.code === "USERSCRIPT_DRAFT_CONFLICT");
  await value.service.saveDraft(value.input(SOURCE + "\nconst = 1;", 1));
  await assert.rejects(value.service.review(value.input(SOURCE + "\nconst = 1;", 2)), error => error.code === "USERSCRIPT_SYNTAX_ERROR" && error.details.line === 7);
  assert.equal(value.sources.reviews.size, 0); assert.equal(value.store.get("editable").revision, 2);
});

test("successful commit clears only its reviewed draft and cannot erase a newer edit", async t => {
  const value = fixture(t), input = value.input();
  await value.service.saveDraft(input);
  const commit = { id: input.id, baseHash: input.baseHash, expectedRevision: 1, sourceHash: sourceHash(input.sourceCode) };
  await value.service.saveDraft(value.input("new input", 1));
  const kept = await value.service.clearCommittedDraft(commit); assert.equal(kept.applied, false); assert.equal(kept.sourceCode, "new input");
  const mismatch = await value.service.clearCommittedDraft({ ...commit, expectedRevision: 2 }); assert.equal(mismatch.applied, false);
  const cleared = await value.service.clearCommittedDraft({ ...commit, expectedRevision: 2, sourceHash: sourceHash("new input") });
  assert.equal(cleared.applied, true); assert.equal(cleared.hasDraft, false); assert.equal(cleared.revision, 3);
});

test("builtin scripts are read-only and deleted or missing scripts cannot write drafts", async t => {
  const value = fixture(t);
  value.state.userScripts[0].sourceType = "builtIn";
  assert.equal((await value.service.read({ id: "editable" })).editable, false);
  await assert.rejects(value.service.saveDraft(value.input()), error => error.code === "USERSCRIPT_EDIT_READ_ONLY");
  await assert.rejects(value.service.discardDraft(value.input()), error => error.code === "USERSCRIPT_EDIT_READ_ONLY");
  value.state.userScripts[0].sourceType = "pasted"; value.state.userScripts[0].deletedAt = new Date().toISOString();
  await assert.rejects(value.service.read({ id: "editable" }), error => error.code === "USERSCRIPT_EDIT_NOT_FOUND");
  await assert.rejects(value.service.saveDraft(value.input()), error => error.code === "USERSCRIPT_EDIT_NOT_FOUND");
});
