const { randomUUID } = require("node:crypto");
const { parseUserScript } = require("./metadata-parser.cjs");

const REVIEW_TTL_MS = 15 * 60_000;
const MAX_SOURCE_BYTES = 1_048_576;
const MAX_REDIRECTS = 5;
const SOURCE_TIMEOUT_MS = 30_000;

function sourceError(code, message) { return Object.assign(new Error(message), { code }); }

function cancelBody(body) {
  try { Promise.resolve(body?.cancel?.()).catch(() => undefined); } catch { /* Cancellation is best effort. */ }
}

function sourceOperation({ signal, timeoutMs = SOURCE_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const deadline = Date.now() + timeoutMs;
  const cancelled = () => controller.abort(sourceError("USERSCRIPT_SOURCE_CANCELLED", "已取消脚本检查，可重新输入地址后重试。"));
  const expired = () => controller.abort(sourceError("USERSCRIPT_SOURCE_TIMEOUT", "脚本来源读取超时，请检查网络后重试。"));
  const timer = setTimeout(expired, timeoutMs);
  if (signal?.aborted) cancelled(); else signal?.addEventListener("abort", cancelled, { once: true });
  const check = () => {
    if (!controller.signal.aborted && Date.now() >= deadline) expired();
    if (controller.signal.aborted) throw controller.signal.reason;
  };
  return {
    controller, signal: controller.signal, check, cancel: cancelled,
    wait(value, lateValue) {
      const promise = Promise.resolve(value);
      return new Promise((resolve, reject) => {
        let settled = false;
        const finish = (callback, result) => { if (settled) return; settled = true; controller.signal.removeEventListener("abort", abort); callback(result); };
        const abort = () => finish(reject, controller.signal.reason);
        controller.signal.addEventListener("abort", abort, { once: true });
        if (controller.signal.aborted) abort();
        promise.then(result => {
          if (settled || controller.signal.aborted) { lateValue?.(result); return; }
          try { check(); finish(resolve, result); } catch (error) { lateValue?.(result); finish(reject, error); }
        }, error => finish(reject, controller.signal.aborted ? controller.signal.reason : error));
      });
    },
    dispose() { clearTimeout(timer); signal?.removeEventListener("abort", cancelled); },
  };
}

function userScriptReviewBase(script) {
  if (!script || typeof script !== "object") return null;
  return {
    id: script.id, sourceHash: script.sourceHash, sourceType: script.sourceType,
    sourceUrl: script.sourceUrl || null, workspaceIds: [...(script.workspaceIds || [])],
    browserProfileIds: [...(script.browserProfileIds || [])], deletedAt: script.deletedAt || null,
  };
}

function createBlankUserScriptSource(input = {}) {
  const name = String(input.name || "新建网页脚本").replace(/[\r\n]/g, " ").trim().slice(0, 120) || "新建网页脚本";
  const namespace = String(input.namespace || "local.qiye.userscripts").replace(/[\r\n]/g, " ").trim().slice(0, 200) || "local.qiye.userscripts";
  return `// ==UserScript==
// @name         ${name}
// @namespace    ${namespace}
// @version      0.1.0
// @description  在栖页中创建
// @match        https://example.com/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  // 在这里编写脚本。
})();
`;
}

function resolveUserScriptUpdateUrl(script) {
  const candidate = script?.downloadUrl || script?.updateUrl || script?.sourceUrl || null;
  if (!candidate) return null;
  let url;
  try { url = new URL(candidate); } catch { return null; }
  return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
}

async function readResponseWithLimit(response, maximumBytes = MAX_SOURCE_BYTES, operation = null) {
  const wait = value => operation ? operation.wait(value) : value;
  operation?.check();
  const declaredLength = Number(response.headers?.get?.("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maximumBytes) { cancelBody(response.body); throw new Error("远程用户脚本不能超过 1 MB"); }
  const reader = response.body?.getReader?.();
  if (!reader) {
    const source = await wait(response.text());
    operation?.check();
    if (Buffer.byteLength(source, "utf8") > maximumBytes) throw new Error("远程用户脚本不能超过 1 MB");
    return source;
  }
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      operation?.check();
      const { done, value } = await wait(reader.read());
      if (done) break;
      const chunk = Buffer.from(value);
      size += chunk.length;
      if (size > maximumBytes) {
        throw new Error("远程用户脚本不能超过 1 MB");
      }
      chunks.push(chunk);
    }
  } catch (error) {
    cancelBody(reader);
    throw error;
  } finally {
    try { reader.releaseLock?.(); } catch { /* An aborted read may still be settling. */ }
  }
  operation?.check();
  return Buffer.concat(chunks, size).toString("utf8");
}

function lineDiffSummary(previousSource, nextSource, limit = 80) {
  if (typeof previousSource !== "string") return null;
  const before = previousSource.split(/\r?\n/);
  const after = String(nextSource || "").split(/\r?\n/);
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < before.length - prefix &&
    suffix < after.length - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) suffix += 1;
  const removed = before.slice(prefix, before.length - suffix);
  const added = after.slice(prefix, after.length - suffix);
  const lines = [
    ...removed.map((line) => `- ${line}`),
    ...added.map((line) => `+ ${line}`),
  ];
  return {
    addedLines: added.length,
    removedLines: removed.length,
    truncated: lines.length > limit,
    preview: lines.slice(0, limit).join("\n") || "没有文本变化",
  };
}

