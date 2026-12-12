const { randomUUID } = require("node:crypto");
const { normalizeConversationMemory } = require("./memory-model.cjs");

const workspaceId = value => ["personal", "work", "research"].includes(value) ? value : "personal";
const cleanId = value => /^[a-zA-Z0-9_-]{1,120}$/.test(String(value || "")) ? String(value) : "";
const cleanTitle = value => String(value || "").replace(/\s+/g, " ").trim().slice(0, 80);
const iso = value => Number.isFinite(Date.parse(value || "")) ? new Date(value).toISOString() : null;
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const nextTimestamp = (thread, now = new Date().toISOString()) => new Date(Math.max(Date.parse(now) || Date.now(), (Date.parse(thread?.updatedAt) || 0) + 1)).toISOString();
const compareConversations = (a, b) => Number(b.pinned === true) - Number(a.pinned === true) || (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0);

function normalizeConversations(value, entries = []) {
  const threads = new Map();
  for (const item of Array.isArray(value) ? value : []) {
    const id = cleanId(item?.id);
    if (!id) continue;
    threads.set(id, { id, workspaceId: workspaceId(item.workspaceId), title: cleanTitle(item.title) || "新对话",
      archived: item.archived === true, pinned: item.pinned === true, deletedAt: iso(item.deletedAt), createdAt: iso(item.createdAt), updatedAt: iso(item.updatedAt) || iso(item.createdAt) });
  }
  for (const entry of entries) {
    const id = entry.conversationId || "legacy-personal";
    if (!threads.has(id)) threads.set(id, { id, workspaceId: workspaceId(entry.workspaceId),
      title: id === "legacy-personal" ? "历史对话" : cleanTitle(entry.content).slice(0, 24) || "新对话",
      archived: false, pinned: false, deletedAt: null, createdAt: iso(entry.createdAt), updatedAt: iso(entry.updatedAt) || iso(entry.createdAt) });
  }
  return [...threads.values()];
}

function conversationState(state, maxTurns) {
  const entries = normalizeConversationMemory(state.companionConversationEntries?.length
    ? state.companionConversationEntries : state.companionRuntimeState?.conversationMemory, { maxTurns });
  return { companionConversations: normalizeConversations(state.companionConversations, entries), companionConversationEntries: entries };
}

function conversationMessages(state, id) {
  const thread = state.companionConversations?.find(item => item.id === id);
  if (!thread) return [];
  return (state.companionConversationEntries || []).filter(item => item.conversationId === id && item.workspaceId === thread.workspaceId)
    .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || (a.turnId && a.turnId === b.turnId ? (a.role === b.role ? 0 : a.role === "user" ? -1 : 1) : 0));
}

function listConversations(state, options = {}) {
  const query = String(options.query || "").trim().toLocaleLowerCase("zh-CN").slice(0, 200);
  const results = (state.companionConversations || []).filter(item => !options.workspaceId || item.workspaceId === options.workspaceId)
    .filter(item => options.trash === true ? Boolean(item.deletedAt) : !item.deletedAt)
    .filter(item => options.trash === true || options.archived === "all" || item.archived === (options.archived === true))
    .map(item => {
      const messages = state.uiSettings?.companion?.memory?.enabled === false ? [] : conversationMessages(state, item.id);
      const match = query ? messages.find(message => message.content.toLocaleLowerCase("zh-CN").includes(query)) : messages.at(-1);
      const matchText = String(match?.content || "").replace(/\s+/g, " ");
      const matchOffset = query ? Math.max(0, matchText.toLocaleLowerCase("zh-CN").indexOf(query) - 8) : 0;
      return { ...item, messageCount: messages.length, excerpt: `${matchOffset ? "…" : ""}${matchText.slice(matchOffset, matchOffset + 140)}`,
        matchMessageId: query && match ? match.id : undefined,
        matches: !query || item.title.toLocaleLowerCase("zh-CN").includes(query) || Boolean(match) };
    }).filter(item => item.matches).sort(compareConversations);
  const offset = Math.max(0, Math.min(10000, Number(options.offset) || 0));
  const limit = Math.max(1, Math.min(100, Number(options.limit) || 50));
  return { total: results.length, items: results.slice(offset, offset + limit) };
}

function createConversation(state, input = {}, now = new Date().toISOString()) {
  if ((state.companionConversations || []).filter(item => !item.deletedAt).length >= 200) fail("CONVERSATION_LIMIT", "未删除的对话已达 200，请先将不需要的对话移到回收站");
  const scope = workspaceId(input.workspaceId);
  const thread = { id: randomUUID(), workspaceId: scope, title: cleanTitle(input.title) || "新对话", archived: false, pinned: false, deletedAt: null, createdAt: now, updatedAt: now };
  return { state: { ...state, companionConversations: [...(state.companionConversations || []), thread] }, thread };
}

function managedConversation(state, input, { allowDeleted = false } = {}) {
  const thread = state.companionConversations?.find(item => item.id === input.id);
  if (!thread || (input.workspaceId !== undefined && input.workspaceId !== thread.workspaceId)) fail("CONVERSATION_NOT_FOUND", "当前空间中没有这段对话，请刷新列表");
  if (Object.hasOwn(input, "expectedUpdatedAt") && input.expectedUpdatedAt !== thread.updatedAt) fail("CONVERSATION_CONFLICT", "对话已在其他位置更新，请刷新后重试");
  if (!allowDeleted && thread.deletedAt) fail("CONVERSATION_DELETED", "这段对话已在回收站，请先恢复后再操作");
  return thread;
}

