const { createHash, randomUUID } = require("node:crypto");

const fingerprint = value => createHash("sha256").update(String(value || "")).digest("hex");

// Links exist only for the lifetime of these runtime tabs. Persist neither a
// ticket URL nor a Customer-to-ticket association in user data or sync records.
function createCustomerReturnService({ findTab, currentUrl, now = Date.now }) {
  const links = new WeakMap(), pending = new Map();
  function capture(tab) {
    if (!tab || findTab(tab.tabId) !== tab) return null;
    const url = currentUrl(tab);
    if (!url) return null;
    let ticket = false;
    try { const parsed = new URL(url); ticket = /(^|\.)desk\.zoho\./i.test(parsed.hostname) || /\/tickets?(?:\/|$)/i.test(parsed.pathname); } catch {}
    return { tab, urlHash: fingerprint(url), label: ticket ? "返回原工单" : "返回原页面", noun: ticket ? "原工单" : "原页面" };
  }
  function issue(tab) {
    const source = capture(tab);
    if (!source) return "";
    for (const [id, value] of pending) if (value.expiresAt <= now()) pending.delete(id);
    while (pending.size >= 100) pending.delete(pending.keys().next().value);
    const token = randomUUID(); pending.set(token, { source, expiresAt: now() + 30 * 60_000 }); return token;
  }
  function resolve(token) {
    const item = pending.get(token);
    if (!item || item.expiresAt <= now()) {
      pending.delete(token);
      throw new Error("来源页面关联已过期，请回到工单重新右键选择客户入口");
    }
    return item.source;
  }
  function link(target, source) {
    if (!target || !source || target === source.tab) return;
    if (findTab(target.tabId) !== target) return;
    links.set(target, { ...source, targetHash: fingerprint(currentUrl(target)) });
  }
  function snapshot(target) {
    const value = target && links.get(target);
    if (!value || findTab(target.tabId) !== target || value.targetHash !== fingerprint(currentUrl(target))) return null;
    const alive = findTab(value.tab.tabId) === value.tab;
    const unchanged = alive && fingerprint(currentUrl(value.tab)) === value.urlHash;
    const message = !alive ? `${value.noun}标签已关闭，请重新打开工单后选择客户入口。`
      : !unchanged ? `${value.noun}标签已切换到其他页面，请回到原工单后再试。` : "切回之前的标签，保留页面状态";
    return { targetTabId: target.tabId, label: value.label, available: unchanged, message };
  }
  function sourceForReturn(target) {
    const status = snapshot(target);
    if (!status) throw new Error("当前页面没有可返回的工单，请从工单右键打开客户入口");
    if (!status.available) throw new Error(status.message);
    return links.get(target).tab;
  }
  return { capture, issue, resolve, link, snapshot, sourceForReturn };
}

module.exports = { createCustomerReturnService };
