(() => {
  'use strict';
  const $ = id => document.getElementById(id), mode = new URLSearchParams(location.search).get('mode');
  let state = null, pointerDown = false, codeRenderKey = '';
  const pending = new Set();
  const el = (tag, text, cls) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; return node; };
  function message(text, error = false) { $('feedback').textContent = text; $('feedback').className = error ? 'error' : ''; }
  async function call(input) { const result = await window.quickTools.action(input); if (!result.ok) throw new Error(result.error); return result.value; }
  async function run(key, task) { if (pending.has(key)) return; pending.add(key); try { await task(); } catch (error) { message(error.message, true); } finally { pending.delete(key); } }
  function button(label, handler, disabled = false) { const node = el('button', label); node.type = 'button'; node.disabled = disabled; node.dataset.quickAction = label; node.onclick = handler; return node; }
  function stamp(value) { return new Date(value).toLocaleTimeString('zh-CN', { hour:'2-digit', minute:'2-digit', second:'2-digit' }); }
  function bytes(value) { if (!value) return '0 B'; const unit = Math.min(3, Math.floor(Math.log(value) / Math.log(1024))); return `${(value / 1024 ** unit).toFixed(unit ? 1 : 0)} ${['B','KB','MB','GB'][unit]}`; }
  function accountFields() {
    const provider = $('provider').value, oauth = ['gmail','microsoft'].includes(provider);
    $('imapFields').hidden = oauth; $('customFields').hidden = provider !== 'imap'; $('oauthFields').hidden = !oauth;
    $('clientSecretLabel').hidden = provider !== 'gmail';
    $('oauthHint').textContent = provider === 'gmail'
      ? '使用 Google Cloud 中的桌面应用 OAuth 客户端，并启用 Gmail API。测试中的应用需添加自己的邮箱为测试用户。保存后点击“授权登录”。'
      : '使用 Microsoft Entra 应用 Client ID，账号类型包含个人 Microsoft 账号及所需组织；添加“移动和桌面应用”平台及 http://localhost 回调，授予委托 Mail.Read、User.Read 权限。组织可能要求管理员批准。保存后点击“授权登录”。';
  }
  function edit(account) {
    $('accountsPanel').open = true; $('accountId').value = account.id || ''; $('formTitle').textContent = account.id ? '编辑邮箱' : '添加邮箱';
    for (const key of ['address','label','host']) $(key).value = account[key] || '';
    $('provider').value = account.provider || '163'; $('port').value = account.port || 993; $('enabled').checked = account.enabled !== false;
    for (const key of ['password','clientId','clientSecret']) $(key).value = '';
    accountFields(); $('address').focus();
  }
  function renderMail() {
    $('subtitle').textContent = state.shortcut ? `${state.shortcut} 随时呼出 · 不切换网页` : '点击顶部“验证码”随时呼出';
    const selected = $('accountFilter').value;
    $('accountFilter').replaceChildren(new Option('全部邮箱', ''), ...state.accounts.map(a => new Option(a.label, a.id)));
    if (state.accounts.some(a => a.id === selected)) $('accountFilter').value = selected;
    $('fillHint').textContent = state.canFill ? `已记住 ${state.targetHost || '当前页面'} 的验证码输入框。点击“填入”后返回原页面，不会提交表单。`
      : `可直接复制。需要填入时，请先点击栖页网页中的验证码输入框，再${state.shortcut ? `按 ${state.shortcut}` : '点击顶部按钮'}呼出。`;
    if (!state.shortcutAvailable) $('fillHint').textContent += ' 快捷键被占用，可用顶部“验证码”按钮。';
    const codes = state.codes.filter(c => c.expiresAt > Date.now() && (!selected || c.accountId === selected));
    const nextCodeKey = JSON.stringify([codes, state.canFill, state.accounts.map(a => [a.id,a.label])]);
    if (nextCodeKey !== codeRenderKey) {
    codeRenderKey = nextCodeKey;
    $('codes').replaceChildren();
    if (!codes.length) $('codes').append(el('div', state.accounts.length ? '暂未找到最近的验证码。可刷新收件，并检查下方邮箱连接状态。' : '先添加邮箱，验证码会集中显示在这里。', 'empty'));
    for (const code of codes) {
      const account = state.accounts.find(a => a.id === code.accountId), card = el('article', undefined, 'card');
      card.append(el('div', `${account?.label || ''} · ${stamp(code.receivedAt)}`, 'meta'), el('div', code.code, 'code'), el('h3', code.subject), el('p', code.sender, 'meta'));
      const actions = el('div', undefined, 'actions');
      actions.append(button('复制', () => run(code.id, async () => { await call({ action:'copy', id:code.id }); message('验证码已复制'); })),
        button('填入当前页面', () => run(code.id, async () => { await call({ action:'fill', id:code.id }); message('已填入'); }), !state.canFill));
      card.append(actions); $('codes').append(card);
    }
    }
    $('accounts').replaceChildren();
    for (const account of state.accounts) {
      const row = el('div', undefined, 'account-line'); row.append(el('strong', account.label), el('p', account.address, 'meta'),
        el('p', `${account.enabled ? account.message : '已暂停后台检查'}${account.checkedAt ? ` · ${stamp(account.checkedAt)}` : ''}`, account.state === 'error' ? 'error' : 'meta'));
      const actions = el('div', undefined, 'actions');
      actions.append(button('编辑', () => edit(account)));
      if (['gmail','microsoft'].includes(account.provider)) actions.append(button(account.state === 'authorizing' ? '取消授权' : '授权登录', () => run(account.id, async () => {
        await call({ action: account.state === 'authorizing' ? 'cancel-authorize' : 'authorize', id:account.id });
      })));
      actions.append(button('移除', () => run(account.id, async () => { if (!confirm(`从栖页移除“${account.label}”？不会删除邮箱中的邮件。`)) return; await call({ action:'remove', id:account.id }); message('邮箱已移除'); })));
      row.append(actions); $('accounts').append(row);
    }
    $('refresh').textContent = state.refreshing ? '收取中…' : '刷新收件'; $('refresh').disabled = state.refreshing;
  }
  function renderDownloads() {
    const summary = state.summary;
    $('downloadSummary').textContent = summary.active ? `${summary.active} 个下载任务${summary.paused ? ' · 已暂停' : ` · ${bytes(summary.speed)}/s`}` : '没有正在下载的文件';
    $('downloads').replaceChildren();
    const labels = { queued:'等待下载', downloading:'正在下载', paused:'已暂停', completed:'下载完成', failed:'下载失败', cancelled:'已取消', interrupted:'下载已中断' };
    if (!state.items.length) $('downloads').append(el('div', '下载文件后，进度会显示在这里和栖页顶部。', 'empty'));
    for (const item of state.items) {
      const card = el('article', undefined, 'card'), head = el('div', undefined, 'download-head'); card.dataset.itemId = item.id;
      const percent = item.totalBytes > 0 ? Math.min(100, Math.floor(item.receivedBytes / item.totalBytes * 100)) : null;
      head.append(el('strong', item.title), el('span', item.status === 'completed' ? '完成' : percent === null ? '' : `${percent}%`, 'download-percent')); card.append(head);
      const progress = el('progress'); progress.max = 100; progress.setAttribute('aria-label', `${item.title}下载进度`); if (percent !== null) progress.value = percent; if (item.status === 'completed') progress.value = 100; card.append(progress);
      const remaining = item.totalBytes > item.receivedBytes && item.speedBytesPerSecond > 0 ? ` · 剩余约 ${Math.ceil((item.totalBytes - item.receivedBytes) / item.speedBytesPerSecond)} 秒` : '';
      card.append(el('p', `${labels[item.status] || item.status} · ${bytes(item.receivedBytes)}${item.totalBytes ? ` / ${bytes(item.totalBytes)}` : ' · 总大小未知'}${item.status === 'downloading' ? ` · ${bytes(item.speedBytesPerSecond)}/s${remaining}` : ''}`, 'meta'));
      if (item.error) card.append(el('p', item.error, 'error'));
      const actions = el('div', undefined, 'actions');
      const control = (label, command) => button(label, () => run(item.id, () => call({ action:'control', id:item.id, command })));
      if (['downloading','queued'].includes(item.status)) actions.append(control('暂停','pause'), control('取消','cancel'));
      if (item.status === 'paused') actions.append(control('继续','resume'), control('取消','cancel'));
      if (['failed','cancelled','interrupted'].includes(item.status)) actions.append(control('重试','retry'));
      if (item.status === 'completed') actions.append(button('打开文件', () => run(item.id, () => call({ action:'open-file', id:item.id }))), button('打开文件夹', () => run(item.id, () => call({ action:'reveal', id:item.id }))));
      card.append(actions); $('downloads').append(card);
    }
  }
  function render(value) {
    state = value;
    if (pointerDown) return;
    const focused = document.activeElement;
    const itemId = focused?.closest('[data-item-id]')?.dataset.itemId, action = focused?.dataset.quickAction;
    if (mode === 'mail') renderMail(); else renderDownloads();
    if (itemId && action) document.querySelector(`[data-item-id="${CSS.escape(itemId)}"] [data-quick-action="${CSS.escape(action)}"]`)?.focus({preventScroll:true});
  }
  document.addEventListener('pointerdown', () => { pointerDown = true; });
  const releasePointer = () => { pointerDown = false; setTimeout(() => { if (state) render(state); }, 0); };
  document.addEventListener('pointerup', releasePointer); document.addEventListener('pointercancel', releasePointer); window.addEventListener('blur', releasePointer);
  $('close').onclick = () => call({ action:'close' });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') void call({ action:'close' }); });
  if (mode === 'mail') {
    $('mailTools').hidden = false;
    $('subtitle').textContent = 'Ctrl+Alt+M 随时呼出 · 不切换网页';
    $('provider').onchange = accountFields; accountFields();
    $('refresh').onclick = () => run('refresh', async () => { message('正在检查邮箱…'); render(await call({ action:'refresh' })); message('收件检查完成'); });
    $('manage').onclick = () => { $('accountsPanel').open = !$('accountsPanel').open; if ($('accountsPanel').open) $('accountsPanel').scrollIntoView({ behavior:'smooth' }); };
    $('resetForm').onclick = () => edit({}); $('accountFilter').onchange = renderMail;
    $('accountForm').onsubmit = event => { event.preventDefault(); void run('save', async () => {
      $('saveAccount').disabled = true;
      try {
        const account = Object.fromEntries(['provider','address','label','password','host','port','clientId','clientSecret'].map(key => [key, $(key).value]));
        account.id = $('accountId').value || undefined; account.enabled = $('enabled').checked;
        await call({ action:'save', account }); edit({}); message('邮箱已保存。授权类型请点击“授权登录”，其他邮箱正在检查连接。');
      } finally { $('saveAccount').disabled = false; }
    }); };
    setInterval(() => { if (state) renderMail(); }, 15000);
  } else { $('downloadTools').hidden = false; $('title').textContent = '下载进度'; $('subtitle').textContent = '文件、视频的下载状态集中查看'; }
  window.quickTools.onChanged(render);
  void run('init', async () => { render(await call({ action:'snapshot' })); if (mode === 'mail' && !state.accounts.length) $('accountsPanel').open = true; });
})();