function publicReview(script, reviewToken, options = {}) {
  const previous = options.previousScript && typeof options.previousScript === "object" ? options.previousScript : null;
  const difference = (before = [], after = []) => ({
    added: after.filter((item) => !before.includes(item)),
    removed: before.filter((item) => !after.includes(item)),
  });
  return {
    reviewToken,
    updateOf: options.updateOf || null,
    name: script.name,
    namespace: script.namespace,
    version: script.version,
    description: script.description,
    author: script.author,
    sourceType: script.sourceType,
    sourceUrl: script.sourceUrl,
    updateUrl: script.updateUrl,
    downloadUrl: script.downloadUrl,
    sourceHash: script.sourceHash,
    sourceBytes: Buffer.byteLength(script.sourceCode, "utf8"),
    sourcePreview: script.sourceCode.slice(0, 2000),
    matches: script.matches,
    includes: script.includes,
    excludes: script.excludes,
    runAt: script.runAt,
    grants: script.grants,
    connects: script.connects,
    requires: script.requires,
    resources: script.resources,
    compatibility: script.compatibility,
    changed: options.previousHash ? options.previousHash !== script.sourceHash : true,
    previousHash: options.previousHash || null,
    versionChange: previous ? { from: previous.version || null, to: script.version } : null,
    permissionChanges: previous ? difference(previous.grants || [], script.grants || []) : null,
    domainChanges: previous ? {
      matches: difference(previous.matches || [], script.matches || []),
      includes: difference(previous.includes || [], script.includes || []),
      excludes: difference(previous.excludes || [], script.excludes || []),
      connects: difference(previous.connects || [], script.connects || []),
    } : null,
    diff: lineDiffSummary(options.previousSourceCode, script.sourceCode),
  };
}

class UserScriptSourceService {
  constructor({ fetchFn, now = () => Date.now(), timeoutMs = SOURCE_TIMEOUT_MS } = {}) {
    this.fetchFn = fetchFn;
    this.now = now;
    this.reviews = new Map();
    this.operations = new Map();
    this.timeoutMs = Math.min(120_000, Math.max(1, Number(timeoutMs) || SOURCE_TIMEOUT_MS));
  }

