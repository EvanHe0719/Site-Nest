(function (scope) {
  function unwrap(result) {
    if (result?.ok === false) throw Object.assign(new Error(result.error?.message || "无法更新脚本设置"), { code: result.error?.code });
    return result;
  }
  function selectedWorkspaces(settings) {
    return settings.workspaceIds?.length ? [...settings.workspaceIds] : (settings.workspaces || []).map(item => item.id);
  }
  function parseBlockedHosts(text) {
    const hosts = [];
    for (const entry of String(text || "").split(/[\n,，]/).map(value => value.trim()).filter(Boolean)) {
      if (entry.length > 300 || /[\s/?#@*%\\]/.test(entry)) throw new Error(`“${entry}”不是精确域名。请只填域名或 IP，不含网址、路径、端口或通配符。`);
      let hostname;
      const input = entry.replace(/\.$/, "").toLowerCase();
      const address = input.startsWith("[") && input.endsWith("]") ? input.slice(1, -1) : input;
      try { hostname = new URL(`http://${input.includes(":") ? `[${address}]` : input}`).hostname; } catch { throw new Error(`请检查域名“${entry}”。`); }
      if (!hostname || (!hostname.startsWith("[") && (hostname.length > 253 || !hostname.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))))) throw new Error(`请检查域名“${entry}”。`);
      if (!hosts.includes(hostname)) hosts.push(hostname);
    }
    if (hosts.length > 100) throw new Error("最多可排除 100 个精确域名。");
    return hosts;
  }
  function scopeChanges(settings, input) {
    const before = selectedWorkspaces(settings), after = input.workspaceIds;
    const names = ids => ids.map(id => settings.workspaces.find(item => item.id === id)?.name || id).join("、");
    const lines = [];
    if ([...before].sort().join("\n") !== [...after].sort().join("\n")) lines.push(`空间：${names(before)} → ${names(after)}`);
    const added = input.blockedHosts.filter(host => !(settings.blockedHosts || []).includes(host));
    const removed = (settings.blockedHosts || []).filter(host => !input.blockedHosts.includes(host));
    if (added.length) lines.push(`新增排除：${added.join("、")}`);
    if (removed.length) lines.push(`移除排除：${removed.join("、")}`);
    return lines;
  }
  let mounted;
  function mount(options = {}) {
    if (mounted) return mounted;
    const doc = scope.document, api = options.api || scope.siteNest;
    const node = (tag, text, className) => { const value = doc.createElement(tag); if (text) value.textContent = text; if (className) value.className = className; return value; };
    const button = (id, text, className = "secondary-button compact-button") => { const value = node("button", text, className); value.id = id; value.type = "button"; return value; };
    const modal = node("div", "", "modal-backdrop userscript-settings-backdrop"); modal.id = "userScriptSettingsModal";
    const card = node("section", "", "modal-card userscript-settings-card"); card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-labelledby", "userScriptSettingsTitle");
    const header = node("header", "", "modal-header"); const title = node("h2", "网站与空间"); title.id = "userScriptSettingsTitle";
    const closeButton = button("closeUserScriptSettings", "关闭"); header.append(title, closeButton);
    const hint = node("p", "这些设置控制脚本的运行网站与空间，不会扩大原脚本的网址匹配或权限。", "form-hint");
    const form = node("form"); form.id = "userScriptSettingsForm";
    const workspaceField = node("fieldset", "", "userscript-scope-workspaces"); workspaceField.append(node("legend", "允许运行的空间（至少选择一个）"));
    const workspaceOptions = node("div"); workspaceField.append(workspaceOptions, node("p", "全选表示全部空间，也包含以后新增的空间。", "form-hint"));
    const hostField = node("label", "", "userscript-settings-field"); hostField.htmlFor = "userScriptBlockedHosts"; hostField.append(node("strong", "排除网站"));
    const hosts = node("textarea"); hosts.id = "userScriptBlockedHosts"; hosts.rows = 4; hosts.spellcheck = false; hosts.placeholder = "example.com\naccounts.example.com"; hosts.setAttribute("aria-describedby", "userScriptBlockedHostsHint");
    const hostHint = node("small", "每行一个精确域名，不含端口、路径或通配符。example.com 不会排除 sub.example.com；子域需单独添加。"); hostHint.id = "userScriptBlockedHostsHint";
    hostField.append(hosts, hostHint);
    const addCurrent = button("addCurrentUserScriptBlockedHost", "添加当前网站到排除列表");
    const readonly = node("p", "内置脚本的空间与排除范围由应用管理；可以在下方查看并撤销已授予的网站权限。", "form-hint"); readonly.hidden = true;
    const rules = node("details", "", "userscript-source-rules"); rules.append(node("summary", "查看脚本原有匹配范围")); const ruleText = node("div"); rules.append(ruleText);
    const authorizationSection = node("section", "", "userscript-authorizations"); authorizationSection.append(node("h3", "已授予的网站权限"), node("p", "无需打开网站即可撤销。新增授权仍须通过原有的网站和敏感权限确认。", "form-hint"));
    const authorizations = node("div"); authorizations.id = "userScriptAuthorizations"; authorizationSection.append(authorizations);
    const issue = node("p", "", "userscript-settings-issue"); issue.id = "userScriptSettingsIssue"; issue.setAttribute("role", "alert"); issue.hidden = true;
    const reload = button("reloadUserScriptSettings", "重新读取设置"); reload.hidden = true;
    const footer = node("footer", "", "userscript-settings-footer"); const status = node("p", "", "form-hint"); status.id = "userScriptSettingsStatus"; status.setAttribute("role", "status");
    const save = button("saveUserScriptSettings", "核对并保存", "primary-button"); save.type = "submit"; footer.append(status, save);
    form.append(workspaceField, hostField, addCurrent, readonly, rules, authorizationSection, issue, reload, footer); card.append(header, hint, form); modal.append(card); doc.body.append(modal);
    let record = null, visible = false, busy = false, loading = false, conflict = false, request = 0, scriptId = "", trigger = null;
    const permissionNames = { site: "网站运行授权", "sensitive-site": "敏感网站高级授权", "localhost-connect": "本机网络访问授权" };
    const rawDraft = () => ({ workspaceIds: [...workspaceOptions.querySelectorAll("input:checked")].map(input => input.value), blockedText: hosts.value });
    const dirty = () => record?.editable && (rawDraft().workspaceIds.slice().sort().join("\n") !== selectedWorkspaces(record).sort().join("\n") || hosts.value.trim() !== (record.blockedHosts || []).join("\n"));
    function setIssue(error) {
      conflict = error?.code === "USERSCRIPT_SCOPE_CONFLICT";
      issue.textContent = conflict ? `${error.message} 当前输入已保留，请核对后重新读取设置。` : error?.message || "无法读取脚本设置，请重试。";
      issue.hidden = false; reload.hidden = false; options.onError?.(error); renderControls();
    }
    function currentHostname() {
      if (record?.currentHostname) return record.currentHostname;
      try { const value = new URL(options.getCurrentUrl?.() || ""); return /^https?:$/.test(value.protocol) ? value.hostname : ""; } catch { return ""; }
    }
    function renderControls() {
      const locked = busy || loading || !record;
      modal.setAttribute("aria-busy", String(busy || loading));
      workspaceField.disabled = locked || !record?.editable; hosts.disabled = locked || !record?.editable;
      addCurrent.disabled = locked || !record?.editable || !currentHostname();
      addCurrent.textContent = currentHostname() ? `添加当前网站：${currentHostname()}` : "当前没有可添加的网站";
      addCurrent.hidden = record?.editable === false;
      closeButton.disabled = busy; save.disabled = locked || !record?.editable || conflict || !dirty(); save.hidden = record?.editable === false;
      save.textContent = busy ? "正在处理…" : "核对并保存"; reload.disabled = busy || loading;
      for (const control of authorizations.querySelectorAll("button")) control.disabled = locked || conflict;
      if (loading) status.textContent = "正在读取网站与空间设置…";
      else if (busy) status.textContent = "正在更新，请稍候…";
      else if (dirty()) status.textContent = "有尚未保存的范围修改";
      else if (!issue.hidden) status.textContent = "请先处理上方提示";
      else if (!status.textContent || /正在|尚未保存|上方提示/.test(status.textContent)) status.textContent = "设置已读取";
    }
    function renderRecord(next, preservedDraft = null) {
      record = next; conflict = false; issue.hidden = true; reload.hidden = true;
      title.textContent = `网站与空间 · ${next.name}`;
      workspaceOptions.replaceChildren();
      const selected = preservedDraft?.workspaceIds || selectedWorkspaces(next);
      for (const workspace of next.workspaces || []) {
        const label = node("label"); const input = node("input"); input.type = "checkbox"; input.id = `userScriptScopeWorkspace-${workspace.id}`; input.value = workspace.id; input.checked = selected.includes(workspace.id);
        label.append(input, doc.createTextNode(workspace.name)); workspaceOptions.append(label);
      }
      hosts.value = preservedDraft ? preservedDraft.blockedText : (next.blockedHosts || []).join("\n"); readonly.hidden = next.editable;
      ruleText.replaceChildren();
      for (const [label, values] of [["匹配网址", next.matches], ["包含规则", next.includes], ["原有排除", next.excludes], ["浏览身份限制", next.browserProfileIds]]) {
        if (values?.length) ruleText.append(node("p", `${label}：${values.join("、")}`));
      }
      authorizations.replaceChildren();
      const permissions = (next.authorizations || []).filter(item => permissionNames[item.permission]);
      if (!permissions.length) authorizations.append(node("p", "尚未授予额外的网站权限。", "form-hint"));
      for (const permission of permissions) {
        const row = node("div", "", "userscript-authorization-row"); const copy = node("div"); copy.append(node("strong", permission.value), node("small", permissionNames[permission.permission]));
        const revoke = button("", "撤销授权"); revoke.dataset.revokeScriptPermission = permission.permission; revoke.dataset.permissionValue = permission.value; revoke.setAttribute("aria-label", `撤销 ${permission.value} 的${permissionNames[permission.permission]}`);
        revoke.addEventListener("click", () => void revokePermission(permission)); row.append(copy, revoke); authorizations.append(row);
      }
      renderControls();
    }
    async function read() {
      const intent = ++request; loading = true; renderControls();
      try { const value = unwrap(await api.getUserScriptSettings(scriptId)); if (!visible || intent !== request) return; status.textContent = "设置已读取"; renderRecord(value); }
      catch (error) { if (visible && intent === request) setIssue(error); }
      finally { if (intent === request) { loading = false; renderControls(); } }
    }
    async function revokePermission(permission) {
      if (busy || loading || conflict || !record) return;
      if (!scope.confirm(`撤销“${record.name}”对 ${permission.value} 的${permissionNames[permission.permission]}？\n\n该授权会立即失效，并停止这个脚本的现有实例。原有网页修改可能仍保留；当前范围输入会保留。`)) return;
      const preserved = rawDraft(); busy = true; renderControls();
      try {
        const result = unwrap(await api.revokeUserScriptAuthorization({ scriptId, revision: record.revision, permission: permission.permission, value: permission.value }));
        renderRecord(result.settings, preserved); status.textContent = result.message || "授权已撤销";
        if (result.snapshot) options.onSnapshot?.(result.snapshot); options.onNotice?.(result.message || "授权已撤销");
      } catch (error) { setIssue(error); }
      finally { busy = false; renderControls(); }
    }
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (busy || loading || conflict || !record?.editable) return;
      let input;
      try {
        input = { scriptId, revision: record.revision, workspaceIds: rawDraft().workspaceIds, blockedHosts: parseBlockedHosts(hosts.value) };
        if (!input.workspaceIds.length) throw new Error("请至少选择一个允许运行的空间。");
      } catch (error) { setIssue(error); return; }
      const changes = scopeChanges(record, input);
      if (!changes.length) { hosts.value = input.blockedHosts.join("\n"); status.textContent = "范围没有变化"; renderControls(); return; }
      if (!scope.confirm(`保存“${record.name}”的网站与空间设置？\n\n${changes.join("\n")}\n\n排除只影响列出的精确域名，不包含子域。现有实例会停止；刷新匹配网页后才会按新范围运行。原有网址匹配和权限审核仍然生效。`)) return;
      busy = true; renderControls();
      try {
        const result = unwrap(await api.saveUserScriptSettings(input)); renderRecord(result.settings); status.textContent = result.message || "范围已保存，刷新匹配网页后生效";
        if (result.snapshot) options.onSnapshot?.(result.snapshot); options.onNotice?.(result.message || "脚本范围已保存");
      } catch (error) { setIssue(error); }
      finally { busy = false; renderControls(); }
    });
    form.addEventListener("input", () => { if (!conflict) { issue.hidden = true; reload.hidden = true; } renderControls(); });
    addCurrent.addEventListener("click", () => {
      if (busy || loading || !record?.editable) return;
      const host = currentHostname(); if (!host) return;
      try { const values = parseBlockedHosts(hosts.value); if (!values.includes(host)) values.push(host); hosts.value = values.join("\n"); renderControls(); hosts.focus(); }
      catch (error) { setIssue(error); }
    });
    reload.addEventListener("click", () => {
      if (busy || loading) return;
      if (dirty() && !scope.confirm("重新读取会替换当前尚未保存的范围输入。确定放弃这些修改并读取最新设置吗？")) return;
      void read();
    });
    function close() {
      if (!visible || busy) return false;
      if (dirty() && !scope.confirm("网站与空间存在尚未保存的修改。确定放弃修改并关闭吗？")) return false;
      ++request; visible = false; loading = false;
      if (options.closeModal) options.closeModal(modal); else modal.classList.remove("is-open");
      trigger?.isConnected && trigger.focus(); return true;
    }
    async function open(id) {
      if (busy || (visible && !close())) return false;
      trigger = doc.activeElement; scriptId = id; record = null; conflict = false; issue.hidden = true; reload.hidden = true; visible = true;
      workspaceOptions.replaceChildren(); hosts.value = ""; authorizations.replaceChildren(); ruleText.replaceChildren(); title.textContent = "网站与空间"; rules.open = false;
      if (options.openModal) options.openModal(modal); else modal.classList.add("is-open");
      await read(); if (visible) closeButton.focus(); return true;
    }
    closeButton.addEventListener("click", close); modal.addEventListener("click", event => { if (event.target === modal) close(); });
    doc.addEventListener("keydown", event => {
      if (!visible || !modal.classList.contains("is-open") || scope.QiyeInputGuard.isComposing(event)) return;
      if (event.key === "Escape" && event.target.closest?.(".toast")) return;
      if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); close(); }
      if (event.key !== "Tab") return;
      const controls = [...card.querySelectorAll("button,input,textarea,select,summary")].filter(control => !control.disabled && control.getClientRects().length);
      if (!controls.length) { event.preventDefault(); return; }
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && (doc.activeElement === first || !card.contains(doc.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (doc.activeElement === last || !card.contains(doc.activeElement))) { event.preventDefault(); first.focus(); }
    }, true);
    mounted = { open, close, isOpen: () => visible, isBusy: () => busy || loading };
    return mounted;
  }
  const api = { mount, unwrap, selectedWorkspaces, parseBlockedHosts, scopeChanges };
  if (typeof module === "object" && module.exports) module.exports = api; else scope.QiyeUserScriptSettings = api;
})(typeof window === "object" ? window : globalThis);
