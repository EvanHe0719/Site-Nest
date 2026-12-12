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

test('matched Customer credentials stay masked, require explicit secret actions and discard another customer\'s late response', { timeout: 125000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-customer-credentials-'));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), literal(createInitialState({ defaultSites: [] })));
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--inspect=127.0.0.1:0', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_WIDTH: '1480', QIYE_CAPTURE_HEIGHT: '920', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', ELECTRON_DISABLE_SECURITY_WARNINGS: 'true' },
  });
  let stderr = '', stdout = '', exited = false, cdp, inspector;
  child.stdout.on('data', value => { stdout += value; }); child.stderr.on('data', value => { stderr += value; });
  const exit = new Promise(resolve => child.once('exit', code => { exited = true; resolve(code); }));
  const watchdog = setTimeout(() => child.kill(), 120000);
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
    const wait = async (expression, main = false, timeout = 15000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) { if (await (main ? inspect(expression) : evaluate(expression))) return; await pause(80); }
      throw new Error(`Timed out: ${expression}`);
    };
    const click = async selector => {
      await wait(`(()=>{const node=document.querySelector(${literal(selector)});return Boolean(node&&!node.disabled&&node.getClientRects().length);})()`);
      const box = await evaluate(`(()=>{const e=document.querySelector(${literal(selector)});e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      await cdp.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...box, button: 'left', clickCount: 1 });
      await cdp.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...box, button: 'left', clickCount: 1 });
    };
    const capture = async name => {
      const image = await cdp.call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(artifacts, `customer-credentials-${name}.png`), Buffer.from(image.data, 'base64'));
    };
    const row = id => `#customerCredentialList [data-credential-id="${id}"]`;
    const secret = id => `${row(id)} .customer-credential-secret`;
    const action = (id, name) => `${row(id)} [data-credential-action="${name}"]`;
    const fixture = 'globalThis.__customerCredentialsFixture';
    const secretRequests = () => inspect(`${fixture}.requests.filter(request=>request.secret).length`);
    const allCredentialRequests = () => inspect(`${fixture}.requests.filter(request=>request.kind==='credentials'||request.secret).length`);
    const waitRows = async ids => {
      await wait(`!document.getElementById('customerCredentialPanel').hidden&&JSON.stringify([...document.querySelectorAll('#customerCredentialList [data-credential-id]')].map(node=>node.dataset.credentialId).sort())===${literal(literal([...ids].sort()))}`);
    };
    await wait("typeof appInitialization!=='undefined'"); await evaluate('appInitialization.then(()=>true)');
    assert.equal(path.resolve(await inspect("process.mainModule.require('electron').app.getPath('userData')")), path.resolve(profile));
    const verifySidebar = async expanded => {
      const navigation = await evaluate(`(() => {
        const rect=node=>{const value=node.getBoundingClientRect();return {top:value.top,bottom:value.bottom,left:value.left};};
        const toggle=document.getElementById('sidebarToolsToggle'),list=document.getElementById('sidebarToolsList');
        const controls=['.primary-nav [data-route="sites"]','.primary-nav [data-route="english"]','#sidebarPinnedTools [data-route="conversations"]','#sidebarPinnedTools [data-route="media"]','#sidebarToolsToggle',...(!list.hidden?['#sidebarToolsList']:[]),'#currentSessionsHeading'].map(selector=>({selector,...rect(document.querySelector(selector))}));
        const icons=[...document.querySelectorAll('.sidebar .nav-icon,.sidebar-tools-icon,.sidebar-footer .settings-link > [data-icon]')].filter(node=>node.getClientRects().length).map(node=>{const r=node.getBoundingClientRect(),svg=node.querySelector('svg'),graphic=svg.getBoundingClientRect();return {name:node.dataset.icon,size:[r.width,r.height,graphic.width,graphic.height],stroke:getComputedStyle(svg).strokeWidth};});
        return {controls,icons,expanded:toggle.getAttribute('aria-expanded')==='true',followsPinned:toggle.previousElementSibling?.id==='sidebarPinnedTools',childrenFollowToggle:toggle.nextElementSibling===list,childLeft:rect(list).left,toggleLeft:rect(toggle).left};
      })()`);
      assert.equal(navigation.expanded, expanded);
      assert.equal(navigation.followsPinned, true, 'Packaged sidebar places tools after the common chat and download entries');
      assert.equal(navigation.childrenFollowToggle, true, 'Expanded tool entries immediately follow their parent');
      for (let index = 1; index < navigation.controls.length; index++) {
        assert.ok(navigation.controls[index].top >= navigation.controls[index - 1].bottom - 1,
          `Sidebar order remains sites, English, chat, downloads, tools, children and opened pages: ${literal(navigation.controls)}`);
      }
      if (expanded) assert.ok(navigation.childLeft >= navigation.toggleLeft + 8, 'Expanded tools retain visible hierarchy indentation');
      assert.ok(navigation.icons.length >= 6);
      for (const icon of navigation.icons) {
        assert.deepEqual(icon.size, [20, 20, 20, 20], `${icon.name} uses the shared 20px sidebar icon size`);
        assert.equal(icon.stroke, '1.8px', `${icon.name} uses the shared stroke weight`);
      }
    };
    await verifySidebar(false);
    await click('#sidebarToolsToggle'); await wait("!document.getElementById('sidebarToolsList').hidden");
    await verifySidebar(true);
    await capture('sidebar-order-icons');
    await click('#sidebarToolsToggle'); await wait("document.getElementById('sidebarToolsList').hidden");
    const companyA = '隔离甲公司（上海）有限公司', companyB = '隔离乙公司有限公司';
    const sourceURL = 'https://desk.zoho.com.cn/agent/test/tickets/details/17352000003768280';
    const targetURL = 'http://127.0.0.1:4174/?appPage=credentials&customerId=170';
    const fixtureSecretA = 'fixture-only-a-501', fixtureSecretB = 'fixture-only-b-601';
    const zohoHTML = `<!doctype html><meta charset='utf-8'><title>隔离凭据工单</title><style>body{font:16px sans-serif;padding:20px}section{width:320px;padding:18px;background:#eef5f2}a{display:block;margin:12px 0}</style><section><button><span>联系人信息</span></button><p>虚构联系人</p><a id='company' href='/accounts/details/12'>${companyA}</a></section><textarea id='reply'>隔离测试未发送的回复</textarea>`;
    const customerHTML = "<!doctype html><meta charset='utf-8'><title>隔离 Customer</title><h1>仅虚构客户资料</h1><script>localStorage.setItem('handover_token','isolated-credentials-token')</script>";
    const credentials = [
      { id: 501, customerId: 169, name: 'SAP 正式账号', type: 'sap', loginName: 'fixture-admin-a', environmentName: '生产环境', accountNames: ['隔离甲账套'], status: 'active', hasSecret: true },
      { id: 502, customerId: 169, name: '服务器账号', type: 'server', loginName: 'fixture-server-a', loginUrl: '192.0.2.25', port: '3389', environmentName: '生产环境', accountNames: ['隔离甲账套'], status: 'active', hasSecret: true },
      { id: 503, customerId: 169, name: 'SAP 测试账号', type: 'sap', loginName: 'fixture-test-a', environmentName: '测试环境', accountNames: ['隔离测试账套'], status: 'active', hasSecret: true },
      { id: 601, customerId: 170, name: '乙公司正式账号', type: 'sap', loginName: 'fixture-admin-b', environmentName: '乙公司环境', accountNames: ['隔离乙账套'], status: 'active', hasSecret: true },
    ];
    // Only this spawned Electron process is patched. Never touch the real system
    // clipboard, a user's Customer page, authentication or stored credentials.
    await inspect(`(()=>{
      const electron=process.mainModule.require('electron'),ses=electron.session.fromPartition('persist:qiye-sites');
      const f=globalThis.__customerCredentialsFixture={mode:'ok',requests:[],zohoLoads:0,credentials:${literal(credentials)},clipboard:'',clipboardWrites:0,clipboardClears:0,holdReveal:false};
      f.originalClipboard={writeText:electron.clipboard.writeText,readText:electron.clipboard.readText,clear:electron.clipboard.clear};
      electron.clipboard.writeText=text=>{f.clipboard=String(text);f.clipboardWrites++;};
      electron.clipboard.readText=()=>f.clipboard;
      electron.clipboard.clear=()=>{f.clipboard='';f.clipboardClears++;};
      const html=body=>new Response(body,{headers:{'content-type':'text/html; charset=utf-8'}}),json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
      ses.protocol.handle('https',async request=>{
        const u=new URL(request.url);
        if(u.hostname==='desk.zoho.com.cn'){
          f.zohoLoads++;
          if(f.holdZohoLoad){f.holdZohoLoad=false;f.heldZohoLoad=true;await new Promise(resolve=>{f.releaseZohoLoad=()=>{f.heldZohoLoad=false;resolve();};});}
          return html(${literal(zohoHTML)});
        }
        return new Response('Fixture blocks external network',{status:403});
      });
      ses.protocol.handle('http',async request=>{
        const u=new URL(request.url);
        if(u.origin!=='http://127.0.0.1:4174')return new Response('Fixture blocks external network',{status:403});
        const authorized=request.headers.get('authorization')==='Bearer isolated-credentials-token';
        if(u.pathname==='/api/credential-vault/customers'){
          const query=u.searchParams.get('search');f.requests.push({kind:'directory',method:request.method,authorized});
          return json(query===${literal(companyB)}?[{value:170,label:${literal(companyB)}}]:[{value:169,label:${literal(companyA)}}]);
        }
        if(u.pathname==='/api/credential-vault/credentials'){
          const customerId=u.searchParams.get('customerId');f.requests.push({kind:'credentials',method:request.method,customerId,authorized});
          if(f.mode==='401'||f.mode==='403')return json({},Number(f.mode));
          return json(f.mode==='empty'?[]:f.credentials.filter(row=>String(row.customerId)===customerId));
        }
        const match=u.pathname.match(new RegExp('^/api/credentials/([0-9]+)/(reveal|copy)$'));
        if(match){
          const id=match[1],action=match[2];f.requests.push({kind:action,method:request.method,credentialId:id,authorized,secret:true});
          if(request.method!=='POST'||!authorized)return json({},403);
          if(!f.credentials.some(row=>String(row.id)===id))return json({},404);
          const answer={secret:id==='601'?${literal(fixtureSecretB)}:${literal(fixtureSecretA)}};
          if(f.holdReveal&&action==='reveal'){f.holdReveal=false;f.heldReveal=true;await new Promise(resolve=>{f.releaseReveal=()=>{f.heldReveal=false;resolve();};});}
          return json(answer);
        }
        if(u.pathname==='/')return html(${literal(customerHTML)});
        return new Response('No other Customer API is permitted',{status:403});
      });return true;
    })()`);

    await evaluate(`openGeneralInput(${literal(sourceURL)})`);
    await wait(`browserSnapshot.url===${literal(sourceURL)}&&!browserSnapshot.loading`);
    if (await evaluate("document.getElementById('pageActionPanel').hidden")) await click('#pageActionsButton');
    await wait("document.getElementById('openCustomerDirectory').textContent==='连接 Customer 并查找'");
    assert.equal(await allCredentialRequests(), 0, 'An unconnected Customer page does not trigger a credential query');
    const sourceTabId = await evaluate('browserSnapshot.activeTabId');
    const sourceContentsId = await evaluate('browserSnapshot.tabs.find(t=>t.tabId===browserSnapshot.activeTabId).webContentsId');
    const sourceWC = `process.mainModule.require('electron').webContents.fromId(${sourceContentsId})`;
    await click('#openCustomerDirectory');
    await waitRows(['501', '502', '503']);
    assert.equal(await evaluate('browserSnapshot.activeTabId'), sourceTabId, 'Automatic credential loading keeps the ticket selected');
    const groups = await evaluate(`Array.from(document.querySelectorAll('#customerCredentialList .customer-credential-group')).map(group=>({name:group.querySelector('.customer-credential-group-title').textContent,ids:[...group.querySelectorAll('[data-credential-id]')].map(node=>node.dataset.credentialId).sort()}))`);
    assert.equal(groups.length, 2, 'Three accounts in two environments produce two groups');
    assert.deepEqual(groups.find(group => group.name.includes('生产环境'))?.ids, ['501', '502']);
    assert.deepEqual(groups.find(group => group.name.includes('测试环境'))?.ids, ['503']);
    assert.match(await evaluate("document.getElementById('customerCredentialList').textContent"), /fixture-admin-a/);
    assert.equal(await evaluate(`document.querySelector(${literal(`${row('502')} .customer-credential-address`)}).textContent`), '192.0.2.25', 'A bare server IP is retained as readable connection information');
    assert.match(await evaluate(`document.querySelector(${literal(row('502'))}).textContent`), /端口\s*·\s*3389/, 'The server port is displayed beside its account');
    assert.equal(await secretRequests(), 0, 'Matching, metadata and grouped account display do not request any secrets');
    assert.ok((await evaluate("[...document.querySelectorAll('.customer-credential-secret')].map(node=>node.textContent)")).every(text => /^[•●*]+$/.test(text)), 'Every password starts masked');
    await capture('matched-masked');

    // Obtain the current issued token through the public IPC, then populate its
    // legitimate metadata allowlist before trying unrelated customer/record IDs.
    const matched = await evaluate('window.siteNest.scanCustomerContext({force:true})');
    assert.equal(matched.exactMatchId, '169');
    await evaluate(`window.siteNest.getCustomerContextCredentials({token:${literal(matched.token)},customerId:'169'})`);
    const beforeForbidden = await allCredentialRequests();
    for (const [method, customerId, credentialId] of [
      ['getCustomerContextCredentials', '999', undefined],
      ['revealCustomerContextCredential', '999', '501'],
      ['revealCustomerContextCredential', '169', '601'],
      ['copyCustomerContextCredential', '169', '999'],
    ]) {
      const error = await evaluate(`window.siteNest.${method}(${literal({ token: matched.token, customerId, ...(credentialId ? { credentialId } : {}) })}).then(()=>'',error=>error.message)`);
      assert.ok(error, `${method}: a forged customer or credential ID is rejected`);
    }
    assert.equal(await allCredentialRequests(), beforeForbidden, 'Forged IDs cannot query unrelated metadata or secrets');
    await click('#refreshCustomerContext');
    await wait("!document.getElementById('refreshCustomerContext').disabled"); await waitRows(['501', '502', '503']);
    await click(action('501', 'reveal'));
    await wait(`document.querySelector(${literal(secret('501'))})?.textContent===${literal(fixtureSecretA)}`);
    assert.equal(await secretRequests(), 1, 'Only the explicitly selected password is revealed');
    // Exercise the real expiry, including passive contact polling while reading.
    await wait(`document.querySelector(${literal(secret('501'))})?.textContent!==${literal(fixtureSecretA)}`, false, 18000);
    assert.match(await evaluate(`document.querySelector(${literal(secret('501'))}).textContent`), /^[•●*]+$/, 'The revealed value is masked again after its short lifetime');
    await click(action('501', 'copy'));
    await wait(`${fixture}.clipboardWrites===1`, true);
    assert.equal(await inspect(`${fixture}.clipboard`), fixtureSecretA, 'Explicit copy uses the main-process clipboard');
    assert.doesNotMatch(await evaluate("document.getElementById('customerCredentialList').textContent"), /fixture-only-/, 'Copy never renders a plaintext password');
    assert.equal(await secretRequests(), 2, 'The copy button issues its own explicit secret request');

    for (const [mode, expected] of [['401', /登录|授权/], ['403', /权限|无权|禁止/], ['empty', /暂无|没有|未找到|尚无/]]) {
      await inspect(`${fixture}.mode=${literal(mode)};true`);
      const previous = await allCredentialRequests();
      await click('#refreshCustomerCredentials');
      await wait(`${fixture}.requests.filter(request=>request.kind==='credentials'||request.secret).length>${previous}`, true);
      await wait("!document.getElementById('refreshCustomerCredentials').disabled&&document.querySelectorAll('#customerCredentialList [data-credential-id]').length===0");
      assert.match(await evaluate("document.getElementById('customerCredentialStatus').textContent"), expected, `${mode}: the panel explains why no accounts are shown`);
      await inspect(`${fixture}.mode='ok';true`); await click('#refreshCustomerCredentials'); await waitRows(['501', '502', '503']);
    }

    // Hold the already-authorized response, change the contact within the same
    // Zoho SPA document, then release it only after the new customer's rows load.
    await inspect(`${fixture}.holdReveal=true;true`); await click(action('501', 'reveal'));
    await wait(`${fixture}.heldReveal===true`, true);
    const customerTabs = await evaluate("browserSnapshot.tabs.filter(tab=>{try{return new URL(tab.url).origin==='http://127.0.0.1:4174';}catch{return false;}}).map(tab=>({tabId:tab.tabId,webContentsId:tab.webContentsId}))");
    assert.equal(customerTabs.length, 1, 'The pending reveal uses the single background Customer tab');
    const pendingCustomer = customerTabs[0];
    assert.notEqual(pendingCustomer.tabId, sourceTabId);
    assert.ok(Number.isInteger(pendingCustomer.webContentsId));
    const pendingCustomerWC = `process.mainModule.require('electron').webContents.fromId(${pendingCustomer.webContentsId})`;
    assert.equal(await inspect(`Boolean(${pendingCustomerWC}&&!${pendingCustomerWC}.isDestroyed())`), true);
    const suspendError = await evaluate(`window.siteNest.suspendBrowserTab(${literal(pendingCustomer.tabId)}).then(()=>'',error=>error.message)`);
    assert.match(suspendError, /客户资料正在读取/, 'A pending credential read explicitly prevents background tab suspension');
    assert.equal(await inspect(`Boolean(${pendingCustomerWC}&&!${pendingCustomerWC}.isDestroyed())`), true, 'Rejected suspension retains the same Customer webContents for the in-flight response');
    await inspect(`${sourceWC}.executeJavaScript(${literal(`document.getElementById('company').textContent=${literal(companyB)};true`)})`);
    await click('#refreshCustomerContext'); await waitRows(['601']);
    await inspect(`${fixture}.releaseReveal();true`);
    await pause(250);
    assert.equal(await evaluate(`Boolean(document.querySelector(${literal(row('501'))}))`), false, 'The previous customer\'s rows are removed');
    assert.doesNotMatch(await evaluate("document.getElementById('customerCredentialList').textContent"), /fixture-only-a|fixture-admin-a/, 'The late response cannot render another customer\'s credentials');
    assert.equal(await inspect(`${fixture}.clipboardWrites`), 1, 'A stale reveal never writes to the clipboard');

    await click(action('601', 'reveal'));
    await wait(`document.querySelector(${literal(secret('601'))})?.textContent===${literal(fixtureSecretB)}`);
    await click('#closePageActions');
    await wait("document.getElementById('pageActionPanel').hidden");
    assert.doesNotMatch(await evaluate("document.getElementById('customerCredentialPanel').textContent"), /fixture-only-/, 'Closing the panel clears revealed values from the DOM');
    await click('#pageActionsButton'); await waitRows(['601']);
    assert.match(await evaluate(`document.querySelector(${literal(secret('601'))}).textContent`), /^[•●*]+$/, 'Reopening starts with a masked password');
    await capture('changed-customer-masked');

    await click('[data-customer-context-id="170"]');
    await wait(`browserSnapshot.url===${literal(targetURL)}&&!browserSnapshot.loading`);
    await wait("!document.getElementById('customerReturnButton').hidden");
    await click('#customerReturnButton'); await wait(`browserSnapshot.activeTabId===${literal(sourceTabId)}`);
    assert.equal(await inspect(`${sourceWC}.executeJavaScript("document.getElementById('reply').value")`), '隔离测试未发送的回复', 'Existing Customer links and return navigation preserve the ticket draft');
    assert.equal(await inspect(`${fixture}.zohoLoads`), 1, 'Credential viewing and navigation never reload the ticket');

    // A native reload keeps the exact same URL and tab, so URL-only invalidation
    // cannot pass this case. Hold the real protocol response while observing the
    // loading event, then release it and require automatic customer restoration.
    if (await evaluate("document.getElementById('pageActionPanel').hidden")) await click('#pageActionsButton');
    await waitRows(['601']);
    await click(action('601', 'reveal'));
    await wait(`document.querySelector(${literal(secret('601'))})?.textContent===${literal(fixtureSecretB)}`);
    await inspect(`${fixture}.holdZohoLoad=true;${sourceWC}.reload();true`);
    await wait(`${fixture}.heldZohoLoad===true`, true);
    await wait('browserSnapshot.loading===true');
    assert.equal(await evaluate('browserSnapshot.url'), sourceURL, 'The native reload retains the original ticket URL');
    assert.equal(await evaluate('browserSnapshot.activeTabId'), sourceTabId, 'The native reload retains the original tab');
    await wait("document.querySelectorAll('#customerCredentialList [data-credential-id]').length===0");
    assert.doesNotMatch(await evaluate("document.getElementById('customerCredentialPanel').textContent"), /fixture-only-|fixture-admin-b/, 'Loading the same URL immediately clears both plaintext and account metadata');
    await inspect(`${fixture}.releaseZohoLoad();true`);
    await wait(`browserSnapshot.url===${literal(sourceURL)}&&!browserSnapshot.loading`);
    await waitRows(['501', '502', '503']);
    assert.match(await evaluate(`document.querySelector(${literal(secret('501'))}).textContent`), /^[•●*]+$/, 'Reload completion automatically recognizes the fixture customer and restores only masked rows');
    assert.equal(await inspect(`${fixture}.zohoLoads`), 2, 'Only the explicitly requested native reload loads the ticket again');
    await capture('same-url-reloaded-masked');
    const requests = await inspect(`${fixture}.requests`);
    assert.ok(requests.every(request => request.authorized), 'Every fixture API request uses the existing Customer session token');
    assert.ok(requests.filter(request => request.kind === 'credentials').every(request => request.method === 'GET' && ['169', '170'].includes(request.customerId)));
    assert.ok(requests.filter(request => request.secret).every(request => request.method === 'POST' && ['501', '601'].includes(request.credentialId)));
    assert.equal(await inspect(`${fixture}.clipboardWrites`), 1, 'No implicit request copies credentials');
    await fs.writeFile(path.join(artifacts, 'customer-credentials-result.json'), literal({ passed: true, groupedEnvironments: 2, metadataRequests: requests.filter(request => request.kind === 'credentials').length, explicitSecretRequests: requests.filter(request => request.secret).length, forgedIdsRejected: true, pendingReadSuspendRejected: true, staleResponseDiscarded: true, revealExpiryChecked: true, closedPanelCleared: true, sameUrlReloadCleared: true, bareIpAndPortDisplayed: true, clipboardIsolated: true, originalCustomerLinksPreserved: true }, null, 2));
    await inspect("setImmediate(()=>process.mainModule.require('electron').app.quit());true");
  } catch (error) {
    const diagnostic = {};
    await Promise.allSettled([
      (async () => {
        if (!cdp) return;
        const response = await cdp.call('Runtime.evaluate', { returnByValue: true, expression: `(() => {
          const safeText=id=>{const node=document.getElementById(id)?.cloneNode(true);if(!node)return null;node.querySelectorAll('.customer-credential-secret,.customer-credential-login').forEach(value=>{value.textContent='[masked]';});return node.textContent.slice(0,6000);};
          const snapshot=typeof browserSnapshot==='undefined'?{}:browserSnapshot;
          return {route:typeof currentRoute==='undefined'?null:currentRoute,browser:{activeTabId:snapshot.activeTabId,url:snapshot.url,loading:snapshot.loading,title:snapshot.title},tabs:(snapshot.tabs||[]).map(tab=>({tabId:tab.tabId,webContentsId:tab.webContentsId,url:tab.url,title:tab.title,loading:tab.loading,state:tab.state})),page:{browserVisible:document.getElementById('browserPage')?.classList.contains('is-visible'),actionsHidden:document.getElementById('pageActionPanel')?.hidden,contextHidden:document.getElementById('zohoContextAssistant')?.classList.contains('is-hidden'),contextText:safeText('customerContextResult'),credentialStatus:safeText('customerCredentialStatus'),credentialPanelHidden:document.getElementById('customerCredentialPanel')?.hidden,credentialIds:[...document.querySelectorAll('#customerCredentialList [data-credential-id]')].map(node=>node.dataset.credentialId),refreshDisabled:document.getElementById('refreshCustomerContext')?.disabled,refreshCredentialsDisabled:document.getElementById('refreshCustomerCredentials')?.disabled,directoryText:safeText('openCustomerDirectory')}};
        })()` });
        diagnostic.renderer = response.result?.value || { unavailable: true };
      })(),
      (async () => {
        if (!inspector) return;
        const response = await inspector.call('Runtime.evaluate', { returnByValue: true, expression: `(() => {
          const f=globalThis.__customerCredentialsFixture;
          return {webContents:process.mainModule.require('electron').webContents.getAllWebContents().map(wc=>({id:wc.id,url:wc.getURL(),isLoading:wc.isLoading(),isLoadingMainFrame:wc.isLoadingMainFrame()})),fixture:{mode:f?.mode,zohoLoads:f?.zohoLoads,heldReveal:f?.heldReveal,heldZohoLoad:f?.heldZohoLoad,clipboardWrites:f?.clipboardWrites,clipboardClears:f?.clipboardClears,requests:(f?.requests||[]).map(request=>({kind:request.kind,method:request.method,customerId:request.customerId,credentialId:request.credentialId,authorized:request.authorized,secret:request.secret}))}};
        })()` });
        diagnostic.main = response.result?.value || { unavailable: true };
      })(),
    ]);
    await fs.writeFile(path.join(artifacts, 'customer-credentials-failure.json'), literal(diagnostic, null, 2)).catch(() => {});
    if (cdp) try { const image = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, 'customer-credentials-failure.png'), Buffer.from(image.data, 'base64')); } catch {}
    throw error;
  } finally {
    cdp?.close(); inspector?.close();
    if (!exited) await Promise.race([exit, pause(1500)]);
    if (!exited) child.kill();
    await Promise.race([exit, pause(5000)]); clearTimeout(watchdog);
    await fs.writeFile(path.join(artifacts, 'customer-credentials.log'), stdout + stderr);
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-customer-credentials-'));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
