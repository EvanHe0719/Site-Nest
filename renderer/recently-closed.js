(function (root) {
  function hostname(value) {
    try {
      const url = new URL(String(value || ""));
      return /^(https?:)$/.test(url.protocol) ? url.hostname : "网页";
    } catch { return "网页"; }
  }

  function closedTime(value, now = Date.now()) {
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) return "关闭时间未知";
    const age = Math.max(0, now - timestamp);
    if (age < 60000) return "刚刚关闭";
    if (age < 3600000) return `${Math.floor(age / 60000)} 分钟前`;
    if (age < 86400000) return `${Math.floor(age / 3600000)} 小时前`;
    if (age < 7 * 86400000) return `${Math.floor(age / 86400000)} 天前`;
    return new Date(timestamp).toLocaleDateString("zh-CN");
  }

  function selectRecords(records, { workspaceId = "personal", scope = "current", query = "" } = {}) {
    const terms = String(query).trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
    const seen = new Set();
    return (Array.isArray(records) ? records : []).filter(record => {
      if (!record || typeof record.id !== "string" || !record.id || seen.has(record.id)) return false;
      seen.add(record.id);
      if (scope !== "all" && record.workspaceId !== workspaceId) return false;
      const haystack = `${record.title || ""} ${record.url || ""}`.toLocaleLowerCase();
      return terms.every(term => haystack.includes(term));
    }).slice().sort((left, right) => (Date.parse(right.closedAt) || 0) - (Date.parse(left.closedAt) || 0));
  }

  const api = { hostname, closedTime, selectRecords };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }

  let ui = null;
  let options = null;
  let trigger = null;
  let busy = false;
  let scope = "current";

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function read(value) { return typeof value === "function" ? value() : value; }
  function isOpen() { return Boolean(ui?.modal.classList.contains("is-open")); }
  function focusSearchAfterOpen() {
    root.setTimeout(() => {
      if (isOpen() && (document.activeElement === trigger || document.activeElement === document.body || document.activeElement === document.getElementById("closeRecentlyClosed"))) ui.search.focus();
    }, 60);
  }

  function close(resume = true, focus = true) {
    if (!ui || !options) return;
    options.closeModal(ui.modal, resume);
    if (focus && trigger?.isConnected && trigger.getClientRects().length) trigger.focus({ preventScroll: true });
  }

  function render() {
    if (!options) return;
    const records = read(options.records);
    const current = selectRecords(records, { workspaceId: options.workspaceId, scope: "current" });
    const all = selectRecords(records, { scope: "all" });
    const selected = selectRecords(records, { workspaceId: options.workspaceId, scope, query: ui.search.value });
    const spaces = new Map((read(options.workspaces) || []).map(workspace => [workspace.id, workspace.name]));
    ui.current.textContent = `当前空间 ${current.length}`;
    ui.all.textContent = `全部空间 ${all.length}`;
    ui.current.setAttribute("aria-pressed", String(scope === "current"));
    ui.all.setAttribute("aria-pressed", String(scope === "all"));
    ui.current.classList.toggle("is-selected", scope === "current");
    ui.all.classList.toggle("is-selected", scope === "all");
    ui.list.replaceChildren();
    ui.count.textContent = selected.length ? `${selected.length} 个网页 · 最近关闭的在前` : "";

    if (!selected.length) {
      const empty = element("li", "recently-closed-empty");
      const searched = Boolean(ui.search.value.trim());
      empty.append(element("strong", "", searched ? "没有找到匹配的网页" : scope === "current" ? "当前空间没有最近关闭的网页" : "还没有最近关闭的网页"));
      empty.append(element("p", "", searched ? "换一个标题或网址关键词试试。" : "关闭网页后，可以在这里选择恢复。"));
      if (!searched && scope === "current" && all.length) {
        const switchScope = element("button", "secondary-button recently-closed-empty-action", `查看其他空间的 ${all.length} 个网页`);
        switchScope.type = "button";
        switchScope.addEventListener("click", () => { scope = "all"; render(); ui.all.focus(); });
        empty.append(switchScope);
      }
      ui.list.append(empty);
      return;
    }

    for (const record of selected) {
      const item = element("li", "recently-closed-item");
      const button = element("button", "recently-closed-record");
      button.type = "button";
      button.dataset.closedId = record.id;
      button.disabled = busy;
      const copy = element("span", "recently-closed-copy");
      const rawTitle = String(record.title || "").trim();
      const title = element("strong", "recently-closed-title", !rawTitle || /^https?:\/\/\S+$/i.test(rawTitle) ? hostname(record.url) : rawTitle);
      const meta = element("span", "recently-closed-meta");
      const space = element("span", "recently-closed-space", String(spaces.get(record.workspaceId) || "原空间"));
      const time = element("time", "recently-closed-time", closedTime(record.closedAt));
      const timestamp = Date.parse(record.closedAt);
      if (Number.isFinite(timestamp)) {
        time.dateTime = new Date(timestamp).toISOString();
        time.title = new Date(timestamp).toLocaleString("zh-CN");
      }
      meta.append(element("span", "recently-closed-domain", hostname(record.url)), space, time);
      copy.append(title, meta);
      button.append(copy, element("span", "recently-closed-restore", "恢复"));
      button.addEventListener("click", () => { void restore(record.id); });
      item.append(button);
      ui.list.append(item);
    }
  }

  async function restore(closedId) {
    if (busy || !isOpen()) return;
    // Re-read live state: a stale row must never restore a different record.
    if (!selectRecords(read(options.records), { scope: "all" }).some(record => record.id === closedId)) {
      ui.status.textContent = "这个网页已恢复或已不在最近关闭记录中，请重新选择。";
      render(); ui.search.focus(); return;
    }
    busy = true;
    ui.status.textContent = "";
    ui.modal.setAttribute("aria-busy", "true");
    render();
    // The restore action brings back a native WebContentsView, so dismiss the
    // HTML modal without resuming the previous web view before invoking it.
    close(false, false);
    try {
      const result = await options.onRestore(closedId);
      if (result === false || result?.ok === false) throw new Error("restore-failed");
    } catch {
      const exists = selectRecords(read(options.records), { scope: "all" }).some(record => record.id === closedId);
      ui.status.textContent = exists ? "未能恢复这个网页，请稍后重试。" : "这个网页已恢复或已不在最近关闭记录中，请重新选择。";
      options.openModal(ui.modal);
      focusSearchAfterOpen();
    } finally {
      busy = false;
      ui.modal.removeAttribute("aria-busy");
      render();
    }
  }

  function build() {
    const modal = element("div", "modal-backdrop recently-closed-modal");
    modal.id = "recentlyClosedModal";
    const card = element("section", "modal-card recently-closed-card");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-labelledby", "recentlyClosedTitle");
    card.setAttribute("aria-describedby", "recentlyClosedDescription");
    const heading = element("div", "modal-header");
    const titleCopy = element("div");
    const title = element("h2", "", "最近关闭"); title.id = "recentlyClosedTitle";
    const description = element("p", "recently-closed-description", "选择一个网页，回到它原来的空间。"); description.id = "recentlyClosedDescription";
    titleCopy.append(title, description);
    const dismiss = element("button", "icon-button recently-closed-dismiss", "×");
    dismiss.type = "button"; dismiss.id = "closeRecentlyClosed";
    dismiss.setAttribute("aria-label", "关闭最近关闭列表");
    dismiss.addEventListener("click", () => close());
    heading.append(titleCopy, dismiss);
    const search = element("input", "recently-closed-search");
    search.id = "recentlyClosedSearch"; search.type = "search";
    search.placeholder = "搜索标题或网址"; search.setAttribute("aria-label", "搜索最近关闭的网页标题或网址");
    search.maxLength = 300; search.autocomplete = "off";
    search.addEventListener("input", () => { ui.status.textContent = ""; render(); });
    const toolbar = element("div", "recently-closed-toolbar");
    const filters = element("div", "recently-closed-filters"); filters.setAttribute("role", "group"); filters.setAttribute("aria-label", "筛选空间");
    const current = element("button", "recently-closed-filter"); current.id = "recentlyClosedCurrent"; current.type = "button";
    const all = element("button", "recently-closed-filter"); all.id = "recentlyClosedAll"; all.type = "button";
    current.addEventListener("click", () => { scope = "current"; render(); });
    all.addEventListener("click", () => { scope = "all"; render(); });
    filters.append(current, all);
    const count = element("span", "recently-closed-count"); count.setAttribute("aria-live", "polite");
    toolbar.append(filters, count);
    const status = element("p", "recently-closed-status"); status.id = "recentlyClosedStatus"; status.setAttribute("role", "status");
    const list = element("ul", "recently-closed-list"); list.id = "recentlyClosedList"; list.setAttribute("aria-label", "可恢复的网页");
    card.append(heading, search, toolbar, status, list);
    modal.append(card);
    modal.addEventListener("click", event => { if (event.target === modal) close(); });
    modal.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "Escape" && event.target.closest?.(".toast")) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); close(); return; }
      if (event.key !== "Tab") return;
      const focusable = [...card.querySelectorAll("button:not([disabled]),input:not([disabled])")].filter(node => node.getClientRects().length);
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }, true);
    document.body.append(modal);
    ui = { modal, search, current, all, list, count, status };
  }

  api.open = nextOptions => {
    if (busy) return false;
    if (typeof nextOptions?.onRestore !== "function" || typeof nextOptions?.openModal !== "function" || typeof nextOptions?.closeModal !== "function") return false;
    if (!ui) build();
    options = nextOptions;
    trigger = document.activeElement;
    scope = "current";
    ui.search.value = ""; ui.status.textContent = "";
    render();
    options.openModal(ui.modal);
    // The shared helper focuses the first button after 50 ms; focus search
    // afterwards only while this modal remains open and the user has not moved.
    focusSearchAfterOpen();
    return true;
  };
  api.refresh = () => { if (isOpen()) render(); };
  root.QiyeRecentlyClosed = api;
})(typeof window === "undefined" ? globalThis : window);
