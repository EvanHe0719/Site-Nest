const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { EnglishLearningStore } = require("../../electron/english/learning-store.cjs");

const encryptionKey = crypto.randomBytes(32);
const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString(text) {
    const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey, iv);
    const bytes = Buffer.concat([cipher.update(text), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), bytes]);
  },
  decryptString(bytes) {
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString();
  },
};
function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  return new EnglishLearningStore({ db, safeStorage });
}
const word = (term = "apple", meaning = "苹果") => ({ word: term, meaning });
const imported = (store, name = "基础词书", words = [word()], requestId = crypto.randomUUID()) => store.importWordbook({ name, words, requestId });

test("imported books extend spelling without changing built-in sentence or email lessons", t => {
  const store = fixture(t), result = imported(store);
  assert.equal(result.added, 1);
  assert.equal(result.duplicates, 0);
  assert.match(result.packId, /^custom-/);
  assert.equal(result.snapshot.catalog.packs.length, 4);
  const pack = result.snapshot.catalog.packs.find(item => item.id === result.packId);
  assert.equal(pack.imported, true);
  assert.equal(pack.wordCount, 1);
  const exercise = result.snapshot.catalog.words.find(item => item.packId === result.packId);
  assert.equal(exercise.example, "");
  assert.equal(exercise.translation, "");
  assert.equal(store.validateExercise("spelling", exercise.id).meaning, "苹果");
  assert.equal(store.submit({ requestId: "practice-imported", kind: "spelling", exerciseId: exercise.id, text: "apple" }).attempt.correct, true);
  assert.equal(result.snapshot.catalog.sentences.length, 12);
  assert.equal(result.snapshot.catalog.emails.length, 4);
  assert.throws(() => store.validateExercise("sentence", exercise.id), /无效/);
  assert.throws(() => store.validateExercise("spelling", exercise.id.replace(/.$/, exercise.id.endsWith("0") ? "1" : "0")), /无效/);
});

test("imported contractions accept equivalent apostrophes but retain spelling and word boundaries", t => {
  const store = fixture(t), result = imported(store, "缩写与短语", [word("don't", "不要"), word("check in", "登记")]);
  const exercises = result.snapshot.catalog.words.filter(item => item.packId === result.packId);
  const contraction = exercises.find(item => item.word === "don't");
  const phrase = exercises.find(item => item.word === "check in");
  const submit = (exerciseId, text) => store.submit({ requestId: crypto.randomUUID(), kind: "spelling", exerciseId, text }).attempt;
  for (const text of ["don’t", "don‘t", "ＤＯＮ＇Ｔ", " don't "]) assert.equal(submit(contraction.id, text).correct, true, text);
  for (const text of ["dont", "don t", "don't!", "don` t"]) assert.equal(submit(contraction.id, text).correct, false, text);
  assert.equal(submit(phrase.id, "CHECK IN").correct, true);
  for (const text of ["check  in", "check\tin", "checkin", "check-in"]) assert.equal(submit(phrase.id, text).correct, false, text);
});

test("same-name reimports append without replacing meanings, stable ids or progress", t => {
  const store = fixture(t), first = imported(store, " My book ", [word("Apple")]);
  const exercise = first.snapshot.catalog.words.find(item => item.packId === first.packId);
  const practiced = store.submit({ requestId: "first-practice", kind: "spelling", exerciseId: exercise.id, text: "apple" });
  const second = imported(store, "my book", [word("apple", "不要覆盖"), word("book", "书"), word("BOOK", "不覆盖书")]);
  assert.equal(second.packId, first.packId);
  assert.equal(second.added, 1);
  assert.equal(second.duplicates, 2);
  const retained = second.snapshot.catalog.words.find(item => item.id === exercise.id);
  assert.equal(retained.meaning, "苹果");
  assert.deepEqual(second.snapshot.progress.wordStats[exercise.id], practiced.snapshot.progress.wordStats[exercise.id]);
  const third = imported(store, "另一册", [word("apple")]);
  assert.notEqual(third.packId, first.packId);
  assert.equal(third.added, 1);
  assert.equal(store.snapshot().catalog.packs.length, 5);
});

test("import request retry is idempotent and cannot replay changed content", t => {
  const store = fixture(t);
  const first = imported(store, "Request book", [word()], "import-request");
  const second = imported(store, "Request book", [word()], "import-request");
  assert.equal(second.packId, first.packId);
  assert.equal(second.added, 1);
  assert.equal(second.snapshot.catalog.words.length, 37);
  assert.throws(() => imported(store, "Request book", [word("book", "书")], "import-request"), /其他内容/);
  assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM qiye_english_imports").get().count, 1);
});

test("wordbook text and import records are encrypted, failed writes leave no partial books", t => {
  const store = fixture(t);
  imported(store, "private-book-marker", [word("private", "private-definition-marker")]);
  for (const table of ["qiye_english_wordbooks", "qiye_english_imports"]) {
    for (const row of store.db.prepare(`SELECT payload FROM ${table}`).all()) {
      const bytes = Buffer.from(row.payload);
      assert.ok(!bytes.includes(Buffer.from("private-book-marker")));
      assert.ok(!bytes.includes(Buffer.from("private-definition-marker")));
    }
  }
  store.db.exec("CREATE TRIGGER reject_english_import BEFORE INSERT ON qiye_english_imports BEGIN SELECT RAISE(ABORT,'import-failed'); END;");
  assert.throws(() => imported(store, "rollback", [word("rollback", "回滚")]), /import-failed/);
  assert.equal(store.snapshot().catalog.packs.length, 4);
  store.db.exec("DROP TRIGGER reject_english_import");
  store.safeStorage = { ...safeStorage, isEncryptionAvailable: () => false };
  assert.throws(() => imported(store, "unavailable"), /加密/);
  assert.equal(store.snapshot().catalog.packs.length, 4);
});

