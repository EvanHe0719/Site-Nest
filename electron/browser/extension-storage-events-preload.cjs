// Electron 44 delivers native storage changes to extension documents, but not
// MV3 workers. Relay the native event, not vault state or an invented auth flag.
function installStorageEventRelay(worker) {
  const api = globalThis.chrome;
  if (!api?.runtime?.id || !api.storage?.onChanged) return;
  const portName = "qiye-native-storage-events-v1";
  const origin = `chrome-extension://${api.runtime.id}`;
  if (!worker) {
    if (globalThis.location?.origin !== origin || globalThis.top !== globalThis.window) return;
    let port;
    let reconnect;
    let stopped = false;
    const connect = () => {
      if (stopped) return;
      try { port = api.runtime.connect({ name: portName }); }
      catch { stopped = true; return; } // Extension unloaded; do not retry an invalid context.
      const current = port;
      current.onDisconnect.addListener(() => {
        // Consume lastError without logging extension data.
        void api.runtime.lastError;
        if (port === current) port = null;
        if (!stopped) reconnect = setTimeout(connect, 250);
      });
    };
    const relay = (changes, area) => {
      try { port?.postMessage({ changes, area }); } catch { /* Worker restart reconnects. */ }
    };
    api.storage.onChanged.addListener(relay);
    connect();
    globalThis.addEventListener("pagehide", () => {
      stopped = true;
      clearTimeout(reconnect);
      api.storage.onChanged.removeListener(relay);
      port?.disconnect();
      port = null;
    }, { once: true });
    return;
  }

  const ports = new Set();
  const dispatchers = new Map();
  for (const [name, event] of [["all", api.storage.onChanged],
    ...["local", "session", "sync", "managed"].map(area => [area, api.storage[area]?.onChanged])]) {
    if (!event) continue;
    // sync/managed may alias local in the compatibility layer.
    let dispatch = dispatchers.get(event);
    if (!dispatch) {
      const listeners = new Set();
      const nativeAdd = event.addListener.bind(event);
      const nativeRemove = event.removeListener.bind(event);
      event.addListener = listener => {
        if (typeof listener !== "function") throw new TypeError("Expected a listener");
        if (!listeners.has(listener)) { listeners.add(listener); nativeAdd(listener); }
      };
      event.removeListener = listener => { listeners.delete(listener); nativeRemove(listener); };
      event.hasListener = listener => listeners.has(listener);
      event.hasListeners = () => listeners.size > 0;
      dispatch = (...args) => {
        for (const listener of [...listeners]) {
          try { listener(...args); } catch { /* One extension listener must not block others. */ }
        }
      };
      dispatchers.set(event, dispatch);
    }
    dispatchers.set(name, dispatch);
  }
  api.runtime.onConnect.addListener(port => {
    if (port.name !== portName || port.sender?.id !== api.runtime.id ||
      port.sender?.origin !== origin || ("frameId" in port.sender && port.sender.frameId !== 0)) return;
    ports.add(port);
    port.onDisconnect.addListener(() => ports.delete(port));
    port.onMessage.addListener(message => {
      // Every document receives the same native event. One live document leads;
      // closing it transfers leadership without duplicating changes per window.
      if (ports.values().next().value !== port || !["local", "session", "sync", "managed"].includes(message?.area) ||
        !message.changes || typeof message.changes !== "object" || Array.isArray(message.changes)) return;
      dispatchers.get("all")?.(message.changes, message.area);
      dispatchers.get(message.area)?.(message.changes);
    });
  });
}

if (typeof process !== "undefined" && ["renderer", "service-worker"].includes(process.type)) {
  const worker = process.type === "service-worker";
  if (worker || globalThis.location?.protocol === "chrome-extension:") {
    require("electron").contextBridge.executeInMainWorld({ func: installStorageEventRelay, args: [worker] });
  }
}

if (typeof module !== "undefined") module.exports = { installStorageEventRelay };
