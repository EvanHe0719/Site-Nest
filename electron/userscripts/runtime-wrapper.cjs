// This bootstrap runs in the isolated user-script world, never in Node. DOM
// changes and deliberate globalThis bypasses are not reversible; stopping only
// promises cleanup of these managed resources and revocation of the GM bridge.
function installLifecycle() {
  if (globalThis.__qiyeUserScriptLifecycle) return globalThis.__qiyeUserScriptLifecycle;
  const entries = new Map();
  let activeToken = null;
  const native = {
    setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis), clearInterval: globalThis.clearInterval.bind(globalThis),
    requestAnimationFrame: globalThis.requestAnimationFrame?.bind(globalThis), cancelAnimationFrame: globalThis.cancelAnimationFrame?.bind(globalThis),
    MutationObserver: globalThis.MutationObserver,
    addEventListener: globalThis.EventTarget?.prototype.addEventListener,
    removeEventListener: globalThis.EventTarget?.prototype.removeEventListener,
  };
  const sourceOwner = () => {
    // An async continuation no longer has an active synchronous scope. Its
    // sourceURL still identifies the originating wrapper, including after stop.
    if (activeToken && entries.has(activeToken)) return entries.get(activeToken);
    const stack = String(new Error().stack || "");
    const tokens = stack.matchAll(/qiye-userscript-runtime:([\w-]+)/g);
    let owner = null;
    // The shared interception functions themselves were compiled in the first
    // wrapper; the outer caller frames identify a later script's continuation.
    for (const match of tokens) if (entries.has(match[1])) owner = entries.get(match[1]);
    return owner;
  };
  const captureOf = (options) => typeof options === "boolean" ? options : options?.capture === true;
  const removeListener = (entry, record) => {
    native.removeEventListener.call(record.target, record.type, record.wrapped, record.capture);
    if (record.abort) native.removeEventListener.call(record.signal, "abort", record.abort);
    entry.listeners.delete(record);
  };
  if (native.addEventListener && native.removeEventListener) {
    const add = function(type, callback, options) {
      const entry = sourceOwner();
      if (!entry) return native.addEventListener.call(this, type, callback, options);
      if (!entry.active || !callback) return;
      const capture = captureOf(options);
      if ([...entry.listeners].some((item) => item.target === this && item.type === String(type) && item.callback === callback && item.capture === capture)) return;
      if (options?.signal?.aborted) return;
      const record = { target: this, type: String(type), callback, capture, signal: options?.signal };
      record.wrapped = function(...args) {
        if (options?.once) removeListener(entry, record);
        return entry.invoke(() => typeof callback === "function" ? callback.apply(this, args) : callback.handleEvent?.(...args), true);
      };
      native.addEventListener.call(this, type, record.wrapped, options);
      entry.listeners.add(record);
      if (record.signal) {
        record.abort = () => removeListener(entry, record);
        native.addEventListener.call(record.signal, "abort", record.abort, { once: true });
      }
    };
    const remove = function(type, callback, options) {
      const capture = captureOf(options);
      for (const entry of entries.values()) {
        for (const record of [...entry.listeners]) {
          if (record.target === this && record.type === String(type) && record.callback === callback && record.capture === capture) removeListener(entry, record);
        }
      }
      return native.removeEventListener.call(this, type, callback, options);
    };
    Object.defineProperty(globalThis.EventTarget.prototype, "addEventListener", { value: add, configurable: true, writable: true });
    Object.defineProperty(globalThis.EventTarget.prototype, "removeEventListener", { value: remove, configurable: true, writable: true });
  }
  const commands = new Map();
  Object.defineProperty(globalThis, "__qiyeUserScriptCommands", { value: {
    set: (key, callback) => commands.set(key, callback),
    invoke: async (key) => { const callback = commands.get(key); if (!callback) throw new Error("页面脚本命令已经失效"); return callback(); },
    clearToken: (token) => { for (const key of commands.keys()) if (key.startsWith(token + ":")) commands.delete(key); },
  }, configurable: false, enumerable: false, writable: false });
  const lifecycle = {
    create(token, report) {
      if (entries.has(token)) return entries.get(token);
      const entry = {
        active: true, timers: new Set(), intervals: new Set(), frames: new Set(), observers: new Set(), styles: new Set(), listeners: new Set(),
        longTaskCount: 0, firstExecutionDurationMs: 0, reported: false,
        assertActive() { if (!entry.active) throw new Error("用户脚本已停止"); },
        report() { if (entry.active && !entry.reported) { entry.reported = true; void Promise.resolve(report()).catch(() => undefined); } },
        invoke(callback, reportErrors = false) {
          if (!entry.active) return undefined;
          const previous = activeToken;
          activeToken = token;
          const started = performance.now();
          try {
            const value = callback();
            if (reportErrors && value?.then) void Promise.resolve(value).catch(() => entry.report());
            return value;
          } catch (error) {
            if (!reportErrors) throw error;
            entry.report();
            return undefined;
          } finally {
            if (performance.now() - started >= 50) entry.longTaskCount += 1;
            activeToken = previous;
          }
        },
        metrics() {
          return { firstExecutionDurationMs: entry.firstExecutionDurationMs, longTaskCount: entry.longTaskCount,
            timerCount: entry.timers.size + entry.intervals.size + entry.frames.size, observerCount: entry.observers.size,
            listenerCount: entry.listeners.size, styleCount: entry.styles.size };
        },
        stop() {
          if (!entry.active) return { stopped: true };
          entry.active = false;
          for (const id of entry.timers) native.clearTimeout(id);
          for (const id of entry.intervals) native.clearInterval(id);
          for (const id of entry.frames) native.cancelAnimationFrame?.(id);
          for (const observer of entry.observers) { try { observer.disconnect(); } catch {} }
          for (const record of [...entry.listeners]) { try { removeListener(entry, record); } catch {} }
          for (const style of entry.styles) { try { style.remove(); } catch {} }
          entry.timers.clear(); entry.intervals.clear(); entry.frames.clear(); entry.observers.clear(); entry.styles.clear(); entry.listeners.clear();
          globalThis.__qiyeUserScriptCommands.clearToken(token);
          return { stopped: true, metrics: entry.metrics() };
        },
        native,
      };
      // Keep a stopped tombstone for this document so late async continuations
      // are recognized by sourceOwner and cannot register new event listeners.
      entries.set(token, entry);
      return entry;
    },
    stop: (token) => entries.get(token)?.stop() || { stopped: false },
  };
  Object.defineProperty(globalThis, "__qiyeUserScriptLifecycle", { value: lifecycle, configurable: false, enumerable: false, writable: false });
  return lifecycle;
}

