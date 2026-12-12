(function (host) {
  function conversationControls(thread, state = {}) {
    const deleted = Boolean(thread?.deletedAt), archived = thread?.archived === true;
    const locked = Boolean(state.pending || state.creating || state.sending || state.draftLoading || state.managing);
    const readOnly = deleted || archived || Boolean(state.trash && !thread);
    return { deleted, archived, locked, readOnly, canManage: Boolean(thread) && !deleted && !locked,
      canRestore: deleted && !locked, canExport: Boolean(thread) && !locked && state.memoryEnabled !== false,
      canType: !readOnly && !state.creating && !state.draftLoading && !state.managing && state.draftLoaded === true,
      canSend: !readOnly && !locked && state.draftLoaded === true };
  }
  function conversationListMeta(item) {
    return `${item.pinned ? "置顶 · " : ""}${item.messageCount} 条消息${item.deletedAt ? " · 回收站" : item.archived ? " · 已归档" : ""}`;
  }
  function createConversationListReader(query, changed = () => {}) {
    let serial = 0, committed = null, pending = null, failure = null;
    const snapshot = () => ({ committed, pending, failure });
    const emit = () => changed(snapshot());
    const normalize = input => ({ workspaceId: input.workspaceId, query: String(input.query || "").trim(), archived: input.archived, trash: input.trash === true });
    const limitFor = filters => committed?.key === JSON.stringify(filters) ? committed.limit : 50;
    async function request(filters, limit, force = false) {
      const key = JSON.stringify(filters);
      if (!force && pending?.key === key && pending.limit === limit && !pending.scheduled) return;
      const next = { filters: { ...filters }, key, limit }, sequence = ++serial;
      pending = next; failure = null; emit();
      try {
        const result = await query({ ...filters, limit });
        if (sequence !== serial) return;
        committed = { ...result, ...next }; pending = null; emit();
      } catch (error) {
        if (sequence !== serial) return;
        pending = null; failure = { error, request: next }; emit();
      }
    }
    return { snapshot,
      stage(input) {
        const filters = normalize(input);
        ++serial; pending = { filters, key: JSON.stringify(filters), limit: limitFor(filters), scheduled: true }; failure = null; emit();
      },
      load(input, { force = false } = {}) {
        const filters = normalize(input);
        return request(filters, limitFor(filters), force);
      },
      more() {
        if (pending || failure || !committed || committed.items.length >= committed.total || committed.limit >= 10000) return;
        return request(committed.filters, Math.min(10000, committed.limit + 50));
      },
      retry() { if (!pending && failure) return request(failure.request.filters, failure.request.limit); },
    };
  }
  async function cancelConversationRequest(request, cancel, isCurrent, changed = () => {}) {
    if (!request || request.stopping) return;
    request.stopping = true; changed();
    try {
      const result = await cancel(request.id);
      if (result?.ok === false) throw new Error(result.error?.message || "停止请求未完成");
    } catch (error) {
      if (!isCurrent(request)) return;
      request.stopping = false; changed();
      throw error;
    }
  }
  function historyFilters(input = {}) {
    return Object.fromEntries(["query", "website", "workspaceId", "from", "to"].map(key => [key, String(input[key] || "").trim()]));
  }
  function createHistoryPager(query, changed = () => {}) {
    let serial = 0, committed = null, pending = null, failure = null;
    const snapshot = () => ({ committed, pending, failure });
    const emit = () => changed(snapshot());
    async function load(filters, offset = 0) {
      const request = { ...historyFilters(filters), offset: Math.max(0, offset), limit: 50 };
      if (pending && JSON.stringify(pending) === JSON.stringify(request)) return;
      const sequence = ++serial; pending = request; failure = null; emit();
      try {
        let result = await query({ ...request });
        if (sequence !== serial) return;
        // History can shrink while this page is closed; move to the last valid
        // page instead of showing an impossible range such as 101–100 / 3.
        const lastOffset = Math.max(0, Math.ceil(result.total / request.limit) - 1) * request.limit;
        if (request.offset > lastOffset) {
          request.offset = lastOffset; result = await query({ ...request });
          if (sequence !== serial) return;
        }
        committed = { ...result, request }; pending = null; emit();
      } catch (error) {
        if (sequence !== serial) return;
        pending = null; failure = { error, request }; emit();
      }
    }
    return { load, snapshot,
      move(direction) {
        if (pending || !committed) return;
        const offset = committed.request.offset + direction * 50;
        if (offset < 0 || offset >= committed.total) return;
        return load(committed.request, offset);
      },
      retry() { if (!pending && failure) return load(failure.request, failure.request.offset); },
      reload() { return load(committed?.request || {}, committed?.request.offset || 0); },
    };
  }
  if (typeof module === "object" && module.exports) module.exports = { conversationControls, conversationListMeta, createConversationListReader, cancelConversationRequest, historyFilters, createHistoryPager };
  if (!host.document) return;
  const api = window.siteNest;
  const byId = id => document.getElementById(id);
  if (!byId("conversationPage")) return;
  const scopeNames = { personal: "个人", work: "工作", research: "研究" };
  let scope = "personal";
  let thread = null;
  let detail = { messages: [], memoryEnabled: true };
  let pending = null;
  let detailSequence = 0;
  let activeRoute = "";
  let queuedActivation = null;
  let creating = false;
  let sending = false;
  let managing = false;
  let draftLoading = false;
  let composerContext = null;
  let draftVersion = 0;
  let draftEpoch = 0;
  const drafts = new Map();
  const pendingNewThreads = new Map();
  const readingPositions = new Map();
  let renderedReadingKey = "";
  const answerSources = new WeakMap();
  const copyResetTimers = new WeakMap();
  const copyFeedbackTokens = new WeakMap();
  let copyPending = false;
  let streamRenderTimer;
  const run = fn => Promise.resolve().then(fn).catch(error => {
    byId("conversationStatus").textContent = error?.message || "操作失败，请重试";
    showToast("操作未完成", error?.message || "请重试", "error");
  });
  const element = (tag, text, className = "") => { const node = document.createElement(tag); node.textContent = text; if (className) node.className = className; return node; };
  const draftKey = context => `${context.workspaceId}:${context.id || "new"}`;
  const currentDraft = () => composerContext ? drafts.get(draftKey(composerContext)) : null;
  const isTrashView = () => byId("conversationTrash").checked;
  const statusLabels = { cancelled: "已停止", error: "生成失败", interrupted: "上次回答未完成" };
  const readingPreferenceKey = "qiye.conversation-reading.v1";
  let readingPreference = { collapsed: false, fontSize: 14 };
  try {
    const saved = JSON.parse(localStorage.getItem(readingPreferenceKey) || "null");
    readingPreference = { collapsed: saved?.collapsed === true, fontSize: [14, 16, 18].includes(saved?.fontSize) ? saved.fontSize : 14 };
  } catch { /* Invalid local presentation preferences fall back to readable defaults. */ }
  let readingFocus = false;
  let findMatches = [];
  let findIndex = -1;
  let findQuery = "";
  let findTimer;
  let findLimitReached = false;
  const findCache = new WeakMap();

  function applyReadingPreferences(save = false) {
    const position = rememberReading();
    const page = byId("conversationPage");
    page.classList.toggle("is-list-collapsed", readingPreference.collapsed);
    page.classList.toggle("is-reading-focus", readingFocus);
    page.style.setProperty("--conversation-font-size", `${readingPreference.fontSize}px`);
    byId("conversationFontSize").value = String(readingPreference.fontSize);
    const expanded = !readingPreference.collapsed && !readingFocus;
    byId("toggleConversationThreads").setAttribute("aria-expanded", String(expanded));
    byId("toggleConversationThreads").textContent = expanded ? "收起列表" : "展开列表";
    byId("toggleConversationFocus").setAttribute("aria-pressed", String(readingFocus));
    byId("toggleConversationFocus").textContent = readingFocus ? "退出专注" : "专注阅读";
    restoreReading(position);
    if (save) {
      try { localStorage.setItem(readingPreferenceKey, JSON.stringify(readingPreference)); }
      catch { showToast("阅读设置已应用", "本机偏好保存失败，重启后可能恢复默认。", "error"); }
    }
  }

  function updateFindPresentation() {
    CSS.highlights.set("qiye-conversation-search", new Highlight(...findMatches.map(item => item.range)));
    CSS.highlights.set("qiye-conversation-current", new Highlight(...(findMatches[findIndex] ? [findMatches[findIndex].range] : [])));
    const query = byId("conversationFindInput").value.trim();
    byId("conversationFindCount").textContent = !query ? "" : !findMatches.length ? "无匹配" : `${findIndex + 1} / ${findMatches.length}${findLimitReached ? "+" : ""}`;
    byId("conversationFindCount").title = findLimitReached ? "已显示前 2000 处匹配，请缩小关键词范围。" : "";
    byId("conversationFindPrevious").disabled = !findMatches.length;
    byId("conversationFindNext").disabled = !findMatches.length;
  }

  function messageMatches(article, query) {
    const content = article.querySelector(".library-message-content");
    const revision = article.dataset.renderRevision || "0";
    const cached = findCache.get(content);
    if (cached?.query === query && cached.revision === revision) return cached.matches;
    const pieces = [];
    let text = "";
    let previousBlock;
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.parentElement.closest("button, .qiye-markdown-code-heading") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const block = node.parentElement.closest("p, li, pre, blockquote, h3, h4, h5, h6, th, td") || content;
      if (previousBlock && block !== previousBlock) text += "\n";
      previousBlock = block;
      pieces.push({ node, start: text.length, end: text.length + node.textContent.length });
      text += node.textContent;
    }
    const matches = [];
    // Literal Unicode matching keeps original offsets (lowercasing can change
    // string length), including a match spanning Markdown inline elements.
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
    let firstPiece = 0;
    for (const match of text.matchAll(pattern)) {
      if (matches.length >= 2000) break;
      const start = match.index; const end = start + match[0].length;
      while (firstPiece < pieces.length && pieces[firstPiece].end <= start) firstPiece++;
      const first = pieces[firstPiece];
      let lastPiece = firstPiece;
      while (lastPiece < pieces.length && pieces[lastPiece].end < end) lastPiece++;
      const last = pieces[lastPiece];
      if (!first || !last) continue;
      const range = document.createRange();
      range.setStart(first.node, Math.max(0, start - first.start)); range.setEnd(last.node, end - last.start);
      matches.push({ range, messageId: article.dataset.messageId, occurrence: matches.length });
    }
    findCache.set(content, { query, revision, matches });
    return matches;
  }

  function refreshFind() {
    const query = byId("conversationFindInput").value.trim();
    const active = findQuery === query ? findMatches[findIndex] : null;
    findQuery = query;
    findMatches = []; findLimitReached = false;
    if (!byId("conversationFindForm").hidden && query) {
      for (const article of byId("conversationMessages").querySelectorAll(".library-message")) {
        const matches = messageMatches(article, query);
        const remaining = 2000 - findMatches.length;
        findMatches.push(...matches.slice(0, remaining));
        if (findMatches.length >= 2000) { findLimitReached = true; break; }
      }
    }
    const prior = active ? findMatches.findIndex(item => item.messageId === active.messageId && item.occurrence === active.occurrence) : -1;
    findIndex = prior >= 0 ? prior : findMatches.length ? 0 : -1;
    updateFindPresentation();
  }

  function revealFindMatch() {
    const match = findMatches[findIndex];
    updateFindPresentation();
    if (!match) return;
    const list = byId("conversationMessages");
    const rect = [...match.range.getClientRects()].find(item => item.width > 0) || match.range.getBoundingClientRect();
    list.scrollTop += rect.top - list.getBoundingClientRect().top - 54;
    const parent = match.range.startContainer.parentElement;
    const horizontal = parent.closest("pre, .qiye-markdown-table-scroll");
    if (horizontal) {
      const bounds = horizontal.getBoundingClientRect();
      if (rect.left < bounds.left || rect.right > bounds.right) horizontal.scrollLeft += rect.left - bounds.left - 18;
    }
    rememberReading(); updateJumpLatest();
  }

  function closeFind(focus = false) {
    clearTimeout(findTimer);
    byId("conversationFindForm").hidden = true;
    byId("toggleConversationFind").setAttribute("aria-expanded", "false");
    byId("conversationMessages").querySelectorAll("[data-search-target]").forEach(item => { delete item.dataset.searchTarget; });
    findMatches = []; findIndex = -1; findQuery = "";
    CSS.highlights.delete("qiye-conversation-search"); CSS.highlights.delete("qiye-conversation-current");
    if (focus) byId("toggleConversationFind").focus({ preventScroll: true });
  }

  function openFind(query, messageId = "", focus = true) {
    byId("conversationFindForm").hidden = false;
    byId("toggleConversationFind").setAttribute("aria-expanded", "true");
    if (query !== undefined) byId("conversationFindInput").value = String(query).slice(0, 200);
    refreshFind();
    const target = findMatches.findIndex(item => item.messageId === messageId);
    const targetArticle = messageId ? [...byId("conversationMessages").querySelectorAll(".library-message")].find(item => item.dataset.messageId === messageId) : null;
    if (target >= 0) findIndex = target;
    if (targetArticle && target < 0) {
      // A search in raw Markdown may match hidden syntax or a link URL. Keep
      // the requested message as the target even if another answer happens to
      // contain the same words in its visible text.
      targetArticle.dataset.searchTarget = "true";
      findIndex = -1; updateFindPresentation();
      const list = byId("conversationMessages"); list.scrollTop += targetArticle.getBoundingClientRect().top - list.getBoundingClientRect().top - 16;
      byId("conversationFindCount").textContent = "已定位原文匹配";
      rememberReading(); updateJumpLatest();
    } else if (findMatches.length) revealFindMatch();
    else if (query && thread?.title.toLocaleLowerCase("zh-CN").includes(query.toLocaleLowerCase("zh-CN"))) byId("conversationFindCount").textContent = "标题匹配";
    if (focus) { byId("conversationFindInput").focus({ preventScroll: true }); byId("conversationFindInput").select(); }
  }

  function updateDraftStatus() {
    const entry = currentDraft();
    const status = byId("conversationDraftStatus");
    const retry = byId("retryConversationDraft");
    const failed = Boolean(entry?.error);
    status.dataset.state = failed ? "error" : "saved";
    status.textContent = draftLoading ? "正在读取本机草稿…" : thread?.deletedAt ? "回收站只读 · 原草稿保留，恢复后可继续编辑" : failed ? entry.error : entry?.saving ? "正在保存草稿…" : entry?.text ? "草稿已保存 · 仅在本机" : "草稿仅保存在本机";
    retry.hidden = !failed || Boolean(thread?.deletedAt);
    retry.disabled = draftLoading || Boolean(entry?.saving) || creating || sending || managing;
    const newDraft = drafts.get(draftKey({ workspaceId: scope }));
    byId("restoreNewConversationDraft").hidden = isTrashView() || !thread || !newDraft?.loaded || !newDraft.text;
    byId("restoreNewConversationDraft").disabled = Boolean(pending) || creating || sending || draftLoading || managing;
  }

  function applyDraftSnapshot(entry, snapshot) {
    entry.text = snapshot.text;
    entry.savedText = snapshot.text;
    entry.revision = snapshot.revision;
    entry.loaded = true;
    entry.error = "";
    entry.conflict = false;
  }

  async function getDraft(context, retry = false) {
    const key = draftKey(context);
    let entry = drafts.get(key);
    if (!entry) {
      entry = { context, text: "", savedText: "", revision: 0, version: ++draftVersion, epoch: draftEpoch, loaded: false, error: "", conflict: false, saving: null, loading: null };
      drafts.set(key, entry);
    }
    if (entry.loaded && !retry) return entry;
    if (entry.loading) return entry.loading;
    entry.loading = (async () => {
      try {
        const snapshot = await api.conversations({ action: "draft-get", ...context });
        if (entry.epoch === draftEpoch) applyDraftSnapshot(entry, snapshot);
      } catch { entry.error = "草稿读取失败，请重试。"; }
      finally { entry.loading = null; updateDraftStatus(); }
      return entry;
    })();
    return entry.loading;
  }

  function saveDraft(entry) {
    if (!entry || !entry.loaded || entry.conflict || entry.epoch !== draftEpoch) return Promise.resolve(entry);
    if (entry.saving) return entry.saving;
    if (!entry.error && entry.text === entry.savedText) return Promise.resolve(entry);
    entry.error = "";
    entry.saving = (async () => {
      try {
        do {
          const text = entry.text;
          const result = await api.conversations({ action: "draft-set", ...entry.context, text, expectedRevision: entry.revision });
          if (entry.epoch !== draftEpoch) break;
          entry.revision = result.revision;
          entry.savedText = result.text;
          if (!result.applied) {
            entry.conflict = true;
            entry.error = "草稿已有更新，当前输入保留；可重试保存。";
            break;
          }
        } while (entry.text !== entry.savedText);
      } catch { entry.error = "草稿保存失败，当前输入保留。"; }
      finally { entry.saving = null; updateDraftStatus(); }
      return entry;
    })();
    updateDraftStatus();
    return entry.saving;
  }

  function rememberDraft() {
    const entry = currentDraft();
    if (!entry?.loaded || draftLoading || thread?.deletedAt) return entry;
    const text = byId("conversationInput").value;
    // During generation the emptied composer is only a display state. Keep the
    // submitted draft durable until success; real input events replace it.
    if (pending && pending.draftEntry === entry && pending.draftVersion === entry.version && text === "") return entry;
    if (entry.text !== text) {
      entry.text = text;
      entry.version = ++draftVersion;
      void saveDraft(entry);
    }
    return entry;
  }

  function editDraft() {
    const entry = currentDraft();
    if (!entry?.loaded || draftLoading || thread?.deletedAt || managing) return;
    entry.text = byId("conversationInput").value;
    entry.version = ++draftVersion;
    void saveDraft(entry);
  }

  async function flushDraft(entry) {
    await saveDraft(entry);
    if (!entry?.loaded || entry.epoch !== draftEpoch || entry.error || entry.conflict) throw new Error(entry?.error || "请等待草稿读取完成。");
    return entry;
  }

  async function finishSubmittedDraft(request, success) {
    const entry = request.draftEntry;
    if (!entry || entry.epoch !== draftEpoch || entry.version !== request.draftVersion) return;
    if (success) {
      entry.saving = (async () => {
        try {
          const result = await api.conversations({ action: "draft-set", ...entry.context, text: "", expectedRevision: request.draftRevision });
          if (entry.epoch !== draftEpoch) return entry;
          entry.revision = result.revision;
          entry.savedText = result.text;
          if (result.applied) {
            if (entry.version === request.draftVersion) applyDraftSnapshot(entry, result);
          } else {
            entry.error = "草稿已有更新，当前输入保留；可重试保存。"; entry.conflict = true;
          }
        } catch { entry.error = "已发送，但草稿清理失败；原草稿已保留。"; }
        finally { entry.saving = null; updateDraftStatus(); }
        return entry;
      })();
      await entry.saving;
      // A new input arriving during the conditional clear is saved afterwards,
      // against the returned revision, instead of racing that clear.
      if (entry.epoch !== draftEpoch) return;
      if (entry.version !== request.draftVersion && !entry.conflict && !entry.error) await saveDraft(entry);
      if (entry.error && entry.version === request.draftVersion && composerContext && draftKey(composerContext) === draftKey(entry.context)) {
        byId("conversationInput").value = entry.text;
      }
    } else if (composerContext && draftKey(composerContext) === draftKey(entry.context)) {
      byId("conversationInput").value = entry.text;
    }
    updateDraftStatus();
  }

  async function resumeAfterDraftClear(request) {
    if (request.epoch === draftEpoch) return false;
    if (pending === request) pending = null;
    const next = queuedActivation || { route: "conversations", options: { workspaceId: scope, force: true } };
    queuedActivation = null;
    await activate(next.route, { ...next.options, force: true });
    return true;
  }

  const readingKey = () => `${scope}:${thread?.id || "new"}`;
  const messageListVisible = () => byId("conversationMessages").clientHeight > 0;

  function updateJumpLatest() {
    const list = byId("conversationMessages");
    const away = messageListVisible() && list.scrollHeight - list.scrollTop - list.clientHeight > 48;
    byId("conversationJumpLatest").hidden = !away;
  }

  function rememberReading() {
    if (!renderedReadingKey || !messageListVisible()) return readingPositions.get(renderedReadingKey);
    const list = byId("conversationMessages");
    const top = list.getBoundingClientRect().top;
    const anchor = [...list.querySelectorAll(".library-message[data-message-id]")].find(item => item.getBoundingClientRect().bottom > top + 1);
    const position = {
      top: list.scrollTop,
      following: list.scrollHeight - list.scrollTop - list.clientHeight <= 48,
      anchor: anchor?.dataset.messageId,
      offset: anchor ? anchor.getBoundingClientRect().top - top : 0,
    };
    readingPositions.set(renderedReadingKey, position);
    return position;
  }

  function restoreReading(position) {
    if (!messageListVisible()) {
      if (renderedReadingKey && position) readingPositions.set(renderedReadingKey, position);
      return;
    }
    const list = byId("conversationMessages");
    if (!position || position.following) list.scrollTop = list.scrollHeight;
    else {
      const anchor = [...list.querySelectorAll(".library-message[data-message-id]")].find(item => item.dataset.messageId === position.anchor);
      list.scrollTop = anchor ? list.scrollTop + anchor.getBoundingClientRect().top - list.getBoundingClientRect().top - position.offset : position.top;
    }
    rememberReading();
    updateJumpLatest();
  }

  async function copyMessageText(text, button) {
    const article = button.closest(".library-message");
    const copyScope = article || button;
    if (copyPending) return;
    copyPending = true;
    const feedbackToken = {};
    copyFeedbackTokens.set(copyScope, feedbackToken);
    const originalLabel = button.dataset.copyLabel || button.textContent;
    button.dataset.copyLabel = originalLabel;
    const status = article?.querySelector(".library-copy-status");
    clearTimeout(copyResetTimers.get(button));
    button.disabled = true;
    document.querySelectorAll(".library-message [data-copy-answer], .library-message [data-copy-code]").forEach(control => { control.disabled = true; });
    try {
      await navigator.clipboard.writeText(String(text));
      button.textContent = "已复制";
      if (status) status.textContent = originalLabel === "复制代码" ? "代码已复制" : "回答原文已复制";
      if (!button.isConnected) showToast("已复制", originalLabel === "复制代码" ? "代码已复制" : "回答原文已复制");
    } catch {
      button.textContent = "复制失败，重试";
      if (status) status.textContent = "复制失败，请重试。";
      if (!button.isConnected) showToast("复制失败", "请再次点击复制按钮。", "error");
    } finally {
      copyPending = false;
      button.disabled = false;
      document.querySelectorAll(".library-message--assistant").forEach(updateCopyAvailability);
      copyResetTimers.set(button, setTimeout(() => {
        button.textContent = originalLabel;
        if (status && copyFeedbackTokens.get(copyScope) === feedbackToken) status.textContent = "";
        copyResetTimers.delete(button);
      }, 1800));
    }
  }

  function updateCopyAvailability(article) {
    const busy = copyPending;
    article.querySelectorAll("[data-copy-code]").forEach(button => { button.disabled = busy; });
    const copy = article.querySelector("[data-copy-answer]");
    if (copy) copy.disabled = busy || !answerSources.get(article);
  }

  function renderAnswer(article, source, placeholder = "正在连接 AI…") {
    const content = article.querySelector(".library-message-content");
    const scrollPositions = [...content.querySelectorAll("pre, .qiye-markdown-table-scroll")].map(node => node.scrollLeft);
    window.QiyeMarkdown.render(content, source || placeholder, {
      onCopy: copyMessageText,
      onLink: url => run(() => api.openExternal(url)),
    });
    [...content.querySelectorAll("pre, .qiye-markdown-table-scroll")].forEach((node, index) => { node.scrollLeft = scrollPositions[index] || 0; });
    answerSources.set(article, source);
    article.dataset.renderRevision = String(Number(article.dataset.renderRevision || 0) + 1);
    updateCopyAvailability(article);
  }

  function messageBubble(role, content, streaming = false) {
    const article = element("article", "", `library-message library-message--${role}`);
    article.setAttribute("aria-label", role === "user" ? "你" : "小序");
    article.append(element("div", role === "user" ? content : "", "library-message-content"));
    if (role === "assistant") {
      const toolbar = element("div", "", "library-message-toolbar");
      const copy = element("button", "复制回答", "library-copy-answer");
      copy.type = "button"; copy.dataset.copyAnswer = "";
      copy.title = "复制回答原文（含 Markdown 格式）";
      copy.addEventListener("click", () => void copyMessageText(answerSources.get(article) || "", copy));
      const status = element("span", "", "library-copy-status");
      status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
      toolbar.append(copy, status); article.append(toolbar);
      renderAnswer(article, content, streaming ? "正在连接 AI…" : "尚未收到回答");
    }
    return article;
  }

  function updateControls() {
    const state = conversationControls(thread, { pending, creating, sending, draftLoading, managing, trash: isTrashView(), draftLoaded: currentDraft()?.loaded, memoryEnabled: detail.memoryEnabled });
    const { archived, deleted } = state;
    byId("conversationTitle").textContent = thread?.title || (isTrashView() ? "对话回收站" : "选择或新建一段对话");
    byId("conversationMeta").textContent = `${scopeNames[scope]}空间${deleted ? " · 回收站（只读）" : archived ? " · 已归档" : ""}${thread?.pinned ? " · 已置顶" : ""}${detail.memoryEnabled === false ? " · 历史保存已关闭" : ""}`;
    for (const id of ["newConversation", "conversationWorkspace", "conversationTrash", "conversationSearch"]) byId(id).disabled = state.locked;
    byId("conversationArchived").disabled = state.locked || isTrashView();
    for (const id of ["renameConversation", "archiveConversation", "pinConversation", "deleteConversation"]) { byId(id).disabled = !state.canManage; byId(id).hidden = deleted; }
    byId("pinConversation").textContent = thread?.pinned ? "取消置顶" : "置顶";
    byId("pinConversation").setAttribute("aria-pressed", String(thread?.pinned === true));
    byId("restoreConversation").hidden = !deleted; byId("restoreConversation").disabled = !state.canRestore;
    byId("conversationMoreActions").disabled = !thread || state.locked;
    for (const id of ["exportConversationMarkdown", "exportConversationText"]) byId(id).disabled = !state.canExport;
    for (const id of ["pinConversation", "deleteConversation", "restoreConversation", "conversationMoreActions", "exportConversationMarkdown", "exportConversationText"]) byId(id).title = pending ? "请先停止生成，再管理或导出这段对话" : !thread ? "请先选择对话" : "";
    if (detail.memoryEnabled === false) for (const id of ["exportConversationMarkdown", "exportConversationText"]) byId(id).title = "历史保存已关闭，请先开启并核对已保存的消息，再导出";
    if (deleted) byId("conversationRenameForm").hidden = true;
    if (state.locked) closeActionMenu();
    byId("archiveConversation").textContent = archived ? "恢复对话" : "归档";
    byId("archiveConversation").title = pending ? "请先停止生成" : !thread ? "请先选择对话" : archived ? "恢复后可以继续提问" : "归档后仍可搜索和恢复";
    byId("conversationInput").disabled = !state.canType;
    byId("sendConversation").disabled = !state.canSend;
    byId("stopConversation").hidden = !pending;
    byId("stopConversation").disabled = pending?.stopping === true;
    byId("stopConversation").textContent = pending?.stopping ? "正在停止…" : "停止生成";
    updateDraftStatus();
  }

  let renderedConversationList = null;
  function renderConversationList({ committed: result, pending: loading, failure }) {
    const list = byId("conversationList"), status = byId("conversationListStatus");
    list.inert = Boolean(loading || failure); list.setAttribute("aria-busy", String(Boolean(loading)));
    list.dataset.retained = String(Boolean(result && (loading || failure)));
    const retry = byId("retryConversationList"); retry.hidden = !failure; retry.disabled = Boolean(loading);
    const more = byId("moreConversations");
    more.hidden = !result || result.total <= result.items.length;
    more.disabled = Boolean(loading || failure) || result?.limit >= 10000;
    more.textContent = loading && result?.key === loading.key && loading.limit > result.limit ? "正在加载…" : "加载更多";
    status.dataset.state = failure ? "error" : loading ? "loading" : "ready";
    status.textContent = failure ? window.QiyeErrorFeedback.describe(failure.error, { fallback: "对话列表读取失败", retained: result ? "下方保留的是上次列表" : "", nextStep: "点击重试读取" })
      : loading?.scheduled ? result ? "输入完成后搜索，暂时保留上次列表…" : "输入完成后搜索…"
        : loading ? result ? "正在读取，暂时保留上次列表…" : "正在读取对话列表…"
        : result ? `${result.filters.trash ? "回收站" : result.filters.archived ? "已归档" : "正在使用"} · ${result.total} 段对话${result.total > result.items.length ? ` · 已显示 ${result.items.length} 段` : ""}` : "";
    if (!result || renderedConversationList === result) {
      for (const button of list.querySelectorAll("[data-conversation-id]")) {
        const selected = thread?.id === button.dataset.conversationId;
        button.classList.toggle("is-selected", selected); button.setAttribute("aria-pressed", String(selected));
      }
      return;
    }
    renderedConversationList = result; list.replaceChildren();
    if (!result.items.length) list.append(element("p", result.filters.trash ? "回收站中没有匹配的对话。" : "还没有匹配的对话", "library-empty"));
    for (const item of result.items) {
      const button = element("button", "", `library-thread${thread?.id === item.id ? " is-selected" : ""}`);
      button.type = "button"; button.dataset.conversationId = item.id; button.setAttribute("aria-pressed", String(thread?.id === item.id));
      button.dataset.pinned = String(item.pinned === true); button.dataset.deleted = String(Boolean(item.deletedAt));
      button.append(element("strong", item.title), element("span", item.excerpt || "尚未开始对话"), element("small", conversationListMeta(item)));
      button.addEventListener("click", () => { if (!list.inert) void run(() => selectThread(item.id, { query: result.filters.query, messageId: item.matchMessageId })); });
      list.append(button);
    }
  }
  const conversationListReader = createConversationListReader(async ({ limit, ...input }) => {
    const pages = await Promise.all(Array.from({ length: Math.ceil(limit / 100) }, (_, page) => api.conversations({ ...input, action: "list", offset: page * 100, limit: Math.min(100, limit - page * 100) })));
    return { total: pages[0].total, items: pages.flatMap(page => page.items) };
  }, renderConversationList);
  const readConversationFilters = () => ({ workspaceId: scope, query: byId("conversationSearch").value, archived: isTrashView() ? "all" : byId("conversationArchived").checked, trash: isTrashView() });
  function refreshList(options) { return conversationListReader.load(readConversationFilters(), options); }

  function renderMessages(options = {}) {
    clearTimeout(streamRenderTimer); streamRenderTimer = undefined;
    const nextKey = readingKey();
    if (renderedReadingKey === nextKey) rememberReading();
    const position = options.follow ? { following: true } : readingPositions.get(nextKey);
    renderedReadingKey = nextKey;
    const list = byId("conversationMessages"); list.replaceChildren();
    if (!detail.messages.length) list.append(element("p", thread?.deletedAt ? "此主题暂无保存的消息；可恢复对话继续使用。" : isTrashView() ? "选择回收站中的主题查看消息、恢复或导出。" : !composerContext ? "请选择一段对话，或点“新建对话”开始。" : "可以从一个问题开始。对话只使用当前主题中的历史。", "library-empty"));
    for (const message of detail.messages) {
      if (pending?.retryId === message.id) continue;
      const article = messageBubble(message.role, message.content || "");
      article.dataset.messageId = message.id;
      if (message.role === "assistant" && message.status !== "complete") {
        const actions = element("div", "", "library-message-actions");
        actions.append(element("span", statusLabels[message.status] || "未完成"));
        if (!thread?.archived && !thread?.deletedAt && message.action !== "summarize") {
          const retry = element("button", "重试这一轮", "secondary-button compact-button"); retry.type = "button";
          retry.disabled = Boolean(pending) || managing; retry.dataset.retryMessageId = message.id;
          retry.addEventListener("click", () => run(() => sendQuestion("", message.id)));
          actions.append(retry);
        } else if (message.action === "summarize") actions.append(element("span", "请回到原网页重新总结"));
        article.append(actions);
      }
      list.append(article);
    }
    if (pending && pending.epoch === draftEpoch) {
      if (!pending.retryId) {
        const question = messageBubble("user", pending.question); question.dataset.messageId = `${pending.id}:user`; list.append(question);
      }
      const answer = messageBubble("assistant", pending.text, true); answer.id = "streamingConversationAnswer"; answer.dataset.messageId = `${pending.id}:assistant`; list.append(answer);
    }
    refreshFind();
    restoreReading(position);
  }

  async function selectThread(id, options = {}) {
    if (pending) { byId("conversationStatus").textContent = "请先停止当前回答，再切换对话。"; return; }
    if (creating || sending || managing) return;
    closeActionMenu();
    if (options.rememberDraft !== false) rememberDraft();
    rememberReading();
    const sequence = ++detailSequence;
    draftLoading = true; updateControls();
    try {
      const selectedScope = options.workspaceId || scope;
      const result = await api.conversations({ action: id ? "select" : "detail", id, workspaceId: selectedScope });
      if (sequence !== detailSequence) return;
      const context = { workspaceId: selectedScope, id: result.thread?.id };
      const entry = await getDraft(context);
      if (result.thread) await getDraft({ workspaceId: selectedScope });
      if (sequence !== detailSequence) return;
      if (thread?.id !== result.thread?.id || scope !== selectedScope || options.query) closeFind();
      scope = selectedScope; byId("conversationWorkspace").value = scope;
      detail = result; thread = result.thread; composerContext = context;
      byId("conversationTrash").checked = Boolean(thread?.deletedAt);
      if (options.showArchived && thread?.archived) byId("conversationArchived").checked = true;
      byId("conversationRenameForm").hidden = true;
      byId("conversationInput").value = entry.text;
      byId("conversationStatus").textContent = thread?.deletedAt ? "回收站对话只读；消息和本机草稿保留，可恢复或导出。" : thread?.archived ? "归档对话仍可查看与搜索；恢复后可以继续提问。" : "";
      renderMessages();
      if (options.query) openFind(options.query, options.messageId, false);
      await refreshList();
    } finally {
      if (sequence === detailSequence) { draftLoading = false; byId("conversationWorkspace").value = scope; updateControls(); }
    }
  }

  async function createThread(options = {}) {
    if (pending || creating || managing || sending && !options.forSend) return;
    closeActionMenu();
    const sourceDraft = rememberDraft();
    const moveNewDraft = !thread && Boolean(sourceDraft);
    rememberReading();
    creating = true; updateControls();
    try {
      if (sourceDraft && !thread?.deletedAt) await flushDraft(sourceDraft);
      const result = moveNewDraft && pendingNewThreads.has(scope) ? pendingNewThreads.get(scope) : await api.conversations({ action: "create", workspaceId: scope });
      if (moveNewDraft) pendingNewThreads.set(scope, result);
      const context = { workspaceId: scope, id: result.thread.id };
      const entry = await getDraft(context);
      if (!entry.loaded) throw new Error(entry.error);
      if (moveNewDraft) {
        const moved = await api.conversations({ action: "draft-move", ...context, expectedRevision: sourceDraft.revision, expectedTargetRevision: entry.revision });
        if (!moved.applied) throw new Error("草稿已有更新，原草稿仍保留在新建区域，请重试。");
        applyDraftSnapshot(sourceDraft, moved.source);
        applyDraftSnapshot(entry, moved.draft);
        pendingNewThreads.delete(scope);
      }
      closeFind();
      detail = result; thread = result.thread; composerContext = context;
      byId("conversationSearch").value = ""; byId("conversationArchived").checked = false; byId("conversationTrash").checked = false;
      byId("conversationInput").value = entry.text; byId("conversationStatus").textContent = "";
      renderMessages(); await refreshList({ force: true });
    } finally { creating = false; updateControls(); }
    byId("conversationInput").focus({ preventScroll: true });
  }

  async function sendQuestion(question, retryId = "") {
    if (pending || creating || sending || managing || draftLoading || thread?.archived || thread?.deletedAt || isTrashView() || !currentDraft()?.loaded) return;
    const previousMessages = [...detail.messages];
    const retryIndex = previousMessages.findIndex(item => item.id === retryId);
    const text = String(question || (detail.memoryEnabled === false && retryIndex > 0 ? previousMessages[retryIndex - 1].content : "")).trim();
    if (!text && !retryId) return;
    const submittedDraft = !retryId ? rememberDraft() : null;
    const submittedVersion = submittedDraft?.version;
    const submittedText = String(question || "");
    sending = true; updateControls();
    let request;
    try {
      if (submittedDraft) await flushDraft(submittedDraft);
      if (!thread) await createThread({ forSend: true });
      const entry = !retryId ? currentDraft() : null;
      const unchanged = entry && submittedDraft.version === submittedVersion && entry.text === submittedText;
      request = { id: crypto.randomUUID(), threadId: thread.id, workspaceId: scope, question: text, retryId, text: "", stopping: false,
        epoch: draftEpoch, draftEntry: entry, draftVersion: unchanged ? entry.version : -1, draftRevision: entry?.revision };
      pending = request; sending = false;
      if (unchanged) byId("conversationInput").value = "";
      updateControls(); renderMessages({ follow: !retryId }); byId("conversationStatus").textContent = "正在生成，可以随时停止。";
      let response;
      try {
        response = await api.askCompanion(request.id, text, { workspaceId: request.workspaceId, conversationId: request.threadId, retryMessageId: detail.memoryEnabled === false ? undefined : retryId || undefined });
      } catch (error) { response = { ok: false, error: { message: error?.message || "连接中断" } }; }
      if (pending !== request) return;
      if (await resumeAfterDraftClear(request)) return;
      await finishSubmittedDraft(request, response.ok);
      if (await resumeAfterDraftClear(request)) return;
      let newDetail;
      try { newDetail = response.value?.thread ? response.value : await api.conversations({ action: "detail", id: request.threadId, workspaceId: request.workspaceId }); }
      catch (error) { if (await resumeAfterDraftClear(request)) return; throw error; }
      if (await resumeAfterDraftClear(request)) return;
      thread = newDetail.thread; detail = newDetail;
      if (detail.memoryEnabled === false) {
        const answer = { id: retryId || request.id, role: "assistant", content: response.value?.answer || request.text, status: response.ok ? "complete" : response.error?.code === "CANCELLED" ? "cancelled" : "error" };
        detail.messages = retryIndex >= 0 ? previousMessages.map(item => item.id === retryId ? answer : item) : [...previousMessages,
          { id: request.id + "-user", role: "user", content: text, status: "complete" }, answer];
      }
      pending = null;
      byId("conversationStatus").textContent = response.ok ? "回答完成" : response.error?.message || "生成失败，可以重试。";
      updateControls(); renderMessages(); await refreshList({ force: true });
      if (queuedActivation) { const next = queuedActivation; queuedActivation = null; await activate(next.route, { ...next.options, force: true }); }
    } finally {
      sending = false;
      if (pending === request) pending = null;
      updateControls();
      if (!composerContext && !creating && !pending && currentRoute === "conversations") await selectThread(undefined, { rememberDraft: false });
    }
  }

  async function stop() {
    const request = pending;
    try { await cancelConversationRequest(request, id => api.cancelCompanionAI(id), value => pending === value, updateControls); }
    catch (error) {
      if (pending !== request) return;
      byId("conversationStatus").textContent = window.QiyeErrorFeedback.describe(error, { fallback: "停止请求未完成", nextStep: "请再次点击停止生成" });
    }
  }

  function closeActionMenu(focus = false) {
    byId("conversationActionMenu").hidden = true;
    byId("conversationMoreActions").setAttribute("aria-expanded", "false");
    if (focus && !byId("conversationMoreActions").disabled) byId("conversationMoreActions").focus({ preventScroll: true });
  }

  function openActionMenu() {
    if (!thread || pending || managing || creating || sending || draftLoading) return;
    byId("conversationActionMenu").hidden = false;
    byId("conversationMoreActions").setAttribute("aria-expanded", "true");
    byId("conversationActionMenu").querySelector("button:not([hidden]):not(:disabled)")?.focus({ preventScroll: true });
  }

  function clearThreadSelection(message = "") {
    ++detailSequence; rememberReading(); closeFind(); closeActionMenu();
    thread = null; composerContext = null; detail = { ...detail, thread: null, messages: [] };
    byId("conversationInput").value = ""; byId("conversationRenameForm").hidden = true;
    byId("conversationStatus").textContent = message;
    renderMessages(); updateControls();
  }

  async function changeThread(action, patch = {}) {
    if (!thread || pending || managing || creating || sending || draftLoading) return;
    if (thread.deletedAt && action !== "restore") return;
    const selected = { ...thread }; const selectedScope = scope; const epoch = draftEpoch;
    closeActionMenu(true);
    if (action === "delete" && !window.confirm(`将“${selected.title}”移至回收站？\n\n只处理当前这一段对话，不影响其他主题。消息和本机未发送草稿会保留，可从回收站恢复；不会永久删除。`)) return;
    managing = true; updateControls();
    byId("conversationStatus").textContent = action === "delete" ? "正在保存本机草稿并移至回收站…" : action === "restore" ? "正在恢复对话…" : "正在保存对话设置…";
    try {
      const entry = rememberDraft();
      if (entry && !selected.deletedAt) await flushDraft(entry);
      const result = await api.conversations({ action, ...patch, id: selected.id, workspaceId: selectedScope, expectedUpdatedAt: selected.updatedAt });
      if (epoch !== draftEpoch) return;
      if (action === "delete") {
        clearThreadSelection("已移至回收站，消息和本机草稿保留。可选择另一段对话，或到回收站恢复。");
      } else {
        detail = result; thread = result.thread;
        if (action === "restore") {
          byId("conversationTrash").checked = false; byId("conversationArchived").checked = thread.archived === true;
          const context = { workspaceId: selectedScope, id: thread.id }; const draft = await getDraft(context);
          if (epoch !== draftEpoch) return;
          composerContext = context; byId("conversationInput").value = draft.text;
          byId("conversationStatus").textContent = thread.archived ? "已从回收站恢复，仍保持归档；可在更多菜单中恢复归档后继续提问。" : "已从回收站恢复，原消息和本机草稿已保留。";
        } else if (Object.hasOwn(patch, "archived")) {
          byId("conversationArchived").checked = thread.archived;
          byId("conversationStatus").textContent = thread.archived ? "归档对话仍可查看与搜索；恢复后可以继续提问。" : "对话已恢复，可以继续提问。";
        } else if (Object.hasOwn(patch, "pinned")) byId("conversationStatus").textContent = thread.pinned ? "已置顶，优先显示在当前列表。" : "已取消置顶。";
        else byId("conversationStatus").textContent = "对话名称已保存。";
        byId("conversationRenameForm").hidden = true;
        updateControls(); renderMessages();
      }
      await refreshList({ force: true });
    } finally { managing = false; updateControls(); }
  }

  async function exportThread(format) {
    if (!thread || pending || managing || creating || sending || draftLoading || detail.memoryEnabled === false) return;
    const selected = { ...thread }; const selectedScope = scope;
    closeActionMenu(true); managing = true; updateControls();
    byId("conversationStatus").textContent = "请选择导出文件的位置；取消不会修改对话。";
    try {
      const result = await api.exportConversation({ id: selected.id, workspaceId: selectedScope, expectedUpdatedAt: selected.updatedAt, format });
      byId("conversationStatus").textContent = result.cancelled ? "已取消导出，对话未修改。" : `已导出 ${result.messageCount} 条消息到 ${result.fileName}。导出不包含本机未发送草稿。`;
    } finally { managing = false; updateControls(); }
  }

  async function changeTrashView() {
    const wanted = isTrashView();
    if (pending || managing || creating || sending || draftLoading) { byId("conversationTrash").checked = !wanted; return; }
    managing = true; updateControls();
    try {
      const entry = rememberDraft(); if (entry && !thread?.deletedAt) await flushDraft(entry);
      clearThreadSelection(wanted ? "回收站保留消息与本机草稿，选择主题即可恢复或导出。" : "请选择对话，或点“新建对话”开始。");
      await refreshList();
    } catch (error) { byId("conversationTrash").checked = !wanted; throw error; }
    finally { managing = false; updateControls(); }
  }

  const readHistoryFilters = () => historyFilters({ query: byId("historyQuery").value, website: byId("historyWebsite").value,
    workspaceId: byId("historyWorkspace").value, from: byId("historyFrom").value, to: byId("historyTo").value });
  let renderedHistory = null;
  function validateHistoryDates() {
    const { from, to } = readHistoryFilters();
    const invalid = Boolean(from && to && from > to);
    byId("historyTo").setCustomValidity(invalid ? "结束日期不能早于开始日期" : "");
    byId("historyTo").setAttribute("aria-invalid", String(invalid));
    return !invalid;
  }
  function renderHistoryFeedback(state) {
    const { committed: result, pending, failure } = state;
    const list = byId("historyList");
    list.inert = Boolean(pending); list.setAttribute("aria-busy", String(Boolean(pending)));
    byId("previousHistory").disabled = Boolean(pending) || !result || result.request.offset === 0;
    byId("nextHistory").disabled = Boolean(pending) || !result || result.request.offset + result.items.length >= result.total;
    byId("retryHistory").hidden = !failure; byId("retryHistory").disabled = Boolean(pending);
    byId("historyPagination").textContent = result ? `${result.items.length ? result.request.offset + 1 : 0}–${result.request.offset + result.items.length} / ${result.total}` : "";
    const filters = result ? historyFilters(result.request) : null;
    const description = filters ? [filters.query && `搜索“${filters.query}”`, filters.website && `网站 ${filters.website}`,
      filters.workspaceId && `${scopeNames[filters.workspaceId]}空间`, filters.from && `${filters.from} 起`, filters.to && `至 ${filters.to}`].filter(Boolean).join(" · ") : "";
    byId("historyAppliedFilters").textContent = result ? `当前结果：${description || "全部访问记录"}` : "";
    const draftChanged = result && JSON.stringify(filters) !== JSON.stringify(readHistoryFilters());
    byId("historyFilterHint").textContent = draftChanged ? "筛选条件已修改，点击“筛选”后生效；翻页仍使用当前结果的条件。" : "";
    const status = byId("historyStatus"); status.dataset.state = failure ? "error" : pending ? "loading" : "ready";
    status.textContent = !validateHistoryDates() ? "结束日期不能早于开始日期，请调整后筛选。" : pending ? (result ? "正在读取，暂时保留上次结果…" : "正在读取浏览历史…") : failure
      ? (window.QiyeErrorFeedback?.describe(failure.error, { fallback: "浏览历史读取失败", retained: result ? "筛选输入和上次成功的结果已保留" : "筛选输入已保留", nextStep: "请点击“重试查询”" }) || "浏览历史读取失败，筛选输入已保留，请点击“重试查询”。")
      : result ? `找到 ${result.total} 条访问记录` : "";
    if (result && result !== renderedHistory) {
      renderedHistory = result; list.replaceChildren(); list.scrollTop = 0;
      let day = "";
      for (const item of result.items) {
        if (day !== item.day) { day = item.day; list.append(element("h2", day || "日期未知", "library-day")); }
        const button = element("button", "", "library-history-item"); button.type = "button"; button.dataset.historyId = item.id;
        button.append(element("strong", item.title), element("span", item.url), element("small", `${scopeNames[item.workspaceId] || "个人"} · ${item.lastVisitedAt ? new Date(item.lastVisitedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : ""} · ${item.useCount} 次`));
        button.addEventListener("click", () => { if (!historyPager.snapshot().pending) run(async () => { if (activeWorkspaceId() !== item.workspaceId) await switchWorkspace(item.workspaceId); await openGeneralInput(item.url); }); });
        list.append(button);
      }
      if (!result.items.length) {
        const filtered = Object.values(filters).some(Boolean);
        list.append(element("p", filtered ? "没有符合条件的网页，可以调整筛选或重置后查看全部记录。" : "还没有浏览记录。在栖页打开网页后，会在这里记录访问历史。", "library-empty"));
        if (filtered) {
          const reset = element("button", "重置筛选", "secondary-button"); reset.type = "button"; reset.dataset.actionId = "history.reset-empty";
          reset.addEventListener("click", resetHistory); list.append(reset);
        }
      }
    }
  }
  const historyPager = createHistoryPager(input => api.queryBrowsingHistory(input), renderHistoryFeedback);
  function loadHistory() { return historyPager.reload(); }
  function resetHistory() { byId("historyFilters").reset(); validateHistoryDates(); return historyPager.load({}); }

  async function activate(route, options = {}) {
    closeActionMenu();
    if (route !== "conversations" && readingFocus) { rememberReading(); readingFocus = false; applyReadingPreferences(); }
    if (!["conversations", "history"].includes(route)) { rememberReading(); activeRoute = route; return; }
    const nextScope = options.workspaceId || activeWorkspaceId();
    if (activeRoute === route && (route === "history" || scope === nextScope) && !options.id && !options.force) return;
    activeRoute = route;
    if (route === "history") { await loadHistory(); return; }
    if (pending && (scope !== nextScope || options.id && options.id !== thread?.id)) {
      queuedActivation = { route, options }; await stop(); return;
    }
    if (pending) { restoreReading(readingPositions.get(renderedReadingKey)); return; }
    if (creating || sending || managing) return;
    rememberDraft();
    rememberReading();
    if (scope !== nextScope) { byId("conversationSearch").value = ""; byId("conversationArchived").checked = false; byId("conversationTrash").checked = false; }
    await selectThread(options.id, { workspaceId: nextScope, showArchived: true, rememberDraft: false, query: options.query, messageId: options.messageId });
  }

  byId("newConversation").addEventListener("click", () => run(createThread));
  byId("conversationWorkspace").addEventListener("change", () => run(() => activate("conversations", { workspaceId: byId("conversationWorkspace").value, force: true })));
  let searchTimer;
  byId("conversationSearch").addEventListener("input", () => {
    clearTimeout(searchTimer); conversationListReader.stage(readConversationFilters());
    searchTimer = setTimeout(() => run(refreshList), 160);
  });
  byId("conversationArchived").addEventListener("change", () => run(refreshList));
  byId("conversationTrash").addEventListener("change", () => run(changeTrashView));
  byId("moreConversations").addEventListener("click", () => { void conversationListReader.more(); });
  byId("retryConversationList").addEventListener("click", () => { void conversationListReader.retry(); });
  byId("conversationMoreActions").addEventListener("click", () => { if (byId("conversationActionMenu").hidden) openActionMenu(); else closeActionMenu(true); });
  byId("conversationMoreActions").addEventListener("keydown", event => { if (event.key === "ArrowDown") { event.preventDefault(); openActionMenu(); } });
  byId("conversationActionMenu").addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeActionMenu(true); return; }
    if (event.key === "Tab") { closeActionMenu(true); return; }
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault(); const controls = [...byId("conversationActionMenu").querySelectorAll("button:not([hidden]):not(:disabled)")];
    const current = controls.indexOf(document.activeElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? controls.length - 1 : (current + (event.key === "ArrowUp" ? -1 : 1) + controls.length) % controls.length;
    controls[next]?.focus();
  });
  document.addEventListener("pointerdown", event => { if (!byId("conversationActions").contains(event.target)) closeActionMenu(); });
  byId("pinConversation").addEventListener("click", () => run(() => changeThread("update", { pinned: !thread?.pinned })));
  byId("deleteConversation").addEventListener("click", () => run(() => changeThread("delete")));
  byId("restoreConversation").addEventListener("click", () => run(() => changeThread("restore")));
  byId("exportConversationMarkdown").addEventListener("click", () => run(() => exportThread("markdown")));
  byId("exportConversationText").addEventListener("click", () => run(() => exportThread("text")));
  byId("renameConversation").addEventListener("click", () => { if (!thread || thread.deletedAt || managing) return; closeActionMenu(); byId("conversationRenameForm").hidden = false; byId("conversationRenameInput").value = thread.title; byId("conversationRenameInput").focus(); });
  byId("cancelConversationRename").addEventListener("click", () => { byId("conversationRenameForm").hidden = true; });
  byId("conversationRenameForm").addEventListener("submit", event => { event.preventDefault(); void run(async () => {
    await changeThread("update", { title: byId("conversationRenameInput").value });
  }); });
  byId("archiveConversation").addEventListener("click", () => run(async () => {
    await changeThread("update", { archived: !thread?.archived });
  }));
  byId("conversationForm").addEventListener("submit", event => { event.preventDefault(); void run(() => sendQuestion(byId("conversationInput").value)); });
  byId("conversationInput").addEventListener("input", editDraft);
  byId("conversationInput").addEventListener("blur", rememberDraft);
  byId("retryConversationDraft").addEventListener("click", () => run(async () => {
    const entry = currentDraft();
    if (!entry || draftLoading || entry.saving) return;
    if (!entry.loaded) {
      const context = composerContext;
      draftLoading = true; updateControls();
      try {
        const restored = await getDraft(context, true);
        if (composerContext === context && restored.loaded) byId("conversationInput").value = restored.text;
      } finally { draftLoading = false; updateControls(); }
    } else {
      entry.conflict = false;
      await saveDraft(entry);
      updateDraftStatus();
    }
  }));
  byId("restoreNewConversationDraft").addEventListener("click", () => run(async () => {
    if (pending || creating || sending || draftLoading || managing) return;
    rememberDraft(); rememberReading();
    const sequence = ++detailSequence;
    draftLoading = true; updateControls();
    try {
      const context = { workspaceId: scope };
      const entry = await getDraft(context);
      if (sequence !== detailSequence) return;
      closeFind();
      composerContext = context; thread = null; detail = { ...detail, thread: null, messages: [] };
      byId("conversationInput").value = entry.text;
      byId("conversationStatus").textContent = "已恢复尚未发送的草稿。";
      renderMessages();
    } finally { if (sequence === detailSequence) { draftLoading = false; updateControls(); } }
    byId("conversationInput").focus({ preventScroll: true });
  }));
  byId("conversationInput").addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); byId("conversationForm").requestSubmit(); } });
  byId("stopConversation").addEventListener("click", () => run(stop));
  byId("conversationMessages").addEventListener("scroll", () => { rememberReading(); updateJumpLatest(); }, { passive: true });
  byId("conversationJumpLatest").addEventListener("click", () => {
    byId("conversationMessages").focus({ preventScroll: true });
    restoreReading({ following: true });
  });
  byId("toggleConversationThreads").addEventListener("click", () => {
    readingPreference.collapsed = readingFocus ? false : !readingPreference.collapsed;
    readingFocus = false; applyReadingPreferences(true);
  });
  byId("toggleConversationFocus").addEventListener("click", () => { readingFocus = !readingFocus; applyReadingPreferences(); });
  byId("conversationFontSize").addEventListener("change", () => {
    const value = Number(byId("conversationFontSize").value);
    readingPreference.fontSize = [14, 16, 18].includes(value) ? value : 14; applyReadingPreferences(true);
  });
  byId("toggleConversationFind").addEventListener("click", () => { if (byId("conversationFindForm").hidden) openFind(); else closeFind(true); });
  byId("closeConversationFind").addEventListener("click", () => closeFind(true));
  byId("conversationFindInput").addEventListener("input", () => {
    clearTimeout(findTimer);
    byId("conversationMessages").querySelectorAll("[data-search-target]").forEach(item => { delete item.dataset.searchTarget; });
    findTimer = setTimeout(() => { findMatches = []; findIndex = -1; refreshFind(); revealFindMatch(); }, 160);
  });
  const moveFind = direction => {
    const hadSelection = findIndex >= 0 && findQuery === byId("conversationFindInput").value.trim();
    clearTimeout(findTimer); refreshFind();
    if (findMatches.length) { findIndex = hadSelection ? (findIndex + direction + findMatches.length) % findMatches.length : direction < 0 ? findMatches.length - 1 : 0; revealFindMatch(); }
  };
  byId("conversationFindPrevious").addEventListener("click", () => moveFind(-1));
  byId("conversationFindForm").addEventListener("submit", event => { event.preventDefault(); moveFind(1); });
  byId("conversationFindInput").addEventListener("keydown", event => {
    if (event.key === "Enter" && event.isComposing) event.preventDefault();
    else if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); moveFind(-1); }
  });
  document.addEventListener("keydown", event => {
    if (currentRoute !== "conversations" || event.isComposing || event.defaultPrevented) return;
    if ([...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(node => node.getClientRects().length) || byId("appContextMenu")?.hidden === false) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "f") { event.preventDefault(); event.stopPropagation(); openFind(); }
    else if (event.key === "Escape" && !byId("conversationFindForm").hidden) { event.preventDefault(); event.stopPropagation(); closeFind(true); }
    else if (event.key === "Escape" && readingFocus) { event.preventDefault(); event.stopPropagation(); readingFocus = false; applyReadingPreferences(); byId("toggleConversationFocus").focus({ preventScroll: true }); }
  });
  applyReadingPreferences();
  new ResizeObserver(() => restoreReading(readingPositions.get(renderedReadingKey))).observe(byId("conversationMessages"));
  byId("historyFilters").addEventListener("submit", event => { event.preventDefault(); if (validateHistoryDates()) void historyPager.load(readHistoryFilters()); });
  for (const event of ["input", "change"]) byId("historyFilters").addEventListener(event, () => renderHistoryFeedback(historyPager.snapshot()));
  byId("resetHistory").addEventListener("click", resetHistory);
  byId("retryHistory").addEventListener("click", () => { void historyPager.retry(); });
  byId("previousHistory").addEventListener("click", () => { void historyPager.move(-1); });
  byId("nextHistory").addEventListener("click", () => { void historyPager.move(1); });
  api?.onCompanionChatProgress?.(value => {
    if (!pending || pending.epoch !== draftEpoch || value.requestId !== pending.id || value.conversationId !== pending.threadId || value.workspaceId !== pending.workspaceId) return;
    pending.text = value.text;
    if (streamRenderTimer) return;
    const request = pending;
    streamRenderTimer = setTimeout(() => {
      streamRenderTimer = undefined;
      if (pending !== request) return;
      const answer = byId("streamingConversationAnswer");
      if (!answer) return;
      const position = rememberReading();
      renderAnswer(answer, request.text);
      refreshFind();
      restoreReading(position);
    }, 120);
  });
  api?.onConversationsChanged?.(value => { if (currentRoute === "conversations") void run(async () => {
    if (!pending && !draftLoading && !creating && !sending && !managing && thread?.id === value.conversationId && scope === value.workspaceId) {
      const sequence = ++detailSequence;
      const result = await api.conversations({ action: "detail", id: thread.id, workspaceId: scope });
      if (sequence === detailSequence && !pending && !draftLoading && !creating && !sending && !managing) {
        // Metadata changes must still make a recycled conversation read-only
        // when history is off. Preserve this window's temporary message display.
        detail = result.memoryEnabled === false ? { ...result, messages: result.thread ? detail.messages : [] } : result;
        thread = result.thread;
        if (!thread) clearThreadSelection("对话已不存在，请选择其他主题或新建对话。");
        else { byId("conversationTrash").checked = Boolean(thread.deletedAt); updateControls(); renderMessages(); }
      }
    }
    await refreshList({ force: true });
  }); });
  api?.onCompanionMemoryUpdated?.(value => {
    if (value?.draftsCleared) {
      draftEpoch += 1; detailSequence += 1;
      drafts.clear(); pendingNewThreads.clear(); readingPositions.clear();
      closeFind();
      composerContext = null; draftLoading = false;
      byId("conversationInput").value = "";
      thread = null; detail = { ...detail, thread: null, messages: [] };
      if (pending) {
        pending.draftEntry = null;
        queuedActivation = { route: "conversations", options: { workspaceId: scope, force: true } };
      }
      renderMessages(); updateControls();
    }
    if (!pending && !creating && !sending && !managing && currentRoute === "conversations") void run(() => selectThread(undefined, { rememberDraft: false }));
  });
  api?.onOpenConversations?.(value => { if (navigateTo("conversations") === false) return; void run(() => activate("conversations", { workspaceId: value.workspaceId, force: true })); });
  window.QiyeLibrary = { activate: (route, options) => run(() => activate(route, options)), openConversation: async (id, workspaceId, search = {}) => {
    if (navigateTo("conversations") === false) return;
    await activate("conversations", { id, workspaceId, query: search.query, messageId: search.messageId, force: true });
  } };
})(typeof window === "object" ? window : globalThis);
