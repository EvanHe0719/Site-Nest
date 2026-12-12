const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const helpers = require('../../renderer/chrome-bookmarks-sync.js');
const { key } = require('../../renderer/chrome-bookmarks-sites.js');

class Element {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.dataset = {}; this.attributes = {}; this.events = new Map();
    this.className = ''; this.textContent = ''; this.disabled = false;
    this.style = { setProperty() {} };
  }
  append(...children) { for (const child of children) { child.parentElement = this; this.children.push(child); } }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, callback) { if (!this.events.has(name)) this.events.set(name, []); this.events.get(name).push(callback); }
  async click() {
    assert.equal(this.disabled, false, 'The exercised control must be enabled');
    for (const callback of this.events.get('click') || []) await callback({ target: this, preventDefault() {} });
  }
}
const descendants = element => element.children.flatMap(child => [child, ...descendants(child)]);
const hasClass = (element, value) => element.className.split(/\s+/).includes(value);
const flush = () => new Promise(resolve => setImmediate(resolve));
const detail = clientId => ({
  clientId, label: `Chrome ${clientId}`, revision: 1, connected: true, initialized: true,
  nodes: [
    { id: '0', parentId: null, title: '', index: 0 },
    { id: '1', parentId: '0', title: '书签栏', index: 0, folderType: 'bookmarks-bar' },
    { id: '2', parentId: '1', title: `邮箱 ${clientId}`, index: 0, url: `https://${clientId}.invalid/` },
  ],
});

function harness(details = [], initialContext = {}) {
  const mount = new Element('div'), document = { createElement: tag => new Element(tag), getElementById: id => id === 'chromeBookmarkSitesActions' ? mount : null };
  const profiles = new Map(details.map(value => [value.clientId, value]));
  const calls = { editors: [], errors: [], navigations: [], renders: 0, selections: [], opens: [], statuses: [], searchChanges: 0 };
  const controls = { statusGate: null, statusError: null, fallbackClientId: null, statusResponse: null };
  const cache = new Map();
  const context = { groupId: 'all', query: '', filter: 'all', ...initialContext };
  let subscriber, selectedClientId = '';
  const snapshot = clientId => ({
    clients: [...profiles.values()].map(({ nodes: _nodes, ...summary }) => structuredClone(summary)),
    detail: structuredClone(profiles.get(clientId)),
  });
  const publishSnapshot = value => {
    const current = value.detail, previous = cache.get(current?.clientId);
    if (current && (!previous || current.revision >= previous.revision)) cache.set(current.clientId, current);
    subscriber?.(value);
  };
  const controller = {
    helpers,
    mountActions(target) { assert.equal(target, mount); },
    subscribe(callback) { subscriber = callback; return () => { subscriber = null; }; },
    async status(clientId) { calls.statuses.push(clientId); await controls.statusGate; if (controls.statusError) throw controls.statusError; const value = controls.statusResponse || snapshot(controls.fallbackClientId || clientId); publishSnapshot(value); return value; },
    getSnapshot(clientId) { return clientId ? cache.get(clientId) : { selectedClientId }; },
    async selectClient(clientId) { selectedClientId = clientId; calls.selections.push(clientId); return true; },
    async openEditor(type, options) { calls.editors.push({ type, options: structuredClone(options) }); return true; },
  };
  const window = { document, QiyeChromeBookmarks: controller, addEventListener() {} };
  // The controller helpers and adapter share one browser realm in production.
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../renderer/chrome-bookmarks-sites.js'), 'utf8'), vm.createContext({ window, URL, Map, Set }));
  const api = window.QiyeChromeBookmarkSites;
  api.init({
    context: () => context,
    select(groupId) { context.groupId = groupId; },
    render() { calls.renders++; },
    navigate(route) { calls.navigations.push(route); },
    error(error) { calls.errors.push(error.message); },
    searchChanged() { calls.searchChanges++; },
    icon: () => new Element('svg'),
    open(url) { calls.opens.push(url); },
  });
  return {
    api, calls, context, profiles, controls, cache,
    async publish() { if (details.length) publishSnapshot(snapshot(details[0].clientId)); await flush(); },
    grid() { const grid = new Element('div'); api.renderGrid(grid, api.plan(context)); return grid; },
    navigation() { const nav = new Element('nav'); api.renderNavigation(nav, context.groupId); return nav; },
  };
}

