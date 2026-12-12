const { randomUUID } = require("node:crypto");
const { sanitizeTimelineSourceUrl } = require("../timeline/timeline-model.cjs");

function summaryDraft(summary = {}, kind, options = {}) {
  if (!["timeline", "task"].includes(kind)) throw new Error("不支持的总结保存方式");
  const sourceUrl = sanitizeTimelineSourceUrl(summary.source?.url);
  const answer = String(summary.answer || "").trim();
  if (!answer || !sourceUrl) throw new Error("网页总结已失效，请重新总结");
  const sourceTitle = String(summary.source?.title || "网页总结").trim().slice(0, 160);
  const notes = `${answer.slice(0, 4_500)}\n\n来源：${sourceTitle}\n${sourceUrl}`;
  if (kind === "task") return {
    workspaceId: "personal", title: sourceTitle.slice(0, 120), notes,
  };
  const now = options.now ? new Date(options.now) : new Date();
  const localDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return {
    workspaceId: "personal", trackId: "personal", title: sourceTitle, summary: answer.slice(0, 5_000),
    type: "other", startDate: localDay, datePrecision: "day", sourceType: "webpage",
    sourceTitle, sourceUrl, sourceHostname: new URL(sourceUrl).hostname,
  };
}

// Keep summaries in the main process: a webpage can request its own reviewed
// result, but cannot substitute arbitrary content or a different page's result.
class CompanionSummaryDrafts {
  constructor({ now = Date.now, maxEntries = 20, ttlMs = 60 * 60 * 1000 } = {}) {
    this.now = now;
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
    this.entries = new Map();
  }

  remember(contentsId, summary) {
    const id = randomUUID();
    this.entries.set(id, { contentsId, summary, createdAt: this.now() });
    while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value);
    return id;
  }

  draft(id, kind, contentsId = null) {
    const entry = this.entries.get(String(id || ""));
    if (!entry || this.now() - entry.createdAt > this.ttlMs || (contentsId !== null && contentsId !== entry.contentsId)) {
      throw new Error("网页总结已过期或不属于当前页面，请重新总结");
    }
    return summaryDraft(entry.summary, kind, { now: this.now() });
  }
}

module.exports = { CompanionSummaryDrafts, summaryDraft };
