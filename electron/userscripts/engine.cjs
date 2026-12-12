const { randomUUID } = require("node:crypto");
const { connectPatternMatches, isSensitiveUserScriptUrl, userScriptMatches } = require("./matcher.cjs");
const { runtimeWrapper, stopRuntimeCode } = require("./runtime-wrapper.cjs");

const USER_SCRIPT_WORLD_ID = 1001;
const EXECUTION_TIMEOUT_MS = 3000;
const NETWORK_MAX_RESPONSE_BYTES = 1_048_576;
const NETWORK_MAX_REDIRECTS = 5;

function isLocalConnectHostname(hostname) {
  return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(String(hostname || "").toLowerCase());
}

function classifyConnectTarget(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { return { allowedProtocol: false, local: false, reason: "跨域请求 URL 无效" }; }
  const local = isLocalConnectHostname(url.hostname);
  const allowedProtocol = url.protocol === "https:" || (url.protocol === "http:" && local);
  return {
    allowedProtocol,
    local,
    hostname: url.hostname.toLowerCase().replace(/^\[|\]$/g, ""),
    protocol: url.protocol,
    reason: allowedProtocol ? (local ? "本机地址需要单独高级授权" : "") : "跨域请求只允许 HTTPS 或已批准的本机地址",
  };
}

async function readNetworkResponseWithLimit(response, maximumBytes = NETWORK_MAX_RESPONSE_BYTES) {
  const declaredLength = Number(response.headers?.get?.("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) throw new Error("跨域响应超过 1 MB 限制");
  const reader = response.body?.getReader?.();
  if (!reader) {
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > maximumBytes) throw new Error("跨域响应超过 1 MB 限制");
    return text;
  }
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      size += chunk.length;
      if (size > maximumBytes) {
        await reader.cancel?.();
        throw new Error("跨域响应超过 1 MB 限制");
      }
      chunks.push(chunk);
    }
  } finally {
    reader.releaseLock?.();
  }
  return Buffer.concat(chunks, size).toString("utf8");
}

function safeMessage(value, fallback = "用户脚本执行失败") {
  return String(value || fallback)
    .replace(/(?:Authorization:\s*|Bearer\s+|token[=:]\s*|cookie[=:]\s*)\S+/gi, "[REDACTED]")
    .replace(/https?:\/\/[^\s]+/gi, "[URL]")
    .slice(0, 300);
}

function safeJsonValue(value) {
  const serialized = JSON.stringify(value);
  if (serialized === undefined || serialized.length > 65_536) throw new Error("脚本存储值无效或过大");
  return JSON.parse(serialized);
}

function runtimeError(code, message) { return Object.assign(new Error(message), { code }); }
function bounded(operation, milliseconds, signal) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", aborted);
      if (error) reject(error); else resolve(result);
    };
    const aborted = () => finish(runtimeError("USERSCRIPT_STOPPED", "用户脚本已停止"));
    if (signal?.aborted) { aborted(); return; }
    signal?.addEventListener("abort", aborted, { once: true });
    timer = setTimeout(() => finish(runtimeError("USERSCRIPT_TIMEOUT", "用户脚本执行超时")), Math.max(1, milliseconds));
    Promise.resolve().then(() => {
      if (signal?.aborted) throw runtimeError("USERSCRIPT_STOPPED", "用户脚本已停止");
      return typeof operation === "function" ? operation() : operation;
    }).then((result) => finish(null, result), (error) => finish(error));
  });
}
class UserScriptEngine {
  constructor({ getState, updateState, recordExecution, openTab, showNotification, setClipboard, fetchFn, onCommandsChanged = () => undefined,
    executionTimeoutMs = EXECUTION_TIMEOUT_MS, commandTimeoutMs, cleanupTimeoutMs = 1000, batchTimeoutMs = 8000 } = {}) {
    Object.assign(this, { getState, updateState, recordExecution, openTab, showNotification, setClipboard, fetchFn, onCommandsChanged });
    this.executionTimeoutMs = Math.max(10, Number(executionTimeoutMs) || EXECUTION_TIMEOUT_MS);
    this.commandTimeoutMs = Math.max(10, Number(commandTimeoutMs) || this.executionTimeoutMs);
    this.cleanupTimeoutMs = Math.max(10, Math.min(2000, Number(cleanupTimeoutMs) || 1000));
    this.batchTimeoutMs = Math.max(10, Number(batchTimeoutMs) || 8000);
    this.runtimes = new Map();
    this.documents = new Map();
  }

