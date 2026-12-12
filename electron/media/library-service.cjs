const { randomUUID } = require("node:crypto");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { sanitizeDownloadFilename } = require("../browser/download-manager.cjs");
const { saveOfflinePage, playableExtensions } = require("./offline-pages.cjs");
const { parseSubtitleText } = require("./subtitles.cjs");
const { canonicalSourceUrl, transcriptHash } = require("./library-store.cjs");
const { parseDouyinShareText } = require("./video-resolver.cjs");
const { mediaIssue, mediaError, transferIssue, validateRelocationPath, validFileHeader } = require("./recovery.cjs");
const { transcriptCues, normalizePlayback } = require("./content-navigation.cjs");

const TOKEN_TTL = 5 * 60_000;
const REQUEST_ID = /^[a-zA-Z0-9_-]{1,100}$/;
const systemMediaExtensions = new Set([...playableExtensions.keys(), ".mkv", ".avi"]);
const userError = message => Object.assign(new Error(message), { mediaUserMessage: true });
const messageForAIError = error => ({ NOT_CONFIGURED: "请先在设置中配置 AI 接口和模型", AUTH_REQUIRED: "AI 认证失败，请检查 API Key", RATE_LIMITED: "AI 请求过于频繁，请稍后重试", API_ERROR: "AI 服务暂时不可用，请稍后重试", STREAM_INCOMPLETE: "回答中断，已保留收到的内容，可以重新生成", EMPTY_RESPONSE: "AI 未返回有效总结，请重试" }[error?.code] || "总结未完成，请检查 AI 设置与网络后重试");

function splitTranscript(text, limit = 18000) {
  const chunks = []; let remaining = String(text || "").trim();
  while (remaining) {
    let end = Math.min(limit, remaining.length);
    if (end < remaining.length) { const line = remaining.lastIndexOf("\n", end); if (line > limit / 2) end = line; }
    chunks.push(remaining.slice(0, end)); remaining = remaining.slice(end).trimStart();
  }
  return chunks;
}

async function thumbnailData(candidate) {
  if (!candidate.thumbnail || typeof candidate.session?.fetch !== "function") return "";
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const url = new URL(candidate.thumbnail);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    const response = await candidate.session.fetch(url.href, { signal: controller.signal, credentials: "omit" });
    const mime = String(response.headers.get("content-type") || "").split(";")[0].toLowerCase();
    if (!response.ok || !["image/png", "image/jpeg", "image/webp"].includes(mime) || Number(response.headers.get("content-length")) > 1024 * 1024) { await response.body?.cancel(); return ""; }
    const reader = response.body?.getReader(); if (!reader) return "";
    const chunks = []; let length = 0;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      length += value.byteLength; if (length > 1024 * 1024) { await reader.cancel(); return ""; } chunks.push(Buffer.from(value));
    }
    return length ? `data:${mime};base64,${Buffer.concat(chunks).toString("base64")}` : "";
  } catch { return ""; } finally { clearTimeout(timer); controller.abort(); }
}

class MediaLibraryService {
  constructor(options) {
    Object.assign(this, options);
    this.tokens = new Map(); this.resolving = new Map(); this.summaries = new Map(); this.offlinePending = new Set();
    this.fileChecks = new Map(); this.relocations = new Map();
  }

  item(id) {
    const item = this.getStore().getItem(String(id || ""));
    if (!item) throw userError("找不到这条资料，请刷新列表");
    return item;
  }

  async existingFile(item) {
    const state = await this.fileState(item, true);
    if (state.status !== "available") throw mediaError(state.code);
    return item.filePath;
  }

