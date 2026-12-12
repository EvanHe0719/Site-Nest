const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const vm = require("node:vm");
const { createInitialState } = require("../../electron/state-model.cjs");
const model = require("../../electron/companion/conversation-model.cjs");
const { exportSnapshot, exportFileName, formatConversationExport, createConversationExporter } = require("../../electron/companion/conversation-export.cjs");

function fixture() {
  let { state, thread } = model.createConversation(createInitialState(), { workspaceId: "work", title: "订单排查" });
  const turn = model.beginConversationTurn(state, { workspaceId: "work", conversationId: thread.id, question: "仅当前主题的问题" });
  state = model.finishConversationTurn(turn.state, turn.assistant.id, { content: "# 检查\n\n```sql\nSELECT 1;\n```\n\n部分回答", status: "cancelled" });
  const other = model.createConversation(state, { workspaceId: "personal", title: "其他私密主题" });
  state = model.beginConversationTurn(other.state, { workspaceId: "personal", conversationId: other.thread.id, question: "不能混入导出的内容" }).state;
  thread = state.companionConversations.find(item => item.id === thread.id);
  const input = { id: thread.id, workspaceId: thread.workspaceId, expectedUpdatedAt: thread.updatedAt, format: "markdown" };
  return { state, input, assistantId: turn.assistant.id };
}

test("export contains only the selected scope's saved messages and marks partial answers in MD and TXT", () => {
  const { state, input } = fixture();
  const snapshot = exportSnapshot(state, input);
  assert.equal(snapshot.messages.length, 2);
  for (const format of ["markdown", "text"]) {
    const text = formatConversationExport(snapshot, format, "2026-10-05T00:00:00.000Z");
    assert.match(text, /仅当前主题的问题/); assert.match(text, /SELECT 1;/); assert.match(text, /已停止，内容不完整/);
    assert.doesNotMatch(text, /不能混入导出的内容|其他私密主题/);
    assert.ok(format === "markdown" ? text.startsWith("# 订单排查") : text.startsWith("订单排查"));
  }
  assert.throws(() => exportSnapshot(state, { ...input, workspaceId: "personal" }), { code: "CONVERSATION_NOT_FOUND" });
  assert.throws(() => exportSnapshot(state, { ...input, expectedUpdatedAt: "old" }), { code: "CONVERSATION_CONFLICT" });
  assert.throws(() => exportSnapshot(state, input, () => true), { code: "CONVERSATION_BUSY" });
  assert.throws(() => exportSnapshot(state, { ...input, filePath: "untrusted.txt" }), { code: "CONVERSATION_EXPORT_INVALID" });
  state.uiSettings.companion.memory.enabled = false;
  assert.throws(() => exportSnapshot(state, input), { code: "CONVERSATION_EXPORT_HISTORY_DISABLED" });
});

test("export filenames are safe Windows basenames and Markdown headings cannot inject extra sections", () => {
  assert.equal(exportFileName("CON", "markdown"), "对话-CON.md");
  assert.equal(exportFileName("../../危险:名称?", "text"), ".._.._危险_名称_.txt");
  assert.equal(exportFileName("...", "markdown"), "对话.md");
  assert.ok(exportFileName("长".repeat(100), "text").length <= 74);
  const { state, input } = fixture();
  const snapshot = exportSnapshot(state, input); snapshot.thread.title = "<img>\n# 新标题";
  assert.ok(formatConversationExport(snapshot, "markdown").startsWith("# \\<img\\> \\# 新标题"));
});

test("cancel performs no write; changed content, disabled history and concurrent generation reject after the save dialog", async () => {
  const { state: original, input, assistantId } = fixture(); let state = structuredClone(original), writes = 0;
  const make = selectFile => createConversationExporter({ getState: async () => state, selectFile, writeFile: async () => { writes++; } });
  assert.deepEqual(await make(async () => ({ canceled: true }))(input), { cancelled: true });
  await assert.rejects(make(async () => {
    state.companionConversationEntries.find(item => item.id === assistantId).content = "同步改写";
    return { filePath: "fixture.md" };
  })(input), { code: "CONVERSATION_CONFLICT" });
  state = structuredClone(original);
  await assert.rejects(make(async () => {
    state.uiSettings.companion.memory.enabled = false; return { filePath: "fixture.md" };
  })(input), { code: "CONVERSATION_EXPORT_HISTORY_DISABLED" });
  state = structuredClone(original); let busy = false;
  await assert.rejects(createConversationExporter({ getState: async () => state, isBusy: () => busy,
    selectFile: async () => { busy = true; return { filePath: "fixture.md" }; }, writeFile: async () => { writes++; } })(input), { code: "CONVERSATION_BUSY" });
  assert.equal(writes, 0);
});

