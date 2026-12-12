const { randomUUID } = require('node:crypto');
const PRESETS = Object.freeze({
  '163': { name: '网易 163', host: 'imap.163.com' },
  '126': { name: '网易 126', host: 'imap.126.com' },
  qq: { name: 'QQ 邮箱', host: 'imap.qq.com' },
  'gmail-imap': { name: 'Gmail · 应用专用密码', host: 'imap.gmail.com' },
  imap: { name: '企业邮箱 / 其他 IMAP', host: '' },
  gmail: { name: 'Gmail · Google 授权', oauth: true },
  microsoft: { name: 'Outlook / Microsoft 365 · 授权', oauth: true },
});
function normalizeAccount(input, previous) {
  if (!input || !PRESETS[input.provider]) throw new Error('请选择邮箱类型');
  const address = String(input.address || '').trim();
  if (!/^[^\s@<>]{1,128}@[^\s@<>]{1,180}\.[^\s@<>]+$/.test(address) || address.length > 254) throw new Error('请输入完整邮箱地址');
  const preset = PRESETS[input.provider];
  const host = preset.host || String(input.host || '').trim().toLowerCase();
  if (!preset.oauth && (!/^[a-z0-9][a-z0-9.-]{0,251}[a-z0-9]$/i.test(host) || host.includes('..'))) throw new Error('请输入 IMAP 服务器域名');
  const port = preset.host ? 993 : Number(input.port || 993);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('服务器端口无效');
  return { id: previous?.id || randomUUID(), provider: input.provider, address,
    label: String(input.label || address).trim().slice(0, 60), host, port,
    enabled: input.enabled !== false, createdAt: previous?.createdAt || new Date().toISOString() };
}
class MailAccountStore {
  constructor(db, databasePath) {
    this.db = db;
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='local_mail_accounts'").get()) {
      if (databasePath && databasePath !== ':memory:') db.prepare('VACUUM INTO ?').run(`${databasePath}.pre-mail-${randomUUID()}.db`);
      db.exec('BEGIN IMMEDIATE');
      try { db.exec('CREATE TABLE local_mail_accounts (id TEXT PRIMARY KEY, payload TEXT NOT NULL)'); db.exec('COMMIT'); }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    }
  }
  list() { return this.db.prepare('SELECT payload FROM local_mail_accounts ORDER BY rowid').all().map(row => JSON.parse(row.payload)); }
  get(id) { return this.list().find(item => item.id === id); }
  put(account) { this.db.prepare('INSERT INTO local_mail_accounts (id,payload) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').run(account.id, JSON.stringify(account)); }
  delete(id) { this.db.prepare('DELETE FROM local_mail_accounts WHERE id=?').run(id); }
}
module.exports = { PRESETS, normalizeAccount, MailAccountStore };