  _document(contents) {
    if (!contents || contents.isDestroyed()) return null;
    if (!this.documents.has(contents.id)) this.documents.set(contents.id, { documentId: randomUUID(), statuses: new Map() });
    return this.documents.get(contents.id);
  }

  _isCurrent(contents, document) {
    return Boolean(contents && !contents.isDestroyed() && document && this.documents.get(contents.id) === document);
  }

  getDocumentId(contents) {
    return contents && !contents.isDestroyed() ? this.documents.get(contents.id)?.documentId || null : null;
  }

  _setStatus(contents, document, scriptId, status, reason, extras = {}) {
    if (this._isCurrent(contents, document)) document.statuses.set(scriptId, { scriptId, status, reason, ...extras });
  }

  _assertActive(runtime) {
    if (!runtime.active || !this._isCurrent(runtime.contents, runtime.document)) throw runtimeError("USERSCRIPT_STOPPED", "用户脚本运行凭证无效或页面已经关闭");
  }

  _revoke(runtime) {
    runtime.active = false;
    runtime.commands.clear();
    runtime.cancel.abort();
    for (const controller of runtime.networkControllers) controller.abort();
    runtime.networkControllers.clear();
    this.runtimes.get(runtime.contents.id)?.delete(runtime.token);
  }

  async _dispose(contents, tokens) {
    if (!tokens.length || !contents || contents.isDestroyed()) return false;
    try {
      const result = await bounded(() => contents.executeJavaScriptInIsolatedWorld(USER_SCRIPT_WORLD_ID, [{ code: stopRuntimeCode(tokens) }], false), this.cleanupTimeoutMs);
      return result?.cleaned === true;
    } catch { return false; }
  }

  cleanup(contents) {
    if (!contents) return;
    const runtimes = [...(this.runtimes.get(contents.id)?.values() || [])];
    for (const runtime of runtimes) this._revoke(runtime);
    this.runtimes.delete(contents.id);
    this.documents.delete(contents.id);
    this.onCommandsChanged(contents.id);
    // Callers use this from native navigation/destroyed events without awaiting.
    // Tokens are already revoked; old tokens cannot clean a new document's run.
    void this._dispose(contents, runtimes.map((runtime) => runtime.token)).catch(() => undefined);
  }

  async stopScript(contents, scriptId, options = {}) {
    const document = this._document(contents);
    if (options.documentId && options.documentId !== document?.documentId) throw new Error("页面已变化，请刷新脚本状态后重试");
    const runtimes = [...(this.runtimes.get(contents?.id)?.values() || [])].filter((runtime) => runtime.scriptId === scriptId);
    for (const runtime of runtimes) this._revoke(runtime);
    const previous = document?.statuses.get(scriptId);
    const stopped = runtimes.length > 0 || previous?.requiresReload === true;
    if (stopped && !["failure", "timeout"].includes(previous?.status)) this._setStatus(contents, document, scriptId, "stopped", "脚本权限已撤销，正在清理当前页面资源", { requiresReload: true });
    this.onCommandsChanged(contents?.id);
    const cleaned = await this._dispose(contents, runtimes.map((runtime) => runtime.token));
    const reason = !stopped ? "当前页面没有该脚本的运行实例" : cleaned ? "受管资源和权限已撤销；任意网页改动需刷新恢复" : "权限与请求已撤销，页面资源清理未确认，请刷新网页";
    if (stopped && !["failure", "timeout"].includes(document?.statuses.get(scriptId)?.status)) this._setStatus(contents, document, scriptId, "stopped", reason, { requiresReload: true });
    return { scriptId, stopped, cleaned, requiresReload: stopped, reason, documentId: document?.documentId || null };
  }

