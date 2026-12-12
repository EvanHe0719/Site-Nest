const vm = require("node:vm");
const { sourceHash } = require("./metadata-parser.cjs");
const { MAX_SOURCE_BYTES } = require("./source-service.cjs");
const { editorError, scriptId, baseHash, revision, sourceText } = require("./draft-store.cjs");

function checkUserScriptSyntax(input) {
  const source = sourceText(typeof input === "string" ? input : input?.sourceCode);
  try {
    // Match the engine's async function body; compiling never runs imported code.
    new vm.Script(`(async function(){\n${source}\n})`, { filename: "qiye-userscript-syntax.js", displayErrors: false });
    return { valid: true, diagnostics: [] };
  } catch (error) {
    const stack = String(error.stack || "");
    const match = /qiye-userscript-syntax\.js:(\d+)(?::(\d+))?/.exec(stack);
    const lines = stack.split("\n"), caret = lines.findIndex(line => /^\s*\^/.test(line));
    const line = Math.max(1, Math.min(source.split(/\r?\n/).length, Number(match?.[1] || 2) - 1));
    const column = Number(match?.[2]) || (caret >= 0 ? lines[caret].indexOf("^") + 1 : 1);
    let message = "此处存在不符合 JavaScript 语法的内容，请检查括号、引号和关键字。";
    if (/Unexpected end/.test(error.message)) message = "代码未完整结束，请检查括号、引号或注释。";
    else if (/already been declared/.test(error.message)) message = "同一作用域内重复声明了名称。";
    // Never return the V8 message or stack: they can contain source text and local paths.
    return { valid: false, diagnostics: [{ line, column, message }] };
  }
}

function createUserScriptEditorService({ getState, getDraftStore, sources }) {
  if (typeof getState !== "function" || typeof getDraftStore !== "function" || !sources?.review) throw new Error("脚本编辑服务未初始化");
  let pending = Promise.resolve();
  const queue = operation => { const next = pending.catch(() => undefined).then(operation); pending = next; return next; };
  const installed = async (id, editable = false) => {
    const state = await getState();
    const script = state.userScripts?.find(item => item.id === scriptId(id) && !item.deletedAt);
    if (!script) throw editorError("USERSCRIPT_EDIT_NOT_FOUND", "脚本已不存在，请刷新列表。");
    if (editable && script.sourceType === "builtIn") throw editorError("USERSCRIPT_EDIT_READ_ONLY", "内置脚本只允许查看，不能在这里修改。");
    return script;
  };
  const unchanged = (script, hash) => {
    if (script.sourceHash !== baseHash(hash) || sourceHash(script.sourceCode) !== hash) throw editorError("USERSCRIPT_EDIT_CONFLICT", "已保存的脚本来源已变化；当前草稿仍保留，请重新打开后核对。");
  };
  return {
    read: input => queue(async () => {
      const script = await installed(input?.id);
      const draft = getDraftStore().get(script.id);
      return { id: script.id, name: script.name, sourceCode: script.sourceCode, baseHash: script.sourceHash,
        sourceType: script.sourceType, sourceUrl: script.sourceUrl, workspaceIds: [...script.workspaceIds], browserProfileIds: [...script.browserProfileIds],
        enabled: script.enabled, editable: script.sourceType !== "builtIn", maxBytes: MAX_SOURCE_BYTES,
        draft: { ...draft, conflict: draft.hasDraft && draft.baseHash !== script.sourceHash } };
    }),
    saveDraft: input => queue(async () => {
      const script = await installed(input?.id, true); unchanged(script, input.baseHash);
      return getDraftStore().set(input);
    }),
    discardDraft: input => queue(async () => {
      await installed(input?.id, true);
      return getDraftStore().discard(input);
    }),
    checkSyntax: checkUserScriptSyntax,
    review: (input, options = {}) => queue(async () => {
      const script = await installed(input?.id, true); unchanged(script, input.baseHash);
      const source = sourceText(input.sourceCode), expected = revision(input.expectedRevision);
      const draft = getDraftStore().get(script.id);
      if (!draft.hasDraft || draft.revision !== expected || draft.baseHash !== input.baseHash || draft.sourceCode !== source) throw editorError("USERSCRIPT_DRAFT_CONFLICT", "草稿已变化，请先保存当前输入再检查。");
      const syntax = checkUserScriptSyntax(source);
      if (!syntax.valid) throw editorError("USERSCRIPT_SYNTAX_ERROR", "脚本语法检查未通过，请修正提示的位置后重试。", syntax.diagnostics[0]);
      return sources.review({ sourceCode: source, sourceType: script.sourceType, sourceUrl: script.sourceUrl,
        workspaceIds: script.workspaceIds, browserProfileIds: script.browserProfileIds, enabled: script.enabled }, {
        owner: options.owner, requestId: options.requestId, signal: options.signal,
        editExisting: true, updateOf: script.id, previousHash: script.sourceHash, previousSourceCode: script.sourceCode,
        previousScript: script, editorDraftRevision: expected,
      });
    }),
    clearCommittedDraft: input => queue(() => getDraftStore().clearCommitted(input)),
  };
}

module.exports = { createUserScriptEditorService, checkUserScriptSyntax };
