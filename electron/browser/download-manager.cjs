const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { canonicalSourceUrl, safeError } = require("../media/library-store.cjs");

function sanitizeDownloadFilename(value) {
  const cleaned = String(value || "download").replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_").replace(/[. ]+$/g, "").slice(0, 180) || "download";
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(cleaned) ? `_${cleaned}` : cleaned;
}
function call(item, method, fallback) {
  try { return typeof item?.[method] === "function" ? item[method]() : fallback; } catch { return fallback; }
}
function transferUrl(candidate) {
  const url = new URL(candidate.downloadUrl || candidate.url || "");
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("下载链接无效");
  return url.href;
}
function normalizeDownloadHeaders(value) {
  const pairs = Array.isArray(value) ? value.map((entry) => {
    const match = /^([^:]+):(.*)$/.exec(String(entry));
    if (!match) throw new Error("下载请求头格式无效");
    return [match[1], match[2]];
  }) : Object.entries(value && typeof value === "object" ? value : {});
  const headers = new Map();
  for (const [rawName, rawValue] of pairs) {
    if (/[\r\n\u0000]/.test(`${rawName}${rawValue}`)) throw new Error("下载请求头包含无效字符");
    const name = String(rawName).trim().toLowerCase();
    if (!["referer", "user-agent"].includes(name)) continue;
    const content = String(rawValue).trim();
    if (!content || content.length > 4096) throw new Error("下载请求头内容无效");
    if (name === "referer") {
      const url = new URL(content);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("下载来源无效");
    }
    headers.set(name === "referer" ? "Referer" : "User-Agent", content);
  }
  return Object.fromEntries(headers);
}

