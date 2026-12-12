const DEFAULT_CUSTOMER_BASE_URL = "http://127.0.0.1:4174/?appPage=credentials";
const MAX_ROWS = 50;
const MESSAGES = {
  ok: "已查找 Customer 客户目录",
  "login-required": "请先在 Customer 登录，然后重试查找",
  forbidden: "当前 Customer 账号无权查看客户目录",
  timeout: "Customer 查找超时，请重试",
  offline: "暂时无法连接 Customer，请检查服务后重试",
  "stale-page": "Customer 页面已变化，请重新查找",
  "invalid-response": "Customer 客户目录返回格式异常，请稍后重试",
  "invalid-query": "请使用 2–120 个字符的客户名称查找",
  "invalid-base-url": "Customer 入口地址无效，请使用账号资料页地址",
};

function customerId(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const id = String(value);
  return /^[1-9]\d{0,15}$/.test(id) && Number.isSafeInteger(Number(id)) ? id : null;
}

function parseCustomerBaseUrl(value = DEFAULT_CUSTOMER_BASE_URL) {
  try {
    if (typeof value !== "string" || /[\u0000-\u0020\u007f]/.test(value)) return null;
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash || url.pathname !== "/") return null;
    const allowed = new Set(["appPage", "customerId", "accountId"]);
    if ([...url.searchParams.keys()].some(key => !allowed.has(key) || url.searchParams.getAll(key).length !== 1)) return null;
    if (url.searchParams.get("appPage") !== "credentials") return null;
    for (const key of ["customerId", "accountId"]) {
      if (url.searchParams.has(key) && !customerId(url.searchParams.get(key))) return null;
    }
    url.search = "?appPage=credentials";
    return { url: url.href, origin: url.origin };
  } catch { return null; }
}

function customerDeepLink(baseUrl, id) {
  const base = parseCustomerBaseUrl(baseUrl), validId = customerId(id);
  if (!base || !validId) throw new Error("Customer 客户入口无效");
  const url = new URL(base.url);
  url.searchParams.set("customerId", validId);
  return url.href;
}

function safeName(value, maxLength = 160) {
  if (typeof value !== "string" || /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(value)) return "";
  const name = value.trim();
  return name.length <= maxLength ? name : "";
}

function normalizeCustomerName(value) {
  return safeName(value).normalize("NFKC").toLocaleLowerCase("en-US").replace(/\s+/g, "");
}

function sanitizeRows(rows) {
  if (!Array.isArray(rows)) return null;
  const seen = new Set();
  return Array.from(rows.slice(0, MAX_ROWS)).flatMap(row => {
    const id = customerId(row?.id ?? row?.value), name = safeName(row?.name ?? row?.label);
    if (!id || !name || seen.has(id)) return [];
    seen.add(id);
    return [{ id, name, shortName: safeName(row.shortName) }];
  });
}

function rankCustomerMatches(rows, query) {
  const needle = normalizeCustomerName(query);
  const items = (sanitizeRows(rows) || []).map(item => {
    const match = needle && normalizeCustomerName(item.name) === needle ? "name"
      : needle && normalizeCustomerName(item.shortName) === needle ? "shortName" : "candidate";
    return { ...item, match, exactMatch: match !== "candidate" };
  }).sort((a, b) => ({ name: 0, shortName: 1, candidate: 2 })[a.match] - ({ name: 0, shortName: 1, candidate: 2 })[b.match]
    || a.name.localeCompare(b.name, "zh-CN") || a.id.localeCompare(b.id));
  // Even a full-name/short-name collision is ambiguous: the caller must ask the user.
  const exact = items.filter(item => item.exactMatch);
  return { items, exactMatchId: exact.length === 1 ? exact[0].id : null, requiresChoice: items.length > 0 && exact.length !== 1 };
}

