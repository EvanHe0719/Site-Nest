const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("siteNest", {
  exportEncryptedBackup: (input) => ipcRenderer.invoke("data-safety:export", input),
  previewEncryptedBackup: (input) => ipcRenderer.invoke("data-safety:preview", input),
  restoreEncryptedBackup: (input) => ipcRenderer.invoke("data-safety:restore", input),
  exportSafeDiagnostics: () => ipcRenderer.invoke("data-safety:diagnostics"),
});
