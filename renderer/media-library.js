(function () {
  function mediaFilters(input = {}) {
    const kind = ["download", "video", "offline"].includes(input.kind) ? input.kind : "download";
    return { kind, query: String(input.query || "").trim(), status: kind === "video" ? "completed" : kind === "offline" ? "" : String(input.status || ""),
      author: String(input.author || "").trim(), tags: [...new Set(input.tags || [])], dateFrom: String(input.dateFrom || ""), dateTo: String(input.dateTo || "") };
  }
  function createMediaPager(query, changed = () => {}) {
    let serial = 0, committed = null, pending = null, failure = null, refreshNeeded = false;
    const snapshot = () => ({ committed, pending, failure });
    const emit = () => changed(snapshot());
    async function load(filters, offset = 0, checkFiles = false) {
      const request = { ...mediaFilters(filters), offset: Math.max(0, offset), limit: 20, checkFiles: checkFiles === true };
      if (pending && !pending.scheduled && JSON.stringify(pending) === JSON.stringify(request)) return;
      const sequence = ++serial; pending = request; failure = null; refreshNeeded = false; emit();
      try {
        let result = await query({ ...request });
        if (sequence !== serial) return;
        const lastOffset = Math.max(0, (Math.ceil((result.total || 0) / request.limit) - 1) * request.limit);
        if (request.offset > lastOffset) { request.offset = lastOffset; result = await query({ ...request }); if (sequence !== serial) return; }
        committed = { ...result, request }; pending = null; emit();
        // A download can finish while file checks are still reading an older
        // snapshot. Coalesce change events into one fresh read after this one.
        if (sequence === serial && refreshNeeded) { refreshNeeded = false; await load(request, request.offset); }
      } catch (error) { if (sequence === serial) { pending = null; refreshNeeded = false; failure = { error, request }; emit(); } }
    }
    return { snapshot, load,
      stage: filters => { ++serial; refreshNeeded = false; pending = { ...mediaFilters(filters), offset: 0, limit: 20, checkFiles: false, scheduled: true }; failure = null; emit(); },
      invalidate: () => {
        if (failure || pending?.scheduled) return;
        if (pending) { refreshNeeded = true; return; }
        return load(committed?.request || {}, committed?.request.offset || 0);
      },
      move: direction => { if (pending || failure || !committed) return; const next = committed.request.offset + direction * 20; if (next >= 0 && next < committed.total) return load(committed.request, next); },
      reload: (checkFiles = false) => { if (!pending && !failure) return load(committed?.request || {}, committed?.request.offset || 0, checkFiles); },
      retry: () => { if (!pending && failure) return load(failure.request, failure.request.offset, failure.request.checkFiles); },
    };
  }
  function sameNoteDraft(left, right) {
    return Boolean(left && right && left.noteId === right.noteId && left.note === right.note && String(left.seconds) === String(right.seconds));
  }
  function createPlaybackProgress({ save, changed = () => {}, now = () => Date.now(), interval = 5000 }) {
    const pending = new Map(), persisted = new Map(); let tail = null, lastAttempt = 0;
    async function flush() {
      if (tail) return tail;
      tail = (async () => {
        while (pending.size) {
          const [id, value] = pending.entries().next().value;
          lastAttempt = now();
          try {
            await save({ id, ...value }); persisted.set(id, JSON.stringify(value));
            if (pending.get(id) === value) pending.delete(id);
            changed("");
          } catch { changed("播放位置未保存，请重试；视频仍可继续播放。"); return false; }
        }
        return true;
      })().finally(() => { tail = null; });
      return tail;
    }
    function record(id, input, force = false) {
      if (!id || !Number.isFinite(input.seconds) || !Number.isFinite(input.duration) || input.duration <= 0) return;
      const value = { seconds: Math.max(0, Math.min(input.seconds, input.duration)), duration: input.duration, completed: input.completed === true };
      if (persisted.get(id) === JSON.stringify(value) && !pending.has(id)) return;
      pending.set(id, value);
      if (force || now() - lastAttempt >= interval) void flush();
    }
    return { record, flush };
  }
  async function playMedia(player, isCurrent = () => true) {
    try { await player.play(); }
    catch (error) {
      // A user's pause or a newer media selection cancels a pending play request.
      if (error?.name === "AbortError" && (player.paused || !isCurrent())) return;
      throw error;
    }
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { mediaFilters, createMediaPager, sameNoteDraft, createPlaybackProgress, playMedia };
  if (typeof window === "undefined") return;
  const api = window.siteNest;
  const byId = id => document.getElementById(id);
  if (!byId("mediaPage")) return;
  const labels = { queued: "排队中", downloading: "下载中", paused: "已暂停", complete: "已完成", completed: "已完成", error: "下载失败", failed: "下载失败", cancelled: "已取消", interrupted: "下载中断" };
  const pageSize = 20;
  let kind = "download";
  let renderedList = null;
  let detailSequence = 0;
  let navigationSequence = 0;
  let active = false;
  let selection = null;
  let preview = null;
  let resolving = false;
  let downloading = false;
  let savingOffline = false;
  let noteId = "";
  let summaryRequest = null;
  let searchTimer;
  let searchComposing = false;
  let refreshTimer;
  let playbackId = "", playbackReady = false, playbackTouched = false, resumeSeconds = 0, pendingSeek = null;
  const drafts = new Map();
  const draftEntries = new Map();
  const noteSaves = new Map();
  const element = (tag, text = "", className = "") => { const node = document.createElement(tag); node.textContent = text; if (className) node.className = className; return node; };
  const status = text => { byId("mediaStatus").textContent = text; };
  const request = input => {
    if (typeof api?.mediaLibrary !== "function") return Promise.reject(new Error("下载与资料服务尚未就绪，请重启栖页后重试。"));
    return api.mediaLibrary({ ...input, recoverable: true }).then(result => {
      if (result?.ok === false && result.issue) throw Object.assign(new Error(result.issue.message || "操作未完成"), { code: result.issue.code, issue: result.issue });
      return result;
    });
  };
  const run = fn => Promise.resolve().then(fn).catch(error => { status(error?.message || "操作未完成，请重试。"); showToast("操作未完成", error?.message || "请重试", "error"); });
  const button = (text, action, className = "secondary-button compact-button") => {
    const node = element("button", text, className); node.type = "button";
    node.addEventListener("click", () => run(async () => { node.disabled = true; try { await action(); } finally { node.disabled = false; } }));
    return node;
  };
  const isComplete = item => ["complete", "completed"].includes(item?.status);
  const tagsFrom = value => [...new Set(String(value || "").split(/[,，、\n]/).map(tag => tag.trim()).filter(Boolean))].slice(0, 20);
  const bytes = value => {
    const number = Math.max(0, Number(value) || 0);
    if (number < 1024) return `${Math.round(number)} B`;
    if (number < 1024 * 1024) return `${(number / 1024).toFixed(1)} KB`;
    if (number < 1024 * 1024 * 1024) return `${(number / 1024 / 1024).toFixed(1)} MB`;
    return `${(number / 1024 / 1024 / 1024).toFixed(2)} GB`;
  };
  const time = value => { const seconds = Math.max(0, Math.floor(Number(value) || 0)); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`; };
  const date = value => { const result = new Date(value); return Number.isFinite(result.getTime()) ? result.toLocaleDateString("zh-CN") : ""; };
  const safeAssetURL = value => {
    if (/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z\d+/=]+$/i.test(String(value || ""))) return value;
    try { const url = new URL(value); if (url.protocol === "qiye-media:" && url.hostname === "asset") return url.href; } catch { /* Missing or unsupported thumbnail. */ }
    return "";
  };
  const recoveryBox = element("section", "", "media-recovery"); recoveryBox.id = "mediaRecovery"; recoveryBox.hidden = true; recoveryBox.setAttribute("aria-live", "polite"); byId("mediaResolveForm").after(recoveryBox);
  const fileBox = element("section", "", "media-recovery"); fileBox.id = "mediaFileRecovery"; fileBox.hidden = true; fileBox.setAttribute("aria-live", "polite"); byId("mediaPlayerHint").after(fileBox);
  const resumeBox = element("div", "", "media-resume"); resumeBox.id = "mediaResume"; resumeBox.hidden = true;
  const resumeText = element("span"); resumeText.id = "mediaResumeText";
  const continuePlayback = button("继续播放", () => seekVideo(resumeSeconds, true)); continuePlayback.id = "mediaContinuePlayback";
  const restartPlayback = button("从头播放", () => seekVideo(0, true), "text-button"); restartPlayback.id = "mediaRestartPlayback";
  resumeBox.append(resumeText, continuePlayback, restartPlayback); byId("mediaPlayer").after(resumeBox);
  const playbackFeedback = element("div", "", "media-playback-feedback"); playbackFeedback.hidden = true;
  const playbackStatus = element("span", "播放进度自动保存在本机。", "media-inline-hint"); playbackStatus.id = "mediaPlaybackStatus"; playbackStatus.setAttribute("role", "status");
  const playbackRetry = button("重试保存", () => playbackProgress.flush(), "text-button"); playbackRetry.id = "mediaPlaybackRetry"; playbackRetry.hidden = true;
  playbackFeedback.append(playbackStatus, playbackRetry); resumeBox.after(playbackFeedback);
  const playbackProgress = createPlaybackProgress({ save: input => request({ action: "playback-save", ...input }), changed: error => {
    playbackStatus.textContent = error || "播放进度自动保存在本机。"; playbackRetry.hidden = !error;
  } });
  const cueBox = element("details", "", "media-cues"); cueBox.id = "mediaCues"; cueBox.hidden = true;
  const cueHeading = element("summary", "时间字幕"), cueRows = element("div", "", "media-cue-rows");
  cueBox.append(cueHeading, cueRows); byId("mediaTranscriptForm").after(cueBox);
  const matchBox = element("section", "", "media-search-match"); matchBox.id = "mediaSearchMatch"; matchBox.hidden = true; matchBox.setAttribute("aria-label", "搜索命中位置");
  byId("mediaDetail").querySelector(".media-detail-heading").after(matchBox);

  function capturePlayback(force = false) {
    const player = byId("mediaPlayer");
    if (!playbackId || !playbackReady || !playbackTouched || !resumeBox.hidden) return;
    playbackProgress.record(playbackId, { seconds: player.currentTime, duration: player.duration, completed: player.ended }, force);
  }
  function seekVideo(seconds, play = false) {
    const player = byId("mediaPlayer");
    if (!playbackId || player.hidden) return;
    resumeBox.hidden = true; resumeSeconds = 0; playbackTouched = true;
    const value = Math.max(0, Number(seconds) || 0);
    if (!playbackReady) { pendingSeek = { seconds: value, play }; return; }
    player.currentTime = Math.min(value, Number.isFinite(player.duration) ? Math.max(0, player.duration - 0.05) : value);
    capturePlayback(true);
    if (play) {
      const id = playbackId, source = player.getAttribute("src");
      return playMedia(player, () => playbackId === id && player.getAttribute("src") === source);
    }
  }
  function resetPlayback(detail) {
    const item = detail.item;
    playbackId = detail.playbackUrl && item.kind === "video" ? item.id : "";
    playbackReady = false; playbackTouched = false; pendingSeek = null;
    resumeSeconds = !item.playback?.completed && Number(item.playback?.seconds) >= 1 ? Number(item.playback.seconds) : 0;
    resumeBox.hidden = !playbackId || !resumeSeconds;
    resumeText.textContent = `上次看到 ${time(resumeSeconds)}`;
    continuePlayback.disabled = true; restartPlayback.disabled = true;
    playbackFeedback.hidden = !playbackId;
  }
  function renderCues(cues = [], targetSeconds) {
    cueRows.replaceChildren(); cueBox.hidden = !cues.length;
    cueHeading.textContent = `已保存的时间字幕 · ${cues.length} 条`;
    let count = 0;
    const matchedIndex = typeof targetSeconds === "number" ? cues.findIndex(cue => cue.seconds === targetSeconds) : -1;
    const append = () => {
      more.remove();
      for (const cue of cues.slice(count, count + 100)) {
        const row = element("div", "", "media-cue"); row.dataset.seconds = String(cue.seconds);
        const seek = button(time(cue.seconds), () => seekVideo(cue.seconds), "media-note-seek"); seek.disabled = byId("mediaPlayer").hidden;
        row.append(seek, element("span", cue.text)); cueRows.append(row);
      }
      count += 100; if (count < cues.length) cueRows.append(more);
    };
    const more = button("显示更多字幕", append, "text-button");
    // Search can reveal a late cue without adding thousands of DOM rows.
    if (matchedIndex >= 100) {
      count = Math.floor(matchedIndex / 100) * 100;
      const start = button("返回开头字幕", () => renderCues(cues), "text-button"); start.id = "mediaCuesStart"; cueRows.append(start);
    }
    append();
    if (matchedIndex >= 0) { cueBox.open = true; cueRows.querySelector(`[data-seconds="${targetSeconds}"]`)?.classList.add("is-search-match"); }
  }
  function highlightText(node, query) {
    const text = node.textContent || "", offset = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
    if (offset < 0) return null;
    const mark = element("mark", text.slice(offset, offset + query.length));
    node.replaceChildren(document.createTextNode(text.slice(0, offset)), mark, document.createTextNode(text.slice(offset + query.length)));
    return mark;
  }
  function locateMatch(target) {
    const query = String(target?.query || "").trim().slice(0, 500), match = target?.match;
    matchBox.hidden = true; matchBox.replaceChildren();
    if (!query || !match || !selection) return false;
    const fieldLabels = { note: "时间点笔记", transcript: "视频文字", offline: "网页正文", summary: "视频总结", summaryDraft: "未完成总结", title: "标题", author: "作者", tags: "标签", source: "原网页" };
    const excerpt = element("p", match.excerpt || query); highlightText(excerpt, query);
    matchBox.append(element("strong", `找到「${query}」 · ${fieldLabels[match.field] || "资料"}`), excerpt);
    if (typeof match.seconds === "number" && !byId("mediaPlayer").hidden) matchBox.append(button(`跳到 ${time(match.seconds)}`, () => seekVideo(match.seconds)));
    let focus;
    if (match.field === "note") {
      const row = [...byId("mediaNotes").children].find(node => node.dataset.noteId === match.noteId);
      if (row) { row.classList.add("is-search-match"); focus = highlightText(row.querySelector("p"), query) || row; }
    } else if (match.field === "transcript") {
      const input = byId("mediaTranscript"), offset = input.value.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
      if (offset >= 0) { input.focus({ preventScroll: true }); input.setSelectionRange(offset, offset + query.length); input.scrollTop = Math.max(0, input.value.slice(0, offset).split("\n").length - 2) * parseFloat(getComputedStyle(input).lineHeight || "24"); focus = input; }
      renderCues(selection.cues || [], match.seconds);
    } else if (["offline", "summary", "summaryDraft", "title"].includes(match.field)) {
      const node = byId({ offline: "mediaOfflineText", summary: "mediaSummary", summaryDraft: "mediaSummaryDraft", title: "mediaDetailTitle" }[match.field]);
      focus = highlightText(node, query) || node;
    } else if (match.field === "tags") focus = byId("mediaTags");
    matchBox.hidden = false;
    (focus || matchBox).scrollIntoView({ block: "center", behavior: "instant" });
    return true;
  }
  const draftBox = element("div", "", "media-draft-feedback");
  const draftStatus = element("span"); draftStatus.id = "mediaDraftStatus"; draftStatus.setAttribute("role", "status");
  const discardDraft = button("丢弃草稿", async () => {
    const id = selection?.item.id, entry = draftEntries.get(id);
    if (!entry || discardDraft.disabled && entry.saving) return;
    const snapshot = readDraft();
    await draftStore.discard(entry);
    if (selection?.item.id === id) {
      if (JSON.stringify(readDraft()) !== JSON.stringify(snapshot)) { rememberDraft(); return; }
      applyDraft(entry.values); drafts.set(id, { ...entry.values }); updateNoteControls();
    } else drafts.set(id, { ...entry.values });
    updateDraftStatus();
  }, "text-button"); discardDraft.id = "mediaDiscardDraft";
  const retryDraft = button("重试保存", async () => {
    const entry = draftEntries.get(selection?.item.id);
    if (entry) { rememberDraft(); await draftStore.retry(entry); updateDraftStatus(); }
  }, "text-button"); retryDraft.id = "mediaRetryDraft";
  const restoreDraft = button("恢复旧草稿", () => {
    const entry = draftEntries.get(selection?.item.id);
    if (entry) { draftStore.restore(entry); applyDraft(entry.values); drafts.set(selection.item.id, { ...entry.values }); updateNoteControls(); updateDraftStatus(); }
  }, "text-button"); restoreDraft.id = "mediaRestoreDraft";
  const keepDraft = button("保留当前输入", () => {
    const entry = draftEntries.get(selection?.item.id);
    if (entry) { rememberDraft(); draftStore.keep(entry); updateDraftStatus(); }
  }, "text-button"); keepDraft.id = "mediaKeepDraft";
  draftBox.append(draftStatus, restoreDraft, keepDraft, retryDraft, discardDraft);
  byId("mediaDetail").querySelector(".media-detail-heading").after(draftBox);
  const summaryDraftBox = element("details", "", "media-summary-attempt"); summaryDraftBox.open = true; summaryDraftBox.hidden = true;
  summaryDraftBox.append(element("summary", "本次生成（尚未完成）"));
  const summaryDraftText = element("div", "", "media-summary"); summaryDraftText.id = "mediaSummaryDraft";
  summaryDraftBox.append(summaryDraftText); byId("mediaSummary").after(summaryDraftBox);
  const draftStore = window.QiyeMediaDrafts.createMediaDrafts({ api, changed: entry => {
    if (selection?.item.id === entry.key.id) updateDraftStatus();
  } });

  const readDraft = () => ({ tags: byId("mediaTags").value, transcript: byId("mediaTranscript").value,
    note: byId("mediaNoteText").value, seconds: byId("mediaNoteSeconds").value, noteId });
  const baseDraft = detail => ({ tags: (detail.item.tags || []).join("，"), transcript: detail.item.transcript || detail.transcript || "",
    note: "", seconds: "0", noteId: "" });
  function applyDraft(value) {
    byId("mediaTags").value = value.tags; byId("mediaTranscript").value = value.transcript;
    byId("mediaNoteText").value = value.note; byId("mediaNoteSeconds").value = value.seconds;
    noteId = value.noteId || ""; byId("mediaCancelNoteEdit").hidden = !noteId;
  }
  function updateDraftStatus() {
    const entry = draftEntries.get(selection?.item.id);
    draftStatus.textContent = !entry ? "正在读取本机草稿…" : entry.error || (entry.conflict
      ? "原资料或草稿已变化，请选择要保留的内容。"
      : entry.saving ? "正在保存本机草稿…" : entry.restored ? "已恢复本机草稿，正式保存后生效。"
      : draftStore.dirty(entry) ? JSON.stringify({ base: entry.base, values: entry.values }) === entry.persisted
        ? "草稿已加密保存在本机，正式保存后生效。" : "正在保存本机草稿…"
      : "未保存的修改会自动保存在本机。");
    retryDraft.hidden = !entry?.error; restoreDraft.hidden = !entry?.conflict;
    keepDraft.hidden = !entry?.conflict;
    discardDraft.hidden = !entry || (!draftStore.dirty(entry) && !entry.conflict);
    discardDraft.disabled = Boolean(entry?.saving);
  }
  function cacheDraft(id, value) {
    drafts.set(id, value); draftStore.set(draftEntries.get(id), value);
  }
  function showSummary(item = selection?.item) {
    byId("mediaSummary").textContent = item?.summary || "尚未生成总结。";
    byId("mediaSummaryStatus").textContent = item?.summaryStale ? "字幕已变化，当前总结待更新；重新生成成功后替换。" : "";
    summaryDraftText.textContent = item?.summaryDraft || "";
    summaryDraftBox.hidden = !item?.summaryDraft;
    summaryDraftBox.querySelector("summary").textContent = item?.summaryDraftStatus === "cancelled" ? "上次生成已停止（未完成）" : "上次生成失败（未完成）";
  }

  function showResolveIssue(error, current) {
    const issue = error.issue || { title: "视频识别失败", message: error.message || "打开原网页并播放视频后重新识别。", recovery: ["resolve", "share-source", "current"] };
    recoveryBox.replaceChildren(element("strong", issue.title), element("p", issue.message));
    recoveryBox.dataset.issue = issue.code || "RESOLVE_FAILED";
    const actions = element("div", "", "media-button-row");
    if (issue.recovery.includes("resolve")) actions.append(button("重新识别", () => resolveVideo(current)));
    if (issue.recovery.includes("edit")) actions.append(button("修改分享链接", () => byId("mediaShareInput").focus()));
    if (issue.recovery.includes("share-source") && byId("mediaShareInput").value.trim()) actions.append(button("打开分享原网页", async () => {
      await request({ action: "share-source", text: byId("mediaShareInput").value });
      navigateTo("browser"); showToast("原网页已打开", "完成网页提示并播放视频后，点击工具栏“下载视频”。", "success");
    }));
    if (issue.recovery.includes("current")) actions.append(button("重新识别当前网页", () => resolveVideo(true), "text-button"));
    recoveryBox.append(actions); recoveryBox.hidden = false;
  }

  async function relocateFile(id) {
    const detailIntent = detailSequence, navigationIntent = navigationSequence; rememberDraft();
    const result = await request({ action: "file-relocate", id });
    if (result.cancelled) { status("已取消重新定位，原记录未修改。"); return; }
    await loadList();
    if (selection?.item.id === id && detailIntent === detailSequence && navigationIntent === navigationSequence) await selectItem(id, navigationIntent);
    status("文件位置已更新，原笔记、标签、字幕和总结已保留。");
  }

  async function checkFile(id) {
    const detailIntent = detailSequence, navigationIntent = navigationSequence;
    const detail = await request({ action: "file-check", id });
    await loadList();
    if (selection?.item.id === id && detailIntent === detailSequence && navigationIntent === navigationSequence) await selectItem(id, navigationIntent);
    status(detail.fileState?.status === "available" ? "本地文件可访问。" : detail.issue?.message || "文件检查已完成。");
  }

  function renderFileRecovery(detail, playbackFailed = false) {
    const item = detail.item;
    const issue = detail.issue || (playbackFailed ? { title: "视频无法解码", message: "本地文件仍然存在，可能使用了不支持的编码或文件已损坏。可尝试系统播放器。" } : null);
    fileBox.replaceChildren(); fileBox.hidden = !isComplete(item);
    if (!isComplete(item)) return;
    if (issue) fileBox.append(element("strong", issue.title), element("p", issue.message));
    else fileBox.append(element("p", "文件移动后可重新定位原文件，保留已有笔记和总结。"));
    const actions = element("div", "", "media-button-row");
    actions.append(button("重新定位原文件", () => relocateFile(item.id)), button("重新检查文件", () => checkFile(item.id), "text-button"));
    fileBox.append(actions); fileBox.dataset.issue = issue?.code || (playbackFailed ? "PLAYBACK_FAILED" : "");
  }

  function updateCapture() {
    byId("mediaCapture").hidden = kind === "video";
    byId("mediaDownloadGuide").hidden = kind !== "download";
    byId("mediaResolveForm").hidden = kind !== "download";
    byId("mediaOfflineHint").hidden = kind !== "offline";
    byId("mediaPreview").hidden = kind !== "download" || !preview;
    byId("mediaShareInput").disabled = resolving || downloading;
    byId("mediaResolveButton").disabled = resolving || downloading;
    byId("mediaResolveButton").textContent = resolving ? "正在识别…" : "预览视频";
    byId("browserDownloadVideo").disabled = resolving || downloading;
    byId("mediaDismissPreview").disabled = downloading;
    byId("mediaFormat").disabled = downloading;
    const step = downloading ? "mediaStepSave" : preview ? "mediaStepPreview" : "mediaStepLink";
    for (const id of ["mediaStepLink", "mediaStepPreview", "mediaStepSave"]) {
      if (id === step) byId(id).setAttribute("aria-current", "step");
      else byId(id).removeAttribute("aria-current");
    }
  }

  function updateFilters() {
    const advanced = ["mediaAuthor", "mediaTagFilter", "mediaDateFrom", "mediaDateTo"].filter(id => byId(id).value).length;
    byId("mediaAdvancedSummary").textContent = advanced ? `更多筛选 · ${advanced} 项` : "更多筛选";
    byId("mediaResetFilters").hidden = !advanced && !byId("mediaQuery").value && !(kind === "download" && byId("mediaStatusFilter").value);
  }

  function clearFilters() {
    clearTimeout(searchTimer);
    searchComposing = false;
    byId("mediaFilters").reset(); byId("mediaDateTo").setCustomValidity(""); updateFilters();
  }

  function dismissPreview() { preview = null; updateCapture(); }

  function updateQuality() {
    const select = byId("mediaFormat");
    byId("mediaQualitySummary").textContent = `画质：${select.selectedOptions[0]?.textContent || "暂无可用画质"} · 可调整`;
  }

  function rememberDraft() {
    if (!selection) return;
    cacheDraft(selection.item.id, readDraft());
  }

  function resetNote() {
    noteId = ""; byId("mediaNoteText").value = ""; byId("mediaNoteSeconds").value = "0";
    byId("mediaCancelNoteEdit").hidden = true; byId("mediaSaveNote").textContent = "保存笔记";
    updateNoteControls();
  }

  const readNoteDraft = () => ({ note: byId("mediaNoteText").value, seconds: byId("mediaNoteSeconds").value, noteId });
  function updateNoteControls() {
    const pending = noteSaves.get(selection?.item.id);
    byId("mediaSaveNote").disabled = Boolean(pending);
    byId("mediaSaveNote").textContent = pending ? pending.type === "delete" ? "处理中…" : "保存中…" : noteId ? "保存修改" : "保存笔记";
    byId("mediaNoteForm").setAttribute("aria-busy", String(Boolean(pending)));
    byId("mediaNoteStatus").textContent = pending ? pending.type === "delete" ? "正在删除笔记…" : "正在保存本次提交。可以继续编辑，新输入会保留。" : "";
  }

  function closeDetail(preserveNavigation = false) {
    if (preserveNavigation !== true) ++navigationSequence;
    rememberDraft(); ++detailSequence;
    capturePlayback(true); playbackId = ""; playbackReady = false;
    byId("mediaPlayer").pause(); byId("mediaPlayer").removeAttribute("src"); byId("mediaPlayer").load();
    selection = null; byId("mediaDetail").hidden = true; byId("mediaLayout").classList.remove("has-detail");
    byId("mediaList").querySelectorAll("[aria-selected]").forEach(node => node.setAttribute("aria-selected", "false"));
  }

  function updateSummaryControls() {
    const ownsRequest = Boolean(summaryRequest && summaryRequest.itemId === selection?.item.id);
    byId("mediaStopSummary").hidden = !ownsRequest;
    byId("mediaStopSummary").disabled = summaryRequest?.stopping === true;
    byId("mediaStopSummary").textContent = summaryRequest?.stopping ? "正在停止…" : summaryRequest?.stopFailed ? "重试停止" : "停止生成";
    byId("mediaSummarize").disabled = Boolean(summaryRequest);
    byId("mediaImportSubtitle").disabled = ownsRequest;
    byId("mediaSaveTranscript").disabled = ownsRequest;
    byId("mediaTranscript").disabled = ownsRequest;
    if (ownsRequest) {
      summaryDraftBox.hidden = false;
      summaryDraftBox.querySelector("summary").textContent = "本次生成（尚未完成）";
      summaryDraftText.textContent = summaryRequest.text || "正在连接 AI…";
      byId("mediaSummaryStatus").textContent = summaryRequest.stopFailed ? "停止请求未完成，回答可能仍在生成。可点击“重试停止”。" : summaryRequest.stopping ? "正在请求停止生成…" : "正在根据已保存的文字生成总结，可以随时停止。";
    }
  }

  const readMediaFilters = () => mediaFilters({ kind, query: byId("mediaQuery").value, status: byId("mediaStatusFilter").value,
    author: byId("mediaAuthor").value, tags: tagsFrom(byId("mediaTagFilter").value), dateFrom: byId("mediaDateFrom").value, dateTo: byId("mediaDateTo").value });
  const quickFilters = () => mediaFilters({ ...(listPager.snapshot().committed?.request || {}), kind, query: byId("mediaQuery").value, status: byId("mediaStatusFilter").value });
  function renderListFeedback({ committed, pending, failure }) {
    updateFilters();
    const list = byId("mediaList"), sameKind = !committed || committed.request.kind === kind;
    list.setAttribute("aria-busy", String(Boolean(pending))); list.inert = Boolean(pending) || !sameKind;
    const feedback = byId("mediaListStatus");
    feedback.textContent = pending?.scheduled ? "输入完成后搜索，暂时保留上次结果…" : pending ? (committed ? "正在读取资料，以下暂时保留上次结果…" : "正在读取资料…") : failure
      ? (window.QiyeErrorFeedback?.describe(failure.error, { fallback: "资料读取未完成", retained: committed ? "以下保留上次读取结果" : "", nextStep: "点击“重试读取”再试一次" }) || "资料读取未完成，请点击“重试读取”。") : "";
    byId("mediaRetryList").hidden = !failure; byId("mediaRetryList").disabled = Boolean(pending);
    const applied = committed ? mediaFilters(committed.request) : null;
    const changed = applied && JSON.stringify(readMediaFilters()) !== JSON.stringify(applied);
    byId("mediaFilterHint").textContent = changed ? "筛选已修改，列表仍显示已应用的条件。点击“应用筛选”更新；翻页不会应用未提交的修改。" : "";
    const offset = committed?.request.offset || 0, total = committed?.total || 0;
    byId("mediaPrevious").disabled = Boolean(pending || failure) || !sameKind || offset === 0;
    byId("mediaNext").disabled = Boolean(pending || failure) || !sameKind || offset + pageSize >= total;
    byId("mediaPageInfo").textContent = total ? `${offset + 1}–${Math.min(offset + pageSize, total)} / ${total} 条` : "暂无记录";
    document.querySelector(".media-pagination").hidden = total <= pageSize;
    if (committed && committed !== renderedList) { renderedList = committed; renderList(committed); }
  }
  const listPager = createMediaPager(input => request({ action: "list", ...input }), renderListFeedback);
  function loadList(checkFiles = false) { return listPager.reload(checkFiles === true); }
  function applyFilters(filters = readMediaFilters()) {
    clearTimeout(searchTimer);
    const invalid = filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo;
    byId("mediaDateTo").setCustomValidity(invalid ? "结束日期不能早于开始日期。" : "");
    if (invalid) { byId("mediaListStatus").textContent = "结束日期不能早于开始日期，请修改日期后再应用。"; byId("mediaDateTo").reportValidity(); return; }
    return listPager.load(filters);
  }
  function renderList(result) {
    const list = byId("mediaList"), filters = result.request;
    list.replaceChildren();
    if (!result.items?.length) {
      const empty = element("div", "", "media-empty");
      const filtered = Boolean(filters.query || filters.author || filters.tags.length || filters.dateFrom || filters.dateTo || (filters.kind === "download" && filters.status));
      const headings = { download: "让喜欢的视频留下来", video: "你的视频收藏，从一次下载开始", offline: "离线也能读到值得留下的内容" };
      const hints = { download: "粘贴上方的抖音分享内容，或在浏览网页时点击“下载视频”。", video: "下载完成的视频会出现在这里，可播放、打标签并记录时间点笔记。", offline: "浏览网页时点击工具栏的“离线保存”，选择阅读快照或 PDF。" };
      empty.append(element("span", kind === "download" ? "↓" : kind === "video" ? "▷" : "▤", "media-empty-icon"), element("strong", filtered ? "没有匹配的资料" : headings[kind]), element("p", filtered ? "试试调整搜索词、日期或标签。" : hints[kind]));
      if (filtered) empty.append(button("清除筛选", async () => { clearFilters(); await applyFilters(); }));
      else if (kind !== "offline") empty.append(button(kind === "video" ? "去下载视频" : "粘贴链接开始", async () => { await selectKind("download"); byId("mediaShareInput").focus(); byId("mediaCapture").scrollIntoView({ block: "nearest" }); }));
      list.append(empty);
    }
    for (const item of result.items || []) renderItem(item, list);
  }

  function renderItem(item, list) {
    const row = element("article", "", "media-item"); row.dataset.mediaId = item.id;
    const main = element("button", "", "media-item-main"); main.type = "button"; main.setAttribute("aria-selected", String(selection?.item.id === item.id));
    const badge = element("span", item.kind === "offline" ? (item.mimeType === "application/pdf" ? "PDF" : "网页") : item.kind === "video" ? "视频" : "文件", "media-item-badge");
    const copy = element("div", "", "media-item-copy");
    copy.append(element("strong", item.title || "未命名资料"), element("small", [item.author || "", date(item.createdAt), ...(item.tags || []).map(tag => `#${tag}`)].filter(Boolean).join(" · ")));
    const missing = ["missing", "unavailable"].includes(item.fileState?.status);
    const meta = element("span", missing ? item.fileState.status === "missing" ? "文件缺失" : "文件不可访问" : labels[item.status] || item.status || "已保存", `media-state media-state--${missing || ["error", "failed", "interrupted"].includes(item.status) ? "error" : isComplete(item) ? "complete" : "pending"}`);
    main.append(badge, copy, meta); main.addEventListener("click", () => run(() => selectItem(item.id))); row.append(main);
    if (kind === "download") {
      const progress = element("div", "", "media-download-progress");
      const bar = element("progress"); bar.max = Math.max(1, Number(item.totalBytes) || 1);
      if (isComplete(item)) bar.value = bar.max;
      else if (item.totalBytes > 0) bar.value = Math.min(item.receivedBytes || 0, item.totalBytes);
      else if (item.status !== "downloading") bar.value = 0;
      bar.setAttribute("aria-label", `${item.title || "文件"}下载进度`);
      const speed = Number(item.speedBytesPerSecond ?? item.speed ?? 0);
      const percent = item.totalBytes > 0 ? `${Math.min(100, Math.round((item.receivedBytes || 0) / item.totalBytes * 100))}% · ` : "";
      progress.append(bar, element("small", `${percent}${bytes(item.receivedBytes)}${item.totalBytes > 0 ? ` / ${bytes(item.totalBytes)}` : ""}${item.status === "downloading" && speed > 0 ? ` · ${bytes(speed)}/s` : ""}`)); row.append(progress);
      if (item.error && !item.issue) row.append(element("p", typeof item.error === "string" ? item.error : item.error.message || "下载未完成，请重试。", "media-item-error"));
    }
    if (item.issue) row.append(element("p", `${item.issue.title}：${item.issue.message}`, "media-item-error"));
    const actions = element("div", "", "media-item-actions");
    const control = operation => async () => { await request({ action: "control", id: item.id, operation }); await loadList(); };
    if (item.status === "downloading") actions.append(button("暂停", control("pause")));
    if (item.status === "paused") actions.append(button("继续下载", control("resume")));
    if (["queued", "downloading", "paused"].includes(item.status)) actions.append(button("取消下载", control("cancel")));
    if (["error", "failed", "cancelled", "interrupted"].includes(item.status) && item.kind !== "offline") actions.append(button(item.issue?.code === "RESOLVE_REQUIRED" ? "刷新地址并重试" : "重新下载", control("retry")));
    if (isComplete(item)) {
      actions.append(button(item.kind === "offline" ? "阅读 / 详情" : item.kind === "video" ? missing ? "笔记 / 详情" : "播放 / 笔记" : "查看详情", () => selectItem(item.id)));
      if (missing) actions.append(button("重新定位原文件", () => relocateFile(item.id)), button("重新检查", () => checkFile(item.id)));
      else actions.append(button("打开文件夹", () => request({ action: "reveal", id: item.id })));
    }
    if (item.sourceUrl) actions.append(button("原网页", () => request({ action: "source", id: item.id }), "text-button"));
    row.append(actions); list.append(row);
  }

  function renderNotes(notes) {
    const list = byId("mediaNotes"); list.replaceChildren();
    if (!notes.length) list.append(element("p", "播放到值得记录的地方，添加第一条笔记。", "media-inline-hint"));
    for (const note of notes) {
      const row = element("article", "", "media-note"); row.dataset.noteId = note.id;
      const seek = button(time(note.seconds), () => seekVideo(note.seconds), "media-note-seek");
      seek.disabled = byId("mediaPlayer").hidden;
      const actions = element("div", "", "media-button-row");
      actions.append(button("编辑", () => { noteId = note.id; byId("mediaNoteText").value = note.text; byId("mediaNoteSeconds").value = String(note.seconds || 0); byId("mediaCancelNoteEdit").hidden = false; updateNoteControls(); rememberDraft(); byId("mediaNoteText").focus(); }, "text-button"));
      const remove = button("删除", async () => {
        if (!selection || noteSaves.has(selection.item.id)) return;
        if (remove.dataset.confirm !== "true") { remove.dataset.confirm = "true"; remove.textContent = "确认删除"; return; }
        const id = selection.item.id, submitted = readNoteDraft(); noteSaves.set(id, { type: "delete" }); updateNoteControls();
        try {
          const updated = await request({ action: "note-delete", id, noteId: note.id });
          const savedDraft = drafts.get(id);
          if (savedDraft?.noteId === note.id) cacheDraft(id, sameNoteDraft(savedDraft, submitted)
            ? { ...savedDraft, note: "", seconds: "0", noteId: "" } : { ...savedDraft, noteId: "" });
          if (selection?.item.id === id) {
            if (noteId === note.id) {
              if (sameNoteDraft(readNoteDraft(), submitted)) resetNote();
              else { noteId = ""; byId("mediaCancelNoteEdit").hidden = true; updateNoteControls(); }
            }
            selection.notes = updated.notes || selection.notes.filter(entry => entry.id !== note.id); renderNotes(selection.notes); rememberDraft();
            status("笔记已删除。");
          }
        } finally { noteSaves.delete(id); updateNoteControls(); }
      }, "text-button");
      actions.append(remove); row.append(seek, element("p", note.text), actions); list.append(row);
    }
  }

  async function selectItem(id, navigationIntent = ++navigationSequence, target) {
    if (navigationIntent !== navigationSequence) return;
    rememberDraft(); capturePlayback(true); const sequence = ++detailSequence;
    if (playbackId === id) await playbackProgress.flush();
    if (sequence !== detailSequence || navigationIntent !== navigationSequence) return;
    status("正在读取资料…");
    const detail = await request({ action: "detail", id });
    if (sequence !== detailSequence || navigationIntent !== navigationSequence) return;
    const entry = await draftStore.open({ kind: "media", id, workspaceId: ["personal", "work", "research"].includes(detail.item.workspaceId) ? detail.item.workspaceId : "personal" }, baseDraft(detail));
    if (sequence !== detailSequence || navigationIntent !== navigationSequence) return;
    // The outgoing record remains editable while detail and its draft are loading.
    rememberDraft();
    draftEntries.set(id, entry);
    if (entry.values.noteId && !(detail.notes || []).some(note => note.id === entry.values.noteId)) draftStore.set(entry, { ...entry.values, noteId: "" });
    drafts.set(id, entry.values);
    capturePlayback(true);
    selection = detail;
    const item = detail.item; const draft = drafts.get(id);
    byId("mediaDetail").hidden = false; byId("mediaLayout").classList.add("has-detail");
    byId("mediaDetailTitle").textContent = item.title || "未命名资料";
    byId("mediaDetailKind").textContent = item.kind === "offline" ? "离线网页" : item.kind === "video" ? "本地视频" : "普通文件";
    byId("mediaDetailMeta").textContent = [item.author, date(item.createdAt), labels[item.status] || "已保存"].filter(Boolean).join(" · ");
    byId("mediaTags").value = draft?.tags ?? (item.tags || []).join("，");
    const fileUnavailable = ["missing", "unavailable"].includes(detail.fileState?.status) || detail.missing;
    byId("mediaOpenFile").disabled = !isComplete(item) || fileUnavailable; byId("mediaRevealFile").disabled = !isComplete(item) || fileUnavailable;
    byId("mediaOpenFile").hidden = item.kind !== "video" && !(item.kind === "offline" && item.mimeType === "application/pdf");
    byId("mediaOpenFile").textContent = item.kind === "video" ? "系统播放器" : "打开 PDF";
    byId("mediaOpenSource").disabled = !item.sourceUrl;
    const player = byId("mediaPlayer"); player.pause(); player.removeAttribute("src");
    resetPlayback(detail); matchBox.hidden = true; matchBox.replaceChildren();
    const playable = item.kind === "video" && isComplete(item) && safeAssetURL(detail.playbackUrl);
    player.hidden = !playable;
    byId("mediaCaptureTime").disabled = !playable;
    if (playable) player.src = detail.playbackUrl;
    player.load(); byId("mediaPlayerHint").hidden = Boolean(playable) || item.kind !== "video";
    byId("mediaPlayerHint").textContent = fileUnavailable ? "本地文件不可用，请在下方重新定位或检查文件。笔记仍可阅读和编辑。" : isComplete(item) ? "此视频暂时无法在栖页内播放，可以尝试系统播放器。" : "下载完成后可以播放并记录时间点。";
    renderFileRecovery(detail);
    byId("mediaNotesSection").hidden = item.kind !== "video";
    byId("mediaTranscriptSection").hidden = item.kind !== "video";
    byId("mediaOfflineText").hidden = true; byId("mediaOfflineText").textContent = "";
    byId("mediaTranscript").value = draft?.transcript ?? item.transcript ?? detail.transcript ?? "";
    showSummary(item);
    resetNote();
    if (draft) { byId("mediaNoteText").value = draft.note; byId("mediaNoteSeconds").value = draft.seconds; noteId = draft.noteId; byId("mediaCancelNoteEdit").hidden = !noteId; byId("mediaSaveNote").textContent = noteId ? "保存修改" : "保存笔记"; }
    renderNotes(detail.notes || []); renderCues(detail.cues || []); updateSummaryControls(); updateNoteControls(); updateDraftStatus();
    byId("mediaList").querySelectorAll(".media-item").forEach(row => row.querySelector(".media-item-main")?.setAttribute("aria-selected", String(row.dataset.mediaId === id)));
    if (item.kind === "offline") {
      const content = await request({ action: "offline-read", id });
      if (sequence !== detailSequence || navigationIntent !== navigationSequence) return;
      byId("mediaOfflineText").hidden = false;
      byId("mediaOfflineText").textContent = content.text || (item.mimeType === "application/pdf" ? "这是保存的 PDF。点击“打开 PDF”可使用系统阅读器打开。" : "这个快照没有可显示的正文。");
    }
    status("");
    return locateMatch(target);
  }

  function renderPreview(result) {
    preview = result;
    byId("mediaPreviewTitle").textContent = result.title || "网页视频";
    byId("mediaPreviewAuthor").textContent = result.author || "已识别可下载视频";
    const cover = byId("mediaPreviewCover"); cover.replaceChildren();
    const thumbnail = safeAssetURL(result.thumbnail);
    if (thumbnail) { const image = document.createElement("img"); image.alt = ""; image.src = thumbnail; image.addEventListener("error", () => { cover.textContent = "视频"; }, { once: true }); cover.append(image); }
    else cover.textContent = "视频";
    const select = byId("mediaFormat"); select.replaceChildren();
    for (const format of result.formats || []) { const option = element("option", format.label || format.id || "原始清晰度"); option.value = format.id; select.append(option); }
    byId("mediaQualityOptions").open = false; updateQuality(); updateCapture();
    byId("mediaDownload").disabled = !result.token || !result.formats?.length;
    byId("mediaDuplicateNotice").hidden = true; byId("mediaDownloadDuplicate").hidden = true; byId("mediaDownload").hidden = false;
  }

  async function resolveVideo(current = false) {
    if (resolving || downloading) return;
    resolving = true; preview = null; recoveryBox.hidden = true; updateCapture();
    status("正在识别视频，请稍候…");
    try {
      // Capture the current webpage before switching to the local library route.
      const response = request({ action: "resolve", ...(current ? { current: true } : { text: byId("mediaShareInput").value }) }).then(result => ({ result }), error => ({ error }));
      if (current) { navigateTo("media"); await selectKind("download"); }
      const outcome = await response;
      if (outcome.error) throw outcome.error;
      renderPreview(outcome.result); status("确认是这个视频后，点击“选择位置并下载”。画质已选好，也可展开调整。");
      if (active && kind === "download") byId("mediaDownload").focus();
    } catch (error) { showResolveIssue(error, current); status(error.message); }
    finally { resolving = false; updateCapture(); }
  }

  async function download(allowDuplicate = false) {
    if (!preview || downloading) return;
    downloading = true; byId("mediaDownload").disabled = true; byId("mediaDownloadDuplicate").disabled = true; updateCapture();
    status("请在保存窗口中选择文件位置；取消后可继续使用当前预览。");
    try {
      const result = await request({ action: "download", token: preview.token, formatId: byId("mediaFormat").value, allowDuplicate });
      if (result.duplicate) { byId("mediaDuplicateNotice").hidden = false; byId("mediaDownloadDuplicate").hidden = false; byId("mediaDownload").hidden = true; status("已找到相同视频，未重复下载。"); return; }
      if (result.cancelled) { status("已取消选择保存位置。视频预览已保留。"); return; }
      preview = null; byId("mediaShareInput").value = ""; clearFilters(); closeDetail();
      await selectKind("download", true); status("下载已加入列表，可以继续浏览网页。");
      byId("mediaListPanel").scrollIntoView({ block: "nearest" });
    } finally { downloading = false; byId("mediaDownload").disabled = !preview?.token || !preview?.formats?.length; byId("mediaDownloadDuplicate").disabled = false; updateCapture(); }
  }

  async function selectKind(next, resetFilters = false, navigationIntent = ++navigationSequence) {
    if (!["download", "video", "offline"].includes(next)) return;
    if (navigationIntent !== navigationSequence) return;
    if (kind !== next) closeDetail(true);
    kind = next;
    document.querySelectorAll("[data-media-kind]").forEach(node => { const selected = node.dataset.mediaKind === kind; node.setAttribute("aria-selected", String(selected)); node.tabIndex = selected ? 0 : -1; if (selected) byId("mediaListPanel").setAttribute("aria-labelledby", node.id); });
    byId("mediaStatusFilterLabel").hidden = kind !== "download";
    updateCapture();
    if (kind !== "offline") byId("mediaOfflineCapture").hidden = true;
    await applyFilters(resetFilters ? readMediaFilters() : quickFilters());
  }

  async function saveOffline(format) {
    if (savingOffline) return;
    savingOffline = true; byId("mediaSaveSnapshot").disabled = true; byId("mediaSavePDF").disabled = true;
    status(format === "pdf" ? "正在生成 PDF…" : "正在保存网页正文…");
    try {
      const result = await request({ action: "offline-save", format });
      if (result.cancelled) { status("已取消保存，原网页未改变。"); return; }
      byId("mediaOfflineCapture").hidden = true; await selectKind("offline");
      if (result.item?.id) await selectItem(result.item.id);
      status(format === "pdf" ? "PDF 已保存。" : "阅读快照已保存，可离线阅读与搜索。");
    } finally { savingOffline = false; byId("mediaSaveSnapshot").disabled = false; byId("mediaSavePDF").disabled = false; }
  }

  async function summarize() {
    if (!selection || summaryRequest) return;
    const id = selection.item.id; const text = byId("mediaTranscript").value;
    if (!text.trim()) throw new Error("请先导入字幕或粘贴逐字稿，再生成总结。");
    const pending = { itemId: id, requestId: crypto.randomUUID(), text: "", stopping: false };
    summaryRequest = pending; updateSummaryControls();
    try {
      const saved = await request({ action: "transcript-save", id, text });
      commitField(id, "transcript", text, saved);
      if (pending.stopping) { if (selection?.item.id === id) { showSummary(); byId("mediaSummaryStatus").textContent = "已停止生成。字幕已保存，原总结已保留。"; } return; }
      const result = await request({ action: "summarize", id, requestId: pending.requestId });
      if (selection?.item.id === id) {
        selection.item = result.item || selection.item;
        showSummary();
        const retained = selection.item.summary ? "原总结已保留。" : "";
        const stale = selection.item.summaryStale ? "字幕已变化，原总结待更新。" : "";
        byId("mediaSummaryStatus").textContent = result.error ? `${typeof result.error === "string" ? result.error : result.error.message || "生成失败"}，可以重试。${retained}${stale}` : pending.stopping || result.cancelled ? `已停止。${retained}${stale}` : "总结已保存。";
      }
    } catch (error) {
      if (selection?.item.id === id) {
        showSummary(); summaryDraftText.textContent = pending.text || ""; summaryDraftBox.hidden = !pending.text;
        summaryDraftBox.querySelector("summary").textContent = "本次生成未完成";
        byId("mediaSummaryStatus").textContent = `${pending.stopping ? "已停止。" : `${error?.message || "生成失败"}，可以重试。`}${selection.item.summary ? "原总结已保留。" : ""}`;
      }
    } finally { if (summaryRequest === pending) summaryRequest = null; updateSummaryControls(); }
  }

  function commitField(id, field, submitted, result) {
    const entry = draftEntries.get(id);
    const saved = field === "tags" ? (result.item?.tags || tagsFrom(submitted)).join("，") : result.item?.transcript ?? result.transcript ?? submitted;
    if (selection?.item.id === id) {
      selection.item = result.item || { ...selection.item, [field]: field === "tags" ? tagsFrom(saved) : saved };
      const input = byId(field === "tags" ? "mediaTags" : "mediaTranscript");
      if (input.value === submitted) input.value = saved;
      draftStore.rebase(entry, { [field]: saved }); rememberDraft();
      showSummary(); updateSummaryControls();
      if (field === "transcript") { selection.cues = result.cues || []; renderCues(selection.cues); matchBox.hidden = true; }
    } else {
      const value = drafts.get(id);
      if (value?.[field] === submitted) cacheDraft(id, { ...value, [field]: saved });
      draftStore.rebase(entry, { [field]: saved });
    }
  }

  byId("mediaResolveForm").addEventListener("submit", event => { event.preventDefault(); void run(() => resolveVideo()); });
  byId("browserDownloadVideo").addEventListener("click", () => run(() => resolveVideo(true)));
  byId("browserSaveOffline").addEventListener("click", () => run(async () => { navigateTo("media"); await selectKind("offline"); byId("mediaOfflineCapture").hidden = false; byId("mediaSaveSnapshot").focus(); }));
  byId("mediaDownload").addEventListener("click", () => run(() => download()));
  byId("mediaDownloadDuplicate").addEventListener("click", () => run(() => download(true)));
  byId("mediaDismissPreview").addEventListener("click", () => { if (!downloading) { dismissPreview(); status(""); byId("mediaShareInput").focus(); } });
  byId("mediaShareInput").addEventListener("input", () => { if (!resolving && !downloading) { dismissPreview(); recoveryBox.hidden = true; status(""); } });
  byId("mediaFormat").addEventListener("change", updateQuality);
  byId("mediaSaveSnapshot").addEventListener("click", () => run(() => saveOffline("snapshot")));
  byId("mediaSavePDF").addEventListener("click", () => run(() => saveOffline("pdf")));
  byId("mediaDismissOffline").addEventListener("click", () => { byId("mediaOfflineCapture").hidden = true; });
  for (const tab of document.querySelectorAll("[data-media-kind]")) {
    tab.addEventListener("click", () => run(() => selectKind(tab.dataset.mediaKind)));
    tab.addEventListener("keydown", event => {
      const tabs = [...document.querySelectorAll("[data-media-kind]")]; let index = tabs.indexOf(tab);
      if (event.key === "ArrowRight") index = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") index = (index + tabs.length - 1) % tabs.length;
      else if (event.key === "Home") index = 0; else if (event.key === "End") index = tabs.length - 1; else return;
      event.preventDefault(); tabs[index].focus(); void run(() => selectKind(tabs[index].dataset.mediaKind));
    });
  }
  function stageSearch() {
    clearTimeout(searchTimer); listPager.stage(quickFilters());
    if (!searchComposing) searchTimer = setTimeout(() => { void applyFilters(quickFilters()); }, 180);
  }
  byId("mediaFilters").addEventListener("submit", event => { event.preventDefault(); if (!searchComposing) void applyFilters(); });
  byId("mediaQuery").addEventListener("compositionstart", () => { searchComposing = true; stageSearch(); });
  byId("mediaQuery").addEventListener("compositionend", () => { searchComposing = false; stageSearch(); });
  byId("mediaQuery").addEventListener("input", event => { if (event.isComposing) searchComposing = true; stageSearch(); });
  byId("mediaStatusFilter").addEventListener("change", () => { void applyFilters(quickFilters()); });
  byId("mediaFilters").addEventListener("input", () => { byId("mediaDateTo").setCustomValidity(""); renderListFeedback(listPager.snapshot()); });
  byId("mediaResetFilters").addEventListener("click", () => { clearFilters(); void applyFilters(); });
  byId("mediaRefresh").addEventListener("click", () => { const state = listPager.snapshot(); void (state.failure ? listPager.retry() : loadList(true)); });
  byId("mediaRetryList").addEventListener("click", () => { void listPager.retry(); });
  byId("mediaPrevious").addEventListener("click", () => { void listPager.move(-1); });
  byId("mediaNext").addEventListener("click", () => { void listPager.move(1); });
  byId("mediaCloseDetail").addEventListener("click", closeDetail);
  byId("mediaPlayer").addEventListener("loadedmetadata", () => {
    if (!playbackId) return;
    playbackReady = true; continuePlayback.disabled = false; restartPlayback.disabled = false;
    const duration = byId("mediaPlayer").duration;
    if (resumeSeconds >= duration - 1) { resumeSeconds = 0; resumeBox.hidden = true; }
    if (pendingSeek) { const target = pendingSeek; pendingSeek = null; void run(() => seekVideo(target.seconds, target.play)); }
  });
  byId("mediaPlayer").addEventListener("play", () => {
    if (!playbackId || !playbackReady) return;
    if (!resumeBox.hidden) seekVideo(resumeSeconds);
    playbackTouched = true;
  });
  byId("mediaPlayer").addEventListener("seeking", () => {
    if (playbackReady) { playbackTouched = true; resumeBox.hidden = true; resumeSeconds = 0; }
  });
  byId("mediaPlayer").addEventListener("timeupdate", () => capturePlayback());
  for (const event of ["pause", "ended", "seeked"]) byId("mediaPlayer").addEventListener(event, () => capturePlayback(true));
  for (const [id, action] of [["mediaOpenFile", "open"], ["mediaRevealFile", "reveal"], ["mediaOpenSource", "source"]]) byId(id).addEventListener("click", () => { if (selection) void run(() => request({ action, id: selection.item.id })); });
  byId("mediaPlayer").addEventListener("error", () => { if (!selection || !byId("mediaPlayer").getAttribute("src")) return; const id = selection.item.id; const intent = detailSequence; void run(async () => {
    const detail = await request({ action: "file-check", id });
    if (selection?.item.id !== id || intent !== detailSequence) return;
    const unavailable = ["missing", "unavailable"].includes(detail.fileState?.status);
    byId("mediaCaptureTime").disabled = true;
    byId("mediaPlayerHint").hidden = false;
    byId("mediaPlayerHint").textContent = unavailable ? "本地文件已不可访问，请重新定位或检查文件。" : "文件仍然存在，但当前播放器无法播放。可尝试系统播放器。";
    byId("mediaOpenFile").disabled = unavailable; byId("mediaRevealFile").disabled = unavailable;
    renderFileRecovery(detail, !unavailable);
  }); });
  byId("mediaTagsForm").addEventListener("submit", event => { event.preventDefault(); void run(async () => { if (!selection) return; const id = selection.item.id, submitted = byId("mediaTags").value; const result = await request({ action: "tags", id, tags: tagsFrom(submitted) }); commitField(id, "tags", submitted, result); await loadList(); status("标签已保存。"); }); });
  byId("mediaCaptureTime").addEventListener("click", () => { byId("mediaNoteSeconds").value = String(Math.max(0, Math.floor(byId("mediaPlayer").currentTime || 0))); rememberDraft(); byId("mediaNoteText").focus(); });
  byId("mediaCancelNoteEdit").addEventListener("click", () => { resetNote(); rememberDraft(); });
  byId("mediaNoteForm").addEventListener("submit", event => { event.preventDefault(); void run(async () => {
    if (!selection || noteSaves.has(selection.item.id)) return;
    const id = selection.item.id, submitted = readNoteDraft(); const text = submitted.note.trim();
    if (!text) return;
    const pending = { type: "save", submitted }; noteSaves.set(id, pending); updateNoteControls();
    try {
      const result = await request({ action: "note-save", id, noteId: submitted.noteId || undefined, seconds: Number(submitted.seconds), text });
      const savedDraft = drafts.get(id);
      if (selection?.item.id !== id && sameNoteDraft(savedDraft, submitted)) cacheDraft(id, { ...savedDraft, note: "", seconds: "0", noteId: "" });
      if (selection?.item.id !== id) return;
      const unchanged = sameNoteDraft(readNoteDraft(), submitted);
      if (unchanged) resetNote();
      selection.notes = result.notes || (result.note ? [...(selection.notes || []).filter(note => note.id !== result.note.id), result.note] : selection.notes || []);
      renderNotes(selection.notes); rememberDraft();
      status(unchanged ? "时间点笔记已保存。" : "时间点笔记已保存，后续编辑的内容仍在输入框中。");
    } finally { if (noteSaves.get(id) === pending) noteSaves.delete(id); updateNoteControls(); }
  }); });
  byId("mediaTranscriptForm").addEventListener("submit", event => { event.preventDefault(); void run(async () => { if (!selection) return; const id = selection.item.id, submitted = byId("mediaTranscript").value; const result = await request({ action: "transcript-save", id, text: submitted }); commitField(id, "transcript", submitted, result); status("字幕文字已保存。"); }); });
  byId("mediaImportSubtitle").addEventListener("click", () => run(async () => {
    if (!selection) return; const id = selection.item.id, submitted = byId("mediaTranscript").value;
    const result = await request({ action: "subtitle-import", id });
    if (result.cancelled) return;
    const detail = result.item ? result : await request({ action: "detail", id });
    commitField(id, "transcript", submitted, detail); status("字幕已导入并保存，可以生成总结。");
  }));
  byId("mediaSummarize").addEventListener("click", () => run(summarize));
  byId("mediaStopSummary").addEventListener("click", () => run(async () => {
    const pending = summaryRequest; if (!pending || pending.stopping) return;
    pending.stopping = true; pending.stopFailed = false; updateSummaryControls();
    try { await request({ action: "summary-cancel", requestId: pending.requestId }); }
    catch { if (summaryRequest === pending) { pending.stopping = false; pending.stopFailed = true; updateSummaryControls(); } }
  }));
  api?.onMediaSummaryProgress?.(value => {
    if (!summaryRequest || value.requestId !== summaryRequest.requestId) return;
    if (typeof value.text === "string") summaryRequest.text = value.text; else if (typeof value.delta === "string") summaryRequest.text += value.delta;
    if (selection?.item.id === summaryRequest.itemId) {
      summaryDraftText.textContent = summaryRequest.text || "正在连接 AI…";
      if (value.status === "error") byId("mediaSummaryStatus").textContent = typeof value.error === "string" ? value.error : value.error?.message || "生成失败，可以重试。";
    }
  });
  for (const id of ["mediaTags", "mediaTranscript", "mediaNoteText", "mediaNoteSeconds"]) {
    byId(id).addEventListener("input", rememberDraft);
    byId(id).addEventListener("change", rememberDraft);
  }
  api?.onMediaLibraryChanged?.(() => { if (!active || refreshTimer) return; refreshTimer = setTimeout(() => { refreshTimer = null; if (active) void run(() => listPager.invalidate()); }, 300); });
  new MutationObserver(() => {
    if (active && !byId("mediaPage").classList.contains("is-visible")) {
      active = false; ++navigationSequence; capturePlayback(true); byId("mediaPlayer").pause(); rememberDraft();
    }
  }).observe(byId("mediaPage"), { attributes: true, attributeFilter: ["class"] });
  window.siteNestMediaLibrary = {
    flushDrafts: async () => { rememberDraft(); capturePlayback(); const results = await Promise.all([draftStore.flushAll(), playbackProgress.flush()]); return results.every(Boolean); },
    activate: route => run(async () => {
      active = route === "media";
      if (!active) { ++navigationSequence; capturePlayback(true); byId("mediaPlayer").pause(); rememberDraft(); return; }
      updateCapture(); await loadList();
    }),
    openItem: (id, itemKind, target) => run(async () => {
      if (!id || !["video", "offline"].includes(itemKind)) throw new Error("这条资料无法打开，请刷新搜索结果。");
      if (navigateTo("media") === false) return;
      const navigationIntent = ++navigationSequence;
      clearFilters(); byId("mediaOfflineCapture").hidden = true;
      await selectKind(itemKind, true, navigationIntent);
      if (navigationIntent !== navigationSequence) return;
      const located = await selectItem(id, navigationIntent, target);
      if (navigationIntent !== navigationSequence) return;
      if (!located) byId("mediaDetail").scrollIntoView({ block: "nearest" });
    }),
  };
})();
