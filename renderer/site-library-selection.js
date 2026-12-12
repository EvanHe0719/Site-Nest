(function (scope) {
  const workspaceNames = { personal: "个人", work: "工作", research: "研究" };
  const workspaceOf = (site) => site.workspaceId || "personal";
  const MAX_SELECTION = 500;

  class SelectionState {
    constructor() {
      this.active = false;
      this.busy = false;
      this.ids = new Set();
      this.context = { workspaceId: "personal", sites: [], groups: [] };
      this.key = "";
    }
    update(context = {}) {
      const key = JSON.stringify([context.workspaceId || "personal", context.filterKey || "", Boolean(context.allWorkspaces)]);
      const changed = this.key !== "" && this.key !== key;
      const previousCount = this.ids.size;
      this.context = { ...context, workspaceId: context.workspaceId || "personal", sites: Array.isArray(context.sites) ? context.sites : [], groups: Array.isArray(context.groups) ? context.groups : [] };
      this.key = key;
      if (changed) this.ids.clear();
      else {
        const eligible = new Set(this.eligible().map((site) => site.id));
        for (const id of this.ids) if (!eligible.has(id)) this.ids.delete(id);
      }
      return changed && previousCount > 0 ? "筛选或空间已改变，已清空选择。" : previousCount > this.ids.size ? "已移除不在当前结果中的选择。" : "";
    }
    eligible() { return this.context.sites.filter((site) => workspaceOf(site) === this.context.workspaceId); }
    selected() { return this.eligible().filter((site) => this.ids.has(site.id)); }
    toggle(id, checked) {
      if (!this.active || this.busy || !this.eligible().some((site) => site.id === id)) return false;
      const next = checked === undefined ? !this.ids.has(id) : checked;
      if (next && !this.ids.has(id) && this.ids.size >= MAX_SELECTION) throw new Error(`一次最多选择 ${MAX_SELECTION} 个站点。`);
      if (next) this.ids.add(id); else this.ids.delete(id);
      return true;
    }
    selectAll() {
      if (!this.active || this.busy) return false;
      const sites = this.eligible();
      if (sites.length > MAX_SELECTION) throw new Error(`当前结果超过 ${MAX_SELECTION} 个，请先缩小筛选范围。`);
      this.ids = new Set(sites.map((site) => site.id));
      return true;
    }
    clear() { if (!this.busy) this.ids.clear(); }
    enter() { if (!this.busy) this.active = true; }
    exit() { if (!this.busy) { this.active = false; this.ids.clear(); } }
    begin(action, targetGroupId) {
      if (this.busy || !this.active) return null;
      const sites = this.selected();
      if (!sites.length) return null;
      if (action === "delete" && sites.some((site) => site.source === "built-in")) throw new Error("选中项包含内置站点，请先取消选中内置站点再删除。");
      if (action === "move" && targetGroupId !== "ungrouped" && !this.context.groups.some((group) => group.id === targetGroupId)) throw new Error("请选择有效的目标分组。");
      if (!["move", "pin", "unpin", "delete"].includes(action)) throw new Error("不支持的批量操作。");
      this.busy = true;
      return { key: this.key, sites: sites.map((site) => ({ ...site })), input: {
        workspaceId: this.context.workspaceId, siteIds: sites.map((site) => site.id),
        action: action === "unpin" ? "pin" : action,
        ...(action === "pin" || action === "unpin" ? { pinned: action === "pin" } : {}),
        ...(action === "move" ? { targetGroupId } : {}),
      } };
    }
  }

  const mounted = new WeakMap();
  function mount(options) {
    const root = options.root;
    if (!root) return null;
    if (mounted.has(root)) return mounted.get(root);
    const doc = root.ownerDocument;
    const content = root.querySelector(".site-library-content");
    const header = root.querySelector(".site-library-header-actions");
    if (!content || !header) return null;
    const state = new SelectionState();
    let undoRecord = null;
    let expiryTimer = null;
    let exitRequested = false;
    let destroyed = false;
    const listeners = [];
    function listen(node, event, handler, capture = false) { node.addEventListener(event, handler, capture); listeners.push(() => node.removeEventListener(event, handler, capture)); }
    function element(tag, className, text) {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    }
    function button(id, label, className = "secondary-button compact-button") {
      const node = element("button", className, label); node.id = id; node.type = "button"; return node;
    }
    const entry = button("siteBulkManage", "批量管理", "secondary-button");
    entry.setAttribute("aria-expanded", "false"); entry.setAttribute("aria-controls", "siteBulkToolbar");
    header.prepend(entry);
    const toolbar = element("section", "site-bulk-toolbar"); toolbar.id = "siteBulkToolbar"; toolbar.hidden = true;
    toolbar.setAttribute("aria-label", "站点批量管理");
    const top = element("div", "site-bulk-toolbar-row");
    const count = element("strong", "site-bulk-count"); count.id = "siteBulkCount";
    const all = button("siteBulkSelectAll", "全选当前结果");
    const clear = button("siteBulkClear", "清空选择");
    const exit = button("siteBulkExit", "退出批量管理");
    top.append(count, all, clear, exit);
    const actions = element("div", "site-bulk-toolbar-row site-bulk-actions");
    const group = element("select", "site-bulk-group"); group.id = "siteBulkTargetGroup"; group.setAttribute("aria-label", "批量移动的目标分组");
    const move = button("siteBulkMove", "移到分组");
    const pin = button("siteBulkPin", "置顶");
    const unpin = button("siteBulkUnpin", "取消置顶");
    const remove = button("siteBulkDelete", "删除", "secondary-button compact-button site-bulk-delete");
    actions.append(group, move, pin, unpin, remove);
    const hint = element("p", "site-bulk-hint"); hint.id = "siteBulkHint";
    const status = element("p", "site-bulk-status"); status.id = "siteBulkStatus"; status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    toolbar.append(top, actions, hint, status);
    const undo = element("div", "site-library-undo"); undo.id = "siteLibraryUndo"; undo.hidden = true;
    const undoText = element("span", "site-library-undo-copy"); undoText.id = "siteLibraryUndoStatus"; undoText.setAttribute("role", "status"); undoText.setAttribute("aria-live", "polite");
    const undoButton = button("siteLibraryUndoButton", "撤销");
    const dismissUndo = button("siteLibraryDismissUndo", "关闭提示", "text-button");
    undo.append(undoText, undoButton, dismissUndo);
    const anchor = content.querySelector("#siteLibraryInteractionStatus");
    content.insertBefore(toolbar, anchor); content.insertBefore(undo, anchor);
    const announce = (message) => { status.textContent = message || ""; };
    const protectedControls = "[data-library-site-id] .site-card-footer button, [data-library-site-id] .site-library-move, .site-library-group-nav-row .site-card-action, .site-library-open-group, #createSiteLibraryGroup, #pageAddSiteButton";
    function updateProtectedControls() {
      for (const control of root.querySelectorAll(protectedControls)) {
        if (state.active || state.busy) {
          if (!Object.hasOwn(control.dataset, "bulkOriginalDisabled")) control.dataset.bulkOriginalDisabled = String(control.disabled);
          control.disabled = true;
        } else if (Object.hasOwn(control.dataset, "bulkOriginalDisabled")) {
          control.disabled = control.dataset.bulkOriginalDisabled === "true";
          delete control.dataset.bulkOriginalDisabled;
        }
      }
      for (const handle of root.querySelectorAll("[data-site-drag-handle]")) handle.draggable = !state.active && !state.busy;
    }
    function decorateCards() {
      const sites = new Map(state.context.sites.map((site) => [site.id, site]));
      for (const card of root.querySelectorAll("[data-library-site-id]")) {
        const site = sites.get(card.dataset.librarySiteId);
        let label = card.querySelector(".site-bulk-choice");
        const open = card.querySelector(".site-card-open");
        if (!state.active || !site) {
          label?.remove(); card.classList.remove("is-bulk-selected", "is-bulk-outside");
          if (open && Object.hasOwn(open.dataset, "bulkBrowseTitle")) {
            open.title = open.dataset.bulkBrowseTitle; delete open.dataset.bulkBrowseTitle;
            open.removeAttribute("aria-pressed"); open.removeAttribute("aria-disabled"); open.removeAttribute("aria-label");
          }
          continue;
        }
        if (!label) {
          label = element("label", "site-bulk-choice");
          const checkbox = element("input"); checkbox.type = "checkbox"; checkbox.dataset.siteBulkCheckbox = site.id;
          const text = element("span"); label.append(checkbox, text); card.prepend(label);
        }
        const checkbox = label.querySelector("input");
        const outside = workspaceOf(site) !== state.context.workspaceId;
        checkbox.checked = state.ids.has(site.id); checkbox.disabled = state.busy || outside;
        checkbox.setAttribute("aria-label", `选择 ${site.name || "未命名站点"}`);
        label.querySelector("span").textContent = outside ? `请切换到${workspaceNames[workspaceOf(site)] || workspaceOf(site)}空间选择` : checkbox.checked ? "已选择" : "选择";
        label.title = outside ? "全部空间仅供浏览；批量管理只处理当前空间。" : `选择 ${site.name || "未命名站点"}`;
        card.classList.toggle("is-bulk-selected", checkbox.checked); card.classList.toggle("is-bulk-outside", outside);
        if (open) {
          if (!Object.hasOwn(open.dataset, "bulkBrowseTitle")) open.dataset.bulkBrowseTitle = open.title;
          open.title = outside ? label.title : `${checkbox.checked ? "取消选择" : "选择"} ${site.name || "未命名站点"}`;
          open.setAttribute("aria-label", open.title); open.setAttribute("aria-pressed", String(checkbox.checked));
          open.setAttribute("aria-disabled", String(state.busy || outside));
        }
      }
    }
    function render() {
      if (destroyed) return;
      const sites = state.selected();
      const workspace = workspaceNames[state.context.workspaceId] || state.context.workspaceId;
      toolbar.hidden = !state.active;
      root.classList.toggle("is-site-bulk-selecting", state.active);
      root.classList.toggle("is-site-bulk-busy", state.busy);
      root.dataset.siteSelectionActive = String(state.active || state.busy);
      entry.textContent = state.active ? "退出批量管理" : state.context.chromeAvailable ? "批量管理本地站点" : "批量管理";
      entry.setAttribute("aria-expanded", String(state.active)); entry.disabled = state.busy;
      count.textContent = `${workspace}空间 · 已选 ${sites.length} 项`;
      toolbar.setAttribute("aria-busy", String(state.busy));
      all.disabled = state.busy || !state.eligible().length || state.ids.size === state.eligible().length;
      clear.disabled = state.busy || !sites.length; exit.disabled = state.busy;
      const previousGroup = group.value;
      const choices = [{ id: "", name: "选择目标分组…" }, { id: "ungrouped", name: "未分组" }, ...state.context.groups];
      const signature = JSON.stringify(choices.map((item) => [item.id, item.name]));
      if (group.dataset.optionsSignature !== signature) {
        group.replaceChildren(...choices.map((item) => { const option = element("option", "", item.name); option.value = item.id; return option; }));
        group.dataset.optionsSignature = signature;
        group.value = choices.some((item) => item.id === previousGroup) ? previousGroup : "";
      }
      group.disabled = state.busy || !sites.length;
      move.disabled = state.busy || !sites.length || !group.value;
      pin.disabled = state.busy || !sites.some((site) => site.pinned === false);
      unpin.disabled = state.busy || !sites.some((site) => site.pinned !== false);
      const hasBuiltIn = sites.some((site) => site.source === "built-in");
      remove.disabled = state.busy || !sites.length || hasBuiltIn;
      remove.title = hasBuiltIn ? "内置站点不能删除，请先取消选中内置站点。" : "核对名称后删除所选站点";
      hint.textContent = `${state.context.allWorkspaces ? "全部空间视图中，" : ""}只处理${workspace}空间的当前筛选结果，含折叠分组；改变筛选或空间会清空选择。${hasBuiltIn ? " 选中项含内置站点，暂不能删除。" : ""}`;
      const dragHint = root.querySelector("#siteLibraryInteractionStatus");
      if (dragHint) dragHint.hidden = state.active || state.context.chromeSelected;
      undo.hidden = !undoRecord;
      undoButton.disabled = state.busy || !undoRecord;
      dismissUndo.disabled = state.busy;
      decorateCards(); updateProtectedControls();
    }
    function refresh() { const message = state.update(options.getContext?.() || {}); if (message) announce(message); render(); }
    function leave() {
      if (state.busy) { exitRequested = true; return false; }
      state.exit(); announce(""); render(); return true;
    }
    function setUndo(record) {
      clearTimeout(expiryTimer); expiryTimer = null;
      undoRecord = record || null;
      if (undoRecord) {
        const expires = typeof record.expiresAt === "number" ? record.expiresAt : Date.parse(record.expiresAt || "");
        if (Number.isFinite(expires) && expires <= Date.now()) undoRecord = null;
        else {
          const countLabel = Number.isInteger(record.count) && record.count > 0 ? ` · ${record.count} 项` : "";
          const deadline = Number.isFinite(expires) ? ` · 可撤销至 ${new Date(expires).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}` : "";
          undoText.textContent = `${record.label || "站点操作已完成"}${countLabel}${deadline}`;
          undoButton.title = "撤销本次运行中最近一次站点整理；不会重新打开已关闭网页";
          if (Number.isFinite(expires)) expiryTimer = setTimeout(() => setUndo(null), Math.min(2147483647, expires - Date.now()));
        }
      }
      render();
    }
    function reportError(error) { announce(error?.message || "操作未完成，请重试。"); options.onError?.(error); }
    async function execute(action) {
      let request;
      try {
        refresh(); request = state.begin(action, group.value);
        if (!request) return;
        render();
        if (action === "delete") {
          const confirmed = await options.onConfirmDelete?.({ sites: request.sites, count: request.sites.length, names: request.sites.map((site) => site.name || "未命名站点") });
          if (!confirmed) { announce("已取消删除。"); return; }
          const message = state.update(options.getContext?.() || {});
          if (request.key !== state.key || request.input.siteIds.some((id) => !state.ids.has(id))) { announce(message || "选择范围已改变，请重新核对后删除。"); return; }
        }
        announce(action === "delete" ? "正在删除所选站点…" : "正在保存所选站点…");
        const input = action === "delete" ? {
          ...request.input,
          confirmedSites: request.sites.map(({ id, name, url, workspaceId, updatedAt }) => ({ id, name, url, workspaceId, updatedAt })),
        } : request.input;
        const result = await options.onBatch(input);
        if (result?.undo) setUndo(result.undo);
        refresh();
        announce(action === "delete" ? `已删除 ${request.sites.length} 个站点。` : `已更新 ${request.sites.length} 个站点。`);
      } catch (error) { reportError(error); }
      finally {
        if (request) {
          state.busy = false;
          if (exitRequested) { exitRequested = false; leave(); } else render();
        }
      }
    }
    listen(entry, "click", () => { if (state.active) leave(); else { refresh(); state.enter(); announce("点击卡片或复选框选择站点。"); render(); all.focus(); } });
    listen(all, "click", () => { try { refresh(); state.selectAll(); announce(`已选择当前结果中的 ${state.ids.size} 个站点。`); render(); } catch (error) { reportError(error); } });
    listen(clear, "click", () => { state.clear(); announce("已清空选择。"); render(); });
    listen(exit, "click", () => { if (leave()) entry.focus(); });
    listen(group, "change", render);
    for (const [node, action] of [[move, "move"], [pin, "pin"], [unpin, "unpin"], [remove, "delete"]]) listen(node, "click", () => void execute(action));
    listen(root, "change", (event) => {
      const input = event.target.closest?.("[data-site-bulk-checkbox]");
      if (!input) return;
      try { if (state.toggle(input.dataset.siteBulkCheckbox, input.checked)) announce(`已选 ${state.ids.size} 个站点。`); render(); } catch (error) { render(); reportError(error); }
    });
    listen(root, "click", (event) => {
      if (!state.active && !state.busy) return;
      const card = event.target.closest?.("[data-library-site-id]");
      if (!card || !root.contains(card) || event.target.closest?.(".site-bulk-choice")) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (state.busy || event.target.closest?.(".site-card-footer")) return;
      try {
        if (state.toggle(card.dataset.librarySiteId)) { announce(`已选 ${state.ids.size} 个站点。`); render(); }
        else announce("请先切换到这个站点所属的空间，再进行批量管理。");
      } catch (error) { reportError(error); }
    }, true);
    listen(root, "contextmenu", (event) => {
      if ((state.active || state.busy) && event.target.closest?.("[data-library-site-id]")) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    listen(root, "dragstart", (event) => {
      if (state.active || state.busy) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    listen(root, "keydown", (event) => {
      if (event.key === "Escape" && state.active && !state.busy) { event.preventDefault(); event.stopPropagation(); leave(); entry.focus(); }
    });
    listen(undoButton, "click", async () => {
      if (state.busy || !undoRecord) return;
      state.busy = true; render();
      try { await options.onUndo?.(); setUndo(null); refresh(); announce("已撤销上一步站点操作。"); }
      catch (error) { reportError(error); }
      finally { state.busy = false; if (exitRequested) { exitRequested = false; leave(); } else render(); }
    });
    listen(dismissUndo, "click", () => setUndo(null));
    const controller = { refresh, exit: leave, isSelecting: () => state.active, isBusy: () => state.busy, setUndo,
      destroy: () => {
        destroyed = true; clearTimeout(expiryTimer); listeners.forEach((removeListener) => removeListener());
        state.busy = false; state.exit(); updateProtectedControls(); decorateCards();
        root.classList.remove("is-site-bulk-selecting", "is-site-bulk-busy"); delete root.dataset.siteSelectionActive;
        const dragHint = root.querySelector("#siteLibraryInteractionStatus"); if (dragHint) dragHint.hidden = false;
        entry.remove(); toolbar.remove(); undo.remove(); mounted.delete(root);
      } };
    mounted.set(root, controller); refresh(); return controller;
  }
  const api = { mount, SelectionState, MAX_SELECTION };
  if (typeof module === "object" && module.exports) module.exports = api;
  else scope.QiyeSiteLibrarySelection = api;
})(typeof window === "object" ? window : globalThis);
