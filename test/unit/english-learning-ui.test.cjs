const test = require("node:test");
const assert = require("node:assert/strict");
const { createEnglishDrafts, filterEnglishWords, searchEnglishWords, spellingDifference, spellingHint, englishReviewContextState } = require("../../renderer/english-learning.js");
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
function environment(saved = {}) {
  const records = structuredClone(saved), writes = [];
  let failing = false, hold = null;
  const api = { async saveEnglishDraft(input) {
    writes.push({ ...input });
    if (hold) { const pending = hold; hold = null; await pending.promise; }
    if (failing) throw new Error("isolated persistence failure");
    assert.equal(input.revision, records[input.key]?.revision || 0);
    records[input.key] = { text: input.text, revision: input.revision + 1, updatedAt: new Date().toISOString() };
    return { ...records[input.key] };
  } };
  const drafts = createEnglishDrafts({ api, delay: 100000 }); drafts.seed(saved);
  return { drafts, records, writes, fail: value => { failing = value; }, hold: value => { hold = value; } };
}

test("English writing drafts restore by exercise and retain local edits on refreshed snapshots", async () => {
  const env = environment({ "sentence:confirm": { text: "Please confirm.", revision: 2 } });
  assert.equal(env.drafts.get("sentence:confirm").text, "Please confirm.");
  env.drafts.set("sentence:confirm", "Please confirm the date.");
  env.drafts.seed({ "sentence:confirm": { text: "Old server snapshot", revision: 1 } });
  assert.equal(env.drafts.get("sentence:confirm").text, "Please confirm the date.");
  assert.equal(await env.drafts.flushAll(), true);
  assert.equal(env.records["sentence:confirm"].revision, 3);
  assert.equal(env.records["sentence:confirm"].text, "Please confirm the date.");
});

test("English draft flush drains edits typed while the first save is pending", async () => {
  const env = environment(), pending = deferred();
  env.drafts.set("email:request", "Hi Alex,"); env.hold(pending);
  const leaving = env.drafts.flushAll(); await new Promise(done => setImmediate(done));
  env.drafts.set("email:request", "Hi Alex,\nPlease send the attachment.");
  pending.resolve(); assert.equal(await leaving, true);
  assert.equal(env.records["email:request"].text, "Hi Alex,\nPlease send the attachment.");
  assert.deepEqual(env.writes.map(item => item.revision), [0, 1]);
});

test("English draft failures retain typed text and block successful flush until retry", async () => {
  const env = environment(); env.fail(true);
  env.drafts.set("sentence:update", "I will send an update.");
  assert.equal(await env.drafts.flushAll(), false);
  const entry = env.drafts.get("sentence:update");
  assert.equal(entry.text, "I will send an update.");
  assert.match(entry.error, /保存失败/); assert.equal(entry.revision, 0);
  env.fail(false); await env.drafts.flush("sentence:update");
  assert.equal(entry.error, ""); assert.equal(await env.drafts.flushAll(), true);
  assert.equal(env.records["sentence:update"].text, "I will send an update.");
});

test("English draft exercises stay isolated and an explicit empty draft survives restart", async () => {
  const env = environment({ "sentence:a": { text: "Previous sentence.", revision: 4 } });
  env.drafts.set("sentence:a", ""); env.drafts.set("email:a", "Dear Alex,");
  assert.equal(await env.drafts.flushAll(), true);
  const reopened = environment(env.records);
  assert.equal(reopened.drafts.get("sentence:a").text, "");
  assert.equal(reopened.drafts.get("email:a").text, "Dear Alex,");
  assert.equal(reopened.drafts.get("sentence:other").text, "");
});

test("English unchanged draft flush does not add revisions or writes", async () => {
  const env = environment({ "email:follow-up": { text: "Any updates?", revision: 2 } });
  env.drafts.set("email:follow-up", "Any updates?");
  assert.equal(await env.drafts.flushAll(), true);
  assert.equal(env.writes.length, 0);
});

function sharedDraftEnvironment() {
  const records = { "sentence:confirm": { text: "Please confirm.", revision: 1 } }, writes = [];
  let raceOnSave = false;
  const api = {
    async getEnglishDraft(key) { return structuredClone(records[key] || { text: "", revision: 0 }); },
    async saveEnglishDraft(input) {
      writes.push({ ...input });
      if (raceOnSave) { records[input.key] = { text: "A newer remote sentence.", revision: records[input.key].revision + 1 }; raceOnSave = false; }
      if (input.revision !== (records[input.key]?.revision || 0)) return { conflict: true, current: structuredClone(records[input.key]) };
      records[input.key] = { text: input.text, revision: input.revision + 1 };
      return structuredClone(records[input.key]);
    },
  };
  const drafts = createEnglishDrafts({ api, delay: 100000 }); drafts.seed(records);
  return { drafts, records, writes, race() { raceOnSave = true; } };
}

