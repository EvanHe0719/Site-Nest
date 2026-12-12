const test = require("node:test");
const assert = require("node:assert/strict");
const { DraftSession, unwrap, sourcePosition, positionOffset, indentSelection } = require("../../renderer/userscript-editor.js");

function deferred() { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; }
function snapshot(patch = {}) {
  return { id: "script-a", name: "示例脚本", sourceCode: "installed", baseHash: "base-a", editable: true, maxBytes: 1048576,
    draft: { sourceCode: "", baseHash: "base-a", revision: 0, hasDraft: false, conflict: false }, ...patch };
}

test("opening a draft distinguishes an intentionally empty source from no draft", async () => {
  const session = new DraftSession({ getUserScriptEditor: async () => snapshot({ draft: { sourceCode: "", baseHash: "base-a", revision: 4, hasDraft: true } }) });
  const entry = await session.load("script-a");
  assert.equal(entry.text, ""); assert.equal(entry.savedText, ""); assert.equal(entry.hasDraft, true); assert.equal(entry.revision, 4);
  assert.equal(entry.installedSource, "installed");
});

test("a slow save preserves later typing and persists the latest revision in order", async () => {
  const first = deferred(); const calls = [];
  const session = new DraftSession({
    getUserScriptEditor: async () => snapshot(),
    saveUserScriptDraft: async input => {
      calls.push(input);
      if (calls.length === 1) return first.promise;
      return { ...input, revision: input.expectedRevision + 1, applied: true, hasDraft: true };
    },
  });
  const entry = await session.load("script-a");
  session.edit(entry, "draft one"); const saving = session.flush(entry);
  session.edit(entry, "draft two");
  assert.equal(entry.text, "draft two");
  first.resolve({ sourceCode: "draft one", revision: 1, applied: true, hasDraft: true });
  await saving;
  assert.deepEqual(calls.map(({ sourceCode, expectedRevision }) => ({ sourceCode, expectedRevision })), [
    { sourceCode: "draft one", expectedRevision: 0 }, { sourceCode: "draft two", expectedRevision: 1 },
  ]);
  assert.equal(entry.text, "draft two"); assert.equal(entry.savedText, "draft two"); assert.equal(entry.revision, 2); assert.equal(entry.saving, null);
});

test("parallel flush requests share a save rather than overwriting the same expected revision", async () => {
  const pending = deferred(); let saves = 0;
  const session = new DraftSession({ getUserScriptEditor: async () => snapshot(), saveUserScriptDraft: async () => { saves += 1; return pending.promise; } });
  const entry = await session.load("script-a"); session.edit(entry, "once");
  const first = session.flush(entry); const second = session.flush(entry);
  pending.resolve({ revision: 1, hasDraft: true, applied: true });
  await Promise.all([first, second]); assert.equal(saves, 1); assert.equal(entry.savedText, "once");
});

test("CAS conflict retains local input and cannot be retried as an unconditional overwrite", async () => {
  let saves = 0;
  const session = new DraftSession({ getUserScriptEditor: async () => snapshot(), saveUserScriptDraft: async () => {
    saves += 1; return { ok: false, error: { code: "USERSCRIPT_DRAFT_CONFLICT", message: "草稿已在另一处改变" } };
  } });
  const entry = await session.load("script-a"); session.edit(entry, "my unsaved source");
  await assert.rejects(session.flush(entry), /另一处/);
  assert.equal(entry.text, "my unsaved source"); assert.equal(entry.savedText, "installed"); assert.equal(entry.revision, 0); assert.equal(entry.conflict, true);
  await assert.rejects(session.flush(entry), /另一处/); assert.equal(saves, 1);
});

test("read-only builtins and a stale installed hash never become an editable replacement", async () => {
  const builtin = new DraftSession({ getUserScriptEditor: async () => snapshot({ editable: false }) });
  await assert.rejects(builtin.load("built"), /不支持编辑/); assert.equal(builtin.entry("built").loaded, false);
  const session = new DraftSession({ getUserScriptEditor: async () => snapshot({ baseHash: "new-installed", draft: { sourceCode: "old edit", baseHash: "old-installed", hasDraft: true, conflict: true, revision: 6 } }) });
  const entry = await session.load("script-a");
  assert.equal(entry.text, "old edit"); assert.equal(entry.baseHash, "old-installed"); assert.equal(entry.conflict, true);
  await assert.rejects(session.flush(entry), /旧草稿/);
});

test("late reads cannot replace newer local content and scripts load into separate entries", async () => {
  const late = deferred();
  const session = new DraftSession({ getUserScriptEditor: async id => id === "script-a" ? late.promise : snapshot({ id, sourceCode: "second script" }) });
  const loading = session.load("script-a"); const first = session.entry("script-a");
  const second = await session.load("script-b");
  assert.equal(second.text, "second script");
  first.version += 1; first.text = "newer local source";
  late.resolve(snapshot({ sourceCode: "late old source" })); await loading;
  assert.equal(first.text, "newer local source"); assert.equal(second.text, "second script");
});

