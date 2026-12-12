// Decode SSE incrementally: HTTP chunks may split a UTF-8 character or an event.
/** @param {any} response @param {{onDelta?: (text: string) => void, signal?: AbortSignal, maximum?: number}} options */
async function readChatStream(response, { onDelta, signal, maximum = 64000 } = {}) {
  const fail = () => Object.assign(new Error("AI 返回的流式内容不完整，请重试"), { code: "INVALID_RESPONSE" });
  const reader = response.body?.getReader();
  if (!reader) throw fail();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let finished = false;
  let done = false;
  const abort = () => { void reader.cancel().catch(() => undefined); };
  signal?.addEventListener("abort", abort, { once: true });
  const consume = event => {
    const data = event.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n").trim();
    if (!data) return;
    if (data === "[DONE]") { done = true; return; }
    let value;
    try { value = JSON.parse(data); } catch { throw fail(); }
    if (value.error) throw fail();
    const choice = value.choices?.[0];
    if (choice?.finish_reason === "length" || choice?.finish_reason === "content_filter") throw fail();
    if (choice?.finish_reason) finished = true;
    const delta = choice?.delta?.content;
    if (typeof delta !== "string" || !delta) return;
    if (answer.length + delta.length > maximum) throw fail();
    answer += delta;
    onDelta?.(delta);
  };
  try {
    signal?.throwIfAborted();
    while (!done) {
      const chunk = await reader.read();
      signal?.throwIfAborted();
      buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
      if (buffer.length > maximum * 4) throw fail();
      let separator;
      while ((separator = /\r?\n\r?\n/.exec(buffer))) {
        consume(buffer.slice(0, separator.index));
        buffer = buffer.slice(separator.index + separator[0].length);
        if (done) break;
      }
      if (chunk.done) { if (buffer.trim()) consume(buffer); break; }
    }
    signal?.throwIfAborted();
    if ((!done && !finished) || !answer.trim()) throw fail();
    return answer.trim();
  } finally {
    signal?.removeEventListener("abort", abort);
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

module.exports = { readChatStream };