test("English shared draft conflicts preserve local input and block automatic retry and close", async () => {
  const env = sharedDraftEnvironment(), key = "sentence:confirm";
  env.drafts.set(key, "My local sentence."); env.records[key] = { text: "Other window sentence.", revision: 2 };
  assert.equal(await env.drafts.flushAll(), false);
  assert.equal(env.drafts.get(key).text, "My local sentence.");
  assert.deepEqual(env.drafts.get(key).conflict, { text: "Other window sentence.", revision: 2 });
  env.drafts.set(key, "My revised local sentence.");
  assert.equal(await env.drafts.flushAll(), false);
  assert.equal(env.writes.length, 1, "An unresolved conflict must not keep retrying old revisions");
  assert.equal(env.records[key].text, "Other window sentence.");
});

test("English explicit remote recovery reads the newest saved version without writing", async () => {
  const env = sharedDraftEnvironment(), key = "sentence:confirm";
  env.drafts.set(key, "My local sentence."); env.records[key] = { text: "Remote version two.", revision: 2 };
  assert.equal(await env.drafts.flushAll(), false);
  env.records[key] = { text: "Remote version three.", revision: 3 };
  await env.drafts.resolve(key, "remote");
  assert.equal(env.drafts.get(key).text, "Remote version three.");
  assert.equal(env.drafts.get(key).revision, 3);
  assert.equal(env.drafts.get(key).conflict, null);
  assert.equal(env.writes.length, 1);
  assert.equal(await env.drafts.flushAll(), true);
});

test("English explicit local recovery uses a fresh revision and still rejects a racing window", async () => {
  const env = sharedDraftEnvironment(), key = "sentence:confirm";
  env.drafts.set(key, "Keep my local version."); env.records[key] = { text: "Remote version two.", revision: 2 };
  assert.equal(await env.drafts.flushAll(), false);
  env.race();
  await assert.rejects(env.drafts.resolve(key, "local"), /另一窗口/);
  assert.equal(env.drafts.get(key).text, "Keep my local version.");
  assert.equal(env.records[key].text, "A newer remote sentence.");
  assert.equal(env.drafts.get(key).conflict.revision, 3);
  await env.drafts.resolve(key, "local");
  assert.equal(env.records[key].text, "Keep my local version.");
  assert.equal(env.records[key].revision, 4);
  assert.deepEqual(env.writes.map(write => write.revision), [1, 2, 3]);
  assert.equal(await env.drafts.flushAll(), true);
});

test("English draft broadcasts update clean entries but preserve in-flight and dirty editors", async () => {
  const env = environment({ "sentence:confirm": { text: "Please confirm.", revision: 1 } });
  env.drafts.seed({ "sentence:confirm": { text: "Please confirm the date.", revision: 2 } });
  assert.equal(env.drafts.get("sentence:confirm").text, "Please confirm the date.");
  env.records["sentence:confirm"] = { text: "Please confirm the date.", revision: 2 };
  env.drafts.set("sentence:confirm", "A local change.");
  const pending = deferred(); env.hold(pending);
  const saved = env.drafts.flushAll(); await new Promise(done => setImmediate(done));
  env.drafts.seed({ "sentence:confirm": { text: "A local change.", revision: 3 } });
  assert.equal(env.drafts.get("sentence:confirm").revision, 2, "Own broadcast cannot advance the revision while IPC is pending");
  env.drafts.set("sentence:confirm", "An edit while saving.");
  env.drafts.seed({ "sentence:confirm": { text: "Other text.", revision: 4 } });
  assert.equal(env.drafts.get("sentence:confirm").text, "An edit while saving.");
  pending.resolve(); assert.equal(await saved, true);
  assert.equal(env.records["sentence:confirm"].text, "An edit while saving.");
});

test("English review filters combine the selected pack with mistakes and due dates", () => {
  const words = [{ id: "a", packId: "daily" }, { id: "b", packId: "work" }, { id: "c", packId: "work" }, { id: "d", packId: "work" }];
  const now = Date.parse("2026-10-22T08:00:00Z");
  const stats = {
    a: { attempts: 1, lastCorrect: false, nextReviewAt: "2026-10-21T08:00:00Z" },
    b: { attempts: 2, lastCorrect: true, nextReviewAt: "2026-10-23T08:00:00Z" },
    c: { attempts: 3, lastCorrect: false, lastOutcome: "incorrect", nextReviewAt: "2026-10-22T08:00:00Z" },
  };
  assert.deepEqual(filterEnglishWords(words, stats, "all", "due", now).map(item => item.id), ["a", "c"]);
  assert.deepEqual(filterEnglishWords(words, stats, "work", "due", now).map(item => item.id), ["c"]);
  assert.deepEqual(filterEnglishWords(words, stats, "work", "wrong", now).map(item => item.id), ["c"]);
  assert.equal(filterEnglishWords(words, stats, "work", "all", now).length, 3);
});

