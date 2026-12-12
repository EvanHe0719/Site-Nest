const { DEFAULT_CUSTOMER_BASE_URL, parseCustomerBaseUrl } = require('./customer-directory.cjs');

const MESSAGES = Object.freeze({
  ok: '已读取 Customer 客户账号资料',
  'login-required': '请先在 Customer 登录，然后重试',
  forbidden: '当前 Customer 账号无权执行此操作',
  'not-found': '该凭据已不存在或不属于当前客户，请刷新账号资料',
  timeout: 'Customer 请求超时，请重试',
  offline: '暂时无法连接 Customer，请检查服务后重试',
  'stale-page': 'Customer 页面已变化，请重新读取账号资料',
  'invalid-response': 'Customer 账号资料返回格式异常，请稍后重试',
  'invalid-base-url': 'Customer 入口地址无效',
  'invalid-request': '客户或凭据参数无效，请重新识别客户',
});

function validId(value) {
  if (!['string', 'number'].includes(typeof value)) return null;
  const id = String(value);
  return /^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647 ? id : null;
}

// Self-contained because the same allowlist also runs in the Customer page.
// No password, token, notes, download or configuration-file content is returned.
function sanitizeCredentialRows(rows, customerId) {
  if (!Array.isArray(rows)) return null;
  const id = value => ['string', 'number'].includes(typeof value) && /^[1-9]\d{0,9}$/.test(String(value))
    && Number(value) <= 2147483647 ? String(value) : null;
  const text = (value, limit = 200) => typeof value === 'string' && value.length <= limit
    && !/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(value) ? value.trim() : '';
  const address = value => {
    // Customer also accepts bare server names, IPs and SQL named instances.
    // This is display text only, never a navigation target.
    const raw = text(value, 500);
    if (!raw || /^(?:javascript|data|vbscript|file|blob|filesystem|about|shell|powershell):/i.test(raw)
      || /^(?:(?:[a-z][a-z\d+.-]*:)?\/\/)?[^/\\\s]*@[^/\\\s]+/i.test(raw)) return '';
    try {
      const url = new URL(raw);
      return url.username || url.password ? '' : raw;
    } catch { return raw; }
  };
  const port = value => (typeof value === 'number' || (typeof value === 'string' && /^\d{1,5}$/.test(value)))
    && Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 65535 ? Number(value) : null;
  const seen = new Set(), items = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const credentialId = id(row.id), ownerId = id(row.customerId), name = text(row.name);
    if (!credentialId || ownerId !== customerId || !name || seen.has(credentialId)) continue;
    seen.add(credentialId);
    if (items.length >= 200) continue;
    items.push({
      id: credentialId, customerId: ownerId, name, type: text(row.type, 120),
      loginName: text(row.loginName, 200), loginUrl: address(row.loginUrl), port: port(row.port),
      environmentId: id(row.environmentId), environmentName: text(row.environmentName),
      environmentType: text(row.environmentType, 120),
      scopeType: ['ENVIRONMENT', 'ACCOUNT'].includes(row.scopeType) ? row.scopeType : '',
      accountNames: Array.isArray(row.accountNames) ? Array.from(row.accountNames.slice(0, 50), value => text(value)).filter(Boolean) : [],
      status: text(row.status, 60), hasSecret: row.hasSecret === true,
    });
  }
  return { items, truncated: seen.size > items.length };
}

