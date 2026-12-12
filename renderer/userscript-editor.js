(function (scope) {
  function unwrap(result) {
    if (result?.ok === false) {
      const error = new Error(result.error?.message || "脚本编辑操作未完成，请重试。");
      Object.assign(error, { code: result.error?.code, details: result.error?.details });
      throw error;
    }
    return result;
  }
  function sourcePosition(source, offset) {
    const prefix = String(source).slice(0, Math.max(0, Number(offset) || 0));
    const lines = prefix.split("\n");
    return { line: lines.length, column: lines.at(-1).length + 1 };
  }
  function positionOffset(source, line, column = 1) {
    const lines = String(source).split("\n");
    const index = Math.max(0, Math.min(lines.length - 1, (Number(line) || 1) - 1));
    return lines.slice(0, index).reduce((total, item) => total + item.length + 1, 0) + Math.min(lines[index].length, Math.max(0, (Number(column) || 1) - 1));
  }
  function indentSelection(source, start, end, outdent = false) {
    const text = String(source); start = Math.max(0, Math.min(text.length, start)); end = Math.max(start, Math.min(text.length, end));
    if (!outdent && start === end) return { text: text.slice(0, start) + "  " + text.slice(end), start: start + 2, end: end + 2 };
    const first = start > 0 ? text.lastIndexOf("\n", start - 1) + 1 : 0;
    const lastOffset = end > start && text[end - 1] === "\n" ? end - 1 : end;
    const blockEnd = text.indexOf("\n", lastOffset);
    const last = blockEnd < 0 ? text.length : blockEnd;
    let cursor = first; const edits = [];
    for (const line of text.slice(first, last).split("\n")) {
      const removed = outdent ? (/^(?: {1,2}|\t)/.exec(line)?.[0].length || 0) : 0;
      edits.push({ offset: cursor, remove: removed, insert: outdent ? "" : "  " }); cursor += line.length + 1;
    }
    const adjust = offset => offset + edits.reduce((delta, edit) => {
      if (edit.offset > offset) return delta;
      return delta + edit.insert.length - Math.min(edit.remove, offset - edit.offset);
    }, 0);
    let next = text;
    for (const edit of edits.slice().reverse()) next = next.slice(0, edit.offset) + edit.insert + next.slice(edit.offset + edit.remove);
    return { text: next, start: adjust(start), end: adjust(end) };
  }

  class DraftSession {
    constructor(api, onChange = () => {}) { this.api = api; this.onChange = onChange; this.entries = new Map(); }
    entry(id) {
      if (!this.entries.has(id)) this.entries.set(id, { id, loaded: false, loading: null, saving: null, loadSequence: 0, version: 0, revision: 0, text: "", savedText: "", error: "", conflict: false, hasDraft: false });
      return this.entries.get(id);
    }
    async load(id, force = false) {
      const entry = this.entry(id);
      if (entry.loading) return entry.loading;
      if (entry.loaded && !force) return entry;
      const sequence = ++entry.loadSequence; const version = entry.version;
      entry.error = "";
      // Install the pending promise before validation or an API can throw.
      entry.loading = Promise.resolve().then(async () => {
        try {
          const snapshot = unwrap(await this.api.getUserScriptEditor(id));
          if (snapshot?.editable !== true) { entry.loaded = false; throw new Error("这个脚本不支持编辑；内置脚本请使用原有版本管理。"); }
          if (sequence !== entry.loadSequence || version !== entry.version) return entry;
          const draft = snapshot.draft || {};
          entry.name = snapshot.name || "未命名脚本";
          entry.installedSource = String(snapshot.sourceCode || ""); entry.installedHash = snapshot.baseHash;
          entry.baseHash = draft.hasDraft ? draft.baseHash : snapshot.baseHash;
          entry.text = draft.hasDraft ? String(draft.sourceCode || "") : entry.installedSource;
          entry.savedText = entry.text; entry.revision = Number(draft.revision) || 0; entry.hasDraft = draft.hasDraft === true;
          entry.maxBytes = Number(snapshot.maxBytes) || 1048576; entry.updatedAt = draft.updatedAt || "";
          entry.conflict = draft.conflict === true; entry.loaded = true;
          if (entry.conflict) entry.error = "已安装脚本有了新版本；旧草稿已保留。可先复制源码，再放弃旧草稿并重新编辑。";
          return entry;
        } catch (error) { entry.error = error?.message || "读取脚本失败，请重试。"; throw error; }
        finally { entry.loading = null; this.onChange(entry); }
      });
      this.onChange(entry); return entry.loading;
    }
    edit(entry, text) {
      if (!entry?.loaded || entry.loading) return false;
      if (entry.text === text) return false;
      entry.text = String(text); entry.version += 1;
      if (!entry.conflict) entry.error = "";
      this.onChange(entry); return true;
    }
    async flush(entry) {
      if (!entry?.loaded) throw new Error("请先等待脚本读取完成。");
      if (entry.saving) return entry.saving;
      if (entry.conflict) throw new Error(entry.error || "草稿已有更新，请重新读取后核对。");
      if (entry.text === entry.savedText) { entry.error = ""; this.onChange(entry); return entry; }
      entry.error = "";
      const submittedText = entry.text;
      entry.saving = Promise.resolve().then(async () => {
        try {
          let text = submittedText;
          do {
            if (new TextEncoder().encode(text).length > entry.maxBytes) throw new Error("源码超过 1 MB，当前输入仍保留；请缩短后保存。");
            const saved = unwrap(await this.api.saveUserScriptDraft({ id: entry.id, baseHash: entry.baseHash, sourceCode: text, expectedRevision: entry.revision }));
            if (saved.applied === false) throw Object.assign(new Error("另一处已更新这份草稿，请重新读取后核对。"), { code: "USERSCRIPT_DRAFT_CONFLICT" });
            entry.revision = saved.revision; entry.savedText = text; entry.hasDraft = saved.hasDraft !== false; entry.updatedAt = saved.updatedAt || "";
            this.onChange(entry);
            text = entry.text;
          } while (text !== entry.savedText);
          return entry;
        } catch (error) {
          entry.error = error?.message || "草稿保存失败，当前输入已保留。";
          entry.conflict = /USERSCRIPT_(?:DRAFT|EDIT)_CONFLICT/.test(error?.code || "");
          throw error;
        } finally { entry.saving = null; this.onChange(entry); }
      });
      this.onChange(entry); return entry.saving;
    }
    async discard(entry) {
      if (entry.saving) { try { await entry.saving; } catch { /* CAS below still protects a newer draft. */ } }
      unwrap(await this.api.discardUserScriptDraft({ id: entry.id, baseHash: entry.baseHash, expectedRevision: entry.revision }));
      return this.load(entry.id, true);
    }
  }

  let mounted;
  function mount(options = {}) {
    if (mounted) return mounted;
    const doc = scope.document;
    const api = options.api || scope.siteNest;
    const element = (tag, className, text) => { const node = doc.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
    const button = (id, text, className = "secondary-button compact-button") => { const node = element("button", className, text); node.id = id; node.type = "button"; return node; };
    const modal = element("div", "modal-backdrop userscript-editor-backdrop"); modal.id = "userScriptEditorModal";
    const card = element("section", "modal-card userscript-editor-card"); card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-labelledby", "userScriptEditorTitle");
    const header = element("header", "modal-header"); const titleGroup = element("div");
    const title = element("h2", "", "编辑网页脚本"); title.id = "userScriptEditorTitle";
    const metadata = element("p", "userscript-editor-meta"); metadata.id = "userScriptEditorMeta";
    titleGroup.append(title, metadata);
    const closeButton = button("closeUserScriptEditor", "保存草稿并关闭"); header.append(titleGroup, closeButton);
    const explanation = element("p", "userscript-editor-explanation", "修改先存为本机草稿；检查代码并核对网址范围、权限后，才会更新这个脚本的已安装版本。");
    const tools = element("div", "userscript-editor-tools");
    const copy = button("copyUserScriptEditorSource", "复制源码");
    const discard = button("discardUserScriptEditorDraft", "放弃草稿");
    const reload = button("reloadUserScriptEditor", "重新读取");
    const retry = button("retryUserScriptEditorDraft", "重试保存草稿");
    tools.append(copy, discard, reload, retry);
    const editor = element("div", "userscript-editor-code");
    const gutter = element("div", "userscript-editor-gutter"); gutter.setAttribute("aria-hidden", "true");
    const gutterLines = element("pre", "userscript-editor-gutter-lines"); gutterLines.id = "userScriptEditorLines"; gutter.append(gutterLines);
    const source = element("textarea", "userscript-editor-source"); source.id = "userScriptEditorSource"; source.wrap = "off"; source.spellcheck = false; source.autocomplete = "off"; source.autocapitalize = "off";
    source.setAttribute("aria-label", "用户脚本源码"); source.setAttribute("aria-describedby", "userScriptEditorKeyboard userScriptEditorDiagnostic");
    editor.append(gutter, source);
    const codeFooter = element("div", "userscript-editor-code-footer");
    const position = element("span", ""); position.id = "userScriptEditorPosition";
    const keyboard = element("span", "", "Tab 缩进 · Shift+Tab 减少缩进 · Ctrl+M 切换 Tab 焦点模式"); keyboard.id = "userScriptEditorKeyboard";
    codeFooter.append(position, keyboard);
    const diagnostic = element("div", "userscript-editor-diagnostic"); diagnostic.id = "userScriptEditorDiagnostic"; diagnostic.hidden = true; diagnostic.setAttribute("role", "alert");
    const diagnosticText = element("span", ""); const jump = button("jumpUserScriptEditorError", "定位错误"); diagnostic.append(diagnosticText, jump);
    const footer = element("footer", "userscript-editor-footer");
    const status = element("p", "userscript-editor-status"); status.id = "userScriptEditorDraftStatus"; status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const reviewButton = button("reviewEditedUserScript", "检查并保存新版本", "primary-button"); footer.append(status, reviewButton);
    card.append(header, explanation, tools, editor, codeFooter, diagnostic, footer); modal.append(card); doc.body.append(modal);
    let current = null; let visible = false; let busy = false; let closing = false; let openSequence = 0; let timer = null; let trigger = null; let tabMovesFocus = false; let issue = null;
    const reviews = new Map();
    const session = new DraftSession(api, entry => { if (current?.id === entry.id) renderState(); });
    function updateGutter() {
      const lines = source.value.split("\n").length;
      const style = scope.getComputedStyle(source); const lineHeight = parseFloat(style.lineHeight) || 22; const padding = parseFloat(style.paddingTop) || 14;
      const first = Math.max(0, Math.floor(Math.max(0, source.scrollTop - padding) / lineHeight));
      const count = Math.ceil(source.clientHeight / lineHeight) + 2;
      gutterLines.textContent = Array.from({ length: Math.max(0, Math.min(count, lines - first)) }, (_, index) => String(first + index + 1)).join("\n");
      gutterLines.style.transform = `translateY(${padding + first * lineHeight - source.scrollTop}px)`;
      gutter.style.width = `${Math.max(44, String(lines).length * 9 + 22)}px`;
      const caret = sourcePosition(source.value, source.selectionStart);
      position.textContent = `第 ${caret.line} 行，第 ${caret.column} 列 · 共 ${lines} 行`;
    }
    function renderState() {
      const loading = Boolean(current?.loading) || !current?.loaded;
      const locked = busy || closing || loading;
      modal.setAttribute("aria-busy", String(locked));
      source.readOnly = locked; source.disabled = loading;
      closeButton.disabled = busy || closing; closeButton.textContent = closing ? "正在保存草稿…" : "保存草稿并关闭";
      copy.disabled = loading || busy || closing;
      discard.disabled = locked || !(current?.hasDraft || current?.text !== current?.installedSource);
      reload.hidden = !current?.error; reload.disabled = busy || closing || Boolean(current?.saving);
      retry.hidden = !current?.error || !current.loaded || current.conflict; retry.disabled = locked || Boolean(current?.saving);
      reviewButton.disabled = locked || Boolean(current?.conflict) || current?.text === current?.installedSource;
      reviewButton.textContent = busy ? "正在检查…" : "检查并保存新版本";
      title.textContent = current?.name ? `编辑 · ${current.name}` : "编辑网页脚本";
      metadata.textContent = current?.loaded ? `更新原脚本 · 本机草稿${current.hasDraft ? ` · 修订 ${current.revision}` : ""}` : "读取已安装版本与本机草稿";
      const dirty = current?.text !== current?.savedText;
      status.dataset.state = current?.error ? "error" : dirty || current?.saving ? "pending" : "saved";
      status.textContent = current?.loading ? "正在读取脚本与本机草稿…" : current?.error || (current?.saving ? "正在保存草稿…" : dirty ? "草稿尚未保存…" : current?.hasDraft ? "草稿已保存在本机 · 尚未更新已安装版本" : "当前为已安装版本 · 修改后自动保存本机草稿");
    }
    function showIssue(error) {
      const details = error?.details || {};
      issue = Number(details.line) > 0 ? { line: Number(details.line), column: Number(details.column) || 1 } : null;
      diagnostic.hidden = false;
      diagnosticText.textContent = `${issue ? `第 ${issue.line} 行，第 ${issue.column} 列：` : ""}${details.message || error?.message || "检查未完成，请重试。"}`;
      jump.hidden = !issue;
    }
    function clearIssue() { issue = null; diagnostic.hidden = true; diagnosticText.textContent = ""; }
    function report(error) { showIssue(error); options.onError?.(error); renderState(); }
    function show() {
      visible = true;
      if (options.openModal) options.openModal(modal); else { void api.hideBrowser?.(); modal.classList.add("is-open"); }
      scope.setTimeout(() => { if (visible && current?.loaded) { source.focus(); updateGutter(); } }, 70);
    }
    function hide(resume = true, returnFocus = true) {
      visible = false;
      if (options.closeModal) options.closeModal(modal, resume); else modal.classList.remove("is-open");
      if (returnFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
    }
    async function open(id) {
      if (busy || closing) return false;
      if (visible && current?.id === id) { source.focus(); return true; }
      if (visible && current?.loaded) { try { await session.flush(current); } catch (error) { report(error); return false; } }
      const sequence = ++openSequence;
      trigger = doc.activeElement; current = session.entry(String(id)); clearTimeout(timer); clearIssue(); source.value = current.loaded ? current.text : ""; show(); renderState();
      try {
        const entry = await session.load(String(id), true);
        if (sequence !== openSequence || current !== entry || !visible) return false;
        source.value = entry.text; renderState(); updateGutter(); source.focus(); return true;
      } catch (error) { if (sequence === openSequence) report(error); return false; }
    }
    async function close() {
      if (!visible || busy || closing) return false;
      closing = true; clearTimeout(timer); renderState();
      try {
        if (current?.loaded && (current.text !== current.savedText || current.saving)) await session.flush(current);
        ++openSequence; hide(); return true;
      } catch (error) { report(error); return false; }
      finally { closing = false; renderState(); }
    }
    function edit() {
      if (busy || closing || !current?.loaded) return;
      if (session.edit(current, source.value)) {
        clearIssue(); clearTimeout(timer); const entry = current;
        timer = scope.setTimeout(() => { void session.flush(entry).catch(() => renderState()); }, 250);
      }
      updateGutter(); renderState();
    }
    async function review() {
      if (busy || closing || !current?.loaded || current.conflict) return;
      busy = true; clearTimeout(timer); clearIssue(); renderState();
      const entry = current;
      try {
        await session.flush(entry);
        const submitted = { id: entry.id, baseHash: entry.baseHash, sourceCode: entry.text, expectedRevision: entry.revision, version: entry.version };
        const result = unwrap(await api.reviewEditedUserScript({ id: submitted.id, baseHash: submitted.baseHash, sourceCode: submitted.sourceCode, expectedRevision: submitted.expectedRevision }));
        reviews.set(result.reviewToken, submitted);
        if (reviews.size > 10) reviews.delete(reviews.keys().next().value);
        hide(false, false);
        try { await options.onReview(result); } catch (error) { show(); throw error; }
      } catch (error) { report(error); }
      finally { busy = false; renderState(); }
    }
    async function reviewCommitted(review, result) {
      const token = typeof review === "string" ? review : review?.reviewToken;
      const submitted = reviews.get(token);
      if (!submitted) return false;
      reviews.delete(token);
      const entry = session.entries.get(submitted.id);
      if (entry && entry.version === submitted.version && entry.text === submitted.sourceCode && !entry.saving) {
        session.entries.delete(entry.id);
        if (current === entry) { ++openSequence; hide(true); current = null; }
      } else if (entry) {
        entry.conflict = true; entry.error = "先前审核的版本已保存；之后的新编辑仍保留，请复制源码并重新读取版本后核对。";
        renderState();
      }
      options.onSaved?.(result); return true;
    }
    closeButton.addEventListener("click", () => void close());
    modal.addEventListener("click", event => { if (event.target === modal) void close(); });
    source.addEventListener("input", edit); source.addEventListener("scroll", updateGutter); source.addEventListener("click", updateGutter); source.addEventListener("keyup", updateGutter); source.addEventListener("select", updateGutter);
    source.addEventListener("keydown", event => {
      if (scope.QiyeInputGuard.isComposing(event)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "m") {
        event.preventDefault(); tabMovesFocus = !tabMovesFocus;
        keyboard.textContent = tabMovesFocus ? "Tab 移动焦点 · Ctrl+M 恢复缩进模式" : "Tab 缩进 · Shift+Tab 减少缩进 · Ctrl+M 切换 Tab 焦点模式"; return;
      }
      if (event.key === "Tab" && !tabMovesFocus && !source.readOnly) {
        event.preventDefault(); const scrollTop = source.scrollTop; const changed = indentSelection(source.value, source.selectionStart, source.selectionEnd, event.shiftKey);
        source.value = changed.text; source.setSelectionRange(changed.start, changed.end); source.scrollTop = scrollTop; edit();
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); void review(); }
    });
    const keydown = event => {
      if (!visible || scope.QiyeInputGuard.isComposing(event)) return;
      if (event.key === "Escape" && event.target.closest?.(".toast")) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); void close(); return; }
      if (event.key !== "Tab" || (event.target === source && !tabMovesFocus)) return;
      const focusable = [...card.querySelectorAll("button:not(:disabled),textarea:not(:disabled)")].filter(node => !node.hidden && node.getClientRects().length);
      const first = focusable[0]; const last = focusable.at(-1);
      if (event.shiftKey && doc.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && doc.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    scope.addEventListener("keydown", keydown, true);
    reviewButton.addEventListener("click", () => void review());
    retry.addEventListener("click", () => { if (current) void session.flush(current).catch(report); });
    copy.addEventListener("click", async () => { try { await scope.navigator.clipboard.writeText(source.value); copy.textContent = "已复制源码"; scope.setTimeout(() => { copy.textContent = "复制源码"; }, 1600); } catch (error) { report(new Error("复制失败，当前源码仍保留，请重试。")); } });
    reload.addEventListener("click", async () => {
      if (busy || closing || current?.saving) return;
      if (current?.loaded && current.text !== current.savedText && !scope.confirm("重新读取将替换当前未保存的输入。需要保留时，请先复制源码。继续重新读取吗？")) return;
      busy = true; clearTimeout(timer); clearIssue(); renderState();
      try { const entry = await session.load(current.id, true); source.value = entry.text; updateGutter(); } catch (error) { report(error); }
      finally { busy = false; renderState(); }
    });
    discard.addEventListener("click", async () => {
      if (busy || closing || !current?.loaded || !scope.confirm("放弃这个脚本的本机编辑草稿，并恢复已安装版本的源码？已安装版本不会改变。")) return;
      busy = true; clearTimeout(timer); clearIssue(); renderState();
      try { const entry = await session.discard(current); source.value = entry.text; updateGutter(); } catch (error) { report(error); }
      finally { busy = false; renderState(); source.focus(); }
    });
    jump.addEventListener("click", () => {
      if (!issue) return;
      const offset = positionOffset(source.value, issue.line, issue.column); source.focus(); source.setSelectionRange(offset, Math.min(source.value.length, offset + 1));
      const lineHeight = parseFloat(scope.getComputedStyle(source).lineHeight) || 22;
      source.scrollTop = Math.max(0, (issue.line - 3) * lineHeight); updateGutter();
    });
    const resizeObserver = new scope.ResizeObserver(updateGutter); resizeObserver.observe(editor);
    mounted = { open, close, reviewCommitted, isOpen: () => visible, isBusy: () => busy || closing || Boolean(current?.loading),
      destroy() { clearTimeout(timer); resizeObserver.disconnect(); scope.removeEventListener("keydown", keydown, true); modal.remove(); mounted = null; },
    };
    renderState(); return mounted;
  }
  const exported = { mount, DraftSession, unwrap, sourcePosition, positionOffset, indentSelection };
  if (typeof module === "object" && module.exports) module.exports = exported;
  else scope.QiyeUserScriptEditor = exported;
})(typeof window === "object" ? window : globalThis);
