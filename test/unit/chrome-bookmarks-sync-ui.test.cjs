const test = require('node:test');
const assert = require('node:assert/strict');
const { safeWebUrl, writableFolder, editableNode, canPurgeTrash, subtreeIds, visibleTree, createSnapshotCache } = require('../../renderer/chrome-bookmarks-sync.js');

const fixture = () => [
  { id: '0', parentId: null, title: '' },
  { id: '1', parentId: '0', title: '书签栏', folderType: 'bookmarks-bar' },
  { id: '2', parentId: '1', title: '工作', index: 0 },
  { id: '3', parentId: '2', title: '工单', url: 'https://example.invalid/tickets', index: 0 },
  { id: '4', parentId: '1', title: '组织配置', unmodifiable: 'managed', index: 1 },
  { id: '5', parentId: '4', title: '公司入口', url: 'https://managed.invalid', index: 0 },
  { id: '6', parentId: '1', title: '资料', url: 'https://example.invalid/docs', index: 2 },
];

test('bookmark UI only opens HTTP(S) addresses without embedded credentials', () => {
  assert.equal(safeWebUrl('https://example.invalid/a?x=1'), 'https://example.invalid/a?x=1');
  for (const url of ['javascript:alert(1)', 'data:text/html,hello', 'file:///C:/secret', 'chrome://settings', 'https://user:secret@example.invalid', 'bad url']) assert.equal(safeWebUrl(url), '');
});

test('bookmark UI protects special roots and inherited managed folders while allowing root children', () => {
  const nodes = fixture(), byId = new Map(nodes.map(node => [node.id, node]));
  assert.equal(writableFolder(byId.get('0'), byId), false);
  assert.equal(writableFolder(byId.get('1'), byId), true);
  assert.equal(editableNode(byId.get('1'), byId), false);
  assert.equal(editableNode(byId.get('2'), byId), true);
  assert.equal(writableFolder(byId.get('4'), byId), false);
  assert.equal(editableNode(byId.get('5'), byId), false);
  const readOnly = { ...byId.get('2'), readOnly: true };
  assert.equal(writableFolder(readOnly, byId), false);
});

test('bookmark search includes the matching leaf with its ancestor path without unrelated branches', () => {
  const nodes = fixture();
  assert.deepEqual(visibleTree(nodes, new Set(), 'tickets').map(item => [item.node.id, item.depth]), [['1', 0], ['2', 1], ['3', 2]]);
  assert.deepEqual(visibleTree(nodes, new Set(['1'])).map(item => item.node.id), ['1', '2', '4', '6']);
  assert.deepEqual(visibleTree(nodes, new Set(), '不存在'), []);
});

test('bookmark deletion counts the entire subtree and does not loop on malformed cycles', () => {
  assert.deepEqual([...subtreeIds(fixture(), '2')], ['2', '3']);
  assert.deepEqual([...subtreeIds([{ id: 'a', parentId: 'b' }, { id: 'b', parentId: 'a' }], 'a')], ['a', 'b']);
  const nodes = fixture(); nodes.push({ id: '1', parentId: '3', title: 'malformed' });
  assert.ok(visibleTree(nodes, new Set(['1', '2', '3'])).length <= nodes.length);
});

test('bookmark recovery cleanup permits confirmed local copies but blocks uncertain and referenced operations', () => {
  assert.equal(canPurgeTrash({ id: 't1', status: 'deleted' }), true);
  assert.equal(canPurgeTrash({ id: 't1', status: 'restored' }), true);
  for (const status of ['reserved', 'uncertain']) assert.equal(canPurgeTrash({ id: 't1', status }), false);
  assert.equal(canPurgeTrash({ id: 't1', status: 'deleted' }, [{ trashId: 't1', state: 'queued' }]), false);
  assert.equal(canPurgeTrash({ id: 't1', status: 'deleted' }, [{ trashId: 'other', state: 'queued' }]), true);
});

test('shared bookmark controller caches separate profiles without cross-profile node collisions', () => {
  const cache = createSnapshotCache();
  cache.accept({ detail: { clientId: 'profile-a', revision: 3, nodes: [{ id: '1', title: 'A' }] }, clients: [] });
  cache.accept({ detail: { clientId: 'profile-b', revision: 5, nodes: [{ id: '1', title: 'B' }] }, clients: [] });
  assert.equal(cache.get('profile-a').nodes[0].title, 'A');
  assert.equal(cache.get('profile-b').nodes[0].title, 'B');
  assert.equal(cache.get('missing'), null);
});

test('shared bookmark controller ignores stale details and never attaches a newer revision to an old tree', () => {
  const cache = createSnapshotCache();
  cache.accept({ detail: { clientId: 'profile-a', revision: 3, connected: true, nodes: [{ id: '1', title: 'new' }] }, clients: [] });
  cache.accept({ detail: { clientId: 'profile-a', revision: 2, connected: true, nodes: [{ id: '1', title: 'old' }] }, clients: [{ clientId: 'profile-a', revision: 2, connected: true }] });
  assert.equal(cache.get('profile-a').revision, 3);
  assert.equal(cache.get('profile-a').nodes[0].title, 'new');
  cache.accept({ clients: [{ clientId: 'profile-a', revision: 4, connected: false }] });
  assert.equal(cache.get('profile-a').revision, 3, 'a summary cannot authorize an edit against an unseen tree revision');
  cache.accept({ clients: [{ clientId: 'profile-a', revision: 3, connected: false }] });
  assert.equal(cache.get('profile-a').connected, false);
  assert.equal(cache.get('profile-a').nodes[0].title, 'new');
});