test("English review separates actual errors, assisted answers, legacy unknowns and unpracticed words", () => {
  const words = ["incorrect", "assisted", "legacy", "correct", "new"].map(id => ({ id, packId: "daily" }));
  const stats = {
    incorrect: { attempts: 1, lastCorrect: false, lastOutcome: "incorrect" },
    assisted: { attempts: 1, lastCorrect: false, lastOutcome: "assisted" },
    legacy: { attempts: 1, lastCorrect: false },
    correct: { attempts: 1, lastCorrect: true, lastOutcome: "correct" },
  };
  assert.deepEqual(filterEnglishWords(words, stats, "all", "wrong").map(word => word.id), ["incorrect"]);
  assert.deepEqual(filterEnglishWords(words, stats, "all", "review").map(word => word.id), ["incorrect", "assisted", "legacy"]);
  assert.deepEqual(filterEnglishWords(words, stats, "all", "new").map(word => word.id), ["new"]);
});

test("English word search supports Chinese, normalized English, page bounds and limits rendered results", () => {
  const words = Array.from({ length: 5000 }, (_, i) => ({ id: String(i), word: `example ${i}`, meaning: `第${i}个例子` }));
  assert.equal(searchEnglishWords(words, "").words.length, 20);
  assert.equal(searchEnglishWords(words, "", 20).words[0].id, "20");
  assert.equal(searchEnglishWords(words, "", 9000).offset, 4980);
  assert.deepEqual(searchEnglishWords(words, " ＥＸＡＭＰＬＥ 4999 ").words, [words[4999]]);
  assert.deepEqual(searchEnglishWords(words, "第23个").words, [words[23]]);
  assert.deepEqual(searchEnglishWords(words, "不存在", 200), { words: [], total: 0, offset: 0 });
});

test("English spelling comparison distinguishes missing, extra and replaced letters without shifting a correct suffix", () => {
  for (const [actual, expected, change] of [["mornng", "morning", "missing"], ["morninng", "morning", "extra"], ["marning", "morning", "replace"], ["thankyou", "thank you", "missing"]]) {
    const edits = spellingDifference(actual, expected);
    assert.equal(edits.map(item => item.actual).join(""), actual);
    assert.equal(edits.map(item => item.expected).join(""), expected);
    assert.equal(edits.filter(item => item.type !== "equal").length, 1);
    assert.equal(edits.find(item => item.type !== "equal").type, change);
  }
  assert.ok(spellingDifference(" ＤＯＮ’T ", "don't").every(item => item.type === "equal"));
  assert.equal(spellingDifference("a".repeat(10000), "b".repeat(10000)).length, 100);
});

test("English first-letter hints retain phrase separators and count letters only", () => {
  assert.equal(spellingHint("thank you"), "t____ ___ · 8 个字母（空格保留）");
  assert.equal(spellingHint("don't"), "d__'_ · 4 个字母");
  assert.equal(spellingHint("follow-up"), "f_____-__ · 8 个字母");
});

test("English feedback remains bound to its exercise and exact submitted wording after edits and restoration", () => {
  const reviewed = Object.freeze({ kind: "sentence", exerciseId: "confirm", text: "Please confirm the date." });
  assert.equal(englishReviewContextState(null, reviewed), "none");
  assert.equal(englishReviewContextState(reviewed, reviewed), "current");
  assert.equal(englishReviewContextState(reviewed, { ...reviewed, text: "  Please confirm the date.\n" }), "current", "Outer whitespace was not sent to the provider");
  for (const text of ["", "Please confirm the dates.", "please confirm the date.", "Please  confirm the date."]) {
    assert.equal(englishReviewContextState(reviewed, { ...reviewed, text }), "outdated", "Grammar, case and internal spacing changes must invalidate feedback");
  }
  assert.equal(englishReviewContextState(reviewed, { ...reviewed, kind: "email" }), "outdated");
  assert.equal(englishReviewContextState(reviewed, { ...reviewed, exerciseId: "different" }), "outdated");
  assert.equal(englishReviewContextState(reviewed, { ...reviewed, text: reviewed.text }), "current", "Undoing the edit restores the original feedback without another request");
  assert.equal(reviewed.text, "Please confirm the date.", "Checking current edits never replaces the submitted context");
});
