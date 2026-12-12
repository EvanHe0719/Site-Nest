const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { createBookmarkBridge, EXTENSION_ID, MAX_BODY } = require('../../electron/bookmarks/bridge.cjs');
const origin = `chrome-extension://${EXTENSION_ID}`;

async function fixture() {
  const saved = new Map(), clients = new Map(), received = [], events = [];
  let clock = Date.now();
  const store = {
    list: () => [...clients.values()], get: id => clients.get(id) || null,
    connect: (clientId, label) => clients.set(clientId, { clientId, label, connected: true, lastSeenAt: new Date(clock).toISOString() }),
    disconnect: id => { if (clients.has(id)) clients.get(id).connected = false; },
    receive: (id, label, input) => { assert.equal(clients.get(id)?.connected, true); received.push({ id, label, input }); return { command: null, ackReceiptId: input.receipt?.id || null }; },
  };
  const secretStore = { get: async key => saved.get(key), set: async (key, value) => saved.set(key, structuredClone(value)) };
  const bridge = createBookmarkBridge({ store, secretStore, port: 0, now: () => clock, onChange: event => events.push(event) });
  await bridge.start({ force: true });
  const request = (route, input, headers = {}, method = 'POST') => new Promise((resolve, reject) => {
    const data = JSON.stringify(input || {}), port = bridge.status().port;
    const req = http.request({ hostname: '127.0.0.1', port, path: route, method, headers: { Origin: origin, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), ...headers } }, response => {
      let text = ''; response.on('data', chunk => { text += chunk; }); response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: text ? JSON.parse(text) : null }));
    });
    req.setTimeout(3000, () => req.destroy(new Error('Test request timeout'))); req.on('error', reject); req.end(data);
  });
  return { bridge, store, saved, secretStore, received, events, request, advance: amount => { clock += amount; } };
}

test('bookmark bridge pairs once and authenticates only the paired Chrome profile without exposing tokens in status', async t => {
  const f = await fixture(); t.after(() => f.bridge.stop()); const clientId = randomUUID();
  const pair = await f.bridge.pair();
  const connected = await f.request('/v1/pair', { code: pair.code, clientId, label: '隔离 Chrome' });
  assert.equal(connected.status, 200); assert.ok(connected.body.token.length >= 40);
  assert.deepEqual(f.events.filter(event => event.reason === 'paired'), [{ clientId, reason: 'paired' }]);
  assert.ok(!JSON.stringify(f.events).includes(pair.code));
  assert.ok(!JSON.stringify(f.events).includes(connected.body.token));
  assert.equal((await f.request('/v1/pair', { code: pair.code, clientId })).status, 401);
  const authorization = { Authorization: `Bearer ${connected.body.token}` };
  assert.equal((await f.request('/v1/sync', { clientId, nodes: [] }, authorization)).status, 200);
  assert.equal(f.received.length, 1);
  assert.equal((await f.request('/v1/sync', { clientId: randomUUID(), nodes: [] }, authorization)).status, 401);
  assert.equal((await f.request('/v1/sync', { clientId, nodes: [] }, { Authorization: 'Bearer wrong' })).status, 401);
  assert.equal(f.received.length, 1);
  assert.ok(!JSON.stringify(f.bridge.status()).includes(connected.body.token));
  await f.bridge.disconnect(clientId);
  assert.equal((await f.request('/v1/sync', { clientId, nodes: [] }, authorization)).status, 401);
  assert.equal(f.store.get(clientId).connected, false);
});