  async stopAll(contents, options = {}) {
    const document = this._document(contents);
    if (options.documentId && options.documentId !== document?.documentId) throw new Error("页面已变化，请刷新脚本状态后重试");
    const runtimes = [...(this.runtimes.get(contents?.id)?.values() || [])];
    for (const runtime of runtimes) {
      this._revoke(runtime);
      const previous = document?.statuses.get(runtime.scriptId);
      if (!["failure", "timeout"].includes(previous?.status)) this._setStatus(contents, document, runtime.scriptId, "stopped", "当前页面的受管脚本资源已停止；刷新可恢复网页", { requiresReload: true });
    }
    this.onCommandsChanged(contents?.id);
    const cleaned = await this._dispose(contents, runtimes.map((runtime) => runtime.token));
    if (!cleaned) {
      for (const runtime of runtimes) {
        if (!["failure", "timeout"].includes(document?.statuses.get(runtime.scriptId)?.status)) this._setStatus(contents, document, runtime.scriptId, "stopped", "权限与请求已撤销，页面资源清理未确认，请刷新网页", { requiresReload: true });
      }
    }
    const requiresReload = runtimes.length > 0 || [...(document?.statuses.values() || [])].some((item) => item.requiresReload === true);
    return { stopped: runtimes.length, cleaned, requiresReload, documentId: document?.documentId || null };
  }

  _matching(script, rawUrl, context, state) {
    if (script.deletedAt) return { matched: false, status: "disabled", reason: "脚本已删除" };
    if (!script.enabled) return { matched: false, status: "disabled", reason: script.disabledReason?.startsWith("连续严重错误") ? "脚本因连续错误已自动暂停" : "脚本已停用" };
    if (!script.compatibility?.compatible) return { matched: false, status: "blocked", reason: "脚本包含尚未支持的能力" };
    let hostname = "";
    try { hostname = new URL(rawUrl).hostname.toLowerCase(); } catch {}
    const sensitiveSiteApproved = (state.userScriptPermissions || []).some((item) => item.scriptId === script.id && item.permission === "sensitive-site" && item.value === hostname);
    const blockedHosts = (state.userScriptPermissions || []).filter((item) => item.scriptId === script.id && item.permission === "site-block").map((item) => item.value);
    const match = userScriptMatches(script, rawUrl, { ...context, sensitiveSiteApproved, blockedHosts });
    if (!match.matched) return { ...match, status: "blocked" };
    if (!this._permissionsApproved(state, script, rawUrl)) return { matched: false, status: "blocked", reason: "所需权限或当前网站授权尚未批准" };
    return { matched: true, status: "waiting", reason: "等待页面到达脚本运行时机" };
  }

  async getPageSnapshot(contents, context = {}, knownState) {
    const state = knownState || await this.getState();
    const document = this._document(contents);
    if (!document) return { hasPage: false, contentsId: contents?.id || null, documentId: null, sessionId: context.tabId || "", hostname: "", scripts: [] };
    const rawUrl = contents.getURL();
    let hostname = "";
    try { hostname = new URL(rawUrl).hostname; } catch {}
    return {
      hasPage: true, contentsId: contents.id, documentId: document.documentId, sessionId: context.tabId || "", hostname,
      scripts: (state.userScripts || []).filter((script) => !script.deletedAt).map((script) => {
        const match = this._matching(script, rawUrl, context, state);
        const runtime = [...(this.runtimes.get(contents.id)?.values() || [])].find((item) => item.scriptId === script.id && item.active);
        const status = document.statuses.get(script.id);
        return { scriptId: script.id, ...match, ...(status || {}), matched: match.matched, matchReason: match.reason,
          canStop: Boolean(runtime), requiresReload: status?.requiresReload === true, commandBusy: runtime?.commandBusy === true };
      }),
    };
  }

  commandsFor(contentsId) {
    return [...(this.runtimes.get(Number(contentsId))?.values() || [])].filter((runtime) => runtime.active).flatMap((runtime) =>
      [...runtime.commands.values()].map((command) => ({ scriptId: runtime.scriptId, scriptName: runtime.scriptName,
        commandId: command.commandId, name: command.name, busy: runtime.commandBusy === true })));
  }

  async _record(runtime, started, status, message, metrics = {}, deadline = Infinity) {
    if (!this.recordExecution) return;
    const record = { id: randomUUID(), scriptId: runtime.scriptId, sessionId: runtime.sessionId, hostname: runtime.hostname,
      startedAt: new Date(started).toISOString(), finishedAt: new Date().toISOString(), status, sanitizedMessage: message,
      durationMs: Date.now() - started, ...metrics };
    try { await bounded(() => this.recordExecution(record), Math.max(1, Math.min(500, deadline - Date.now()))); } catch {}
  }

