(() => {
  // Bind before app.js detaches settings cards into its section registry.
  const panel = document.getElementById('releaseCleanupPanel');
  if (!panel) return;
  const api = window.siteNest;
  let busy = false, scanned = false, items = [], selected = new Set(), preview = null, expiryTimer;
  panel.classList.add('release-cleanup');
  panel.innerHTML = `
    <div class="release-cleanup-heading"><div><h4>旧文件管理</h4><p>检查旧程序和测试资料，先查看清单，再决定清理哪些。</p></div>
      <button type="button" class="secondary-button compact-button" data-cleanup="scan" data-action-id="cleanup.scan">检查旧文件</button></div>
    <p class="release-cleanup-boundary">保留当前版本、正在使用的程序和一个可回退版本。账号、浏览记录和站点数据不在清理范围内。</p>
    <div class="release-cleanup-status" data-cleanup="status" role="status" aria-live="polite" tabindex="-1" hidden></div>
    <div class="release-cleanup-results" data-cleanup="results" hidden>
      <p class="release-cleanup-summary" data-cleanup="summary"></p>
      <div class="release-cleanup-list" data-cleanup="list" role="region" aria-label="检查到的旧文件" tabindex="0"></div>
      <div class="release-cleanup-actions" data-cleanup="selectionActions"><span data-cleanup="selection" aria-live="polite"></span>
        <button type="button" class="primary-button compact-button" data-cleanup="preview" data-action-id="cleanup.preview" disabled>预览清理</button></div>
    </div>
    <section class="release-cleanup-preview" data-cleanup="confirmation" aria-labelledby="releaseCleanupPreviewTitle" hidden>
      <h4 id="releaseCleanupPreviewTitle" tabindex="-1">确认清理清单</h4>
      <p data-cleanup="previewSummary"></p>
      <p>以下目录将移至回收站；需要时可从回收站还原。清空回收站后，磁盘空间才会实际释放。</p>
      <div class="release-cleanup-list release-cleanup-preview-list" data-cleanup="previewList" role="region" aria-label="将移至回收站的完整目录清单" tabindex="0"></div>
      <div class="release-cleanup-actions"><span data-cleanup="expiry" role="status"></span><div>
        <button type="button" class="secondary-button compact-button" data-cleanup="cancel">返回选择</button>
        <button type="button" class="primary-button compact-button" data-cleanup="confirm" data-action-id="cleanup.confirm">确认移至回收站</button>
      </div></div>
    </section>
    <div class="release-cleanup-outcome" data-cleanup="outcome" hidden></div>`;
  const get = key => panel.querySelector(`[data-cleanup="${key}"]`);
  const formatBytes = value => {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes < 0) return '容量未知';
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let size = bytes / 1024, index = 0;
    while (size >= 1024 && index < units.length - 1) { size /= 1024; index++; }
    return `${size.toLocaleString('zh-CN', { maximumFractionDigits: 1 })} ${units[index]}`;
  };
  const metadata = item => `${item.sizeComplete === false ? '至少 ' : ''}${formatBytes(item.bytes)} · ${Number.isInteger(item.fileCount) ? `${item.fileCount.toLocaleString('zh-CN')} 个文件${item.sizeComplete === false ? '（未完整统计）' : ''}` : '文件数未知'}`;
  const chosen = () => items.filter(item => !item.protected && selected.has(item.id));
  const previewExpired = () => !preview || !Number.isFinite(Date.parse(preview.expiresAt)) || Date.now() >= Date.parse(preview.expiresAt);
  function message(text = '', kind = 'info') {
    const status = get('status');
    status.textContent = text; status.hidden = !text; status.dataset.kind = kind;
  }
  function errorMessage(error, fallback) {
    const text = String(error?.message || '').replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '').trim();
    return text && /[\u4e00-\u9fff]/.test(text) && text.length <= 500 ? text : fallback;
  }
  function sync() {
    const list = chosen();
    get('scan').disabled = busy;
    get('scan').textContent = busy && !preview ? '正在处理…' : scanned ? '重新检查' : '检查旧文件';
    get('preview').disabled = busy || !list.length;
    get('cancel').disabled = busy;
    get('confirm').disabled = busy || previewExpired();
    get('confirm').textContent = busy && preview ? '正在移至回收站…' : '确认移至回收站';
    panel.querySelectorAll('[data-cleanup-select]').forEach(input => { input.disabled = busy || Boolean(preview) || input.dataset.protected === 'true'; });
    get('selection').textContent = list.length ? `已选 ${list.length} 项 · ${formatBytes(list.reduce((sum, item) => sum + (Number(item.bytes) || 0), 0))}` : '尚未选择清理项目';
    panel.setAttribute('aria-busy', String(busy));
  }
  function clearPreview() {
    preview = null; clearInterval(expiryTimer); expiryTimer = undefined;
    get('confirmation').hidden = true; get('selectionActions').hidden = false;
    get('previewList').replaceChildren(); sync();
  }
  function textNode(tag, text, className) {
    const node = document.createElement(tag); node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function focusVisible(node) {
    if (node?.isConnected && node.checkVisibility()) node.focus({ preventScroll: true });
  }
  function renderItems() {
    const list = get('list'); list.replaceChildren();
    for (const [kind, label] of [['release', '旧程序'], ['artifacts', '测试资料']]) {
      const entries = items.filter(item => item.kind === kind);
      if (!entries.length) continue;
      const group = document.createElement('fieldset'); group.className = 'release-cleanup-group';
      group.append(textNode('legend', `${label} · ${entries.length} 项`));
      for (const item of entries) {
        const row = document.createElement('label'); row.className = 'release-cleanup-item';
        row.classList.toggle('is-protected', Boolean(item.protected));
        const input = document.createElement('input'); input.type = 'checkbox'; input.dataset.cleanupSelect = item.id;
        input.dataset.protected = String(Boolean(item.protected)); input.checked = !item.protected && selected.has(item.id);
        input.setAttribute('aria-label', `${item.name}，${metadata(item)}${item.protected ? `，保留：${item.reason || '该目录受保护'}` : ''}`);
        input.addEventListener('change', () => {
          if (busy || preview || item.protected) return;
          if (input.checked) selected.add(item.id); else selected.delete(item.id);
          get('outcome').hidden = true; sync();
        });
        const copy = document.createElement('span'); copy.className = 'release-cleanup-item-copy';
        const heading = document.createElement('span'); heading.className = 'release-cleanup-item-heading';
        heading.append(textNode('strong', item.name), textNode('span', metadata(item), 'release-cleanup-size'));
        copy.append(heading, textNode('code', item.path, 'release-cleanup-path'));
        if (item.protected) copy.append(textNode('small', `保留 · ${item.reason || '该目录受保护'}`, 'release-cleanup-protection'));
        else if (item.reason) copy.append(textNode('small', item.reason));
        row.append(input, copy); group.append(row);
      }
      list.append(group);
    }
    if (!items.length) list.append(textNode('p', '没有检查到需要管理的旧程序或测试资料。', 'form-hint'));
    const eligible = items.filter(item => !item.protected), bytes = eligible.reduce((sum, item) => sum + (Number(item.bytes) || 0), 0);
    get('summary').textContent = `${eligible.length} 项可清理 · ${formatBytes(bytes)}；${items.length - eligible.length} 项保留。`;
    get('results').hidden = false; sync();
  }
  async function scan() {
    if (busy) return;
    clearPreview(); busy = true; sync(); get('outcome').hidden = true;
    message('正在检查程序目录和测试资料，文件较多时可能需要一些时间…', 'loading');
    try {
      if (!api?.scanOldFiles) throw new Error('当前版本暂不支持检查旧文件。');
      const result = await api.scanOldFiles(); scanned = true;
      if (!result?.available) {
        items = []; selected.clear(); get('results').hidden = true;
        message(result?.reason || '当前目录不支持清理，请从正式目录版运行后再检查。');
        return;
      }
      items = Array.isArray(result.items) ? result.items : [];
      selected = new Set([...selected].filter(id => items.some(item => item.id === id && !item.protected)));
      renderItems();
      const warnings = Array.isArray(result.warnings) ? result.warnings.filter(Boolean).map(value => typeof value === 'string' ? value : value.message || '').filter(Boolean) : [];
      message(warnings.length ? `检查已完成。${warnings.join('；')}` : '检查已完成。仅清理你勾选并确认的项目。', warnings.length ? 'warning' : 'info');
    } catch (error) {
      message(errorMessage(error, '检查未完成，已有选择已保留。请点击“重新检查”再试。'), 'error');
    } finally { busy = false; sync(); }
  }
  async function makePreview() {
    if (busy || !chosen().length) return;
    busy = true; sync(); get('outcome').hidden = true;
    message('正在核对所选目录和需要保留的版本…', 'loading');
    try {
      const result = await api.previewOldFiles({ ids: chosen().map(item => item.id) });
      if (!result?.token || !Array.isArray(result.items) || !result.items.length || !Number.isFinite(Date.parse(result.expiresAt))) throw new Error('清理清单未能生成，请重新检查后再试。');
      preview = result; const list = get('previewList'); list.replaceChildren();
      for (const item of result.items) {
        const row = document.createElement('div'); row.className = 'release-cleanup-preview-item';
        row.append(textNode('strong', item.name), textNode('span', metadata(item), 'release-cleanup-size'), textNode('code', item.path, 'release-cleanup-path')); list.append(row);
      }
      get('previewSummary').textContent = `共 ${result.items.length} 个目录、${Number(result.totalFiles || 0).toLocaleString('zh-CN')} 个文件，占用 ${formatBytes(result.totalBytes)}。`;
      get('confirmation').hidden = false; get('selectionActions').hidden = true;
      message('请核对以下完整目录清单。确认后才会移至回收站。');
      const updateExpiry = () => {
        const expired = previewExpired();
        get('expiry').textContent = expired ? '清单已过期，请返回选择后重新预览。' : '目录或运行状态发生变化时，需要重新预览。';
        sync();
      };
      updateExpiry(); expiryTimer = setInterval(updateExpiry, 250);
      focusVisible(panel.querySelector('#releaseCleanupPreviewTitle'));
      if (get('confirmation').checkVisibility()) get('confirmation').scrollIntoView({ block: 'nearest', behavior: 'instant' });
    } catch (error) { message(errorMessage(error, '清理预览未完成，选择已保留。请重新预览，或重新检查目录。'), 'error'); }
    finally { busy = false; sync(); }
  }
  function renderOutcome(result) {
    const outcome = get('outcome'); outcome.replaceChildren(); outcome.hidden = false;
    const deleted = Array.isArray(result.deleted) ? result.deleted : [], failed = Array.isArray(result.failed) ? result.failed : [];
    if (deleted.length) {
      outcome.append(textNode('p', `已将 ${deleted.length} 个目录移至回收站，占用 ${formatBytes(result.totalBytes)}。清空回收站后才会实际释放空间。`, 'release-cleanup-success'));
      const details = document.createElement('details'); details.append(textNode('summary', '查看已处理目录'));
      const list = document.createElement('ul');
      for (const item of deleted) list.append(textNode('li', item.path || item.name));
      details.append(list); outcome.append(details);
    }
    if (failed.length) {
      outcome.append(textNode('p', `${failed.length} 项未能清理，已保留选择。可重新预览后再试。`, 'release-cleanup-failure'));
      const list = document.createElement('ul');
      for (const item of failed) {
        const row = document.createElement('li');
        row.append(textNode('code', item.path || item.name, 'release-cleanup-path'), textNode('span', item.error || '目录暂时无法移至回收站，请稍后再试。')); list.append(row);
      }
      outcome.append(list);
    }
    if (!deleted.length && !failed.length) outcome.append(textNode('p', result.message || '未清理任何目录，请重新检查。'));
  }
  async function cleanup() {
    if (busy || previewExpired()) return;
    const token = preview.token; busy = true; sync();
    message('正在将确认的目录移至回收站，请稍候…', 'loading');
    try {
      const result = await api.cleanupOldFiles({ token });
      if (!result || !Array.isArray(result.deleted) || !Array.isArray(result.failed)) throw new Error('清理结果暂时无法确认，请重新检查目录。');
      const deletedIds = new Set(result.deleted.map(item => item.id));
      items = items.filter(item => !deletedIds.has(item.id)); selected = new Set([...selected].filter(id => !deletedIds.has(id)));
      clearPreview(); renderItems(); renderOutcome(result);
      message(result.failed.length ? '部分项目未能清理，请查看下方原因。' : '清理已完成，可以在回收站查看已处理目录。', result.failed.length ? 'warning' : 'info');
      focusVisible(get('status'));
    } catch (error) {
      clearPreview();
      message(errorMessage(error, '清理未完成，选择已保留。请重新预览后再试。'), 'error');
      focusVisible(get('status'));
    } finally { busy = false; sync(); }
  }
  get('scan').addEventListener('click', () => void scan());
  get('preview').addEventListener('click', () => void makePreview());
  get('confirm').addEventListener('click', () => void cleanup());
  get('cancel').addEventListener('click', () => { if (busy) return; clearPreview(); message('选择已保留，可调整后重新预览。'); get('preview').focus(); });
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || !preview || busy) return;
    event.preventDefault(); event.stopPropagation(); get('cancel').click();
  });
  sync();
})();
