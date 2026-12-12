const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { EnglishReviewService } = require("../../electron/english/review-service.cjs");

const source = fs.readFileSync(path.join(__dirname, "../../renderer/english-learning.js"), "utf8");
const startReviewSource = source.slice(source.indexOf("  async function startReview("), source.indexOf("  refs.englishReview.addEventListener"));
const progressSource = source.match(/api\.onEnglishReviewProgress\?\.\(event => \{([\s\S]*?)\n  \}\);/)[1];
const tick = () => new Promise(resolve => setImmediate(resolve));

// Run the actual renderer request and progress handlers without a GUI. Delaying
// progress delivery models independent IPC reply and event channel scheduling.
function renderer(reviewEnglishPractice) {
  const context = {
    review: null, reviewContext: null, reviewStarting: false, active: true,
    aiStatus: { configured: true }, kind: "sentence",
    currentExercise: () => ({ id: "test" }), writingInput: { value: "I learn English." },
    renderWritingButtons: () => {}, saveDraftBeforeSwitch: async () => true,
    requestId: () => "request", failedReview: null, reviewText: "",
    reviewPanel: { hidden: true }, reviewAnswer: { textContent: "" },
    refs: { englishReviewStatus: {} }, status: (node, message) => { node.textContent = message; },
    api: { reviewEnglishPractice },
  };
  vm.createContext(context);
  vm.runInContext(`${startReviewSource}\nthis.start=startReview;this.deliver=event=>{${progressSource}\n};`, context);
  return context;
}

test("English failure retains the service's partial answer when the IPC reply wins the progress race", async () => {
  const progress = [];
  const service = new EnglishReviewService({
    getExercise: () => ({ title: "test" }),
    generate: async (_id, _question, { onDelta }) => {
      onDelta("Partial feedback from the service.");
      throw Object.assign(new Error("fixture failure"), { code: "NETWORK_ERROR" });
    },
  });
  const ui = renderer(input => service.run({ id: 1, send: event => progress.push(event) }, input));
  await ui.start();
  assert.equal(ui.reviewAnswer.textContent, "Partial feedback from the service.");
  assert.equal(ui.reviewText, "Partial feedback from the service.");
  assert.equal(ui.review, null);
  assert.match(ui.refs.englishReviewStatus.textContent, /暂时无法连接/);
  assert.ok(ui.failedReview);
  progress.forEach(event => ui.deliver(event));
  assert.equal(ui.reviewAnswer.textContent, "Partial feedback from the service.");
});

test("English cancellation retains the final partial answer before a delayed progress event", async () => {
  const progress = [];
  const service = new EnglishReviewService({
    getExercise: () => ({ title: "test" }),
    generate: async (_id, _question, { onDelta }) => {
      onDelta("Feedback received before stopping.");
      return new Promise(() => {});
    },
  });
  const ui = renderer(input => service.run({ id: 1, send: event => progress.push(event) }, input));
  const running = ui.start();
  await tick();
  ui.review.cancelRequested = true;
  assert.equal(service.cancel(1, "request"), true);
  await running;
  assert.equal(ui.reviewAnswer.textContent, "Feedback received before stopping.");
  assert.match(ui.refs.englishReviewStatus.textContent, /点评已停止/);
  assert.equal(ui.failedReview, null);
  progress.forEach(event => ui.deliver(event));
  assert.equal(ui.reviewAnswer.textContent, "Feedback received before stopping.");
});

test("An older English failure and late progress cannot overwrite a newer review", async () => {
  let finish;
  const ui = renderer(() => new Promise(resolve => { finish = resolve; }));
  const running = ui.start();
  await tick();
  const newer = { requestId: "newer" };
  ui.review = newer; ui.reviewText = "New feedback."; ui.reviewAnswer.textContent = "New feedback.";
  ui.refs.englishReviewStatus.textContent = "New review is running.";
  finish({ ok: false, error: { code: "AI_NETWORK_ERROR", message: "Old failure" }, value: { answer: "Old partial feedback." } });
  await running;
  ui.deliver({ requestId: "request", text: "Old late progress." });
  assert.equal(ui.review, newer);
  assert.equal(ui.reviewAnswer.textContent, "New feedback.");
  assert.equal(ui.reviewText, "New feedback.");
  assert.equal(ui.refs.englishReviewStatus.textContent, "New review is running.");
});

test("An empty English error snapshot never erases progress already shown", async () => {
  let finish;
  const ui = renderer(() => new Promise(resolve => { finish = resolve; }));
  const running = ui.start();
  await tick();
  ui.deliver({ requestId: "request", text: "Already displayed feedback." });
  finish({ ok: false, error: { code: "AI_NETWORK_ERROR", message: "Fixture failure" }, value: { answer: "" } });
  await running;
  assert.equal(ui.reviewAnswer.textContent, "Already displayed feedback.");
  assert.equal(ui.reviewText, "Already displayed feedback.");
});
