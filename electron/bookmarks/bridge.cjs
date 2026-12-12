const http = require('node:http');
const { randomBytes, timingSafeEqual } = require('node:crypto');

const EXTENSION_ID = 'jecggihbimfjanhjabedkomnpjooeodc';
const DEFAULT_PORT = 43127;
const SECRET_REF = 'chrome-bookmark-bridge-v1';
// The tree has its own 20 MiB limit; allow bounded protocol/receipt overhead.
const MAX_BODY = 21 * 1024 * 1024;
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
const equal = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string') return false; const left = Buffer.from(a), right = Buffer.from(b); return left.length === right.length && timingSafeEqual(left, right); };
function label(value) { return String(value || 'Chrome').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80) || 'Chrome'; }

function createBookmarkBridge({ store, secretStore, port = DEFAULT_PORT, now = Date.now, onChange = () => {} }) {
  let server, starting, credentials, pairing, error = '', queue = Promise.resolve(), closed = false;
  let boundPort = port;
  const serial = operation => { const result = queue.then(operation); queue = result.catch(() => {}); return result; };
  const emit = (clientId, reason) => { try { onChange({ clientId, ...(reason ? { reason } : {}) }); } catch { /* A closed shell must not interrupt a durable operation. */ } };
  async function secrets() {
    if (!credentials) {
      const saved = await secretStore.get(SECRET_REF);
      credentials = { clients: saved?.clients && typeof saved.clients === 'object' ? saved.clients : {} };
    }
    return credentials;
  }
  function status(clientId) {
    const authorized = credentials?.clients || {};
    const clients = store.list().map(client => ({ ...client, connected: client.connected && Boolean(authorized[client.clientId]), online: Boolean(authorized[client.clientId]) && now() - Date.parse(client.lastSeenAt || '') < 90000 }));
    const selected = clients.find(client => client.clientId === clientId) || clients[0];
    const detail = selected ? { ...store.get(selected.clientId), connected: selected.connected, online: selected.online } : null;
    return { running: Boolean(server?.listening), port: boundPort, extensionId: EXTENSION_ID, error, clients, detail };
  }
  function reply(response, code, body, origin) {
    response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(code >= 400 ? { Connection: 'close' } : {}), ...(origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) });
    response.end(JSON.stringify(body));
  }
  async function body(request) {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) throw new Error('CONTENT_TYPE');
    if (Number(request.headers['content-length']) > MAX_BODY) throw new Error('TOO_LARGE');
    const chunks = []; let size = 0;
    for await (const chunk of request) { size += chunk.length; if (size > MAX_BODY) throw new Error('TOO_LARGE'); chunks.push(chunk); }
    try { const input = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error(); return input; }
    catch { throw new Error('INVALID_JSON'); }
  }
  async function handle(request, response) {
    const origin = request.headers.origin;
    if (request.headers.host !== `127.0.0.1:${boundPort}` || origin !== `chrome-extension://${EXTENSION_ID}`) return reply(response, 403, { code: 'ORIGIN_DENIED' });
    if (!['/v1/pair', '/v1/sync'].includes(request.url)) return reply(response, 404, { code: 'NOT_FOUND' }, origin);
    if (request.method === 'OPTIONS') {
      const headers = String(request.headers['access-control-request-headers'] || '').toLowerCase().split(',').map(item => item.trim()).filter(Boolean);
      if (request.headers['access-control-request-method'] !== 'POST' || headers.some(item => !['authorization', 'content-type'].includes(item))) return reply(response, 403, { code: 'PREFLIGHT_DENIED' }, origin);
      response.writeHead(204, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Max-Age': '60', Vary: 'Origin' }); response.end(); return;
    }
    if (request.method !== 'POST') return reply(response, 405, { code: 'METHOD_DENIED' }, origin);
    let input;
    try { input = await body(request); }
    catch (failure) { return reply(response, failure.message === 'TOO_LARGE' ? 413 : 400, { code: failure.message }, origin); }
    if (!uuid(input.clientId)) return reply(response, 400, { code: 'INVALID_CLIENT' }, origin);
    try {
      const output = await serial(async () => {
        if (closed) return { status: 503, value: { code: 'STOPPING' } };
        const saved = await secrets();
        if (request.url === '/v1/pair') {
          if (!pairing || pairing.expiresAt <= now() || !equal(String(input.code || ''), pairing.code)) {
            if (pairing && ++pairing.attempts >= 8) pairing = null;
            return { status: 401, value: { code: 'PAIRING_EXPIRED' } };
          }
          pairing = null;
          if (!saved.clients[input.clientId] && Object.keys(saved.clients).length >= 8) return { status: 409, value: { code: 'CLIENT_LIMIT' } };
          // Re-pairing the same profile must not invalidate a working token if a
          // later database transaction fails or the process exits between stores.
          const token = saved.clients[input.clientId]?.token || randomBytes(32).toString('base64url');
          const next = { clients: { ...saved.clients, [input.clientId]: { token, label: label(input.label) } } };
          // Persist authorization before accepting any tree or issuing commands.
          await secretStore.set(SECRET_REF, next);
          try { store.connect(input.clientId, label(input.label)); }
          catch (failure) {
            // A failed local transaction must not revoke an existing Chrome token.
            await secretStore.set(SECRET_REF, saved);
            throw failure;
          }
          credentials = next;
          emit(input.clientId, 'paired');
          return { status: 200, value: { token } };
        }
        const client = saved.clients[input.clientId];
        if (!client || !equal(request.headers.authorization || '', `Bearer ${client.token}`)) return { status: 401, value: { code: 'UNPAIRED' } };
        const value = store.receive(input.clientId, client.label, { nodes: input.nodes, receipt: input.receipt });
        emit(input.clientId);
        return { status: 200, value };
      });
      reply(response, output.status, output.value, origin);
    } catch {
      // Request bodies and errors can contain bookmark titles/URLs. Do not log them.
      reply(response, 400, { code: 'SYNC_REJECTED' }, origin);
    }
  }
  async function start({ force = false } = {}) {
    if (closed) throw new Error('书签同步已关闭');
    if (server?.listening) return status();
    if (starting) return starting;
    starting = (async () => {
      const saved = await secrets();
      if (!force && !Object.keys(saved.clients).length) return status();
      error = '';
      const next = http.createServer((request, response) => { void handle(request, response).catch(() => { if (!response.headersSent) reply(response, 500, { code: 'INTERNAL' }); else response.destroy(); }); });
      next.requestTimeout = 15000; next.headersTimeout = 10000; next.keepAliveTimeout = 2000;
      next.on('clientError', (_failure, socket) => { socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); });
      try {
        await new Promise((resolve, reject) => { next.once('error', reject); next.listen(port, '127.0.0.1', () => { next.removeListener('error', reject); resolve(); }); });
        server = next; boundPort = next.address().port;
        next.on('error', () => { error = '本机书签连接发生错误，请重启栖页后重试'; emit(); });
      } catch (failure) {
        error = failure.code === 'EADDRINUSE' ? '书签同步端口被占用，请关闭其他栖页实例后重试' : '无法启动本机书签连接';
        throw new Error(error);
      }
      emit(); return status();
    })().finally(() => { starting = null; });
    return starting;
  }
  async function pair() {
    await start({ force: true });
    pairing = { code: randomBytes(18).toString('base64url'), expiresAt: now() + 5 * 60_000, attempts: 0 };
    return { ...status(), code: pairing.code, expiresAt: new Date(pairing.expiresAt).toISOString() };
  }
  async function disconnect(clientId) {
    if (!uuid(clientId)) throw new Error('请选择 Chrome 配置');
    await serial(async () => {
      const saved = await secrets(), next = { clients: { ...saved.clients } };
      delete next.clients[clientId]; await secretStore.set(SECRET_REF, next); credentials = next;
      store.disconnect(clientId); emit(clientId);
    });
    return status(clientId);
  }
  async function stop() {
    closed = true; pairing = null;
    if (starting) await starting.catch(() => {});
    if (server) { const active = server; server = null; active.closeAllConnections(); await new Promise(resolve => active.close(resolve)); }
    await queue;
  }
  return { start, pair, disconnect, status, stop };
}

module.exports = { createBookmarkBridge, EXTENSION_ID, DEFAULT_PORT, SECRET_REF, MAX_BODY };
