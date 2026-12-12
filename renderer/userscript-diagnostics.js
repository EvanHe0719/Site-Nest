(function (scope) {
  const labels = { running: "正在运行", success: "已运行", failure: "运行失败", timeout: "执行超时", stopped: "本页已停止", disabled: "已停用", blocked: "未运行", waiting: "等待刷新", denied: "权限未批准" };
  function filterExecutions(rows, filter = {}) {
    const host = String(filter.hostname || "").trim().toLowerCase();
    return (rows || []).filter(row => (!filter.scriptId || row.scriptId === filter.scriptId)
      && (!filter.status || (filter.status === "errors" ? ["failure", "timeout", "denied"].includes(row.status) : row.status === filter.status))
      && (!host || String(row.hostname || "").toLowerCase().includes(host)));
  }
  function relevantToPage(script) {
    return script.matched === true || script.canStop === true || script.requiresReload === true
      || ["running", "success", "failure", "timeout", "stopped", "denied"].includes(script.status);
  }
  function mount(options) {
    const root = document.getElementById("userScriptList");
    if (!root) return null;
    const node = (tag, text, className) => { const value = document.createElement(tag); if (text) value.textContent = text; if (className) value.className = className; return value; };
    const button = (text, run) => { const value = node("button", text, "secondary-button compact-button"); value.type = "button"; value.addEventListener("click", run); return value; };
    const panel = node("section", "", "userscript-diagnostics"); panel.id = "userScriptPageDiagnostics";
    const heading = node("div", "", "userscript-diagnostics-heading");
    const title = node("strong", "当前网页的脚本");
    const refresh = button("刷新状态", () => void load()); refresh.id = "refreshUserScriptPageStatus";
    heading.append(title, refresh);
    const summary = node("p", "尚未打开网页", "form-hint"); summary.id = "userScriptPageSummary"; summary.setAttribute("role", "status");
    const body = node("div", "", "userscript-diagnostics-body");
    const rows = node("div", "", "userscript-diagnostics-rows");
    const others = node("details", "", "userscript-other-page-scripts"); others.id = "userScriptOtherPageScripts";
    const otherSummary = node("summary"); const otherRows = node("div"); others.append(otherSummary, otherRows);
    body.append(rows, others); panel.append(heading, summary, body);
    (document.getElementById("userScriptLibraryControls") || root).before(panel);
    let sequence = 0, busy = false, timer, lastSnapshot = null;
    const render = snapshot => {
      lastSnapshot = snapshot;
      rows.replaceChildren(); otherRows.replaceChildren(); others.hidden = true;
      if (!snapshot?.hasPage) { summary.textContent = "先打开一个网页，即可查看匹配、权限及运行情况。"; return; }
      const scripts = snapshot.scripts || [];
      const relevant = scripts.filter(relevantToPage);
      summary.textContent = `${snapshot.hostname || "当前网页"} · ${relevant.length} 个相关脚本，${scripts.filter(item => ["running", "success"].includes(item.status)).length} 个运行中或已运行。停止资源不会自动撤销网页上的全部修改。`;
      others.hidden = relevant.length === scripts.length;
      otherSummary.textContent = `其他未匹配或已停用 (${scripts.length - relevant.length}) · 展开查看原因`;
      if (!relevant.length) rows.append(node("p", "当前网页没有匹配、运行或需要处理的脚本。", "form-hint"));
      for (const script of scripts) {
        const row = node("article", "", "userscript-diagnostic-row"); row.dataset.scriptStatus = script.status; row.dataset.scriptId = script.scriptId;
        const copy = node("div"); const name = node("strong", options.getScripts().find(item => item.id === script.scriptId)?.name || script.scriptId);
        const detail = node("small", `${labels[script.status] || script.status} · ${script.reason || ""}${script.requiresReload ? "；刷新后可恢复页面" : ""}`);
        copy.append(name, detail);
        const actions = node("div", "", "userscript-diagnostic-actions");
        if (script.canStop) actions.append(button("停止本页脚本", () => void act(script, false)));
        if (["running", "success", "failure", "timeout", "stopped"].includes(script.status)) actions.append(button("停用并刷新", () => void act(script, true)));
        actions.append(button("查看记录", () => { scriptFilter.value = script.scriptId; options.onFilterChange(); document.getElementById("userScriptExecutionList").scrollIntoView({ block: "nearest" }); }));
        for (const control of actions.querySelectorAll("button")) control.disabled = busy;
        row.append(copy, actions); (relevantToPage(script) ? rows : otherRows).append(row);
      }
    };
    async function load() {
      const intent = ++sequence;
      try { const snapshot = await options.api.getUserScriptPageStatus(); if (intent === sequence) render(snapshot); }
      catch (error) { if (intent === sequence) summary.textContent = error?.message || "无法读取当前网页，请重试。"; }
    }
    async function act(script, reload) {
      if (busy || !lastSnapshot) return;
      const snapshot = lastSnapshot;
      if (reload && !window.confirm(`停用“${options.getScripts().find(item => item.id === script.scriptId)?.name || "此脚本"}”并刷新当前网页？\n其他已打开页面中的该脚本也会停止。检测到未保存内容时不会刷新。`)) return;
      busy = true; render(snapshot);
      try {
        const result = await options.api.controlUserScriptPage({ action: reload ? "disable-reload" : "stop", scriptId: script.scriptId,
          tabId: snapshot.sessionId, contentsId: snapshot.contentsId, documentId: snapshot.documentId });
        if (result.snapshot) options.onSnapshot(result.snapshot);
        options.onNotice(result.message || (reload ? "脚本已停用" : "已停止可管理的脚本资源；需要时可刷新页面。"));
      } catch (error) { options.onError(error); }
      finally { busy = false; await load(); }
    }
    const filters = node("div", "", "userscript-log-filters");
    const scriptFilter = node("select"); scriptFilter.id = "userScriptLogScript"; scriptFilter.setAttribute("aria-label", "按脚本筛选执行记录");
    const statusFilter = node("select"); statusFilter.id = "userScriptLogStatus"; statusFilter.setAttribute("aria-label", "按执行状态筛选");
    for (const [value, label] of [["", "全部状态"], ["errors", "失败与拒绝"], ["success", "成功"], ["timeout", "超时"], ["running", "执行中"]]) { const option = node("option", label); option.value = value; statusFilter.append(option); }
    const hostFilter = node("input"); hostFilter.id = "userScriptLogHost"; hostFilter.placeholder = "按网站域名筛选"; hostFilter.setAttribute("aria-label", "按网站域名筛选执行记录");
    const count = node("small"); count.id = "userScriptLogCount"; count.setAttribute("role", "status");
    filters.append(scriptFilter, statusFilter, hostFilter, count); document.getElementById("userScriptExecutionList").before(filters);
    for (const control of [scriptFilter, statusFilter]) control.addEventListener("change", options.onFilterChange);
    hostFilter.addEventListener("input", options.onFilterChange);
    function updateScripts() {
      const selected = scriptFilter.value;
      scriptFilter.replaceChildren();
      for (const script of [{ id: "", name: "全部脚本" }, ...options.getScripts()]) { const option = node("option", script.name); option.value = script.id; scriptFilter.append(option); }
      scriptFilter.value = [...scriptFilter.options].some(option => option.value === selected) ? selected : "";
    }
    updateScripts();
    return { refresh: () => { clearTimeout(timer); ++sequence; timer = setTimeout(() => void load(), 100); }, updateScripts,
      filter: rows => { const matched = filterExecutions(rows, { scriptId: scriptFilter.value, status: statusFilter.value, hostname: hostFilter.value }); count.textContent = `${matched.length} / ${rows.length} 条（最近 1000 条内）`; return matched; },
      invalidate: () => { ++sequence; lastSnapshot = null; rows.replaceChildren(); otherRows.replaceChildren(); others.hidden = true; summary.textContent = "网页已变化，刷新后查看状态。"; }, labels };
  }
  const api = { mount, filterExecutions, relevantToPage, labels };
  if (typeof module === "object" && module.exports) module.exports = api; else scope.QiyeUserScriptDiagnostics = api;
})(typeof window === "object" ? window : globalThis);
