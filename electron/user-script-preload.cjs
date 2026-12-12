const { contextBridge, ipcRenderer } = require("electron");

const USER_SCRIPT_WORLD_ID = 1001;
const COMPANION_WIDGET_WORLD_ID = 1002;

// Isolated preload owns only a dirty bit. Never read values, text, names or
// passwords, and never expose a clear-draft operation to the hosted website.
if (process.isMainFrame) {
  let dirty = false;
  const publish = () => ipcRenderer.send("browser:form-guard", { dirty });
  const edited = (event) => {
    if (!event.isTrusted || dirty) return;
    const field = event.composedPath().find(node => node?.matches?.("input, textarea, select, [contenteditable]:not([contenteditable='false'])"));
    if (!field || field.matches("input[type=button], input[type=submit], input[type=reset], input[type=hidden]")) return;
    dirty = true;
    publish();
  };
  document.addEventListener("input", edited, true);
  document.addEventListener("change", edited, true);
  // Submitting is not proof that the server saved the form. Only a new
  // document clears protection; SPA saves remain protected conservatively.
  window.addEventListener("pageshow", publish);
  publish();
}

contextBridge.exposeInIsolatedWorld(USER_SCRIPT_WORLD_ID, "qiyeUserScriptHost", {
  invoke: (token, operation, payload) => ipcRenderer.invoke("userscripts:runtime", {
    token,
    operation,
    payload,
  }),
});

contextBridge.exposeInIsolatedWorld(COMPANION_WIDGET_WORLD_ID, "qiyeCompanionHost", {
  onProgress: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("companion:chat-progress", listener);
    return () => ipcRenderer.removeListener("companion:chat-progress", listener);
  },
  invoke: (action, payload = {}) => ipcRenderer.invoke("companion:page-widget-action", {
    action,
    payload,
  }),
});
