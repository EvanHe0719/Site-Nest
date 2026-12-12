function registerEnglishIpc({ ipcMain, requireTrusted, getStore, getReview, getAIStatus, getWindows, imports, notifyChanged, openMainSettings }) {
  const guarded = action => (event, input) => {
    requireTrusted(event);
    return action(event, input);
  };
  ipcMain.handle("english:snapshot", guarded(() => getStore().snapshot()));
  ipcMain.handle("english:practice", guarded((_event, input) => {
    const result = getStore().submit(input); notifyChanged({ type: "practice" }); return result;
  }));
  ipcMain.handle("english:draft", guarded((event, input) => {
    try {
      const result = getStore().draft(input);
      notifyChanged({ type: "draft", key: input.key, ownerId: event.sender.id });
      return result;
    } catch (error) {
      if (error?.code === "ENGLISH_DRAFT_CONFLICT") return { conflict: true, current: getStore().getDraft(input.key) };
      throw error;
    }
  }));
  ipcMain.handle("english:draft-get", guarded((_event, key) => getStore().getDraft(key)));
  ipcMain.handle("english:ai-status", guarded(() => getAIStatus()));
  ipcMain.handle("english:review", guarded((event, input) => getReview().run({ id: event.sender.id, send: value => {
    if (!event.sender.isDestroyed()) event.sender.send("english:review-progress", value);
  } }, input)));
  ipcMain.handle("english:cancel", guarded((event, requestId) => ({ cancelled: getReview().cancel(event.sender.id, requestId) })));
  ipcMain.handle("english:import-choose", guarded(event => imports.choose(event.sender.id)));
  ipcMain.handle("english:import-confirm", guarded((event, input) => {
    const result = imports.confirm(event.sender.id, input); notifyChanged({ type: "catalog" }); return result;
  }));
  ipcMain.handle("english:import-template", guarded(event => imports.template(event.sender.id)));
  ipcMain.handle("english:import-sources", guarded(() => imports.sources()));
  ipcMain.handle("english:open-source", guarded((_event, id) => imports.openSource(id)));
  ipcMain.handle("english:window-open", guarded((_event, input) => getWindows().open(input)));
  ipcMain.handle("english:window-context", guarded(event => getWindows().getContext(event)));
  ipcMain.handle("english:main-settings", guarded(() => openMainSettings()));
}
module.exports = { registerEnglishIpc };