  async fileState(item, fresh = false) {
    if (item.status !== "completed") return { status: "pending", code: "FILE_PENDING" };
    const cached = this.fileChecks.get(item.id);
    if (!fresh && cached?.path === item.filePath && cached.expiresAt > Date.now()) return cached.value;
    let value;
    try {
      if (!item.filePath) throw Object.assign(new Error("missing"), { code: "ENOENT" });
      const stat = await fsp.stat(item.filePath);
      if (!stat.isFile()) throw Object.assign(new Error("missing"), { code: "ENOENT" });
      await fsp.access(item.filePath, fsp.constants.R_OK);
      value = { status: "available", size: stat.size };
    } catch (error) { value = ["ENOENT", "ENOTDIR"].includes(error.code) ? { status: "missing", code: "FILE_MISSING" } : { status: "unavailable", code: "FILE_UNAVAILABLE" }; }
    if (this.fileChecks.size >= 300) this.fileChecks.delete(this.fileChecks.keys().next().value);
    this.fileChecks.set(item.id, { path: item.filePath, expiresAt: Date.now() + 15000, value });
    return value;
  }

  async detail(id) {
    const item = this.item(id);
    const fileState = await this.fileState(item, true);
    const available = fileState.status === "available";
    const supported = playableExtensions.has(path.extname(item.filePath || "").toLowerCase());
    const issue = fileState.code && fileState.status !== "pending" ? mediaIssue({ code: fileState.code })
      : available && item.kind === "video" && !supported ? mediaIssue({ code: "FORMAT_UNSUPPORTED" }) : transferIssue(item);
    return { item, notes: this.getStore().listNotes(item.id), cues: item.kind === "video" ? transcriptCues(item.transcript) : [], fileState, issue,
      playbackUrl: item.kind === "video" && available && supported ? `qiye-media://asset/${encodeURIComponent(item.id)}` : "",
      missing: fileState.status === "missing", transcript: item.transcript || "", summary: item.summary || "",
      summaryStale: item.summaryStale === true, summaryDraft: item.summaryDraft || "", summaryDraftStatus: item.summaryDraftStatus || "" };
  }

  async relocate(owner, input) {
    if (Object.hasOwn(input, "filePath") || Object.hasOwn(input, "path")) throw mediaError("FILE_MISMATCH");
    const item = this.item(input.id);
    if (item.status !== "completed") throw mediaError("FILE_PENDING");
    if (this.relocations.has(item.id)) throw mediaError("RELOCATION_BUSY");
    const pending = { ownerId: owner.id, cancelled: false }; this.relocations.set(item.id, pending);
    try {
      const result = await this.dialog.showOpenDialog(this.getWindow(), { title: `重新定位原文件：${item.title}`, buttonLabel: "使用这个原文件", properties: ["openFile"],
        filters: [{ name: "原文件格式", extensions: [path.extname(item.filePath).replace(/^\./, "") || "*"] }] });
      if (result.canceled || !result.filePaths?.[0] || pending.cancelled) return { cancelled: true };
      let selected = validateRelocationPath(result.filePaths[0], item);
      let stat;
      try { selected = await fsp.realpath(selected); stat = await fsp.stat(selected); await fsp.access(selected, fsp.constants.R_OK); } catch { throw mediaError("FILE_UNAVAILABLE"); }
      validateRelocationPath(selected, item);
      const expectedBytes = item.receivedBytes || item.totalBytes;
      if (!stat.isFile() || stat.size === 0 || expectedBytes > 0 && stat.size !== expectedBytes) throw mediaError("FILE_MISMATCH");
      let handle;
      try {
        handle = await fsp.open(selected, "r");
        const header = Buffer.alloc(64); const { bytesRead } = await handle.read(header, 0, header.length, 0);
        if (!validFileHeader(item, header.subarray(0, bytesRead))) throw mediaError("FILE_MISMATCH");
      } finally { await handle?.close(); }
      const current = this.item(item.id);
      if (pending.cancelled) return { cancelled: true };
      if (current.status !== "completed" || current.filePath !== item.filePath || current.completedAt !== item.completedAt || current.receivedBytes !== item.receivedBytes) throw mediaError("FILE_CHANGED");
      // Only the path changes; concurrent notes, tags and summaries remain authoritative.
      const updated = this.getStore().updateItem(item.id, { filePath: selected });
      this.fileChecks.delete(item.id); this.notify(item.id);
      return { item: updated, relocated: true, validation: expectedBytes > 0 ? "format-size-readable" : "format-readable" };
    } finally { if (this.relocations.get(item.id) === pending) this.relocations.delete(item.id); }
  }

