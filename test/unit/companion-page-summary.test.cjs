const assert = require("node:assert/strict");
const test = require("node:test");
const { isPageSummaryRequest, summarizeCompanionPage } = require("../../electron/companion/page-summary-service.cjs");

function harness(url = "https://example.com/article?token=private#part") {
  const calls = [];
  const contents = { isDestroyed: () => false, getURL: () => url };
  const options = {
    contents, requestId: "summary-test",
    confirm: async () => true,
    extractor: { extract: async (target) => { assert.equal(target, contents); calls.push("extract"); return { title: "测试正文", text: "只总结这段正文", characterCount: 7, truncated: true }; } },
    ai: { run: async (_id, task, input) => { calls.push({ task, input }); return { answer: "正文摘要" }; } },
  };
  return { calls, options };
}

test("explicit summary requests route to page extraction, ordinary questions do not", () => {
  for (const question of ["总结当前网页", "请帮我总结一下这个网页的内容", "小旭，总结本页", "概括这篇文章"]) assert.equal(isPageSummaryRequest(question), true, question);
  for (const question of ["明天上海天气", "不要总结当前网页", "你能总结网页吗", "请记住我喜欢总结文章"]) assert.equal(isPageSummaryRequest(question), false, question);
});

test("summary sends bounded extracted source with sanitized URL and shows truncation", async () => {
  const { calls, options } = harness();
  const value = await summarizeCompanionPage(options);
  assert.equal(calls[1].task, "summarize");
  assert.equal(calls[1].input.page.url, "https://example.com/article");
  assert.match(value.answer, /测试正文/);
  assert.match(value.answer, /15000/);
  assert.doesNotMatch(value.answer, /private|#part/);
});

test("no page, login page and cancelled sensitive confirmation never reach AI", async () => {
  const missing = harness(); missing.options.contents = null;
  await assert.rejects(summarizeCompanionPage(missing.options), { code: "PAGE_CONTEXT_UNAVAILABLE" });
  const login = harness("https://example.com/login");
  await assert.rejects(summarizeCompanionPage(login.options), { code: "PAGE_SUMMARY_NOT_ALLOWED" });
  assert.deepEqual(login.calls, []);
  const sensitive = harness("https://desk.zoho.com.cn/agent/tickets/1");
  sensitive.options.confirm = async (classification) => { assert.equal(classification.sensitive, true); return false; };
  await assert.rejects(summarizeCompanionPage(sensitive.options), { code: "USER_CANCELLED" });
  assert.deepEqual(sensitive.calls, []);
});

test("navigation during confirmation or extraction stops the upload", async () => {
  const before = harness();
  before.options.confirm = async () => { before.options.contents.getURL = () => "https://example.com/login"; return true; };
  await assert.rejects(summarizeCompanionPage(before.options), { code: "PAGE_CHANGED" });
  assert.deepEqual(before.calls, []);
  const during = harness();
  during.options.extractor.extract = async () => { during.options.contents.getURL = () => "https://example.com/login"; return { text: "not sent" }; };
  await assert.rejects(summarizeCompanionPage(during.options), { code: "PAGE_CHANGED" });
  assert.deepEqual(during.calls, []);
});
