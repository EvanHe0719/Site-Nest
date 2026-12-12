/* Kept separate from the app controller: all imported text is rendered as text,
   and all backup file operations remain in the trusted main process. */
(() => {
  const api = window.siteNest;
  // Settings cards are detached into the app registry before this script loads.
  const parent = (typeof settingsPanelCard === "function" ? settingsPanelCard("local-data") : null)?.querySelector(".settings-card-copy")
    || document.querySelector('[data-settings-panel="local-data"] .settings-card-copy');
  if (!parent || !api?.exportEncryptedBackup) return;
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const description = el("p", "加密备份包含站点与分组、日程、记录、对话、长期记忆、习惯、脚本和可迁移设置。网站登录、扩展密码库、API Key 和 Google 授权须在新电脑重新配置。");
  const actions = el("div", "", "settings-inline-actions");
  actions.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin-top:12px";
  const status = el("p", "备份包含私密对话及你主动保存的密码，请设置强密码并单独妥善保管。", "form-hint");
  status.setAttribute("role", "status");
  parent.append(description, actions, status);

  const modal = el("dialog");
  modal.id = "dataSafetyDialog";
  modal.style.cssText = "border:1px solid #dce5e2;border-radius:18px;padding:24px;width:min(680px,90vw);max-height:85vh;overflow:auto;color:inherit;background:#fff;box-shadow:0 20px 70px #0003";
  const title = el("h2");
  title.id = "dataSafetyDialogTitle";
  modal.setAttribute("aria-labelledby", title.id);
  const body = el("div");
  const label = el("label", "备份密码（至少 10 个字符）", "form-field");
  const password = el("input");
  password.type = "password"; password.minLength = 10; password.maxLength = 1024;
  password.autocomplete = "off"; password.spellcheck = false;
  password.style.cssText = "width:100%;box-sizing:border-box;margin-top:8px;padding:10px;border:1px solid #bacdc6;border-radius:8px";
  label.append(password);
  const confirmLabel = el("label", "再次输入密码", "form-field");
  const repeat = password.cloneNode();
  confirmLabel.append(repeat);
  const error = el("p", "", "form-hint"); error.setAttribute("role", "alert");
  const buttons = el("div", "", "modal-actions");
  const cancel = el("button", "取消", "secondary-button"); cancel.type = "button";
  const confirm = el("button", "继续", "primary-button"); confirm.type = "button";
  buttons.append(cancel, confirm);
  modal.append(title, body, label, confirmLabel, error, buttons);
  document.body.append(modal);
  let mode = "export", preview = null, pending = false;
  function close() { if (pending) return; modal.close(); password.value = ""; repeat.value = ""; preview = null; }
  cancel.addEventListener("click", close);
  modal.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
  const setBusy = (value) => { pending = value; confirm.disabled = value; cancel.disabled = value; password.disabled = value; repeat.disabled = value; };
  function open(action) {
    mode = action; preview = null; error.textContent = ""; body.replaceChildren();
    password.value = ""; repeat.value = ""; label.hidden = false; confirmLabel.hidden = action !== "export";
    password.readOnly = false; setBusy(false);
    title.textContent = action === "export" ? "导出加密备份" : "预览并恢复备份";
    body.append(el("p", action === "export" ? "只有输入这个密码才能在其他电脑恢复。栖页不保存密码，也不能找回。" : "先输入所选备份的密码，然后选择 .qiyebackup 文件。下一步会显示增删改数量，确认前不会修改数据。"));
    confirm.textContent = action === "export" ? "选择保存位置" : "选择文件并预览";
    modal.showModal(); password.focus();
  }
  function showPreview(result) {
    preview = result; mode = "restore"; body.replaceChildren();
    body.append(el("p", `${result.fileName} · ${result.createdAt ? new Date(result.createdAt).toLocaleString() : "日期未知"} · 栖页 ${result.appVersion || "未知版本"}`));
    const table = el("table"); table.style.cssText = "width:100%;border-collapse:collapse;font-size:13px;margin:14px 0";
    const head = el("tr"); for (const text of ["内容", "本机 → 备份", "新增 / 修改 / 移除"]) head.append(el("th", text));
    table.append(head);
    for (const row of result.rows) {
      const tr = el("tr");
      for (const text of [row.label, `${row.before} → ${row.after}`, `${row.added || 0} / ${row.changed || 0} / ${row.removed || 0}`]) { const td = el("td", text); td.style.padding = "5px"; tr.append(td); }
      table.append(tr);
    }
    body.append(table, el("p", result.warning), el("p", `不迁移：${result.exclusions.join("；")}。`));
    label.hidden = true; confirmLabel.hidden = true;
    confirm.textContent = "确认替换并保留回退备份";
  }
  confirm.addEventListener("click", async () => {
    if (pending) return;
    if (password.value.length < 10) { error.textContent = "请输入至少 10 个字符的备份密码。"; password.focus(); return; }
    if (mode === "export" && password.value !== repeat.value) { error.textContent = "两次密码不一致，请重新确认。"; return; }
    setBusy(true); error.textContent = "正在处理，请稍候…";
    try {
      if (mode === "export") {
        const result = await api.exportEncryptedBackup({ password: password.value });
        setBusy(false); close(); status.textContent = result.cancelled ? "已取消导出。" : `已导出：${result.fileName}。请将密码与备份分开保存。`;
      } else if (mode === "preview") {
        const result = await api.previewEncryptedBackup({ password: password.value });
        if (result.cancelled) { setBusy(false); close(); return; }
        showPreview(result); error.textContent = "预览有效期 10 分钟；本机数据变化后需重新预览。";
      } else {
        const result = await api.restoreEncryptedBackup({ previewId: preview.previewId, password: password.value });
        setBusy(false); close();
        status.textContent = `已恢复。回退备份：${result.recoveryPath}（与导入备份密码相同）。签到和脚本已暂停，请检查后开启。`;
        if (typeof applyReturnedState === "function") applyReturnedState(result.state);
        if (typeof renderAll === "function") renderAll();
      }
    } catch (caught) {
      error.textContent = String(caught?.message || "操作失败，当前数据未主动清空").replace(/^Error invoking remote method '[^']+': (?:Error: )?/, "");
    } finally { setBusy(false); }
  });
  for (const [id, text, action] of [["exportEncryptedBackupButton", "导出加密备份", "export"], ["previewEncryptedBackupButton", "选择备份恢复", "preview"]]) {
    const button = el("button", text, "secondary-button compact-button"); button.id = id; button.type = "button"; button.addEventListener("click", () => open(action)); actions.append(button);
  }
  const diagnostics = el("button", "导出脱敏诊断", "secondary-button compact-button");
  diagnostics.id = "exportSafeDiagnosticsButton"; diagnostics.type = "button";
  diagnostics.addEventListener("click", async () => {
    diagnostics.disabled = true;
    try { const result = await api.exportSafeDiagnostics(); status.textContent = result.cancelled ? "已取消导出诊断。" : `已导出：${result.fileName}。${result.privacy}`; }
    catch (caught) { status.textContent = String(caught?.message || "诊断导出失败"); }
    finally { diagnostics.disabled = false; }
  });
  actions.append(diagnostics);
})();
