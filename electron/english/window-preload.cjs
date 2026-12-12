const { contextBridge, ipcRenderer } = require("electron");

function subscription(channel, callback) {
  if (typeof callback !== "function") throw new Error("需要有效的事件回调。");
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("siteNest", {
  getEnglishLearning: () => ipcRenderer.invoke("english:snapshot"),
  submitEnglishPractice: input => ipcRenderer.invoke("english:practice", input),
  saveEnglishDraft: input => ipcRenderer.invoke("english:draft", input),
  getEnglishDraft: key => ipcRenderer.invoke("english:draft-get", key),
  getEnglishAIStatus: () => ipcRenderer.invoke("english:ai-status"),
  reviewEnglishPractice: input => ipcRenderer.invoke("english:review", input),
  cancelEnglishReview: requestId => ipcRenderer.invoke("english:cancel", requestId),
  chooseEnglishImport: () => ipcRenderer.invoke("english:import-choose"),
  confirmEnglishImport: input => ipcRenderer.invoke("english:import-confirm", input),
  saveEnglishImportTemplate: () => ipcRenderer.invoke("english:import-template"),
  getEnglishImportSources: () => ipcRenderer.invoke("english:import-sources"),
  openEnglishImportSource: sourceId => ipcRenderer.invoke("english:open-source", sourceId),
  openEnglishWindow: input => ipcRenderer.invoke("english:window-open", input),
  getEnglishWindowContext: () => ipcRenderer.invoke("english:window-context"),
  openEnglishMainSettings: () => ipcRenderer.invoke("english:main-settings"),
  onEnglishChanged: callback => subscription("english:changed", callback),
  onEnglishReviewProgress: callback => subscription("english:review-progress", callback),
  onEnglishWindowCloseBlocked: callback => subscription("english:window-close-blocked", callback),
});
