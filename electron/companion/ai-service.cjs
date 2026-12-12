const {
  boundedConversationContext,
  normalizeMemoryFacts,
} = require("./memory-model.cjs");

function extractedMemory(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, ""));
    return String(parsed?.memory || "").trim().slice(0, 1_000);
  } catch {
    if (/^(?:none|null|无需记录|不记录)$/iu.test(raw)) return "";
    return raw.replace(/^memory\s*[:：]\s*/i, "").trim().slice(0, 1_000);
  }
}

class CompanionAIService {
  constructor(options = {}) {
    if (!options.translationService) throw new TypeError("translationService is required");
    this.translationService = options.translationService;
    this.pending = new Map();
    this.answering = new Map();
    this.onActivity = options.onActivity;
  }

  async status() {
    const status = await this.translationService.status();
    return { configured: status.configured, providerName: status.providerName };
  }

  async run(requestId, task, input = {}, options = {}) {
    const id = String(requestId || "default").slice(0, 120);
    this.cancel(id);
    const controller = new AbortController();
    const abort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener("abort", abort, { once: true });
    if (options.signal?.aborted) abort();
    const providerOptions = { signal: controller.signal, onDelta: options.onDelta };
    this.pending.set(id, controller);
    if (task !== "memory") this.answering.set(id, controller);
    this.onActivity?.(this.answering.size > 0);
    try {
      if (task === "ask") {
        const question = String(input.question || "").trim().slice(0, 4_000);
        if (!question) throw Object.assign(new Error("请输入想问小序的问题"), { code: "INVALID_INPUT" });
        const history = boundedConversationContext(input.history, { maxTurns: input.maxTurns, maxCharacters: 30_000 });
        const memoryFacts = normalizeMemoryFacts(input.memoryFacts).slice(-50);
        return await this.translationService.queryCompanion("ask", {
          question,
          history,
          memoryFacts,
          memoryEnabled: input.memoryEnabled === true,
          memorySyncEnabled: input.memorySyncEnabled === true,
          maxTurns: input.maxTurns,
          weatherContext: input.weatherContext && typeof input.weatherContext === "object"
            ? structuredClone(input.weatherContext) : null,
        }, providerOptions);
      }
      if (task === "memory") {
        const question = String(input.question || "").trim().slice(0, 4_000);
        const answer = String(input.answer || "").trim().slice(0, 4_000);
        if (!question) return { memory: "" };
        const result = await this.translationService.queryCompanion("memory", { question, answer }, { signal: controller.signal });
        return { memory: extractedMemory(result?.answer) };
      }
      if (task === "summarize") {
        const page = input.page || {};
        const text = String(page.text || "").slice(0, 20_000);
        if (!text) throw Object.assign(new Error("当前页面没有可用于总结的可见文字"), { code: "DATA_UNAVAILABLE" });
        return await this.translationService.queryCompanion("summarize", { page: { title: String(page.title || "").slice(0, 500), url: String(page.url || "").slice(0, 2_000), headings: (page.headings || []).slice(0, 30), text, truncated: page.truncated === true } }, providerOptions);
      }
      if (task === "reminder") {
        return await this.translationService.queryCompanion("reminder", { fact: String(input.fact || "").slice(0, 500) }, { signal: controller.signal });
      }
      throw Object.assign(new Error("不支持的小序 AI 任务"), { code: "INVALID_INPUT" });
    } finally {
      options.signal?.removeEventListener("abort", abort);
      if (this.pending.get(id) === controller) this.pending.delete(id);
      if (this.answering.get(id) === controller) this.answering.delete(id);
      this.onActivity?.(this.answering.size > 0);
    }
  }

  cancel(requestId) {
    const id = String(requestId || "default").slice(0, 120);
    const controller = this.pending.get(id);
    if (!controller) return false;
    controller.abort();
    this.pending.delete(id);
    this.answering.delete(id);
    this.onActivity?.(this.answering.size > 0);
    return true;
  }

  cancelAll() { for (const id of this.pending.keys()) this.cancel(id); }
}

module.exports = { CompanionAIService };
