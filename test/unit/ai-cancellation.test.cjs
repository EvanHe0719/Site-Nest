const assert = require("node:assert/strict");
const test = require("node:test");
const { OpenAICompatibleTranslationProvider } = require("../../electron/translation/openai-compatible-provider.cjs");
const { CompanionAIService } = require("../../electron/companion/ai-service.cjs");
const { TranslationProviderRegistry, TranslationService } = require("../../electron/translation/index.cjs");

const options = { baseUrl: "https://example.test/v1", model: "test-model", apiKey: "test-only" };
const operations = {
  translation: (provider, request) => provider.translateSegments([{ segmentId: "s1", text: "Hello" }], request),
  selection: (provider, request) => provider.querySelection("Hello", request),
  companion: (provider, request) => provider.completeCompanion("ask", { question: "Hello" }, request),
};

for (const [name, run] of Object.entries(operations)) {
  test(`${name}: a request cancelled before provider setup sends no HTTP request`, async () => {
    let calls = 0;
    const provider = new OpenAICompatibleTranslationProvider({ fetchFn: async () => {
      calls += 1;
      return { ok: true, json: async () => ({ choices: [{ message: { content: '{"items":[{"segmentId":"s1","translatedText":"你好"}]}' } }] }) };
    } });
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(run(provider, { ...options, signal: controller.signal }), { code: "CANCELLED" });
    assert.equal(calls, 0);
  });
}

test("cancelling companion while settings are loading cannot start a late request", async () => {
  let releaseSettings;
  let calls = 0;
  const settingsReady = new Promise(resolve => { releaseSettings = resolve; });
  const registry = new TranslationProviderRegistry();
  registry.register(new OpenAICompatibleTranslationProvider({ fetchFn: async () => {
    calls += 1;
    return { ok: true, json: async () => ({ choices: [{ message: { content: "late answer" } }] }) };
  } }));
  const translationService = new TranslationService({ registry,
    secretStore: { get: async () => ({ apiKey: options.apiKey }) },
    getSettings: async () => { await settingsReady; return { publicConfig: options }; },
    saveSettings: async () => undefined,
  });
  const service = new CompanionAIService({ translationService });
  const request = service.run("cancel-during-settings", "ask", { question: "Hello" });
  const rejected = assert.rejects(request, { code: "CANCELLED" });
  assert.equal(service.cancel("cancel-during-settings"), true);
  releaseSettings();
  await rejected;
  assert.equal(calls, 0);
  assert.equal(service.pending.size, 0);
});
