const { PRESETS, normalizeAccount } = require('./store.cjs');
const { extractCodes } = require('./otp.cjs');
const { imapMessages, apiMessages, authorizedAddress } = require('./providers.cjs');
const { authorize, refreshTokens } = require('./oauth.cjs');
class MailCodeService {
  constructor({ store, secrets, openExternal, onChanged = () => {}, readImap = imapMessages, readApi = apiMessages, now = Date.now }) {
    Object.assign(this, { store, secrets, openExternal, onChanged, readImap, readApi, now });
    this.codes = new Map(); this.status = new Map(); this.pending = new Map(); this.generation = new Map();
    this.secretQueue = Promise.resolve(); this.authorization = new Map(); this.disposed = false;
    this.connections = 0; this.connectionWaiters = [];
  }
  async acquireConnection() {
    if (this.connections < 3) this.connections++;
    else await new Promise(resolve => this.connectionWaiters.push(resolve));
    return () => { const next = this.connectionWaiters.shift(); if (next) next(); else this.connections--; };
  }
  secretWrite(task) { const next = this.secretQueue.then(task); this.secretQueue = next.catch(() => {}); return next; }
  snapshot() {
    const accounts = this.store.list();
    const codes = [...this.codes.values()].flat().filter(code => code.expiresAt > this.now() && accounts.some(a => a.id === code.accountId && a.enabled))
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    return { accounts: accounts.map(account => ({ ...account, ...(this.status.get(account.id) || { state: 'idle', message: '尚未检查' }) })), codes,
      providers: PRESETS, refreshing: this.pending.size > 0 };
  }
  emit() { if (!this.disposed) this.onChanged(this.snapshot()); }
  start() { this.timer = setInterval(() => void this.refresh(), 30000); this.timer.unref?.(); void this.refresh(); }
  async save(input) {
    if (this.disposed) throw new Error('邮箱服务已关闭');
    const previous = input.id ? this.store.get(input.id) : null;
    if (input.id && !previous) throw new Error('邮箱已被移除');
    if (!previous && this.store.list().length >= 20) throw new Error('最多添加 20 个邮箱');
    const account = normalizeAccount(input, previous);
    if (this.store.list().some(a => a.id !== account.id && a.address.toLowerCase() === account.address.toLowerCase())) throw new Error('此邮箱已添加，请编辑已有账号');
    const before = previous ? await this.secrets.get(previous.id) : null;
    const same = previous?.provider === account.provider && previous?.address === account.address && previous?.host === account.host && previous?.port === account.port;
    const secret = same ? { ...before } : {};
    if (PRESETS[account.provider].oauth) {
      const clientId = String(input.clientId || secret.clientId || '').trim();
      if (!clientId || clientId.length > 300 || /[\s<>]/.test(clientId)) throw new Error('请填写 OAuth 应用 Client ID');
      if (clientId !== secret.clientId) { delete secret.accessToken; delete secret.refreshToken; }
      secret.clientId = clientId;
      if (input.clientSecret) secret.clientSecret = String(input.clientSecret).trim().slice(0, 500);
    } else {
      if (input.password) secret.password = String(input.password).trim();
      if (!secret.password || secret.password.length > 1000) throw new Error('请填写客户端授权码或应用专用密码');
    }
    this.generation.set(account.id, (this.generation.get(account.id) || 0) + 1);
    this.pending.get(account.id)?.controller.abort(); this.authorization.get(account.id)?.abort();
    await this.secretWrite(() => this.secrets.set(account.id, secret));
    this.store.put(account); this.codes.delete(account.id);
    this.status.set(account.id, { state: 'idle', message: PRESETS[account.provider].oauth && !secret.accessToken ? '请点击授权登录' : '已保存，等待检查连接' });
    this.emit(); return account;
  }
  async remove(id) {
    this.generation.set(id, (this.generation.get(id) || 0) + 1);
    this.pending.get(id)?.controller.abort(); this.authorization.get(id)?.abort();
    await this.secretWrite(() => this.secrets.delete(id));
    this.store.delete(id); this.codes.delete(id); this.status.delete(id); this.emit();
  }
  async connect(id) {
    const account = this.store.get(id);
    if (!account || !PRESETS[account.provider].oauth) throw new Error('请选择需要授权的邮箱');
    if (this.authorization.has(id)) throw new Error('正在等待浏览器授权，可取消后重试');
    const controller = new AbortController(), generation = this.generation.get(id);
    this.authorization.set(id, controller); this.status.set(id, { state: 'authorizing', message: '请在系统浏览器完成授权' }); this.emit();
    try {
      const secret = await authorize(account.provider, await this.secrets.get(id) || {}, account.address, this.openExternal, controller.signal);
      const address = await authorizedAddress(account.provider, secret, controller.signal);
      if (address !== account.address.toLowerCase()) throw new Error('授权账号与所填邮箱不一致，请重新选择账号');
      if (!this.store.get(id) || this.generation.get(id) !== generation) return;
      await this.secretWrite(() => this.secrets.set(id, secret));
      this.authorization.delete(id); this.status.delete(id); await this.refresh(id, true);
    } catch (error) {
      if (this.store.get(id) && this.generation.get(id) === generation) this.status.set(id, { state: 'error', message: error.message.startsWith('授权账号') ? error.message : '授权未完成，请核对应用配置或重新授权' });
    } finally { this.authorization.delete(id); this.emit(); }
  }
  cancelAuthorization(id) { this.authorization.get(id)?.abort(); }
  async refresh(id, force = false) {
    if (this.disposed) return;
    const accounts = this.store.list().filter(a => a.enabled && (!id || a.id === id));
    // Bound parallel connections to avoid opening twenty TLS sessions at once.
    for (let start = 0; start < accounts.length; start += 3) await Promise.all(accounts.slice(start, start + 3).map(a => this.refreshOne(a, force)));
    this.emit();
  }
  async refreshOne(account, force) {
    if (this.disposed || this.authorization.has(account.id)) return;
    if (this.pending.has(account.id)) return this.pending.get(account.id).promise;
    const prior = this.status.get(account.id);
    if (prior?.checkedAt && this.now() - prior.checkedAt < (force ? 5000 : 28000)) return;
    const controller = new AbortController(), generation = this.generation.get(account.id);
    const promise = (async () => {
      this.status.set(account.id, { ...prior, state: 'checking', message: '正在收取最近邮件' }); this.emit();
      let release;
      try {
        release = await this.acquireConnection();
        controller.signal.throwIfAborted();
        if (this.disposed || !this.store.get(account.id) || this.generation.get(account.id) !== generation) return;
        let secret = await this.secrets.get(account.id);
        if (!secret) throw new Error('MISSING_AUTH');
        const oauth = PRESETS[account.provider].oauth;
        if (oauth && (!secret.accessToken || secret.expiresAt < this.now() + 60000)) {
          secret = await refreshTokens(account.provider, secret, controller.signal);
          if (this.generation.get(account.id) !== generation) return;
          await this.secretWrite(() => this.secrets.set(account.id, secret));
        }
        const messages = await (oauth ? this.readApi : this.readImap)(account, secret, controller.signal);
        if (this.disposed || !this.store.get(account.id) || this.generation.get(account.id) !== generation) return;
        this.codes.set(account.id, messages.flatMap(message => extractCodes({ ...message, accountId: account.id }, this.now())));
        this.status.set(account.id, { state: 'connected', message: '连接正常', checkedAt: this.now() });
      } catch {
        if (!this.disposed && this.store.get(account.id) && this.generation.get(account.id) === generation)
          this.status.set(account.id, { state: 'error', message: PRESETS[account.provider].oauth ? '连接失败，请检查网络、应用权限或重新授权' : '连接失败，请检查网络、IMAP 服务和授权码', checkedAt: this.now() });
      } finally { release?.(); this.pending.delete(account.id); this.emit(); }
    })();
    this.pending.set(account.id, { promise, controller }); return promise;
  }
  getCode(id) { const code = this.snapshot().codes.find(item => item.id === id); if (!code) throw new Error('验证码已超出展示时间，请刷新后使用新邮件'); return code; }
  dispose() { this.disposed = true; clearInterval(this.timer); for (const p of this.pending.values()) p.controller.abort(); for (const c of this.authorization.values()) c.abort(); this.codes.clear(); }
}
module.exports = { MailCodeService };