// This fixed function runs only inside the already open, authenticated Customer page.
// The existing bearer value stays in that page and is never returned to the main process.
async function queryInCustomerPage(input) {
  if (location.origin !== input.origin || location.href !== input.href) return { status: "stale-page" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs);
  try {
    const token = localStorage.getItem("handover_token");
    if (!token) return { status: "login-required" };
    const url = new URL("/api/credential-vault/customers", input.origin);
    url.searchParams.set("search", input.query);
    url.searchParams.set("activeOnly", "false");
    const response = await fetch(url.href, {
      method: "GET", headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      credentials: "same-origin", redirect: "error", cache: "no-store", signal: controller.signal,
    });
    if (location.origin !== input.origin || location.href !== input.href) return { status: "stale-page" };
    if (response.status === 401) return { status: "login-required" };
    if (response.status === 403) return { status: "forbidden" };
    if (!response.ok) return { status: response.status >= 500 ? "offline" : "invalid-response" };
    const body = await response.text();
    if (body.length > 200000) return { status: "invalid-response" };
    let rows;
    try { rows = JSON.parse(body); } catch { return { status: "invalid-response" }; }
    if (!Array.isArray(rows)) return { status: "invalid-response" };
    if (location.origin !== input.origin || location.href !== input.href) return { status: "stale-page" };
    const items = rows.slice(0, 50).flatMap(row => {
      if (!row || typeof row !== "object") return [];
      const id = typeof row.value === "number" || typeof row.value === "string" ? String(row.value) : "";
      const name = typeof row.label === "string" ? row.label.trim() : "";
      const shortName = typeof row.shortName === "string" ? row.shortName.trim() : "";
      if (!/^[1-9]\d{0,15}$/.test(id) || !Number.isSafeInteger(Number(id)) || !name || name.length > 160) return [];
      return [{ id, name, shortName: shortName.length <= 160 ? shortName : "" }];
    });
    return { status: "ok", items };
  } catch {
    return { status: controller.signal.aborted ? "timeout" : "offline" };
  } finally { clearTimeout(timer); }
}

function result(status, matches = {}) {
  return { status, items: [], exactMatchId: null, requiresChoice: false, message: MESSAGES[status], ...matches };
}

async function searchCustomerDirectory(webContents, { baseUrl = DEFAULT_CUSTOMER_BASE_URL, query, timeoutMs = 6000 } = {}) {
  const base = parseCustomerBaseUrl(baseUrl);
  if (!base) return result("invalid-base-url");
  const name = safeName(query, 120);
  if (normalizeCustomerName(name).length < 2) return result("invalid-query");
  let href;
  try {
    if (!webContents || webContents.isDestroyed()) return result("stale-page");
    href = webContents.getURL();
    const current = new URL(href);
    if (current.origin !== base.origin || current.username || current.password) return result("stale-page");
  } catch { return result("stale-page"); }
  const waitMs = Number.isFinite(timeoutMs) ? Math.max(50, Math.min(15000, timeoutMs)) : 6000;
  let stale = false, timer, resolveStale;
  const stalePromise = new Promise(resolve => { resolveStale = resolve; });
  const onNavigation = (_event, _url, _inPlace, mainFrame) => {
    if (mainFrame === false) return;
    stale = true;
    resolveStale({ status: "stale-page" });
  };
  const onDestroyed = () => onNavigation();
  webContents.on?.("did-start-navigation", onNavigation);
  webContents.on?.("destroyed", onDestroyed);
  try {
    const script = `(${queryInCustomerPage.toString()})(${JSON.stringify({ origin: base.origin, href, query: name, timeoutMs: waitMs })})`;
    const response = await Promise.race([
      Promise.resolve().then(() => webContents.executeJavaScript(script)), stalePromise,
      new Promise(resolve => { timer = setTimeout(() => resolve({ status: "timeout" }), waitMs + 100); }),
    ]);
    if (stale || webContents.isDestroyed() || webContents.getURL() !== href) return result("stale-page");
    if (!response || !Object.hasOwn(MESSAGES, response.status)) return result("invalid-response");
    if (response.status !== "ok") return result(response.status);
    if (!Array.isArray(response.items)) return result("invalid-response");
    return result("ok", rankCustomerMatches(response.items, name));
  } catch { return result(stale ? "stale-page" : "offline"); }
  finally {
    clearTimeout(timer);
    webContents.removeListener?.("did-start-navigation", onNavigation);
    webContents.removeListener?.("destroyed", onDestroyed);
  }
}

module.exports = { DEFAULT_CUSTOMER_BASE_URL, parseCustomerBaseUrl, customerDeepLink, normalizeCustomerName, rankCustomerMatches, searchCustomerDirectory };
