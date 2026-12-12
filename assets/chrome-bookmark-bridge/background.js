/* The same runner is exercised with an isolated Chrome API fixture in unit tests. */
(function (root) {
  "use strict";
  const ENDPOINT = "http://127.0.0.1:43127";
  const STORE_KEY = "qiyeBookmarkBridge";
  const ALARM = "qiye-bookmark-sync";
  const NODE_KEYS = ["id", "parentId", "index", "title", "url", "folderType", "syncing", "unmodifiable"];
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const fault = (code) => Object.assign(new Error(code), { code });

  function nodeSnapshot(node, parentId, index) {
    if (!node || typeof node.id !== "string" || typeof node.title !== "string") throw fault("INVALID_TREE");
    const result = { id: node.id, parentId: parentId ?? node.parentId ?? null,
      index: Number.isInteger(index) ? index : Number.isInteger(node.index) ? node.index : 0, title: node.title };
    if (typeof node.url === "string") result.url = node.url;
    if (typeof node.folderType === "string") result.folderType = node.folderType;
    if (typeof node.syncing === "boolean") result.syncing = node.syncing;
    if (typeof node.unmodifiable === "string") result.unmodifiable = node.unmodifiable;
    return result;
  }

  function flattenTree(tree) {
    if (!Array.isArray(tree)) throw fault("INVALID_TREE");
    const nodes = [], seen = new Set();
    function visit(node, parentId, index, depth) {
      if (depth > 100 || nodes.length >= 50000 || seen.has(node.id)) throw fault("INVALID_TREE");
      seen.add(node.id);
      const item = nodeSnapshot(node, parentId, index);
      nodes.push(item);
      if (node.children !== undefined && !Array.isArray(node.children)) throw fault("INVALID_TREE");
      for (const [childIndex, child] of (node.children || []).entries()) visit(child, item.id, childIndex, depth + 1);
    }
    for (const [index, node] of tree.entries()) visit(node, null, index, 0);
    return nodes;
  }

  function equalNode(left, right) {
    return Boolean(left && right && NODE_KEYS.every((key) =>
      (left[key] === undefined ? null : left[key]) === (right[key] === undefined ? null : right[key])));
  }

  function subtree(nodes, id) {
    const children = new Map();
    for (const node of nodes) {
      if (!children.has(node.parentId)) children.set(node.parentId, []);
      children.get(node.parentId).push(node);
    }
    const result = [], visit = (current) => {
      if (result.length > nodes.length) throw fault("INVALID_TREE");
      result.push(current);
      for (const child of children.get(current.id) || []) visit(child);
    };
    const node = nodes.find((item) => item.id === id);
    if (node) visit(node);
    return result;
  }

  function managedNode(node, byId) {
    const seen = new Set();
    for (let current = node; current; current = byId.get(current.parentId)) {
      if (seen.has(current.id) || current.unmodifiable || current.readOnly) return true;
      seen.add(current.id);
    }
    return false;
  }

  function protectedNode(node, byId) {
    return !node || node.parentId === null || Boolean(node.folderType) || managedNode(node, byId) || byId.get(node.parentId)?.parentId === null;
  }

  function safeURL(value) {
    if (typeof value !== "string" || value.length > 8192) throw fault("UNSUPPORTED_URL");
    let url;
    try { url = new URL(value); } catch { throw fault("UNSUPPORTED_URL"); }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw fault("UNSUPPORTED_URL");
    return value;
  }

  function validateCommand(command, nodes) {
    if (!command || typeof command.id !== "string" || !command.id || command.id.length > 160 ||
      !["create", "update", "move", "remove", "restore"].includes(command.type)) throw fault("INVALID_COMMAND");
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const target = byId.get(command.nodeId);
    const parent = byId.get(command.parentId);
    const comparison = ["create", "restore"].includes(command.type) ? parent : target;
    if (!equalNode(comparison, command.expected)) throw fault("CHANGED");
    if (!["create", "restore"].includes(command.type) && protectedNode(target, byId)) throw fault("READ_ONLY");
    if (["create", "move", "restore"].includes(command.type)) {
      if (!parent || parent.url !== undefined || parent.parentId === null || managedNode(parent, byId)) throw fault("INVALID_PARENT");
      if (command.index !== undefined && (!Number.isInteger(command.index) || command.index < 0)) throw fault("INVALID_INDEX");
    }
    if (["create", "update"].includes(command.type)) {
      if ((command.type === "create" || command.title !== undefined) && (typeof command.title !== "string" || command.title.length > 4096)) throw fault("INVALID_TITLE");
      if (command.type === "update" && command.title === undefined && command.url === undefined) throw fault("INVALID_COMMAND");
      if (command.url !== undefined) safeURL(command.url);
      if (command.type === "update" && target.url === undefined && command.url !== undefined) throw fault("NODE_TYPE_CHANGED");
    }
    if (command.type === "move" && subtree(nodes, target.id).some((node) => node.id === parent.id)) throw fault("INVALID_PARENT");
    if (command.type === "remove") {
      const actual = subtree(nodes, target.id).sort((a, b) => a.id.localeCompare(b.id));
      if (actual.some((node) => protectedNode(node, byId))) throw fault("READ_ONLY");
      const expected = Array.isArray(command.expectedSubtree) ? [...command.expectedSubtree].sort((a, b) => String(a.id).localeCompare(String(b.id))) : [];
      if (actual.length !== expected.length || actual.some((node, index) => !equalNode(node, expected[index]))) throw fault("SUBTREE_CHANGED");
      for (const node of actual) if (node.url !== undefined) safeURL(node.url);
    }
    if (command.type === "restore") {
      const restored = command.subtree;
      if (!Array.isArray(restored) || !restored.length || restored.length > 50000) throw fault("INVALID_RESTORE");
      const ids = new Set(restored.map((node) => node.id));
      if (ids.size !== restored.length) throw fault("INVALID_RESTORE");
      const roots = restored.filter((node) => !ids.has(node.parentId));
      if (roots.length !== 1 || subtree(restored, roots[0].id).length !== restored.length) throw fault("INVALID_RESTORE");
      for (const node of restored) {
        if (typeof node.id !== "string" || typeof node.title !== "string" || node.title.length > 4096 || node.unmodifiable || node.folderType) throw fault("INVALID_RESTORE");
        if (node.url !== undefined) safeURL(node.url);
      }
    }
    return { target, parent };
  }

  function createBridge(chrome, options = {}) {
    const fetcher = options.fetch || root.fetch.bind(root);
    const uuid = options.uuid || (() => root.crypto.randomUUID());
    const now = options.now || Date.now;
    const schedule = options.schedule || setTimeout;
    const cancel = options.cancel || clearTimeout;
    let state, initialized, serial = Promise.resolve(), running = null, rerun = false, debounce = null, applying = false, importing = false;
    const enqueue = (operation) => { const result = serial.then(operation); serial = result.catch(() => undefined); return result; };
    const persist = async () => chrome.storage.local.set({ [STORE_KEY]: clone(state) });

    async function initialize() {
      if (!initialized) initialized = (async () => {
        await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
        const data = (await chrome.storage.local.get(STORE_KEY))[STORE_KEY];
        state = data && typeof data === "object" ? data : {};
        if (!state.clientId) state.clientId = uuid();
        if (state.inflight && !state.receipt) state.receipt = { id: uuid(), commandId: state.inflight.commandId, status: "uncertain", code: "INTERRUPTED" };
        state.inflight = null;
        state.status = state.token ? "waiting" : "unpaired";
        await persist();
        if (!await chrome.alarms.get(ALARM)) await chrome.alarms.create(ALARM, { periodInMinutes: 0.5 });
      })();
      return initialized;
    }

    async function request(path, body, token) {
      const controller = new AbortController();
      const timer = schedule(() => controller.abort(), 8000);
      try {
        const response = await fetcher(`${ENDPOINT}${path}`, { method: "POST", headers: {
          "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}),
        }, body: JSON.stringify(body), cache: "no-store", credentials: "omit", redirect: "error", signal: controller.signal });
        if (!response.ok) throw fault(response.status === 401 || response.status === 403 ? "AUTH_REQUIRED" : response.status === 429 ? "RATE_LIMITED" : "BRIDGE_REJECTED");
        const text = await response.text();
        if (text.length > 21 * 1024 * 1024) throw fault("INVALID_RESPONSE");
        let result;
        try { result = JSON.parse(text); } catch { throw fault("INVALID_RESPONSE"); }
        if (!result || typeof result !== "object" || Array.isArray(result)) throw fault("INVALID_RESPONSE");
        return result;
      } catch (error) { throw error.code ? error : fault("OFFLINE"); }
      finally { cancel(timer); }
    }

    async function execute(command) {
      let attempted = false;
      const receipt = { id: uuid(), commandId: command.id, status: "failed" };
      try {
        const nodes = flattenTree(await chrome.bookmarks.getTree());
        const { target } = validateCommand(command, nodes);
        state.inflight = { commandId: command.id };
        await persist();
        // Storage can be slow: do not apply a stale command if Chrome changed while it was being journaled.
        validateCommand(command, flattenTree(await chrome.bookmarks.getTree()));
        applying = true;
        const mutate = async (method, ...args) => { attempted = true; return chrome.bookmarks[method](...args); };
        if (command.type === "create") {
          await mutate("create", { parentId: command.parentId, title: command.title,
            ...(command.url !== undefined ? { url: command.url } : {}), ...(command.index !== undefined ? { index: command.index } : {}) });
        } else if (command.type === "update") {
          await mutate("update", command.nodeId, { ...(command.title !== undefined ? { title: command.title } : {}), ...(command.url !== undefined ? { url: command.url } : {}) });
        } else if (command.type === "move") {
          await mutate("move", command.nodeId, { parentId: command.parentId, ...(command.index !== undefined ? { index: command.index } : {}) });
        } else if (command.type === "remove") {
          await mutate(target.url === undefined ? "removeTree" : "remove", command.nodeId);
        } else {
          const oldIds = new Set(command.subtree.map((node) => node.id));
          const first = command.subtree.find((node) => !oldIds.has(node.parentId));
          const descendants = new Map();
          for (const node of command.subtree) {
            if (!descendants.has(node.parentId)) descendants.set(node.parentId, []);
            descendants.get(node.parentId).push(node);
          }
          for (const children of descendants.values()) children.sort((a, b) => a.index - b.index);
          const restore = async (node, parentId, index) => {
            const created = await mutate("create", { parentId, index, title: node.title, ...(node.url !== undefined ? { url: node.url } : {}) });
            const children = descendants.get(node.id) || [];
            for (const [childIndex, child] of children.entries()) await restore(child, created.id, childIndex);
          };
          await restore(first, command.parentId, command.index);
        }
        receipt.status = "applied";
      } catch (error) {
        receipt.status = attempted ? "uncertain" : ["CHANGED", "SUBTREE_CHANGED", "READ_ONLY", "NODE_TYPE_CHANGED"].includes(error.code) ? "conflict" : "failed";
        receipt.code = error.code || "CHROME_OPERATION_FAILED";
      } finally { applying = false; }
      state.receipt = receipt;
      state.inflight = null;
      await persist();
      return receipt;
    }

    async function cycle() {
      await initialize();
      if (!state.token) return publicStatus();
      try {
        for (let count = 0; count < 8; count++) {
          const nodes = flattenTree(await chrome.bookmarks.getTree());
          const sentReceipt = state.receipt;
          const result = await request("/v1/sync", { clientId: state.clientId, nodes, ...(sentReceipt ? { receipt: sentReceipt } : {}) }, state.token);
          if (sentReceipt && result.ackReceiptId === sentReceipt.id) { state.receipt = null; await persist(); }
          state.status = "connected"; state.lastSyncAt = now(); state.lastError = null; await persist();
          if (state.receipt) break;
          if (!result.command) break;
          if (sentReceipt && result.command.id === sentReceipt.commandId) {
            state.receipt = sentReceipt; await persist(); break;
          }
          await execute(result.command);
        }
      } catch (error) {
        state.status = error.code === "AUTH_REQUIRED" ? "auth-required" : "offline";
        state.lastError = error.code || "OFFLINE";
        await persist();
      }
      return publicStatus();
    }

    function sync() {
      if (running) { rerun = true; return running; }
      running = enqueue(cycle).finally(() => {
        running = null;
        if (rerun) { rerun = false; changed(); }
      });
      return running;
    }

    function changed() {
      if (applying) return;
      if (debounce) cancel(debounce);
      debounce = schedule(() => { debounce = null; void sync().catch(() => undefined); }, 450);
    }

    async function pair(code, label) {
      return enqueue(async () => {
        await initialize();
        if (typeof code !== "string" || !code.trim() || code.length > 128) throw fault("INVALID_CODE");
        const normalizedLabel = typeof label === "string" ? label.trim().slice(0, 80) : "Chrome";
        const result = await request("/v1/pair", { code: code.trim(), clientId: state.clientId, label: normalizedLabel || "Chrome" });
        if (typeof result.token !== "string" || result.token.length < 32 || result.token.length > 512) throw fault("INVALID_RESPONSE");
        state.token = result.token; state.label = normalizedLabel || "Chrome";
        state.status = "waiting"; state.lastError = null;
        await persist();
        changed();
        return publicStatus();
      });
    }

    async function disconnect() {
      return enqueue(async () => {
        await initialize();
        delete state.token;
        state.status = "unpaired";
        state.lastError = null;
        await persist();
        return publicStatus();
      });
    }

    function publicStatus() {
      return { status: state?.status || "unpaired", label: state?.label || "Chrome", lastSyncAt: state?.lastSyncAt || null,
        lastError: state?.lastError || null, pendingReceipt: Boolean(state?.receipt), connected: Boolean(state?.token) };
    }

    function register() {
      chrome.bookmarks.onCreated.addListener(() => { if (!importing) changed(); });
      chrome.bookmarks.onImportBegan?.addListener(() => { importing = true; });
      chrome.bookmarks.onImportEnded?.addListener(() => { importing = false; changed(); });
      for (const name of ["onChanged", "onMoved", "onRemoved", "onChildrenReordered"]) chrome.bookmarks[name]?.addListener(changed);
      chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === ALARM) void sync().catch(() => undefined); });
      chrome.runtime.onStartup.addListener(() => void sync().catch(() => undefined));
      chrome.runtime.onInstalled.addListener(() => void sync().catch(() => undefined));
      chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL("popup.html")) return false;
        const operation = message?.type === "pair" ? pair(message.code, message.label) : message?.type === "sync" ? sync() :
          message?.type === "disconnect" ? disconnect() : message?.type === "status" ? initialize().then(publicStatus) : null;
        if (!operation) return false;
        operation.then((status) => sendResponse({ ok: true, status }), (error) => sendResponse({ ok: false, code: error.code || "UNAVAILABLE" }));
        return true;
      });
      void sync().catch(() => undefined);
    }
    return { initialize, sync, pair, disconnect, changed, register, status: async () => { await initialize(); return publicStatus(); } };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { createBridge, flattenTree, equalNode, validateCommand, ENDPOINT, STORE_KEY };
  else if (root.chrome?.bookmarks) createBridge(root.chrome).register();
})(globalThis);