test('bookmark bridge rejects foreign origins, rebinding hosts, forbidden routes and oversized requests before processing', async t => {
  const f = await fixture(); t.after(() => f.bridge.stop()); const pair = await f.bridge.pair(), clientId = randomUUID();
  for (const headers of [{ Origin: 'https://example.com' }, { Origin: 'null' }, { Origin: '' }, { Host: `attacker.example:${f.bridge.status().port}` }]) {
    assert.equal((await f.request('/v1/pair', { clientId, code: pair.code }, headers)).status, 403);
  }
  assert.equal((await f.request('/v1/queue', {})).status, 404);
  assert.equal((await f.request('/v1/pair', {}, {}, 'GET')).status, 405);
  assert.equal((await f.request('/v1/pair', {}, { 'Content-Type': 'text/plain' })).status, 400);
  assert.equal((await f.request('/v1/pair', {}, { 'Content-Length': MAX_BODY + 1 })).status, 413);
  assert.equal(f.received.length, 0);
  assert.equal((await f.request('/v1/pair', { clientId, code: pair.code })).status, 200, 'Rejected origins cannot consume a valid pairing code');
});

test('pairing codes expire and repeated guesses invalidate them; renewal does not grant unpaired access', async t => {
  const f = await fixture(); t.after(() => f.bridge.stop()); const clientId = randomUUID();
  let pair = await f.bridge.pair(); f.advance(300001);
  assert.equal((await f.request('/v1/pair', { clientId, code: pair.code })).status, 401);
  pair = await f.bridge.pair();
  for (let index = 0; index < 8; index++) assert.equal((await f.request('/v1/pair', { clientId, code: 'wrong' })).status, 401);
  assert.equal((await f.request('/v1/pair', { clientId, code: pair.code })).status, 401);
  assert.equal((await f.request('/v1/sync', { clientId, nodes: [] })).status, 401);
  pair = await f.bridge.pair(); assert.equal((await f.request('/v1/pair', { clientId, code: pair.code })).status, 200);
});

test('an authorized extension can reconnect after app restart and receipts are routed only to its own store', async t => {
  const f = await fixture(); const clientId = randomUUID(), pair = await f.bridge.pair();
  const connected = await f.request('/v1/pair', { code: pair.code, clientId });
  await f.bridge.stop();
  const restarted = createBookmarkBridge({ store: f.store, secretStore: f.secretStore, port: 0 }); t.after(() => restarted.stop());
  await restarted.start(); assert.equal(restarted.status().running, true);
  const receipt = { id: randomUUID(), commandId: randomUUID(), status: 'applied' };
  const response = await fetch(`http://127.0.0.1:${restarted.status().port}/v1/sync`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Authorization: `Bearer ${connected.body.token}` }, body: JSON.stringify({ clientId, nodes: [], receipt }) });
  assert.equal(response.status, 200); assert.equal((await response.json()).ackReceiptId, receipt.id);
  assert.equal(f.received[0].id, clientId);
});

test('re-pairing an already connected profile emits an explicit paired event while ordinary sync does not', async t => {
  const f = await fixture(); t.after(() => f.bridge.stop()); const clientId = randomUUID();
  const first = await f.bridge.pair();
  const connected = await f.request('/v1/pair', { clientId, code: first.code });
  assert.equal(connected.status, 200);
  const next = await f.bridge.pair();
  assert.equal((await f.request('/v1/pair', { clientId, code: next.code })).status, 200);
  assert.equal(f.events.filter(event => event.reason === 'paired').length, 2);
  const authorization = { Authorization: `Bearer ${connected.body.token}` };
  assert.equal((await f.request('/v1/sync', { clientId, nodes: [] }, authorization)).status, 200);
  assert.deepEqual(f.events.at(-1), { clientId });
  assert.equal(f.events.filter(event => event.reason === 'paired').length, 2);
  assert.ok(!JSON.stringify(f.events).includes(next.code));
});

test('a failed pairing transaction never emits a successful paired notification', async t => {
  const f = await fixture(); t.after(() => f.bridge.stop()); const clientId = randomUUID();
  const pair = await f.bridge.pair();
  f.store.connect = () => { throw new Error('isolated database failure'); };
  assert.equal((await f.request('/v1/pair', { clientId, code: pair.code })).status, 400);
  assert.equal(f.events.filter(event => event.reason === 'paired').length, 0);
  assert.equal(f.bridge.status().clients.length, 0);
});