  async executeCommand(contents, scriptId, commandId) {
    const runtime = [...(this.runtimes.get(contents?.id)?.values() || [])].find((item) => item.scriptId === scriptId && item.commands.has(commandId));
    if (!runtime) throw new Error("页面脚本命令已经失效");
    this._assertActive(runtime);
    if (runtime.commandBusy) throw runtimeError("USERSCRIPT_COMMAND_BUSY", "这个脚本的命令正在运行，请勿重复点击");
    runtime.commandBusy = true;
    this.onCommandsChanged(contents.id);
    const started = Date.now();
    let status = "success", message = "脚本菜单命令执行完成";
    try {
      const key = `${runtime.token}:${commandId}`;
      const result = await bounded(() => contents.executeJavaScriptInIsolatedWorld(USER_SCRIPT_WORLD_ID, [{ code: `globalThis.__qiyeUserScriptCommands?.invoke(${JSON.stringify(key)})` }], true), this.commandTimeoutMs, runtime.cancel.signal);
      this._assertActive(runtime);
      return result;
    } catch (error) {
      status = error?.code === "USERSCRIPT_TIMEOUT" ? "timeout" : error?.code === "USERSCRIPT_STOPPED" ? "disabled" : "failure";
      message = status === "timeout" ? "脚本菜单命令执行超时" : status === "disabled" ? "脚本菜单命令已停止" : "脚本菜单命令执行失败";
      this._revoke(runtime);
      this._setStatus(contents, runtime.document, scriptId, status === "disabled" ? "stopped" : status, message, { requiresReload: true });
      void this._dispose(contents, [runtime.token]);
      const code = ["USERSCRIPT_TIMEOUT", "USERSCRIPT_STOPPED"].includes(error?.code) ? error.code : "USERSCRIPT_COMMAND_FAILED";
      throw runtimeError(code, message);
    } finally {
      runtime.commandBusy = false;
      this.onCommandsChanged(contents.id);
      await this._record(runtime, started, status, message);
    }
  }