test("exports use atomic replacement in the selected directory and leave no temporary files", async t => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-export-unit-"));
  t.after(async () => { assert.equal(path.dirname(folder), path.resolve(os.tmpdir())); assert.ok(path.basename(folder).startsWith("qiye-export-unit-")); await fs.rm(folder, { recursive: true, force: true }); });
  const { state, input } = fixture();
  const destination = path.join(folder, "选定对话.md");
  await fs.writeFile(destination, "旧文件");
  const exportFile = createConversationExporter({ getState: async () => state, selectFile: async options => {
    assert.equal(options.fileName, "订单排查.md"); return { filePath: destination };
  } });
  const result = await exportFile(input);
  assert.deepEqual(result, { cancelled: false, fileName: "选定对话.md", messageCount: 2 });
  assert.match(await fs.readFile(destination, "utf8"), /仅当前主题的问题/);
  assert.deepEqual(await fs.readdir(folder), ["选定对话.md"]);
  await assert.rejects(createConversationExporter({ getState: async () => state,
    selectFile: async () => ({ filePath: path.join(folder, "missing", "test.md") }) })(input), { code: "CONVERSATION_EXPORT_WRITE" });
  assert.deepEqual(await fs.readdir(folder), ["选定对话.md"]);
});

test("actual main conversation commit rechecks latest state after the old writer drains and never republishes a stale cache", async () => {
  const source = await fs.readFile(path.resolve(__dirname, "../../electron/main.cjs"), "utf8");
  const start = source.indexOf("async function commitConversationState(");
  const end = source.indexOf("function getConversationService()", start);
  assert.ok(start >= 0 && end > start);
  let releaseWriter, releaseMirror, startedMirror;
  const oldWriter = new Promise(resolve => { releaseWriter = resolve; });
  const mirrorStarted = new Promise(resolve => { startedMirror = resolve; });
  const commits = [];
  const h = vm.createContext({ cachedState: { value: "old" }, writeQueue: oldWriter, structuredClone,
    getState: async () => h.cachedState, DEFAULT_SITES: [], migrateState: state => ({ state }),
    getRecordSyncStore: () => ({ commitState: state => commits.push(structuredClone(state)) }),
    mirrorCompatibilityState: async () => { startedMirror(); await new Promise(resolve => { releaseMirror = resolve; }); },
    scheduleIncrementalGoogleSync: () => {} });
  vm.runInContext(source.slice(start, end), h);
  const operation = h.commitConversationState(state => ({ ...state, deletedAt: "new-deletion" }));
  h.cachedState = { value: "newer unrelated edit", pinned: true }; releaseWriter();
  await mirrorStarted;
  assert.equal(commits[0].value, "newer unrelated edit"); assert.equal(commits[0].pinned, true);
  h.cachedState = { ...h.cachedState, laterEdit: "kept" }; releaseMirror();
  assert.equal((await operation).laterEdit, "kept"); assert.equal(h.cachedState.laterEdit, "kept");
});

test("actual conversation export IPC accepts only the main frame and local state errors retain their public meaning", async () => {
  const source = await fs.readFile(path.resolve(__dirname, "../../electron/main.cjs"), "utf8");
  const handlers = new Map(); let calls = 0;
  const h = vm.createContext({ ipcMain: { handle: (id, handler) => handlers.set(id, handler) },
    requireMainFrame: event => { if (event.sender !== "shell" || event.senderFrame !== "main") throw new Error("主界面限制"); },
    exportConversation: input => { calls++; return input; } });
  const start = source.indexOf('  ipcMain.handle("companion:export-conversation",');
  const end = source.indexOf('  ipcMain.handle("history:query",', start);
  vm.runInContext(source.slice(start, end), h);
  const handler = handlers.get("companion:export-conversation");
  await assert.rejects(handler({ sender: "page", senderFrame: "main" }, {}), /主界面限制/);
  await assert.rejects(handler({ sender: "shell", senderFrame: "child" }, {}), /主界面限制/);
  assert.equal(calls, 0);
  assert.equal((await handler({ sender: "shell", senderFrame: "main" }, { id: "reviewed" })).id, "reviewed");
  const errorStart = source.indexOf("function publicCompanionAIError(");
  vm.runInContext(source.slice(errorStart, source.indexOf("async function clearUsageTracking()", errorStart)), h);
  const error = h.publicCompanionAIError({ code: "CONVERSATION_DELETED", message: "private-debug-path" });
  assert.equal(error.code, "CONVERSATION_DELETED"); assert.match(error.message, /回收站/); assert.doesNotMatch(error.message, /private-debug-path/);
});
