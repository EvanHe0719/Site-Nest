(function (scope) {
  const prefix = 'chrome_';
  const key = (clientId, nodeId = '') => prefix + Array.from(String(clientId) + '\0' + String(nodeId), char => char.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  const isChromeGroup = value => typeof value === 'string' && value.startsWith(prefix);
  function buildProfile(detail, helpers) {
    const nodes = detail.nodes || [], byId = new Map(nodes.map(node => [node.id, node])), children = new Map(), counts = new Map(), paths = new Map(), searchPaths = new Map(), folderByGroupKey = new Map();
    for (const node of nodes) {
      if (!node.url) folderByGroupKey.set(key(detail.clientId, node.id), node);
      if (!children.has(node.parentId)) children.set(node.parentId, []);
      children.get(node.parentId).push(node);
      if (node.url) {
        let parent = byId.get(node.parentId); const seen = new Set();
        while (parent && !seen.has(parent.id)) { seen.add(parent.id); counts.set(parent.id, (counts.get(parent.id) || 0) + 1); parent = byId.get(parent.parentId); }
      }
    }
    for (const values of children.values()) values.sort((a, b) => a.index - b.index);
    const pathFor = node => {
      if (!node) return '';
      const folder = node.url ? byId.get(node.parentId) : node;
      if (!folder) return '';
      if (paths.has(folder.id)) return paths.get(folder.id);
      const parts = [], seen = new Set(); let current = folder;
      while (current && current.parentId != null && !seen.has(current.id)) { seen.add(current.id); parts.unshift(helpers.nodeLabel(current)); current = byId.get(current.parentId); }
      const result = parts.join(' / '); paths.set(folder.id, result); return result;
    };
    const searchPathFor = node => {
      const folderId = node.url ? node.parentId : node.id;
      if (!searchPaths.has(folderId)) searchPaths.set(folderId, pathFor(node).toLocaleLowerCase());
      return searchPaths.get(folderId);
    };
    const root = nodes.find(node => node.parentId == null);
    return { detail, byId, children, counts, pathFor, searchPathFor, root, folderByGroupKey, key: key(detail.clientId), label: detail.label || 'Chrome', bookmarks: nodes.filter(node => node.url) };
  }
  function planProfiles(profiles, { groupId = 'all', query = '', filter = 'all' } = {}) {
    const search = query.trim().toLocaleLowerCase(), sections = [];
    let selected = null, count = 0;
    for (const profile of profiles) {
      const folder = profile.folderByGroupKey.get(groupId);
      const active = groupId === profile.key || Boolean(folder);
      if (active) selected = { profile, folder: folder || profile.root };
      if (filter !== 'all' || (groupId !== 'all' && !active)) continue;
      const descendants = new Set();
      if (active && search) {
        const queue = [folder || profile.root];
        for (let position = 0; position < queue.length; position++) { const node = queue[position]; if (!node || descendants.has(node.id)) continue; descendants.add(node.id); queue.push(...(profile.children.get(node.id) || [])); }
      }
      const matches = profile.bookmarks.filter(node => {
        if (active && (search ? !descendants.has(node.id) : node.parentId !== (folder || profile.root)?.id)) return false;
        return !search || `${node.title} ${node.url} ${profile.pathFor(node)} ${profile.label}`.toLocaleLowerCase().includes(search);
      });
      count += matches.length;
      const groups = new Map();
      for (const node of matches) { if (!groups.has(node.parentId)) groups.set(node.parentId, []); groups.get(node.parentId).push(node); }
      for (const [parentId, bookmarks] of groups) sections.push({ profile, folder: profile.byId.get(parentId), bookmarks: bookmarks.sort((a, b) => a.index - b.index) });
    }
    return { selected, sections, count, total: profiles.reduce((sum, profile) => sum + profile.bookmarks.length, 0), hasContent: Boolean(selected) || count > 0 };
  }
  function folderPath(profile, groupId) {
    const path = [], seen = new Set(); let folder = profile.folderByGroupKey.get(groupId);
    while (folder && folder.parentId != null && !seen.has(folder.id)) { seen.add(folder.id); path.unshift(folder); folder = profile.byId.get(folder.parentId); }
    return path;
  }
  function planNavigation(profiles, selectedGroup, collapsed, limit = 600) {
    const rows = []; let regularCount = 0, hasMore = false;
    for (const profile of profiles) {
      const required = new Set(folderPath(profile, selectedGroup).map(folder => folder.id)), visited = new Set();
      const walk = (parentId, depth) => {
        for (const folder of profile.children.get(parentId) || []) {
          if (folder.url || visited.has(folder.id)) continue;
          visited.add(folder.id);
          if (regularCount >= limit && !required.has(folder.id)) { hasMore = true; continue; }
          if (regularCount < limit) regularCount++;
          rows.push({ profile, folder, depth });
          if (!collapsed.has(key(profile.detail.clientId, folder.id))) walk(folder.id, depth + 1);
        }
      };
      walk(profile.root?.id, 0);
    }
    return { rows, hasMore };
  }
  const exported = { key, isChromeGroup, buildProfile, planProfiles, folderPath, planNavigation };
  if (typeof module === 'object' && module.exports) module.exports = exported;
  if (!scope?.document) return;
  const doc = scope.document, controller = scope.QiyeChromeBookmarks;
  if (!controller) return;
  const helpers = controller.helpers;
  let hooks, summaries = [], models = new Map(), signature = '', initialized = false, pageLimit = 240, subfolderLimit = 240, navigationLimit = 600, lastFilter = '', cachedPlan = null, cachedPlanKey = '';
  const collapsed = new Set(), collapsedSections = new Set(), loading = new Map();
  let revealedPath = '';
  const element = (tag, className, text) => { const result = doc.createElement(tag); result.className = className || ''; if (text != null) result.textContent = text; return result; };
  const button = (text, callback, className = 'secondary-button compact-button', focusKey = '') => { const result = element('button', className, text); result.type = 'button'; if (focusKey) result.dataset.siteLibraryFocus = focusKey; result.addEventListener('click', callback); return result; };
  const profiles = () => summaries.map(summary => models.get(summary.clientId)).filter(Boolean);
  function revealSelection(groupId, force = false) {
    const profile = profiles().find(item => item.folderByGroupKey.has(groupId)), path = profile ? folderPath(profile, groupId) : [];
    const next = `${groupId}:${path.map(folder => folder.id).join('/')}`;
    if (force || revealedPath !== next) {
      for (const folder of path.slice(0, -1)) collapsed.delete(key(profile.detail.clientId, folder.id));
      revealedPath = next;
    }
  }
  const choose = groupId => { pageLimit = 240; subfolderLimit = 240; revealSelection(groupId, true); hooks.select(groupId); };
  const refresh = () => hooks?.render();
  function accept(snapshot) {
    if (!snapshot) return;
    summaries = snapshot.clients || summaries;
    if (snapshot.detail) {
      const old = models.get(snapshot.detail.clientId);
      if (!old || snapshot.detail.revision > old.detail.revision) models.set(snapshot.detail.clientId, buildProfile(snapshot.detail, helpers));
      else if (snapshot.detail.revision === old.detail.revision) { old.detail = snapshot.detail; old.label = snapshot.detail.label || 'Chrome'; }
    }
    for (const summary of summaries) {
      const old = models.get(summary.clientId);
      if (old && old.detail.revision === summary.revision) { old.detail = { ...old.detail, ...summary }; old.label = summary.label || 'Chrome'; }
      if ((!old || old.detail.revision < summary.revision) && !loading.has(summary.clientId)) {
        const request = controller.status(summary.clientId).catch(() => {}).finally(() => { loading.delete(summary.clientId); refresh(); });
        loading.set(summary.clientId, request);
      }
    }
    initialized = true;
    const next = JSON.stringify(summaries.map(summary => [summary.clientId, summary.revision, summary.connected, summary.initialized, summary.online, summary.label]));
    const detailKey = profiles().map(profile => `${profile.detail.clientId}:${profile.detail.revision}`).join('|');
    if (signature !== next + detailKey) { signature = next + detailKey; cachedPlan = null; refresh(); hooks?.searchChanged?.(); }
  }
  function edit(type, profile, node, extra = {}) {
    hooks.navigate('sites');
    void controller.openEditor(type, { clientId: profile.detail.clientId, nodeId: node?.id, ...extra }).catch(error => hooks.error(error));
  }
  function action(text, type, profile, node, extra) {
    const result = button(text, () => edit(type, profile, node, extra));
    result.dataset.chromeSiteAction = type;
    if (node) result.dataset.nodeId = node.id;
    result.dataset.chromeClientId = profile.detail.clientId;
    result.dataset.actionId = `chrome-sync.${type}`; result.dataset.uiActionRequired = 'true';
    result.dataset.siteLibraryFocus = `chrome-${type}:${key(profile.detail.clientId, node?.id)}`;
    result.disabled = !profile.detail.connected || !profile.detail.initialized || (type === 'create' ? node && !helpers.writableFolder(node, profile.byId) : !helpers.editableNode(node, profile.byId));
    return result;
  }
  function renderNavigation(nav, selectedGroup) {
    revealSelection(selectedGroup);
    const navigation = planNavigation(profiles(), selectedGroup, collapsed, navigationLimit);
    const heading = element('div', 'chrome-sites-nav-heading', 'Chrome 书签');
    heading.append(button(summaries.length ? '连接' : '连接 Chrome', () => hooks.navigate('settings/chrome-bookmarks'), 'text-button', 'chrome-connect'));
    nav.append(heading);
    for (const profile of profiles()) {
      const profileButton = button('', () => choose(profile.key), 'site-library-group-filter chrome-sites-profile', `filter:${profile.key}`);
      profileButton.dataset.chromeSiteGroup = profile.key; profileButton.setAttribute('aria-pressed', String(selectedGroup === profile.key));
      profileButton.append(hooks.icon('globe'), element('span', '', profile.label), element('small', '', profile.bookmarks.length));
      profileButton.title = `${profile.label} · ${profile.detail.connected ? profile.detail.online ? '已连接' : 'Chrome 离线，修改会排队' : '已断开，只读'}`;
      nav.append(profileButton);
      for (const { folder, depth } of navigation.rows.filter(row => row.profile === profile)) {
          const groupKey = key(profile.detail.clientId, folder.id), children = (profile.children.get(folder.id) || []).filter(node => !node.url);
          const row = element('div', 'chrome-sites-folder-row'); row.style.setProperty('--folder-depth', Math.min(depth, 10));
          const toggle = button('', () => { if (collapsed.has(groupKey)) collapsed.delete(groupKey); else collapsed.add(groupKey); refresh(); }, 'chrome-sites-folder-toggle', `chrome-nav-toggle:${groupKey}`);
          toggle.append(hooks.icon(collapsed.has(groupKey) ? 'chevron-right' : 'chevron-down')); toggle.hidden = !children.length;
          toggle.setAttribute('aria-label', `${collapsed.has(groupKey) ? '展开' : '折叠'} ${helpers.nodeLabel(folder)}`); toggle.setAttribute('aria-expanded', String(!collapsed.has(groupKey)));
          const select = button('', () => choose(groupKey), 'site-library-group-filter');
          select.dataset.chromeFolderId = folder.id; select.dataset.chromeClientId = profile.detail.clientId; select.dataset.chromeSiteGroup = groupKey;
          select.setAttribute('aria-level', String(depth + 2));
          select.dataset.siteLibraryFocus = `filter:${groupKey}`; select.setAttribute('aria-pressed', String(selectedGroup === groupKey));
          select.append(hooks.icon('folder'), element('span', '', helpers.nodeLabel(folder)), element('small', '', profile.counts.get(folder.id) || 0)); select.title = profile.pathFor(folder);
          row.append(toggle, select); nav.append(row);
      }
    }
    if (navigation.hasMore) nav.append(button('显示更多文件夹', () => { navigationLimit += 600; refresh(); }, 'text-button', 'chrome-nav-more'));
  }
  function renderGrid(grid, plan) {
    const filterKey = JSON.stringify(hooks.context()); if (lastFilter !== filterKey) { lastFilter = filterKey; pageLimit = 240; subfolderLimit = 240; }
    const current = plan.selected;
    if (current) {
      if (controller.getSnapshot()?.selectedClientId !== current.profile.detail.clientId) void controller.selectClient(current.profile.detail.clientId);
      const { profile, folder } = current;
      const header = element('section', 'chrome-sites-folder-header');
      header.append(element('strong', '', `${profile.label} / ${profile.pathFor(folder) || '全部文件夹'}`));
      header.append(element('p', '', profile.detail.connected ? '这里的新增、改名、移动和删除会同步回 Chrome。' : '连接已断开，保留的书签可继续打开；重新配对后才能修改。'));
      const actions = element('div', 'chrome-sites-actions');
      if (folder?.parentId != null) {
        const parentKey = folder.parentId === profile.root?.id ? profile.key : key(profile.detail.clientId, folder.parentId);
        const parent = button(folder.parentId === profile.root?.id ? '返回个人资料' : '上一级', () => choose(parentKey), 'secondary-button compact-button', 'chrome-parent');
        parent.dataset.chromeParent = parentKey; actions.append(parent);
      }
      if (helpers.editableNode(folder, profile.byId)) actions.append(action('重命名文件夹', 'update', profile, folder), action('移动文件夹', 'move', profile, folder), action('删除文件夹', 'remove', profile, folder));
      header.append(actions);
      if (!hooks.context().query && hooks.context().filter === 'all') {
        const children = element('div', 'chrome-sites-subfolders');
        const subfolders = (profile.children.get(folder?.id) || []).filter(child => !child.url);
        for (const child of subfolders.slice(0, subfolderLimit)) {
          const childKey = key(profile.detail.clientId, child.id), open = button('', () => choose(childKey), 'chrome-sites-subfolder', `chrome-subfolder:${childKey}`); open.dataset.chromeSubfolder = child.id; open.append(hooks.icon('folder'), element('span', '', helpers.nodeLabel(child)), element('small', '', `${profile.counts.get(child.id) || 0} 个书签`)); children.append(open);
        }
        header.append(children);
        if (subfolders.length > subfolderLimit) header.append(button(`显示更多子文件夹（${subfolderLimit} / ${subfolders.length}）`, () => { subfolderLimit += 240; refresh(); }, 'secondary-button compact-button', 'chrome-subfolders-more'));
      }
      grid.append(header);
    }
    let rendered = 0, renderedSections = 0, hasMore = false;
    const canCollapse = hooks.context().groupId === 'all' && !hooks.context().query.trim();
    for (const section of plan.sections) {
      if (rendered >= pageLimit || renderedSections >= pageLimit) { hasMore = true; break; }
      renderedSections++;
      const { profile, folder, bookmarks } = section;
      const groupKey = key(profile.detail.clientId, folder.id), closed = canCollapse && collapsedSections.has(groupKey);
      const wrapper = element('section', 'site-library-group-section chrome-sites-section');
      const heading = element('div', 'chrome-sites-section-heading'), label = `${profile.label} / ${profile.pathFor(folder) || '书签'} · ${bookmarks.length}`;
      if (canCollapse) {
        const toggle = button('', () => { if (collapsedSections.has(groupKey)) collapsedSections.delete(groupKey); else collapsedSections.add(groupKey); refresh(); }, 'site-library-group-heading', `chrome-section-toggle:${groupKey}`);
        toggle.dataset.chromeSectionToggle = groupKey; toggle.setAttribute('aria-expanded', String(!closed));
        toggle.append(hooks.icon(closed ? 'chevron-right' : 'chevron-down'), element('span', '', label)); heading.append(toggle);
      } else heading.append(element('span', 'chrome-sites-section-label', label));
      const openFolder = button('打开文件夹', () => choose(groupKey), 'text-button', `chrome-folder-open:${groupKey}`); openFolder.dataset.chromeFolderOpen = groupKey; heading.append(openFolder);
      wrapper.append(heading);
      if (closed) { grid.append(wrapper); continue; }
      const cards = element('div', 'site-library-group-grid');
      for (const node of bookmarks) {
        if (rendered >= pageLimit) { hasMore = true; break; }
        rendered++;
        const card = element('article', 'site-library-card chrome-sites-card'); card.dataset.chromeSiteNode = node.id; card.dataset.chromeClientId = profile.detail.clientId;
        const open = button('', () => { const url = helpers.safeWebUrl(node.url); if (url) void hooks.open(url); }, 'site-card-open'); open.dataset.siteLibraryFocus = `chrome-open:${key(profile.detail.clientId, node.id)}`;
        open.disabled = !helpers.safeWebUrl(node.url); open.title = open.disabled ? '此类 Chrome 书签需要在 Chrome 中打开' : `在栖页中打开 ${helpers.nodeLabel(node)}`;
        const logo = element('span', 'site-library-logo', helpers.nodeLabel(node).slice(0, 2));
        const copy = element('span', 'site-library-copy'), name = element('span', 'site-library-name-row');
        name.append(element('strong', '', helpers.nodeLabel(node)), element('span', 'site-source-badge', 'Chrome'));
        let host; try { host = new URL(node.url).hostname; } catch { host = '特殊书签'; }
        copy.append(name, element('small', 'site-library-host', host), element('small', 'site-library-description', profile.pathFor(node))); open.append(logo, copy);
        const footer = element('footer', 'site-card-footer chrome-sites-card-footer'); footer.append(action('编辑', 'update', profile, node), action('移动', 'move', profile, node), action('删除', 'remove', profile, node));
        card.append(open, footer); cards.append(card);
      }
      wrapper.append(cards); grid.append(wrapper);
    }
    if (hasMore) grid.append(button('继续显示书签与分组', () => { pageLimit += 240; refresh(); }, 'secondary-button compact-button', 'chrome-bookmarks-more'));
    if (current && !plan.count) grid.append(element('p', 'chrome-sites-empty', hooks.context().query || hooks.context().filter !== 'all' ? '当前筛选没有匹配的 Chrome 书签。' : '当前文件夹没有直接存放的书签。可进入上方子文件夹，或点击右上角添加书签。'));
  }
  scope.QiyeChromeBookmarkSites = {
    init(options) { hooks = options; controller.mountActions(doc.getElementById('chromeBookmarkSitesActions')); controller.subscribe(accept); },
    isChromeGroup,
    plan(context = {}) { const nextKey = JSON.stringify(context); if (!cachedPlan || nextKey !== cachedPlanKey) { cachedPlan = planProfiles(profiles(), context); cachedPlanKey = nextKey; } return cachedPlan; },
    total: () => profiles().reduce((sum, profile) => sum + profile.bookmarks.length, 0),
    folderCount: () => profiles().reduce((sum, profile) => sum + Math.max(0, profile.folderByGroupKey.size - 1), 0),
    search(query, limit = 5) {
      const text = typeof query === 'string' ? query.trim() : '', maximum = Number.isFinite(Number(limit)) ? Math.max(0, Math.min(10, Math.floor(Number(limit)))) : 5;
      if (!text || !maximum) return [];
      const results = [], queryText = text.toLocaleLowerCase();
      for (const profile of profiles()) {
        const labelText = profile.label.toLocaleLowerCase(), profileMatch = labelText.includes(queryText);
        for (const node of profile.bookmarks) {
          const nodeText = profileMatch ? '' : `${node.title} ${node.url}`.toLocaleLowerCase();
          if (!profileMatch && !nodeText.includes(queryText) && !`${nodeText} ${profile.searchPathFor(node)} ${labelText}`.includes(queryText)) continue;
          if (!helpers.safeWebUrl(node.url)) continue;
          results.push({ clientId: profile.detail.clientId, nodeId: node.id, title: helpers.nodeLabel(node), url: node.url, folder: profile.pathFor(node), profileLabel: profile.label, key: key(profile.detail.clientId, node.id) });
          if (results.length >= maximum) return results;
        }
      }
      return results;
    },
    async openSearchResult(result, options = {}) {
      const isCurrent = typeof options.isCurrent === 'function' ? options.isCurrent : () => true;
      try {
        if (!isCurrent()) return false;
        if (!result || typeof result.clientId !== 'string' || typeof result.nodeId !== 'string' || !helpers.safeWebUrl(result.url)) throw new Error('这个 Chrome 书签已失效，请重新搜索后打开。');
        const snapshot = await controller.status(result.clientId), response = snapshot?.detail;
        if (!isCurrent()) return false;
        if (response?.clientId !== result.clientId) throw new Error('这个 Chrome 书签已失效，请重新搜索后打开。');
        const detail = [response, controller.getSnapshot(result.clientId), models.get(result.clientId)?.detail]
          .filter(value => value?.clientId === result.clientId)
          .reduce((latest, value) => !latest || Number(value.revision) >= Number(latest.revision) ? value : latest, null);
        const node = detail?.nodes?.find(item => item.id === result.nodeId);
        if (!node || node.url !== result.url || !helpers.safeWebUrl(node.url)) throw new Error('这个 Chrome 书签已被删除或修改，请重新搜索后打开。');
        await hooks.open(helpers.safeWebUrl(node.url)); return true;
      } catch (error) { if (isCurrent()) hooks.error(error); return false; }
    },
    renderNavigation, renderGrid,
    validGroup(value) { return !initialized || loading.size > 0 || profiles().some(profile => profile.key === value || profile.folderByGroupKey.has(value)); },
    create(folder) {
      if (!isChromeGroup(hooks.context().groupId)) return false;
      const current = planProfiles(profiles(), hooks.context()).selected;
      if (!current) { hooks.error(new Error('Chrome 文件夹尚未加载完成，请稍后重试或重新选择文件夹。')); return true; }
      edit('create', current.profile, null, { folder, parentId: helpers.writableFolder(current.folder, current.profile.byId) ? current.folder.id : undefined });
      return true;
    },
  };
  scope.addEventListener('qiye:chrome-bookmarks-open-sites', event => { hooks?.navigate('sites'); if (event.detail?.clientId) choose(key(event.detail.clientId)); });
})(typeof window === 'undefined' ? null : window);
