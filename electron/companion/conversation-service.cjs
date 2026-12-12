const { randomUUID } = require("node:crypto");
const model = require("./conversation-model.cjs");
const { draftKey } = require("./conversation-draft-store.cjs");

async function waitForGeneration(signal, generate) {
  signal.throwIfAborted();
  let abort;
  const cancelled = new Promise((_resolve, reject) => { abort = () => reject(signal.reason); signal.addEventListener("abort", abort, { once: true }); });
  try { return await Promise.race([Promise.resolve().then(generate), cancelled]); }
  finally { signal.removeEventListener("abort", abort); }
}

class ConversationService {
  constructor({ getState, mutate, generate, notify, publicError, getDraftStore, queueDraft }) {
    Object.assign(this, { getState, mutate, generate, notify, publicError, getDraftStore, queueDraft });
    this.pending = new Map();
    this.busy = new Set();
  }

  current(state, scope, id) {
    const requested = id || state.companionRuntimeState?.activeConversations?.[scope];
    return state.companionConversations?.find(item => item.id === requested && item.workspaceId === scope && !item.deletedAt)
      || (!id ? state.companionConversations?.filter(item => item.workspaceId === scope && !item.archived && !item.deletedAt).sort(model.compareConversations)[0] : null) || null;
  }

  detail(state, scope, id) {
    const thread = id ? state.companionConversations?.find(item => item.id === id && item.workspaceId === scope) || null : this.current(state, scope);
    return { thread, messages: state.uiSettings?.companion?.memory?.enabled !== false && thread ? model.conversationMessages(state, thread.id) : [],
      readOnly: Boolean(thread?.deletedAt),
      memoryEnabled: state.uiSettings?.companion?.memory?.enabled !== false };
  }

  async list(input = {}) { return model.listConversations(await this.getState(), input); }

  async draft(action, input = {}) {
    const operation = () => this._draft(action, input);
    return this.queueDraft ? this.queueDraft(operation) : operation();
  }

  async _draft(action, input) {
    if (!["draft-get", "draft-set", "draft-move"].includes(action)) throw new Error("无效的草稿操作");
    const key = draftKey(input);
    const state = await this.getState();
    const thread = key.id ? state.companionConversations?.find(item => item.id === key.id && item.workspaceId === key.workspaceId) : null;
    if (key.id && !thread) {
      throw Object.assign(new Error("当前空间中没有这段对话"), { code: "CONVERSATION_NOT_FOUND" });
    }
    if (thread?.deletedAt && action !== "draft-get") throw Object.assign(new Error("这段对话已在回收站，原草稿已保留；请恢复后再编辑"), { code: "CONVERSATION_DELETED" });
    // Archive and history settings do not delete unsent local input. In-flight
    // saves may finish after archive; sending to an archived thread stays blocked.
    const store = this.getDraftStore?.();
    if (!store) throw new Error("本机草稿存储暂不可用");
    if (action === "draft-get") return store.get(key);
    if (action === "draft-set") return store.set({ ...input, ...key });
    return store.move({ ...input, ...key });
  }

  async manage(action, input = {}) {
    if (!["create", "update", "delete", "restore", "select"].includes(action)) throw Object.assign(new Error("无效的对话操作"), { code: "INVALID_INPUT" });
    if (["update", "delete", "restore"].includes(action) && (!model.cleanId(input.id) || !["personal", "work", "research"].includes(input.workspaceId) || !Object.hasOwn(input, "expectedUpdatedAt"))) {
      throw Object.assign(new Error("请先读取当前空间的对话版本，再进行修改"), { code: "CONVERSATION_CONFLICT" });
    }
    let thread;
    const state = await this.mutate(current => {
      if (action === "create") {
        const created = model.createConversation(current, input);
        current = created.state; thread = created.thread;
      } else if (["update", "delete", "restore"].includes(action)) {
        if (this.busy.has(input.id)) throw Object.assign(new Error("请先停止这段对话的回答，再修改、删除或恢复"), { code: "CONVERSATION_BUSY" });
        const result = model[{ update: "updateConversation", delete: "deleteConversation", restore: "restoreConversation" }[action]](current, input);
        current = result.state; thread = result.thread;
      } else {
        thread = this.detail(current, model.workspaceId(input.workspaceId), input.id).thread;
        if (!thread) throw new Error("对话不存在，请刷新列表");
      }
      if (thread.deletedAt) {
        if (action !== "delete") return current; // Viewing trash never replaces the active live conversation.
        const activeConversations = { ...current.companionRuntimeState?.activeConversations };
        if (activeConversations[thread.workspaceId] === thread.id) delete activeConversations[thread.workspaceId];
        return { ...current, companionRuntimeState: { ...current.companionRuntimeState, activeConversations } };
      }
      return { ...current, companionRuntimeState: { ...current.companionRuntimeState,
        activeConversations: { ...current.companionRuntimeState?.activeConversations, [thread.workspaceId]: thread.id } } };
    });
    this.notify?.(thread);
    return this.detail(state, thread.workspaceId, thread.id);
  }

