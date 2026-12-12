function registerUserScriptManagementIpc({ ipcMain, requireMainFrame, editor, sources, pageStatus, controlPage, settings }) {
  const guardedEditor = action => async (event, input) => {
    requireMainFrame(event);
    try { return await editor()[action](input, { owner: event.sender.id }); }
    catch (error) {
      const known = typeof error?.code === "string" && error.code.startsWith("USERSCRIPT_");
      return { ok: false, error: { code: known ? error.code : "USERSCRIPT_EDITOR_FAILED",
        message: known ? error.message : "脚本编辑未完成，请保留代码后重试", details: known ? error.details || null : null } };
    }
  };
  ipcMain.handle("userscripts:editor-read", guardedEditor("read"));
  ipcMain.handle("userscripts:editor-save-draft", guardedEditor("saveDraft"));
  ipcMain.handle("userscripts:editor-discard-draft", guardedEditor("discardDraft"));
  ipcMain.handle("userscripts:editor-review", guardedEditor("review"));
  ipcMain.handle("userscripts:cancel-review", (event, requestId) => {
    requireMainFrame(event);
    return sources().cancel({ owner: event.sender.id, requestId });
  });
  ipcMain.handle("userscripts:page-status", (event) => { requireMainFrame(event); return pageStatus(); });
  ipcMain.handle("userscripts:page-control", (event, input) => { requireMainFrame(event); return controlPage(input); });
  const guardedSettings = action => async (event, input) => {
    requireMainFrame(event);
    try { return await settings[action](input); }
    catch (error) {
      const known = typeof error?.code === "string" && error.code.startsWith("USERSCRIPT_");
      return { ok: false, error: { code: known ? error.code : "USERSCRIPT_SETTINGS_FAILED",
        message: known ? error.message : "脚本设置未完成，请重新读取后重试" } };
    }
  };
  ipcMain.handle("userscripts:settings-read", guardedSettings("read"));
  ipcMain.handle("userscripts:settings-save", guardedSettings("save"));
  ipcMain.handle("userscripts:revoke-authorization", guardedSettings("revoke"));
}

function assertReviewCurrent(review, state) {
  if (!review.updateOf) return;
  const current = state.userScripts.find(script => script.id === review.updateOf && !script.deletedAt);
  const base = review.baseScript;
  if (!current || !base || ["id", "sourceHash", "sourceType", "sourceUrl", "workspaceIds", "browserProfileIds", "deletedAt"]
    .some(field => JSON.stringify(current[field] ?? null) !== JSON.stringify(base[field] ?? null))) {
    throw new Error("脚本已被更新、移除或调整作用范围，请保留草稿并重新检查后再确认");
  }
}

module.exports = { registerUserScriptManagementIpc, assertReviewCurrent };
