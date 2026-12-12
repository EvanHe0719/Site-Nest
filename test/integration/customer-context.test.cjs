const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { connectCdp } = require('../fixtures/site-library-bulk-probe.cjs');
const { createInitialState } = require('../../electron/state-model.cjs');
const root = path.resolve(__dirname, '../..');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const literal = JSON.stringify;

test('Zoho contact context searches only Customer directory metadata, opens a verified ID and rejects stale contact results', { timeout: 100000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-customer-context-'));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), JSON.stringify(createInitialState({ defaultSites: [] })));
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--inspect=127.0.0.1:0', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_WIDTH: '1480', QIYE_CAPTURE_HEIGHT: '920', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', ELECTRON_DISABLE_SECURITY_WARNINGS: 'true' },
  });
  let stderr = '', stdout = '', exited = false, cdp, inspector;
  child.stdout.on('data', value => { stdout += value; }); child.stderr.on('data', value => { stderr += value; });
  const exit = new Promise(resolve => child.once('exit', code => { exited = true; resolve(code); }));
  const watchdog = setTimeout(() => child.kill(), 95000);
  try {
    let target, mainURL;
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      assert.equal(exited, false, stderr);
      const browserURL = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      mainURL = stderr.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (browserURL && mainURL) {
        const targets = await (await fetch(`http://127.0.0.1:${new URL(browserURL).port}/json/list`)).json();
        target = targets.find(item => /renderer[\\/]index\.html/.test(item.url));
        if (target) break;
      }
      await pause(80);
    }
    assert.ok(target && mainURL, stderr);
    cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
    const run = async (connection, expression) => {
      const result = await connection.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
      return result.result?.value;
    };
    const evaluate = expression => run(cdp, expression), inspect = expression => run(inspector, expression);
    const wait = async (expression, main = false) => {
      const end = Date.now() + 15000;
      while (Date.now() < end) { if (await (main ? inspect(expression) : evaluate(expression))) return; await pause(80); }
      throw new Error(`Timed out: ${expression}`);
    };
    const click = async selector => {
      await wait(`Boolean(document.querySelector(${literal(selector)})&&!document.querySelector(${literal(selector)}).disabled)`);
      const box = await evaluate(`(()=>{const e=document.querySelector(${literal(selector)});e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      await cdp.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...box, button: 'left', clickCount: 1 });
      await cdp.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...box, button: 'left', clickCount: 1 });
    };
    const capture = async name => {
      const image = await cdp.call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(artifacts, `customer-context-${name}.png`), Buffer.from(image.data, 'base64'));
    };
    await wait("typeof appInitialization!=='undefined'"); await evaluate('appInitialization.then(()=>true)');
    assert.equal(path.resolve(await inspect("process.mainModule.require('electron').app.getPath('userData')")), path.resolve(profile));
    const company = '示例（上海）有限公司';
    const sourceURL = 'https://desk.zoho.com.cn/agent/test/tickets/details/17352000003768280';
    const targetURL = 'http://127.0.0.1:4174/?appPage=credentials&customerId=169';
    const zohoHTML = `<!doctype html><meta charset='utf-8'><title>隔离测试工单</title><style>body{font:16px sans-serif;padding:20px}section{width:280px;padding:18px;background:#eef5f2}a{display:block;margin:12px 0}</style><section><button><span>联系人信息</span></button><p>测试联系人</p><a id='company' href='/accounts/details/12'>${company}</a></section><article>正文提到另一家公司有限公司</article><textarea id='reply'>未发送的回复</textarea>`;
    const customerHTML = "<!doctype html><meta charset='utf-8'><title>隔离 Customer</title><h1>Customer 资料测试页</h1><p>只验证客户目录，未放置账号密码</p><script>localStorage.setItem('handover_token','isolated-fixture-token')</script>";
    await inspect(`(()=>{const ses=process.mainModule.require('electron').session.fromPartition('persist:qiye-sites');globalThis.__customerContextFixture={mode:'ok',requests:[],zohoLoads:0};const html=body=>new Response(body,{headers:{'content-type':'text/html; charset=utf-8'}});ses.protocol.handle('https',request=>{const u=new URL(request.url);if(u.hostname==='desk.zoho.com.cn'){globalThis.__customerContextFixture.zohoLoads++;return html(${literal(zohoHTML)});}return new Response('Fixture blocks external network',{status:403});});ses.protocol.handle('http',request=>{const u=new URL(request.url),f=globalThis.__customerContextFixture;if(u.origin!=='http://127.0.0.1:4174')return new Response('Fixture blocks external network',{status:403});if(u.pathname==='/api/credential-vault/customers'){f.requests.push({path:u.pathname,search:u.searchParams.get('search'),activeOnly:u.searchParams.get('activeOnly'),authorized:request.headers.get('authorization')==='Bearer isolated-fixture-token'});if(f.mode==='401'||f.mode==='403')return new Response('{}',{status:Number(f.mode)});const rows=f.mode==='empty'?[]:f.mode==='ambiguous'?[{value:169,label:${literal(company)}},{value:170,label:'示例(上海)有限公司'}]:[{value:169,label:${literal(company)},shortName:'示例'}];return new Response(JSON.stringify(rows),{headers:{'content-type':'application/json'}});}if(u.pathname==='/')return html(${literal(customerHTML)});return new Response('No other Customer API is permitted',{status:403});});return true;})()`);

    await evaluate(`openGeneralInput(${literal(sourceURL)})`);
    await wait(`browserSnapshot.url===${literal(sourceURL)}&&!browserSnapshot.loading`);
    if (await evaluate("document.getElementById('pageActionPanel').hidden")) await click('#pageActionsButton');
    await wait("document.getElementById('customerContextResult').textContent.includes('当前公司 · 示例（上海）有限公司')");
    await wait("document.getElementById('openCustomerDirectory').textContent==='连接 Customer 并查找'");
    const sourceTabId = await evaluate('browserSnapshot.activeTabId');
    const sourceContentsId = await evaluate('browserSnapshot.tabs.find(t=>t.tabId===browserSnapshot.activeTabId).webContentsId');
    const sourceWC = `process.mainModule.require('electron').webContents.fromId(${sourceContentsId})`;
    assert.equal(await inspect('globalThis.__customerContextFixture.requests.length'), 0, 'No Customer page is created or searched before connection');
    await capture('identified'); await click('#openCustomerDirectory');
    await wait("Boolean(document.querySelector('[data-customer-context-id=\"169\"]'))");
    assert.equal(await evaluate('browserSnapshot.activeTabId'), sourceTabId, 'Background directory connection keeps the ticket selected');
    assert.equal(await evaluate('appState.sites.length'), 0, 'Automatic directory match needs no saved customer link');
    await capture('matched');
    await inspect(`(()=>{const wc=${sourceWC};globalThis.__contextOriginalExecute=wc.executeJavaScript;globalThis.__contextExtractCalls=0;wc.executeJavaScript=function(script,...args){if(String(script).includes('function scanZohoCustomerContext')){globalThis.__contextExtractCalls++;if(globalThis.__holdContextExtract){globalThis.__holdContextExtract=false;globalThis.__contextExtractHeld=true;return new Promise((resolve,reject)=>{globalThis.__releaseContextExtract=()=>{globalThis.__contextExtractHeld=false;globalThis.__contextOriginalExecute.call(wc,script,...args).then(resolve,reject);};});}}return globalThis.__contextOriginalExecute.call(wc,script,...args);};return true;})()`);
    const focus = await evaluate(`(()=>{const button=document.querySelector('[data-customer-context-id="169"]'),panel=document.getElementById('pageActionPanel');panel.scrollTop=40;button.focus({preventScroll:true});globalThis.__contextFocusNode=button;globalThis.__contextDisabledWhilePolling=false;globalThis.__contextFocusObserver=new MutationObserver(records=>{if(records.some(record=>record.attributeName==='disabled'&&record.oldValue===null))globalThis.__contextDisabledWhilePolling=true;});globalThis.__contextFocusObserver.observe(button,{attributes:true,attributeFilter:['disabled'],attributeOldValue:true});return {scrollTop:panel.scrollTop,focused:document.activeElement===button};})()`);
    assert.equal(focus.focused, true);
    // Wait beyond the real four-second passive polling interval. No timer or
    // renderer API is mocked: this exercises the user's reading/focus state.
    await pause(4400);
    assert.ok(await inspect('globalThis.__contextExtractCalls') >= 1, 'The actual passive poll must have run');
    const afterPoll = await evaluate(`({sameNode:globalThis.__contextFocusNode===document.querySelector('[data-customer-context-id="169"]'),focused:document.activeElement===globalThis.__contextFocusNode,disabled:globalThis.__contextFocusNode.disabled,disabledDuringPoll:globalThis.__contextDisabledWhilePolling,scrollTop:document.getElementById('pageActionPanel').scrollTop})`);
    assert.deepEqual(afterPoll, { sameNode: true, focused: true, disabled: false, disabledDuringPoll: false, scrollTop: focus.scrollTop });
    await evaluate('globalThis.__contextFocusObserver.disconnect();true');
    // Hold only the next extraction in the isolated fixture, leaving the
    // renderer and IPC intact, then click a real explicit refresh while that
    // passive scan is pending. It must run a fresh directory query afterward.
    const beforeExplicitRefresh = await inspect('globalThis.__customerContextFixture.requests.length');
    await inspect('globalThis.__holdContextExtract=true;true');
    await evaluate('window.QiyeCustomerContext.refresh();true');
    await wait('globalThis.__contextExtractHeld===true', true);
    assert.equal(await evaluate("document.querySelector('[data-customer-context-id=\"169\"]').disabled"), false);
    await click('#refreshCustomerContext');
    await inspect('globalThis.__releaseContextExtract();true');
    await wait(`globalThis.__customerContextFixture.requests.length>${beforeExplicitRefresh}`, true);
    await wait("!document.getElementById('refreshCustomerContext').disabled");
    await inspect(`${sourceWC}.executeJavaScript=globalThis.__contextOriginalExecute;true`);
    const sourceImage = await inspect(`${sourceWC}.capturePage().then(image=>image.toPNG().toString('base64'))`);
    await fs.writeFile(path.join(artifacts, 'customer-context-source-pane.png'), Buffer.from(sourceImage, 'base64'));
    const result = await evaluate('window.siteNest.scanCustomerContext({force:true})');
    assert.equal(result.exactMatchId, '169'); assert.equal(result.companyName, company);
    const forbiddenID = await evaluate(`window.siteNest.openCustomerContext({token:${literal(result.token)},customerId:'999'}).then(()=>'',error=>error.message)`);
    assert.match(forbiddenID, /不在当前匹配结果/);
    // Explicit scan publishes a new token; refresh the panel before real click.
    await click('#refreshCustomerContext');
    await wait("!document.getElementById('refreshCustomerContext').disabled&&Boolean(document.querySelector('[data-customer-context-id=\"169\"]'))");
    await click('[data-customer-context-id="169"]');
    await wait(`browserSnapshot.url===${literal(targetURL)}&&!browserSnapshot.loading`);
    await wait("!document.getElementById('customerReturnButton').hidden");
    const customerTabId = await evaluate('browserSnapshot.activeTabId');
    await click('#browserCustomerSplit');
    await wait(`browserSnapshot.split?.leftTabId===${literal(sourceTabId)}&&browserSnapshot.split?.rightTabId===${literal(customerTabId)}`);
    const views = await inspect("process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>/renderer[\\\\/]index\\.html/.test(w.webContents.getURL())).contentView.children.map(view=>({id:view.webContents.id,url:view.webContents.getURL(),bounds:view.getBounds()}))");
    assert.equal(views.length, 2);
    assert.ok(views.every(view => view.bounds.width > 100 && view.bounds.height > 100));
    assert.deepEqual(views.map(view => view.url).sort(), [sourceURL, targetURL].sort());
    for (const [index, view] of views.entries()) {
      const image = await inspect(`process.mainModule.require('electron').webContents.fromId(${view.id}).capturePage().then(image=>image.toPNG().toString('base64'))`);
      await fs.writeFile(path.join(artifacts, `customer-context-split-pane-${index + 1}.png`), Buffer.from(image, 'base64'));
    }
    assert.equal(await inspect(`${sourceWC}.executeJavaScript("document.getElementById('reply').value")`), '未发送的回复');
    await capture('split'); await click('#browserSplitExit'); await click('#customerReturnButton');
    await wait(`browserSnapshot.activeTabId===${literal(sourceTabId)}`);
    assert.equal(await inspect('globalThis.__customerContextFixture.zohoLoads'), 1, 'Return and split preserve the original ticket without reloading');
    const stale = await evaluate('window.siteNest.scanCustomerContext({force:true})');
    await inspect(`${sourceWC}.executeJavaScript("document.getElementById('company').textContent='另一客户有限公司';true")`);
    const staleError = await evaluate(`window.siteNest.openCustomerContext({token:${literal(stale.token)},customerId:'169'}).then(()=>'',error=>error.message)`);
    assert.match(staleError, /公司已变化/); assert.equal(await evaluate('browserSnapshot.activeTabId'), sourceTabId);
    await inspect(`${sourceWC}.executeJavaScript(${literal(`document.getElementById('company').textContent=${literal(company)};true`)})`);
    if (await evaluate("document.getElementById('pageActionPanel').hidden")) await click('#pageActionsButton');

    for (const [mode, text] of [['empty', '未找到对应客户'], ['401', '请先在 Customer 登录'], ['403', '无权查看客户目录'], ['ambiguous', '找到以下候选']]) {
      await inspect(`globalThis.__customerContextFixture.mode=${literal(mode)};true`);
      await click('#refreshCustomerContext');
      await wait(`document.getElementById('customerContextResult').textContent.includes(${literal(text)})&&!document.getElementById('refreshCustomerContext').disabled`);
      assert.equal(await evaluate('browserSnapshot.activeTabId'), sourceTabId);
    }
    assert.equal(await evaluate("document.querySelectorAll('[data-customer-context-id]').length"), 2);
    await capture('ambiguous');
    const requests = await inspect('globalThis.__customerContextFixture.requests');
    assert.ok(requests.length >= 6);
    assert.ok(requests.every(request => request.path === '/api/credential-vault/customers' && request.search === company && request.activeOnly === 'false' && request.authorized));
    await fs.writeFile(path.join(artifacts, 'customer-context-result.json'), JSON.stringify({ passed: true, queries: requests.length, metadataOnly: true, staleCompanyRejected: true, sourceReused: true, sourceTabId, customerTabId }, null, 2));
    await inspect("setImmediate(()=>process.mainModule.require('electron').app.quit());true");
  } catch (error) {
    const diagnostic = {};
    await Promise.allSettled([
      (async () => {
        if (!cdp) return;
        const response = await cdp.call('Runtime.evaluate', { returnByValue: true, expression: `(() => {
          const safeText=id=>{const node=document.getElementById(id)?.cloneNode(true);if(!node)return null;node.querySelectorAll('.customer-credential-secret,.customer-credential-login').forEach(value=>{value.textContent='[masked]';});return node.textContent.slice(0,6000);};
          const snapshot=typeof browserSnapshot==='undefined'?{}:browserSnapshot;
          return {route:typeof currentRoute==='undefined'?null:currentRoute,browser:{activeTabId:snapshot.activeTabId,url:snapshot.url,loading:snapshot.loading,title:snapshot.title},tabs:(snapshot.tabs||[]).map(tab=>({tabId:tab.tabId,webContentsId:tab.webContentsId,url:tab.url,title:tab.title,loading:tab.loading,state:tab.state})),page:{browserVisible:document.getElementById('browserPage')?.classList.contains('is-visible'),actionsHidden:document.getElementById('pageActionPanel')?.hidden,contextHidden:document.getElementById('zohoContextAssistant')?.classList.contains('is-hidden'),contextText:safeText('customerContextResult'),credentialStatus:safeText('customerCredentialStatus'),credentialPanelHidden:document.getElementById('customerCredentialPanel')?.hidden,credentialIds:[...document.querySelectorAll('#customerCredentialList [data-credential-id]')].map(node=>node.dataset.credentialId),refreshDisabled:document.getElementById('refreshCustomerContext')?.disabled,directoryText:safeText('openCustomerDirectory')}};
        })()` });
        diagnostic.renderer = response.result?.value || { unavailable: true };
      })(),
      (async () => {
        if (!inspector) return;
        const response = await inspector.call('Runtime.evaluate', { returnByValue: true, expression: `(() => {
          const f=globalThis.__customerContextFixture;
          return {webContents:process.mainModule.require('electron').webContents.getAllWebContents().map(wc=>({id:wc.id,url:wc.getURL(),isLoading:wc.isLoading(),isLoadingMainFrame:wc.isLoadingMainFrame()})),fixture:{mode:f?.mode,zohoLoads:f?.zohoLoads,requests:(f?.requests||[]).map(request=>({path:request.path,search:request.search,activeOnly:request.activeOnly,authorized:request.authorized}))}};
        })()` });
        diagnostic.main = response.result?.value || { unavailable: true };
      })(),
    ]);
    await fs.writeFile(path.join(artifacts, 'customer-context-failure.json'), JSON.stringify(diagnostic, null, 2)).catch(() => {});
    if (cdp) try { const image = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, 'customer-context-failure.png'), Buffer.from(image.data, 'base64')); } catch {}
    throw error;
  } finally {
    cdp?.close(); inspector?.close();
    if (!exited) await Promise.race([exit, pause(1500)]);
    if (!exited) child.kill();
    await Promise.race([exit, pause(5000)]); clearTimeout(watchdog);
    await fs.writeFile(path.join(artifacts, 'customer-context.log'), stdout + stderr);
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-customer-context-'));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
