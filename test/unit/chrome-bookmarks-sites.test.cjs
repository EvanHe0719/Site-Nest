const test = require('node:test');
const assert = require('node:assert/strict');
const helpers = require('../../renderer/chrome-bookmarks-sync.js');
const { key, isChromeGroup, buildProfile, planProfiles, folderPath, planNavigation } = require('../../renderer/chrome-bookmarks-sites.js');

const fixture = (clientId = 'profile-a', label = '工作 Chrome') => ({
  clientId, label, revision: 7, connected: true, initialized: true,
  nodes: [
    { id: '0', parentId: null, index: 0, title: '' },
    { id: '1', parentId: '0', index: 0, title: '', folderType: 'bookmarks-bar' },
    { id: '2', parentId: '0', index: 1, title: '', folderType: 'other' },
    { id: '10', parentId: '1', index: 1, title: '工作' },
    { id: '11', parentId: '10', index: 3, title: '待整理' },
    { id: '12', parentId: '10', index: 0, title: '客户' },
    { id: '13', parentId: '1', index: 0, title: '个人' },
    { id: '20', parentId: '10', index: 2, title: '邮箱', url: 'https://example.com/mail' },
    { id: '21', parentId: '10', index: 1, title: '邮箱副本', url: 'https://example.com/mail' },
    { id: '22', parentId: '12', index: 0, title: '服务门户', url: 'https://support.invalid/portal' },
    { id: '23', parentId: '2', index: 0, title: '文档', url: 'https://docs.invalid/' },
  ],
});
const build = detail => buildProfile(detail, helpers);
const bookmarkIds = plan => plan.sections.flatMap(section => section.bookmarks.map(node => node.id));
const freeze = value => { for (const child of Object.values(value)) if (child && typeof child === 'object') freeze(child); return Object.freeze(value); };

test('Chrome group keys distinguish profiles, folders and local library group identifiers', () => {
  assert.equal(key('profile-a', '10'), key('profile-a', '10'));
  assert.notEqual(key('profile-a', '10'), key('profile-b', '10'));
  assert.notEqual(key('profile-a'), key('profile-a', '0'));
  assert.notEqual(key('ab', 'c'), key('a', 'bc'));
  assert.match(key('profile-a', '10'), /^[a-zA-Z0-9_-]+$/);
  assert.equal(isChromeGroup(key('profile-a', '10')), true);
  for (const local of ['all', 'ungrouped', 'personal', null, 1]) assert.equal(isChromeGroup(local), false);
});

test('Chrome profile model retains nested empty folders, native sibling order and duplicate bookmarks', () => {
  const profile = build(fixture());
  assert.equal(profile.root.id, '0');
  assert.equal(profile.byId.get('11').parentId, '10');
  assert.equal(profile.byId.get('11').title, '待整理');
  assert.deepEqual(profile.children.get('1').map(node => node.id), ['13', '10']);
  assert.deepEqual(profile.children.get('10').map(node => node.id), ['12', '21', '20', '11']);
  assert.equal(profile.bookmarks.length, 4);
  assert.equal(profile.bookmarks.filter(node => node.url === 'https://example.com/mail').length, 2);
  assert.equal(profile.counts.get('10'), 3, 'Folder counts include descendants without deduplicating URLs');
  assert.equal(profile.counts.get('11') || 0, 0);
  assert.equal(profile.pathFor(profile.byId.get('22')), '书签栏 / 工作 / 客户');
  assert.equal(profile.pathFor(profile.byId.get('11')), '书签栏 / 工作 / 待整理');
});

test('Bookmarks in one folder share its display and normalized search path cache', () => {
  const labels = [], profile = buildProfile(fixture(), { ...helpers, nodeLabel(node) { labels.push(node.id); return helpers.nodeLabel(node); } });
  assert.equal(profile.pathFor(profile.byId.get('20')), '书签栏 / 工作');
  const firstReads = labels.length;
  assert.equal(profile.pathFor(profile.byId.get('21')), '书签栏 / 工作');
  assert.equal(profile.pathFor(profile.byId.get('10')), '书签栏 / 工作');
  assert.equal(profile.searchPathFor(profile.byId.get('20')), '书签栏 / 工作');
  assert.equal(profile.searchPathFor(profile.byId.get('21')), '书签栏 / 工作');
  assert.equal(labels.length, firstReads, 'Sibling bookmarks must not rebuild the same folder path');
  assert.equal(profile.pathFor(profile.byId.get('22')), '书签栏 / 工作 / 客户');
  const updated = fixture(); updated.nodes.find(node => node.id === '10').title = '新工作'; updated.revision++;
  assert.equal(build(updated).pathFor(updated.nodes.find(node => node.id === '20')), '书签栏 / 新工作', 'A new snapshot receives a fresh path cache');
});

test('Selecting a Chrome folder shows its direct bookmarks in native order and preserves an empty-folder selection', () => {
  const profile = build(fixture());
  const direct = planProfiles([profile], { groupId: key('profile-a', '10') });
  assert.equal(direct.selected.folder.id, '10');
  assert.equal(direct.count, 2);
  assert.deepEqual(bookmarkIds(direct), ['21', '20']);
  const empty = planProfiles([profile], { groupId: key('profile-a', '11') });
  assert.equal(empty.selected.folder.id, '11');
  assert.equal(empty.count, 0);
  assert.equal(empty.hasContent, true, 'An empty Chrome folder still needs its folder controls and add action');
  assert.deepEqual(empty.sections, []);
});