test('A not-yet-loaded Chrome folder never falls through to creating a local site or group', async () => {
  const h = harness([], { groupId: key('profile-a', '10') });
  let localCreates = 0;
  for (const folder of [false, true]) if (!h.api.create(folder)) localCreates++;
  assert.equal(localCreates, 0, 'Both header actions must keep their Chrome destination while the snapshot is loading');
  assert.equal(h.calls.editors.length, 0);
  assert.equal(h.calls.errors.length, 2);
  assert.ok(h.calls.errors.every(message => /Chrome.*尚未加载/.test(message)));
  h.context.groupId = 'all';
  if (!h.api.create(false)) localCreates++;
  assert.equal(localCreates, 1, 'The normal local-site action remains available outside a Chrome folder');
});

test('Same-ID Chrome cards route edits to their own profile and stay outside local bulk/drag handlers', async () => {
  const h = harness([detail('a'), detail('b')]);
  await h.publish();
  const grid = h.grid(), nodes = descendants(grid), cards = nodes.filter(node => node.dataset.chromeSiteNode);
  assert.equal(cards.length, 2);
  assert.ok(cards.every(card => card.dataset.chromeSiteNode === '2'));
  for (const clientId of ['b', 'a']) {
    const card = cards.find(node => node.dataset.chromeClientId === clientId);
    const edit = descendants(card).find(node => node.dataset.chromeSiteAction === 'update');
    assert.ok(edit, `Profile ${clientId} must have its own edit control`);
    await edit.click();
    assert.equal(h.calls.editors.at(-1).type, 'update');
    assert.equal(h.calls.editors.at(-1).options.clientId, clientId);
    assert.equal(h.calls.editors.at(-1).options.nodeId, '2');
    assert.equal(h.calls.navigations.at(-1), 'sites');
  }
  const localMutationMarkers = ['librarySiteId', 'siteDragHandle', 'siteDropGroup', 'siteLibraryGroup'];
  for (const node of nodes) for (const marker of localMutationMarkers) assert.equal(Object.hasOwn(node.dataset, marker), false, `Chrome content must not expose local mutation selector ${marker}`);
});

test('Thousands of empty Chrome folders render in bounded batches with working load-more controls', async () => {
  const profile = detail('a'); profile.nodes = profile.nodes.filter(node => !node.url);
  for (let index = 0; index < 1500; index++) profile.nodes.push({ id: String(index + 10), parentId: '1', index, title: `空目录 ${index}` });
  const h = harness([profile], { groupId: key('a', '1') });
  await h.publish();
  let grid = h.grid(), nav = h.navigation();
  assert.equal(descendants(grid).filter(node => hasClass(node, 'chrome-sites-subfolder')).length, 240);
  assert.equal(descendants(nav).filter(node => node.dataset.chromeFolderId).length, 600);
  const moreChildren = descendants(grid).find(node => node.tagName === 'button' && node.textContent.startsWith('显示更多子文件夹'));
  const moreNavigation = descendants(nav).find(node => node.tagName === 'button' && node.textContent === '显示更多文件夹');
  assert.ok(moreChildren && moreNavigation, 'Every capped folder list must offer a way to reach the remaining folders');
  assert.ok(moreChildren.dataset.siteLibraryFocus && moreNavigation.dataset.siteLibraryFocus, 'Load-more controls retain focus after rerendering');
  const before = h.calls.renders;
  await moreChildren.click(); await moreNavigation.click();
  assert.equal(h.calls.renders, before + 2);
  grid = h.grid(); nav = h.navigation();
  assert.equal(descendants(grid).filter(node => hasClass(node, 'chrome-sites-subfolder')).length, 480);
  assert.equal(descendants(nav).filter(node => node.dataset.chromeFolderId).length, 1200);
  const lastVisibleFolder = descendants(nav).filter(node => node.dataset.chromeFolderId).at(-1);
  await lastVisibleFolder.click();
  assert.equal(h.context.groupId, key('a', lastVisibleFolder.dataset.chromeFolderId), 'Newly revealed folders remain selectable');
});

