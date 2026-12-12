const { createHash } = require('node:crypto');
const MAX_AGE = 20 * 60 * 1000;
function extractCodes(message, now = Date.now()) {
  const receivedAt = new Date(message.receivedAt).getTime();
  if (!Number.isFinite(receivedAt) || receivedAt < now - MAX_AGE || receivedAt > now + 120000) return [];
  const text = `${message.subject || ''}\n${message.text || ''}`.slice(0, 128000);
  const keywords = /验证码|校验码|动态码|认证码|安全码|一次性密码|verification\s*code|security\s*code|one[ -]time\s*(?:code|password)|passcode|login\s*code|authentication\s*code|\bOTP\b/ig;
  const codes = new Set();
  for (const match of text.matchAll(keywords)) {
    const nearby = text.slice(Math.max(0, match.index - 60), match.index + match[0].length + 100);
    for (const candidate of nearby.matchAll(/(?<![\w@/-])(?:\d{4,8}|(?=[A-Z0-9]{6,8}(?!\w))(?=[A-Z0-9]*\d)[A-Z0-9]{6,8})(?![\w@/-])/g)) {
      const code = candidate[0];
      if (/^(?:19|20)\d{2}$/.test(code)) continue;
      codes.add(code);
    }
  }
  return [...codes].slice(0, 4).map(code => ({
    id: createHash('sha256').update(`${message.accountId}:${message.id}:${code}`).digest('hex'),
    accountId: message.accountId, code, subject: String(message.subject || '验证码邮件').slice(0, 200),
    sender: String(message.sender || '').slice(0, 200), receivedAt: new Date(receivedAt).toISOString(),
    expiresAt: receivedAt + MAX_AGE,
  }));
}
module.exports = { extractCodes, MAX_AGE };
