const SCOPES = { personal: "个人", work: "工作", research: "研究" };
const { fingerprint } = require("./interaction-store.cjs");
const { customerSearchText: searchText, savedCustomerAliases } = require("./customer-aliases.cjs");

function parseCustomerUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) return null;
    const params = url.searchParams;
    const allowed = new Set(["appPage", "customerId", "accountId"]);
    if ([...params.keys()].some(key => !allowed.has(key) || params.getAll(key).length !== 1)) return null;
    if (params.get("appPage") !== "credentials" || !/^[1-9]\d{0,19}$/.test(params.get("customerId") || "")) return null;
    if (params.has("accountId") && !/^[1-9]\d{0,19}$/.test(params.get("accountId") || "")) return null;
    return { url: url.href, customerId: params.get("customerId"), accountId: params.get("accountId"), origin: url.origin };
  } catch { return null; }
}

function customerShortcuts(state, query = "", preferences = {}) {
  const needle = searchText(query);
  return (state?.sites || []).flatMap(site => {
    const target = parseCustomerUrl(site.url);
    if (!target || !SCOPES[site.workspaceId]) return [];
    const saved = preferences[site.id], preference = saved?.targetHash === fingerprint(target.url) ? saved : {};
    const aliases = savedCustomerAliases(preference.aliases || []);
    const names = [site.name, ...aliases].map(searchText);
    if (needle && !names.some(name => name.includes(needle) || (name.length >= 2 && needle.includes(name)))) return [];
    const exactMatch = Boolean(needle && names.includes(needle));
    return [{ id: site.id, name: site.name, workspaceId: site.workspaceId, aliases, exactMatch, pinned: Boolean(preference.pinned), lastOpenedAt: preference.lastOpenedAt || null,
      workspaceName: SCOPES[site.workspaceId], browserProfileId: site.browserProfileId, ...target }];
  }).sort((a, b) => Number(b.exactMatch)-Number(a.exactMatch) || Number(b.pinned)-Number(a.pinned) || String(b.lastOpenedAt || "").localeCompare(String(a.lastOpenedAt || "")) || a.name.localeCompare(b.name, "zh-CN") || a.id.localeCompare(b.id));
}

function customerSiteInput(input) {
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  const target = parseCustomerUrl(input?.url);
  if (!name || name.length > 80) throw new Error("请输入客户名称，最多 80 个字符");
  if (!target) throw new Error("请粘贴 Customer 账号资料页链接，需包含 appPage=credentials 和有效的 customerId；不要包含登录令牌或密码");
  if (!SCOPES[input.workspaceId]) throw new Error("请选择保存空间");
  return { name, url: target.url, workspaceId: input.workspaceId, pinned: false, openMode: "internal",
    siteKind: input.workspaceId === "work" ? "workApp" : "normal", description: `Customer 客户资料 · 客户 ${target.customerId}` };
}

function requireCustomerShortcut(state, input) {
  const shortcut = customerShortcuts(state).find(item => item.id === input?.id);
  if (!shortcut || shortcut.url !== input?.expectedUrl) throw new Error("客户入口已变化或删除，请刷新后重新选择");
  return shortcut;
}

function buildCustomerMenu(state, query, { open, manage, add }, preferences = {}) {
  if (!String(query || "").trim()) return null;
  const matches = customerShortcuts(state, query, preferences);
  return { label: "Customer 客户资料", submenu: [
    ...(matches.length ? matches.slice(0, 12).map(item => ({
      label: `${item.name.replace(/[\r\n&]/g, " ")} · ${item.workspaceName} · ${item.origin} · #${item.customerId}`,
      click: () => open(item),
    })) : [{ label: "没有匹配的已保存客户入口", enabled: false }]),
    { type: "separator" },
    { label: matches.length > 12 ? "查看全部匹配客户…" : "选择其他客户…", click: () => manage(matches.length > 12 ? query : "") },
    { label: "添加客户入口…", click: () => add(String(query).trim().slice(0, 80)) },
  ] };
}

module.exports = { parseCustomerUrl, customerShortcuts, customerSiteInput, requireCustomerShortcut, buildCustomerMenu };
