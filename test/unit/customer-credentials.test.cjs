const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { DEFAULT_CUSTOMER_BASE_URL: baseUrl } = require('../../electron/sites/customer-directory.cjs');
const { listCustomerCredentials, readCustomerCredentialSecret } = require('../../electron/sites/customer-credentials.cjs');

const row = () => ({ id: 21, customerId: 169, name: '测试 SAP 账号', type: 'SAP', loginName: 'fixture-user',
  loginUrl: 'https://example.invalid/login', environmentId: 6, environmentName: '测试环境', environmentType: '测试环境',
  scopeType: 'ACCOUNT', accountNames: ['隔离账套'], status: '启用', hasSecret: true });
const response = (value, status = 200) => ({ status, ok: status >= 200 && status < 300, text: async () => JSON.stringify(value) });

function fixture({ rows = [row()], token = 'isolated-fixture-token', status = 200, fetchImpl, href = baseUrl } = {}) {
  const wc = new EventEmitter(), calls = [];
  wc.href = href; wc.destroyed = false;
  wc.isDestroyed = () => wc.destroyed; wc.getURL = () => wc.href;
  const location = { get href() { return wc.href; }, get origin() { return new URL(wc.href).origin; } };
  wc.executeJavaScript = script => vm.runInNewContext(script, {
    location, URL, AbortController, TextDecoder, setTimeout, clearTimeout,
    localStorage: { getItem(key) { assert.equal(key, 'handover_token'); return token; } },
    fetch: async (url, options) => {
      calls.push({ url, options });
      if (fetchImpl) return fetchImpl(url, options, calls.length);
      return response(options.method === 'GET' ? rows : { secret: 'isolated-secret' }, status);
    },
  });
  return { wc, calls };
}

test('Customer credential list returns only bounded current-customer metadata, never token or secret fields', async () => {
  const { wc, calls } = fixture({ rows: [
    { ...row(), secret: 'must-not-return', token: 'must-not-return', notes: 'must-not-return', downloadUrl: 'must-not-return' },
    { ...row(), name: '重复' }, { ...row(), id: 22, customerId: 170 },
    { ...row(), id: 23, name: '控制\u202e字符' },
    { ...row(), id: 24, loginUrl: 'javascript:alert(1)', loginName: 'bad\nvalue' },
  ] });
  const value = await listCustomerCredentials(wc, { customerId: 169 });
  assert.equal(value.status, 'ok'); assert.equal(value.items.length, 2);
  assert.deepEqual(value.items[0], { ...row(), id: '21', customerId: '169', environmentId: '6', port: null });
  assert.equal(value.items[1].loginUrl, ''); assert.equal(value.items[1].loginName, '');
  assert.equal(JSON.stringify(value).includes('must-not-return'), false);
  assert.equal(JSON.stringify(value).includes('isolated-fixture-token'), false);
  const url = new URL(calls[0].url);
  assert.equal(url.origin, 'http://127.0.0.1:4174');
  assert.equal(url.pathname, '/api/credential-vault/credentials');
  assert.deepEqual([...url.searchParams], [['customerId', '169']]);
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer isolated-fixture-token');
  assert.equal(calls[0].options.credentials, 'same-origin');
  assert.equal(calls[0].options.redirect, 'error'); assert.equal(calls[0].options.cache, 'no-store');
  assert.equal(wc.listenerCount('did-start-navigation'), 0); assert.equal(wc.listenerCount('destroyed'), 0);
});

test('credential list bounds rows and field lengths and rejects embedded-credential addresses', async () => {
  const rows = Array.from({ length: 205 }, (_, i) => ({ ...row(), id: i + 1 }));
  rows[0].loginUrl = 'https://user:secret@example.invalid/';
  rows[0].type = 'x'.repeat(121); rows[0].accountNames = Array(55).fill('账套');
  const value = await listCustomerCredentials(fixture({ rows }).wc, { customerId: '169' });
  assert.equal(value.status, 'ok'); assert.equal(value.items.length, 200); assert.equal(value.truncated, true);
  assert.equal(value.items[0].loginUrl, ''); assert.equal(value.items[0].type, '');
  assert.equal(value.items[0].accountNames.length, 50);
});

