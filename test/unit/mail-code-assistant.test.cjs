const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { extractCodes, MAX_AGE } = require('../../electron/mail/otp.cjs');
const { MailAccountStore, normalizeAccount } = require('../../electron/mail/store.cjs');
const { MailCodeService } = require('../../electron/mail/service.cjs');
const { downloadSummary } = require('../../electron/quick-tools.cjs');
const now = Date.now();
test('验证码要求近期收件及验证码语境，排除普通订单号和年份', () => {
  const message = { accountId:'a', id:'one', subject:'登录验证码', text:'验证码为 593821，10 分钟有效。', receivedAt:new Date(now) };
  assert.deepEqual(extractCodes(message, now).map(i => i.code), ['593821']);
  assert.deepEqual(extractCodes({ ...message, subject:'订单通知', text:'订单 593821 已完成' }, now), []);
  assert.deepEqual(extractCodes({ ...message, receivedAt:new Date(now - MAX_AGE - 1) }, now), []);
  assert.deepEqual(extractCodes({ ...message, text:'Security code: A3B4C5. Copyright 2026' }, now).map(i => i.code), ['A3B4C5']);
});
test('邮箱配置限制域名端口并保持本机账号，凭据不进入 SQLite', () => {
  const db = new DatabaseSync(':memory:'), store = new MailAccountStore(db);
  const account = normalizeAccount({ provider:'163', address:'fixture@163.com', password:'secret', host:'evil.invalid' });
  assert.equal(account.host, 'imap.163.com'); assert.equal(account.password, undefined);
  store.put(account); assert.deepEqual(store.get(account.id), account); store.delete(account.id); assert.equal(store.list().length, 0);
  assert.throws(() => normalizeAccount({ provider:'imap', address:'a@b.test', host:'bad/host' }));
  db.close();
});
function fixture(readImap) {
  const db = new DatabaseSync(':memory:'), store = new MailAccountStore(db), values = new Map();
  const secrets = { get: async id => values.get(id), set: async (id,v) => values.set(id,structuredClone(v)), delete: async id => values.delete(id) };
  const service = new MailCodeService({ store, secrets, openExternal:async()=>{}, readImap, now:()=>now });
  return { db, store, service, values };
}
test('并行多邮箱各自保留验证码，网络错误不泄露凭据，移除后不能再复制', async () => {
  const f = fixture(async account => {
    if (account.provider === 'qq') throw new Error('secret-value and private account must not surface');
    return [{id:'1',subject:'验证码',text:'验证码 593821',receivedAt:new Date(now)}];
  });
  const a = await f.service.save({ provider:'163', address:'one@163.com', password:'secret-value' });
  await f.service.save({ provider:'qq', address:'two@qq.com', password:'another' });
  await f.service.refresh(); const snapshot = f.service.snapshot();
  assert.equal(snapshot.codes.length, 1); assert.equal(snapshot.accounts.filter(a=>a.state==='error').length, 1);
  assert.ok(!JSON.stringify(snapshot).includes('secret-value'));
  assert.ok(!f.db.prepare('SELECT payload FROM local_mail_accounts').all().some(r=>r.payload.includes('password')));
  const id = snapshot.codes[0].id; await f.service.remove(a.id); assert.throws(()=>f.service.getCode(id));
  f.service.dispose(); f.db.close();
});
test('请求合并且移除邮箱后迟到的响应不会恢复验证码', async () => {
  let finish, calls = 0;
  const f = fixture(async () => { calls++; return new Promise(resolve => { finish = resolve; }); });
  const a = await f.service.save({ provider:'163', address:'one@163.com', password:'secret' });
  const first = f.service.refresh(), second = f.service.refresh();
  await new Promise(resolve=>setImmediate(resolve)); assert.equal(calls, 1);
  await f.service.remove(a.id); finish([{id:'one',subject:'验证码',text:'验证码 593821',receivedAt:new Date(now)}]);
  await Promise.all([first,second]); assert.equal(f.service.snapshot().codes.length, 0); assert.equal(f.service.snapshot().accounts.length, 0);
  f.service.dispose(); f.db.close();
});
test('下载汇总兼容未知大小、暂停、多个文件及完成归零', () => {
  const one = {status:'downloading',receivedBytes:25,totalBytes:100,speedBytesPerSecond:10};
  assert.equal(downloadSummary([one]).percent, 25);
  assert.equal(downloadSummary([one,{...one,totalBytes:0}]).percent, null);
  assert.equal(downloadSummary([{...one,status:'paused'}]).paused, true);
  assert.equal(downloadSummary([{...one,status:'completed'}]).active, 0);
});