  cancel(ownerId, requestId) {
    const request = this.pending.get(`${ownerId}:${requestId}`);
    if (!request) return false;
    request.controller.abort();
    return true;
  }

  cancelOwner(ownerId) { for (const value of this.pending.values()) if (value.ownerId === ownerId) value.controller.abort(); }
  cancelAll() { for (const value of this.pending.values()) value.controller.abort(); }

  async run(owner, input = {}, context) {
    const requestId = model.cleanId(input.requestId) || randomUUID();
    const key = `${owner.id}:${requestId}`;
    if (this.pending.has(key) || [...this.pending.values()].some(item => item.ownerId === owner.id)) {
      return { ok: false, error: { code: "AI_BUSY", message: "请先停止当前回答" } };
    }
    const controller = new AbortController();
    this.pending.set(key, { controller, ownerId: owner.id });
    let turn;
    let partial = "";
    let timer;
    let acquired = false;
    let storeMessages = false;
    const scope = model.workspaceId(input.workspaceId);
    const emit = () => {
      clearTimeout(timer); timer = null;
      if (!turn || controller.signal.aborted) return;
      owner.send({ requestId, conversationId: turn.thread.id, workspaceId: scope, assistantId: turn.assistant.id, text: partial });
    };
    const onDelta = delta => {
      if (controller.signal.aborted) return;
      partial = (partial + delta).slice(0, 64000);
      if (!timer) timer = setTimeout(emit, 40);
    };
    try {
      await this.mutate(state => {
        controller.signal.throwIfAborted();
        let thread = this.current(state, scope, input.conversationId);
        if (!thread && input.conversationId && state.companionConversations?.some(item => item.id === input.conversationId && item.workspaceId === scope && item.deletedAt)) {
          throw Object.assign(new Error("这段对话已在回收站，请先恢复后再继续提问"), { code: "CONVERSATION_DELETED" });
        }
        if (!thread && input.conversationId) throw new Error("当前空间中没有这段对话");
        if (!thread) { const created = model.createConversation(state, { workspaceId: scope }); state = created.state; thread = created.thread; }
        if (this.busy.has(thread.id)) throw new Error("这段对话正在其他窗口生成回答，请稍后重试");
        this.busy.add(thread.id); acquired = true;
        // Keep the acquired thread even if turn validation fails, for lock cleanup.
        turn = { thread };
        turn = model.beginConversationTurn(state, { ...input, workspaceId: scope, conversationId: thread.id });
        storeMessages = state.uiSettings?.companion?.memory?.enabled !== false;
        return { ...(storeMessages ? turn.state : state), companionRuntimeState: { ...state.companionRuntimeState,
          activeConversations: { ...state.companionRuntimeState?.activeConversations, [scope]: thread.id } } };
      });
      emit();
      const result = await waitForGeneration(controller.signal, () => this.generate(key, turn.question, context, { signal: controller.signal, onDelta, history: storeMessages ? turn.history : [],
        workspaceId: scope, conversationId: turn.thread.id, action: turn.assistant.action, allowPageSummary: Boolean(context), persist: false }));
      controller.signal.throwIfAborted();
      partial = result.answer;
      emit();
      const state = storeMessages ? await this.mutate(current => {
        controller.signal.throwIfAborted();
        return current.uiSettings?.companion?.memory?.enabled === false ? current : model.finishConversationTurn(current, turn.assistant.id, { content: partial, status: "complete" });
      }) : await this.getState();
      this.notify?.(turn.thread);
      return { ok: true, value: { ...result, ...this.detail(state, scope, turn.thread.id), answer: partial, requestId, assistantId: turn.assistant.id } };
    } catch (error) {
      const cancelled = controller.signal.aborted || ["CANCELLED", "USER_CANCELLED"].includes(error?.code);
      const publicFailure = cancelled ? { code: "CANCELLED", message: "已停止生成" } : this.publicError(error);
      let state = await this.getState();
      if (storeMessages && turn?.assistant) state = await this.mutate(current => current.uiSettings?.companion?.memory?.enabled === false ? current : model.finishConversationTurn(current, turn.assistant.id,
        { content: partial, status: cancelled ? "cancelled" : "error", errorCode: publicFailure.code }));
      if (turn?.thread) this.notify?.(turn.thread);
      return { ok: false, error: publicFailure, value: { ...this.detail(state, scope, turn?.thread?.id), answer: partial, requestId, assistantId: turn?.assistant?.id } };
    } finally {
      clearTimeout(timer);
      if (acquired) this.busy.delete(turn.thread.id);
      this.pending.delete(key);
    }
  }
}

module.exports = { ConversationService };
