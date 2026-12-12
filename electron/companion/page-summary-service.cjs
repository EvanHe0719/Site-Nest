const { classifyPageForAI } = require("./content-guard.cjs");

function isPageSummaryRequest(question) {
  return /^(?:(?:请|帮我|帮忙|小序|小旭)[，,\s]*)*(?:总结|概括|摘要)(?:一下)?(?:当前|这个|这篇|本|此)?(?:网页|页面|文章|页)(?:的)?(?:内容)?[。！!？?\s]*$/u.test(String(question || "").trim());
}

async function summarizeCompanionPage({ contents, requestId, extractor, ai, confirm, signal, onDelta }) {
  const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
  if (!contents || contents.isDestroyed()) fail("PAGE_CONTEXT_UNAVAILABLE", "当前没有可总结的网页");
  const originalUrl = contents.getURL();
  const classification = classifyPageForAI(originalUrl);
  if (!classification.allowed) fail("PAGE_SUMMARY_NOT_ALLOWED", "登录、授权、支付或密码页面不能发送给 DeepSeek");
  if (!await confirm(classification)) fail("USER_CANCELLED", "已取消网页总结");
  const ensureSamePage = () => {
    if (contents.isDestroyed() || contents.getURL() !== originalUrl) fail("PAGE_CHANGED", "网页已切换，请在目标页面重新点击总结");
  };
  ensureSamePage();
  const extracted = await extractor.extract(contents, { maxCharacters: 15_000 });
  ensureSamePage();
  signal?.throwIfAborted();
  const value = await ai.run(requestId, "summarize", { page: { ...extracted, url: classification.safeUrl } }, { signal, onDelta });
  const answer = `《${extracted.title || classification.hostname}》\n${classification.safeUrl}\n\n${value.answer}${extracted.truncated ? "\n\n注：页面较长，本次仅总结已提取的前 15000 字。" : ""}`;
  return { ...value, answer, source: { title: extracted.title || classification.hostname, url: classification.safeUrl }, meta: { characterCount: extracted.characterCount, truncated: extracted.truncated, sensitive: classification.sensitive } };
}

module.exports = { isPageSummaryRequest, summarizeCompanionPage };
