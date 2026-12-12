const test = require('node:test');
const assert = require('node:assert/strict');
const { authorize, refreshTokens, jsonRequest } = require('../../electron/mail/oauth.cjs');
test('OAuth 使用随机 state 和 PKCE，拒绝错误回调并交换正确授权码', async () => {
  let requested;
  const tokenFetch = async (url, options) => {
    assert.equal(url,'https://oauth2.googleapis.com/token');
    const fields=new URLSearchParams(options.body);
    assert.equal(fields.get('grant_type'),'authorization_code');assert.equal(fields.get('code'),'offline-test-code');assert.ok(fields.get('code_verifier').length>=43);
    return new Response(JSON.stringify({access_token:'offline-token',refresh_token:'offline-refresh',expires_in:3600}));
  };
  const value=await authorize('gmail',{clientId:'test-client'},'fixture@example.test',async raw=>{
    requested=new URL(raw);assert.equal(requested.origin,'https://accounts.google.com');assert.equal(requested.searchParams.get('code_challenge_method'),'S256');
    assert.match(requested.searchParams.get('scope'),/gmail.readonly$/);
    const callback=new URL(requested.searchParams.get('redirect_uri'));callback.searchParams.set('state','bad');callback.searchParams.set('code','offline-test-code');
    assert.equal((await fetch(callback)).status,400);callback.searchParams.set('state',requested.searchParams.get('state'));assert.equal((await fetch(callback)).status,200);
  },new AbortController().signal,tokenFetch);
  assert.equal(value.accessToken,'offline-token');assert.equal(value.refreshToken,'offline-refresh');
});
test('Microsoft 刷新令牌轮换会保存新的 refresh token', async()=>{
  const value=await refreshTokens('microsoft',{clientId:'test',refreshToken:'old'},undefined,async()=>new Response(JSON.stringify({access_token:'new-access',refresh_token:'new-refresh'})));
  assert.equal(value.refreshToken,'new-refresh');
});
test('接口失败不把邮件服务响应里的敏感文本显示给用户',async()=>{
  await assert.rejects(jsonRequest('https://example.test',{},async()=>new Response('private-mail-content',{status:401})),/授权失效/);
  await assert.rejects(jsonRequest('https://example.test',{},async()=>new Response('x'.repeat(4*1024*1024+1))),/响应过大/);
});
