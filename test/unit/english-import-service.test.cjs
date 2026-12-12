const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { createEnglishImportService, SOURCES, TEMPLATE } = require("../../electron/english/import-service.cjs");
const { EnglishLearningStore } = require("../../electron/english/learning-store.cjs");
const { parseWordbook, IMPORT_LIMITS } = require("../../electron/english/wordbook-import.cjs");

const encryptionKey = crypto.randomBytes(32);
const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString(text) {
    const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey, iv);
    const data = Buffer.concat([cipher.update(text), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]);
  },
  decryptString(data) {
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey, data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString();
  },
};
async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-english-import-service-"));
  const db = new DatabaseSync(":memory:");
  t.after(async () => {
    db.close();
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("qiye-english-import-service-"));
    await fs.rm(directory, { recursive: true, force: true });
  });
  const store = new EnglishLearningStore({ db, safeStorage });
  const file = path.join(directory, "sample.csv");
  await fs.writeFile(file, "word,meaning\napple,苹果\nApple,不同释义\nbook,书\nbroken,\n", "utf8");
  const state = { time: 1000, openResult: { canceled: false, filePaths: [file] }, saveResult: { canceled: true }, openCalls: [], saveCalls: [], external: [] };
  const windows = new Map([[101, { owner: 101 }], [202, { owner: 202 }]]);
  const dialog = {
    async showOpenDialog(...args) { state.openCalls.push(args); return typeof state.openResult === "function" ? state.openResult() : state.openResult; },
    async showSaveDialog(...args) { state.saveCalls.push(args); return state.saveResult; },
  };
  const service = createEnglishImportService({ dialog, getStore: () => store, ownerWindow: id => windows.get(id),
    shell: { async openExternal(url) { state.external.push(url); } }, now: () => state.time });
  return { directory, file, store, state, windows, service };
}

test("file preview parses only user-selected data and confirmation is owner-bound and idempotent", async t => {
  const { service, state, store, windows } = await fixture(t);
  const preview = await service.choose(101);
  assert.equal(preview.words.length, 2);
  assert.equal(preview.invalidCount, 1);
  assert.equal(preview.duplicateCount, 1);
  assert.equal(store.snapshot().catalog.packs.length, 3, "selection alone must not commit");
  assert.equal(state.openCalls[0][0], windows.get(101));
  assert.deepEqual(state.openCalls[0][1].filters[0].extensions, ["csv", "tsv", "txt", "json"]);
  assert.throws(() => service.confirm(202, { token: preview.token, name: "foreign" }), /过期/);
  const first = service.confirm(101, { token: preview.token, name: "My book", words: [{ word: "forged", meaning: "不应读取 renderer 的词条" }] });
  assert.equal(first.added, 2);
  assert.equal(first.snapshot.catalog.words.filter(item => item.packId === first.packId).some(item => item.word === "forged"), false);
  const retry = service.confirm(101, { token: preview.token, name: "My book" });
  assert.equal(retry.packId, first.packId);
  assert.equal(retry.added, 2);
  assert.equal(retry.snapshot.catalog.words.length, 38);
  assert.throws(() => service.confirm(101, { token: preview.token, name: "Changed name" }), /其他内容/);
  assert.equal(store.snapshot().catalog.packs.length, 4);
});

test("preview tokens expire, are replaced on next successful selection and clear with their owner", async t => {
  const { service, state, store } = await fixture(t);
  const expired = await service.choose(101);
  state.time += 30 * 60 * 1000 + 1;
  assert.throws(() => service.confirm(101, { token: expired.token, name: "Expired" }), /过期/);
  const old = await service.choose(101), current = await service.choose(101);
  assert.notEqual(current.token, old.token);
  assert.throws(() => service.confirm(101, { token: old.token, name: "Old" }), /过期/);
  const fresh = await service.choose(101);
  service.clearOwner(101);
  assert.throws(() => service.confirm(101, { token: fresh.token, name: "Closed" }), /过期/);
  assert.equal(store.snapshot().catalog.packs.length, 3);
});

test("cancelled selection, missing owner and duplicate chooser do not write data", async t => {
  const { service, state, store, windows } = await fixture(t);
  state.openResult = { canceled: true, filePaths: [] };
  assert.deepEqual(await service.choose(101), { cancelled: true });
  let resolve;
  state.openResult = () => new Promise(done => { resolve = done; });
  const selecting = service.choose(101);
  await assert.rejects(service.choose(101), /已经打开/);
  windows.delete(101);
  resolve({ canceled: false, filePaths: [path.join(os.tmpdir(), "must-not-read-this.csv")] });
  assert.deepEqual(await selecting, { cancelled: true });
  assert.equal(store.snapshot().catalog.packs.length, 3);
  state.openResult = { canceled: true };
  assert.deepEqual(await service.choose(101), { cancelled: true }, "chooser lock is released after cancellation");
});

test("file size and extension limits reject oversized or unsupported files before commit", async t => {
  const { service, state, file, directory, store } = await fixture(t);
  await fs.writeFile(file, Buffer.alloc(IMPORT_LIMITS.bytes + 1));
  await assert.rejects(service.choose(101), /2 MB/);
  const exact = Buffer.alloc(IMPORT_LIMITS.bytes, 0x20);
  Buffer.from("word,meaning\napple,苹果\n").copy(exact);
  await fs.writeFile(file, exact);
  assert.equal((await service.choose(101)).words.length, 1, "exactly 2 MB remains supported");
  state.openResult = { canceled: false, filePaths: [path.join(directory, "sheet.xlsx")] };
  await assert.rejects(service.choose(101), /CSV.*UTF-8/);
  state.openResult = { canceled: false, filePaths: [path.join(directory, "missing.csv")] };
  await assert.rejects(service.choose(101), /ENOENT/);
  assert.equal(store.snapshot().catalog.packs.length, 3);
});

test("template writes a UTF-8 BOM CSV only after an explicit save selection", async t => {
  const { service, state, directory, windows } = await fixture(t);
  assert.deepEqual(await service.template(101), { cancelled: true });
  const destination = path.join(directory, "template.csv");
  assert.equal((await fs.readdir(directory)).length, 1);
  state.saveResult = { canceled: false, filePath: destination };
  assert.deepEqual(await service.template(101), { saved: true });
  assert.equal(state.saveCalls[1][0], windows.get(101));
  const bytes = await fs.readFile(destination);
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(bytes.toString(), TEMPLATE);
  const preview = parseWordbook(bytes, { filename: destination });
  assert.equal(preview.invalidCount, 0);
  assert.equal(preview.words.length, 2);
});

test("download sources open only an existing allowlisted id and cannot be mutated through the list", async t => {
  const { service, state } = await fixture(t);
  const sources = service.sources();
  assert.equal(sources.length, 3);
  const expected = sources[0].url;
  sources[0].url = "https://attacker.invalid/";
  sources.push({ id: "forged", url: "file:///C:/secret" });
  assert.deepEqual(await service.openSource(SOURCES[0].id), { opened: true });
  assert.equal(state.external[0], expected);
  for (const id of ["forged", "https://example.org", "file:///C:/secret", "__proto__", { id: SOURCES[0].id }]) {
    await assert.rejects(service.openSource(id), /来源不可用/);
  }
  assert.equal(state.external.length, 1);
  assert.equal(service.sources()[0].url, expected);
});