test("version-one migration backs up complete WAL state and preserves all learning records", t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-wordbook-migration-"));
  const databasePath = path.join(directory, "state.db");
  let db = new DatabaseSync(databasePath);
  t.after(() => {
    db.close();
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("qiye-wordbook-migration-"));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  db.exec("PRAGMA journal_mode=WAL");
  let store = new EnglishLearningStore({ db, databasePath, safeStorage });
  store.submit({ requestId: "old-practice", kind: "spelling", exerciseId: "daily-morning", text: "morning" });
  store.draft({ key: "sentence:sentence-morning", revision: 0, text: "old draft preserved" });
  const before = store.snapshot();
  db.exec("DROP TABLE qiye_english_wordbooks; DROP TABLE qiye_english_imports; UPDATE qiye_english_meta SET version=1");
  store = new EnglishLearningStore({ db, databasePath, safeStorage });
  assert.ok(store.migrationBackupPath);
  const backup = new DatabaseSync(store.migrationBackupPath, { readOnly: true });
  assert.equal(backup.prepare("SELECT version FROM qiye_english_meta").get().version, 1);
  assert.equal(backup.prepare("SELECT COUNT(*) AS count FROM qiye_english_attempts").get().count, 1);
  assert.equal(backup.prepare("SELECT revision FROM qiye_english_drafts").get().revision, 1);
  assert.equal(backup.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE name='qiye_english_wordbooks'").get().count, 0);
  backup.close();
  assert.deepEqual(store.snapshot(), before);
  imported(store);
  db.close();
  db = new DatabaseSync(databasePath);
  store = new EnglishLearningStore({ db, databasePath, safeStorage });
  assert.equal(store.migrationBackupPath, undefined);
  assert.equal(store.snapshot().catalog.packs.length, 4);
  assert.equal(store.snapshot().progress.totalCount, 1);
  assert.equal(db.prepare("SELECT version FROM qiye_english_meta").get().version, 2);
});

test("failed version-one migration leaves version and original tables unchanged", t => {
  const store = fixture(t);
  store.db.exec("UPDATE qiye_english_meta SET version=1");
  assert.throws(() => new EnglishLearningStore({ db: store.db, safeStorage }), /already exists/);
  assert.equal(store.db.prepare("SELECT version FROM qiye_english_meta").get().version, 1);
  assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM qiye_english_wordbooks").get().count, 0);
});

test("draft conflicts preserve both editor intent and saved text for explicit reload", t => {
  const store = fixture(t), key = "sentence:sentence-morning";
  assert.deepEqual(store.getDraft(key), { text: "", revision: 0, updatedAt: null });
  const saved = store.draft({ key, text: "other window saved this", revision: 0 });
  assert.throws(() => store.draft({ key, text: "my unsaved draft", revision: 0 }), error => error.code === "ENGLISH_DRAFT_CONFLICT");
  assert.deepEqual(store.getDraft(key), saved);
  assert.throws(() => store.getDraft("__proto__"), /无效/);
  assert.throws(() => store.getDraft("spelling:daily-morning"), /无效/);
});

test("unreadable or malformed wordbooks fail without resetting original encrypted payload", t => {
  const store = fixture(t), { packId } = imported(store);
  const broken = Buffer.from("broken wordbook");
  store.db.prepare("UPDATE qiye_english_wordbooks SET payload=? WHERE pack_id=?").run(broken, packId);
  assert.throws(() => store.snapshot(), /原数据已保留/);
  assert.throws(() => imported(store), /原数据已保留/);
  assert.deepEqual(Buffer.from(store.db.prepare("SELECT payload FROM qiye_english_wordbooks").get().payload), broken);
  store.db.prepare("UPDATE qiye_english_wordbooks SET payload=? WHERE pack_id=?").run(safeStorage.encryptString('{"name":"broken","words":[{}]}'), packId);
  assert.throws(() => store.snapshot(), /原数据已保留/);
});

test("book, per-book and total-word limits are enforced without partial inserts", t => {
  const store = fixture(t);
  assert.throws(() => imported(store, "bad", Array.from({ length: 5001 }, () => word())), /5000/);
  assert.throws(() => imported(store, "bad", []), /5000/);
  assert.throws(() => imported(store, "<script>"), /名称/);
  assert.throws(() => imported(store, "safe", [word("__proto__")]), /字母/);
  for (let index = 0; index < 30; index++) imported(store, `书册 ${index}`);
  assert.throws(() => imported(store, "第31册"), /30/);
  assert.equal(imported(store, "书册 0", [word("book", "书")]).added, 1);
  assert.equal(store.snapshot().catalog.packs.length, 33);
  const large = fixture(t);
  const terms = Array.from({ length: 5000 }, (_, index) => word(`word${String.fromCharCode(97 + Math.floor(index / 676), 97 + Math.floor(index / 26) % 26, 97 + index % 26)}`, "词汇"));
  for (let index = 0; index < 10; index++) imported(large, `大型词书 ${index}`, terms);
  assert.throws(() => imported(large, "大型词书 0", [word("extra", "额外")]), /同一本词书/);
  assert.throws(() => imported(large, "总量超限", [word("extra", "额外")]), /50000/);
  assert.equal(large.snapshot().catalog.words.length, 50036);
});