function runtimeWrapper(script, token) {
  const info = JSON.stringify({ script: { name: script.name, namespace: script.namespace, version: script.version, description: script.description } });
  return `(() => {
    'use strict';
    const runtimeToken = ${JSON.stringify(token)};
    const grants = new Set(${JSON.stringify(script.grants || [])});
    const host = globalThis.qiyeUserScriptHost;
    const lifecycle = (${installLifecycle.toString()})();
    const managed = lifecycle.create(runtimeToken, () => host.invoke(runtimeToken, 'runtime:error', {}));
    const requireGrant = (name) => { managed.assertActive(); if (!grants.has(name)) throw new Error('未批准权限：' + name); };
    const call = async (operation, payload = {}) => { managed.assertActive(); const result = await host.invoke(runtimeToken, operation, payload); managed.assertActive(); return result; };
    try {
      const cookieDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
      if (cookieDescriptor?.configurable) Object.defineProperty(Document.prototype, 'cookie', { configurable: true, get: () => '', set: () => { throw new Error('用户脚本不能访问 Cookie'); } });
      const valueDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
      if (valueDescriptor?.get && valueDescriptor?.set && valueDescriptor.configurable) Object.defineProperty(HTMLInputElement.prototype, 'value', {
        configurable: true,
        get() { return String(this.type || '').toLowerCase() === 'password' ? '' : valueDescriptor.get.call(this); },
        set(value) { if (String(this.type || '').toLowerCase() === 'password') throw new Error('用户脚本不能读写密码'); return valueDescriptor.set.call(this, value); }
      });
    } catch {}
    const GM_info = Object.freeze(${info});
    const GM_addStyle = (css) => { requireGrant('GM_addStyle'); const style = document.createElement('style'); style.textContent = String(css || '').slice(0, 100000); (document.head || document.documentElement).appendChild(style); managed.styles.add(style); return style; };
    const GM_getValue = async (key, fallback) => { requireGrant('GM_getValue'); const result = await call('storage:get', { key: String(key) }); return result.exists ? result.value : fallback; };
    const GM_setValue = async (key, value) => { requireGrant('GM_setValue'); return call('storage:set', { key: String(key), value }); };
    const GM_deleteValue = async (key) => { requireGrant('GM_deleteValue'); return call('storage:delete', { key: String(key) }); };
    const GM_listValues = async () => { requireGrant('GM_listValues'); return call('storage:list'); };
    const GM_registerMenuCommand = (name, callback) => { requireGrant('GM_registerMenuCommand'); if (typeof callback !== 'function') throw new Error('菜单命令需要回调'); const commandId = crypto.randomUUID(); globalThis.__qiyeUserScriptCommands.set(runtimeToken + ':' + commandId, () => { managed.assertActive(); return managed.invoke(callback); }); void call('menu:register', { commandId, name: String(name).slice(0, 100) }).catch(() => undefined); return commandId; };
    const GM_openInTab = async (url, options = {}) => { requireGrant('GM_openInTab'); return call('tab:open', { url: String(url), active: options?.active !== false }); };
    const GM_notification = async (details, title) => { requireGrant('GM_notification'); const input = typeof details === 'string' ? { text: details, title } : details || {}; return call('notification:show', { title: String(input.title || GM_info.script.name).slice(0, 120), text: String(input.text || '').slice(0, 500) }); };
    const GM_setClipboard = async (text, type = 'text/plain') => { requireGrant('GM_setClipboard'); return call('clipboard:set', { text: String(text).slice(0, 1048576), type: String(type || 'text/plain').slice(0, 80) }); };
    const GM_xmlhttpRequest = async (details = {}) => { requireGrant('GM_xmlhttpRequest'); try { const response = await call('network:request', { method: details.method, url: details.url, headers: details.headers, data: details.data, timeout: details.timeout }); managed.invoke(() => details.onload?.(response), true); return response; } catch (error) { managed.invoke(() => details.onerror?.({ error: 'request failed' }), true); throw error; } };
    const setTimeout = (callback, delay, ...args) => { managed.assertActive(); if (typeof callback !== 'function') throw new Error('定时器只接受函数'); const id = managed.native.setTimeout(() => { managed.timers.delete(id); managed.invoke(() => callback(...args), true); }, delay); managed.timers.add(id); return id; };
    const clearTimeout = (id) => { managed.timers.delete(id); managed.intervals.delete(id); managed.native.clearTimeout(id); };
    const setInterval = (callback, delay, ...args) => { managed.assertActive(); if (typeof callback !== 'function') throw new Error('定时器只接受函数'); const id = managed.native.setInterval(() => managed.invoke(() => callback(...args), true), delay); managed.intervals.add(id); return id; };
    const clearInterval = (id) => { managed.intervals.delete(id); managed.timers.delete(id); managed.native.clearInterval(id); };
    const requestAnimationFrame = (callback) => { managed.assertActive(); if (typeof callback !== 'function' || !managed.native.requestAnimationFrame) throw new Error('动画回调不可用'); const id = managed.native.requestAnimationFrame((time) => { managed.frames.delete(id); managed.invoke(() => callback(time), true); }); managed.frames.add(id); return id; };
    const cancelAnimationFrame = (id) => { managed.frames.delete(id); managed.native.cancelAnimationFrame?.(id); };
    const NativeMutationObserver = managed.native.MutationObserver;
    const MutationObserver = NativeMutationObserver ? class extends NativeMutationObserver {
      constructor(callback) { managed.assertActive(); super((...args) => managed.invoke(() => callback(...args), true)); managed.observers.add(this); }
      observe(...args) { managed.assertActive(); managed.observers.add(this); return super.observe(...args); }
      disconnect() { managed.observers.delete(this); return super.disconnect(); }
    } : undefined;
    const started = performance.now();
    return call('runtime:ready').then(() => managed.invoke(() => (async function() {
${script.sourceCode}
    }).call(globalThis))).then(() => {
      managed.assertActive(); managed.firstExecutionDurationMs = performance.now() - started;
      return { ok: true, metrics: managed.metrics() };
    }).catch(() => ({ ok: false, stopped: !managed.active, message: managed.active ? '用户脚本执行失败' : '用户脚本已停止', metrics: managed.metrics() }));
  })()
//# sourceURL=qiye-userscript-runtime:${token}`;
}

function stopRuntimeCode(tokens) {
  return `(() => { const tokens = ${JSON.stringify(tokens)}; for (const token of tokens) { globalThis.__qiyeUserScriptLifecycle?.stop(token); globalThis.__qiyeUserScriptCommands?.clearToken(token); } return { cleaned: Boolean(globalThis.__qiyeUserScriptLifecycle) }; })()`;
}

module.exports = { runtimeWrapper, stopRuntimeCode };
