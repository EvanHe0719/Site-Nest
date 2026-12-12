function localDay(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function queryBrowsingHistory(history, input = {}) {
  const query = String(input.query || "").trim().toLocaleLowerCase("zh-CN").slice(0, 200);
  const website = String(input.website || "").trim().toLowerCase().slice(0, 253);
  const date = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "";
  const from = date(input.from);
  const to = date(input.to);
  if (from && to && from > to) throw new Error("开始日期不能晚于结束日期");
  const items = (Array.isArray(history) ? history : []).flatMap(item => {
    let host;
    try { const url = new URL(item.url); if (!["http:", "https:"].includes(url.protocol)) return []; host = url.hostname; } catch { return []; }
    const day = localDay(item.lastVisitedAt || item.updatedAt);
    if (input.workspaceId && item.workspaceId !== input.workspaceId) return [];
    if (from && (!day || day < from) || to && (!day || day > to)) return [];
    if (website && !host.toLowerCase().includes(website)) return [];
    if (query && !`${item.title} ${item.url}`.toLocaleLowerCase("zh-CN").includes(query)) return [];
    return [{ id: item.id, title: String(item.title || host), url: item.url, workspaceId: item.workspaceId || "personal", lastVisitedAt: item.lastVisitedAt,
      useCount: Math.max(1, Number(item.useCount) || 1), host, day }];
  }).sort((a, b) => (Date.parse(b.lastVisitedAt) || 0) - (Date.parse(a.lastVisitedAt) || 0));
  const offset = Math.max(0, Math.min(10000, Number(input.offset) || 0));
  const limit = Math.max(1, Math.min(100, Number(input.limit) || 50));
  return { total: items.length, items: items.slice(offset, offset + limit) };
}

module.exports = { localDay, queryBrowsingHistory };