test('Opening a search-result folder expands collapsed ancestors and reveals a path beyond the navigation page', async () => {
  const profile = detail('a'); profile.nodes = profile.nodes.filter(node => !node.url);
  for (let index = 0; index < 1500; index++) profile.nodes.push({ id: String(index + 10), parentId: '1', index, title: `目录 ${index}` });
  profile.nodes.push({ id: '2000', parentId: '1509', index: 0, title: '深层客户' }, { id: '2001', parentId: '2000', index: 0, title: '目标工单', url: 'https://tickets.invalid/' });
  const h = harness([profile], { query: '目标工单' }); await h.publish();
  let nav = h.navigation();
  const rootToggle = descendants(nav).find(node => node.dataset.siteLibraryFocus === `chrome-nav-toggle:${key('a', '1')}`);
  await rootToggle.click();
  nav = h.navigation();
  assert.equal(descendants(nav).filter(node => node.dataset.chromeFolderId).length, 1);
  const openFolder = descendants(h.grid()).find(node => node.dataset.chromeFolderOpen === key('a', '2000'));
  await openFolder.click();
  nav = h.navigation();
  const selected = descendants(nav).find(node => node.dataset.chromeFolderId === '2000');
  assert.ok(selected, 'Opening a deep search result must reveal its selected navigation row');
  assert.equal(selected.attributes['aria-pressed'], 'true');
  assert.ok(descendants(nav).some(node => node.dataset.chromeFolderId === '1509'), 'The parent remains visible even beyond the regular navigation page');
  assert.ok(descendants(nav).filter(node => node.dataset.chromeFolderId).length <= 603, 'Revealing a late folder must not render every preceding folder');
  assert.equal(descendants(nav).find(node => node.dataset.siteLibraryFocus === `chrome-nav-toggle:${key('a', '1')}`).attributes['aria-expanded'], 'true');
});

test('Subfolder cards reopen collapsed navigation paths and Chrome roots return to the profile', async () => {
  const profile = detail('a');
  profile.nodes.push({ id: '10', parentId: '1', index: 1, title: '客户' }, { id: '11', parentId: '10', index: 0, title: '服务' });
  const h = harness([profile], { groupId: key('a', '10') }); await h.publish();
  let nav = h.navigation();
  await descendants(nav).find(node => node.dataset.siteLibraryFocus === `chrome-nav-toggle:${key('a', '1')}`).click();
  assert.equal(descendants(h.navigation()).some(node => node.dataset.chromeFolderId === '11'), false);
  await descendants(h.grid()).find(node => node.dataset.chromeSubfolder === '11').click();
  assert.equal(descendants(h.navigation()).find(node => node.dataset.chromeFolderId === '11').attributes['aria-pressed'], 'true');
  let parent = descendants(h.grid()).find(node => node.dataset.chromeParent);
  assert.equal(parent.dataset.siteLibraryFocus, 'chrome-parent');
  await parent.click(); assert.equal(h.context.groupId, key('a', '10'));
  await descendants(h.grid()).find(node => node.dataset.chromeParent).click();
  assert.equal(h.context.groupId, key('a', '1'));
  parent = descendants(h.grid()).find(node => node.dataset.chromeParent);
  assert.equal(parent.textContent, '返回个人资料');
  await parent.click(); assert.equal(h.context.groupId, key('a'));
});

