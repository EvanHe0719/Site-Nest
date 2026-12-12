const assert = require("node:assert/strict");
const test = require("node:test");
const { OpenAICompatibleTranslationProvider } = require("../../electron/translation/openai-compatible-provider.cjs");

const options = { baseUrl: "https://fixture.test/v1", apiKey: "fixture", model: "fixture" };
const event = delta => `data: ${JSON.stringify({ choices: [{ delta: { content: delta } }] })}\r\n\r\n`;

test("SSE handles split UTF-8, heartbeats, terminal markers and emits content incrementally", async () => {
  const bytes = new TextEncoder().encode(": keepalive\r\n\r\n" + event("你好") + event("世界") + "data: [DONE]\r\n\r\n");
  const chunks = [];
  const provider = new OpenAICompatibleTranslationProvider({ fetchFn: async (_url, request) => {
    assert.equal(JSON.parse(request.body).stream, true);
    return new Response(new ReadableStream({ start(controller) { for (const byte of bytes) controller.enqueue(Uint8Array.of(byte)); controller.close(); } }), { headers: { "content-type": "text/event-stream" } });
  } });
  const result = await provider.completeCompanion("ask", { question: "你好" }, { ...options, onDelta: delta => chunks.push(delta) });
  assert.equal(result.answer, "你好世界"); assert.deepEqual(chunks, ["你好", "世界"]);
});

test("an interrupted stream fails rather than persisting an incomplete answer as success", async () => {
  const chunks = [];
  const provider = new OpenAICompatibleTranslationProvider({ fetchFn: async () => new Response(event("半句话"), { headers: { "content-type": "text/event-stream" } }) });
  await assert.rejects(provider.completeCompanion("ask", { question: "fixture" }, { ...options, onDelta: text => chunks.push(text) }), { code: "INVALID_RESPONSE" });
  assert.deepEqual(chunks, ["半句话"]);
});

test("stopping a pending stream cancels its reader and returns CANCELLED", async () => {
  let cancelled = false;
  const abort = new AbortController();
  const provider = new OpenAICompatibleTranslationProvider({ fetchFn: async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode(event("已收到"))); }, cancel() { cancelled = true; },
  }), { headers: { "content-type": "text/event-stream" } }) });
  await assert.rejects(provider.completeCompanion("ask", { question: "fixture" }, { ...options, signal: abort.signal, onDelta: () => abort.abort() }), { code: "CANCELLED" });
  assert.equal(cancelled, true);
});

test("providers returning JSON still produce one visible delta and memory extraction stays non-streaming", async () => {
  const requests = []; const chunks = [];
  const provider = new OpenAICompatibleTranslationProvider({ fetchFn: async (_url, request) => {
    requests.push(JSON.parse(request.body));
    return Response.json({ choices: [{ message: { content: "兼容回答" } }] });
  } });
  assert.equal((await provider.completeCompanion("ask", { question: "你好" }, { ...options, onDelta: text => chunks.push(text) })).answer, "兼容回答");
  await provider.completeCompanion("memory", { question: "记忆" }, options);
  assert.deepEqual(chunks, ["兼容回答"]);
  assert.equal(requests[0].stream, true); assert.equal(requests[1].stream, undefined);
});
