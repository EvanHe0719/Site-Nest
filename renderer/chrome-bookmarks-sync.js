(() => {
  const text = value => String(value ?? '');
  function safeWebUrl(value) {
    try { const url = new URL(text(value)); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''; } catch { return ''; }
  }
  function nodeLabel(node) {
    return text(node?.title) || ({ 'bookmarks-bar': '书签栏', other: '其他书签', mobile: '移动设备书签', managed: '组织管理的书签' })[node?.folderType] || (node?.url ? '未命名书签' : '未命名文件夹');
  }
  function locked(node, nodes) {
    const map = nodes instanceof Map ? nodes : new Map((nodes || []).map(item => [text(item.id), item]));
    const seen = new Set(); let current = node;
    while (current && !seen.has(text(current.id))) {
      seen.add(text(current.id));
      if (current.unmodifiable || current.readOnly || current.folderType === 'managed') return true;
      current = map.get(text(current.parentId));
    }
    return false;
  }
  function writableFolder(node, nodes) { return Boolean(node && !node.url && text(node.id) !== '0' && !locked(node, nodes)); }
  function editableNode(node, nodes) {
    return Boolean(node && text(node.id) !== '0' && node.parentId != null && text(node.parentId) !== '0' && !node.folderType && !locked(node, nodes));
  }
  function canPurgeTrash(entry, pending = []) { return Boolean(entry && ['deleted', 'restored'].includes(entry.status) && !pending.some(item => text(item.trashId) === text(entry.id))); }
  function createSnapshotCache() {
    const values = new Map();
    return {
      accept(snapshot) {
        const incoming = snapshot?.detail;
        if (incoming?.clientId) {
          const previous = values.get(text(incoming.clientId));
          if (!previous || Number(incoming.revision) >= Number(previous.revision)) values.set(text(incoming.clientId), incoming);
        }
        for (const summary of snapshot?.clients || []) {
          const cached = values.get(text(summary.clientId));
          if (cached && Number(summary.revision) === Number(cached.revision)) values.set(text(summary.clientId), { ...cached, ...summary });
        }
      },
      get(clientId) { return values.get(text(clientId)) || null; },
    };
  }
  function subtreeIds(nodes, rootId) {
    const children = new Map(), result = new Set(), queue = [text(rootId)];
    for (const node of nodes || []) { const key = text(node.parentId); if (!children.has(key)) children.set(key, []); children.get(key).push(text(node.id)); }
    for (let position = 0; position < queue.length; position++) {
      const id = queue[position]; if (result.has(id)) continue; result.add(id); queue.push(...(children.get(id) || []));
    }
    return result;
  }
  function visibleTree(nodes, expanded, search = '') {
    const map = new Map((nodes || []).map(node => [text(node.id), node])), children = new Map(), match = new Set(), query = text(search).trim().toLocaleLowerCase();
    for (const node of map.values()) {
      const key = text(node.parentId); if (!children.has(key)) children.set(key, []); children.get(key).push(node);
      if (query && `${nodeLabel(node)} ${text(node.url)}`.toLocaleLowerCase().includes(query)) {
        let current = node; const visited = new Set();
        while (current && !visited.has(text(current.id))) { const id = text(current.id); match.add(id); visited.add(id); current = map.get(text(current.parentId)); }
      }
    }
    for (const values of children.values()) values.sort((a, b) => Number(a.index || 0) - Number(b.index || 0));
    const roots = [...map.values()].filter(node => text(node.id) !== '0' && (text(node.parentId) === '0' || node.parentId == null || !map.has(text(node.parentId))));
    roots.sort((a, b) => Number(a.index || 0) - Number(b.index || 0));
    const stack = roots.reverse().map(node => ({ node, depth: 0 })), result = [], visited = new Set();
    while (stack.length) {
      const item = stack.pop(), id = text(item.node.id); if (visited.has(id) || (query && !match.has(id))) continue;
      visited.add(id); result.push(item);
      if (!item.node.url && (query || expanded.has(id))) {
        const descendants = children.get(id) || [];
        for (let index = descendants.length - 1; index >= 0; index--) stack.push({ node: descendants[index], depth: Math.min(item.depth + 1, 20) });
      }
    }
    return result;
  }
  const helpers = { safeWebUrl, nodeLabel, locked, writableFolder, editableNode, canPurgeTrash, subtreeIds, visibleTree, createSnapshotCache };
  if (typeof module === 'object' && module.exports) module.exports = helpers;
  if (typeof window === 'undefined') return;
  const api = window.siteNest, root = document.getElementById('chromeBookmarkSyncRoot');
  if (!root || !api?.chromeBookmarkSync) return;
  const el = (tag, className, value) => { const element = document.createElement(tag); if (className) element.className = className; if (value != null) element.textContent = text(value); return element; };
  const button = (label, id, action) => { const element = el('button', 'secondary-button compact-button', label); element.type = 'button'; if (id) element.id = id; if (action) { element.dataset.actionId = `chrome-sync.${action}`; element.dataset.uiActionRequired = 'true'; } return element; };
  const field = (label, input) => { const wrapper = el('label', 'chrome-sync-field'); wrapper.append(el('span', '', label), input); return wrapper; };
  const input = (id, type = 'text') => { const element = el('input'); element.id = id; element.type = type; element.autocomplete = 'off'; return element; };
  const heading = el('div', 'chrome-sync-heading'), headingText = el('div');
  headingText.append(el('h4', '', 'Chrome 书签连接'), el('p', '', '连接后，书签与原文件夹会显示在“我的站点”。Google 账号之间的同步由 Chrome 完成。'));
  const status = el('span', 'status-pill', '正在读取'); status.id = 'chromeSyncStatus'; heading.append(headingText, status);
  const setup = el('details', 'chrome-sync-setup'); setup.open = true;
  setup.append(el('summary', '', '首次连接 · 安装扩展并配对'));
  const steps = el('ol');
  for (const step of ['打开扩展目录，在 Chrome 地址栏输入 chrome://extensions，开启“开发者模式”，选择“加载已解压的扩展程序”并选中该目录。', '在要同步的 Chrome 个人资料中打开“栖页书签同步”扩展，生成并输入下面的配对码。每个 Chrome 个人资料分别配对。', '首次连接读取 Chrome 当前书签；旧导入副本不会自动写回。请在 Chrome 中开启 Google 账号的书签同步。']) steps.append(el('li', '', step));
  const setupActions = el('div', 'chrome-sync-actions'), openExtension = button('打开扩展目录', 'chromeSyncOpenExtension', 'open-extension'), pair = button('生成配对码', 'chromeSyncPair', 'pair');
  setupActions.append(openExtension, pair);
  const pairBox = el('div', 'chrome-sync-pair'); pairBox.hidden = true;
  const pairCode = el('code'); pairCode.id = 'chromeSyncPairCode'; const pairExpiry = el('span'), copyCode = button('复制配对码', 'chromeSyncCopyCode', 'copy-code'); pairBox.append(pairCode, pairExpiry, copyCode);
  const extensionPath = el('p', 'chrome-sync-muted'); extensionPath.id = 'chromeSyncExtensionPath'; setup.append(steps, setupActions, pairBox, extensionPath);
  const toolbar = el('div', 'chrome-sync-toolbar'), client = el('select'); client.id = 'chromeSyncClient'; client.setAttribute('aria-label', 'Chrome 个人资料');
  const refresh = button('刷新状态', 'chromeSyncRefresh', 'refresh'), disconnect = button('断开连接', 'chromeSyncDisconnect', 'disconnect'); toolbar.append(field('连接的 Chrome 个人资料', client), refresh, disconnect);
  const connection = el('p', 'chrome-sync-muted'); connection.id = 'chromeSyncConnection';
  const message = el('p', 'chrome-sync-message'); message.id = 'chromeSyncMessage'; message.setAttribute('role', 'status'); message.setAttribute('aria-live', 'polite');
  const connectionMessage = el('p', 'chrome-sync-message'); connectionMessage.id = 'chromeSyncConnectionMessage'; connectionMessage.setAttribute('role', 'status'); connectionMessage.setAttribute('aria-live', 'polite');
  const goToSites = button('到我的站点管理书签', 'chromeSyncOpenSites', 'open-sites');
  const editor = el('form', 'chrome-sync-editor'); editor.id = 'chromeSyncEditor'; editor.hidden = true; editor.noValidate = true;
  const editorHeading = el('h5'); editorHeading.id = 'chromeSyncEditorHeading'; const editorNote = el('p', 'chrome-sync-muted'); editorNote.id = 'chromeSyncEditorNote';
  const title = input('chromeSyncTitle'); title.maxLength = 1000;
  const url = input('chromeSyncUrl', 'url'); url.maxLength = 8192; url.placeholder = 'https://example.com';
  const parent = el('select'); parent.id = 'chromeSyncParent'; const index = input('chromeSyncIndex', 'number'); index.min = '1'; index.step = '1'; index.placeholder = '留空放在最后';
  const titleField = field('名称', title), urlField = field('网址（http / https）', url), parentField = field('目标文件夹', parent), indexField = field('放在第几位（留空放最后）', index), editorFields = el('div', 'chrome-sync-editor-fields'); editorFields.append(titleField, urlField, parentField, indexField);
  const editorActions = el('div', 'chrome-sync-actions'), submit = button('提交修改', 'chromeSyncSubmit', 'submit'); submit.type = 'submit'; submit.className = 'primary-button compact-button';
  const cancel = button('取消', 'chromeSyncCancel'), rebase = button('核对最新列表后重试', 'chromeSyncRebase'); rebase.hidden = true; editorActions.append(submit, cancel, rebase); editor.append(editorHeading, editorNote, editorFields, editorActions);
  const pendingSection = el('details', 'chrome-sync-pending'), pendingHeading = el('summary'), pending = el('div'); pending.id = 'chromeSyncPending'; pendingSection.append(pendingHeading, pending);
  const trashSection = el('details', 'chrome-sync-trash'), trashHeading = el('summary', '', '最近从栖页删除的书签'), trashNote = el('p', 'chrome-sync-muted', '只保留通过栖页删除的最近记录。恢复会重新创建书签，Chrome 中原来的内部编号不会保留。'), trash = el('div'); trash.id = 'chromeSyncTrash'; trashSection.append(trashHeading, trashNote, trash);
  const actionScope = el('h4', 'chrome-sync-scope-title'); actionScope.id = 'chromeSyncActionScope';
  const siteStatus = el('div', 'chrome-sync-site-status'); siteStatus.id = 'chromeSyncSiteStatus';
  const siteState = el('span', 'status-pill'); siteState.id = 'chromeSyncSiteState';
  const siteQueue = el('span', 'chrome-sync-site-queue'); siteQueue.id = 'chromeSyncSiteQueue'; siteQueue.setAttribute('role', 'status'); siteQueue.setAttribute('aria-live', 'polite');
  const siteRefresh = button('刷新状态', 'chromeSyncSiteRefresh', 'refresh'); siteStatus.append(siteState, siteQueue, siteRefresh);
  const siteLastSeen = el('p', 'chrome-sync-muted'); siteLastSeen.id = 'chromeSyncSiteLastSeen';
  const actions = el('section', 'chrome-bookmark-shared-actions'); actions.id = 'chromeBookmarkSharedActions'; actions.append(actionScope, siteStatus, siteLastSeen, message, editor, pendingSection, trashSection);
  root.append(heading, setup, toolbar, connection, connectionMessage, goToSites);
  let state = null, selected = '', form = null, busy = false, reading = false, readAgain = false, signature = '', clientSignature = '', expiresAt = 0, setupConnected = false, selectionEpoch = 0, editorEpoch = 0, selectionTask = null;
  const snapshots = createSnapshotCache(), listeners = new Set(), pendingReads = new Map(), operationNotices = new Map();
  let connectionNotice = null, pairBaseline = null, pairingGeneration = 0;
  const detail = () => state?.detail?.clientId === selected ? state.detail : null;
  const nodes = () => detail()?.nodes || [];
  const profileLabel = clientId => text(state?.clients?.find(item => text(item.clientId) === text(clientId))?.label || snapshots.get(clientId)?.label || 'Chrome 个人资料');
  const editingMessage = () => `正在编辑 Chrome 个人资料“${profileLabel(form?.clientId)}”，请先提交或取消当前编辑；输入已保留。`;
  function renderScope() {
    actionScope.textContent = `Chrome · ${profileLabel(form?.clientId || selected)}`;
    actionScope.hidden = !selected && !form;
    if (form) editorHeading.textContent = `Chrome · ${profileLabel(form.clientId)}｜${form.heading}`;
  }
  function queueCounts(items = []) {
    return { queued: items.filter(item => item.state === 'queued').length, sent: items.filter(item => item.state === 'sent').length, attention: items.filter(item => ['conflict', 'failed', 'uncertain'].includes(item.state)).length };
  }
  function online(current) { return Boolean(current?.connected && Date.now() - new Date(current.lastSeenAt || 0).getTime() < 90000); }
  function renderFeedback() {
    const id = text(form?.clientId || selected), current = snapshots.get(id), notice = operationNotices.get(id);
    let value = notice?.message || '', error = Boolean(notice?.error);
    if (notice?.kind === 'queue' && current) {
      const tracked = (current.pending || []).filter(item => notice.commandIds.includes(text(item.id)));
      if (!tracked.length) { operationNotices.delete(id); value = ''; error = false; }
      else {
        const count = queueCounts(tracked);
        value = count.attention ? `这次修改有 ${count.attention} 项需要处理，请查看下方记录。` : !current.connected ? `连接已断开，${tracked.length} 项修改已保留；重新配对后继续。` : count.sent ? `${count.sent} 项已发送，等待 Chrome 返回处理结果${count.queued ? `；另有 ${count.queued} 项待发送` : ''}。` : online(current) ? `${count.queued} 项修改已排队，等待 Chrome 扩展处理。` : `Chrome 当前离线，${count.queued} 项修改已排队；上线后处理。`;
        error = count.attention > 0;
      }
    }
    message.textContent = value; message.classList.toggle('is-error', error);
    const connectionValue = connectionNotice && (!connectionNotice.clientId || connectionNotice.clientId === selected) ? connectionNotice : null;
    connectionMessage.textContent = connectionValue?.message || ''; connectionMessage.classList.toggle('is-error', Boolean(connectionValue?.error));
    actions.hidden = !detail() && !form && !value;
  }
  function setMessage(value, error = false, options = {}) {
    const clientId = text(options.clientId ?? form?.clientId ?? selected);
    const notice = { message: text(value), error: Boolean(error), kind: options.kind || 'notice', clientId, commandIds: options.commandIds || [] };
    if (options.scope === 'connection') connectionNotice = value ? notice : null;
    else if (clientId) { if (value || options.kind === 'queue') operationNotices.set(clientId, notice); else operationNotices.delete(clientId); }
    renderFeedback();
  }
  const setConnectionMessage = (value, error = false, options = {}) => setMessage(value, error, { ...options, scope: 'connection' });
  function renderSiteStatus() {
    const current = detail(), count = queueCounts(current?.pending);
    siteStatus.hidden = !current; siteLastSeen.hidden = !current;
    if (!current) return;
    const isOnline = online(current), serviceError = state?.running === false && state?.error;
    siteState.textContent = serviceError ? '本机连接异常' : !current.connected ? '已断开授权' : !current.initialized ? '等待首次读取' : isOnline ? 'Chrome 在线' : 'Chrome 离线';
    siteState.className = `status-pill${isOnline && !serviceError ? ' status-pill--safe' : count.attention || serviceError ? ' status-pill--error' : ''}`;
    siteQueue.textContent = current.pending?.length ? `待发送 ${count.queued} · 待确认 ${count.sent} · 需处理 ${count.attention}` : '暂无待处理操作';
    siteLastSeen.textContent = `最近收到 Chrome 目录：${formatTime(current.lastSeenAt)}。${!current.connected ? '已保存的队列保留，重新配对后继续。' : !isOnline && current.initialized ? '离线时可继续编辑，修改会排队。' : 'Google 云端同步状态请在 Chrome 中查看。'}`;
  }
  function reconcilePairing() {
    if (!pairBaseline) return;
    if (Date.now() >= expiresAt) {
      pairBaseline = null; pairBox.hidden = true; pairCode.textContent = '';
      setConnectionMessage('配对码已过期，需要连接其他 Chrome 个人资料时可重新生成。', false, { clientId: '' });
    }
  }
  function completePairing(clientId) {
    pairBaseline = null; pairBox.hidden = true; pairCode.textContent = ''; expiresAt = 0;
    const paired = snapshots.get(clientId);
    setConnectionMessage(`已连接“${profileLabel(clientId)}”。${paired?.initialized ? '书签目录已可在我的站点查看。' : '正在等待首次书签目录。'}`, false, { clientId });
    setDisabled();
  }
  function mountActions(target = document.getElementById('chromeBookmarkSitesActions')) {
    if (!target?.append) return false;
    if (actions.parentElement !== target) target.append(actions);
    if (form?.type !== 'disconnect' && editor.parentElement !== actions) actions.insertBefore(editor, pendingSection);
    return true;
  }
  function setDisabled() {
    const current = detail(), writable = Boolean(current?.connected && current?.initialized !== false);
    client.disabled = busy || Boolean(form); refresh.disabled = busy; siteRefresh.disabled = busy || !current; pair.disabled = busy; openExtension.disabled = busy;
    disconnect.disabled = busy || !current?.connected;
    submit.disabled = busy || (form?.type !== 'purge-trash' && !current?.connected) || Boolean(form && form.type !== 'disconnect' && current?.revision !== form.revision); cancel.disabled = busy; rebase.disabled = busy;
    for (const control of editor.querySelectorAll('input, select')) control.disabled = busy;
    for (const control of actions.querySelectorAll('[data-command-id], [data-trash-id]')) control.disabled = busy || !writable;
    for (const control of actions.querySelectorAll('[data-purge-trash-id]')) control.disabled = busy;
    copyCode.disabled = !pairCode.textContent || Date.now() >= expiresAt;
    actions.hidden = !current && !form && !message.textContent;
  }
  function formatTime(value) { const date = new Date(value); return !value || Number.isNaN(date.valueOf()) ? '尚未连接' : date.toLocaleString('zh-CN', { hour12: false }); }
  function renderPending() {
    const items = detail()?.pending || []; pending.replaceChildren(); pendingSection.hidden = !items.length; pendingHeading.textContent = `等待 Chrome 确认 · ${items.length} 项`;
    const problematic = items.some(item => ['conflict', 'failed', 'uncertain'].includes(item.state)); if (problematic) pendingSection.open = true;
    for (const item of items) {
      const row = el('div', 'chrome-sync-operation'), name = item.title || nodeLabel(nodes().find(node => text(node.id) === text(item.nodeId))), kind = ({ create: '新增', update: '编辑', move: '移动', remove: '删除', restore: '恢复' })[item.type] || '修改';
      row.append(el('strong', '', `${kind} · ${name}`), el('p', 'chrome-sync-muted', ({ queued: '已排队，Chrome 在线后处理', sent: '已发送，等待 Chrome 确认', conflict: 'Chrome 内容已变化，请核对后选择', failed: '执行失败，可核对后重试', uncertain: '上次执行结果尚未确认，请先在 Chrome 核对，避免重复创建或删除' })[item.state] || '等待确认'));
      if (item.code) row.append(el('small', 'chrome-sync-muted', `原因：${text(item.code)}`));
      if (['conflict', 'failed', 'uncertain'].includes(item.state)) {
        const actions = el('div', 'chrome-sync-actions'), keep = button('保留 Chrome 当前内容', '', 'resolve'); keep.dataset.commandId = text(item.id); keep.dataset.choice = 'keep-chrome'; actions.append(keep);
        if (!(item.state === 'uncertain' && ['create', 'restore'].includes(item.type))) { const retry = button('使用栖页修改', '', 'resolve'); retry.dataset.commandId = text(item.id); retry.dataset.choice = 'retry-qiye'; actions.append(retry); }
        row.append(actions);
      }
      pending.append(row);
    }
  }
  function renderTrash() {
    const items = detail()?.trash || []; trash.replaceChildren(); trashHeading.textContent = `最近从栖页删除 · ${items.length} 条`;
    trashSection.hidden = !items.length;
    if (!items.length) { trash.append(el('p', 'chrome-sync-empty', '暂无删除记录')); return; }
    for (const item of [...items].reverse()) {
      const row = el('div', 'chrome-sync-operation'), subtree = item.nodes || item.subtree || [], rootNode = subtree.find(node => text(node.id) === text(item.rootId)) || subtree[0];
      row.append(el('strong', '', item.title || nodeLabel(rootNode)), el('p', 'chrome-sync-muted', `${subtree.filter(node => node.url).length} 个书签 · ${subtree.filter(node => !node.url).length} 个文件夹`));
      if (item.restorable) { const restore = button('恢复到文件夹…', '', 'restore'); restore.dataset.trashId = text(item.id); row.append(restore); }
      else row.append(el('p', 'chrome-sync-muted', item.status === 'reserved' ? '等待 Chrome 确认删除，确认前不能恢复' : item.status === 'restored' ? '已恢复到 Chrome' : '删除结果待核对，确认后才能恢复'));
      if (canPurgeTrash(item, detail()?.pending)) { const purge = button('删除恢复记录…', '', 'purge-trash'); purge.dataset.purgeTrashId = text(item.id); row.append(purge); }
      trash.append(row);
    }
  }
  function render(next) {
    if (!next) return;
    snapshots.accept(next);
    const clients = next.clients || [], previous = selected;
    if (!form && !clients.some(item => text(item.clientId) === selected)) selected = text(next.detail?.clientId || clients[0]?.clientId);
    state = { ...next, detail: snapshots.get(selected) };
    if (previous !== selected) signature = '';
    const nextClients = JSON.stringify(clients.map(item => [item.clientId, item.label, item.connected]));
    if (nextClients !== clientSignature) {
      clientSignature = nextClients; client.replaceChildren();
      for (const item of clients) { const option = el('option', '', `${item.label || 'Chrome 个人资料'}${item.connected ? '' : '（已断开）'}`); option.value = text(item.clientId); client.append(option); }
      if (!clients.length) { const option = el('option', '', '尚未配对'); option.value = ''; client.append(option); }
    }
    client.value = selected;
    renderScope();
    const current = detail(), isOnline = online(current);
    status.textContent = state.running === false && state.error ? '本地连接服务未启动' : !current ? '尚未配对' : !current.connected ? '已断开授权' : isOnline ? 'Chrome 已连接' : '等待 Chrome 上线';
    status.className = `status-pill${isOnline ? ' status-pill--safe' : ''}`;
    connection.textContent = current ? `${current.nodeCount || 0} 项 · 最后连接 ${formatTime(current.lastSeenAt)}。${current.connected ? 'Chrome 关闭时修改会排队；列表保留 Chrome 最近确认的内容。' : '重新在扩展中配对后才能继续修改；已保存的目录仍可查看。'}` : '配对完成后可新增、编辑、移动、删除书签和文件夹。扩展约每 30 秒检查一次；此状态不代表 Google 云端已同步。';
    extensionPath.textContent = state.extensionPath ? `扩展目录：${state.extensionPath}` : '';
    if (!current) setup.open = true; else if (current.initialized && !setupConnected) { setup.open = false; setupConnected = true; }
    reconcilePairing();
    if (state.error) setConnectionMessage(state.error, true, { clientId: '', kind: 'service-error' });
    else if (connectionNotice?.kind === 'service-error') connectionNotice = null;
    const nextSignature = JSON.stringify([selected, current?.revision, current?.connected, current?.initialized]);
    if (nextSignature !== signature) { signature = nextSignature; renderPending(); renderTrash(); }
    if (form && form.type !== 'disconnect' && current?.revision !== form.revision) { editorNote.textContent = 'Chrome 目录已更新。请核对下面最新目录，再点击“核对最新列表后重试”；原输入已保留。'; rebase.hidden = false; }
    renderSiteStatus(); renderFeedback();
    setDisabled();
    mountActions();
    for (const listener of listeners) { try { listener({ ...next, detail: next.detail?.clientId ? snapshots.get(next.detail.clientId) : null }); } catch { /* One consumer must not interrupt synchronization or another subscriber. */ } }
    if (selected && !current && clients.some(item => text(item.clientId) === selected)) void read();
  }
  function requestStatus(clientId = selected, action = 'status') {
    const id = text(clientId), key = `${action}:${id}`;
    if (pendingReads.has(key)) return pendingReads.get(key);
    const work = Promise.resolve().then(() => api.chromeBookmarkSync({ action, clientId: id || undefined })).then(result => { render(result); return result; }).finally(() => pendingReads.delete(key));
    pendingReads.set(key, work); return work;
  }
  async function read() {
    if (reading) { readAgain = true; return null; }
    reading = true;
    try { return await requestStatus(selected); }
    catch (error) { setConnectionMessage(error?.message || '无法读取书签同步状态', true, { clientId: '' }); return null; }
    finally { reading = false; if (readAgain) { readAgain = false; void read(); } }
  }
  async function mutate(action, payload = {}, success = '', options = {}) {
    if (busy) return false;
    const scope = options.scope || (['pair', 'open-extension', 'disconnect'].includes(action) ? 'connection' : 'operation');
    const clientId = text(payload.clientId ?? form?.clientId ?? selected), feedback = { scope, clientId: action === 'pair' || action === 'open-extension' ? '' : clientId };
    const beforeIds = new Set((snapshots.get(clientId)?.pending || []).map(item => text(item.id)));
    busy = true; setDisabled(); setMessage('正在处理…', false, feedback);
    try {
      const result = await api.chromeBookmarkSync({ action, clientId: clientId || undefined, ...payload });
      if (result?.error) throw new Error(result.error);
      render(result);
      if (action === 'queue' || (action === 'resolve' && payload.choice === 'retry-qiye')) {
        const after = snapshots.get(clientId)?.pending || [], added = after.filter(item => !beforeIds.has(text(item.id)));
        const commandIds = (added.length ? added : after.filter(item => text(item.id) === text(payload.commandId))).map(item => text(item.id));
        setMessage('', false, { ...feedback, kind: 'queue', commandIds });
      } else setMessage(success, false, feedback);
      return result || true;
    } catch (error) { setMessage(error?.message || '操作失败，输入已保留，请重试', true, feedback); if (form) rebase.hidden = false; return false; }
    finally { busy = false; setDisabled(); }
  }
  function fillParentChoices(type, node, wanted, allowDefault = false) {
    const map = new Map(nodes().map(item => [text(item.id), item])), excluded = type === 'move' && node ? subtreeIds(nodes(), node.id) : new Set(), folders = nodes().filter(item => writableFolder(item, map) && !excluded.has(text(item.id)));
    parent.replaceChildren();
    for (const folder of folders) {
      const path = [nodeLabel(folder)], seen = new Set([text(folder.id)]); let cursor = map.get(text(folder.parentId));
      while (cursor && text(cursor.id) !== '0' && !seen.has(text(cursor.id))) { seen.add(text(cursor.id)); path.unshift(nodeLabel(cursor)); cursor = map.get(text(cursor.parentId)); }
      const option = el('option', '', path.join(' / ')); option.value = text(folder.id); parent.append(option);
    }
    if (folders.some(item => text(item.id) === text(wanted))) parent.value = text(wanted);
    else if (!allowDefault) { const empty = el('option', '', wanted ? '原目标已不存在，请重新选择文件夹' : '请选择目标文件夹'); empty.value = ''; empty.disabled = true; parent.prepend(empty); parent.value = ''; }
  }
  function removeNote(node) {
    if (!node) return '此书签已不在最新目录中，请取消本次操作。';
    const ids = subtreeIds(nodes(), node.id), children = nodes().filter(item => ids.has(text(item.id)));
    return `将删除 ${children.filter(item => item.url).length} 个书签、${children.filter(item => !item.url).length} 个文件夹（含当前项），并回写 Chrome。Chrome 开启 Google 书签同步时会继续同步到其他设备。删除记录可在下方恢复。`;
  }
  function selectClient(clientId) {
    const id = text(clientId);
    if (!id || busy || (form && id !== text(form.clientId))) { if (form) setMessage(editingMessage()); return Promise.resolve(false); }
    if (selectionTask?.id === id && selectionTask.epoch === selectionEpoch) return selectionTask.promise;
    const epoch = ++selectionEpoch;
    const task = { id, epoch, promise: null };
    task.promise = Promise.resolve().then(async () => {
      try {
        const next = await requestStatus(id);
        if (epoch !== selectionEpoch || busy || (form && id !== text(form.clientId))) return false;
        if (!(next.clients || []).some(item => text(item.clientId) === id) || !snapshots.get(id)) { setMessage('这个 Chrome 个人资料已不可用，请刷新连接状态。', true); return false; }
        selected = id; signature = ''; render(next); return epoch === selectionEpoch && selected === id;
      } catch (error) { setMessage(error?.message || '无法读取该 Chrome 个人资料，当前输入已保留。', true); return false; }
    }).finally(() => { if (selectionTask === task) selectionTask = null; });
    selectionTask = task;
    return task.promise;
  }
  async function openEditor(type, options = {}) {
    if (busy) return false;
    if (form) { setMessage(editingMessage()); editor.scrollIntoView({ block: 'nearest' }); if (!titleField.hidden) title.focus(); else cancel.focus(); return false; }
    const epoch = ++editorEpoch, clientId = text(options.clientId || selected || state?.clients?.[0]?.clientId);
    if (!await selectClient(clientId) || epoch !== editorEpoch || form || busy) return false;
    if (!detail() || (type !== 'purge-trash' && !detail().connected)) { setMessage('请先连接这个 Chrome 个人资料，再修改书签。', true); return false; }
    if (type !== 'disconnect' && !mountActions()) { setMessage('书签编辑区尚未准备好，请返回“我的站点”后重试。', true); return false; }
    const node = nodes().find(item => text(item.id) === text(options.nodeId)), trashItem = (detail()?.trash || []).find(item => text(item.id) === text(options.trashId));
    if (['update', 'move', 'remove'].includes(type) && !editableNode(node, nodes())) { setMessage('这个书签已不存在或由 Chrome 管理，请刷新后重试。', true); return false; }
    if (type === 'purge-trash' && !canPurgeTrash(trashItem, detail()?.pending)) return false;
    if (!['create', 'update', 'move', 'remove', 'restore', 'purge-trash', 'disconnect'].includes(type)) return false;
    if (type === 'restore' && !trashItem?.restorable) { setMessage('这条记录当前不能恢复，请核对 Chrome 内容。', true); return false; }
    form = { type, clientId, nodeId: node?.id, trashId: trashItem?.id, originalUrl: node?.url, folder: Boolean(options.folder), revision: detail().revision };
    title.value = node?.title || ''; url.value = node?.url || ''; index.value = '';
    if (['create', 'move', 'restore'].includes(type)) fillParentChoices(type, node, options.parentId || node?.parentId || trashItem?.parentId, type === 'create' && !options.parentId);
    titleField.hidden = !['create', 'update'].includes(type); urlField.hidden = !['create', 'update'].includes(type) || (type === 'create' ? form.folder : !node?.url);
    parentField.hidden = !['create', 'move', 'restore'].includes(type); indexField.hidden = parentField.hidden; editorFields.hidden = ['remove', 'disconnect', 'purge-trash'].includes(type);
    form.heading = ({ create: form.folder ? '新建文件夹' : '新增书签', update: `编辑 · ${nodeLabel(node)}`, move: `移动 · ${nodeLabel(node)}`, remove: `删除 · ${nodeLabel(node)}`, restore: `恢复 · ${trashItem?.title || '书签'}`, disconnect: '断开 Chrome 书签连接', 'purge-trash': `删除恢复记录 · ${trashItem?.title || '书签'}` })[type];
    renderScope();
    editorNote.textContent = type === 'remove' ? removeNote(node) : type === 'disconnect' ? '撤销此 Chrome 个人资料的本机授权并停止发送排队操作；保留已读取的目录。重新配对后可继续。' : type === 'purge-trash' ? '只删除栖页本机保存的这份恢复副本，不会删除或修改 Chrome 中的任何书签。确认后不能再通过这条记录恢复，可释放恢复记录容量。' : '提交后会进入队列。收到 Chrome 的执行确认后，目录才会更新。';
    submit.textContent = type === 'remove' ? '确认删除并同步' : type === 'disconnect' ? '确认断开' : type === 'purge-trash' ? '确认删除本机恢复记录' : '提交到 Chrome';
    if (type === 'disconnect') root.append(editor); else mountActions();
    rebase.hidden = true; editor.hidden = false; setDisabled();
    // The form is now visible. Set its initial focus in this same turn so a
    // later animation frame cannot steal focus after the user moves to URL.
    editor.scrollIntoView({ block: 'nearest' });
    if (!titleField.hidden) title.focus(); else if (!parentField.hidden) parent.focus(); else cancel.focus();
    return true;
  }
  function closeEditor() { form = null; editor.hidden = true; mountActions(); setDisabled(); }
  editor.addEventListener('submit', async event => {
    event.preventDefault(); if (busy || !form) return;
    if (form.type === 'disconnect') { if (await mutate('disconnect', {}, 'Chrome 授权已断开，目录已保留。')) closeEditor(); return; }
    if (form.type === 'purge-trash') { if (await mutate('purge-trash', { trashId: form.trashId, revision: form.revision }, '本机恢复记录已删除，Chrome 书签未改动。')) closeEditor(); return; }
    const command = { revision: form.revision, type: form.type };
    if (form.nodeId != null) command.nodeId = text(form.nodeId);
    if (form.trashId != null) command.trashId = text(form.trashId);
    if (['create', 'update'].includes(form.type)) {
      if (!title.value.trim()) { setMessage('请输入名称。', true); title.focus(); return; } command.title = title.value.trim();
      if (!urlField.hidden && (form.type !== 'update' || url.value !== form.originalUrl)) { if (!safeWebUrl(url.value.trim())) { setMessage('请输入有效的 http 或 https 网址，不支持脚本地址或带账号密码的网址。', true); url.focus(); return; } command.url = safeWebUrl(url.value.trim()); }
    }
    if (!parentField.hidden) {
      if (!parent.value) { setMessage('请选择可写入的目标文件夹。', true); return; } command.parentId = parent.value;
      if (index.value !== '') { const position = Number(index.value); if (!Number.isSafeInteger(position) || position < 1) { setMessage('请填写第 1 位或更大的整数。', true); index.focus(); return; } command.index = position - 1; }
    }
    if (await mutate('queue', { input: command }, '修改已排队，正在等待 Chrome 确认；当前目录尚未改动。')) closeEditor();
  });
  cancel.addEventListener('click', closeEditor);
  rebase.addEventListener('click', () => {
    if (!form || busy || !detail()) return;
    const node = nodes().find(item => text(item.id) === text(form.nodeId));
    if (['update', 'move', 'remove'].includes(form.type) && !editableNode(node, nodes())) { setMessage('此书签已不存在或变为只读，请取消本次编辑。', true); return; }
    if (form.type === 'purge-trash' && !canPurgeTrash(detail().trash.find(item => text(item.id) === text(form.trashId)), detail().pending)) { setMessage('这条恢复记录当前不能清理，请取消后重新核对。', true); return; }
    if (!parentField.hidden) fillParentChoices(form.type, node, parent.value);
    form.revision = detail().revision; rebase.hidden = true;
    if (form.type === 'remove') { form.heading = `删除 · ${nodeLabel(node)}`; renderScope(); editorNote.textContent = removeNote(node); }
    else if (form.type === 'purge-trash') editorNote.textContent = '已核对当前记录。只删除栖页本机恢复副本，不会修改 Chrome 书签；删除后不可通过此记录恢复。';
    else editorNote.textContent = '已采用当前目录版本，请核对目标位置和内容后再次提交。';
    setDisabled();
  });
  disconnect.addEventListener('click', () => void openEditor('disconnect'));
  refresh.addEventListener('click', () => void mutate('refresh', {}, '状态已刷新。扩展会自动同步；请保持 Chrome 和扩展运行。', { scope: 'connection' }));
  siteRefresh.addEventListener('click', () => void mutate('refresh', {}, '已读取最新连接与队列状态。'));
  openExtension.addEventListener('click', () => void mutate('open-extension', {}, '扩展目录已打开。请在 Chrome 扩展页面加载此目录。'));
  pair.addEventListener('click', async () => {
    if (busy) return;
    const generation = ++pairingGeneration;
    const result = await mutate('pair'); if (!result?.code || generation !== pairingGeneration) return;
    pairCode.textContent = text(result.code); expiresAt = typeof result.expiresAt === 'number' ? result.expiresAt : new Date(result.expiresAt).getTime();
    pairBaseline = new Map((result.clients || []).map(item => [text(item.clientId), Boolean(item.connected)]));
    pairExpiry.textContent = `有效至 ${formatTime(result.expiresAt)}，仅提供给本机的配套扩展`; pairBox.hidden = false; setup.open = true; setDisabled(); setConnectionMessage('在目标 Chrome 个人资料的扩展窗口中输入配对码。', false, { clientId: '', kind: 'pair' });
  });
  copyCode.addEventListener('click', async () => { if (Date.now() >= expiresAt) { setConnectionMessage('配对码已过期，请重新生成。', true, { clientId: '' }); setDisabled(); return; } try { await navigator.clipboard.writeText(pairCode.textContent); setConnectionMessage('配对码已复制。', false, { clientId: '', kind: 'pair' }); } catch { setConnectionMessage('复制失败，请手动选中配对码复制。', true, { clientId: '' }); } });
  client.addEventListener('change', () => { const wanted = client.value; client.value = selected; void selectClient(wanted); });
  goToSites.addEventListener('click', () => window.dispatchEvent(new CustomEvent('qiye:chrome-bookmarks-open-sites', { detail: { clientId: selected } })));
  pending.addEventListener('click', async event => { const control = event.target.closest('[data-command-id]'); if (!control || control.disabled) return; await mutate('resolve', { commandId: control.dataset.commandId, choice: control.dataset.choice, revision: detail()?.revision }, control.dataset.choice === 'keep-chrome' ? '已保留 Chrome 内容，取消这项栖页修改。' : '已重新排队，等待 Chrome 确认。'); });
  trash.addEventListener('click', event => {
    const purge = event.target.closest('[data-purge-trash-id]'); if (purge && !purge.disabled) { void openEditor('purge-trash', { trashId: purge.dataset.purgeTrashId }); return; }
    const control = event.target.closest('[data-trash-id]'); if (control && !control.disabled) void openEditor('restore', { trashId: control.dataset.trashId });
  });
  window.QiyeChromeBookmarks = Object.freeze({
    helpers: Object.freeze(helpers),
    getSnapshot(clientId) { return clientId ? snapshots.get(clientId) : state ? { ...state, selectedClientId: selected, editingClientId: form?.clientId || null, busy } : null; },
    status(clientId) { return requestStatus(clientId || selected); },
    refresh(clientId) { return requestStatus(clientId || selected, 'refresh'); },
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('书签订阅需要回调函数');
      listeners.add(listener); if (state) { try { listener(state); } catch { /* Subscribers cannot break the controller. */ } }
      return () => listeners.delete(listener);
    },
    selectClient, openEditor, mountActions,
    closeEditor() { if (busy) return false; closeEditor(); return true; },
    isEditing() { return Boolean(form); },
  });
  mountActions();
  api.onChromeBookmarkSyncChanged?.(event => {
    const clientId = text(event?.clientId || selected);
    const paired = event?.reason === 'paired' && Boolean(clientId), generation = pairingGeneration;
    if (paired) completePairing(clientId);
    return requestStatus(clientId).then(() => { if (paired && generation === pairingGeneration) completePairing(clientId); }).catch(error => {
      if (paired) { if (generation === pairingGeneration) setConnectionMessage('Chrome 配对已完成，但状态刷新失败，请点击刷新状态重试。', true, { clientId }); }
      else if (clientId) setMessage(error?.message || '无法刷新书签状态', true, { clientId });
      else setConnectionMessage(error?.message || '无法刷新书签状态', true, { clientId: '' });
    });
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void read(); });
  setInterval(() => { if (!document.hidden && (root.getClientRects().length || actions.getClientRects().length)) { reconcilePairing(); renderSiteStatus(); renderFeedback(); setDisabled(); void read(); } }, 15000);
  void read();
})();
