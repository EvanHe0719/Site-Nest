const test = require("node:test");
const assert = require("node:assert/strict");
const { registerEnglishIpc } = require("../../electron/english/ipc.cjs");

function fixture() {
  const handlers = new Map(), calls = [], changes = [], sends = [];
  const snapshot = { catalog: { packs: [] } }, draft = { text: "saved", revision: 2, updatedAt: "today" };
  const state = { trusted: true, destroyed: false, draftError: null, practiceError: null, importError: null, reviewer: null };
  const sender = { id: 101, isDestroyed: () => state.destroyed, send: (...args) => sends.push(args) };
  const event = { sender };
  const store = {
    snapshot: () => snapshot,
    submit(input) { calls.push(["submit", input]); if (state.practiceError) throw state.practiceError; return { attempt: input }; },
    draft(input) { calls.push(["draft", input]); if (state.draftError) throw state.draftError; return draft; },
    getDraft(key) { calls.push(["getDraft", key]); return draft; },
  };
  registerEnglishIpc({
    ipcMain: { handle(channel, callback) { assert.ok(!handlers.has(channel)); handlers.set(channel, callback); } },
    requireTrusted(received) { calls.push(["trusted", received]); if (!state.trusted) throw new Error("untrusted-window"); },
    getStore: () => store,
    getReview: () => ({ run(owner, input) { state.reviewer = owner; calls.push(["review", owner.id, input]); return "review-result"; }, cancel(ownerId, requestId) { calls.push(["cancel", ownerId, requestId]); return requestId === "owned"; } }),
    getAIStatus: () => ({ configured: false }),
    getWindows: () => ({ open(input) { calls.push(["open", input]); return "window"; }, getContext(received) { calls.push(["context", received]); return { kind: "sentence" }; } }),
    imports: {
      choose(id) { calls.push(["choose", id]); return "preview"; },
      confirm(id, input) { calls.push(["confirm", id, input]); if (state.importError) throw state.importError; return { packId: "custom-book" }; },
      template(id) { calls.push(["template", id]); return "template"; },
      sources() { calls.push(["sources"]); return []; },
      openSource(id) { calls.push(["source", id]); return "opened"; },
    },
    notifyChanged: value => changes.push(value), openMainSettings() { calls.push(["settings"]); return "settings"; },
  });
  const run = (channel, input) => handlers.get(channel)(event, input);
  return { handlers, calls, changes, sends, state, event, snapshot, draft, run };
}

test("every English IPC checks the trusted sender before invoking its action", () => {
  const { handlers, state, calls, event } = fixture();
  assert.equal(handlers.size, 15);
  state.trusted = false;
  for (const [channel, handler] of handlers) {
    const before = calls.length;
    assert.throws(() => handler(event, { key: "sentence:test" }), /untrusted-window/, channel);
    assert.equal(calls.length, before + 1, channel);
    assert.deepEqual(calls.at(-1), ["trusted", event]);
  }
});

test("practice, successful draft and catalog import emit compact change notifications only after success", () => {
  const { run, changes, state } = fixture();
  assert.deepEqual(run("english:practice", { id: "practice" }), { attempt: { id: "practice" } });
  run("english:draft", { key: "sentence:test", text: "words", revision: 1 });
  run("english:import-confirm", { token: "preview", name: "Book" });
  assert.deepEqual(changes, [{ type: "practice" }, { type: "draft", key: "sentence:test", ownerId: 101 }, { type: "catalog" }]);
  state.practiceError = new Error("practice-failed");
  state.importError = new Error("import-failed");
  state.draftError = new Error("draft-failed");
  assert.throws(() => run("english:practice", {}), /practice-failed/);
  assert.throws(() => run("english:import-confirm", {}), /import-failed/);
  assert.throws(() => run("english:draft", {}), /draft-failed/);
  assert.equal(changes.length, 3);
});

test("draft conflicts return the saved revision without overwriting or broadcasting", () => {
  const { state, run, draft, changes, calls } = fixture();
  state.draftError = Object.assign(new Error("changed elsewhere"), { code: "ENGLISH_DRAFT_CONFLICT" });
  const input = { key: "sentence:example", text: "my unsaved input", revision: 0 };
  assert.deepEqual(run("english:draft", input), { conflict: true, current: draft });
  assert.equal(changes.length, 0);
  assert.deepEqual(calls.at(-1), ["getDraft", input.key]);
  assert.deepEqual(run("english:draft-get", input.key), draft);
});

test("AI review progress and cancellation are bound to the requesting window", () => {
  const { run, state, sends, calls } = fixture();
  assert.equal(run("english:review", { requestId: "owned", text: "My sentence" }), "review-result");
  assert.equal(state.reviewer.id, 101);
  state.reviewer.send({ stage: "streaming", text: "feedback" });
  assert.deepEqual(sends, [["english:review-progress", { stage: "streaming", text: "feedback" }]]);
  state.destroyed = true;
  state.reviewer.send({ stage: "complete" });
  assert.equal(sends.length, 1);
  assert.deepEqual(run("english:cancel", "owned"), { cancelled: true });
  assert.deepEqual(calls.at(-1), ["cancel", 101, "owned"]);
  assert.deepEqual(run("english:cancel", "someone-else"), { cancelled: false });
});

test("snapshot, import, source and study window handlers pass only their intended arguments", () => {
  const { run, calls, snapshot, event } = fixture();
  assert.equal(run("english:snapshot"), snapshot);
  assert.deepEqual(run("english:ai-status"), { configured: false });
  assert.equal(run("english:import-choose", { ownerId: 999 }), "preview");
  assert.deepEqual(calls.at(-1), ["choose", 101]);
  assert.equal(run("english:import-template", { ownerId: 999 }), "template");
  assert.deepEqual(calls.at(-1), ["template", 101]);
  assert.deepEqual(run("english:import-sources"), []);
  assert.equal(run("english:open-source", "nce-one-csv"), "opened");
  assert.deepEqual(calls.at(-1), ["source", "nce-one-csv"]);
  assert.equal(run("english:window-open", { kind: "sentence" }), "window");
  assert.deepEqual(calls.at(-1), ["open", { kind: "sentence" }]);
  assert.deepEqual(run("english:window-context"), { kind: "sentence" });
  assert.deepEqual(calls.at(-1), ["context", event]);
  assert.equal(run("english:main-settings"), "settings");
});