// Fixed, same-origin API contract. The existing bearer stays inside Customer;
// it is never returned through executeJavaScript or copied into the main process.
async function queryInCustomerPage(input, sanitizeRows) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs);
  const isCurrent = () => location.origin === input.origin && location.href === input.href;
  const onPageChange = () => controller.abort();
  for (const event of ['pagehide', 'popstate', 'hashchange']) globalThis.addEventListener?.(event, onPageChange);
  async function request(path, method, token) {
    if (!isCurrent()) return { status: 'stale-page' };
    const response = await fetch(new URL(path, input.origin).href, {
      method, headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      credentials: 'same-origin', redirect: 'error', cache: 'no-store', signal: controller.signal,
    });
    if (!isCurrent()) return { status: 'stale-page' };
    if (response.status === 401) return { status: 'login-required' };
    if (response.status === 403) return { status: 'forbidden' };
    if (response.status === 404) return { status: 'not-found' };
    if (!response.ok) return { status: response.status >= 500 ? 'offline' : 'invalid-response' };
    const limit = 1024 * 1024;
    if (Number(response.headers?.get?.('content-length')) > limit) { controller.abort(); return { status: 'invalid-response' }; }
    let body = '';
    if (response.body?.getReader) {
      const reader = response.body.getReader(), decoder = new TextDecoder();
      let size = 0;
      try {
        while (true) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.byteLength;
          if (size > limit) { controller.abort(); await reader.cancel().catch(() => {}); return { status: 'invalid-response' }; }
          body += decoder.decode(part.value, { stream: true });
        }
        body += decoder.decode();
      } finally { reader.releaseLock(); }
    } else body = await response.text();
    if (!isCurrent()) return { status: 'stale-page' };
    if (body.length > limit) return { status: 'invalid-response' };
    try { return { status: 'ok', data: JSON.parse(body) }; }
    catch { return { status: 'invalid-response' }; }
  }
  try {
    if (!isCurrent()) return { status: 'stale-page' };
    const token = localStorage.getItem('handover_token');
    if (!token) return { status: 'login-required' };
    const listing = await request(`/api/credential-vault/credentials?customerId=${input.customerId}`, 'GET', token);
    if (listing.status !== 'ok') return { status: listing.status };
    const rows = sanitizeRows(listing.data, input.customerId);
    if (!rows) return { status: 'invalid-response' };
    if (!input.action) return { status: 'ok', ...rows };
    // Re-read ownership on every reveal/copy, even when the displayed list is old.
    // Never POST an arbitrary renderer-provided credential ID.
    if (!rows.items.some(row => row.id === input.credentialId && row.hasSecret)) return { status: 'not-found' };
    if (!isCurrent() || controller.signal.aborted) return { status: 'stale-page' };
    const secret = await request(`/api/credentials/${input.credentialId}/${input.action}`, 'POST', token);
    if (secret.status !== 'ok') return { status: secret.status };
    if (typeof secret.data?.secret !== 'string' || secret.data.secret.length > 32768) return { status: 'invalid-response' };
    return { status: 'ok', secret: secret.data.secret };
  } catch {
    return { status: !isCurrent() ? 'stale-page' : controller.signal.aborted ? 'timeout' : 'offline' };
  } finally {
    clearTimeout(timer);
    for (const event of ['pagehide', 'popstate', 'hashchange']) globalThis.removeEventListener?.(event, onPageChange);
  }
}

function result(status, fields = {}) { return { status, message: MESSAGES[status], ...fields }; }

async function runCustomerRequest(webContents, options, action) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return result('invalid-request');
  const base = parseCustomerBaseUrl(options.baseUrl ?? DEFAULT_CUSTOMER_BASE_URL);
  if (!base) return result('invalid-base-url');
  const customerId = validId(options.customerId), credentialId = validId(options.credentialId);
  if (!customerId || (action !== undefined && (!['reveal', 'copy'].includes(action) || !credentialId))) return result('invalid-request');
  let href;
  try {
    if (!webContents || webContents.isDestroyed()) return result('stale-page');
    href = webContents.getURL();
    const current = new URL(href);
    if (current.origin !== base.origin || current.username || current.password) return result('stale-page');
  } catch { return result('stale-page'); }
  const timeoutMs = Number.isFinite(options.timeoutMs) ? Math.max(50, Math.min(15000, options.timeoutMs)) : 6000;
  let stale = false, timer, resolveStale;
  const stalePromise = new Promise(resolve => { resolveStale = resolve; });
  const onNavigation = (_event, _url, _inPlace, mainFrame) => {
    if (mainFrame === false) return;
    stale = true; resolveStale({ status: 'stale-page' });
  };
  const onDestroyed = () => onNavigation();
  webContents.on?.('did-start-navigation', onNavigation);
  webContents.on?.('destroyed', onDestroyed);
  try {
    const input = { origin: base.origin, href, customerId, credentialId, action, timeoutMs };
    const script = `(${queryInCustomerPage.toString()})(${JSON.stringify(input)},(${sanitizeCredentialRows.toString()}))`;
    const response = await Promise.race([
      Promise.resolve().then(() => webContents.executeJavaScript(script)), stalePromise,
      new Promise(resolve => { timer = setTimeout(() => resolve({ status: 'timeout' }), timeoutMs + 100); }),
    ]);
    if (stale || webContents.isDestroyed() || webContents.getURL() !== href) return result('stale-page');
    if (!response || !Object.hasOwn(MESSAGES, response.status)) return result('invalid-response');
    if (response.status !== 'ok') return result(response.status);
    if (action !== undefined) {
      if (typeof response.secret !== 'string' || response.secret.length > 32768) return result('invalid-response');
      return result('ok', { secret: response.secret });
    }
    const rows = sanitizeCredentialRows(response.items, customerId);
    if (!rows) return result('invalid-response');
    return result('ok', { items: rows.items, truncated: response.truncated === true || rows.truncated });
  } catch { return result(stale ? 'stale-page' : 'offline'); }
  finally {
    clearTimeout(timer);
    webContents.removeListener?.('did-start-navigation', onNavigation);
    webContents.removeListener?.('destroyed', onDestroyed);
  }
}

async function listCustomerCredentials(webContents, options = {}) {
  const response = await runCustomerRequest(webContents, options);
  return response.status === 'ok' ? response : { ...response, items: [], truncated: false };
}

async function readCustomerCredentialSecret(webContents, options = {}) {
  if (!options || !['reveal', 'copy'].includes(options.action)) return result('invalid-request');
  return runCustomerRequest(webContents, options, options.action);
}

module.exports = { listCustomerCredentials, readCustomerCredentialSecret };