  async runAt(contents, context, runAt) {
    const document = this._document(contents);
    if (!document) return [];
    const rawUrl = contents.getURL();
    const deadline = Date.now() + this.batchTimeoutMs;
    const state = await bounded(() => this.getState(), this.batchTimeoutMs);
    if (!this._isCurrent(contents, document) || contents.getURL() !== rawUrl) return [];
    const scripts = (state.userScripts || []).filter((script) => script.runAt === runAt && this._matching(script, rawUrl, context, state).matched);
    const results = [];
    for (const script of scripts) {
      if (!this._isCurrent(contents, document) || contents.getURL() !== rawUrl) break;
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        this._setStatus(contents, document, script.id, "waiting", "本批脚本达到等待上限，刷新页面后可重试");
        results.push({ ok: false, scriptId: script.id, skipped: true, status: "waiting", reason: "批次等待超时" });
        continue;
      }
      // A previous script may have awaited for several seconds. Re-read the
      // library so a disable, permission change or deletion during that wait
      // cannot inject a candidate from the old batch snapshot.
      let currentState;
      try { currentState = await bounded(() => this.getState(), remaining); }
      catch {
        this._setStatus(contents, document, script.id, "waiting", "本批脚本达到等待上限，刷新页面后可重试");
        results.push({ ok: false, scriptId: script.id, skipped: true, status: "waiting", reason: "批次等待超时" });
        continue;
      }
      if (!this._isCurrent(contents, document) || contents.getURL() !== rawUrl) break;
      const currentScript = (currentState.userScripts || []).find((item) => item.id === script.id);
      const matchStarted = performance.now();
      if (!currentScript || currentScript.runAt !== runAt || !this._matching(currentScript, rawUrl, context, currentState).matched) continue;
      const matchDurationMs = performance.now() - matchStarted;
      results.push(await this._execute(contents, { ...context, matchDurationMs, document, deadline }, currentScript, currentState));
    }
    return results;
  }

  async runTemporary(contents, context, script) {
    if (!script || script.sourceType !== "builtIn") throw new Error("只允许临时运行内置脚本");
    const sensitive = isSensitiveUserScriptUrl(contents.getURL());
    if (sensitive.blocked) throw new Error(`敏感页面已阻止脚本：${sensitive.reason}`);
    return this._execute(contents, context, { ...script, enabled: true });
  }

  async _execute(contents, context, script, knownState = null) {
    const document = context.document || this._document(contents);
    if (!this._isCurrent(contents, document)) return { ok: false, scriptId: script.id, status: "stopped" };
    const existing = [...(this.runtimes.get(contents.id)?.values() || [])].find((item) => item.scriptId === script.id);
    if (existing) return { ok: true, scriptId: script.id, skipped: true, reason: "同一页面已注入" };
    if (document.statuses.get(script.id)?.requiresReload) return { ok: false, scriptId: script.id, skipped: true, reason: "脚本已停止或执行异常，刷新页面后可重试" };
    const runtime = {
      token: randomUUID(), contents, document, active: true, cancel: new AbortController(), networkControllers: new Set(), commandBusy: false,
      scriptId: script.id, scriptName: script.name, sessionId: context.tabId || "", workspaceId: context.workspaceId,
      browserProfileId: context.browserProfileId, persistentPartition: context.persistentPartition || context.partition || null,
      hostname: new URL(contents.getURL()).hostname, grants: new Set(script.grants || []), connects: new Set(script.connects || []),
      localhostConnects: new Set((knownState?.userScriptPermissions || []).filter((item) => item.scriptId === script.id && item.permission === "localhost-connect").map((item) => item.value)),
      commands: new Map(),
    };
    if (!this.runtimes.has(contents.id)) this.runtimes.set(contents.id, new Map());
    this.runtimes.get(contents.id).set(runtime.token, runtime);
    this._setStatus(contents, document, script.id, "running", "脚本首次执行中");
    const started = Date.now();
    let status = "success", message = "脚本执行完成", metrics = {};
    try {
      const remaining = Math.min(this.executionTimeoutMs, (context.deadline || Infinity) - Date.now());
      const result = await bounded(() => contents.executeJavaScriptInIsolatedWorld(USER_SCRIPT_WORLD_ID, [{ code: runtimeWrapper(script, runtime.token), url: `qiye-userscript://${script.id}` }], false), remaining, runtime.cancel.signal);
      this._assertActive(runtime);
      metrics = result?.metrics || {};
      if (!result?.ok) throw new Error("用户脚本执行失败");
      if (!runtime.callbackErrorReported) this._setStatus(contents, document, script.id, "success", "已在当前页面运行", { requiresReload: false });
      return { ok: true, scriptId: script.id };
    } catch (error) {
      status = error?.code === "USERSCRIPT_TIMEOUT" ? "timeout" : error?.code === "USERSCRIPT_STOPPED" ? "disabled" : "failure";
      message = status === "timeout" ? "用户脚本执行超时" : status === "disabled" ? "用户脚本已停止" : "用户脚本执行失败";
      this._revoke(runtime);
      this._setStatus(contents, document, script.id, status === "disabled" ? "stopped" : status, message, { requiresReload: true });
      this.onCommandsChanged(contents.id);
      void this._dispose(contents, [runtime.token]);
      return { ok: false, scriptId: script.id, status, message };
    } finally {
      await this._record(runtime, started, status, message, {
        matchDurationMs: context.matchDurationMs ?? null, injectionDurationMs: Date.now() - started,
        firstExecutionDurationMs: metrics.firstExecutionDurationMs ?? null, longTaskCount: metrics.longTaskCount ?? null,
        observerCount: metrics.observerCount ?? null, timerCount: metrics.timerCount ?? null,
      }, context.deadline);
    }
  }
  _permissionsApproved(state, script, rawUrl = "") {
    const approved = new Set(state.userScriptPermissions.filter((item) => item.scriptId === script.id).map((item) => `${item.permission}:${item.value}`));
    let siteApproved = true;
    if (script.sourceType === "builtIn") {
      try { siteApproved = approved.has(`site:${new URL(rawUrl).hostname.toLowerCase()}`); }
      catch { siteApproved = false; }
    }
    return siteApproved && (script.grants || []).every((grant) => approved.has(`grant:${grant}`)) &&
      (script.connects || []).every((connect) => approved.has(`connect:${connect}`));
  }

  async handleRuntimeRequest(sender, request = {}) {
    const runtime = this.runtimes.get(sender.id)?.get(String(request.token || ""));
    if (!runtime) throw new Error("用户脚本运行凭证无效或页面已经关闭");
    this._assertActive(runtime);
    const operation = String(request.operation || "");
    const payload = request.payload && typeof request.payload === "object" ? request.payload : {};
    if (operation === "runtime:ready") return { ready: true };
    if (operation === "runtime:error") {
      if (!runtime.callbackErrorReported) {
        runtime.callbackErrorReported = true;
        this._setStatus(sender, runtime.document, runtime.scriptId, "failure", "脚本后台回调执行失败", { requiresReload: true });
        await this._record(runtime, Date.now(), "failure", "脚本后台回调执行失败");
      }
      return { ok: true };
    }
    if (operation.startsWith("storage:")) return this._storage(runtime, operation, payload);
    if (operation === "menu:register") {
      if (!runtime.grants.has("GM_registerMenuCommand")) throw new Error("脚本未批准菜单权限");
      const commandId = String(payload.commandId || "").slice(0, 120);
      const name = String(payload.name || "").trim().slice(0, 100);
      if (!commandId || !name || runtime.commands.size >= 30) throw new Error("脚本菜单命令无效");
      runtime.commands.set(commandId, { commandId, name });
      this.onCommandsChanged(sender.id);
      return { ok: true };
    }
    if (operation === "tab:open") {
      if (!runtime.grants.has("GM_openInTab")) throw new Error("脚本未批准打开页签权限");
      if (typeof this.openTab !== "function") throw new Error("打开页签服务不可用");
      return this.openTab(runtime, {
        url: payload.url,
        active: payload.active !== false,
        workspaceId: runtime.workspaceId,
        browserProfileId: runtime.browserProfileId,
        persistentPartition: runtime.persistentPartition,
      });
    }
    if (operation === "notification:show") {
      if (!runtime.grants.has("GM_notification")) throw new Error("脚本未批准通知权限");
      return this.showNotification(runtime, payload);
    }
    if (operation === "clipboard:set") {
      if (!runtime.grants.has("GM_setClipboard")) throw new Error("脚本未批准剪贴板权限");
      if (typeof this.setClipboard !== "function") throw new Error("剪贴板服务不可用");
      const type = String(payload.type || "text/plain").toLowerCase();
      if (!["text/plain", "text", "html", "text/html"].includes(type)) throw new Error("剪贴板类型不受支持");
      return this.setClipboard(runtime, { text: String(payload.text || "").slice(0, 1_048_576), type });
    }
    if (operation === "network:request") return this._network(runtime, payload);
    throw new Error("不支持的用户脚本宿主操作");
  }

  async _storage(runtime, operation, payload) {
    const grants = {
      "storage:get": "GM_getValue",
      "storage:set": "GM_setValue",
      "storage:delete": "GM_deleteValue",
      "storage:list": "GM_listValues",
    };
    if (!runtime.grants.has(grants[operation])) throw new Error("脚本未批准存储权限");
    const key = String(payload.key || "").trim().slice(0, 120);
    if (operation !== "storage:list" && (!key || ["__proto__", "constructor", "prototype"].includes(key))) throw new Error("脚本存储键无效");
    const state = await this.getState();
    this._assertActive(runtime);
    const values = state.userScriptValues[runtime.scriptId] || {};
    if (operation === "storage:get") return { exists: Object.hasOwn(values, key), value: values[key] };
    if (operation === "storage:list") return Object.keys(values);
    return this.updateState((current) => {
      this._assertActive(runtime);
      const next = structuredClone(current);
      const scriptValues = { ...(next.userScriptValues[runtime.scriptId] || {}) };
      if (operation === "storage:set") scriptValues[key] = safeJsonValue(payload.value);
      else delete scriptValues[key];
      if (Object.keys(scriptValues).length > 100 || JSON.stringify(scriptValues).length > 262_144) throw new Error("脚本存储空间超过限制");
      next.userScriptValues[runtime.scriptId] = scriptValues;
      next.updatedAt = new Date().toISOString();
      return next;
    });
  }

  async _network(runtime, payload) {
    this._assertActive(runtime);
    if (!runtime.grants.has("GM_xmlhttpRequest")) throw new Error("脚本未批准跨域请求权限");
    let url;
    try { url = new URL(payload.url); } catch { throw new Error("跨域请求 URL 无效"); }
    this._assertNetworkTarget(runtime, url);
    const method = String(payload.method || "GET").toUpperCase();
    if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].includes(method)) throw new Error("跨域请求方法不受支持");
    const headers = {};
    for (const [key, value] of Object.entries(payload.headers || {})) {
      if (/^(?:authorization|cookie|proxy-authorization|origin|referer|sec-)/i.test(key)) continue;
      headers[String(key).slice(0, 80)] = String(value).slice(0, 2000);
    }
    const controller = new AbortController();
    runtime.networkControllers.add(controller);
    const timeout = setTimeout(() => controller.abort(), Math.max(1000, Math.min(30_000, Number(payload.timeout) || 15_000)));
    timeout.unref?.();
    try {
      return await bounded(async () => {
        if (typeof this.fetchFn !== "function") throw new Error("跨域请求服务不可用");
        let currentUrl = url;
        let currentMethod = method;
        let currentBody = ["GET", "HEAD"].includes(method) ? undefined : String(payload.data || "").slice(0, 1_048_576);
        for (let redirectCount = 0; redirectCount <= NETWORK_MAX_REDIRECTS; redirectCount += 1) {
          this._assertActive(runtime);
          this._assertNetworkTarget(runtime, currentUrl);
          const response = await this.fetchFn(currentUrl.toString(), {
            method: currentMethod,
            headers,
            body: currentBody,
            credentials: "omit",
            redirect: "manual",
            signal: controller.signal,
          });
          this._assertActive(runtime);
          if ([301, 302, 303, 307, 308].includes(response.status)) {
            if (redirectCount >= NETWORK_MAX_REDIRECTS) throw new Error("跨域请求重定向次数过多");
            const location = response.headers?.get?.("location");
            if (!location) throw new Error("跨域请求重定向缺少地址");
            await response.body?.cancel?.().catch?.(() => undefined);
            currentUrl = new URL(location, currentUrl);
            this._assertNetworkTarget(runtime, currentUrl);
            if (response.status === 303 || ((response.status === 301 || response.status === 302) && currentMethod === "POST")) {
              currentMethod = "GET";
              currentBody = undefined;
            }
            continue;
          }
          const text = await readNetworkResponseWithLimit(response, NETWORK_MAX_RESPONSE_BYTES);
          this._assertActive(runtime);
          return { status: response.status, statusText: response.statusText, responseText: text, finalUrl: currentUrl.toString() };
        }
        throw new Error("跨域请求重定向次数过多");
      }, Math.max(1000, Math.min(30_000, Number(payload.timeout) || 15_000)), controller.signal);
    } finally {
      clearTimeout(timeout);
      runtime.networkControllers.delete(controller);
      controller.abort();
    }
  }

  _assertNetworkTarget(runtime, url) {
    const classification = classifyConnectTarget(url.toString());
    if (!classification.allowedProtocol) throw new Error(classification.reason);
    if (url.username || url.password) throw new Error("跨域请求不允许在 URL 中携带凭据");
    if (![...runtime.connects].some((pattern) => connectPatternMatches(pattern, url.hostname))) {
      throw new Error("请求域名不在已批准的 @connect 范围");
    }
    if (classification.local && !runtime.localhostConnects.has(classification.hostname)) {
      throw new Error("本机 @connect 需要单独高级授权");
    }
  }
}

module.exports = {
  EXECUTION_TIMEOUT_MS,
  NETWORK_MAX_REDIRECTS,
  NETWORK_MAX_RESPONSE_BYTES,
  USER_SCRIPT_WORLD_ID,
  UserScriptEngine,
  classifyConnectTarget,
  isLocalConnectHostname,
  readNetworkResponseWithLimit,
  runtimeWrapper,
  safeJsonValue,
  safeMessage,
};