test("discard waits for an in-flight save, uses its revision, and then reloads the installed version", async () => {
  const pending = deferred(); const discards = []; let read = 0;
  const session = new DraftSession({
    getUserScriptEditor: async () => { read += 1; return snapshot({ draft: { revision: read === 1 ? 0 : 2, hasDraft: false } }); },
    saveUserScriptDraft: async () => pending.promise,
    discardUserScriptDraft: async input => { discards.push(input); return { revision: 2, hasDraft: false }; },
  });
  const entry = await session.load("script-a"); session.edit(entry, "temporary"); const saving = session.flush(entry); const discarded = session.discard(entry);
  assert.equal(discards.length, 0); pending.resolve({ revision: 1, applied: true, hasDraft: true });
  await saving; await discarded;
  assert.deepEqual(discards, [{ id: "script-a", baseHash: "base-a", expectedRevision: 1 }]);
  assert.equal(entry.text, "installed"); assert.equal(entry.hasDraft, false); assert.equal(entry.revision, 2);
});

test("UTF-8 source size is checked without truncating code or silently saving a partial draft", async () => {
  let saves = 0; const session = new DraftSession({ getUserScriptEditor: async () => snapshot({ maxBytes: 6 }), saveUserScriptDraft: async () => { saves += 1; } });
  const entry = await session.load("script-a"); session.edit(entry, "三字节");
  await assert.rejects(session.flush(entry), /超过/); assert.equal(entry.text, "三字节"); assert.equal(saves, 0);
  assert.equal(entry.saving, null, "A local validation failure must release the pending save");
});

test("an oversized draft can be shortened and saved without losing the installed revision", async () => {
  const saves = [];
  const session = new DraftSession({ getUserScriptEditor: async () => snapshot({ maxBytes: 6 }), saveUserScriptDraft: async input => {
    saves.push(input); return { revision: input.expectedRevision + 1, hasDraft: true, applied: true };
  } });
  const entry = await session.load("script-a"); session.edit(entry, "三字节");
  await assert.rejects(session.flush(entry), /超过/);
  assert.equal(entry.savedText, "installed"); assert.equal(entry.revision, 0);
  session.edit(entry, "三字"); await session.flush(entry);
  assert.equal(saves.length, 1); assert.equal(saves[0].sourceCode, "三字"); assert.equal(saves[0].expectedRevision, 0);
  assert.equal(entry.savedText, "三字"); assert.equal(entry.saving, null); assert.equal(entry.error, "");
});

test("synchronous read and save failures release their pending tasks so retry can recover", async () => {
  let reads = 0, saves = 0;
  const session = new DraftSession({ getUserScriptEditor: () => {
    if (++reads === 1) throw Error("isolated synchronous read failure"); return snapshot();
  }, saveUserScriptDraft: input => {
    if (++saves === 1) throw Error("isolated synchronous save failure");
    return { revision: input.expectedRevision + 1, hasDraft: true, applied: true };
  } });
  await assert.rejects(session.load("script-a"), /synchronous read failure/);
  assert.equal(session.entry("script-a").loading, null);
  const entry = await session.load("script-a"); session.edit(entry, "recoverable text");
  await assert.rejects(session.flush(entry), /synchronous save failure/);
  assert.equal(entry.saving, null); assert.equal(entry.text, "recoverable text");
  await session.flush(entry);
  assert.equal(entry.savedText, "recoverable text"); assert.equal(entry.revision, 1); assert.equal(reads, 2); assert.equal(saves, 2);
});

test("structured syntax errors retain their line and column across IPC result unwrapping", () => {
  assert.throws(() => unwrap({ ok: false, error: { code: "USERSCRIPT_SYNTAX_ERROR", message: "语法检查失败", details: { line: 7, column: 3, message: "Unexpected token" } } }), error =>
    error.code === "USERSCRIPT_SYNTAX_ERROR" && error.details.line === 7 && error.details.column === 3);
});

test("Tab indentation supports a caret, selected lines, reverse indent and leading empty lines", () => {
  assert.deepEqual(indentSelection("const x = 1;", 6, 6), { text: "const   x = 1;", start: 8, end: 8 });
  const original = "alpha\nbeta\ngamma";
  const indented = indentSelection(original, 0, 11);
  assert.equal(indented.text, "  alpha\n  beta\ngamma");
  const reversed = indentSelection(indented.text, indented.start, indented.end, true);
  assert.equal(reversed.text, original); assert.equal(reversed.start, 0); assert.equal(reversed.end, 11);
  assert.deepEqual(indentSelection("  abc", 4, 4, true), { text: "abc", start: 2, end: 2 });
  assert.equal(indentSelection("\nnext", 0, 1).text, "  \nnext");
});

test("line-column mapping clamps syntax locations and preserves multiline coordinates", () => {
  const source = "first\nsecond\n";
  assert.deepEqual(sourcePosition(source, 8), { line: 2, column: 3 });
  assert.equal(positionOffset(source, 2, 3), 8);
  assert.equal(positionOffset(source, 999, 999), source.length);
  assert.equal(positionOffset(source, -1, -1), 0);
});
