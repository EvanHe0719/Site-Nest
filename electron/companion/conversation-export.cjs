const { createHash, randomUUID } = require("node:crypto");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { conversationMessages, cleanId } = require("./conversation-model.cjs");

const SCOPE_NAMES = { personal: "个人", work: "工作", research: "研究" };
const STATUS_NAMES = { cancelled: "已停止，内容不完整", error: "生成失败，内容不完整", interrupted: "回答未完成" };
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };

function exportSnapshot(state, input = {}, isBusy = () => false) {
  if (!["markdown", "text"].includes(input.format)) fail("CONVERSATION_EXPORT_FORMAT", "请选择 Markdown 或 TXT 格式");
  if (!SCOPE_NAMES[input.workspaceId] || !cleanId(input.id)) fail("CONVERSATION_EXPORT_INVALID", "请选择当前空间中的对话");
  if (["filePath", "path", "content"].some(key => Object.hasOwn(input, key))) fail("CONVERSATION_EXPORT_INVALID", "请通过保存对话框选择导出位置");
  const thread = state.companionConversations?.find(item => item.id === input.id && item.workspaceId === input.workspaceId);
  if (!thread) fail("CONVERSATION_NOT_FOUND", "对话已不存在，请刷新列表");
  if (!input.expectedUpdatedAt || thread.updatedAt !== input.expectedUpdatedAt) fail("CONVERSATION_CONFLICT", "对话已变化，请重新打开后导出");
  if (isBusy(thread.id)) fail("CONVERSATION_BUSY", "请先停止这段对话的回答，再导出");
  if (state.uiSettings?.companion?.memory?.enabled === false) fail("CONVERSATION_EXPORT_HISTORY_DISABLED", "历史保存已关闭，请开启并核对已保存的消息后导出");
  const messages = conversationMessages(state, thread.id).map(item => ({ role: item.role, content: item.content,
    createdAt: item.createdAt, status: item.status, id: item.id }));
  const snapshot = structuredClone({ thread, messages });
  return { ...snapshot, fingerprint: createHash("sha256").update(JSON.stringify(snapshot)).digest("hex") };
}

function exportFileName(title, format) {
  let name = String(title || "对话").replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, "_").replace(/[. ]+$/g, "").trim().slice(0, 70);
  if (!name) name = "对话";
  if (/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name)) name = `对话-${name}`;
  return `${name}.${format === "markdown" ? "md" : "txt"}`;
}

function formatConversationExport(snapshot, format, now = new Date().toISOString()) {
  const { thread, messages } = snapshot;
  const markdown = format === "markdown";
  const title = String(thread.title || "对话").replace(/[\r\n]+/g, " ");
  const heading = markdown ? `# ${title.replace(/[\\`*_{}\[\]<>#|]/g, "\\$&")}` : title;
  const info = [`空间：${SCOPE_NAMES[thread.workspaceId]}`, `导出时间：${now}`,
    `状态：${thread.deletedAt ? "回收站" : thread.archived ? "已归档" : "正常"}`, `消息数：${messages.length}`];
  const parts = [heading, info.join("\n"), "仅包含该主题已保存的消息，不包含未发送草稿或长期记忆。"];
  if (!messages.length) parts.push("这段对话没有已保存的消息。");
  for (const message of messages) {
    const role = message.role === "user" ? "你" : "小序";
    const stamp = message.createdAt ? ` · ${message.createdAt}` : "";
    const status = message.role === "assistant" && message.status !== "complete" ? STATUS_NAMES[message.status] || "回答未完成" : "";
    parts.push(`${markdown ? "## " : ""}${role}${stamp}${status ? `（${status}）` : ""}`, String(message.content || "（暂无内容）"));
  }
  // TXT preserves the original message text, including code and Markdown marks;
  // no HTML conversion or lossy formatting removal is applied to either format.
  return parts.join("\n\n") + "\n";
}

async function atomicWriteText(filePath, content) {
  const temporary = path.join(path.dirname(filePath), `.qiye-conversation-${randomUUID()}.tmp`);
  let handle;
  try {
    handle = await fsp.open(temporary, "wx");
    await handle.writeFile(content, "utf8");
    await handle.sync();
    await handle.close(); handle = undefined;
    await fsp.rename(temporary, filePath);
  } catch {
    fail("CONVERSATION_EXPORT_WRITE", "导出未完成，请检查保存位置及磁盘空间后重试");
  } finally {
    await handle?.close().catch(() => undefined);
    await fsp.unlink(temporary).catch(() => undefined);
  }
}

function createConversationExporter({ getState, isBusy, selectFile, writeFile = atomicWriteText, now } = {}) {
  let pending = false;
  return async (input = {}) => {
    if (pending) fail("CONVERSATION_EXPORT_BUSY", "已有导出操作，请先完成或取消保存对话框");
    pending = true;
    try {
      const initial = exportSnapshot(await getState(), input, isBusy);
      const fileName = exportFileName(initial.thread.title, input.format);
      const selected = await selectFile({ fileName, format: input.format });
      if (selected.canceled || !selected.filePath) return { cancelled: true };
      const expectedExtension = input.format === "markdown" ? ".md" : ".txt";
      if (path.extname(selected.filePath).toLowerCase() !== expectedExtension) fail("CONVERSATION_EXPORT_FORMAT", `请保存为 ${expectedExtension} 文件`);
      const current = exportSnapshot(await getState(), input, isBusy);
      if (initial.fingerprint !== current.fingerprint) fail("CONVERSATION_CONFLICT", "选择位置期间对话内容已变化，本次未导出，请重新核对");
      await writeFile(selected.filePath, formatConversationExport(initial, input.format, now?.()));
      return { cancelled: false, fileName: path.basename(selected.filePath), messageCount: initial.messages.length };
    } finally { pending = false; }
  };
}

module.exports = { exportSnapshot, exportFileName, formatConversationExport, atomicWriteText, createConversationExporter };