  async review(input = {}, options = {}) {
    const owner = options.owner ?? null;
    const requestId = options.requestId == null ? randomUUID() : String(options.requestId);
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(requestId)) throw sourceError("USERSCRIPT_SOURCE_REQUEST_INVALID", "脚本检查请求标识无效，请重新检查。");
    const requests = this.operations.get(owner) || new Map();
    if (requests.has(requestId)) throw sourceError("USERSCRIPT_SOURCE_BUSY", "这次脚本检查仍在进行中，请先取消或等待完成。");
    const operation = sourceOperation({ signal: options.signal, timeoutMs: this.timeoutMs });
    requests.set(requestId, operation); this.operations.set(owner, requests);
    const baseScript = userScriptReviewBase(options.previousScript);
    try {
      operation.check();
      const sourceType = input.sourceType || "pasted";
      let sourceCode = String(input.sourceCode || "");
      const sourceUrl = input.sourceUrl ? String(input.sourceUrl) : null;
      if (sourceType === "remoteUrl" && options.editExisting !== true) {
        sourceCode = await this._download(sourceUrl, operation);
      } else if (sourceType === "createdInApp" && !sourceCode.trim() && options.editExisting !== true) {
        sourceCode = createBlankUserScriptSource(input);
      }
      operation.check();
      if (options.editExisting === true && (!baseScript || !options.updateOf || options.updateOf !== baseScript.id)) throw sourceError("USERSCRIPT_EDIT_CONFLICT", "脚本编辑来源已改变，请重新打开编辑器。");
      const script = parseUserScript(sourceCode, {
        id: options.updateOf || input.id,
        sourceType,
        sourceUrl,
        workspaceIds: input.workspaceIds,
        browserProfileIds: input.browserProfileIds,
        enabled: input.enabled === true,
        lastCheckedAt: options.editExisting === true ? options.previousScript?.lastCheckedAt || null : sourceType === "remoteUrl" ? new Date(this.now()).toISOString() : null,
        now: new Date(this.now()).toISOString(),
      });
      operation.check();
      const reviewToken = randomUUID();
      this.reviews.set(reviewToken, {
        script,
        createdAt: this.now(),
        updateOf: options.updateOf || null,
        baseHash: baseScript?.sourceHash || options.previousHash || null,
        baseScript,
        owner, requestId,
        editorDraftRevision: options.editorDraftRevision ?? null,
        edited: options.editExisting === true,
      });
      this._prune();
      return publicReview(script, reviewToken, {
        updateOf: options.updateOf,
        previousHash: options.previousHash,
        previousSourceCode: options.previousSourceCode,
        previousScript: options.previousScript,
      });
    } finally {
      operation.dispose(); requests.delete(requestId);
      if (!requests.size) this.operations.delete(owner);
    }
  }

  cancel({ owner = null, requestId } = {}) {
    const id = String(requestId || "");
    const operation = this.operations.get(owner)?.get(id);
    operation?.cancel();
    let cancelled = Boolean(operation);
    for (const [token, review] of this.reviews) if (review.owner === owner && review.requestId === id) { this.reviews.delete(token); cancelled = true; }
    return { cancelled };
  }

  cancelOwner(owner) {
    for (const operation of this.operations.get(owner)?.values() || []) operation.cancel();
    for (const [token, review] of this.reviews) if (review.owner === owner) this.reviews.delete(token);
  }

  consume(reviewToken, { owner = null } = {}) {
    const review = this.reviews.get(String(reviewToken || ""));
    if (review && review.owner !== owner) throw sourceError("USERSCRIPT_REVIEW_OWNER", "这个脚本确认不属于当前窗口，请重新检查。");
    this.reviews.delete(String(reviewToken || ""));
    if (!review || this.now() - review.createdAt > REVIEW_TTL_MS) throw new Error("脚本安装确认已过期，请重新检查");
    return review;
  }

  _prune() {
    for (const [token, value] of this.reviews) {
      if (this.now() - value.createdAt > REVIEW_TTL_MS) this.reviews.delete(token);
    }
  }

  async _download(rawUrl, operation) {
    let url;
    try { url = new URL(rawUrl); } catch { throw new Error("远程脚本 URL 无效"); }
    if (url.protocol !== "https:") throw new Error("远程用户脚本只允许 HTTPS 来源");
    if (url.username || url.password) throw new Error("远程脚本 URL 不允许携带凭据");
    if (typeof this.fetchFn !== "function") throw new Error("远程脚本下载服务不可用");
    let currentUrl = url;
    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
      operation.check();
      let response;
      try { response = await operation.wait(this.fetchFn(currentUrl.toString(), {
        method: "GET",
        credentials: "omit",
        redirect: "manual",
        signal: operation.signal,
        headers: { accept: "text/javascript, application/javascript, text/plain;q=0.8" },
      }), value => cancelBody(value?.body)); } catch {
        operation.check();
        throw sourceError("USERSCRIPT_SOURCE_NETWORK", "无法读取脚本来源，请检查网络或地址后重试。");
      }
      operation.check();
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        cancelBody(response.body);
        if (redirectCount >= MAX_REDIRECTS) throw new Error("远程脚本重定向次数过多");
        const location = response.headers?.get?.("location");
        if (!location) throw new Error("远程脚本重定向缺少地址");
        try { currentUrl = new URL(location, currentUrl); } catch { throw new Error("远程脚本重定向地址无效"); }
        if (currentUrl.protocol !== "https:") throw new Error("远程脚本重定向只允许 HTTPS");
        if (currentUrl.username || currentUrl.password) throw new Error("远程脚本重定向不允许携带凭据");
        continue;
      }
      if (!response.ok) { cancelBody(response.body); throw new Error(`远程脚本下载失败（HTTP ${Number(response.status) || 0}）`); }
      try { return await readResponseWithLimit(response, MAX_SOURCE_BYTES, operation); } catch (error) {
        operation.check();
        if (/不能超过 1 MB/.test(error?.message || "")) throw error;
        throw sourceError("USERSCRIPT_SOURCE_NETWORK", "脚本来源读取中断，请检查网络后重试。");
      }
    }
    throw new Error("远程脚本重定向次数过多");
  }
}

module.exports = {
  MAX_REDIRECTS,
  MAX_SOURCE_BYTES,
  REVIEW_TTL_MS,
  SOURCE_TIMEOUT_MS,
  UserScriptSourceService,
  createBlankUserScriptSource,
  lineDiffSummary,
  publicReview,
  readResponseWithLimit,
  resolveUserScriptUpdateUrl,
  userScriptReviewBase,
};
