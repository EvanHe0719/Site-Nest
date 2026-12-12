const { contextBridge } = require("electron");
contextBridge.executeInMainWorld({ func: () => {
  if (location.protocol !== "chrome-extension:") return;
  window.portEvents = [];
  const originalConnect = chrome.runtime.connect.bind(chrome.runtime);
  chrome.runtime.connect = (...args) => {
    const port = originalConnect(...args);
    window.portEvents.push({ name: port.name, event: "connect" });
    const post = port.postMessage.bind(port);
    port.postMessage = (...messages) => {
      try { return post(...messages); } catch (error) {
        window.portEvents.push({ name: port.name, event: "post-error", error: error.message });
        throw error;
      }
    };
    port.onDisconnect.addListener(() => window.portEvents.push({ name: port.name, event: "disconnect", error: chrome.runtime.lastError?.message }));
    return port;
  };
} });