test('Customer server addresses remain display text and ports retain their actual separate field', async () => {
  const addresses = ['192.0.2.10', 'SAP-SERVER', 'SQL-SERVER\\INSTANCE01', 'server.example.invalid:1433', 'https://example.invalid/login'];
  const rows = addresses.map((loginUrl, index) => ({ ...row(), id: index + 1, loginUrl, port: index ? '1433' : 3389 }));
  const value = await listCustomerCredentials(fixture({ rows }).wc, { customerId: 169 });
  assert.deepEqual(value.items.map(item => item.loginUrl), addresses);
  assert.deepEqual(value.items.map(item => item.port), [3389, 1433, 1433, 1433, 1433]);
  const rejected = ['javascript:alert(1)', 'DATA:text/html,test', 'vbscript:msgbox(1)', 'file:///secret',
    'https://user:password@example.invalid/', '//user:password@example.invalid/', 'user:password@example.invalid',
    'x'.repeat(501), 'server\nname'];
  const invalidPorts = [0, 65536, -1, 1.5, '1e2', '', null, {}, 'not-a-port'];
  const invalid = await listCustomerCredentials(fixture({ rows: rejected.map((loginUrl, index) => ({
    ...row(), id: index + 1, loginUrl, port: invalidPorts[index],
  })) }).wc, { customerId: 169 });
  assert.equal(invalid.items.length, rejected.length);
  for (const item of invalid.items) { assert.equal(item.loginUrl, ''); assert.equal(item.port, null); }
});

test('invalid IDs, actions, base URLs and unrelated origins never issue requests', async () => {
  const { wc, calls } = fixture();
  for (const customerId of ['', 0, -1, 1.5, '01', '1e2', '169&other=1', 2147483648, {}, null]) {
    assert.equal((await listCustomerCredentials(wc, { customerId })).status, 'invalid-request');
  }
  assert.equal((await listCustomerCredentials(wc, { customerId: 169, baseUrl: `${baseUrl}&token=x` })).status, 'invalid-base-url');
  assert.equal((await readCustomerCredentialSecret(wc, { customerId: 169, credentialId: '21/reveal', action: 'reveal' })).status, 'invalid-request');
  assert.equal((await readCustomerCredentialSecret(wc, { customerId: 169, credentialId: 21, action: 'delete' })).status, 'invalid-request');
  wc.href = 'https://desk.zoho.com.cn/';
  assert.equal((await listCustomerCredentials(wc, { customerId: 169 })).status, 'stale-page');
  assert.equal(calls.length, 0);
});

test('missing session and API failures return finite states without server details', async () => {
  for (const [options, status] of [
    [{ token: '' }, 'login-required'], [{ status: 401 }, 'login-required'], [{ status: 403 }, 'forbidden'],
    [{ status: 404 }, 'not-found'], [{ status: 500 }, 'offline'],
    [{ fetchImpl: () => response({ secret: 'server-detail' }) }, 'invalid-response'],
    [{ fetchImpl: () => ({ status: 200, ok: true, text: async () => '<html>server-detail</html>' }) }, 'invalid-response'],
    [{ fetchImpl: () => { throw new Error('server-detail'); } }, 'offline'],
  ]) {
    const { wc, calls } = fixture(options);
    const value = await listCustomerCredentials(wc, { customerId: 169 });
    assert.equal(value.status, status); assert.deepEqual(value.items, []);
    assert.equal(JSON.stringify(value).includes('server-detail'), false);
    if (options.token === '') assert.equal(calls.length, 0);
    assert.equal(wc.listenerCount('did-start-navigation'), 0);
  }
});

test('reveal and copy refresh ownership and call their exact audited POST endpoints', async () => {
  for (const action of ['reveal', 'copy']) {
    const { wc, calls } = fixture();
    const value = await readCustomerCredentialSecret(wc, { customerId: '169', credentialId: '21', action });
    assert.equal(value.status, 'ok'); assert.equal(value.secret, 'isolated-secret');
    assert.equal(JSON.stringify(value).includes('isolated-fixture-token'), false);
    assert.deepEqual(calls.map(call => [new URL(call.url).pathname, call.options.method]), [
      ['/api/credential-vault/credentials', 'GET'], [`/api/credentials/21/${action}`, 'POST'],
    ]);
    assert.equal(calls[1].options.redirect, 'error'); assert.equal(calls[1].options.cache, 'no-store');
    assert.equal(calls[1].options.body, undefined);
  }
});