class DownloadManager {
  constructor({ app, dialog, getOwnerWindow, onStatus, store, getStore, onChanged, getWorkspace, maxConcurrent = 2, now = () => Date.now() }) {
    this.app = app;
    this.dialog = dialog;
    this.getOwnerWindow = getOwnerWindow;
    this.onStatus = onStatus;
    this.store = store;
    this.getStore = getStore;
    this.onChanged = onChanged;
    this.getWorkspace = getWorkspace;
    this.now = now;
    this.maxConcurrent = Math.max(1, Math.min(4, Number(maxConcurrent) || 2));
    this.attachedSessions = new WeakSet();
    this.activeByWebContents = new Map();
    this.entries = new Map();
    this.pendingRequests = [];
    this.fallbackRecords = new Map();
    this.queue = [];
    this.disposed = false;
  }
  library() { return this.store || this.getStore?.(); }
  record(id) { return this.library()?.getItem(id) || this.fallbackRecords.get(id) || null; }
  save(value) {
    const store = this.library();
    const item = store ? store.upsertItem(value) : { ...this.fallbackRecords.get(value.id), ...value, updatedAt: new Date(this.now()).toISOString() };
    if (!store) this.fallbackRecords.set(item.id, item);
    this.onChanged?.(item);
    return item;
  }
  attach(targetSession) {
    if (!targetSession || this.attachedSessions.has(targetSession)) return;
    this.attachedSessions.add(targetSession);
    targetSession.on("will-download", (event, item, webContents) => {
      if (event.defaultPrevented || this.disposed) return;
      this.accept(item, webContents, targetSession, event);
    });
  }
  hasActiveDownload(webContentsId) { return (this.activeByWebContents.get(Number(webContentsId)) || 0) > 0; }
  retainDownload(id) { if (id) this.activeByWebContents.set(id, (this.activeByWebContents.get(id) || 0) + 1); }
  releaseDownload(id) {
    if (!id) return;
    const remaining = (this.activeByWebContents.get(id) || 1) - 1;
    if (remaining > 0) this.activeByWebContents.set(id, remaining); else this.activeByWebContents.delete(id);
  }
  enqueue(target, candidate, savePath, { allowDuplicate = false, itemId = "" } = {}) {
    if (this.disposed) throw new Error("下载服务已关闭");
    if (!target || typeof target.downloadURL !== "function" || call(target, "isDestroyed", false)) throw new Error("下载网页已关闭，请重新打开来源网页");
    if (!path.isAbsolute(String(savePath || "")) || String(savePath).includes("\0")) throw new Error("保存路径无效");
    const url = transferUrl(candidate);
    const headers = normalizeDownloadHeaders(candidate.headers || candidate.requestHeaders);
    const sourceUrl = canonicalSourceUrl(candidate.sourceUrl || call(target, "getURL", "") || url);
    const duplicate = !allowDuplicate && this.library()?.findCompletedBySource(sourceUrl);
    if (duplicate) return { item: duplicate, duplicate: true };
    const targetSession = target.session || target;
    this.attach(targetSession);
    const previous = itemId ? this.record(itemId) : null;
    const id = previous?.id || randomUUID();
    const workspace = this.getWorkspace?.(target);
    const record = this.save({ ...previous, id,
      kind: candidate.isVideo || candidate.kind === "video" || /^video\//.test(candidate.mimeType || "") ? "video" : "download",
      status: "queued", sourceUrl, title: candidate.title || path.basename(savePath), author: candidate.author || "",
      workspaceId: candidate.workspaceId || (typeof workspace === "string" ? workspace : workspace?.id) || "",
      tags: candidate.tags || previous?.tags || [], filePath: savePath, mimeType: candidate.mimeType || "",
      receivedBytes: 0, totalBytes: 0, error: "", errorCode: "", completedAt: "",
      createdAt: previous?.createdAt || new Date(this.now()).toISOString(),
    });
    const entry = { id, target, targetSession, candidate: { ...candidate, headers }, url, savePath,
      webContentsId: Number(target.id) || 0, item: null, running: false, finished: false,
      lastSavedAt: 0, lastReceived: 0, lastSampleAt: this.now(), speedBytesPerSecond: 0, timer: null, awaitingItem: false };
    this.entries.set(id, entry);
    this.retainDownload(entry.webContentsId);
    this.queue.push(entry);
    this.pump();
    return { item: this.record(id) || record, duplicate: false };
  }
  runningCount() { return [...this.entries.values()].filter((entry) => entry.running && !entry.finished).length; }
  pump() {
    while (!this.disposed && this.queue.length && this.runningCount() < this.maxConcurrent) {
      const entry = this.queue.shift();
      if (entry.finished || this.record(entry.id)?.status === "paused") continue;
      entry.running = true;
      if (entry.item) {
        this.save({ ...this.record(entry.id), status: "downloading", error: "", errorCode: "" });
        try { entry.item.resume(); } catch { this.finish(entry, "failed", "无法继续下载，请重试"); }
        continue;
      }
      entry.timer = setTimeout(() => this.finish(entry, "failed", "下载未开始，请重新识别视频或重试"), 30000);
      entry.timer.unref?.();
      entry.awaitingItem = true;
      this.pendingRequests.push(entry);
      try {
        const options = {};
        if (entry.candidate.headers && typeof entry.candidate.headers === "object") options["headers"] = entry.candidate.headers;
        entry.target.downloadURL(entry.url, options);
      } catch {
        entry.awaitingItem = false;
        this.pendingRequests = this.pendingRequests.filter(pending => pending !== entry);
        this.finish(entry, "failed", "下载无法开始，请重新打开来源网页");
      }
    }
  }
  accept(item, webContents, targetSession, event = null) {
    const urls = new Set([call(item, "getURL", ""), ...call(item, "getURLChain", [])]);
    const webContentsId = Number(webContents?.id) || 0;
    let entry = this.pendingRequests.find((candidate) => candidate.awaitingItem && !candidate.item
      && candidate.targetSession === targetSession && urls.has(candidate.url)
      && (!candidate.webContentsId || candidate.webContentsId === webContentsId));
    if (entry) this.pendingRequests = this.pendingRequests.filter(pending => pending !== entry);
    if (entry?.finished) {
      entry.awaitingItem = false;
      if (event?.preventDefault) event.preventDefault(); else item.cancel();
      return;
    }
    const filename = sanitizeDownloadFilename(call(item, "getFilename", "download"));
    if (!entry) {
      const id = randomUUID();
      const mimeType = call(item, "getMimeType", "");
      let sourceUrl = "";
      try { sourceUrl = canonicalSourceUrl(call(webContents, "getURL", "") || call(item, "getURL", "")); } catch { /* no durable web source */ }
      const workspace = this.getWorkspace?.(webContents);
      this.save({ id, kind: /^video\//.test(mimeType) || /\.(mp4|webm|mov|mkv)$/i.test(filename) ? "video" : "download",
        status: "queued", title: filename, sourceUrl, mimeType, author: "", tags: [], filePath: "",
        workspaceId: typeof workspace === "string" ? workspace : workspace?.id || "",
        createdAt: new Date(this.now()).toISOString(), receivedBytes: 0, totalBytes: 0 });
      let retryCandidate = null;
      try {
        const url = transferUrl({ url: call(item, "getURLChain", [])[0] || call(item, "getURL", "") });
        retryCandidate = { url, sourceUrl, title: filename, mimeType, isVideo: this.record(id).kind === "video" };
      } catch { /* Blob/data downloads cannot be replayed through downloadURL. */ }
      entry = { id, item: null, target: webContents, targetSession, candidate: retryCandidate, url: retryCandidate?.url || "", savePath: "", webContentsId,
        running: false, finished: false, lastSavedAt: 0, lastReceived: 0, lastSampleAt: this.now(), speedBytesPerSecond: 0, timer: null };
      this.entries.set(id, entry);
      this.retainDownload(webContentsId);
    }
    clearTimeout(entry.timer);
    entry.timer = null;
    entry.awaitingItem = false;
    entry.item = item;
    // A path/dialog operation may cancel synchronously, so completion must be observed first.
    item.once("done", (_event, state) => this.finish(entry,
      state === "completed" ? "completed" : state === "cancelled" ? "cancelled" : "failed",
      state === "interrupted" ? "连接中断，请重试下载" : "", state === "interrupted" ? "TRANSFER_INTERRUPTED" : ""));
    item.on("updated", (_event, state) => this.progress(entry, state));
    try {
      if (entry.candidate?.isVideo && /^(text\/|application\/(?:json|xhtml\+xml))/i.test(call(item, "getMimeType", ""))) {
        this.finish(entry, "failed", "网站返回的内容不是视频，请重新识别后下载", "RESOLVE_REQUIRED");
        item.cancel();
        return;
      }
      if (entry.savePath) item.setSavePath(entry.savePath);
      else if (typeof item.setSaveDialogOptions === "function") {
        item.setSaveDialogOptions({ title: "保存下载文件", defaultPath: path.join(this.app.getPath("downloads"), filename),
          buttonLabel: "保存", properties: ["showOverwriteConfirmation", "createDirectory"] });
      }
      if (entry.finished) return;
      if (!entry.running && this.runningCount() >= this.maxConcurrent) {
        item.pause();
        if (!entry.finished) this.queue.push(entry);
      } else {
        entry.running = true;
        this.save({ ...this.record(entry.id), status: "downloading", totalBytes: call(item, "getTotalBytes", 0) });
      }
    } catch {
      this.finish(entry, "failed", "无法设置下载保存位置");
      try { item.cancel(); } catch { /* already gone */ }
    }
  }
  progress(entry, state) {
    if (entry.finished) return;
    const time = this.now();
    const receivedBytes = Math.max(0, Number(call(entry.item, "getReceivedBytes", 0)) || 0);
    const elapsed = time - entry.lastSampleAt;
    if (elapsed >= 250) {
      entry.speedBytesPerSecond = Math.max(0, Math.round((receivedBytes - entry.lastReceived) * 1000 / elapsed));
      entry.lastReceived = receivedBytes;
      entry.lastSampleAt = time;
    }
    const previous = this.record(entry.id);
    const status = state === "interrupted" ? "paused" : call(entry.item, "isPaused", false) ? (previous.status === "queued" ? "queued" : "paused") : "downloading";
    if (time - entry.lastSavedAt < 500 && status === previous.status) return;
    entry.lastSavedAt = time;
    const saved = this.save({ ...previous, status, receivedBytes,
      totalBytes: call(entry.item, "getTotalBytes", 0), filePath: call(entry.item, "getSavePath", "") || previous.filePath,
      error: state === "interrupted" ? "连接已中断，可尝试继续或取消后重试" : "", errorCode: state === "interrupted" ? "TRANSFER_INTERRUPTED" : "" });
    this.onChanged?.({ ...saved, speedBytesPerSecond: entry.speedBytesPerSecond });
    if (state === "interrupted") { entry.running = false; this.pump(); }
  }
  finish(entry, status, error = "", errorCode = "") {
    if (entry.finished) return;
    if (status === "completed" && entry.candidate?.isVideo && Number(call(entry.item, "getReceivedBytes", 0)) <= 0) {
      status = "failed";
      error = "下载文件为空，请重新识别后下载";
      errorCode = "RESOLVE_REQUIRED";
    }
    entry.finished = true;
    entry.running = false;
    clearTimeout(entry.timer);
    this.releaseDownload(entry.webContentsId);
    const previous = this.record(entry.id);
    const item = this.save({ ...previous, status, error: safeError(error), errorCode: errorCode || (status === "failed" ? "TRANSFER_FAILED" : status === "interrupted" ? "TRANSFER_INTERRUPTED" : ""),
      filePath: call(entry.item, "getSavePath", "") || previous.filePath,
      receivedBytes: call(entry.item, "getReceivedBytes", previous.receivedBytes || 0),
      totalBytes: call(entry.item, "getTotalBytes", previous.totalBytes || 0),
      completedAt: status === "completed" ? new Date(this.now()).toISOString() : "" });
    entry.item = null;
    entry.speedBytesPerSecond = 0;
    this.onStatus?.({ status, filename: path.basename(item.filePath || item.title || "download") });
    this.pump();
  }
  list(filters = {}) {
    const store = this.library();
    if (store) {
      const result = store.listItems(filters);
      result.items = result.items.map((item) => ({ ...item, speedBytesPerSecond: this.entries.get(item.id)?.speedBytesPerSecond || 0 }));
      return result;
    }
    return { items: [...this.fallbackRecords.values()], total: this.fallbackRecords.size };
  }
  async action(id, action, resolved = {}) {
    const entry = this.entries.get(id);
    const record = this.record(id);
    if (!record) throw new Error("下载记录不存在");
    if (action === "retry") {
      if (!["failed", "cancelled", "interrupted"].includes(record.status)) throw new Error("当前下载无需重试");
      const candidate = resolved.candidate || entry?.candidate;
      let target = resolved.target || entry?.target;
      if (!resolved.target && (!target || call(target, "isDestroyed", false))) target = entry?.targetSession;
      if (!candidate || !target) throw Object.assign(new Error("请重新识别来源视频后重试"), { code: "RESOLVE_REQUIRED" });
      let savePath = resolved.savePath || record.filePath;
      if (!savePath && this.dialog?.showSaveDialog) {
        const options = { title: "保存下载文件", defaultPath: path.join(this.app.getPath("downloads"), sanitizeDownloadFilename(record.title)),
          buttonLabel: "保存", properties: ["showOverwriteConfirmation", "createDirectory"] };
        const owner = this.getOwnerWindow?.();
        const selected = owner ? await this.dialog.showSaveDialog(owner, options) : await this.dialog.showSaveDialog(options);
        if (selected.canceled || !selected.filePath) return record;
        savePath = selected.filePath;
      }
      return this.enqueue(target, candidate, savePath, { allowDuplicate: true, itemId: id }).item;
    }
    if (!entry || entry.finished) throw new Error("下载已结束");
    if (action === "cancel") {
      const item = entry.item;
      this.finish(entry, "cancelled");
      try { item?.cancel(); } catch { /* already gone */ }
    } else if (action === "pause") {
      if (!entry.item && entry.running) throw new Error("下载正在连接，请稍后暂停或直接取消");
      this.save({ ...record, status: "paused" });
      if (entry.item) entry.item.pause();
      entry.running = false;
      this.pump();
    } else if (action === "resume") {
      if (record.status !== "paused") throw new Error("下载未暂停");
      if (entry.item && !call(entry.item, "canResume", false)) throw new Error("此下载无法继续，请取消后重试");
      this.save({ ...record, status: "queued", error: "", errorCode: "" });
      if (!this.queue.includes(entry)) this.queue.push(entry);
      this.pump();
    } else throw new Error("不支持的下载操作");
    return this.record(id);
  }
  dispose() {
    this.disposed = true;
    for (const entry of this.entries.values()) {
      clearTimeout(entry.timer);
      if (!entry.finished) {
        const item = entry.item;
        this.finish(entry, "interrupted", "应用已关闭，请重试下载");
        try { item?.cancel(); } catch { /* already gone */ }
      }
    }
    this.queue.length = 0;
    this.pendingRequests.length = 0;
  }
}
module.exports = { DownloadManager, sanitizeDownloadFilename, normalizeDownloadHeaders };