test('All Sites Chrome sections collapse independently while folder navigation and search remain available', async () => {
  const h = harness([detail('a'), detail('b')]); await h.publish();
  const changesBefore = h.calls.searchChanges;
  await descendants(h.grid()).find(node => node.dataset.chromeSectionToggle === key('a', '1')).click();
  let grid = h.grid();
  assert.equal(h.context.groupId, 'all', 'The group heading folds cards without navigating away');
  assert.equal(descendants(grid).filter(node => node.dataset.chromeSiteNode).length, 1);
  assert.equal(descendants(grid).find(node => node.dataset.chromeSiteNode).dataset.chromeClientId, 'b');
  assert.equal(descendants(grid).find(node => node.dataset.chromeSectionToggle === key('a', '1')).attributes['aria-expanded'], 'false');
  assert.ok(descendants(grid).find(node => node.dataset.chromeFolderOpen === key('a', '1')), 'Collapsed sections keep a separate folder entry');
  assert.equal(h.calls.searchChanges, changesBefore, 'Pure visual folding must not invalidate global-search contents');
  h.context.query = '邮箱 a'; grid = h.grid();
  assert.equal(descendants(grid).filter(node => node.dataset.chromeSiteNode).length, 1, 'Searching shows matching cards even if their section was collapsed');
  h.context.query = ''; grid = h.grid();
  await descendants(grid).find(node => node.dataset.chromeFolderOpen === key('a', '1')).click();
  assert.equal(h.context.groupId, key('a', '1'));
});

test('Global-search projection preserves duplicate URLs and excludes unsafe protocols with a bounded result count', async () => {
  const first = detail('a'), second = detail('b');
  first.nodes[2].url = second.nodes[2].url = 'https://same.invalid/';
  first.nodes.push({ id: '10', parentId: '1', index: 1, title: '客户资料' }, { id: '11', parentId: '10', index: 0, title: '邮箱副本', url: 'https://same.invalid/' });
  for (const [index, url] of ['javascript:alert(1)', 'data:text/html,x', 'chrome://settings', 'https://user:password@private.invalid/'].entries()) first.nodes.push({ id: `unsafe${index}`, parentId: '1', index: index + 2, title: '邮箱不安全', url });
  for (let index = 0; index < 15; index++) first.nodes.push({ id: String(100 + index), parentId: '1', index: 20 + index, title: `邮箱 ${index}`, url: `https://safe.invalid/${index}` });
  const h = harness([first, second]); await h.publish();
  assert.equal(h.api.search('   ').length, 0);
  assert.equal(h.api.search('邮箱', 0).length, 0);
  assert.equal(h.api.search('邮箱', 99).length, 10);
  assert.ok(h.api.search('邮箱', 10).every(result => helpers.safeWebUrl(result.url)));
  const duplicates = h.api.search('same.invalid', 10);
  assert.equal(duplicates.length, 3);
  assert.equal(new Set(duplicates.map(result => result.key)).size, 3);
  assert.ok(duplicates.some(result => result.folder.includes('客户资料')));
  assert.ok(duplicates.some(result => result.profileLabel === 'Chrome b'));
  assert.equal(h.api.search('书签栏 / 客户资料')[0].nodeId, '11', 'Shared path caching preserves full folder-path search');
  h.profiles.get('a').label = '新的个人资料名称'; await h.publish();
  assert.ok(h.api.search('新的个人资料名称').every(result => result.profileLabel === '新的个人资料名称'));
  assert.equal(h.api.search('Chrome a').length, 0, 'A profile rename is searchable without reusing the old label');
});

test('Opening a Chrome search result revalidates its profile, current node and exact URL', async () => {
  const h = harness([detail('a'), detail('b')]); await h.publish();
  const result = h.api.search('邮箱 b')[0];
  assert.equal(await h.api.openSearchResult(result), true);
  assert.equal(h.calls.opens.at(-1), 'https://b.invalid/');
  assert.equal(h.calls.statuses.at(-1), 'b');
  h.profiles.get('b').nodes[2].url = 'https://changed.invalid/'; h.profiles.get('b').revision++;
  assert.equal(await h.api.openSearchResult(result), false);
  assert.match(h.calls.errors.at(-1), /删除或修改/);
  h.profiles.get('b').nodes = h.profiles.get('b').nodes.filter(node => node.id !== '2'); h.profiles.get('b').revision++;
  assert.equal(await h.api.openSearchResult(result), false);
  h.controls.fallbackClientId = 'a';
  assert.equal(await h.api.openSearchResult({ ...result, url: 'https://a.invalid/' }), false, 'A bridge fallback to another profile must not open its same-ID bookmark');
  assert.equal(h.calls.opens.length, 1);
  const requests = h.calls.statuses.length;
  assert.equal(await h.api.openSearchResult({ ...result, url: 'javascript:alert(1)' }), false);
  assert.equal(h.calls.statuses.length, requests, 'Unsafe addresses are rejected before any lookup');
});

