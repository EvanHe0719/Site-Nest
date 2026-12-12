(function (scope) {
  const MIME = "application/x-qiye-site-move";
  const hint = "拖动站点右下角的手柄可排序，或移入左侧分组。";

  function createSearchCollapseState() {
    let query = "";
    const collapsed = new Set();
    return {
      sync(value) {
        const next = String(value || "").trim().toLocaleLowerCase("zh-CN");
        if (next !== query) { query = next; collapsed.clear(); }
        return Boolean(query);
      },
      get active() { return Boolean(query); },
      isCollapsed(groupId) { return Boolean(query) && collapsed.has(groupId); },
      toggle(groupId) {
        if (!query) return false;
        if (collapsed.has(groupId)) collapsed.delete(groupId); else collapsed.add(groupId);
        return collapsed.has(groupId);
      },
      reveal(groupId) { collapsed.delete(groupId); },
    };
  }

  function captureFocus(root, source = root?.ownerDocument.activeElement) {
    if (!root || !source || !root.contains(source)) return null;
    const key = source.dataset?.siteLibraryFocus;
    const card = source.closest?.("[data-library-site-id]");
    const group = source.closest?.("[data-site-drop-group], .site-library-group-nav-row");
    if (!key && !card) return null;
    const scroll = root.closest(".page-scroll");
    return { source, key, siteId: card?.dataset.librarySiteId, checkbox: source.dataset?.siteBulkCheckbox,
      groupId: group?.dataset.siteDropGroup || group?.querySelector("[data-site-library-group]")?.dataset.siteLibraryGroup,
      scroll, scrollTop: scroll?.scrollTop, scrollLeft: scroll?.scrollLeft };
  }

  function restoreFocus(root, saved, options = {}) {
    if (!root || !saved || !root.getClientRects().length) return false;
    const doc = root.ownerDocument;
    const active = doc.activeElement;
    // Rendering replaces nodes synchronously. Never replace a newer user focus.
    if (active !== doc.body && active !== saved.source && active?.isConnected) return false;
    const visible = (node) => Boolean(node && !node.disabled && node.getClientRects().length);
    const keyed = [...root.querySelectorAll("[data-site-library-focus]")];
    const card = [...root.querySelectorAll("[data-library-site-id]")].find((node) => node.dataset.librarySiteId === saved.siteId);
    let target = keyed.find((node) => node.dataset.siteLibraryFocus === saved.key && visible(node));
    if (!target && saved.checkbox) target = card?.querySelector("[data-site-bulk-checkbox]");
    if (!visible(target)) target = card?.querySelector(".site-card-open");
    if (!visible(target)) target = keyed.find((node) => node.dataset.siteLibraryFocus === `heading:${saved.groupId}`);
    if (!visible(target)) target = keyed.find((node) => node.dataset.siteLibraryFocus === `filter:${saved.groupId}`);
    if (!visible(target)) target = keyed.find((node) => node.dataset.siteLibraryFocus === "filter:all");
    if (!visible(target)) return false;
    target.focus({ preventScroll: true });
    if (saved.scroll && !options.reveal) {
      saved.scroll.scrollTop = saved.scrollTop;
      saved.scroll.scrollLeft = saved.scrollLeft;
    }
    if (options.reveal && visible(card)) {
      card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      card.classList.add("is-site-move-revealed");
      scope.setTimeout(() => card.classList.remove("is-site-move-revealed"), 1800);
    }
    return true;
  }

  function beginFocusAction(root, source) {
    const saved = captureFocus(root, source);
    const doc = root.ownerDocument;
    let cancelled = !saved || doc.activeElement !== source;
    const onFocus = (event) => {
      if (event.target !== source && (!saved?.key || event.target.dataset?.siteLibraryFocus !== saved.key)) cancelled = true;
    };
    doc.addEventListener("focusin", onFocus, true);
    return { saved, current: () => !cancelled && Boolean(root.getClientRects().length),
      finish: () => doc.removeEventListener("focusin", onFocus, true) };
  }

  function planMove(snapshot, siteId, target, after = false) {
    const site = snapshot.sites?.find((item) => item.id === siteId);
    if (!site) return { error: "这个站点已不存在，请刷新后重试。" };
    const library = snapshot.uiSettings?.siteLibrary || { groups: [], assignments: {} };
    const workspaceId = site.workspaceId || "personal";
    let targetGroupId = target.groupId;
    const input = { siteId, workspaceId };
    if (target.siteId) {
      const anchor = snapshot.sites.find((item) => item.id === target.siteId);
      if (!anchor || anchor.id === site.id) return null;
      if ((anchor.workspaceId || "personal") !== workspaceId) return { error: "请在同一空间内调整站点顺序。" };
      if ((anchor.pinned !== false) !== (site.pinned !== false)) return { error: "置顶站点始终排在前面；可在同类站点之间排序，或拖到分组名称。" };
      targetGroupId = library.assignments?.[anchor.id] || "ungrouped";
      input[after ? "afterSiteId" : "beforeSiteId"] = anchor.id;
    }
    if (targetGroupId !== "ungrouped" && !library.groups?.some((group) => group.id === targetGroupId)) return null;
    if (!target.siteId && (library.assignments?.[site.id] || "ungrouped") === targetGroupId) return null;
    return { input: { ...input, targetGroupId } };
  }

  function init(options) {
    const root = options.root;
    if (!root || root.dataset.siteDragReady) return;
    root.dataset.siteDragReady = "true";
    let drag = null;
    let pending = false;
    let marker = null;
    let suppressClickUntil = 0;
    const announce = (message) => {
      const status = root.querySelector("#siteLibraryInteractionStatus");
      if (status) status.textContent = message || hint;
    };
    const clearMarker = () => {
      if (marker) {
        marker.classList.remove("is-site-drop-before", "is-site-drop-after", "is-site-drop-group");
        marker = null;
      }
    };
    const clearDrag = () => {
      clearMarker();
      root.querySelectorAll(".is-site-dragging").forEach((card) => card.classList.remove("is-site-dragging"));
      drag = null;
    };
    const locate = (event) => {
      if (!drag || pending) return null;
      const card = event.target.closest?.("[data-library-site-id]");
      if (card && root.contains(card)) {
        const rect = card.getBoundingClientRect();
        const list = Boolean(card.closest(".is-list"));
        const after = list ? event.clientY >= rect.top + rect.height / 2 : event.clientX >= rect.left + rect.width / 2;
        return { ...planMove(options.getSnapshot(), drag.siteId, { siteId: card.dataset.librarySiteId }, after), node: card, after, isCard: true };
      }
      const group = event.target.closest?.("[data-site-library-group], [data-site-drop-group]");
      if (!group || !root.contains(group)) return null;
      return { ...planMove(options.getSnapshot(), drag.siteId, { groupId: group.dataset.siteLibraryGroup || group.dataset.siteDropGroup }), node: group, isCard: false };
    };
    root.addEventListener("dragstart", (event) => {
      const handle = event.target.closest?.("[data-site-drag-handle]");
      if (!handle || pending || !event.dataTransfer) { event.preventDefault(); return; }
      const siteId = handle.dataset.siteDragHandle;
      if (!options.getSnapshot().sites?.some((site) => site.id === siteId)) { event.preventDefault(); return; }
      drag = { siteId, token: scope.crypto.randomUUID() };
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData(MIME, JSON.stringify(drag));
      const card = handle.closest("[data-library-site-id]");
      if (card) { event.dataTransfer.setDragImage(card, 24, 24); card.classList.add("is-site-dragging"); }
      announce("拖到站点前后调整顺序，或拖到分组名称；Esc 取消。");
    });
    root.addEventListener("dragover", (event) => {
      if (!drag || pending) return;
      const target = locate(event);
      clearMarker();
      event.preventDefault();
      if (!target?.input) {
        if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
        if (target?.error) announce(target.error);
        return;
      }
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      marker = target.node;
      marker.classList.add(target.isCard ? target.after ? "is-site-drop-after" : "is-site-drop-before" : "is-site-drop-group");
      announce(target.isCard ? "松开调整站点顺序。" : "松开移入这个分组；站点所属空间保持不变。");
    });
    root.addEventListener("dragleave", (event) => {
      if (!root.contains(event.relatedTarget)) clearMarker();
    });
    root.addEventListener("drop", async (event) => {
      if (!drag || pending) return;
      event.preventDefault();
      const target = locate(event);
      let payload;
      try { payload = JSON.parse(event.dataTransfer?.getData(MIME) || "null"); } catch { payload = null; }
      if (payload?.token !== drag.token || payload?.siteId !== drag.siteId || !target?.input) {
        clearDrag(); announce(target?.error || hint); return;
      }
      const siteId = drag.siteId;
      const focusAction = beginFocusAction(root, [...root.querySelectorAll("[data-site-drag-handle]")].find((node) => node.dataset.siteDragHandle === siteId));
      clearDrag();
      pending = true;
      suppressClickUntil = Date.now() + 350;
      root.setAttribute("aria-busy", "true");
      announce("正在保存站点位置…");
      try {
        await options.onMove(target.input, focusAction);
        announce("站点位置已保存。");
      } catch (error) {
        announce(error?.message || "未能保存位置，请重试。");
        options.onError?.(error);
      } finally {
        focusAction.finish();
        pending = false;
        root.removeAttribute("aria-busy");
      }
    });
    root.addEventListener("dragend", () => { clearDrag(); if (!pending) announce(hint); });
    root.addEventListener("click", (event) => {
      const handle = event.target.closest?.("[data-site-drag-handle]");
      if (handle || (Date.now() < suppressClickUntil && event.target.closest?.(".site-card-open"))) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (handle && !pending && Date.now() >= suppressClickUntil) options.onHandleClick?.(handle.dataset.siteDragHandle, handle);
      }
    }, true);
    scope.addEventListener("blur", () => { clearDrag(); if (!pending) announce(hint); });
    scope.addEventListener("keydown", (event) => {
      if (drag && event.key === "Escape") { clearDrag(); announce("已取消移动。"); }
    }, true);
  }

  const api = { init, planMove, captureFocus, restoreFocus, beginFocusAction, createSearchCollapseState };
  if (typeof module === "object" && module.exports) module.exports = api;
  else scope.QiyeSiteLibraryInteractions = api;
})(typeof window === "object" ? window : globalThis);