test('a missing, moved or no-secret credential cannot reach the secret POST endpoint', async () => {
  for (const rows of [[], [{ ...row(), customerId: 170 }], [{ ...row(), id: 22 }], [{ ...row(), hasSecret: false }]]) {
    const { wc, calls } = fixture({ rows });
    const value = await readCustomerCredentialSecret(wc, { customerId: 169, credentialId: 21, action: 'reveal' });
    assert.equal(value.status, 'not-found'); assert.equal(Object.hasOwn(value, 'secret'), false);
    assert.equal(calls.length, 1); assert.equal(calls[0].options.method, 'GET');
  }
});

test('secret responses honor permission failures and reject malformed or oversized secrets', async () => {
  for (const [secretResponse, status] of [
    [response({ secret: 'server-detail' }, 401), 'login-required'],
    [response({ secret: 'server-detail' }, 403), 'forbidden'],
    [response({ secret: null }), 'invalid-response'], [response({ secret: 'x'.repeat(32769) }), 'invalid-response'],
  ]) {
    const { wc } = fixture({ fetchImpl: (_url, options) => options.method === 'GET' ? response([row()]) : secretResponse });
    const value = await readCustomerCredentialSecret(wc, { customerId: 169, credentialId: 21, action: 'copy' });
    assert.equal(value.status, status); assert.equal(Object.hasOwn(value, 'secret'), false);
    assert.equal(JSON.stringify(value).includes('server-detail'), false);
  }
});

test('response size is bounded both for streamed responses and plain-text fallbacks', async () => {
  for (const reply of [
    new Response('x'.repeat(1024 * 1024 + 1)),
    { status: 200, ok: true, text: async () => 'x'.repeat(1024 * 1024 + 1) },
  ]) {
    const { wc } = fixture({ fetchImpl: () => reply });
    assert.equal((await listCustomerCredentials(wc, { customerId: 169 })).status, 'invalid-response');
  }
});

test('navigation rejects pending credentials even after returning to the same URL, and releases listeners', async () => {
  let release;
  const { wc } = fixture({ fetchImpl: () => new Promise(resolve => { release = resolve; }) });
  const pending = listCustomerCredentials(wc, { customerId: 169, timeoutMs: 50 });
  await new Promise(resolve => setImmediate(resolve));
  wc.emit('did-start-navigation', {}, baseUrl, false, true);
  const value = await pending;
  release(response([row()]));
  assert.equal(value.status, 'stale-page'); assert.deepEqual(value.items, []);
  assert.equal(wc.listenerCount('did-start-navigation'), 0); assert.equal(wc.listenerCount('destroyed'), 0);
});

test('navigation during secret response discards the secret while subframe navigation does not invalidate metadata', async () => {
  let release;
  const { wc } = fixture({ fetchImpl: (_url, options) => options.method === 'GET'
    ? response([row()]) : new Promise(resolve => { release = resolve; }) });
  const pending = readCustomerCredentialSecret(wc, { customerId: 169, credentialId: 21, action: 'reveal', timeoutMs: 50 });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof release, 'function');
  wc.emit('did-start-navigation', {}, baseUrl, false, true);
  const value = await pending; release(response({ secret: 'must-not-return' }));
  assert.equal(value.status, 'stale-page'); assert.equal(Object.hasOwn(value, 'secret'), false);
  const subframe = fixture({ fetchImpl: async () => {
    subframe.wc.emit('did-start-navigation', {}, 'https://frame.invalid', false, false);
    return response([row()]);
  } });
  assert.equal((await listCustomerCredentials(subframe.wc, { customerId: 169 })).status, 'ok');
});

test('timeouts bound network waits and an unresponsive renderer and always release listeners', async () => {
  const { wc } = fixture({ fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  }) });
  assert.equal((await listCustomerCredentials(wc, { customerId: 169, timeoutMs: 50 })).status, 'timeout');
  wc.executeJavaScript = () => new Promise(() => {});
  assert.equal((await listCustomerCredentials(wc, { customerId: 169, timeoutMs: 50 })).status, 'timeout');
  assert.equal(wc.listenerCount('did-start-navigation'), 0); assert.equal(wc.listenerCount('destroyed'), 0);
});
