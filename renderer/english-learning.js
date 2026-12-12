(function () {
  "use strict";

  function createEnglishDrafts({ api, changed = () => {}, delay = 350 }) {
    const entries = new Map();
    function record(key, value = {}) {
      return { key, text: value.text || "", saved: value.text || "", revision: value.revision || 0, saving: false, error: "", conflict: null, timer: null, tail: Promise.resolve() };
    }
    function seed(records = {}) {
      for (const [key, value] of Object.entries(records)) {
        if (!entries.has(key)) entries.set(key, record(key, value));
        else {
          const entry = entries.get(key);
          if (!entry.saving && !entry.conflict && entry.text === entry.saved && value.revision > entry.revision) {
            entry.text = value.text || ""; entry.saved = entry.text; entry.revision = value.revision; entry.error = ""; changed(entry);
          }
        }
      }
    }
    function get(key) {
      if (!entries.has(key)) entries.set(key, record(key));
      return entries.get(key);
    }
    function set(key, text) {
      const entry = get(key);
      if (entry.text === text) return;
      entry.text = text; if (!entry.conflict) entry.error = "";
      clearTimeout(entry.timer);
      if (!entry.conflict) entry.timer = setTimeout(() => { void flush(key).catch(() => {}); }, delay);
      changed(entry);
    }
    function flush(key) {
      const entry = get(key);
      clearTimeout(entry.timer);
      entry.tail = entry.tail.catch(() => {}).then(async () => {
        if (entry.conflict) throw new Error(entry.error);
        while (entry.text !== entry.saved) {
          const text = entry.text;
          entry.saving = true; entry.error = ""; changed(entry);
          try {
            const saved = await api.saveEnglishDraft({ key, text, revision: entry.revision });
            if (saved?.conflict) {
              entry.conflict = saved.current || { text: "", revision: 0 };
              entry.error = "另一窗口已更新这份草稿。你的输入仍保留，请选择要使用的版本。";
              throw new Error(entry.error);
            }
            entry.saved = text; entry.revision = saved.revision;
          } catch {
            if (!entry.conflict) entry.error = "草稿保存失败，输入仍保留。请重试保存后再切换。";
            throw new Error(entry.error);
          } finally { clearTimeout(entry.timer); entry.saving = false; changed(entry); }
        }
      });
      return entry.tail;
    }
    async function resolve(key, strategy) {
      if (!["remote", "local"].includes(strategy)) throw new Error("请选择要保留的草稿版本。");
      const entry = get(key);
      if (!entry.conflict) return entry;
      const localText = entry.text;
      clearTimeout(entry.timer);
      try {
        const current = await api.getEnglishDraft(key);
        if (entry.text !== localText) throw new Error("输入已变化，请重新选择要保留的版本。");
        entry.revision = current?.revision || 0; entry.saved = current?.text || "";
        if (strategy === "remote") entry.text = entry.saved;
        entry.conflict = null; entry.error = ""; changed(entry);
        if (strategy === "local") await flush(key);
        return entry;
      } catch (error) {
        if (!entry.error) entry.error = error?.message || "暂时无法读取另一窗口的草稿，请重试。";
        changed(entry); throw error;
      }
    }
    async function flushAll() {
      for (;;) {
        const writes = [...entries.keys()].map(key => ({ key, promise: flush(key) }));
        const results = await Promise.allSettled(writes.map(item => item.promise));
        if (results.some(result => result.status === "rejected")) return false;
        if (writes.length === entries.size && writes.every(item => get(item.key).tail === item.promise && get(item.key).text === get(item.key).saved)) return true;
      }
    }
    return { seed, get, set, flush, flushAll, resolve };
  }

  function filterEnglishWords(words, stats, packId, mode, now = Date.now()) {
    return words.filter(word => {
      if (packId !== "all" && word.packId !== packId) return false;
      const progress = stats[word.id];
      if (mode === "wrong") return progress?.lastOutcome === "incorrect";
      if (mode === "review") return progress?.lastCorrect === false;
      if (mode === "new") return !progress?.attempts;
      if (mode === "due") return Boolean(progress?.attempts && progress.nextReviewAt && new Date(progress.nextReviewAt).getTime() <= now);
      return true;
    });
  }

  function searchEnglishWords(words, query, offset = 0, limit = 20) {
    const needle = String(query || "").normalize("NFKC").trim().toLowerCase();
    const matches = needle ? words.filter(word => `${word.word}\n${word.meaning}`.normalize("NFKC").toLowerCase().includes(needle)) : words;
    const start = Math.min(Math.max(0, Math.floor(Number(offset) || 0)), Math.max(0, Math.ceil(matches.length / limit) - 1) * limit);
    return { words: matches.slice(start, start + limit), total: matches.length, offset: start };
  }

  function spellingDifference(actual, expected) {
    const normalize = text => String(text).normalize("NFKC").replace(/[‘’]/g, "'").trim().toLowerCase().slice(0, 100);
    const a = [...normalize(actual)], b = [...normalize(expected)];
    const costs = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i ? (j ? 0 : i) : j));
    for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) {
      costs[i][j] = Math.min(costs[i - 1][j] + 1, costs[i][j - 1] + 1, costs[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    const edits = []; let i = a.length, j = b.length;
    while (i || j) {
      if (i && j && costs[i][j] === costs[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
        edits.push({ type: a[i - 1] === b[j - 1] ? "equal" : "replace", actual: a[--i], expected: b[--j] });
      } else if (j && costs[i][j] === costs[i][j - 1] + 1) edits.push({ type: "missing", actual: "", expected: b[--j] });
      else edits.push({ type: "extra", actual: a[--i], expected: "" });
    }
    return edits.reverse();
  }

  function spellingHint(word) {
    let first = true;
    const letters = String(word).match(/[a-z]/gi) || [];
    const mask = String(word).replace(/[a-z]/gi, letter => { if (first) { first = false; return letter; } return "_"; });
    return `${mask} · ${letters.length} 个字母${word.includes(" ") ? "（空格保留）" : ""}`;
  }

  function englishReviewContextState(context, current) {
    if (!context) return "none";
    return context.kind === current.kind && context.exerciseId === current.exerciseId
      && context.text.trim() === String(current.text || "").trim() ? "current" : "outdated";
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { createEnglishDrafts, filterEnglishWords, searchEnglishWords, spellingDifference, spellingHint, englishReviewContextState };
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const stage = document.querySelector("main.main-stage");
  if (!stage) return;
  const api = window.siteNest;
  const refs = {};
  let snapshot = null, active = false, loading = false, kind = "spelling", packId = "all", wordMode = "all";
  let wordId = "", studying = true, checked = false, revealed = false, spellingRequest = null, spellingBusy = false;
  let exerciseIds = { sentence: "", email: "" }, writingBusy = false, writingSaved = "", writingRequest = null;
  let review = null, reviewContext = null, failedReview = null, reviewText = "", aiStatus = { configured: false };
  let switching = false, reviewStarting = false, standalone = false, contextOpened = false;
  let importPreview = null, importBusy = false, importRequest = 0, sourcesLoaded = false;
  let refreshPending = false, refreshBusy = false, resolvingDraft = false;
  let loadingPromise = null;
  let wordListOffset = 0, wordListSignature = "", focusHelpOpen = false;
  const drafts = createEnglishDrafts({ api, changed: entry => {
    if (entry.key === currentDraftKey()) renderDraftStatus(entry);
  } });

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function ref(tag, id, className, text) {
    const node = element(tag, className, text); node.id = id; refs[id] = node; return node;
  }
  function button(id, text, className, action) {
    let node;
    if (action === "english.practice") {
      const practiceButton = document.createElement("button");
      practiceButton.dataset.actionId = "english.practice"; practiceButton.dataset.uiActionRequired = "true"; node = practiceButton;
    } else if (action === "english.review") {
      const reviewButton = document.createElement("button");
      reviewButton.dataset.actionId = "english.review"; reviewButton.dataset.uiActionRequired = "true"; node = reviewButton;
    } else if (action === "english.cancel") {
      const cancelButton = document.createElement("button");
      cancelButton.dataset.actionId = "english.cancel"; cancelButton.dataset.uiActionRequired = "true"; node = cancelButton;
    } else if (action === "english.draft") {
      const draftButton = document.createElement("button");
      draftButton.dataset.actionId = "english.draft"; draftButton.dataset.uiActionRequired = "true"; node = draftButton;
    } else if (action === "english.import") {
      const importButton = document.createElement("button");
      importButton.dataset.actionId = "english.import"; importButton.dataset.uiActionRequired = "true"; node = importButton;
    } else if (action === "english.window") {
      const windowButton = document.createElement("button");
      windowButton.dataset.actionId = "english.window"; windowButton.dataset.uiActionRequired = "true"; node = windowButton;
    } else if (action === "english.sources") {
      const sourceButton = document.createElement("button");
      sourceButton.dataset.actionId = "english.sources"; sourceButton.dataset.uiActionRequired = "true"; node = sourceButton;
    } else node = document.createElement("button");
    node.id = id; node.type = "button"; node.className = className || "secondary-button compact-button"; node.textContent = text; refs[id] = node;
    return node;
  }
  function field(label, node) {
    const wrapper = element("label", "english-field"); wrapper.append(element("span", "", label), node); return wrapper;
  }
  function option(value, label) { const node = element("option", "", label); node.value = value; return node; }
  function status(node, text, error = false) { node.textContent = text; node.dataset.state = error ? "error" : "ready"; }
  function currentWord() { return snapshot?.catalog.words.find(word => word.id === wordId); }
  function exerciseList() { return kind === "email" ? snapshot?.catalog.emails || [] : snapshot?.catalog.sentences || []; }
  function currentExercise() { return exerciseList().find(item => item.id === exerciseIds[kind]); }
  function currentDraftKey() { return kind === "spelling" || !exerciseIds[kind] ? "" : `${kind}:${exerciseIds[kind]}`; }
  function availableWords() { return filterEnglishWords(snapshot?.catalog.words || [], snapshot?.progress.wordStats || {}, packId, wordMode); }
  function writableToken() { return `${currentDraftKey()}\n${refs.englishWritingInput.value}`; }
  function requestId() { return crypto.randomUUID(); }

  const page = ref("section", "englishLearningPage", "local-page english-page");
  page.dataset.page = "english"; page.setAttribute("aria-label", "英语学习");
  const heading = element("header", "english-heading");
  const title = element("div"); title.append(element("span", "section-kicker", "ENGLISH PRACTICE"), element("h1", "", "英语学习"), element("p", "", "先学 3–5 个词，再照句型写一句。不会也没关系，从这里开始。"));
  const local = element("span", "english-local-note", "学习记录保存在本机，各空间共用"); heading.append(title, local);
  const toolbar = element("div", "english-toolbar");
  toolbar.append(button("englishChooseImport", "导入单词本", "secondary-button compact-button", "english.import"), button("englishShowSources", "词表下载与导入说明", "text-button", "english.sources"), button("englishOpenWindow", "独立窗口 ↗", "secondary-button compact-button", "english.window"));
  refs.englishOpenWindow.title = "将当前练习放到独立窗口，可拖动边框、最小化和最大化。";
  const toolbarStatus = ref("p", "englishToolbarStatus", "english-status"); toolbarStatus.setAttribute("role", "status");
  const importPanel = ref("section", "englishImportPanel", "english-import-panel"); importPanel.hidden = true; importPanel.setAttribute("aria-label", "确认导入单词本");
  const importHeading = element("div", "english-panel-heading"); importHeading.append(element("h2", "", "预览单词本"), button("englishCancelImport", "取消导入", "text-button"));
  const importName = ref("input", "englishImportName", "english-import-name"); importName.type = "text"; importName.maxLength = 60; importName.autocomplete = "off";
  importPanel.append(importHeading, field("单词本名称", importName), ref("p", "englishImportSummary", "english-muted"), ref("div", "englishImportPreview", "english-import-preview"), ref("ul", "englishImportIssues", "english-import-issues"), element("p", "english-muted", "只导入有效词条。同名词本会补充新词，已存在的释义和学习进度会保留。"), button("englishConfirmImport", "确认导入", "primary-button", "english.import"), ref("p", "englishImportStatus", "english-status"));
  refs.englishImportStatus.setAttribute("role", "status");
  const sourcesPanel = ref("section", "englishSourcesPanel", "english-sources-panel"); sourcesPanel.hidden = true; sourcesPanel.setAttribute("aria-label", "词表下载与导入说明");
  const sourcesHeading = element("div", "english-panel-heading"); sourcesHeading.append(element("h2", "", "找到词表，再导入练习"), button("englishCloseSources", "收起", "text-button"));
  sourcesPanel.append(sourcesHeading, element("p", "english-muted", "建议从“新概念英语第一册”开始。先在来源网站下载词表，再点击“导入单词本”选择文件。"), element("p", "english-muted", "支持 CSV、TSV、TXT 和 JSON。每个词至少包含英文和中文释义，可选例句、译文和音标；Excel 的 .xlsx 请先另存为 CSV UTF-8。PDF、图片和音频不能直接导入。"), button("englishSaveTemplate", "下载 CSV 示例模板", "secondary-button compact-button", "english.import"), ref("div", "englishSourceList", "english-source-list"), ref("p", "englishSourcesStatus", "english-status"));
  refs.englishSourcesStatus.setAttribute("role", "status");
  const loadStatus = ref("p", "englishLoadStatus", "english-status"); loadStatus.setAttribute("role", "status");
  const retryLoad = button("englishRetryLoad", "重新读取"); retryLoad.hidden = true;
  const tabs = ref("div", "englishTabs", "english-tabs"); tabs.setAttribute("role", "tablist"); tabs.setAttribute("aria-label", "练习类型");
  for (const [id, label, mark] of [["spelling", "单词拼写", "Aa"], ["sentence", "造句练习", "01"], ["email", "邮件练习", "@"]]) {
    const tab = button(`englishTab-${id}`, "", "english-tab"); tab.dataset.kind = id; tab.setAttribute("role", "tab"); tab.setAttribute("aria-controls", id === "spelling" ? "englishSpellingPanel" : "englishWritingPanel");
    tab.append(element("span", "english-tab-mark", mark), element("span", "", label)); tab.addEventListener("click", () => void switchKind(id));
    tab.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault(); const all = [...tabs.children], position = all.indexOf(tab);
      const next = event.key === "Home" ? 0 : event.key === "End" ? 2 : (position + (event.key === "ArrowRight" ? 1 : 2)) % 3;
      void switchKind(all[next].dataset.kind).then(ok => { if (ok) all[next].focus(); });
    }); tabs.append(tab);
  }
  const layout = ref("div", "englishLayout", "english-layout"); layout.hidden = true;
  const main = element("div", "english-main");
  const spell = ref("section", "englishSpellingPanel", "english-practice-card"); spell.setAttribute("role", "tabpanel"); spell.setAttribute("aria-labelledby", "englishTab-spelling");
  const filters = element("div", "english-filters");
  const packs = ref("select", "englishPackSelect"); const modes = ref("select", "englishWordMode");
  modes.append(option("all", "全部单词"), option("new", "还没练过"), option("review", "待巩固"), option("wrong", "只练错词"), option("due", "到期复习")); filters.append(field("词包", packs), field("练习范围", modes));
  const rangeNote = ref("p", "englishRangeNote", "english-muted"); rangeNote.hidden = true;
  const wordLibrary = ref("details", "englishWordLibrary", "english-word-library");
  wordLibrary.append(element("summary", "", "查找单词 / 选择练习"));
  const wordSearch = ref("input", "englishWordSearch", "english-word-search"); wordSearch.type = "search"; wordSearch.maxLength = 100; wordSearch.placeholder = "输入英文或中文释义"; wordSearch.autocomplete = "off";
  const librarySummary = ref("p", "englishWordListSummary", "english-muted"); librarySummary.setAttribute("role", "status");
  const libraryList = ref("div", "englishWordList", "english-word-list");
  const libraryPages = element("div", "english-word-pages"); libraryPages.append(button("englishWordsPrevious", "上一页", "text-button"), button("englishWordsNext", "下一页", "text-button"));
  wordLibrary.append(field("搜索当前词包与练习范围", wordSearch), librarySummary, libraryList, libraryPages);
  const wordEmpty = ref("div", "englishWordEmpty", "english-empty"); wordEmpty.hidden = true;
  const wordBody = ref("div", "englishWordBody", "english-word-body");
  const wordMeta = ref("p", "englishWordMeta", "english-muted");
  const meaning = ref("h2", "englishWordMeaning", "english-word-meaning");
  const wordInstruction = ref("p", "englishWordInstruction", "english-muted", "先看看英文和中文，再试着回忆。");
  const studyCard = ref("div", "englishStudyCard", "english-study-card");
  studyCard.append(ref("h3", "englishStudyWord"), ref("p", "englishStudyPhonetic", "english-phonetic"), ref("p", "englishStudyExample", "english-example"), ref("p", "englishStudyTranslation", "english-muted"), element("p", "english-study-note", "先读一遍、认一认。不用一次记住，忘了还可以看提示。"), button("englishBeginSpelling", "我记住了，试着拼写", "primary-button"));
  const spellingForm = ref("form", "englishSpellingForm", "english-spelling-form");
  const spellingInput = ref("input", "englishSpellingInput", "english-answer-input"); spellingInput.type = "text"; spellingInput.autocomplete = "off"; spellingInput.spellcheck = false; spellingInput.autocapitalize = "off"; spellingInput.maxLength = 100; spellingInput.placeholder = "输入英文单词"; spellingInput.setAttribute("aria-label", "英文单词拼写");
  const spellingCheck = button("englishSpellingCheck", "检查拼写", "primary-button", "english.practice"); spellingCheck.type = "submit";
  const nextWord = button("englishNextWord", "下一个词 →", "primary-button"); nextWord.hidden = true;
  spellingForm.append(spellingInput, spellingCheck, nextWord);
  const aids = element("div", "english-inline-actions"); aids.append(button("englishWordHint", "提示首字母", "text-button"), button("englishWordReveal", "查看答案", "text-button"), ref("span", "englishHintText", "english-muted"));
  const result = ref("div", "englishSpellingResult", "english-spelling-result"); result.setAttribute("role", "status"); result.hidden = true;
  const retryWord = button("englishRetryWord", "隐藏答案，再练这个词", "secondary-button compact-button"); retryWord.hidden = true;
  const rule = element("p", "english-rule", "独立拼对才累计连续正确；使用提示或查看答案后，留待下次独立巩固。");
  wordBody.append(wordMeta, meaning, wordInstruction, studyCard, spellingForm, aids, result, retryWord, rule); spell.append(filters, rangeNote, wordLibrary, wordEmpty, wordBody);

  const writing = ref("section", "englishWritingPanel", "english-practice-card"); writing.setAttribute("role", "tabpanel"); writing.hidden = true;
  const exerciseSelect = ref("select", "englishExerciseSelect");
  const exerciseField = field("选择练习", exerciseSelect);
  writing.append(exerciseField, ref("h2", "englishWritingTitle", "english-writing-title"), ref("p", "englishWritingPrompt", "english-prompt"));
  const focusHelp = button("englishFocusHelp", "显示句型提示", "text-button english-focus-help"); focusHelp.hidden = true; focusHelp.setAttribute("aria-expanded", "false"); focusHelp.setAttribute("aria-controls", "englishScaffold englishWritingTips"); writing.append(focusHelp);
  const scaffold = ref("section", "englishScaffold", "english-scaffold"); scaffold.setAttribute("aria-label", "中文与句型提示");
  scaffold.append(element("h3", "", "先照着句型，改一个词就可以"), ref("p", "englishScaffoldChinese", "english-prompt"), ref("pre", "englishScaffoldPattern", "english-scaffold-pattern"), ref("div", "englishScaffoldChunks", "english-scaffold-chunks"), ref("p", "englishScaffoldTask", "english-muted"), button("englishUsePattern", "带入句型", "secondary-button compact-button"));
  const writingTips = ref("ul", "englishWritingTips", "english-tips"); writing.append(scaffold, writingTips);
  const writingInput = ref("textarea", "englishWritingInput", "english-writing-input"); writingInput.rows = 7; writingInput.maxLength = 2500; writingInput.spellcheck = true; writingInput.lang = "en";
  writing.append(field("你的英文", writingInput));
  const draftRow = element("div", "english-draft-row"); const draftStatus = ref("span", "englishDraftStatus", "english-status"); draftStatus.setAttribute("role", "status");
  const retryDraft = button("englishRetryDraft", "重试保存", "text-button", "english.draft"); retryDraft.hidden = true; draftRow.append(draftStatus, retryDraft); writing.append(draftRow);
  const draftConflict = ref("section", "englishDraftConflict", "english-draft-conflict"); draftConflict.hidden = true; draftConflict.setAttribute("aria-label", "草稿版本冲突");
  draftConflict.append(element("h3", "", "两扇窗口正在编辑同一份草稿"), element("p", "english-muted", "当前输入框保留的是本窗口内容。下面是另一窗口已保存的内容，请选择要保留的版本："), ref("pre", "englishConflictRemote", "english-conflict-remote"));
  const conflictActions = element("div", "english-writing-actions"); conflictActions.append(button("englishUseRemoteDraft", "使用另一窗口版本", "secondary-button compact-button", "english.draft"), button("englishKeepLocalDraft", "保留本窗口并覆盖", "secondary-button compact-button", "english.draft")); draftConflict.append(conflictActions); writing.append(draftConflict);
  const writingActions = element("div", "english-writing-actions");
  writingActions.append(button("englishSavePractice", "保存本次练习", "primary-button", "english.practice"), button("englishReview", "AI 点评", "secondary-button", "english.review"), button("englishStopReview", "停止点评", "secondary-button", "english.cancel")); refs.englishStopReview.hidden = true;
  writing.append(writingActions, ref("p", "englishPracticeStatus", "english-status")); refs.englishPracticeStatus.setAttribute("role", "status");
  const reference = element("details", "english-reference"); reference.append(element("summary", "", "查看参考表达"), element("p", "english-muted", "以下是参考，不是唯一正确答案。先自己写，再比较表达方式。"), ref("pre", "englishReferenceText", "english-reference-text"), ref("p", "englishReferenceTranslation", "english-muted")); writing.append(reference);
  const aiNotice = element("div", "english-ai-notice"); aiNotice.append(ref("span", "englishAINotice"), button("englishAISettings", "配置 AI", "text-button")); writing.append(aiNotice);
  const reviewPanel = ref("section", "englishReviewPanel", "english-review-panel"); reviewPanel.hidden = true; reviewPanel.setAttribute("aria-label", "AI 点评");
  const reviewHead = element("div", "english-review-heading"); reviewHead.append(element("h3", "", "AI 点评"), ref("span", "englishReviewStatus", "english-muted"));
  const reviewContextNote = ref("p", "englishReviewContextNote", "english-review-context-note"); reviewContextNote.hidden = true; reviewContextNote.setAttribute("role", "status");
  const reviewAnswer = ref("div", "englishReviewAnswer", "english-review-answer"); reviewAnswer.tabIndex = 0; reviewAnswer.setAttribute("aria-label", "AI 点评内容");
  const reviewRetry = button("englishRetryReview", "重试点评", "secondary-button compact-button", "english.review"); reviewRetry.hidden = true;
  reviewPanel.append(reviewHead, reviewContextNote, reviewAnswer, reviewRetry, element("p", "english-muted", "AI 建议仅供练习参考；保存练习和重复点评不会自动发送邮件。")); writing.append(reviewPanel);
  main.append(spell, writing);

  const aside = element("aside", "english-progress-column"); aside.setAttribute("aria-label", "学习进度与记录");
  const progress = element("section", "english-progress-card");
  progress.append(element("span", "english-small-kicker", "保持一点进步"), element("h2", "", "今天的练习"));
  const today = ref("div", "englishTodayCount", "english-today-count", "0 / 5");
  const progressBar = ref("progress", "englishTodayProgress"); progressBar.max = 5; progressBar.value = 0; progressBar.setAttribute("aria-label", "今日完成练习数，目标五次");
  const metrics = ref("div", "englishMetrics", "english-metrics"); progress.append(today, progressBar, ref("p", "englishTodayNote", "english-muted"), metrics);
  const records = element("section", "english-records-card"); records.append(element("h2", "", "最近练习"), ref("div", "englishRecent", "english-recent"));
  aside.append(progress, records); layout.append(main, aside); page.append(heading, toolbar, toolbarStatus, importPanel, sourcesPanel, loadStatus, retryLoad, tabs, layout); stage.append(page);

  function renderTabs() {
    if (standalone) document.title = `${{ spelling: "单词拼写", sentence: "英语造句", email: "邮件练习" }[kind]} · 栖页`;
    for (const tab of tabs.children) {
      const selected = tab.dataset.kind === kind; tab.setAttribute("aria-selected", String(selected)); tab.tabIndex = selected ? 0 : -1;
    }
    spell.hidden = kind !== "spelling"; writing.hidden = kind === "spelling";
    writing.setAttribute("aria-labelledby", `englishTab-${kind}`);
  }
  function renderProgress() {
    if (!snapshot || standalone) return;
    const info = snapshot.progress, stats = Object.values(info.wordStats || {});
    const due = filterEnglishWords(snapshot.catalog.words, info.wordStats || {}, "all", "due").length;
    refs.englishTodayCount.replaceChildren(element("strong", "", String(info.todayCount || 0)), element("span", "", " / 5 次"));
    refs.englishTodayProgress.value = Math.min(5, info.todayCount || 0);
    refs.englishTodayNote.textContent = info.todayCount >= 5 ? "今天的目标已完成。按自己的节奏继续。" : `再完成 ${5 - (info.todayCount || 0)} 次，完成今日小目标。`;
    metrics.replaceChildren();
    for (const [label, count] of [["累计练习", info.totalCount || 0], ["学习天数", info.activeDays || 0], ["连续拼对 ≥3 次的词", stats.filter(item => item.streak >= 3).length], ["待复习", due]]) {
      const item = element("div"); item.append(element("strong", "", String(count)), element("span", "", label)); metrics.append(item);
    }
    refs.englishRecent.replaceChildren();
    const recent = (snapshot.recent || []).slice(0, 8);
    if (!recent.length) refs.englishRecent.append(element("p", "english-muted", "完成第一次练习，进步会记录在这里。"));
    for (const item of recent) {
      const row = element("article", "english-recent-item"); const word = snapshot.catalog.words.find(entry => entry.id === item.exerciseId);
      const concealAnswer = kind === "spelling" && !studying && !checked && item.exerciseId === wordId;
      const label = item.kind === "spelling" ? (concealAnswer ? "当前练习词" : word?.word || "单词拼写") : item.kind === "sentence" ? "造句练习" : "邮件练习";
      const badge = item.kind === "spelling" ? !item.correct ? "拼写待巩固" : item.revealed ? "提示后正确" : "独立拼对" : "已记录";
      const headline = element("div"); headline.append(element("strong", "", label), element("span", "english-record-badge", badge));
      const time = new Date(item.createdAt); const formatted = Number.isNaN(time.getTime()) ? "" : time.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
      row.append(headline, element("p", "", item.kind === "spelling" ? word?.meaning || "" : String(item.text || "").slice(0, 95)), element("small", "", formatted)); refs.englishRecent.append(row);
    }
  }
  function clearSpelling() {
    studying = !standalone; checked = false; revealed = false; spellingRequest = null; spellingInput.value = ""; spellingInput.disabled = false;
    spellingCheck.hidden = false; spellingCheck.disabled = false; nextWord.hidden = true; nextWord.disabled = false;
    refs.englishHintText.textContent = ""; result.hidden = true; result.replaceChildren(); retryWord.hidden = true; wordLibrary.open = false;
    refs.englishWordHint.disabled = false; refs.englishWordReveal.disabled = false;
  }
  function renderWordLibrary() {
    if (!snapshot || !wordLibrary.open) return;
    const found = searchEnglishWords(availableWords(), wordSearch.value, wordListOffset);
    wordListOffset = found.offset;
    librarySummary.textContent = found.total ? `共 ${found.total} 个词 · 显示 ${found.offset + 1}–${found.offset + found.words.length}；点击词条开始学习` : "没有找到匹配的单词。试试其他英文、中文，或切换词包与练习范围。";
    const signature = JSON.stringify([found.offset, found.total, spellingBusy, found.words.map(word => [word.id, word.word, word.meaning, snapshot.progress.wordStats?.[word.id]])]);
    if (signature === wordListSignature) return;
    wordListSignature = signature;
    libraryList.replaceChildren();
    for (const word of found.words) {
      const row = element("button", "english-word-choice"); row.type = "button"; row.dataset.wordId = word.id;
      const stats = snapshot.progress.wordStats?.[word.id];
      const badge = !stats?.attempts ? "新词" : stats.lastOutcome === "incorrect" ? "拼错待巩固" : stats.lastOutcome === "assisted" ? "提示后正确" : stats.lastCorrect ? "已独立拼对" : "待巩固";
      const label = element("span", "english-word-choice-text"); label.append(element("strong", "", word.word), element("span", "", word.meaning));
      row.append(label, element("small", "english-record-badge", badge)); row.disabled = spellingBusy;
      row.addEventListener("click", () => {
        if (spellingBusy) return;
        wordId = word.id; clearSpelling(); renderWord(); refs.englishBeginSpelling.focus();
      }); libraryList.append(row);
    }
    refs.englishWordsPrevious.disabled = spellingBusy || !found.offset;
    refs.englishWordsNext.disabled = spellingBusy || found.offset + found.words.length >= found.total;
    libraryPages.hidden = found.total <= 20;
  }
  function renderWord({ preserveSelection = false } = {}) {
    const words = availableWords();
    let word = currentWord();
    if (!word || (!preserveSelection && studying && !checked && !words.some(item => item.id === wordId))) { wordId = words[0]?.id || ""; word = currentWord(); }
    wordEmpty.hidden = Boolean(word); wordBody.hidden = !word;
    rangeNote.hidden = standalone || !["review", "wrong", "due", "new"].includes(wordMode);
    rangeNote.textContent = { review: "包含上次拼错或借助提示完成的词；独立拼对后移出。", wrong: "只显示上次确实拼错的词。旧版本中无法区分的记录保留在“待巩固”。", due: "根据独立拼对情况安排复习；使用提示完成的词会继续保留。", new: "只显示还没有提交过拼写练习的词。" }[wordMode] || "";
    renderWordLibrary();
    if (!word) { wordEmpty.replaceChildren(element("h2", "", { wrong: "暂时没有错词", review: "当前没有待巩固的词", new: "这个词包都练过了", due: "当前没有到期复习" }[wordMode] || "这个词包暂无单词"), element("p", "", standalone ? "本轮练习已结束。可关闭窗口，回到主窗口选择其他词包或范围。" : "可以选择“全部单词”，继续学习。")); return; }
    refs.englishWordMeaning.textContent = word.meaning;
    refs.englishStudyWord.textContent = word.word; refs.englishStudyExample.textContent = word.example || ""; refs.englishStudyTranslation.textContent = word.translation || "";
    refs.englishStudyExample.hidden = !word.example; refs.englishStudyTranslation.hidden = !word.translation;
    refs.englishStudyPhonetic.textContent = word.phonetic || ""; refs.englishStudyPhonetic.hidden = !word.phonetic;
    studyCard.hidden = !studying; spellingForm.hidden = studying; aids.hidden = studying; rule.hidden = standalone || studying;
    refs.englishWordInstruction.textContent = studying ? "先看看英文和中文，再试着回忆。" : "现在根据中文释义，试着拼出英文单词。";
    const pack = snapshot.catalog.packs.find(item => item.id === word.packId);
    const stats = snapshot.progress.wordStats?.[word.id];
    const position = words.findIndex(item => item.id === wordId);
    refs.englishWordMeta.textContent = `${pack?.title || "词汇练习"} · ${position >= 0 ? `第 ${position + 1} / ${words.length} 词` : `本词已完成 · 还剩 ${words.length} 个词`}${stats?.attempts ? ` · 连续独立拼对 ${stats.streak || 0} 次` : " · 新词"}`;
    renderProgress();
  }
  function spellingFeedback(word, correct, isReveal = false) {
    result.hidden = false; result.dataset.state = correct && !revealed ? "correct" : "learn";
    result.replaceChildren(element("strong", "", isReveal ? "先记住它，再完成一次拼写" : correct ? revealed ? "拼写正确，下次试试独立完成" : "拼写正确，很好！" : "再巩固一下这个词"), element("div", "english-correct-word", word.word));
    if (!correct && !isReveal) {
      const comparison = element("div", "english-spelling-diff");
      const edits = spellingDifference(spellingInput.value, word.word);
      for (const [key, label] of [["actual", "你的拼写"], ["expected", "正确拼写"]]) {
        const row = element("div"); row.append(element("span", "english-diff-label", label));
        const letters = element("span", "english-diff-letters");
        for (const edit of edits) { const letter = element("span", edit.type === "equal" ? "" : `english-diff-change ${key === "actual" ? "english-diff-input" : "english-diff-answer"}`, edit[key] === " " ? "␣" : edit[key] || "□"); letters.append(letter); }
        row.append(letters); comparison.append(row);
      }
      comparison.append(element("p", "english-muted", "着色处需要调整：□ 表示缺位，␣ 表示空格。看清后，可以隐藏答案再练一次。")); result.append(comparison);
    }
    retryWord.hidden = !checked || (correct && !revealed);
    if (word.example && !standalone) result.append(element("p", "english-example", word.example));
    if (word.translation && !standalone) result.append(element("p", "english-muted", word.translation));
    renderProgress();
  }
  function renderDraftStatus(entry) {
    if (!entry) return;
    status(draftStatus, entry.error || (entry.saving ? "正在保存草稿…" : entry.text !== entry.saved ? "草稿待保存" : entry.text ? "草稿已保存在本机" : "输入后自动保存草稿"), Boolean(entry.error));
    retryDraft.hidden = !entry.error || Boolean(entry.conflict);
    draftConflict.hidden = !entry.conflict;
    refs.englishConflictRemote.textContent = entry.conflict ? entry.conflict.text || "（另一窗口已清空这份草稿）" : "";
    refs.englishUseRemoteDraft.disabled = resolvingDraft;
    refs.englishKeepLocalDraft.disabled = resolvingDraft;
  }
  function renderWriting() {
    const list = exerciseList();
    if (!list.some(item => item.id === exerciseIds[kind])) exerciseIds[kind] = list[0]?.id || "";
    const selected = currentExercise();
    exerciseSelect.replaceChildren(...list.map(item => option(item.id, item.title || item.prompt)));
    exerciseSelect.value = exerciseIds[kind];
    refs.englishWritingTitle.textContent = kind === "email" ? selected?.title || "写一封清楚的邮件" : "把单词用进句子";
    refs.englishWritingPrompt.textContent = selected?.prompt || "";
    writingTips.replaceChildren(...(selected?.tips || []).map(tip => element("li", "", tip)));
    scaffold.hidden = !selected?.scaffold || (standalone && !focusHelpOpen);
    writingTips.hidden = standalone && !focusHelpOpen;
    focusHelp.hidden = !standalone || !selected?.scaffold;
    focusHelp.textContent = focusHelpOpen ? "收起句型提示" : "显示句型提示";
    focusHelp.setAttribute("aria-expanded", String(focusHelpOpen));
    refs.englishScaffoldChinese.textContent = selected?.scaffold?.chinese || "";
    refs.englishScaffoldPattern.textContent = selected?.scaffold?.pattern || "";
    refs.englishScaffoldTask.textContent = selected?.scaffold?.task || "";
    refs.englishScaffoldChunks.replaceChildren(...(selected?.scaffold?.chunks || []).map(chunk => {
      const part = element("div"); part.append(element("strong", "", chunk.text), element("span", "", chunk.meaning)); return part;
    }));
    const key = currentDraftKey(); const entry = drafts.get(key); writingInput.value = entry.text;
    writingInput.placeholder = kind === "email" ? "Hi Alex,\n\n在这里写你的英文邮件…\n\nBest regards," : "试着写一个完整的英文句子…";
    refs.englishReferenceText.textContent = [selected?.subject ? `Subject: ${selected.subject}` : "", selected?.example || ""].filter(Boolean).join("\n\n");
    refs.englishReferenceTranslation.textContent = selected?.translation || "";
    reference.open = false; renderDraftStatus(entry); renderWritingButtons();
  }
  function renderWritingButtons() {
    const text = writingInput.value.trim();
    const contextState = englishReviewContextState(reviewContext, { kind, exerciseId: currentExercise()?.id, text });
    const outdated = contextState === "outdated";
    reviewPanel.dataset.contextState = contextState;
    reviewContextNote.hidden = !outdated;
    reviewContextNote.textContent = outdated ? `以下点评对应修改前的内容，已保留供对照。${review ? "停止后可对当前内容重新点评。" : text ? "点击“重新点评”检查当前内容。" : "输入当前练习内容后可重新点评。"}` : "";
    if (outdated) reviewAnswer.setAttribute("aria-describedby", reviewContextNote.id); else reviewAnswer.removeAttribute("aria-describedby");
    refs.englishReview.textContent = outdated ? "重新点评" : "AI 点评";
    refs.englishUsePattern.disabled = Boolean(text) || !currentExercise()?.scaffold?.pattern;
    refs.englishUsePattern.title = text ? "先保留你的内容；只有输入为空时才可带入句型。" : "把句型带到输入框，再替换空白处。";
    refs.englishSavePractice.disabled = !text || writingBusy || writableToken() === writingSaved;
    refs.englishSavePractice.textContent = writingBusy ? "正在保存…" : writableToken() === writingSaved ? "本次内容已记录" : "保存本次练习";
    refs.englishReview.hidden = Boolean(review); refs.englishReview.disabled = !text || !aiStatus.configured || reviewStarting;
    refs.englishStopReview.hidden = !review;
    refs.englishStopReview.disabled = Boolean(review?.cancelling);
    refs.englishStopReview.textContent = review?.cancelling ? "正在停止…" : review?.cancelError ? "重试停止" : "停止点评";
    refs.englishRetryReview.hidden = !failedReview || Boolean(review);
    refs.englishAINotice.textContent = aiStatus.configured ? `点评会将本次练习发送至已配置的 ${aiStatus.providerName || "AI 服务"}；不会读取网页或客户邮件。` : "离线也能完整练习和查看参考。配置 AI 后，可获得表达与语法建议。";
    refs.englishAISettings.hidden = Boolean(aiStatus.configured);
  }
  async function stopReview(message = "已停止；已收到的内容保留。") {
    if (!review) return true;
    const current = review;
    if (current.cancelPromise) return current.cancelPromise;
    current.cancelling = true; current.cancelRequested = true; current.cancelError = false;
    status(refs.englishReviewStatus, "正在停止点评…"); renderWritingButtons();
    current.cancelPromise = (async () => {
      try {
        const outcome = await Promise.resolve().then(() => api.cancelEnglishReview(current.requestId));
        if (review !== current) return true;
        if (!outcome?.cancelled) throw new Error("尚未确认任务停止");
        review = null; status(refs.englishReviewStatus, message); return true;
      } catch {
        if (review !== current) return true;
        current.cancelError = true;
        status(refs.englishReviewStatus, "停止请求失败，任务可能仍在生成。请点击“重试停止”。", true);
        return false;
      } finally {
        current.cancelling = false; current.cancelPromise = null; renderWritingButtons();
      }
    })();
    return current.cancelPromise;
  }
  async function resetReview() {
    if (!await stopReview()) return false;
    reviewContext = null; failedReview = null; reviewText = ""; reviewPanel.hidden = true; reviewAnswer.textContent = ""; refs.englishReviewStatus.textContent = "";
    renderWritingButtons(); return true;
  }
  async function saveDraftBeforeSwitch() {
    if (kind === "spelling") return true;
    const key = currentDraftKey();
    if (!key) return true;
    try { await drafts.flush(key); return true; } catch { return false; }
  }
  async function switchKind(next) {
    if (!snapshot || switching || spellingBusy || standalone || next === kind) return next === kind;
    switching = true;
    try {
      if (!await saveDraftBeforeSwitch()) return false;
      if (!await stopReview("已停止；切换练习不会丢失草稿。")) return false;
      kind = next; writingSaved = ""; writingRequest = null; refs.englishPracticeStatus.textContent = ""; await resetReview(); renderTabs();
      if (kind === "spelling") renderWord(); else renderWriting();
      renderProgress();
      return true;
    } finally { switching = false; }
  }
  function load() {
    if (loading) return loadingPromise;
    loading = true; retryLoad.hidden = true; status(loadStatus, "正在读取本机学习记录…");
    loadingPromise = (async () => {
    try {
      const result = await api.getEnglishLearning();
      const firstLoad = !snapshot;
      snapshot = result; drafts.seed(result.drafts); renderPacks();
      const words = availableWords();
      if (!wordId || (standalone && firstLoad && !words.some(word => word.id === wordId))) wordId = words[0]?.id || "";
      layout.hidden = false; status(loadStatus, ""); renderTabs(); renderProgress(); renderWord();
      if (kind !== "spelling") renderWriting();
      try { aiStatus = await api.getEnglishAIStatus(); } catch { aiStatus = { configured: false }; }
      renderWritingButtons();
    } catch { status(loadStatus, "学习记录读取失败，请重试；原有记录不会被覆盖。", true); retryLoad.hidden = false; }
    finally { loading = false; }
    })();
    return loadingPromise;
  }

  function renderPacks() {
    if (!snapshot) return;
    if (packId !== "all" && !snapshot.catalog.packs.some(item => item.id === packId)) packId = "all";
    packs.replaceChildren(option("all", "全部词包"), ...snapshot.catalog.packs.map(item => option(item.id, `${item.title}${item.imported ? " · 已导入" : ""}`)));
    packs.value = packId;
  }
  function applySharedSnapshot(next) {
    const key = currentDraftKey(), oldText = key ? drafts.get(key).text : "";
    snapshot = next; drafts.seed(next.drafts); renderPacks(); renderProgress();
    if (kind === "spelling") renderWord({ preserveSelection: true });
    else if (key) {
      const entry = drafts.get(key);
      // Only a clean, unchanged editor can accept a newer saved version.
      if (writingInput.value === oldText && entry.text !== oldText) {
        writingInput.value = entry.text; writingRequest = null; failedReview = null;
        if (review) void stopReview("另一窗口已更新草稿，已停止对旧内容的点评。");
      }
      renderDraftStatus(entry); renderWritingButtons();
    }
  }
  async function refreshSharedSnapshot() {
    refreshPending = true;
    if (refreshBusy || !snapshot) return;
    refreshBusy = true;
    try {
      while (refreshPending) {
        refreshPending = false;
        const next = await api.getEnglishLearning();
        applySharedSnapshot(next);
      }
    } catch { status(standalone ? loadStatus : toolbarStatus, "其他窗口的学习记录暂未同步，可点击“重新读取”重试。", true); retryLoad.hidden = false; }
    finally { refreshBusy = false; }
  }
  async function refreshSharedDraft(key) {
    if (typeof key !== "string" || !/^(sentence|email):/.test(key)) return;
    const entry = drafts.get(key);
    if (entry.saving || entry.conflict || entry.text !== entry.saved) return;
    try {
      const next = await api.getEnglishDraft(key);
      const oldText = entry.text;
      drafts.seed({ [key]: next || { text: "", revision: 0 } });
      if (key !== currentDraftKey()) return;
      if (writingInput.value === oldText && entry.text !== oldText) {
        writingInput.value = entry.text; writingRequest = null; failedReview = null;
        if (review) void stopReview("另一窗口已更新草稿，已停止对旧内容的点评。");
      }
      renderDraftStatus(entry); renderWritingButtons();
    } catch { /* A missed external refresh is checked again by the next draft save. */ }
  }
  function renderImportPreview(preview) {
    importPreview = preview; importName.value = preview.suggestedName || "我的单词本";
    importPanel.hidden = false; status(refs.englishImportStatus, "");
    const count = Array.isArray(preview.words) ? preview.words.length : 0;
    refs.englishImportSummary.textContent = `${String(preview.format || "词表").toUpperCase()} · ${preview.totalRows || 0} 条记录 · 可导入 ${count} 条 · 无效 ${preview.invalidCount || 0} 条 · 文件内重复 ${preview.duplicateCount || 0} 条${preview.encoding ? ` · ${preview.encoding}` : ""}`;
    refs.englishImportPreview.replaceChildren();
    for (const word of (preview.words || []).slice(0, 8)) {
      const row = element("div", "english-import-word"); row.append(element("strong", "", word.word), element("span", "", word.meaning)); refs.englishImportPreview.append(row);
    }
    if (count > 8) refs.englishImportPreview.append(element("p", "english-muted", `以上预览前 8 条，共 ${count} 条可导入。`));
    refs.englishImportIssues.replaceChildren(...(preview.issues || []).slice(0, 5).map(issue => element("li", "", `${issue.row ? `第 ${issue.row} 行：` : ""}${issue.message || "格式无法识别"}`)));
    if ((preview.issues || []).length > 5) refs.englishImportIssues.append(element("li", "", "其余问题请检查原文件后重新导入。"));
    refs.englishImportIssues.hidden = !refs.englishImportIssues.children.length;
    refs.englishConfirmImport.disabled = !count; importName.focus();
    if (!count) status(refs.englishImportStatus, "未找到可导入的词条。请参考示例模板调整文件，每条至少包含英文和中文释义。", true);
  }
  refs.englishChooseImport.addEventListener("click", async () => {
    if (importBusy) return;
    const current = ++importRequest;
    importBusy = true; refs.englishChooseImport.disabled = true; status(toolbarStatus, "");
    try {
      const preview = await api.chooseEnglishImport();
      if (current !== importRequest || preview?.cancelled) return;
      renderImportPreview(preview);
    } catch (error) { status(toolbarStatus, error?.message || "单词本读取失败，请检查文件格式后重试。", true); }
    finally { importBusy = false; refs.englishChooseImport.disabled = false; }
  });
  refs.englishCancelImport.addEventListener("click", () => {
    if (importBusy) return;
    importRequest += 1; importPreview = null; importPanel.hidden = true; refs.englishChooseImport.focus();
  });
  refs.englishConfirmImport.addEventListener("click", async () => {
    if (importBusy || spellingBusy || !importPreview?.words?.length) return;
    const name = importName.value.trim();
    if (!name || name.length > 60) { status(refs.englishImportStatus, "请填写 1 至 60 个字的单词本名称。", true); importName.focus(); return; }
    importBusy = true; refs.englishConfirmImport.disabled = true; refs.englishCancelImport.disabled = true; refs.englishChooseImport.disabled = true; importName.disabled = true;
    status(refs.englishImportStatus, "正在保存单词本…");
    try {
      if (!await saveDraftBeforeSwitch()) { status(refs.englishImportStatus, "请先处理下方草稿的保存或版本冲突，再确认导入。", true); return; }
      if (!await stopReview()) { status(refs.englishImportStatus, "请先停止当前 AI 点评，再确认导入。", true); return; }
      const response = await api.confirmEnglishImport({ token: importPreview.token, name });
      snapshot = response.snapshot; drafts.seed(snapshot.drafts); packId = response.packId; wordMode = "all"; modes.value = "all"; wordId = ""; kind = "spelling";
      renderPacks(); clearSpelling(); renderTabs(); renderWord(); layout.hidden = false;
      importPanel.hidden = true; importPreview = null;
      status(toolbarStatus, `“${name}”已导入：新增 ${response.added || 0} 个词${response.duplicates ? `，保留 ${response.duplicates} 个已有词及其进度` : ""}。现在可以开始拼写练习。`);
      packs.focus();
    } catch (error) { status(refs.englishImportStatus, error?.message || "单词本保存失败，预览仍保留，请重试。", true); }
    finally { importBusy = false; refs.englishConfirmImport.disabled = false; refs.englishCancelImport.disabled = false; refs.englishChooseImport.disabled = false; importName.disabled = false; }
  });
  async function showSources() {
    sourcesPanel.hidden = !sourcesPanel.hidden;
    refs.englishShowSources.setAttribute("aria-expanded", String(!sourcesPanel.hidden));
    if (sourcesPanel.hidden || sourcesLoaded) return;
    status(refs.englishSourcesStatus, "正在读取词表来源…");
    try {
      const sources = await api.getEnglishImportSources();
      refs.englishSourceList.replaceChildren();
      for (const [index, source] of sources.entries()) {
        const card = element("article", "english-source-card");
        card.append(element("h3", "", source.title), element("p", "english-muted", source.description || ""));
        if (source.instructions) {
          const instructions = Array.isArray(source.instructions) ? source.instructions : [source.instructions];
          const steps = element("ol"); steps.append(...instructions.map(step => element("li", "", step))); card.append(steps);
        }
        const open = button(`englishOpenSource-${index}`, "打开下载来源 ↗", "text-button", "english.sources");
        open.addEventListener("click", async () => {
          open.disabled = true;
          try { await api.openEnglishImportSource(source.id); status(refs.englishSourcesStatus, "来源已在系统浏览器打开。下载后返回栖页，选择“导入单词本”。"); }
          catch { status(refs.englishSourcesStatus, "下载来源暂时无法打开，请稍后重试。", true); }
          finally { open.disabled = false; }
        });
        card.append(open); refs.englishSourceList.append(card);
      }
      sourcesLoaded = true; status(refs.englishSourcesStatus, sources.length ? "来源网站内容可能更新；栖页只在你选择本地文件并确认后导入。" : "当前没有预设下载来源，可以使用示例模板制作自己的词表。");
    } catch { status(refs.englishSourcesStatus, "词表来源读取失败，请收起后重新打开。", true); }
  }
  refs.englishShowSources.setAttribute("aria-expanded", "false"); refs.englishShowSources.setAttribute("aria-controls", "englishSourcesPanel");
  refs.englishShowSources.addEventListener("click", () => void showSources());
  refs.englishCloseSources.addEventListener("click", () => { sourcesPanel.hidden = true; refs.englishShowSources.setAttribute("aria-expanded", "false"); refs.englishShowSources.focus(); });
  refs.englishSaveTemplate.addEventListener("click", async () => {
    refs.englishSaveTemplate.disabled = true;
    try { const saved = await api.saveEnglishImportTemplate(); if (!saved?.cancelled) status(refs.englishSourcesStatus, "示例模板已保存。可以用 Excel 编辑，再另存为 CSV UTF-8 导入。"); }
    catch { status(refs.englishSourcesStatus, "示例模板保存失败，请重试。", true); }
    finally { refs.englishSaveTemplate.disabled = false; }
  });
  refs.englishOpenWindow.addEventListener("click", async () => {
    if (!snapshot || standalone) return;
    refs.englishOpenWindow.disabled = true; status(toolbarStatus, "");
    try {
      if (!await drafts.flushAll()) { status(toolbarStatus, "请先处理草稿保存或版本冲突，再打开独立窗口。", true); return; }
      await api.openEnglishWindow({ kind, ...(kind === "spelling" ? { packId, wordId, wordMode } : { exerciseId: exerciseIds[kind] }) });
      status(toolbarStatus, "专注练习窗口已打开，只显示当前练习内容。可调整窗口大小，学习记录与这里共用。");
    } catch { status(toolbarStatus, "独立窗口暂时无法打开，请重试。", true); }
    finally { refs.englishOpenWindow.disabled = false; }
  });
  async function resolveCurrentDraft(strategy) {
    const key = currentDraftKey(); if (!key || resolvingDraft) return;
    resolvingDraft = true; writingInput.disabled = true; renderDraftStatus(drafts.get(key));
    try {
      if (!await stopReview("草稿版本已切换，已停止对旧内容的点评。")) return;
      const entry = await drafts.resolve(key, strategy);
      if (key === currentDraftKey()) { writingInput.value = entry.text; writingRequest = null; failedReview = null; renderWritingButtons(); }
    } catch { /* The draft helper retains both the local input and the recovery message. */ }
    finally { resolvingDraft = false; writingInput.disabled = false; renderDraftStatus(drafts.get(key)); }
  }
  refs.englishUseRemoteDraft.addEventListener("click", () => void resolveCurrentDraft("remote"));
  refs.englishKeepLocalDraft.addEventListener("click", () => void resolveCurrentDraft("local"));

  spellingForm.addEventListener("submit", event => { event.preventDefault(); if (checked) { nextWord.click(); return; } void submitSpelling(); });
  async function submitSpelling() {
    const word = currentWord(), text = spellingInput.value.trim();
    if (!word || !text || studying || spellingBusy || checked) { if (!text) spellingInput.focus(); return; }
    const token = JSON.stringify([wordId, text, revealed]);
    if (!spellingRequest || spellingRequest.token !== token) spellingRequest = { requestId: requestId(), token };
    spellingBusy = true; spellingCheck.disabled = true; spellingInput.disabled = true; wordLibrary.open = false;
    refs.englishWordHint.disabled = true; refs.englishWordReveal.disabled = true; packs.disabled = true; modes.disabled = true; wordSearch.disabled = true; renderWordLibrary();
    try {
      const response = await api.submitEnglishPractice({ requestId: spellingRequest.requestId, kind: "spelling", exerciseId: word.id, text, revealed });
      snapshot = response.snapshot; checked = true; revealed = response.attempt.revealed; spellingFeedback(word, response.attempt.correct); renderProgress();
      spellingCheck.hidden = true; nextWord.hidden = false;
      if (active && kind === "spelling") {
        (retryWord.hidden ? nextWord : retryWord).focus({ preventScroll: true });
        (retryWord.hidden ? result : retryWord).scrollIntoView({ block: "nearest", behavior: "instant" });
      }
    } catch {
      result.hidden = false; status(result, "本次练习保存失败。输入已保留，点击“检查拼写”重试。", true); spellingInput.disabled = false; spellingCheck.disabled = false;
      refs.englishWordHint.disabled = false; refs.englishWordReveal.disabled = false;
    } finally { spellingBusy = false; packs.disabled = false; modes.disabled = false; wordSearch.disabled = false; renderWordLibrary(); }
  }
  nextWord.addEventListener("click", () => {
    if (!checked) return;
    const words = availableWords(), position = words.findIndex(item => item.id === wordId);
    wordId = words.length ? words[(position + 1) % words.length].id : ""; clearSpelling(); renderWord(); if (wordId) (standalone ? spellingInput : refs.englishBeginSpelling).focus();
  });
  refs.englishBeginSpelling.addEventListener("click", () => {
    if (!currentWord() || spellingBusy) return;
    studying = false; revealed = false; refs.englishHintText.textContent = ""; result.hidden = true; wordLibrary.open = false;
    renderWord(); spellingInput.focus();
  });
  refs.englishWordHint.addEventListener("click", () => { const word = currentWord(); if (!word || studying || checked || spellingBusy) return; revealed = true; refs.englishHintText.textContent = spellingHint(word.word); });
  refs.englishWordReveal.addEventListener("click", () => { const word = currentWord(); if (!word || studying || checked || spellingBusy) return; revealed = true; spellingFeedback(word, false, true); });
  retryWord.addEventListener("click", () => {
    if (!checked || spellingBusy || !currentWord()) return;
    clearSpelling(); studying = false; revealed = true;
    refs.englishHintText.textContent = "答案已隐藏；这次作为巩固练习，下次再独立回忆。";
    renderWord({ preserveSelection: true }); spellingInput.focus();
  });
  wordLibrary.addEventListener("toggle", () => {
    if (spellingBusy && wordLibrary.open) { wordLibrary.open = false; return; }
    if (wordLibrary.open && !studying && !checked) { revealed = true; refs.englishHintText.textContent = "已查看词表；本次作为提示后的巩固练习。"; renderProgress(); }
    renderWordLibrary();
  });
  wordLibrary.querySelector("summary").addEventListener("click", event => { if (spellingBusy) event.preventDefault(); });
  wordSearch.addEventListener("input", () => { wordListOffset = 0; renderWordLibrary(); });
  refs.englishWordsPrevious.addEventListener("click", () => { wordListOffset = Math.max(0, wordListOffset - 20); renderWordLibrary(); });
  refs.englishWordsNext.addEventListener("click", () => { wordListOffset += 20; renderWordLibrary(); });
  packs.addEventListener("change", () => { packId = packs.value; wordId = ""; wordListOffset = 0; clearSpelling(); renderWord(); });
  modes.addEventListener("change", () => { wordMode = modes.value; wordId = ""; wordListOffset = 0; clearSpelling(); renderWord(); });
  spellingInput.addEventListener("input", () => { spellingRequest = null; });
  exerciseSelect.addEventListener("change", async () => {
    const selectedId = exerciseSelect.value, original = exerciseIds[kind];
    if (switching) { exerciseSelect.value = original; return; }
    switching = true; exerciseSelect.disabled = true;
    try {
      if (!await saveDraftBeforeSwitch()) { exerciseSelect.value = original; return; }
      if (!await resetReview()) { exerciseSelect.value = original; return; }
      exerciseIds[kind] = selectedId; writingSaved = ""; writingRequest = null; refs.englishPracticeStatus.textContent = ""; renderWriting();
    } finally { switching = false; exerciseSelect.disabled = false; }
  });
  writingInput.addEventListener("input", () => {
    const key = currentDraftKey(); if (!key) return;
    drafts.set(key, writingInput.value); writingRequest = null;
    if (review) void stopReview("输入已修改，已停止对旧内容的点评。");
    failedReview = null; renderWritingButtons();
  });
  focusHelp.addEventListener("click", () => {
    if (!standalone) return;
    focusHelpOpen = !focusHelpOpen;
    scaffold.hidden = !focusHelpOpen || !currentExercise()?.scaffold;
    writingTips.hidden = !focusHelpOpen;
    focusHelp.textContent = focusHelpOpen ? "收起句型提示" : "显示句型提示";
    focusHelp.setAttribute("aria-expanded", String(focusHelpOpen));
  });
  refs.englishUsePattern.addEventListener("click", () => {
    const pattern = currentExercise()?.scaffold?.pattern;
    if (!pattern || writingInput.value.trim()) return;
    writingInput.value = pattern; drafts.set(currentDraftKey(), pattern); writingRequest = null; renderWritingButtons(); writingInput.focus();
    const placeholder = pattern.indexOf("___"); if (placeholder >= 0) writingInput.setSelectionRange(placeholder, placeholder + 3);
  });
  retryDraft.addEventListener("click", () => { void drafts.flush(currentDraftKey()).catch(() => {}); });
  refs.englishSavePractice.addEventListener("click", async () => {
    const selected = currentExercise(), text = writingInput.value.trim(), token = writableToken(), practiceKind = kind;
    if (!selected || !text || writingBusy || token === writingSaved) return;
    if (!writingRequest || writingRequest.token !== token) writingRequest = { requestId: requestId(), token };
    const currentRequest = writingRequest.requestId;
    writingBusy = true; renderWritingButtons();
    try {
      if (!await saveDraftBeforeSwitch()) return;
      const response = await api.submitEnglishPractice({ requestId: currentRequest, kind: practiceKind, exerciseId: selected.id, text, revealed: false });
      snapshot = response.snapshot; renderProgress();
      if (kind === practiceKind && currentExercise()?.id === selected.id) { writingSaved = token; status(refs.englishPracticeStatus, "练习已记录。可以对照参考修改，或让 AI 点评；保存不代表语法已判定正确。"); }
    } catch { if (kind === practiceKind && currentExercise()?.id === selected.id) status(refs.englishPracticeStatus, "练习记录未能保存，草稿仍保留，请重试。", true); }
    finally { writingBusy = false; renderWritingButtons(); }
  });
  async function startReview(retryPayload) {
    if (review || reviewStarting || !active || !aiStatus.configured) return;
    const selected = currentExercise();
    const payload = retryPayload || { kind, exerciseId: selected?.id, text: writingInput.value.trim() };
    if (!payload.text || !payload.exerciseId || !["sentence", "email"].includes(payload.kind)) return;
    reviewStarting = true; renderWritingButtons();
    try {
      if (!await saveDraftBeforeSwitch()) return;
      if (!active || kind !== payload.kind || currentExercise()?.id !== payload.exerciseId || writingInput.value.trim() !== payload.text) return;
    } finally { reviewStarting = false; renderWritingButtons(); }
    const current = { ...payload, requestId: requestId() }; review = current; reviewContext = { kind: payload.kind, exerciseId: payload.exerciseId, text: payload.text }; failedReview = null; reviewText = "";
    reviewPanel.hidden = false; reviewAnswer.textContent = ""; status(refs.englishReviewStatus, "正在生成，内容将逐步显示…"); renderWritingButtons();
    try {
      const response = await api.reviewEnglishPractice(current);
      if (review !== current) return;
      if (!response?.ok) {
        // The IPC result can arrive before the last streaming event. The service
        // includes its final partial answer so a failure must retain it here.
        if (typeof response?.value?.answer === "string" && response.value.answer) {
          reviewText = response.value.answer; reviewAnswer.textContent = reviewText;
        }
        if (current.cancelRequested && response?.error?.code === "CANCELLED") { status(refs.englishReviewStatus, "点评已停止，已收到的内容保留。"); return; }
        throw new Error(response?.error?.message || "点评暂时失败，请稍后重试。");
      }
      reviewText = response.value?.answer || reviewText; reviewAnswer.textContent = reviewText; status(refs.englishReviewStatus, "点评已完成");
    } catch (error) {
      if (review !== current) return;
      failedReview = kind === payload.kind && currentExercise()?.id === payload.exerciseId && writingInput.value.trim() === payload.text ? payload : null; status(refs.englishReviewStatus, error?.message || "点评暂时失败，请重试。", true);
    } finally { if (review === current) { review = null; renderWritingButtons(); } }
  }
  refs.englishReview.addEventListener("click", () => void startReview());
  refs.englishRetryReview.addEventListener("click", () => { if (failedReview) void startReview(failedReview); });
  refs.englishStopReview.addEventListener("click", () => { void stopReview(); });
  refs.englishAISettings.addEventListener("click", () => {
    if (!standalone && typeof navigateTo === "function") navigateTo("settings-translation");
    else Promise.resolve().then(() => api.openEnglishMainSettings()).catch(() => status(loadStatus, "主窗口设置暂时无法打开，请重试。", true));
  });
  retryLoad.addEventListener("click", () => void load());
  api.onEnglishReviewProgress?.(event => {
    if (!active || !review || event.requestId !== review.requestId) return;
    reviewText = String(event.text || ""); reviewAnswer.textContent = reviewText;
  });
  api.onEnglishChanged?.(event => {
    if (event?.type === "draft") { void refreshSharedDraft(event.key); return; }
    void refreshSharedSnapshot();
  });
  window.addEventListener("focus", () => {
    if (!standalone || !active || !snapshot) return;
    Promise.resolve().then(() => api.getEnglishAIStatus()).then(value => {
      aiStatus = value; renderWritingButtons();
    }).catch(() => {});
  });
  window.QiyeEnglishLearning = {
    async openContext(context = {}) {
      if (contextOpened) return;
      contextOpened = true; standalone = context.standalone === true;
      refs.englishOpenWindow.hidden = standalone;
      for (const node of [heading, toolbar, toolbarStatus, tabs, aside, filters, rangeNote, wordLibrary, wordMeta, wordInstruction, exerciseField]) node.hidden = standalone;
      if (standalone) studying = false;
      if (["spelling", "sentence", "email"].includes(context.kind)) kind = context.kind;
      if (typeof context.packId === "string") packId = context.packId;
      if (typeof context.wordId === "string") wordId = context.wordId;
      if (["all", "new", "review", "wrong", "due"].includes(context.wordMode)) { wordMode = context.wordMode; modes.value = wordMode; }
      if (kind !== "spelling" && typeof context.exerciseId === "string") exerciseIds[kind] = context.exerciseId;
      active = true; page.classList.add("is-visible");
      await load();
      if (standalone && snapshot) (kind === "spelling" ? spellingInput : writingInput).focus({ preventScroll: true });
    },
    async activate(route) {
      active = route === "english";
      if (!active) { void stopReview("已停止；已收到的点评保留。"); void drafts.flushAll(); return; }
      if (!snapshot) await load();
      else { renderProgress(); try { aiStatus = await api.getEnglishAIStatus(); } catch { aiStatus = { configured: false }; } renderWritingButtons(); }
    },
    flushDrafts: () => drafts.flushAll(),
  };
  new MutationObserver(() => {
    const visible = page.classList.contains("is-visible");
    if (!visible && active) {
      active = false; void stopReview("已停止；已收到的点评保留。");
      void drafts.flushAll();
    } else if (visible && !active) void window.QiyeEnglishLearning.activate("english");
  }).observe(page, { attributes: true, attributeFilter: ["class"] });
  renderTabs();
  // Navigation can finish before this deferred module has appended its page.
  if (typeof currentRoute !== "undefined" && currentRoute === "english") {
    page.classList.add("is-visible");
    void window.QiyeEnglishLearning.activate("english");
  }
})();
