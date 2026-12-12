const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { EnglishLearningStore, LIMITS } = require("../../electron/english/learning-store.cjs");
const { catalog, validateExercise } = require("../../electron/english/catalog.cjs");

const encryptionKey = crypto.randomBytes(32);
const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString(text) {
    const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
  },
  decryptString(bytes) {
    const cipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey, bytes.subarray(0, 12));
    cipher.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString();
  },
};
const initialTime = Date.parse("2026-10-22T10:00:00Z");
function fixture(t, options = {}) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  return new EnglishLearningStore({ db, safeStorage, now: () => initialTime, ...options });
}
function fileFixture(t, beforeRemove = () => {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-english-unit-"));
  t.after(() => {
    beforeRemove();
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("qiye-english-unit-"));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return path.join(directory, "state.db");
}
function spelling(overrides = {}) { return { requestId: crypto.randomUUID(), kind: "spelling", exerciseId: "daily-morning", text: "morning", ...overrides }; }
function sentence(overrides = {}) { return { requestId: crypto.randomUUID(), kind: "sentence", exerciseId: "sentence-morning", text: "My original sentence.", ...overrides }; }

test("English catalogue has complete original starter packs and valid linked exercises", () => {
  assert.equal(catalog.packs.length, 3);
  assert.equal(catalog.words.length, 36);
  assert.equal(catalog.sentences.length, 12);
  assert.equal(catalog.emails.length, 4);
  assert.equal(new Set(catalog.words.map(word => word.id)).size, 36);
  for (const pack of catalog.packs) assert.equal(catalog.words.filter(word => word.packId === pack.id).length, 12);
  for (const item of catalog.sentences) {
    const word = validateExercise("spelling", item.wordId);
    assert.equal(word.packId, item.packId);
    assert.equal(item.word, word.word);
    assert.ok(item.example.toLowerCase().includes(word.word.toLowerCase()));
    assert.ok(item.prompt && item.translation && item.tips.length);
  }
  for (const item of catalog.emails) assert.ok(item.subject && item.prompt && item.example && item.tips.length);
  assert.ok(Object.isFrozen(catalog.words[0]));
});

test("beginner scaffolds explain every sentence and start emails with one original core expression", () => {
  for (const item of [...catalog.sentences, ...catalog.emails]) {
    const scaffold = item.scaffold;
    assert.ok(scaffold, `${item.id} needs a beginner scaffold`);
    assert.match(scaffold.chinese, /[\u4e00-\u9fff]/);
    assert.match(scaffold.task, /[\u4e00-\u9fff]/);
    assert.ok(scaffold.pattern.includes("___"));
    assert.doesNotMatch(scaffold.pattern, /[\u4e00-\u9fff]/);
    assert.ok(scaffold.chunks.length >= 2 && scaffold.chunks.length <= 4);
    for (const chunk of scaffold.chunks) {
      assert.ok(chunk.text.trim());
      assert.doesNotMatch(chunk.text, /[\u4e00-\u9fff]/);
      assert.match(chunk.meaning, /[\u4e00-\u9fff]/);
    }
    const explainedText = scaffold.chunks.map(chunk => chunk.text).join(" ");
    assert.ok(item.example.includes(explainedText), `${item.id} must explain its original example`);
    if (catalog.sentences.includes(item)) {
      assert.equal(explainedText, item.example);
      assert.equal(scaffold.chinese, item.translation);
    } else {
      assert.ok(explainedText.split(/[.!?]+/).filter(text => text.trim()).length <= 2);
      assert.ok(item.example.length > explainedText.length, "the full email remains available separately");
    }
    assert.ok(Object.isFrozen(scaffold));
    assert.ok(Object.isFrozen(scaffold.chunks[0]));
  }
  assert.equal(catalog.emails.find(item => item.id === "email-arrange-call").scaffold.pattern, "Are you available ___?");
});

test("new learning store starts empty and never writes practice into primary app state", t => {
  const store = fixture(t);
  store.db.exec("CREATE TABLE app_state(id INTEGER PRIMARY KEY, state TEXT); INSERT INTO app_state VALUES(1,'preserved')");
  const snapshot = store.snapshot();
  assert.equal(snapshot.localOnly, true);
  assert.equal(snapshot.catalog, catalog);
  assert.deepEqual(snapshot.progress, { wordStats: {}, todayCount: 0, totalCount: 0, activeDays: 0 });
  assert.deepEqual(snapshot.drafts, {});
  assert.deepEqual(snapshot.recent, []);
  store.submit(spelling());
  assert.equal(store.db.prepare("SELECT state FROM app_state").get().state, "preserved");
});

test("spelling ignores outside whitespace and case and schedules 1, 3, then 7 days", t => {
  let timestamp = initialTime;
  const store = fixture(t, { now: () => timestamp });
  for (const [index, days] of [1, 3, 7, 7].entries()) {
    const result = store.submit(spelling({ text: "  MoRnInG\n" }));
    assert.equal(result.attempt.correct, true);
    const stats = result.snapshot.progress.wordStats["daily-morning"];
    assert.equal(stats.streak, index + 1);
    assert.equal(stats.correct, index + 1);
    assert.equal(stats.attempts, index + 1);
    assert.equal(stats.wrong, 0);
    assert.equal(stats.lastCorrect, true);
    assert.equal(stats.lastOutcome, "correct");
    assert.equal(stats.nextReviewAt, new Date(timestamp + days * 86400000).toISOString());
    timestamp += 86400000;
  }
  const wrong = store.submit(spelling({ text: "mor ning" }));
  assert.equal(wrong.attempt.correct, false);
  assert.equal(wrong.snapshot.progress.wordStats["daily-morning"].streak, 0);
  assert.equal(wrong.snapshot.progress.wordStats["daily-morning"].wrong, 1);
  assert.equal(wrong.snapshot.progress.wordStats["daily-morning"].lastOutcome, "incorrect");
  assert.equal(wrong.snapshot.progress.wordStats["daily-morning"].nextReviewAt, new Date(timestamp).toISOString());
  assert.equal(store.submit(spelling({ text: "morning!" })).attempt.correct, false);
});

test("spelling accepts full-width letters without accepting internal spaces or missing punctuation", t => {
  const store = fixture(t);
  const input = spelling({ requestId: "full-width-answer", text: "　Ｍｏｒｎｉｎｇ　" });
  const result = store.submit(input);
  assert.equal(result.attempt.correct, true);
  assert.equal(result.attempt.text, input.text, "the exact original input remains in the attempt");
  assert.deepEqual(store.submit(input).attempt, result.attempt);
  assert.throws(() => store.submit({ ...input, text: "morning" }), /其他内容/, "equivalent spelling does not change request identity");
  for (const text of ["mor ning", "mor  ning", "morning!", "morning。", "morning\u200b"]) {
    assert.equal(store.submit(spelling({ text })).attempt.correct, false, text);
  }
});

test("viewing an answer saves an assisted attempt without inflating mastery or postponing review", t => {
  const store = fixture(t);
  store.submit(spelling());
  const result = store.submit(spelling({ revealed: true }));
  assert.equal(result.attempt.correct, true);
  assert.equal(result.attempt.revealed, true);
  assert.deepEqual(result.snapshot.progress.wordStats["daily-morning"], {
    attempts: 2, correct: 1, wrong: 0, streak: 0, lastCorrect: false, lastOutcome: "assisted",
    lastPracticedAt: new Date(initialTime).toISOString(), nextReviewAt: new Date(initialTime).toISOString(),
  });
  const firstAssisted = store.submit(spelling({ exerciseId: "daily-ready", text: "ready", revealed: true }));
  assert.equal(firstAssisted.snapshot.progress.wordStats["daily-ready"].streak, 0);
  assert.equal(firstAssisted.snapshot.progress.wordStats["daily-ready"].correct, 0);
  assert.equal(firstAssisted.snapshot.progress.wordStats["daily-ready"].lastOutcome, "assisted");
  const nextIndependent = store.submit(spelling());
  assert.equal(nextIndependent.snapshot.progress.wordStats["daily-morning"].streak, 1);
  assert.equal(nextIndependent.snapshot.progress.wordStats["daily-morning"].correct, 2);
  assert.equal(nextIndependent.snapshot.progress.wordStats["daily-morning"].lastOutcome, "correct");
  assert.equal(nextIndependent.snapshot.progress.wordStats["daily-morning"].nextReviewAt, new Date(initialTime + 86400000).toISOString());
});

test("a mistake after a hint stays incorrect and independent retry clears the latest mistake", t => {
  let timestamp = initialTime;
  const store = fixture(t, { now: () => timestamp });
  const incorrect = store.submit(spelling({ text: "moring", revealed: true }));
  assert.equal(incorrect.attempt.correct, false);
  assert.deepEqual(incorrect.snapshot.progress.wordStats["daily-morning"], {
    attempts: 1, correct: 0, wrong: 1, streak: 0, lastCorrect: false, lastOutcome: "incorrect",
    lastPracticedAt: new Date(timestamp).toISOString(), nextReviewAt: new Date(timestamp).toISOString(),
  });
  timestamp += 60000;
  const retried = store.submit(spelling({ requestId: "independent-retry" }));
  assert.deepEqual(retried.snapshot.progress.wordStats["daily-morning"], {
    attempts: 2, correct: 1, wrong: 1, streak: 1, lastCorrect: true, lastOutcome: "correct",
    lastPracticedAt: new Date(timestamp).toISOString(), nextReviewAt: new Date(timestamp + 86400000).toISOString(),
  });
  const repeated = store.submit(spelling({ requestId: "independent-retry" }));
  assert.deepEqual(repeated.snapshot.progress.wordStats, retried.snapshot.progress.wordStats);
  assert.equal(repeated.snapshot.progress.totalCount, 2);
});

test("legacy progress recovers assisted versus incorrect results without rewriting history or migrating", t => {
  let timestamp = initialTime;
  const store = fixture(t, { now: () => timestamp });
  store.submit(spelling({ text: "moring" }));
  store.submit(spelling({ revealed: true }));
  store.submit(spelling({ exerciseId: "daily-ready", text: "ready", revealed: true }));
  // Submission order, not the wall clock, determines the latest outcome.
  timestamp -= 60000;
  store.submit(spelling({ exerciseId: "daily-ready", text: "redy" }));
  const before = store.wordStats();
  const legacy = structuredClone(before);
  for (const stats of Object.values(legacy)) delete stats.lastOutcome;
  store.db.prepare("UPDATE qiye_english_progress SET payload=? WHERE id=1").run(store.encrypt(legacy));
  const payload = Buffer.from(store.db.prepare("SELECT payload FROM qiye_english_progress WHERE id=1").get().payload);
  const recovered = new EnglishLearningStore({ db: store.db, safeStorage, now: () => timestamp });
  assert.deepEqual(recovered.wordStats(), before);
  assert.deepEqual(recovered.wordStats(), before);
  assert.equal(recovered.wordStats()["daily-morning"].lastOutcome, "assisted");
  assert.equal(recovered.wordStats()["daily-ready"].lastOutcome, "incorrect");
  assert.deepEqual(Buffer.from(store.db.prepare("SELECT payload FROM qiye_english_progress WHERE id=1").get().payload), payload);
  assert.equal(recovered.snapshot().progress.totalCount, 4);
  assert.equal(store.db.prepare("SELECT version FROM qiye_english_meta WHERE id=1").get().version, 2);
  assert.equal(recovered.migrationBackupPath, undefined);

  const independent = recovered.submit(spelling());
  assert.equal(independent.snapshot.progress.wordStats["daily-morning"].lastOutcome, "correct");
  assert.equal(independent.snapshot.progress.wordStats["daily-morning"].wrong, 1);
  assert.equal(independent.snapshot.progress.wordStats["daily-morning"].correct, 1);
  assert.equal(independent.snapshot.progress.totalCount, 5);
});

test("legacy progress without a saved attempt is preserved without guessing a mistake", t => {
  const store = fixture(t);
  const stats = {
    "daily-morning": { attempts: 2, correct: 0, wrong: 1, streak: 0, lastCorrect: false, lastPracticedAt: new Date(initialTime).toISOString(), nextReviewAt: new Date(initialTime).toISOString() },
    "daily-ready": { attempts: 1, correct: 1, wrong: 0, streak: 1, lastCorrect: true, lastPracticedAt: new Date(initialTime).toISOString(), nextReviewAt: new Date(initialTime + 86400000).toISOString() },
  };
  store.db.prepare("INSERT INTO qiye_english_progress VALUES(1,?)").run(store.encrypt(stats));
  assert.deepEqual(store.wordStats()["daily-morning"], stats["daily-morning"]);
  assert.deepEqual(store.wordStats()["daily-ready"], { ...stats["daily-ready"], lastOutcome: "correct" });
  assert.equal(store.snapshot().progress.totalCount, 0);
});

test("legacy outcome recovery is bounded and does not rescan unchanged history on each read", t => {
  const store = fixture(t);
  store.submit(spelling({ text: "moring" }));
  const legacy = store.wordStats();
  delete legacy["daily-morning"].lastOutcome;
  store.db.prepare("UPDATE qiye_english_progress SET payload=? WHERE id=1").run(store.encrypt(legacy));
  const insert = store.db.prepare("INSERT INTO qiye_english_attempts VALUES(?,?,?,?)");
  const createdAt = new Date(initialTime).toISOString();
  const payload = store.encrypt({ attempt: { kind: "sentence", exerciseId: "sentence-morning", text: "Morning practice.", correct: null, createdAt } });
  store.db.exec("BEGIN IMMEDIATE");
  try {
    for (let index = 0; index < 1001; index++) insert.run(`recent-writing-${index}`, payload, createdAt, "2026-10-22");
    store.db.exec("COMMIT");
  } catch (error) { store.db.exec("ROLLBACK"); throw error; }
  const decrypt = store.decrypt.bind(store);
  let decrypted = 0;
  store.decrypt = bytes => { decrypted++; return decrypt(bytes); };
  assert.deepEqual(store.wordStats(), legacy, "a much older result remains unknown instead of blocking on unbounded history");
  assert.equal(decrypted, 1001, "one progress payload plus at most 1000 saved attempts");
  decrypted = 0;
  assert.deepEqual(store.wordStats(), legacy);
  assert.equal(decrypted, 1, "unchanged legacy progress only reads its own encrypted payload");
  assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM qiye_english_attempts").get().count, 1002);
});

test("sentence and email practice is recorded without inventing a grammar score", t => {
  const store = fixture(t);
  const practice = store.submit(sentence({ text: "I is study morning." }));
  assert.equal(practice.attempt.correct, null);
  const email = store.submit({ requestId: "email-1", kind: "email", exerciseId: "email-request-details", text: "Hi Alex,\nPlease share a screenshot.\nThanks." });
  assert.equal(email.attempt.correct, null);
  assert.equal(email.snapshot.progress.totalCount, 2);
  assert.equal(email.snapshot.progress.todayCount, 2);
  assert.deepEqual(email.snapshot.progress.wordStats, {});
  assert.equal(email.snapshot.recent[0].id, email.attempt.id);
});

test("submission request ids make retries idempotent and reject changed payloads", t => {
  const store = fixture(t), input = spelling({ requestId: "one-request" });
  const first = store.submit(input), second = store.submit({ ...input, revealed: false });
  assert.deepEqual(second.attempt, first.attempt);
  assert.equal(second.snapshot.progress.totalCount, 1);
  assert.equal(second.snapshot.progress.wordStats["daily-morning"].streak, 1);
  assert.throws(() => store.submit({ ...input, text: "Morning" }), /其他内容/);
  assert.throws(() => store.submit({ ...input, revealed: true }), /其他内容/);
  assert.throws(() => store.submit({ ...input, kind: "sentence", exerciseId: "sentence-morning" }), /其他内容/);
  assert.equal(store.snapshot().progress.totalCount, 1);
});

test("snapshot bounds recent history while retaining full history and local-day counts", t => {
  let timestamp = new Date(2026, 9, 22, 23, 59, 0).getTime();
  const store = fixture(t, { now: () => timestamp });
  for (let index = 0; index < 35; index++) store.submit(sentence({ requestId: `earlier-${index}`, text: `Practice ${index}.` }));
  timestamp = new Date(2026, 9, 23, 0, 1, 0).getTime();
  store.submit(sentence({ requestId: "today", text: "Today practice." }));
  const snapshot = store.snapshot();
  assert.equal(snapshot.recent.length, 30);
  assert.equal(snapshot.recent[0].text, "Today practice.");
  assert.equal(snapshot.progress.totalCount, 36);
  assert.equal(snapshot.progress.todayCount, 1);
  assert.equal(snapshot.progress.activeDays, 2);
  assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM qiye_english_attempts").get().count, 36);
});

test("drafts preserve unfinished writing and clearing establishes a revision barrier", t => {
  const store = fixture(t), key = "sentence:sentence-morning";
  const first = store.draft({ key, text: "Unfinished\nwriting ' < >", revision: 0 });
  assert.equal(first.revision, 1);
  assert.deepEqual(store.snapshot().drafts[key], first);
  assert.throws(() => store.draft({ key, text: "late stale edit", revision: 0 }), /变化/);
  assert.equal(store.snapshot().drafts[key].text, first.text);
  const cleared = store.draft({ key, text: "", revision: 1 });
  assert.equal(cleared.revision, 2);
  assert.equal(cleared.text, "");
  assert.throws(() => store.draft({ key, text: "resurrect", revision: 1 }), /变化/);
  store.draft({ key: "email:email-send-attachment", text: "Email draft", revision: 0 });
  assert.equal(Object.keys(store.snapshot().drafts).length, 2);
});

test("practice bodies, progress, and drafts are encrypted and unavailable encryption fails closed", t => {
  const store = fixture(t);
  const body = "private-english-writing-marker-2037";
  store.submit(sentence({ text: body }));
  store.submit(spelling());
  store.draft({ key: "email:email-send-attachment", text: body, revision: 0 });
  for (const table of ["qiye_english_attempts", "qiye_english_progress", "qiye_english_drafts"]) {
    for (const row of store.db.prepare(`SELECT payload FROM ${table}`).all()) {
      const bytes = Buffer.from(row.payload);
      assert.ok(!bytes.includes(Buffer.from(body)));
      assert.ok(!bytes.includes(Buffer.from("daily-morning")));
    }
  }
  const unavailable = fixture(t, { safeStorage: { ...safeStorage, isEncryptionAvailable: () => false } });
  assert.throws(() => unavailable.submit(sentence()), /加密/);
  assert.throws(() => unavailable.submit(spelling()), /加密/);
  assert.throws(() => unavailable.draft({ key: "sentence:sentence-morning", text: "keep in editor", revision: 0 }), /加密/);
  assert.equal(unavailable.snapshot().progress.totalCount, 0);
  assert.deepEqual(unavailable.snapshot().drafts, {});
});

test("encryption failures and database failures cannot leave partially updated mastery", t => {
  let encryptCalls = 0;
  const store = fixture(t, { safeStorage: { ...safeStorage, encryptString(text) { if (++encryptCalls === 2) throw new Error("test-failure"); return safeStorage.encryptString(text); } } });
  assert.throws(() => store.submit(spelling()), /加密存储失败/);
  assert.equal(store.snapshot().progress.totalCount, 0);
  assert.deepEqual(store.snapshot().progress.wordStats, {});
  store.db.exec("CREATE TRIGGER reject_attempt BEFORE INSERT ON qiye_english_attempts BEGIN SELECT RAISE(ABORT,'attempt-failure'); END;");
  assert.throws(() => store.submit(spelling()), /attempt-failure/);
  assert.equal(store.snapshot().progress.totalCount, 0);
  assert.deepEqual(store.snapshot().progress.wordStats, {});
});

test("strict exercise, input, and revision validation rejects forged ids without writes", t => {
  const store = fixture(t);
  for (const patch of [
    { kind: "constructor" }, { kind: "__proto__" }, { kind: "unknown" }, { kind: 1 },
    { exerciseId: "__proto__" }, { exerciseId: "sentence-morning" }, { exerciseId: "../morning" }, { exerciseId: 1 },
    { exerciseId: "x".repeat(101) }, { requestId: "a/b" }, { requestId: 12 }, { requestId: "" }, { requestId: "x".repeat(121) },
    { text: "" }, { text: " \n" }, { text: 123 }, { text: "a".repeat(LIMITS.spelling + 1) }, { revealed: "true" },
  ]) assert.throws(() => store.submit(spelling(patch)), /无效|过长|为空/);
  for (const input of [
    { key: "spelling:daily-morning", text: "morning", revision: 0 },
    { key: "sentence:sentence-morning:extra", text: "x", revision: 0 },
    { key: "sentence:__proto__", text: "x", revision: 0 },
    { key: "email:email-send-attachment", text: "x".repeat(LIMITS.email + 1), revision: 0 },
    ...[-1, 0.5, Number.MAX_SAFE_INTEGER, "0"].map(revision => ({ key: "sentence:sentence-morning", text: "x", revision })),
  ]) assert.throws(() => store.draft(input), /无效|过长|版本/);
  assert.equal(store.snapshot().progress.totalCount, 0);
  assert.deepEqual(store.snapshot().drafts, {});
  assert.throws(() => validateExercise("spelling", "constructor"), /无效/);
});

test("initial migration backs up committed WAL data and restart keeps records and draft versions", t => {
  let db;
  const databasePath = fileFixture(t, () => db?.close());
  db = new DatabaseSync(databasePath);
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE app_state(id INTEGER PRIMARY KEY,state TEXT); INSERT INTO app_state VALUES(1,'preserved-wal-state');");
  let store = new EnglishLearningStore({ db, databasePath, safeStorage, now: () => initialTime });
  assert.ok(store.migrationBackupPath);
  const backup = new DatabaseSync(store.migrationBackupPath, { readOnly: true });
  assert.equal(backup.prepare("SELECT state FROM app_state").get().state, "preserved-wal-state");
  assert.equal(backup.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE name='qiye_english_meta'").get().count, 0);
  backup.close();
  const input = spelling({ requestId: "persistent-request" });
  const saved = store.submit(input);
  store.draft({ key: "sentence:sentence-morning", text: "Persisted across restart.", revision: 0 });
  const files = fs.readdirSync(path.dirname(databasePath)).filter(name => name.includes("pre-english"));
  db.close();
  db = new DatabaseSync(databasePath);
  store = new EnglishLearningStore({ db, databasePath, safeStorage, now: () => initialTime });
  assert.equal(store.migrationBackupPath, undefined);
  assert.deepEqual(fs.readdirSync(path.dirname(databasePath)).filter(name => name.includes("pre-english")), files);
  assert.equal(store.snapshot().drafts["sentence:sentence-morning"].text, "Persisted across restart.");
  assert.equal(store.snapshot().drafts["sentence:sentence-morning"].revision, 1);
  assert.throws(() => store.draft({ key: "sentence:sentence-morning", text: "stale", revision: 0 }), /变化/);
  assert.deepEqual(store.submit(input).attempt, saved.attempt);
  assert.equal(store.snapshot().progress.totalCount, 1);
  assert.equal(db.prepare("SELECT state FROM app_state").get().state, "preserved-wal-state");
});

test("migration failure rolls back the new schema and rejects unsupported future versions", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE qiye_english_progress(id INTEGER PRIMARY KEY,payload BLOB); INSERT INTO qiye_english_progress VALUES(1,x'0102');");
  assert.throws(() => new EnglishLearningStore({ db, safeStorage }), /already exists/);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE name='qiye_english_meta'").get().count, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE name='qiye_english_attempts'").get().count, 0);
  assert.deepEqual(Buffer.from(db.prepare("SELECT payload FROM qiye_english_progress").get().payload), Buffer.from([1, 2]));
  db.exec("DROP TABLE qiye_english_progress; CREATE TABLE qiye_english_meta(id INTEGER PRIMARY KEY,version INTEGER); INSERT INTO qiye_english_meta VALUES(1,99);");
  assert.throws(() => new EnglishLearningStore({ db, safeStorage }), /版本不受支持/);
  assert.equal(db.prepare("SELECT version FROM qiye_english_meta").get().version, 99);
});

test("unreadable encrypted records are reported without resetting or deleting original data", t => {
  const store = fixture(t);
  store.draft({ key: "sentence:sentence-morning", text: "original", revision: 0 });
  const broken = Buffer.from("broken-encrypted-record");
  store.db.prepare("UPDATE qiye_english_drafts SET payload=?").run(broken);
  assert.throws(() => store.snapshot(), /原数据已保留/);
  assert.deepEqual(Buffer.from(store.db.prepare("SELECT payload FROM qiye_english_drafts").get().payload), broken);
  assert.equal(store.db.prepare("SELECT revision FROM qiye_english_drafts").get().revision, 1);
});
