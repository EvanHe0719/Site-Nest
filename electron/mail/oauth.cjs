const http = require('node:http');
const { randomBytes, createHash } = require('node:crypto');
const CONFIG = {
  gmail: { authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'https://www.googleapis.com/auth/gmail.readonly' },
  microsoft: { authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', scope: 'offline_access https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/User.Read' },
};
async function jsonRequest(url, options = {}, fetchImpl = process.versions.electron ? require('electron').net.fetch : fetch) {
  const timeout = AbortSignal.timeout(20000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const response = await fetchImpl(url, { ...options, signal, redirect: 'error' });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? '邮箱授权失效或权限不足，请重新授权' : `邮件服务请求失败（HTTP ${response.status}），请稍后重试`);
  const text = await response.text();
  if (text.length > 4 * 1024 * 1024) throw new Error('邮件服务响应过大，请稍后重试');
  return JSON.parse(text);
}
async function tokens(provider, fields, signal, fetchImpl) {
  const value = await jsonRequest(CONFIG[provider].token, { method: 'POST', signal,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() }, fetchImpl);
  if (!value.access_token) throw new Error('未取得邮箱授权，请重新连接');
  return { accessToken: value.access_token, refreshToken: value.refresh_token, expiresAt: Date.now() + Number(value.expires_in || 3600) * 1000 };
}
async function refreshTokens(provider, secret, signal, fetchImpl) {
  if (!secret.refreshToken) throw new Error('请先点击“授权登录”连接邮箱');
  const fields = { grant_type: 'refresh_token', client_id: secret.clientId, refresh_token: secret.refreshToken };
  if (secret.clientSecret) fields.client_secret = secret.clientSecret;
  const next = await tokens(provider, fields, signal, fetchImpl);
  return { ...secret, ...next, refreshToken: next.refreshToken || secret.refreshToken };
}
async function authorize(provider, secret, address, openExternal, signal, fetchImpl) {
  if (!CONFIG[provider] || !secret.clientId) throw new Error('请先填写 OAuth 应用 Client ID；Gmail 也可改用应用专用密码');
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(40).toString('base64url');
  const server = http.createServer();
  let finish;
  const codePromise = new Promise((resolve, reject) => { finish = (error, code) => error ? reject(error) : resolve(code); });
  // Keep early cancellation/network errors handled until the browser opens.
  codePromise.catch(() => {});
  const abort = () => finish(new Error('邮箱授权已取消或超时'));
  const timer = setTimeout(abort, 180000);
  signal?.addEventListener('abort', abort, { once: true });
  try {
    signal?.throwIfAborted();
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const redirect = `http://${provider === 'gmail' ? '127.0.0.1' : 'localhost'}:${server.address().port}/`;
    server.on('request', (req, res) => {
      const url = new URL(req.url, redirect);
      if (req.method !== 'GET' || url.pathname !== '/' || url.searchParams.get('state') !== state) { res.writeHead(400).end('Invalid callback'); return; }
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('授权结果已收到，请返回栖页。');
      finish(url.searchParams.has('error') ? new Error('未完成邮箱授权，请重新连接') : null, url.searchParams.get('code'));
    });
    const url = new URL(CONFIG[provider].authorize);
    const fields = { client_id: secret.clientId, response_type: 'code', redirect_uri: redirect, scope: CONFIG[provider].scope,
      state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', login_hint: address, prompt: provider === 'gmail' ? 'consent' : 'select_account' };
    if (provider === 'gmail') fields.access_type = 'offline';
    for (const [key, value] of Object.entries(fields)) url.searchParams.set(key, value);
    await openExternal(url.href);
    const code = await codePromise;
    if (!code) throw new Error('授权没有返回有效代码');
    const exchange = { code, client_id: secret.clientId, redirect_uri: redirect, code_verifier: verifier, grant_type: 'authorization_code' };
    if (secret.clientSecret) exchange.client_secret = secret.clientSecret;
    return { ...secret, ...await tokens(provider, exchange, signal, fetchImpl) };
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); server.close(); server.closeAllConnections?.(); }
}
module.exports = { jsonRequest, authorize, refreshTokens };