test('Shared search matches bookmark names, URLs, profile labels and full Chrome folder paths', () => {
  const profile = build(fixture());
  assert.deepEqual(bookmarkIds(planProfiles([profile], { query: '服务门户' })), ['22']);
  assert.deepEqual(bookmarkIds(planProfiles([profile], { query: '  EXAMPLE.COM/MAIL  ' })), ['21', '20']);
  assert.deepEqual(bookmarkIds(planProfiles([profile], { query: '书签栏 / 工作 / 客户' })), ['22']);
  assert.equal(planProfiles([profile], { query: '工作 Chrome' }).count, 4);
  assert.equal(planProfiles([profile], { query: '不存在的站点' }).hasContent, false);
});

test('Searching within a folder includes nested matches and excludes unrelated branches', () => {
  const profile = build(fixture());
  const descendants = planProfiles([profile], { groupId: key('profile-a', '10'), query: '工作' });
  assert.equal(descendants.count, 3);
  assert.deepEqual(new Set(bookmarkIds(descendants)), new Set(['20', '21', '22']));
  assert.equal(planProfiles([profile], { groupId: key('profile-a', '10'), query: '文档' }).count, 0);
  assert.equal(planProfiles([profile], { groupId: profile.key, query: '文档' }).count, 1, 'Profile-wide search includes its other-bookmarks root');
});

test('Two Chrome profiles with the same native node IDs remain separate in selection and search', () => {
  const first = build(fixture()), second = build(fixture('profile-b', '个人 Chrome'));
  const all = planProfiles([first, second]);
  assert.equal(all.count, 8);
  assert.equal(all.total, 8);
  assert.equal(all.sections.filter(section => section.profile === first).flatMap(section => section.bookmarks).length, 4);
  assert.equal(all.sections.filter(section => section.profile === second).flatMap(section => section.bookmarks).length, 4);
  const selected = planProfiles([first, second], { groupId: key('profile-b', '10') });
  assert.equal(selected.selected.profile, second);
  assert.equal(selected.selected.folder, second.byId.get('10'));
  assert.equal(selected.count, 2);
  assert.ok(selected.sections.every(section => section.profile === second));
  assert.ok(planProfiles([first, second], { query: '个人 Chrome' }).sections.every(section => section.profile === second));
});

test('Local group and local-only filters never mix Chrome nodes into local site results', () => {
  const profile = build(fixture());
  for (const groupId of ['ungrouped', 'local-group']) {
    const plan = planProfiles([profile], { groupId });
    assert.equal(plan.selected, null);
    assert.equal(plan.count, 0);
    assert.equal(plan.hasContent, false);
  }
  for (const filter of ['pinned', 'custom']) {
    assert.equal(planProfiles([profile], { filter }).count, 0);
    const selected = planProfiles([profile], { groupId: key('profile-a', '10'), filter });
    assert.equal(selected.count, 0);
    assert.equal(selected.selected.folder.id, '10', 'Changing a filter must not discard the selected Chrome folder');
  }
});

test('Chrome projection and filtering do not mutate the stored snapshot, bookmark order or fields', () => {
  const detail = freeze(fixture()), before = JSON.stringify(detail), profile = build(detail);
  const originalBookmarkOrder = profile.bookmarks.map(node => node.id);
  for (const options of [{}, { query: '工作' }, { groupId: key('profile-a', '10') }, { filter: 'custom' }]) planProfiles([profile], options);
  assert.equal(JSON.stringify(detail), before);
  assert.deepEqual(profile.bookmarks.map(node => node.id), originalBookmarkOrder);
});

test('No connected profiles produces a stable empty plan without a false Chrome selection', () => {
  assert.deepEqual(planProfiles([]), { selected: null, sections: [], count: 0, total: 0, hasContent: false });
});

test('Large-folder navigation includes only the page and selected ancestry, with profile-scoped paths', () => {
  const source = fixture(), other = build(fixture('profile-b'));
  for (let index = 0; index < 49000; index++) source.nodes.push({ id: String(1000 + index), parentId: '2', index, title: `文件夹 ${index}` });
  source.nodes.push({ id: 'deep', parentId: '49999', index: 0, title: '深层目标' });
  const profile = build(source), selected = key('profile-a', 'deep');
  assert.deepEqual(folderPath(profile, selected).map(node => node.id), ['2', '49999', 'deep']);
  const plan = planNavigation([other, profile], selected, new Set(), 600);
  assert.equal(plan.hasMore, true);
  assert.ok(plan.rows.length <= 603, 'A late selection must not expand tens of thousands of navigation rows');
  assert.ok(plan.rows.some(row => row.profile === profile && row.folder.id === '49999'));
  assert.ok(plan.rows.some(row => row.profile === profile && row.folder.id === 'deep' && row.depth === 2));
  assert.equal(plan.rows.some(row => row.profile === other && row.folder.id === 'deep'), false);
});
