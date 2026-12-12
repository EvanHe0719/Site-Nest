(function (scope) {
  function hasIssues(script) {
    return Number(script.errorCount) > 0 || Boolean(script.disabledReason) || script.compatibility?.compatible === false;
  }
  function filterScripts(scripts, filters = {}) {
    const query = String(filters.search || "").trim().toLocaleLowerCase();
    return (scripts || []).filter(script => {
      if (Boolean(script.deletedAt) !== (filters.tab === "trash")) return false;
      if (filters.status === "enabled" && !script.enabled) return false;
      if (filters.status === "disabled" && script.enabled) return false;
      if (filters.status === "errors" && !hasIssues(script)) return false;
      if (filters.tagId && !(script.tagIds || []).includes(filters.tagId)) return false;
      const searchable = [script.name, ...(script.matches || []), ...(script.includes || []), ...(script.excludes || []), ...(script.blockedHosts || []), ...(script.approvedSites || [])];
      return !query || searchable.some(value => String(value || "").toLocaleLowerCase().includes(query));
    });
  }
  function mount(options = {}) {
    const doc = scope.document;
    const list = doc.getElementById("userScriptList");
    if (!list) return null;
    const node = (tag, text, className) => { const value = doc.createElement(tag); if (text) value.textContent = text; if (className) value.className = className; return value; };
    const controls = node("section", "", "userscript-library-controls"); controls.id = "userScriptLibraryControls"; controls.setAttribute("aria-label", "筛选脚本库");
    const tabs = node("div", "", "userscript-library-tabs"); tabs.setAttribute("role", "tablist"); tabs.setAttribute("aria-label", "脚本库分类");
    const tabButtons = ["installed", "trash"].map(tab => { const value = node("button"); value.type = "button"; value.dataset.scriptLibraryTab = tab; value.setAttribute("role", "tab"); value.setAttribute("aria-controls", "userScriptList"); tabs.append(value); return value; });
    const fields = node("div", "", "userscript-library-filters");
    const search = node("input"); search.id = "userScriptLibrarySearch"; search.type = "search"; search.placeholder = "搜索脚本名称或域名"; search.setAttribute("aria-label", "搜索脚本名称或域名");
    const status = node("select"); status.id = "userScriptLibraryStatus"; status.setAttribute("aria-label", "按脚本状态筛选");
    for (const [value, text] of [["all", "全部状态"], ["enabled", "已启用"], ["disabled", "已停用"], ["errors", "异常 / 需处理"]]) { const option = node("option", text); option.value = value; status.append(option); }
    const tags = node("select"); tags.id = "userScriptLibraryTag"; tags.setAttribute("aria-label", "按已有标签筛选脚本");
    const resetButton = node("button", "重置筛选", "secondary-button compact-button"); resetButton.type = "button"; resetButton.id = "resetUserScriptLibraryFilter";
    const count = node("p", "", "userscript-library-count"); count.id = "userScriptLibraryCount"; count.setAttribute("role", "status");
    fields.append(search, status, tags, resetButton); controls.append(tabs, fields, count); list.before(controls);
    const filters = { tab: "installed", search: "", status: "all", tagId: "" };
    const values = () => options.getScripts?.() || [];
    const changed = () => { update(); options.onChange?.(); };
    function reset(notify = true) {
      filters.search = ""; filters.status = "all"; filters.tagId = ""; search.value = ""; status.value = "all"; tags.value = "";
      if (notify) changed();
    }
    function update() {
      const scripts = values();
      const selectedTag = filters.tagId;
      tags.replaceChildren(); const allTags = node("option", "全部标签"); allTags.value = ""; tags.append(allTags);
      for (const tag of options.getTags?.() || []) {
        if (tag.deletedAt || !tag.id) continue;
        const option = node("option", tag.canonicalName || tag.name || tag.id); option.value = tag.id; tags.append(option);
      }
      if (![...tags.options].some(option => option.value === selectedTag)) filters.tagId = "";
      tags.value = filters.tagId;
      for (const value of tabButtons) {
        const isTrash = value.dataset.scriptLibraryTab === "trash"; const selected = value.dataset.scriptLibraryTab === filters.tab;
        value.textContent = `${isTrash ? "回收站" : "已安装"} (${scripts.filter(script => Boolean(script.deletedAt) === isTrash).length})`;
        value.setAttribute("aria-selected", String(selected)); value.tabIndex = selected ? 0 : -1;
      }
      const total = scripts.filter(script => Boolean(script.deletedAt) === (filters.tab === "trash")).length;
      count.textContent = `${filters.tab === "trash" ? "回收站" : "已安装"} · 显示 ${filterScripts(scripts, filters).length} / ${total} 个脚本`;
      resetButton.disabled = !filters.search && filters.status === "all" && !filters.tagId;
    }
    search.addEventListener("input", () => { filters.search = search.value; changed(); });
    search.addEventListener("keydown", event => { if (!scope.QiyeInputGuard.isComposing(event) && event.key === "Escape" && search.value) { event.preventDefault(); event.stopPropagation(); search.value = ""; filters.search = ""; changed(); } });
    status.addEventListener("change", () => { filters.status = status.value; changed(); });
    tags.addEventListener("change", () => { filters.tagId = tags.value; changed(); });
    resetButton.addEventListener("click", () => { reset(); search.focus(); });
    for (const value of tabButtons) value.addEventListener("click", () => { filters.tab = value.dataset.scriptLibraryTab; reset(false); changed(); });
    tabs.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault(); const index = event.key === "Home" ? 0 : event.key === "End" ? 1 : filters.tab === "installed" ? 1 : 0;
      tabButtons[index].click(); tabButtons[index].focus();
    });
    update();
    return { filter: (scripts = values()) => filterScripts(scripts, filters), update, reset,
      emptyMessage: () => values().some(script => Boolean(script.deletedAt) === (filters.tab === "trash"))
        ? "没有符合当前条件的脚本，请调整搜索或重置筛选。" : filters.tab === "trash" ? "回收站是空的，删除的脚本会显示在这里。" : "尚未安装用户脚本。",
      getFilters: () => ({ ...filters }) };
  }
  const api = { mount, filterScripts, hasIssues };
  if (typeof module === "object" && module.exports) module.exports = api; else scope.QiyeUserScriptLibrary = api;
})(typeof window === "object" ? window : globalThis);