function updateConversation(state, input = {}) {
  const thread = managedConversation(state, input);
  const title = input.title === undefined ? thread.title : cleanTitle(input.title);
  if (!title) fail("INVALID_INPUT", "请输入对话名称");
  if (input.pinned !== undefined && typeof input.pinned !== "boolean") fail("INVALID_INPUT", "置顶状态无效");
  const next = { ...thread, title, archived: input.archived === undefined ? thread.archived : input.archived === true,
    pinned: input.pinned === undefined ? thread.pinned === true : input.pinned, updatedAt: nextTimestamp(thread) };
  return { state: { ...state, companionConversations: state.companionConversations.map(item => item.id === next.id ? next : item) }, thread: next };
}

function deleteConversation(state, input = {}) {
  const thread = managedConversation(state, input);
  const now = nextTimestamp(thread);
  const next = { ...thread, deletedAt: now, updatedAt: now };
  return { state: { ...state, companionConversations: state.companionConversations.map(item => item.id === next.id ? next : item) }, thread: next };
}

function restoreConversation(state, input = {}) {
  const thread = managedConversation(state, input, { allowDeleted: true });
  if (!thread.deletedAt) fail("CONVERSATION_NOT_DELETED", "这段对话不在回收站，请刷新列表");
  if ((state.companionConversations || []).filter(item => !item.deletedAt).length >= 200) fail("CONVERSATION_LIMIT", "未删除的对话已达 200，请先移除其他对话；回收站内容仍保留");
  const next = { ...thread, deletedAt: null, updatedAt: nextTimestamp(thread) };
  return { state: { ...state, companionConversations: state.companionConversations.map(item => item.id === next.id ? next : item) }, thread: next };
}

function beginConversationTurn(state, input = {}, now = new Date().toISOString()) {
  const thread = state.companionConversations?.find(item => item.id === input.conversationId && item.workspaceId === input.workspaceId);
  if (!thread) fail("CONVERSATION_NOT_FOUND", "当前空间中没有这段对话");
  if (thread.deletedAt) fail("CONVERSATION_DELETED", "这段对话已在回收站，请先恢复后再继续提问");
  if (thread.archived) fail("CONVERSATION_ARCHIVED", "请先恢复归档对话，再继续提问");
  let entries = [...(state.companionConversationEntries || [])];
  const previous = input.retryMessageId ? entries.find(item => item.id === input.retryMessageId && item.conversationId === thread.id && item.role === "assistant") : null;
  if (input.retryMessageId && (!previous || previous.status === "complete")) fail("INVALID_RETRY", "只能重试未完成的回答");
  const originalQuestion = previous && entries.find(item => item.turnId === previous.turnId && item.role === "user" && item.conversationId === thread.id);
  const question = String(previous ? originalQuestion?.content || "" : input.question || "").trim().slice(0, 4000);
  if (!question) fail("INVALID_INPUT", "请输入问题");
  const turnId = previous?.turnId || randomUUID();
  const user = originalQuestion || { id: randomUUID(), role: "user", content: question, conversationId: thread.id, workspaceId: thread.workspaceId, turnId, status: "complete", createdAt: now, updatedAt: now };
  const assistant = { id: previous?.id || randomUUID(), role: "assistant", content: "", conversationId: thread.id, workspaceId: thread.workspaceId, turnId,
    status: "interrupted", action: previous?.action || (input.action === "summarize" ? "summarize" : "ask"), createdAt: previous?.createdAt || now, updatedAt: now };
  if (previous) entries = entries.map(item => item.id === assistant.id ? assistant : item);
  else entries.push(user, assistant);
  const updated = { ...thread, title: thread.title === "新对话" ? cleanTitle(question).slice(0, 24) : thread.title, updatedAt: nextTimestamp(thread, now) };
  return { state: { ...state, companionConversations: state.companionConversations.map(item => item.id === thread.id ? updated : item), companionConversationEntries: entries },
    thread: updated, question, assistant, history: conversationMessages(state, thread.id)
      .filter(item => item.status === "complete" && item.turnId !== turnId && (!originalQuestion || Date.parse(item.createdAt) < Date.parse(originalQuestion.createdAt))) };
}

function finishConversationTurn(state, id, patch = {}) {
  const message = state.companionConversationEntries?.find(item => item.id === id && item.role === "assistant");
  if (!message) return state; // Clearing memory during a request must never resurrect it.
  const thread = state.companionConversations?.find(item => item.id === message.conversationId);
  if (!thread || thread.deletedAt) return state; // A remote soft-delete also blocks late streamed results.
  const now = new Date().toISOString();
  const updated = { ...message, content: String(patch.content || "").slice(0, 64000), status: ["complete", "cancelled", "error"].includes(patch.status) ? patch.status : "error",
    errorCode: String(patch.errorCode || "").slice(0, 80), updatedAt: now };
  return { ...state, companionConversationEntries: state.companionConversationEntries.map(item => item.id === id ? updated : item),
    companionConversations: (state.companionConversations || []).map(item => item.id === message.conversationId ? { ...item, updatedAt: nextTimestamp(item, now) } : item) };
}

module.exports = { workspaceId, cleanId, conversationState, normalizeConversations, conversationMessages, listConversations,
  createConversation, updateConversation, deleteConversation, restoreConversation, compareConversations, beginConversationTurn, finishConversationTurn };