  notify(id) { this.onChanged?.({ id }); }

  async resolve(owner, input, context) {
    this.resolving.get(owner.id)?.abort();
    const controller = new AbortController(); this.resolving.set(owner.id, controller);
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const candidate = await this.resolver.resolve({ text: input.current ? "" : String(input.text || "").slice(0, 10000), contents: context?.contents, signal: controller.signal });
      const thumbnail = await thumbnailData(candidate);
      controller.signal.throwIfAborted();
      const token = randomUUID();
      const now = Date.now();
      for (const [key, value] of this.tokens) if (value.expiresAt <= now || value.ownerId === owner.id) this.tokens.delete(key);
      if (this.tokens.size >= 50) this.tokens.delete(this.tokens.keys().next().value);
      this.tokens.set(token, { candidate, ownerId: owner.id, expiresAt: now + TOKEN_TTL, workspaceId: context?.workspaceId || "personal", contents: context?.contents });
      return { token, title: candidate.title, author: candidate.author, sourceUrl: candidate.sourceUrl, thumbnail, duration: candidate.duration,
        formats: candidate.formats.map(format => ({ id: format.id, label: format.label })), subtitleAvailable: Boolean(candidate.subtitles?.length) };
    } finally { clearTimeout(timer); if (this.resolving.get(owner.id) === controller) this.resolving.delete(owner.id); }
  }

  async download(owner, input) {
    const saved = this.tokens.get(String(input.token || ""));
    if (!saved || saved.ownerId !== owner.id || saved.expiresAt < Date.now()) throw userError("视频预览已失效，请重新识别");
    const { candidate } = saved;
    const format = candidate.formats.find(item => item.id === input.formatId);
    if (!format) throw userError("请选择可用的视频清晰度");
    let duplicate = this.getStore().findCompletedBySource(candidate.sourceUrl);
    let missingDuplicate = false;
    if (duplicate) { try { await this.existingFile(duplicate); } catch { duplicate = null; missingDuplicate = true; } }
    if (duplicate && input.allowDuplicate !== true) return { duplicate: true, item: duplicate };
    const extension = ["mp4", "webm", "mov", "m4v"].includes(String(format.extension).replace(/^\./, "")) ? String(format.extension).replace(/^\./, "") : "mp4";
    const result = await this.dialog.showSaveDialog(this.getWindow(), { title: "保存视频", defaultPath: path.join(this.app.getPath("downloads"), `${sanitizeDownloadFilename(candidate.title || "视频")}.${extension}`), filters: [{ name: "视频", extensions: [extension] }], properties: ["showOverwriteConfirmation", "createDirectory"] });
    if (result.canceled || !result.filePath) return { cancelled: true };
    if (this.tokens.get(String(input.token || "")) !== saved || saved.ownerId !== owner.id || saved.expiresAt < Date.now()) throw userError("视频地址已过期，请重新识别");
    if (!playableExtensions.has(path.extname(result.filePath).toLowerCase())) throw userError("请使用视频文件扩展名保存");
    const target = saved.contents && !saved.contents.isDestroyed() ? saved.contents : candidate.session || this.getSession();
    const transfer = { url: format.url, downloadUrl: format.url, sourceUrl: candidate.sourceUrl, title: candidate.title, author: candidate.author,
      workspaceId: saved.workspaceId, mimeType: format.mime || "video/mp4", isVideo: true, requestHeaders: candidate.requestHeaders, headers: candidate.requestHeaders };
    const queued = await this.getDownloads().enqueue(target, transfer, result.filePath, { allowDuplicate: input.allowDuplicate === true || missingDuplicate });
    if (queued.item && !queued.duplicate) {
      const cues = candidate.subtitles?.flatMap(track => Array.isArray(track.cues) ? track.cues : []).slice(0, 10000) || [];
      if (cues.length) {
        const text = cues.map(cue => `[${Math.floor(Number(cue.seconds ?? cue.startTime ?? cue.start) || 0)}s] ${String(cue.text || "")}`).join("\n");
        this.getStore().updateItem(queued.item.id, { transcript: text.slice(0, 120000) });
      }
    }
    this.notify(queued.item?.id); return queued;
  }

  async control(input, context) {
    const operation = String(input.operation || "");
    if (!["pause", "resume", "cancel", "retry"].includes(operation)) throw userError("不支持的下载操作");
    const downloads = this.getDownloads();
    const current = this.item(input.id);
    const douyin = /^https:\/\/(?:www\.)?douyin\.com\/video\/\d+$/.test(current.sourceUrl);
    try {
      if (operation === "retry" && current.status === "failed" && current.kind === "video" && douyin) throw Object.assign(new Error("视频地址需要刷新"), { code: "RESOLVE_REQUIRED" });
      return await downloads.action(input.id, operation);
    }
    catch (error) {
      if (operation !== "retry" || error?.code !== "RESOLVE_REQUIRED") throw error;
      const item = this.item(input.id);
      if (item.kind !== "video") throw userError("重启后的普通文件下载需要重新打开原网页点击下载");
      const activeUrl = context?.contents && !context.contents.isDestroyed() ? context.contents.getURL() : "";
      const matchingContents = activeUrl && canonicalSourceUrl(activeUrl) === item.sourceUrl ? context.contents : undefined;
      if (!douyin && !matchingContents) throw userError("请重新打开原视频网页并开始播放，再重试下载");
      const candidate = await this.resolver.resolve({ text: douyin ? item.sourceUrl : "", contents: matchingContents, signal: AbortSignal.timeout(30_000) });
      const format = candidate.formats[0];
      if (!format) throw userError("没有找到可下载的视频，请重新打开原网页");
      return downloads.action(input.id, "retry", { target: candidate.session || this.getSession(), savePath: item.filePath,
        candidate: { ...item, url: format.url, downloadUrl: format.url, isVideo: item.kind === "video", headers: candidate.requestHeaders, requestHeaders: candidate.requestHeaders } });
    }
  }

  async summarize(owner, input) {
    const item = this.item(input.id);
    if (item.kind !== "video") throw userError("请选择视频资料");
    if (!REQUEST_ID.test(String(input.requestId || ""))) throw userError("无效的总结请求");
    if (!item.transcript?.trim()) throw userError("请先导入字幕或粘贴视频文字；当前 AI 接口不会直接读取视频画面或声音");
    if (Array.from(this.summaries.values()).some(value => value.itemId === item.id || value.ownerId === owner.id)) throw userError("请先停止正在生成的总结");
    const controller = new AbortController();
    const key = `${owner.id}:${input.requestId}`;
    const record = { controller, ownerId: owner.id, itemId: item.id }; this.summaries.set(key, record);
    const chunks = splitTranscript(item.transcript);
    let text = "基于字幕／提供的文字生成；未分析视频画面。\n";
    const emit = (status, error, updated) => owner.send({ requestId: input.requestId, id: item.id, text, status, ...(error ? { error } : {}),
      ...(updated ? { summary: updated.summary, summaryStale: updated.summaryStale, summaryDraft: updated.summaryDraft, summaryDraftStatus: updated.summaryDraftStatus } : {}) });
    try {
      emit("streaming");
      for (let i = 0; i < chunks.length; i++) {
        controller.signal.throwIfAborted();
        if (chunks.length > 1) text += `\n第 ${i + 1} / ${chunks.length} 段字幕摘要\n`;
        const prefix = text; let partial = "";
        const response = await this.getAI().run(`media-${owner.id}-${input.requestId}`, "summarize", { page: { title: `${item.title}（视频字幕 ${i + 1}/${chunks.length}）`, url: item.sourceUrl, headings: ["以下仅为字幕文字，保留可核对的时间点"], text: chunks[i] } }, { signal: controller.signal, onDelta: delta => {
          partial += String(delta || ""); text = prefix + partial; emit("streaming");
        } });
        controller.signal.throwIfAborted();
        const answer = String(response?.answer || partial).trim();
        if (!answer) throw Object.assign(new Error("Empty summary"), { code: "EMPTY_RESPONSE" });
        text = prefix + answer + "\n";
      }
      const updated = this.getStore().updateItem(item.id, { summary: text, summaryTranscriptHash: transcriptHash(item.transcript), summaryDraft: "", summaryDraftStatus: "" });
      emit("complete", undefined, updated); this.notify(item.id); return { item: updated };
    } catch (error) {
      const stopped = controller.signal.aborted;
      const label = stopped ? "已停止，以下为未完成总结" : "生成失败，以下为未完成总结";
      const partial = `${label}\n${text}`;
      const updated = this.getStore().updateItem(item.id, { summaryDraft: partial, summaryDraftStatus: stopped ? "cancelled" : "error" });
      text = partial; emit(stopped ? "cancelled" : "error", stopped ? undefined : messageForAIError(error), updated); this.notify(item.id);
      return { item: updated, cancelled: stopped, ...(stopped ? {} : { error: messageForAIError(error) }) };
    } finally { this.summaries.delete(key); }
  }

  async handle(owner, input = {}, context = {}) {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw userError("无效的资料操作");
    if (input.recoverable === true) {
      try { return await this.handle(owner, { ...input, recoverable: false }, context); }
      catch (error) { return { ok: false, issue: mediaIssue(error, input.action) || { code: "MEDIA_OPERATION_FAILED", category: "operation", title: "操作未完成", message: error.mediaUserMessage ? error.message : "请刷新资料后重试，或检查文件与网络状态。", recovery: ["check"] } }; }
    }
    const store = this.getStore();
    const action = String(input.action || "");
    if (action === "list") {
      const result = this.getDownloads().list(input);
      const items = [...result.items];
      // Bounded probes and a 15s cache avoid rescanning files on every progress event.
      let index = 0;
      await Promise.all(Array.from({ length: Math.min(4, items.length) }, async () => {
        for (;;) { const current = index++; if (current >= items.length) break; const item = items[current];
          const fileState = await this.fileState(item, input.checkFiles === true);
          items[current] = { ...item, fileState, issue: fileState.code && fileState.status !== "pending" ? mediaIssue({ code: fileState.code }) : transferIssue(item) };
        }
      }));
      return { ...result, items };
    }
    if (action === "resolve") return this.resolve(owner, input, context);
    if (action === "download") return this.download(owner, input);
    if (action === "control") return this.control(input, context);
    if (action === "detail" || action === "file-check") return this.detail(input.id);
    if (action === "playback-save") {
      const item = this.item(input.id);
      if (item.kind !== "video" || item.status !== "completed") throw userError("请选择已下载的视频");
      let playback;
      try { playback = normalizePlayback(input); } catch (error) { throw userError(error.message); }
      const updated = store.updateItem(item.id, { playback: { ...playback, updatedAt: store.timestamp() } });
      return { playback: updated.playback };
    }
    if (action === "file-relocate") return this.relocate(owner, input);
    if (action === "share-source") { const url = parseDouyinShareText(input.text); await this.openSource(url, context.workspaceId); return { opened: true }; }
    if (action === "tags") { const item = store.updateItem(this.item(input.id).id, { tags: input.tags }); this.notify(item.id); return { item }; }
    if (action === "note-save") {
      const item = this.item(input.id);
      if (item.kind !== "video") throw userError("请选择视频资料");
      const old = input.noteId && store.listNotes(item.id).find(note => note.id === input.noteId);
      if (input.noteId && !old) throw userError("笔记不属于当前视频");
      const note = old ? store.updateNote(old.id, { text: input.text, seconds: input.seconds }) : store.addNote(item.id, { text: input.text, seconds: input.seconds });
      this.notify(item.id); return { note, notes: store.listNotes(item.id) };
    }
    if (action === "note-delete") {
      const item = this.item(input.id); const note = store.listNotes(item.id).find(note => note.id === input.noteId);
      if (!note) throw userError("找不到这条笔记"); store.deleteNote(note.id); this.notify(item.id); return { notes: store.listNotes(item.id) };
    }
    if (action === "subtitle-import" || action === "transcript-save") {
      const item = this.item(input.id);
      if (item.kind !== "video") throw userError("请选择视频资料");
      if (Array.from(this.summaries.values()).some(value => value.itemId === item.id)) throw userError("请先停止总结，再修改字幕");
      let raw = input.text;
      if (action === "subtitle-import") {
        const result = await this.dialog.showOpenDialog(this.getWindow(), { title: "导入字幕或视频文字", properties: ["openFile"], filters: [{ name: "字幕／文字", extensions: ["srt", "vtt", "txt"] }] });
        if (result.canceled || !result.filePaths[0]) return { cancelled: true };
        const filePath = result.filePaths[0];
        if (!/\.(srt|vtt|txt)$/i.test(filePath) || (await fsp.stat(filePath)).size > 2 * 1024 * 1024) throw userError("请选择不超过 2 MB 的 SRT、VTT 或 TXT 文件");
        raw = await fsp.readFile(filePath, "utf8");
      }
      const parsed = parseSubtitleText(String(raw || ""));
      if (parsed.text.length > 120000) throw userError("字幕超过 120,000 字，请分段导入");
      // A summary may start while the import picker or file read is pending.
      if (Array.from(this.summaries.values()).some(value => value.itemId === item.id)) throw userError("请先停止总结，再修改字幕");
      const updated = store.updateItem(item.id, { transcript: parsed.text }); this.notify(item.id); return { item: updated, transcript: parsed.text, cues: transcriptCues(parsed.text) };
    }
    if (action === "summarize") return this.summarize(owner, input);
    if (action === "summary-cancel") { const current = this.summaries.get(`${owner.id}:${input.requestId}`); current?.controller.abort(); return { cancelled: Boolean(current) }; }
    if (action === "offline-save") {
      if (this.offlinePending.has(owner.id)) throw userError("正在保存网页，请稍候");
      this.offlinePending.add(owner.id);
      try { const item = await saveOfflinePage({ contents: context.contents, format: input.format, directory: path.join(this.app.getPath("userData"), "offline-pages"), store, workspaceId: context.workspaceId }); this.notify(item.id); return { item }; }
      finally { this.offlinePending.delete(owner.id); }
    }
    if (action === "offline-read") {
      const item = this.item(input.id); if (item.kind !== "offline") throw userError("请选择离线网页");
      return { item, text: item.transcript || "" };
    }
    if (["open", "reveal", "source"].includes(action)) {
      const item = this.item(input.id);
      if (action === "source") { await this.openSource(item.sourceUrl, item.workspaceId); return { opened: true }; }
      const file = await this.existingFile(item);
      if (action === "reveal") { this.shell.showItemInFolder(file); return { opened: true }; }
      const extension = path.extname(file).toLowerCase();
      if (!(item.kind === "video" && systemMediaExtensions.has(extension)) && !(item.kind === "offline" && item.mimeType === "application/pdf" && extension === ".pdf")) throw userError("此文件不能作为视频或 PDF 打开，请使用打开文件夹；快照请在资料库阅读");
      const result = await this.shell.openPath(file); if (result) throw userError("无法打开文件，请在文件夹中检查默认应用"); return { opened: true };
    }
    throw userError("不支持的资料操作");
  }

  cancelOwner(id) {
    this.resolving.get(id)?.abort();
    for (const value of this.summaries.values()) if (value.ownerId === id) value.controller.abort();
    for (const [key, value] of this.tokens) if (value.ownerId === id) this.tokens.delete(key);
    for (const value of this.relocations.values()) if (value.ownerId === id) value.cancelled = true;
  }

  stop() { for (const controller of this.resolving.values()) controller.abort(); for (const value of this.summaries.values()) value.controller.abort(); for (const value of this.relocations.values()) value.cancelled = true; this.tokens.clear(); this.fileChecks.clear(); }
}

module.exports = { MediaLibraryService, splitTranscript, thumbnailData };
