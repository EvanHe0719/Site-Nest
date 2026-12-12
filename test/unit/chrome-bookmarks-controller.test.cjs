const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
  constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.attributes = {}; this.events = new Map(); this._value = ''; this.textContent = ''; this.classList = { toggle() {} }; }
  append(...children) { for (const child of children) { child.parentElement?.remove(child); child.parentElement = this; this.children.push(child); } }
  prepend(...children) { for (const child of [...children].reverse()) { child.parentElement?.remove(child); child.parentElement = this; this.children.unshift(child); } }
  remove(child) { this.children = this.children.filter(item => item !== child); child.parentElement = null; }
  replaceChildren(...children) { for (const child of this.children) child.parentElement = null; this.children = []; this._value = ''; this.append(...children); }
  insertBefore(child, anchor) { child.parentElement?.remove(child); child.parentElement = this; const index = this.children.indexOf(anchor); this.children.splice(index < 0 ? this.children.length : index, 0, child); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, fn) { if (!this.events.has(name)) this.events.set(name, []); this.events.get(name).push(fn); }
  async fire(name) { for (const fn of this.events.get(name) || []) await fn({ target: this, preventDefault() {} }); }
  querySelectorAll(selector) {
    const tests = selector.split(',').map(value => value.trim());
    const matches = item => tests.some(value => value.startsWith('[data-') ? Object.hasOwn(item.dataset, value.slice(6, -1).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())) : value === item.tagName);
    return this.children.flatMap(child => [...(matches(child) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  get value() { return this._value || (this.tagName === 'select' ? this.children[0]?.value || '' : ''); }
  set value(value) { this._value = String(value); }
  getClientRects() { return []; }
  focus() { this.onFocus?.(); }
  scrollIntoView() {}
}

async function harness({ deferFrames = false } = {}) {
  let focused = null;
  const frames = [], elements = [], body = new Element('body'), create = tag => { const node = new Element(tag); node.onFocus = () => { focused = node; }; elements.push(node); return node; };
  const root = create('div'); root.id = 'chromeBookmarkSyncRoot'; const mount = create('div'); mount.id = 'chromeBookmarkSitesActions'; body.append(root, mount);
  const document = { createElement: create, getElementById: id => elements.find(node => node.id === id), addEventListener() {}, hidden: false, get activeElement() { return focused || body; } };
  const clients = new Map(['a', 'b'].map(clientId => [clientId, { clientId, label: `Chrome ${clientId}`, connected: true, initialized: true, revision: 1, nodeCount: 3, pending: [], trash: [], nodes: [{ id: '0', parentId: null, title: '' }, { id: '1', parentId: '0', title: '书签栏', folderType: 'bookmarks-bar' }, { id: '2', parentId: '1', title: `书签 ${clientId}`, url: `https://${clientId}.invalid/` }] }]));
  const calls = [], subscriptions = [], controls = { failQueue: false, failRefresh: false, statusGate: null, pairCount: 0 };
  const snapshot = id => ({ running: true, clients: [...clients.values()].map(({ nodes: _nodes, pending: _pending, trash: _trash, ...summary }) => summary), detail: structuredClone(clients.get(id) || clients.get('a')) });
  const window = { siteNest: { async chromeBookmarkSync(input) {
    calls.push(structuredClone(input));
    if (input.action === 'status' && controls.statusGate) { const gate = controls.statusGate; controls.statusGate = null; gate.entered(); await gate.wait; }
    if (input.action === 'refresh' && controls.failRefresh) throw new Error('测试状态刷新失败');
    if (input.action === 'queue') {
      if (controls.failQueue) throw new Error('测试排队失败');
      const current = clients.get(input.clientId); assert.equal(input.input.revision, current.revision); current.revision++; current.pending.push({ id: 'operation', type: input.input.type, state: 'queued', title: input.input.title });
    }
    const result = snapshot(input.clientId);
    if (input.action === 'pair') { controls.pairCount++; return { ...result, code: controls.pairCount === 1 ? 'fixture-pair-code' : `fixture-pair-code-${controls.pairCount}`, expiresAt: new Date(Date.now() + 300000).toISOString() }; }
    return result;
  }, onChromeBookmarkSyncChanged(fn) { subscriptions.push(fn); } }, dispatchEvent() {} };
  const context = vm.createContext({ window, document, URL, navigator: { clipboard: { async writeText() {} } }, setInterval() {}, requestAnimationFrame(fn) { if (deferFrames) frames.push(fn); else fn(); }, CustomEvent: class { constructor(type, input) { this.type = type; this.detail = input.detail; } } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../renderer/chrome-bookmarks-sync.js'), 'utf8'), context);
  await window.QiyeChromeBookmarks.status('a');
  return { api: window.QiyeChromeBookmarks, root, mount, clients, calls, controls, node: id => document.getElementById(id), focused: () => focused, flushFrames: () => { for (const frame of frames.splice(0)) frame(); }, notify: async event => { for (const callback of subscriptions) await callback(event); } };
}

test('shared controller keeps one editor in My Sites and only connection controls in settings', async () => {
  const h = await harness();
  assert.equal(h.node('chromeSyncTree'), undefined);
  assert.equal(h.node('chromeSyncSearch'), undefined);
  assert.equal(h.node('chromeSyncAddBookmark'), undefined);
  assert.equal(h.node('chromeSyncMessage').parentElement.parentElement, h.mount);
  assert.equal(await h.api.openEditor('update', { clientId: 'b', nodeId: '2' }), true);
  assert.equal(h.node('chromeSyncTitle').value, '书签 b');
  assert.equal(h.node('chromeSyncActionScope').textContent, 'Chrome · Chrome b');
  assert.match(h.node('chromeSyncEditorHeading').textContent, /Chrome b.*编辑.*书签 b/);
  assert.equal(h.node('chromeSyncEditor').parentElement.parentElement, h.mount);
  assert.equal(h.api.getSnapshot().editingClientId, 'b');
  assert.equal(h.api.closeEditor(), true);
  assert.equal(await h.api.openEditor('disconnect', { clientId: 'a' }), true);
  assert.equal(h.node('chromeSyncEditor').parentElement, h.root);
  h.api.closeEditor();
  assert.equal(h.node('chromeSyncEditor').parentElement.parentElement, h.mount);
});

test('reading another profile does not change the current editor or discard a failed draft', async () => {
  const h = await harness(), received = [];
  h.api.subscribe(snapshot => received.push(snapshot.detail?.clientId));
  await h.api.openEditor('update', { clientId: 'b', nodeId: '2' });
  h.node('chromeSyncTitle').value = '未提交草稿';
  await h.api.status('a');
  assert.equal(h.api.getSnapshot().selectedClientId, 'b');
  assert.equal(h.api.getSnapshot('a').clientId, 'a');
  assert.equal(received.at(-1), 'a');
  assert.equal(await h.api.selectClient('a'), false);
  assert.match(h.node('chromeSyncMessage').textContent, /正在编辑.*Chrome b/);
  assert.equal(await h.api.openEditor('update', { clientId: 'a', nodeId: '2' }), false);
  assert.match(h.node('chromeSyncMessage').textContent, /正在编辑.*Chrome b/);
  assert.equal(h.node('chromeSyncActionScope').textContent, 'Chrome · Chrome b');
  h.controls.failQueue = true;
  await h.node('chromeSyncEditor').fire('submit');
  assert.equal(h.node('chromeSyncTitle').value, '未提交草稿');
  assert.equal(h.node('chromeSyncEditor').hidden, false);
  assert.equal(h.calls.at(-1).clientId, 'b');
  assert.match(h.node('chromeSyncMessage').textContent, /测试排队失败/);
});

test('new snapshots preserve inputs and require explicit revision review before queueing', async () => {
  const h = await harness();
  await h.api.openEditor('update', { clientId: 'b', nodeId: '2' });
  h.node('chromeSyncTitle').value = '我想用的名称';
  h.clients.get('b').revision++;
  h.clients.get('b').label = '工作 Chrome';
  h.clients.get('b').nodes[2].title = 'Chrome 已改名';
  await h.api.status('b');
  assert.equal(h.node('chromeSyncTitle').value, '我想用的名称');
  assert.equal(h.node('chromeSyncActionScope').textContent, 'Chrome · 工作 Chrome');
  assert.match(h.node('chromeSyncEditorHeading').textContent, /工作 Chrome.*编辑/);
  assert.equal(h.node('chromeSyncSubmit').disabled, true);
  assert.equal(h.node('chromeSyncRebase').hidden, false);
  await h.node('chromeSyncRebase').fire('click');
  assert.equal(h.node('chromeSyncSubmit').disabled, false);
  await h.node('chromeSyncEditor').fire('submit');
  assert.equal(h.calls.at(-1).input.revision, 2);
  assert.equal(h.calls.at(-1).input.title, '我想用的名称');
  assert.equal(h.node('chromeSyncEditor').hidden, true);
});

test('same-profile selection reentry from a snapshot subscriber preserves the explicit editor request', async () => {
  const h = await harness();
  await h.api.selectClient('b');
  h.clients.get('a').revision++;
  const reentered = [], stop = h.api.subscribe(snapshot => {
    if (snapshot.detail?.clientId === 'a' && h.api.getSnapshot().selectedClientId === 'b') {
      const first = h.api.selectClient('a'), second = h.api.selectClient('a');
      assert.equal(first, second, 'same-target reentry must reuse the complete selection promise');
      reentered.push(first);
    }
  });
  assert.equal(await h.api.openEditor('update', { clientId: 'a', nodeId: '2' }), true);
  assert.equal(reentered.length, 1);
  assert.equal(await reentered[0], true);
  assert.equal(h.api.getSnapshot().selectedClientId, 'a');
  assert.equal(h.api.getSnapshot().editingClientId, 'a');
  assert.equal(h.node('chromeSyncTitle').value, '书签 a');
  h.node('chromeSyncTitle').value = 'A 的草稿';
  await h.api.status('b');
  assert.equal(h.node('chromeSyncTitle').value, 'A 的草稿');
  assert.equal(h.api.getSnapshot().editingClientId, 'a');
  stop();
});

test('different-profile selection requests remain isolated by the latest selection epoch', async () => {
  const h = await harness();
  const first = h.api.selectClient('b'), second = h.api.selectClient('a');
  assert.notEqual(first, second);
  assert.deepEqual(await Promise.all([first, second]), [false, true]);
  assert.equal(h.api.getSnapshot().selectedClientId, 'a');
});

test('a different profile selected during final publication supersedes the earlier editor request', async () => {
  const h = await harness();
  await h.api.selectClient('b');
  let redirected = null;
  const stop = h.api.subscribe(snapshot => {
    if (!redirected && snapshot.detail?.clientId === 'a' && h.api.getSnapshot().selectedClientId === 'a') redirected = h.api.selectClient('b');
  });
  assert.equal(await h.api.openEditor('update', { clientId: 'a', nodeId: '2' }), false);
  assert.equal(await redirected, true);
  assert.equal(h.api.getSnapshot().selectedClientId, 'b');
  assert.equal(h.api.isEditing(), false);
  stop();
});

test('pairing prompts stay in connection settings and clear when a new Chrome profile connects', async () => {
  const h = await harness();
  await h.node('chromeSyncPair').fire('click');
  assert.match(h.node('chromeSyncConnectionMessage').textContent, /输入配对码/);
  assert.equal(h.node('chromeSyncMessage').textContent, '');
  assert.equal(h.node('chromeSyncPairCode').textContent, 'fixture-pair-code');
  h.clients.set('c', { ...structuredClone(h.clients.get('a')), clientId: 'c', label: '新 Chrome', initialized: false });
  await h.api.status('c');
  assert.equal(h.node('chromeSyncPairCode').textContent, 'fixture-pair-code', 'a snapshot alone must not be mistaken for consuming the current pairing code');
  await h.notify({ clientId: 'c', reason: 'paired' });
  assert.equal(h.node('chromeSyncPairCode').textContent, '');
  assert.doesNotMatch(h.node('chromeSyncMessage').textContent, /配对码/);
  await h.api.selectClient('c');
  assert.match(h.node('chromeSyncConnectionMessage').textContent, /已连接.*新 Chrome/);
  assert.equal(h.node('chromeSyncSiteState').textContent, '等待首次读取');
  assert.equal(h.node('chromeSyncMessage').textContent, '');
});

test('queue feedback follows offline, sent, conflict, and cleared snapshots without claiming cloud success', async () => {
  const h = await harness();
  await h.api.openEditor('update', { clientId: 'a', nodeId: '2' });
  h.node('chromeSyncTitle').value = '待同步标题';
  await h.node('chromeSyncEditor').fire('submit');
  assert.equal(h.node('chromeSyncSiteState').textContent, 'Chrome 离线');
  assert.match(h.node('chromeSyncSiteQueue').textContent, /待发送 1.*待确认 0.*需处理 0/);
  assert.match(h.node('chromeSyncMessage').textContent, /离线.*1 项修改已排队/);
  const profile = h.clients.get('a');
  profile.lastSeenAt = new Date().toISOString(); profile.pending[0].state = 'sent'; profile.revision++;
  await h.api.status('a');
  assert.equal(h.node('chromeSyncSiteState').textContent, 'Chrome 在线');
  assert.match(h.node('chromeSyncSiteQueue').textContent, /待发送 0.*待确认 1/);
  assert.match(h.node('chromeSyncMessage').textContent, /已发送.*等待 Chrome 返回/);
  profile.pending[0].state = 'conflict'; profile.revision++;
  await h.api.status('a');
  assert.match(h.node('chromeSyncSiteQueue').textContent, /需处理 1/);
  assert.match(h.node('chromeSyncMessage').textContent, /1 项需要处理/);
  profile.pending = []; profile.revision++;
  await h.api.status('a');
  assert.equal(h.node('chromeSyncSiteQueue').textContent, '暂无待处理操作');
  assert.equal(h.node('chromeSyncMessage').textContent, '');
  assert.equal(h.node('chromeBookmarkSharedActions').hidden, false);
  assert.doesNotMatch(h.node('chromeSyncSiteQueue').textContent, /成功|已同步|已完成/);
  assert.equal(h.api.getSnapshot('a').nodes[2].title, '书签 a', 'an empty pending queue alone must not imply the requested tree edit happened');
});

test('operation feedback is bound to its profile and background reads cannot leak another profile result', async () => {
  const h = await harness();
  await h.api.openEditor('update', { clientId: 'a', nodeId: '2' });
  h.controls.failQueue = true;
  await h.node('chromeSyncEditor').fire('submit');
  assert.match(h.node('chromeSyncMessage').textContent, /测试排队失败/);
  h.api.closeEditor();
  await h.api.selectClient('b');
  assert.equal(h.node('chromeSyncMessage').textContent, '');
  h.controls.failQueue = false;
  await h.api.openEditor('update', { clientId: 'b', nodeId: '2' });
  await h.node('chromeSyncEditor').fire('submit');
  assert.match(h.node('chromeSyncMessage').textContent, /已排队/);
  await h.api.selectClient('a');
  assert.match(h.node('chromeSyncMessage').textContent, /测试排队失败/);
  await h.api.status('b');
  assert.match(h.node('chromeSyncMessage').textContent, /测试排队失败/);
  assert.doesNotMatch(h.node('chromeSyncMessage').textContent, /已排队/);
  await h.api.selectClient('b');
  assert.doesNotMatch(h.node('chromeSyncMessage').textContent, /失败/);
});

test('My Sites refresh reports only the active profile and keeps drafts during fresh status reads', async () => {
  const h = await harness();
  await h.api.openEditor('update', { clientId: 'a', nodeId: '2' });
  h.node('chromeSyncTitle').value = '刷新时保留的草稿';
  await h.node('chromeSyncSiteRefresh').fire('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.at(-1).action, 'refresh');
  assert.equal(h.calls.at(-1).clientId, 'a');
  assert.equal(h.node('chromeSyncTitle').value, '刷新时保留的草稿');
  assert.equal(h.node('chromeSyncEditor').hidden, false);
  assert.match(h.node('chromeSyncMessage').textContent, /最新连接与队列状态/);
  assert.equal(h.node('chromeSyncConnectionMessage').textContent, '');
  h.api.closeEditor();
  await h.api.selectClient('b');
  assert.equal(h.node('chromeSyncMessage').textContent, '');
  await h.node('chromeSyncRefresh').fire('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.match(h.node('chromeSyncConnectionMessage').textContent, /状态已刷新/);
  assert.equal(h.node('chromeSyncMessage').textContent, '');
  await h.api.selectClient('a');
  assert.equal(h.node('chromeSyncConnectionMessage').textContent, '');
});

test('disconnect snapshots preserve queued work and replace the obsolete waiting-online message', async () => {
  const h = await harness();
  await h.api.openEditor('update', { clientId: 'b', nodeId: '2' });
  await h.node('chromeSyncEditor').fire('submit');
  h.clients.get('b').connected = false; h.clients.get('b').revision++;
  await h.api.status('b');
  assert.equal(h.node('chromeSyncSiteState').textContent, '已断开授权');
  assert.match(h.node('chromeSyncMessage').textContent, /连接已断开.*1 项修改已保留/);
  assert.match(h.node('chromeSyncSiteQueue').textContent, /待发送 1/);
});

test('a delayed animation frame cannot move focus from the URL input back to the bookmark title', async () => {
  const h = await harness({ deferFrames: true });
  await h.api.openEditor('create', { clientId: 'a', parentId: '1' });
  h.node('chromeSyncTitle').value = '栖页新增书签';
  h.node('chromeSyncUrl').focus();
  h.flushFrames();
  assert.equal(h.focused(), h.node('chromeSyncUrl'));
  h.focused().value = 'http://127.0.0.1:4174/';
  assert.equal(h.node('chromeSyncTitle').value, '栖页新增书签');
  assert.equal(h.node('chromeSyncUrl').value, 'http://127.0.0.1:4174/');
});

test('closing and reopening an editor leaves no delayed focus work that can target the old form', async () => {
  const h = await harness({ deferFrames: true });
  await h.api.openEditor('create', { clientId: 'a', parentId: '1' });
  h.api.closeEditor();
  h.node('chromeSyncSiteRefresh').focus();
  h.flushFrames();
  assert.equal(h.focused(), h.node('chromeSyncSiteRefresh'));
  await h.api.openEditor('move', { clientId: 'b', nodeId: '2' });
  h.node('chromeSyncIndex').focus();
  h.flushFrames();
  assert.equal(h.focused(), h.node('chromeSyncIndex'));
  assert.equal(h.api.getSnapshot().editingClientId, 'b');
});

test('same-profile pairing consumes the displayed code only after the explicit successful-pair event', async () => {
  const h = await harness();
  await h.node('chromeSyncPair').fire('click');
  h.clients.get('a').revision++; h.clients.get('a').lastSeenAt = new Date().toISOString();
  await h.notify({ clientId: 'a' });
  assert.equal(h.node('chromeSyncPairCode').textContent, 'fixture-pair-code');
  assert.match(h.node('chromeSyncConnectionMessage').textContent, /输入配对码/);
  await h.notify({ clientId: 'a', reason: 'paired' });
  assert.equal(h.node('chromeSyncPairCode').textContent, '');
  assert.equal(h.node('chromeSyncCopyCode').disabled, true);
  assert.match(h.node('chromeSyncConnectionMessage').textContent, /已连接.*Chrome a/);
  await h.api.status('a');
  assert.doesNotMatch(h.node('chromeSyncConnectionMessage').textContent, /输入配对码|过期/);
  assert.doesNotMatch(h.node('chromeSyncMessage').textContent, /配对码/);
});

test('a delayed old pairing status response cannot clear a newly requested pairing code or prompt', async () => {
  const h = await harness();
  await h.node('chromeSyncPair').fire('click');
  let release, entered;
  const wait = new Promise(resolve => { release = resolve; }), started = new Promise(resolve => { entered = resolve; });
  h.controls.statusGate = { wait, entered };
  const oldCompletion = h.notify({ clientId: 'a', reason: 'paired' });
  await started;
  assert.equal(h.node('chromeSyncPairCode').textContent, '');
  await h.node('chromeSyncPair').fire('click');
  assert.equal(h.node('chromeSyncPairCode').textContent, 'fixture-pair-code-2');
  assert.match(h.node('chromeSyncConnectionMessage').textContent, /输入配对码/);
  release(); await oldCompletion;
  assert.equal(h.node('chromeSyncPairCode').textContent, 'fixture-pair-code-2');
  assert.equal(h.node('chromeSyncCopyCode').disabled, false);
  assert.match(h.node('chromeSyncConnectionMessage').textContent, /输入配对码/);
  assert.doesNotMatch(h.node('chromeSyncConnectionMessage').textContent, /已连接/);
});
