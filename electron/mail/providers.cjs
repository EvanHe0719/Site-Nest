const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');
const { jsonRequest } = require('./oauth.cjs');
const { MAX_AGE } = require('./otp.cjs');
async function imapMessages(account, secret, signal) {
  const client = new ImapFlow({ host: account.host, port: account.port, secure: true,
    auth: { user: account.address, pass: secret.password }, logger: false,
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000,
    clientInfo: { name: 'Qiye', version: '1.0', vendor: 'Qiye' }, tls: { rejectUnauthorized: true } });
  client.on('error', () => {});
  const abort = () => client.close();
  signal.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 35000);
  try {
    signal.throwIfAborted();
    await client.connect();
    const mailbox = await client.mailboxOpen('INBOX', { readOnly: true });
    if (!mailbox.exists) return [];
    const recent = [];
    for await (const item of client.fetch(`${Math.max(1, mailbox.exists - 29)}:*`, { uid: true, internalDate: true, size: true })) {
      if (new Date(item.internalDate).getTime() >= Date.now() - MAX_AGE && item.size <= 512000) recent.push(item);
    }
    const results = [];
    for (const item of recent.reverse().slice(0, 20)) {
      signal.throwIfAborted();
      const body = await client.fetchOne(item.uid, { source: true }, { uid: true });
      if (!body?.source || body.source.length > 512000) continue;
      const mail = await simpleParser(body.source, { skipHtmlToText: false, skipTextToHtml: true, skipImageLinks: true });
      results.push({ id: String(item.uid), subject: mail.subject || '', sender: mail.from?.text || '',
        receivedAt: item.internalDate, text: String(mail.text || '').slice(0, 128000) });
    }
    return results;
  } finally { clearTimeout(timer); signal.removeEventListener('abort', abort); client.close(); }
}
function gmailText(part) {
  if (part?.mimeType === 'text/plain' && part.body?.data) return Buffer.from(part.body.data, 'base64url').toString('utf8').slice(0, 128000);
  return (part?.parts || []).filter(item => !item.filename).map(gmailText).join('\n').slice(0, 128000);
}
async function apiMessages(account, secret, signal) {
  const options = { signal, headers: { Authorization: `Bearer ${secret.accessToken}` } };
  if (account.provider === 'gmail') {
    const base = 'https://gmail.googleapis.com/gmail/v1/users/me';
    const list = await jsonRequest(`${base}/messages?maxResults=20&q=${encodeURIComponent(`in:inbox after:${Math.floor((Date.now() - MAX_AGE) / 1000)}`)}`, options);
    const result = [];
    for (const entry of list.messages || []) {
      const metadata = await jsonRequest(`${base}/messages/${encodeURIComponent(entry.id)}?format=metadata`, options);
      if (Number(metadata.sizeEstimate || 0) > 512000) continue;
      const mail = await jsonRequest(`${base}/messages/${encodeURIComponent(entry.id)}?format=full`, options);
      const header = name => mail.payload?.headers?.find(item => item.name.toLowerCase() === name)?.value || '';
      result.push({ id: mail.id, subject: header('subject'), sender: header('from'), receivedAt: new Date(Number(mail.internalDate)), text: gmailText(mail.payload) || mail.snippet || '' });
    }
    return result;
  }
  const url = new URL('https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages');
  url.searchParams.set('$select', 'id,subject,from,receivedDateTime,body');
  url.searchParams.set('$filter', `receivedDateTime ge ${new Date(Date.now() - MAX_AGE).toISOString()}`);
  url.searchParams.set('$orderby', 'receivedDateTime desc'); url.searchParams.set('$top', '20');
  const data = await jsonRequest(url.href, { ...options, headers: { ...options.headers, Prefer: 'outlook.body-content-type="text"' } });
  return (data.value || []).map(mail => ({ id: mail.id, subject: mail.subject, sender: mail.from?.emailAddress?.address,
    receivedAt: mail.receivedDateTime, text: String(mail.body?.content || '').replace(/<[^>]*>/g, ' ').slice(0, 128000) }));
}
async function authorizedAddress(provider, secret, signal) {
  const url = provider === 'gmail' ? 'https://gmail.googleapis.com/gmail/v1/users/me/profile' : 'https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName';
  const value = await jsonRequest(url, { signal, headers: { Authorization: `Bearer ${secret.accessToken}` } });
  return String(value.emailAddress || value.mail || value.userPrincipalName || '').toLowerCase();
}
module.exports = { imapMessages, apiMessages, authorizedAddress, gmailText };
