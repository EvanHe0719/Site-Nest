const { randomUUID, createHash } = require("node:crypto");
const path = require("node:path");
const { catalog, validateExercise } = require("./catalog.cjs");
const { normalizeWordEntry, normalizedWord, IMPORT_LIMITS } = require("./wordbook-import.cjs");

const LIMITS = Object.freeze({ spelling: 100, sentence: 2500, email: 2500 });
const DAY_MS = 24 * 60 * 60 * 1000;
const LEGACY_OUTCOME_SCAN_LIMIT = 1000;
function object(value) { return value && typeof value === "object" && !Array.isArray(value); }
function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function validText(kind, text, allowEmpty = false) {
  if (typeof text !== "string" || text.length > LIMITS[kind] || (!allowEmpty && !text.trim())) throw new Error("练习内容为空、过长或格式无效");
  return text;
}
function spellingAnswer(text) { return text.normalize("NFKC").replace(/[’‘]/g, "'").trim().toLowerCase(); }
function validateSubmission(input, validate = validateExercise) {
  if (!object(input)) throw new Error("练习格式无效");
  const { requestId, kind, exerciseId, text } = input;
  if (typeof requestId !== "string" || !/^[A-Za-z0-9_-]{1,120}$/.test(requestId)) throw new Error("练习请求标识无效");
  validate(kind, exerciseId);
  validText(kind, text);
  if (input.revealed !== undefined && typeof input.revealed !== "boolean") throw new Error("练习提示状态无效");
  return { requestId, kind, exerciseId, text, revealed: input.revealed === true };
}

