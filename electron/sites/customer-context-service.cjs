const { randomUUID } = require('node:crypto');
const { ZOHO_DESK_HOSTS } = require('../assistants/builtins/zoho-desk.cjs');
const { buildZohoCustomerContextScript, normalizeCompanyName } = require('./zoho-customer-context.cjs');

function isZohoCustomerPage(url) {
  try { const value = new URL(url); return value.protocol === 'https:' && ZOHO_DESK_HOSTS.includes(value.hostname); }
  catch { return false; }
}

function bounded(work, timeout = 8000) {
  let timer;
  return Promise.race([work, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('客户识别超时，请稍后重试')), timeout);
  })]).finally(() => clearTimeout(timer));
}

// Customer names and the ticket association remain in memory only. A result
// token authorizes one of the exact IDs returned by the directory, never an
// arbitrary renderer-provided URL or customer ID.
function createCustomerContextService({ activeTab, findTab, currentUrl, directory, openTarget, listCredentials, readSecret, copySecret, invalidate = () => {}, now = Date.now }) {
  const cache = new WeakMap(), pending = new WeakMap(), issued = new Map();
  function capture(tab) {
    const contents = tab?.view?.webContents;
    if (!tab || !contents || contents.isDestroyed() || !isZohoCustomerPage(currentUrl(tab))) return null;
    return { tab, contents, url: currentUrl(tab), documentId: tab.navigationDocumentId || 0 };
  }
  function valid(source, requireActive = true) {
    return source && findTab(source.tab.tabId) === source.tab && (!requireActive || activeTab() === source.tab)
      && source.tab.view?.webContents === source.contents && !source.contents.isDestroyed()
      && currentUrl(source.tab) === source.url && (source.tab.navigationDocumentId || 0) === source.documentId;
  }
  async function company(source) {
    const result = await bounded(source.contents.executeJavaScript(buildZohoCustomerContextScript()), 2500);
    if (!valid(source)) throw new Error('当前工单已变化，请重新识别客户');
    return result;
  }
  function publish(source, value) {
    for (const [token, entry] of issued) if (entry.expires <= now() || entry.source.tab === source.tab) issued.delete(token);
    while (issued.size >= 30) issued.delete(issued.keys().next().value);
    const token = randomUUID();
    const result = { ...value, token, sourceTabId: source.tab.tabId };
    issued.set(token, { source, value: result, credentialIds: new Map(), expires: now() + 5 * 60_000 });
    cache.set(source.tab, { source, result, at: now() });
    return result;
  }
  async function scan(input = {}) {
    const source = capture(activeTab());
    if (!source || (input.tabId && input.tabId !== source.tab.tabId)) return { status: 'unavailable', items: [] };
    if (pending.has(source.tab)) return pending.get(source.tab);
    const operation = (async () => {
      const detected = await company(source);
      const previous = cache.get(source.tab);
      if (previous && (detected.status !== 'detected' || normalizeCompanyName(previous.result.companyName) !== normalizeCompanyName(detected.name))) {
        invalidate({ sourceTabId: source.tab.tabId });
      }
      if (detected.status !== 'detected') return publish(source, {
        status: detected.status, items: [], companyName: '',
        message: detected.status === 'ambiguous' ? '联系人信息中有多个公司，请使用手动客户入口。' : '尚未识别公司，请展开 Zoho 的“联系人信息”后重新识别。',
      });
      if (!input.force && !input.connect && previous && valid(previous.source) && previous.result.companyName === detected.name
        && now() - previous.at < (previous.result.status === 'ok' ? 60000 : 12000)) return previous.result;
      const result = await bounded(directory(source.tab, detected.name, { connect: input.connect === true }), 15000);
      if (!valid(source)) throw new Error('当前工单已变化，请重新识别客户');
      // SPA contact updates can happen without a URL or document change.
      const latest = await company(source);
      if (latest.status !== 'detected' || normalizeCompanyName(latest.name) !== normalizeCompanyName(detected.name)) {
        throw new Error('联系人公司已变化，请重新识别客户');
      }
      return publish(source, { ...result, companyName: detected.name });
    })();
    pending.set(source.tab, operation);
    try { return await operation; } finally { if (pending.get(source.tab) === operation) pending.delete(source.tab); }
  }
  async function open(input = {}) {
    const entry = issued.get(input.token);
    if (!entry || entry.expires <= now() || !valid(entry.source)) throw new Error('客户匹配已过期或工单已变化，请重新识别');
    const latest = await company(entry.source);
    if (latest.status !== 'detected' || normalizeCompanyName(latest.name) !== normalizeCompanyName(entry.value.companyName)) {
      throw new Error('联系人公司已变化，请重新识别后打开');
    }
    const target = input.directory === true ? null : entry.value.items?.find(item => item.id === String(input.customerId));
    if (!target && input.directory !== true) throw new Error('客户不在当前匹配结果中，请重新识别');
    return openTarget(entry.source.tab, entry.value, target);
  }
  function credentialEntry(input) {
    const entry = issued.get(input?.token);
    if (!entry || entry.expires <= now() || !valid(entry.source)) throw new Error('客户匹配已过期或工单已变化，请重新识别');
    const target = entry.value.items?.find(item => item.id === String(input.customerId));
    if (entry.value.status !== 'ok' || !target) throw new Error('客户不在当前匹配结果中，请重新识别');
    return { entry, target };
  }
  async function verifyCredentialEntry(input, entry) {
    if (credentialEntry(input).entry !== entry) throw new Error('客户匹配已更新，请重新加载账号资料');
    const latest = await company(entry.source);
    if (latest.status !== 'detected' || normalizeCompanyName(latest.name) !== normalizeCompanyName(entry.value.companyName)) {
      invalidate({ sourceTabId: entry.source.tab.tabId });
      throw new Error('联系人公司已变化，请重新识别客户');
    }
    if (credentialEntry(input).entry !== entry) throw new Error('客户匹配已更新，请重新加载账号资料');
  }
  async function credentials(input = {}) {
    const { entry, target } = credentialEntry(input);
    entry.credentialIds.delete(target.id);
    await verifyCredentialEntry(input, entry);
    if (typeof listCredentials !== 'function') throw new Error('账号资料暂不可用，请在 Customer 中查看');
    const response = await bounded(listCredentials(entry.source.tab, entry.value, target), 15000);
    await verifyCredentialEntry(input, entry);
    if (response?.status === 'ok' && Array.isArray(response.items)) {
      entry.credentialIds.set(target.id, new Set(response.items.map(item => String(item.id))));
    }
    return response?.status === 'ok' ? response : { status: response?.status || 'offline', message: response?.message || '账号资料暂不可用', items: [] };
  }
  async function secret(input = {}) {
    if (!['reveal', 'copy'].includes(input.action) || !/^[1-9]\d{0,15}$/.test(String(input.credentialId)) || !Number.isSafeInteger(Number(input.credentialId))) {
      throw new Error('账号资料操作无效');
    }
    const { entry, target } = credentialEntry(input);
    if (!entry.credentialIds.get(target.id)?.has(String(input.credentialId))) throw new Error('账号不在当前客户资料中，请重新加载');
    await verifyCredentialEntry(input, entry);
    if (typeof readSecret !== 'function' || (input.action === 'copy' && typeof copySecret !== 'function')) throw new Error('密码操作暂不可用，请在 Customer 中查看');
    const response = await bounded(readSecret(entry.source.tab, entry.value, target, { credentialId: String(input.credentialId), action: input.action }), 15000);
    await verifyCredentialEntry(input, entry);
    if (response?.status !== 'ok') return { status: response?.status || 'offline', message: response?.message || '密码操作暂不可用' };
    if (typeof response.secret !== 'string' || response.secret.length > 32768) throw new Error('密码返回格式异常，请在 Customer 中查看');
    if (input.action === 'copy') {
      await copySecret(response.secret);
      return { status: 'ok', message: '密码已复制，30秒后自动清除', clearAfterSeconds: 30 };
    }
    return { status: 'ok', secret: response.secret, message: '密码将在15秒后隐藏' };
  }
  return { scan, open, credentials, secret };
}

module.exports = { createCustomerContextService, isZohoCustomerPage, bounded };
