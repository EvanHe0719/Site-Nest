(() => {
  const api = window.siteNest, card = document.getElementById('pageCustomerContext');
  if (!card || !api?.scanCustomerContext) return;
  const panel = document.getElementById('pageActionPanel'), context = document.getElementById('zohoContextAssistant');
  const badge = card.querySelector('.status-pill');
  card.querySelector('p').textContent = '自动识别联系人公司，直接查看 Customer 账号资料；显示和复制密码沿用原有权限。';
  const body = document.createElement('div'); body.className = 'customer-context-result'; body.id = 'customerContextResult';
  const name = document.createElement('strong'), message = document.createElement('p'), list = document.createElement('div');
  message.setAttribute('role', 'status'); message.setAttribute('aria-live', 'polite');
  list.className = 'customer-context-matches';
  const controls = document.createElement('div'); controls.className = 'context-inline-actions';
  const refresh = document.createElement('button'); refresh.type = 'button'; refresh.id = 'refreshCustomerContext'; refresh.textContent = '重新识别';
  refresh.dataset.actionId = 'customer-context.scan'; refresh.dataset.uiActionRequired = 'true';
  const directory = document.createElement('button'); directory.type = 'button'; directory.id = 'openCustomerDirectory'; directory.textContent = '打开 Customer';
  directory.dataset.actionId = 'customer-context.directory'; directory.dataset.uiActionRequired = 'true';
  directory.title = 'http://127.0.0.1:4174/?appPage=credentials';
  controls.append(refresh, directory); body.append(name, message, list, controls);
  const credentialPanel = document.createElement('section'); credentialPanel.id = 'customerCredentialPanel'; credentialPanel.hidden = true;
  const credentialHeading = document.createElement('div'); credentialHeading.className = 'customer-credential-heading';
  const credentialTitle = document.createElement('strong'); credentialTitle.textContent = '账号资料';
  const refreshCredentials = document.createElement('button'); refreshCredentials.type = 'button'; refreshCredentials.id = 'refreshCustomerCredentials'; refreshCredentials.textContent = '刷新资料';
  refreshCredentials.dataset.actionId = 'customer-credentials.refresh'; refreshCredentials.dataset.uiActionRequired = 'true';
  const credentialStatus = document.createElement('p'); credentialStatus.id = 'customerCredentialStatus'; credentialStatus.setAttribute('role', 'status'); credentialStatus.setAttribute('aria-live', 'polite');
  const credentialList = document.createElement('div'); credentialList.id = 'customerCredentialList';
  credentialHeading.append(credentialTitle, refreshCredentials); credentialPanel.append(credentialHeading, credentialStatus, credentialList); body.append(credentialPanel);
  card.querySelector('#pageCustomerShortcuts').before(body);
  let revision = 0, busy = false, backgroundScan = false, opening = false, result = null, key = '', timer = null, rendered = '', scanWork = null;
  let credentialRevision = 0, credentialKey = '', credentialCompany = '', credentialCustomerId = '', credentialBusy = false, secretEpoch = 0;
  const credentialRows = new Map();
  function hidePasswords() {
    secretEpoch++;
    for (const row of credentialRows.values()) {
      clearTimeout(row.timer); row.timer = null; row.revealed = false;
      row.secret.textContent = row.hasSecret ? '••••••' : '未保存密码'; row.reveal.textContent = '显示';
      row.reveal.setAttribute('aria-pressed', 'false');
    }
  }
  function resetCredentials() {
    credentialRevision++; hidePasswords(); credentialRows.clear(); credentialList.replaceChildren();
    credentialKey = ''; credentialCompany = ''; credentialCustomerId = ''; credentialBusy = false;
    credentialPanel.hidden = true; credentialStatus.textContent = '';
  }
  function credentialCurrent(requestKey, request) {
    return request === credentialRevision && requestKey === credentialKey && visible() && sourceKey() === key;
  }
  function credentialContext(value, selected) {
    const id = selected || value?.exactMatchId || (credentialCompany === value?.companyName ? credentialCustomerId : '');
    if (!visible() || value?.status !== 'ok' || !value?.token || !value.items?.some(item => item.id === id)) { resetCredentials(); return; }
    const next = `${sourceKey()}|${value.token}|${id}`;
    if (next === credentialKey) return;
    resetCredentials(); credentialKey = next; credentialCompany = value.companyName; credentialCustomerId = id;
    credentialPanel.hidden = false;
    void loadCredentials();
  }
  function textNode(tag, className, text) {
    const node = document.createElement(tag); node.className = className; node.textContent = text; return node;
  }
  function renderCredentials(items) {
    credentialList.replaceChildren(); credentialRows.clear();
    const groups = new Map();
    for (const item of items) {
      const groupKey = `${item.environmentId || ''}|${item.environmentName || '客户通用账号'}`;
      let group = groups.get(groupKey);
      if (!group) {
        group = document.createElement('section'); group.className = 'customer-credential-group';
        group.append(textNode('h4', 'customer-credential-group-title', item.environmentName || '客户通用账号'));
        groups.set(groupKey, group); credentialList.append(group);
      }
      const entry = document.createElement('article'); entry.className = 'customer-credential-row'; entry.dataset.credentialId = item.id;
      const heading = textNode('strong', 'customer-credential-name', item.name);
      const subline = [item.type, ...(item.accountNames || [])].filter(Boolean).join(' · ');
      entry.append(heading); if (subline) entry.append(textNode('small', 'customer-credential-meta', subline));
      const accountStatus = String(item.status || '').toUpperCase();
      if (accountStatus && accountStatus !== 'ACTIVE') entry.append(textNode('small', 'customer-credential-meta', ({ INACTIVE: '已停用', EXPIRED: '已过期' })[accountStatus] || item.status));
      const account = document.createElement('div'); account.className = 'customer-credential-field';
      account.append(textNode('span', 'customer-credential-label', '账号'), textNode('code', 'customer-credential-login', item.loginName || '未填写'));
      const copyLogin = document.createElement('button'); copyLogin.type = 'button'; copyLogin.textContent = '复制账号'; copyLogin.disabled = !item.loginName;
      copyLogin.dataset.actionId = 'customer-credentials.copy-login'; copyLogin.dataset.uiActionRequired = 'true';
      copyLogin.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(item.loginName); credentialStatus.textContent = '账号已复制'; }
        catch { credentialStatus.textContent = '账号复制失败，请选中账号手动复制'; }
      });
      account.append(copyLogin); entry.append(account);
      if (item.loginUrl) {
        const address = document.createElement('div'); address.className = 'customer-credential-field';
        address.append(textNode('span', 'customer-credential-label', '地址'), textNode('span', 'customer-credential-address', item.loginUrl)); entry.append(address);
      }
      if (item.port) entry.append(textNode('small', 'customer-credential-meta', `端口 · ${item.port}`));
      const password = document.createElement('div'); password.className = 'customer-credential-field';
      const secret = textNode('code', 'customer-credential-secret', item.hasSecret ? '••••••' : '未保存密码');
      password.append(textNode('span', 'customer-credential-label', '密码'), secret);
      const actions = document.createElement('div'); actions.className = 'customer-credential-actions';
      const reveal = document.createElement('button'); reveal.type = 'button'; reveal.textContent = '显示'; reveal.dataset.credentialAction = 'reveal'; reveal.setAttribute('aria-pressed', 'false');
      reveal.dataset.actionId = 'customer-credentials.reveal'; reveal.dataset.uiActionRequired = 'true';
      const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = '复制密码'; copy.dataset.credentialAction = 'copy';
      copy.dataset.actionId = 'customer-credentials.copy'; copy.dataset.uiActionRequired = 'true';
      reveal.disabled = copy.disabled = !item.hasSecret;
      const row = { secret, reveal, copy, hasSecret: item.hasSecret, revealed: false, timer: null, pending: false };
      credentialRows.set(item.id, row);
      reveal.addEventListener('click', () => void passwordAction(item.id, 'reveal'));
      copy.addEventListener('click', () => void passwordAction(item.id, 'copy'));
      actions.append(reveal, copy); password.append(actions); entry.append(password); group.append(entry);
    }
  }
  async function loadCredentials() {
    if (!credentialKey || !result?.token || credentialBusy) return;
    const requestKey = credentialKey, request = ++credentialRevision;
    hidePasswords(); credentialBusy = true; credentialStatus.textContent = '正在读取账号资料…'; sync();
    try {
      const response = await api.getCustomerContextCredentials({ token: result.token, customerId: credentialCustomerId });
      if (!credentialCurrent(requestKey, request)) return;
      if (response?.status !== 'ok') { renderCredentials([]); credentialStatus.textContent = response?.message || '资料读取失败，请刷新重试'; return; }
      renderCredentials(response.items || []);
      credentialStatus.textContent = response.items?.length ? `共 ${response.items.length} 条账号 · 密码显示15秒后隐藏${response.truncated ? '；更多记录请在 Customer 查看' : ''}` : '当前客户暂无账号资料，可在 Customer 中添加后刷新';
    } catch (error) {
      if (!credentialCurrent(requestKey, request)) return;
      renderCredentials([]); credentialStatus.textContent = window.QiyeErrorFeedback.describe(error, { fallback: '账号资料读取失败', nextStep: '请重新识别或刷新资料' });
    } finally { if (request === credentialRevision) { credentialBusy = false; sync(); } }
  }
  async function passwordAction(id, action) {
    const row = credentialRows.get(id);
    if (!row || !row.hasSecret || row.pending || credentialBusy || !result?.token || !visible() || (busy && !backgroundScan) || opening) return;
    if (action === 'reveal' && row.revealed) { hidePasswords(); credentialStatus.textContent = '密码已隐藏'; return; }
    hidePasswords();
    const requestKey = credentialKey, request = credentialRevision, epoch = secretEpoch;
    row.pending = true; row.reveal.disabled = row.copy.disabled = true;
    credentialStatus.textContent = action === 'copy' ? '正在复制密码…' : '正在读取密码…';
    try {
      const input = { token: result.token, customerId: credentialCustomerId, credentialId: id };
      const response = await (action === 'copy' ? api.copyCustomerContextCredential(input) : api.revealCustomerContextCredential(input));
      if (!credentialCurrent(requestKey, request) || epoch !== secretEpoch) return;
      if (response?.status !== 'ok') { credentialStatus.textContent = response?.message || '操作失败，请重试'; return; }
      if (action === 'reveal') {
        row.secret.textContent = response.secret; row.revealed = true; row.reveal.textContent = '隐藏'; row.reveal.setAttribute('aria-pressed', 'true');
        row.timer = setTimeout(() => { hidePasswords(); credentialStatus.textContent = '密码已自动隐藏'; }, 15000);
      }
      credentialStatus.textContent = response.message || '已完成';
    } catch (error) {
      if (credentialCurrent(requestKey, request) && epoch === secretEpoch) credentialStatus.textContent = window.QiyeErrorFeedback.describe(error, { fallback: '密码操作失败', nextStep: '请确认 Customer 权限后重试' });
    } finally {
      row.pending = false;
      if (credentialRows.get(id) === row) { row.reveal.disabled = row.copy.disabled = !row.hasSecret || credentialBusy; }
    }
  }
  function sourceKey() { return `${browserSnapshot?.activeTabId || ''}|${browserSnapshot?.url || ''}`; }
  function visible() { return !panel.hidden && !context.classList.contains('is-hidden') && document.getElementById('browserPage').classList.contains('is-visible'); }
  function sync() {
    const blocked = (busy && !backgroundScan) || opening;
    refresh.disabled = blocked;
    directory.disabled = blocked || !result?.token || !result?.baseUrl;
    list.querySelectorAll('button').forEach(button => { button.disabled = blocked; });
    refreshCredentials.disabled = blocked || credentialBusy;
    for (const row of credentialRows.values()) row.reveal.disabled = row.copy.disabled = blocked || credentialBusy || row.pending || !row.hasSecret;
  }
  function render(value, force = false) {
    result = value;
    credentialContext(value);
    const signature = JSON.stringify([value?.companyName, value?.status, value?.message, value?.exactMatchId, value?.items]);
    if (!force && rendered === signature) { sync(); return; }
    rendered = signature;
    name.textContent = value?.companyName ? `当前公司 · ${value.companyName}` : '';
    const items = value?.items || [];
    const labels = { ok: items.length ? (value.exactMatchId ? '已匹配' : '请选择') : '未找到', missing: '待识别', ambiguous: '需确认', 'not-open': '待连接', 'login-required': '需要登录', forbidden: '权限不足', timeout: '查询超时', offline: '连接失败', 'stale-page': '页面已变化' };
    badge.textContent = labels[value?.status] || '待识别';
    badge.className = `status-pill${value?.status === 'ok' && value.exactMatchId ? ' status-pill--ready' : ''}`;
    message.textContent = value?.status === 'ok' ? (items.length
      ? value.exactMatchId ? '已找到匹配客户，账号资料显示在下方。也可打开 Customer 完整资料。' : '找到以下候选，请核对名称后选择。'
      : 'Customer 中未找到对应客户，可打开系统继续查找，或选择已保存入口。') : value?.message || '等待联系人信息加载。';
    directory.textContent = value?.status === 'not-open' ? '连接 Customer 并查找' : value?.status === 'login-required' ? '打开 Customer 登录' : '打开 Customer';
    list.replaceChildren();
    for (const item of items) {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'customer-context-match'; button.dataset.customerContextId = item.id;
      button.dataset.actionId = 'customer-context.open'; button.dataset.uiActionRequired = 'true';
      const title = document.createElement('strong'); title.textContent = item.name;
      const detail = document.createElement('small'); detail.textContent = `${item.id === value.exactMatchId ? '名称匹配 · ' : ''}客户 #${item.id} · 打开资料`;
      button.append(title, detail); button.addEventListener('click', () => void open(item.id)); list.append(button);
      if (!value.exactMatchId) {
        const inspect = document.createElement('button'); inspect.type = 'button'; inspect.textContent = `查看 ${item.name} 的账号`; inspect.dataset.customerInspectId = item.id;
        inspect.dataset.actionId = 'customer-credentials.select'; inspect.dataset.uiActionRequired = 'true';
        inspect.addEventListener('click', () => credentialContext(result, item.id)); list.append(inspect);
      }
    }
    sync();
  }
  async function scan(force = false, connect = false) {
    if (!visible() || browserSnapshot?.loading || opening || (busy && (!force || !backgroundScan))) return;
    if (busy && backgroundScan && force) {
      const requestedKey = sourceKey();
      try { await scanWork; } catch { /* Retry explicitly after the passive scan settles. */ }
      if (requestedKey === sourceKey()) return scan(force, connect);
      return;
    }
    const requestKey = sourceKey(), request = ++revision; busy = true;
    if (force) resetCredentials();
    backgroundScan = Boolean(result) && !force;
    if (!result) { badge.textContent = '正在识别'; message.textContent = '正在识别联系人公司并查找 Customer…'; }
    sync();
    try {
      scanWork = api.scanCustomerContext({ tabId: browserSnapshot.activeTabId, force, connect });
      const value = await scanWork;
      if (request !== revision || requestKey !== sourceKey() || !visible()) return;
      render(value, force);
    } catch (error) {
      if (request !== revision || requestKey !== sourceKey() || !visible()) return;
      render({ status: 'error', items: [], message: window.QiyeErrorFeedback.describe(error, { fallback: '客户识别未完成', nextStep: '请重新识别' }) });
    } finally { if (request === revision) { busy = false; backgroundScan = false; sync(); } }
  }
  async function open(customerId) {
    if (!result?.token || (busy && !backgroundScan) || opening) return;
    const requestKey = sourceKey(), request = ++revision;
    busy = false; backgroundScan = false;
    opening = true; sync(); message.textContent = customerId ? '正在打开客户资料…' : '正在打开 Customer…';
    hidePasswords();
    try { await api.openCustomerContext({ token: result.token, customerId, directory: !customerId }); }
    catch (error) { if (request === revision && requestKey === sourceKey()) message.textContent = window.QiyeErrorFeedback.describe(error, { fallback: '客户资料打开失败', nextStep: '请重新识别后重试' }); }
    finally { if (request === revision) { opening = false; sync(); } }
  }
  function update() {
    const next = sourceKey();
    const changed = next !== key;
    if (changed) { key = next; revision++; busy = false; backgroundScan = false; opening = false; result = null; render(null); }
    clearTimeout(timer);
    if (visible()) { void scan(changed); timer = setTimeout(update, 4000); }
    else resetCredentials();
  }
  refresh.addEventListener('click', () => void scan(true)); directory.addEventListener('click', () => void (result?.status === 'not-open' ? scan(true, true) : open()));
  refreshCredentials.addEventListener('click', () => void loadCredentials());
  window.addEventListener('blur', hidePasswords);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hidePasswords(); });
  window.addEventListener('pagehide', resetCredentials);
  new MutationObserver(update).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(update).observe(context, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(update).observe(document.getElementById('browserPage'), { attributes: true, attributeFilter: ['class'] });
  let documentLoading = false;
  api.onBrowserState(snapshot => {
    const loading = Boolean(snapshot?.loading), settled = documentLoading && !loading;
    if (loading && !documentLoading) { revision++; busy = false; backgroundScan = false; opening = false; render(null); }
    documentLoading = loading;
    if (sourceKey() !== key || settled) update();
  });
  api.onCustomerContextInvalidated?.(payload => {
    if (payload?.sourceTabId === browserSnapshot?.activeTabId) { resetCredentials(); badge.textContent = '正在识别'; message.textContent = '联系人公司已变化，正在重新匹配…'; }
  });
  window.QiyeCustomerContext = { refresh: update };
  update();
})();