test('Stale global-search requests never steal navigation or surface errors after the user moves on', async () => {
  const h = harness([detail('a')]); await h.publish();
  const result = h.api.search('邮箱')[0]; let current = false;
  const before = h.calls.statuses.length;
  assert.equal(await h.api.openSearchResult(result, { isCurrent: () => current }), false);
  assert.equal(h.calls.statuses.length, before);
  let release; h.controls.statusGate = new Promise(resolve => { release = resolve; }); current = true;
  const opening = h.api.openSearchResult(result, { isCurrent: () => current });
  current = false; release();
  assert.equal(await opening, false);
  assert.equal(h.calls.opens.length, 0); assert.equal(h.calls.errors.length, 0);
  h.controls.statusError = new Error('延迟读取失败'); current = true;
  const failed = h.api.openSearchResult(result, { isCurrent: () => current }); current = false;
  assert.equal(await failed, false);
  assert.equal(h.calls.errors.length, 0);
});

test('Bounded global search stops before reading later bookmarks or constructing their folder paths', async () => {
  const profile = detail('a');
  profile.nodes.push({ id: '10', parentId: '1', index: 1, title: '不应读取的目录' }, { id: '11', parentId: '10', index: 0, title: '邮箱后续', url: 'https://later.invalid/' });
  const h = harness([profile]); await h.publish();
  const snapshot = h.cache.get('a'), later = snapshot.nodes.find(node => node.id === '11'), folder = snapshot.nodes.find(node => node.id === '10');
  let laterReads = 0, pathReads = 0;
  Object.defineProperty(later, 'url', { get() { laterReads++; return 'https://later.invalid/'; } });
  Object.defineProperty(folder, 'title', { get() { pathReads++; return '不应读取的目录'; } });
  const result = h.api.search('邮箱', 1);
  assert.equal(result.length, 1); assert.equal(result[0].nodeId, '2');
  assert.equal(laterReads, 0, 'Once enough matches exist, subsequent bookmark data is not scanned');
  assert.equal(pathReads, 0, 'A short title match must not build unrelated folder paths');
});

test('Late old search snapshots cannot reopen a bookmark deleted or changed in a newer snapshot', async () => {
  for (const operation of ['delete', 'change']) {
    const h = harness([detail('a')]); await h.publish();
    const result = h.api.search('邮箱')[0], old = structuredClone(h.cache.get('a'));
    let release; h.controls.statusGate = new Promise(resolve => { release = resolve; });
    h.controls.statusResponse = { clients: [{ clientId: 'a', label: 'Chrome a', revision: old.revision, connected: true, initialized: true }], detail: old };
    const opening = h.api.openSearchResult(result);
    const latest = h.profiles.get('a'); latest.revision++;
    if (operation === 'delete') latest.nodes = latest.nodes.filter(node => node.id !== '2');
    else latest.nodes.find(node => node.id === '2').url = 'https://changed.invalid/';
    await h.publish(); release();
    assert.equal(await opening, false, `A delayed revision 1 cannot undo revision 2 ${operation}`);
    assert.equal(h.calls.opens.length, 0); assert.match(h.calls.errors.at(-1), /删除或修改/);
  }
});

test('Search opening consults the newest controller cache even before the adapter receives that revision', async () => {
  const h = harness([detail('a')]); await h.publish();
  const result = h.api.search('邮箱')[0], latest = structuredClone(h.cache.get('a'));
  latest.revision = 3; latest.nodes = latest.nodes.filter(node => node.id !== '2'); h.cache.set('a', latest);
  assert.equal(await h.api.openSearchResult(result), false);
  assert.equal(h.calls.opens.length, 0); assert.match(h.calls.errors.at(-1), /删除或修改/);
});