class EnglishLearningStore {
  constructor({ db, databasePath, safeStorage, now = () => Date.now() }) {
    this.db = db;
    this.safeStorage = safeStorage;
    this.now = now;
    this.legacyWordOutcomes = new Map();
    const meta = db.prepare("SELECT 1 FROM sqlite_master WHERE name='qiye_english_meta'").get();
    const version = meta ? db.prepare("SELECT version FROM qiye_english_meta WHERE id=1").get()?.version : 0;
    if (version === 2) return;
    if (meta && version !== 1) throw new Error("本机英语学习数据库版本不受支持");
    if (databasePath && databasePath !== ":memory:" && db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' LIMIT 1").get()) {
      this.migrationBackupPath = `${path.resolve(databasePath)}.pre-english-${randomUUID()}.db`;
      db.prepare("VACUUM INTO ?").run(this.migrationBackupPath);
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      if (!meta) db.exec(`CREATE TABLE qiye_english_meta(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL);
        INSERT INTO qiye_english_meta VALUES(1,2);
        CREATE TABLE qiye_english_attempts(request_id TEXT PRIMARY KEY,payload BLOB NOT NULL,created_at TEXT NOT NULL,day_key TEXT NOT NULL);
        CREATE INDEX qiye_english_attempts_created ON qiye_english_attempts(created_at);
        CREATE TABLE qiye_english_progress(id INTEGER PRIMARY KEY CHECK(id=1),payload BLOB NOT NULL);
        CREATE TABLE qiye_english_drafts(draft_key TEXT PRIMARY KEY,payload BLOB NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL);`);
      db.exec(`CREATE TABLE qiye_english_wordbooks(pack_id TEXT PRIMARY KEY,payload BLOB NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
        CREATE TABLE qiye_english_imports(request_id TEXT PRIMARY KEY,payload BLOB NOT NULL);
        UPDATE qiye_english_meta SET version=2 WHERE id=1;`);
      db.exec("COMMIT");
    } catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  encrypt(value) {
    if (!this.safeStorage?.isEncryptionAvailable()) throw new Error("本机加密存储暂不可用，请保留当前输入后重试");
    try { return this.safeStorage.encryptString(JSON.stringify(value)); }
    catch { throw new Error("本机加密存储失败，请保留当前输入后重试"); }
  }
  decrypt(payload) {
    try { return JSON.parse(this.safeStorage.decryptString(Buffer.from(payload))); }
    catch { throw new Error("本机英语学习记录无法读取，原数据已保留"); }
  }
  wordStats() {
    const row = this.db.prepare("SELECT payload FROM qiye_english_progress WHERE id=1").get();
    const stats = row ? this.decrypt(row.payload) : {};
    const pending = new Map();
    for (const [id, progress] of Object.entries(stats)) {
      if (["correct", "incorrect", "assisted"].includes(progress.lastOutcome)) continue;
      if (progress.lastCorrect === true) { progress.lastOutcome = "correct"; continue; }
      const signature = `${progress.attempts}:${progress.lastPracticedAt}:${progress.lastCorrect}`;
      const cached = this.legacyWordOutcomes.get(id);
      if (cached?.signature === signature) {
        if (cached.outcome) progress.lastOutcome = cached.outcome;
      } else pending.set(id, signature);
    }
    if (pending.size) {
      // Older progress used lastCorrect=false for both mistakes and assisted answers.
      // Recover once from bounded recent history; older unknown outcomes stay in review.
      // Reads never rewrite records or change their counts.
      for (const record of this.db.prepare("SELECT payload FROM qiye_english_attempts ORDER BY rowid DESC LIMIT ?").iterate(LEGACY_OUTCOME_SCAN_LIMIT)) {
        const { attempt } = this.decrypt(record.payload);
        if (attempt.kind !== "spelling" || !pending.has(attempt.exerciseId)) continue;
        const outcome = attempt.correct === false ? "incorrect" : attempt.correct === true ? (attempt.revealed ? "assisted" : "correct") : null;
        const signature = pending.get(attempt.exerciseId);
        this.legacyWordOutcomes.set(attempt.exerciseId, { signature, outcome });
        if (outcome) stats[attempt.exerciseId].lastOutcome = outcome;
        pending.delete(attempt.exerciseId);
        if (!pending.size) break;
      }
      for (const [id, signature] of pending) this.legacyWordOutcomes.set(id, { signature, outcome: null });
    }
    return stats;
  }
  readWordbook(row) {
    const book = this.decrypt(row.payload);
    if (!object(book) || typeof book.name !== "string" || !Array.isArray(book.words) || book.words.length > IMPORT_LIMITS.rows ||
      book.words.some(word => !object(word) || typeof word.word !== "string" || typeof word.meaning !== "string" || word.packId !== row.pack_id || typeof word.id !== "string")) {
      throw new Error("本机英语词书无法读取，原数据已保留");
    }
    return { ...book, id: row.pack_id };
  }
  wordbooks() { return this.db.prepare("SELECT pack_id,payload FROM qiye_english_wordbooks ORDER BY created_at,rowid").all().map(row => this.readWordbook(row)); }
  learningCatalog() {
    const books = this.wordbooks();
    if (!books.length) return catalog;
    return { ...catalog,
      packs: [...catalog.packs, ...books.map(book => ({ id: book.id, title: book.name, description: "从本地文件导入的词书，可先看释义，再练习拼写。", imported: true, wordCount: book.words.length }))],
      words: [...catalog.words, ...books.flatMap(book => book.words)],
    };
  }
  snapshot() {
    const now = new Date(this.now());
    const counts = this.db.prepare("SELECT COUNT(*) AS totalCount,COUNT(DISTINCT day_key) AS activeDays FROM qiye_english_attempts").get();
    const todayCount = this.db.prepare("SELECT COUNT(*) AS count FROM qiye_english_attempts WHERE day_key=?").get(dayKey(now)).count;
    const recent = this.db.prepare("SELECT payload FROM qiye_english_attempts ORDER BY created_at DESC,rowid DESC LIMIT 30").all().map(row => this.decrypt(row.payload).attempt);
    const drafts = Object.fromEntries(this.db.prepare("SELECT * FROM qiye_english_drafts").all().map(row => [row.draft_key, {
      text: this.decrypt(row.payload).text, revision: row.revision, updatedAt: row.updated_at,
    }]));
    return { catalog: this.learningCatalog(), progress: { wordStats: this.wordStats(), todayCount, totalCount: counts.totalCount, activeDays: counts.activeDays }, drafts, recent, localOnly: true };
  }
  submit(input) {
    const submission = validateSubmission(input, (kind, id) => this.validateExercise(kind, id));
    this.db.exec("BEGIN IMMEDIATE");
    let attempt;
    try {
      const prior = this.db.prepare("SELECT payload FROM qiye_english_attempts WHERE request_id=?").get(submission.requestId);
      if (prior) {
        const saved = this.decrypt(prior.payload);
        if (JSON.stringify(saved.submission) !== JSON.stringify(submission)) throw new Error("同一练习请求已提交其他内容，请重新提交");
        attempt = saved.attempt;
      } else {
        const timestamp = this.now();
        const createdAt = new Date(timestamp).toISOString();
        const exercise = this.validateExercise(submission.kind, submission.exerciseId);
        const correct = submission.kind === "spelling" ? spellingAnswer(submission.text) === spellingAnswer(exercise.word) : null;
        attempt = { id: randomUUID(), kind: submission.kind, exerciseId: submission.exerciseId, text: submission.text, correct, revealed: submission.revealed, createdAt };
        const payload = this.encrypt({ attempt, submission });
        if (submission.kind === "spelling") {
          const stats = this.wordStats();
          const priorStats = stats[submission.exerciseId] || { attempts: 0, correct: 0, wrong: 0, streak: 0 };
          const independentCorrect = correct && !submission.revealed;
          const lastOutcome = correct ? (submission.revealed ? "assisted" : "correct") : "incorrect";
          const streak = independentCorrect ? priorStats.streak + 1 : 0;
          const intervalDays = independentCorrect ? [1, 3, 7][Math.min(streak - 1, 2)] : 0;
          stats[submission.exerciseId] = { attempts: priorStats.attempts + 1, correct: priorStats.correct + (independentCorrect ? 1 : 0),
            wrong: priorStats.wrong + (correct ? 0 : 1), streak, lastCorrect: independentCorrect, lastOutcome,
            lastPracticedAt: createdAt, nextReviewAt: new Date(timestamp + intervalDays * DAY_MS).toISOString() };
          this.db.prepare("INSERT INTO qiye_english_progress VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload").run(this.encrypt(stats));
        }
        this.db.prepare("INSERT INTO qiye_english_attempts VALUES(?,?,?,?)").run(submission.requestId, payload, createdAt, dayKey(new Date(timestamp)));
      }
      this.db.exec("COMMIT");
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
    return { attempt, snapshot: this.snapshot() };
  }
  importWordbook(input) {
    if (!object(input) || typeof input.name !== "string" || typeof input.requestId !== "string" || !/^[A-Za-z0-9_-]{1,120}$/.test(input.requestId)) throw new Error("词书名称或导入请求无效");
    const name = input.name.normalize("NFKC").trim().replace(/\s+/g, " ");
    if (!name || name.length > 60 || /[<>\u0000-\u001f\u007f]/.test(name)) throw new Error("词书名称需要为 1 至 60 个普通文本字符");
    if (!Array.isArray(input.words) || !input.words.length || input.words.length > IMPORT_LIMITS.rows) throw new Error("每次需导入 1 至 5000 条词汇");
    const words = input.words.map(normalizeWordEntry);
    const signature = createHash("sha256").update(JSON.stringify({ name, words })).digest("hex");
    let result;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const previous = this.db.prepare("SELECT payload FROM qiye_english_imports WHERE request_id=?").get(input.requestId);
      if (previous) {
        const saved = this.decrypt(previous.payload);
        if (saved.signature !== signature) throw new Error("同一导入请求已处理其他内容，请重新选择词书");
        result = { packId: saved.packId, added: saved.added, duplicates: saved.duplicates };
      } else {
        const books = this.wordbooks();
        const existing = books.find(book => book.name.normalize("NFKC").trim().toLowerCase() === name.toLowerCase());
        if (!existing && books.length >= IMPORT_LIMITS.books) throw new Error("最多支持 30 本导入词书，请导入到已有同名词书");
        const packId = existing?.id || `custom-${randomUUID()}`;
        const merged = existing ? [...existing.words] : [];
        const seen = new Set(merged.map(word => normalizedWord(word.word)));
        let duplicates = 0;
        for (const word of words) {
          const key = normalizedWord(word.word);
          if (seen.has(key)) { duplicates++; continue; }
          seen.add(key);
          const hash = createHash("sha256").update(key).digest("hex").slice(0, 24);
          merged.push({ ...word, id: `${packId}-${hash}`, packId });
        }
        if (merged.length > IMPORT_LIMITS.rows) throw new Error("同一本词书最多支持 5000 条词汇，请换一个词书名称");
        const added = merged.length - (existing?.words.length || 0);
        if (books.reduce((sum, book) => sum + book.words.length, 0) + added > IMPORT_LIMITS.totalWords) throw new Error("导入词汇总量不能超过 50000 条，请先整理词书");
        const timestamp = new Date(this.now()).toISOString();
        this.db.prepare(`INSERT INTO qiye_english_wordbooks VALUES(?,?,?,?) ON CONFLICT(pack_id)
          DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at`).run(packId, this.encrypt({ name: existing?.name || name, words: merged }), timestamp, timestamp);
        result = { packId, added, duplicates };
        this.db.prepare("INSERT INTO qiye_english_imports VALUES(?,?)").run(input.requestId, this.encrypt({ signature, ...result }));
      }
      this.db.exec("COMMIT");
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
    return { ...result, snapshot: this.snapshot() };
  }
  draftKey(key) {
    if (typeof key !== "string") throw new Error("草稿位置无效");
    const [kind, exerciseId, extra] = key.split(":");
    if ((kind !== "sentence" && kind !== "email") || extra !== undefined) throw new Error("草稿位置无效");
    validateExercise(kind, exerciseId);
    return { kind, exerciseId };
  }
  getDraft(key) {
    this.draftKey(key);
    const row = this.db.prepare("SELECT payload,revision,updated_at FROM qiye_english_drafts WHERE draft_key=?").get(key);
    return row ? { text: this.decrypt(row.payload).text, revision: row.revision, updatedAt: row.updated_at } : { text: "", revision: 0, updatedAt: null };
  }
  draft(input) {
    if (!object(input) || typeof input.key !== "string") throw new Error("草稿位置无效");
    const { kind } = this.draftKey(input.key);
    const text = validText(kind, input.text, true);
    if (!Number.isSafeInteger(input.revision) || input.revision < 0 || input.revision >= Number.MAX_SAFE_INTEGER) throw new Error("请重新读取草稿版本");
    this.db.exec("BEGIN IMMEDIATE");
    let result;
    try {
      const current = this.db.prepare("SELECT revision FROM qiye_english_drafts WHERE draft_key=?").get(input.key)?.revision || 0;
      if (current !== input.revision) {
        const error = new Error("草稿已在其他位置变化，请重新读取后核对，当前输入尚未覆盖保存");
        error.code = "ENGLISH_DRAFT_CONFLICT";
        throw error;
      }
      const payload = this.encrypt({ text });
      result = { text, revision: current + 1, updatedAt: new Date(this.now()).toISOString() };
      this.db.prepare(`INSERT INTO qiye_english_drafts VALUES(?,?,?,?) ON CONFLICT(draft_key)
        DO UPDATE SET payload=excluded.payload,revision=excluded.revision,updated_at=excluded.updated_at`).run(input.key, payload, result.revision, result.updatedAt);
      this.db.exec("COMMIT");
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
    return result;
  }
  validateExercise(kind, id) {
    if (kind === "spelling" && typeof id === "string") {
      const match = id.match(/^(custom-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})-[a-f0-9]{24}$/);
      if (match) {
        const row = this.db.prepare("SELECT pack_id,payload FROM qiye_english_wordbooks WHERE pack_id=?").get(match[1]);
        const word = row && this.readWordbook(row).words.find(item => item.id === id);
        if (word) return word;
      }
    }
    return validateExercise(kind, id);
  }
}

module.exports = { EnglishLearningStore, validateExercise, LIMITS };
