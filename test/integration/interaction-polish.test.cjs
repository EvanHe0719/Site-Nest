const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const http=require('node:http');
const {spawn}=require('node:child_process');
const {connectCdp}=require('../fixtures/site-library-bulk-probe.cjs');
const {createInitialState}=require('../../electron/state-model.cjs');
const root=path.resolve(__dirname,'../..'),pause=ms=>new Promise(r=>setTimeout(r,ms)),literal=JSON.stringify;
async function probe(profile,base,phase,artifacts){
  const executable=process.env.QIYE_TEST_PACKAGED_EXE||require('electron');
  const child=spawn(executable,[...(process.env.QIYE_TEST_PACKAGED_EXE?[]:[root]),'--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--inspect=127.0.0.1:0','--disable-features=CalculateNativeWinOcclusion'],{
    cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,QIYE_TEST_USER_DATA:profile,QIYE_ALLOW_TEST_CONCURRENT_INSTANCE:'true',QIYE_CAPTURE_PATH:'',QIYE_CAPTURE_ROUTE:'',QIYE_CAPTURE_WIDTH:phase===3?'1060':'1480',QIYE_CAPTURE_HEIGHT:phase===3?'780':'920'},
  });
  let log='',cdp,inspector,exited=false;child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
  const exit=new Promise(r=>child.once('exit',()=>{exited=true;r();}));const timer=setTimeout(()=>child.kill(),100000);
  try{
    let target;
    for(let i=0;i<200;i++){const ws=log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];if(ws){const all=await(await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json();target=all.find(t=>/renderer[\\/]index\.html/.test(t.url));if(target)break;}await pause(80);}
    assert.ok(target,log);cdp=await connectCdp(target.webSocketDebuggerUrl);
    inspector=await connectCdp(log.match(/Debugger listening on (ws:\/\/[^\s]+)/)[1]);
    const read=async expression=>{const result=await cdp.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});assert.ok(!result.exceptionDetails,result.exceptionDetails?.exception?.description);return result.result?.value;};
    const wait=async expression=>{for(let i=0;i<200;i++){if(await read(expression))return;await pause(50);}throw new Error('Timed out: '+expression);};
    const click=async selector=>{const p=await read(`(()=>{const e=document.querySelector(${literal(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);assert.ok(p,selector);for(const type of ['mousePressed','mouseReleased'])await cdp.call('Input.dispatchMouseEvent',{type,...p,button:'left',clickCount:1});await pause(90);};
    const key=async(key,code=key)=>{for(const type of ['keyDown','keyUp'])await cdp.call('Input.dispatchKeyEvent',{type,key,code,text:type==='keyDown'&&key==='Enter'?'\r':undefined,windowsVirtualKeyCode:{Tab:9,Escape:27,Enter:13,ArrowDown:40,ArrowUp:38}[key]});await pause(50);};
    const fill=async(id,value)=>{await click('#'+id);await read(`(()=>{const e=document.getElementById(${literal(id)});e.value=${literal(value)};e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);};
    const shot=async name=>{await pause(200);const result=await cdp.call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(artifacts,`${phase}-${name}.png`),Buffer.from(result.data,'base64'));};
    await wait("typeof appInitialization!=='undefined'");await read('appInitialization.then(()=>true)');
    await read("navigateTo('sites');true");await pause(120);
    if(phase===1){
      await click('#pageAddSiteButton');
      assert.equal(await read("document.getElementById('siteAdvancedSettings').open"),false);
      assert.equal(await read("document.activeElement.id"),'siteUrlInput');
      assert.equal(await read("document.getElementById('siteKindInput').checkVisibility()"),false);
      await fill('siteUrlInput',base+'/draft');await fill('siteNameInput','站点未完成');
      await wait("document.querySelector('#addSiteModal .form-draft-notice').textContent.includes('已加密')");
      await shot('quick-add');
      for(const type of ['mousePressed','mouseReleased'])await cdp.call('Input.dispatchMouseEvent',{type,x:15,y:150,button:'left',clickCount:1});
      await wait("Boolean(document.querySelector('#addSiteModal [data-modal-continue]'))");
      assert.equal(await read("document.getElementById('siteNameInput').value"),'站点未完成');
      await shot('close-protection');await click('[data-modal-continue]');
      for(let i=0;i<25;i++){await key('Tab');assert.equal(await read("document.getElementById('addSiteModal').contains(document.activeElement)"),true);}
      await key('Escape');await wait("Boolean(document.querySelector('[data-modal-keep]'))");await click('[data-modal-keep]');
      await wait("!document.getElementById('addSiteModal').classList.contains('is-open')");
      assert.equal(await read('document.activeElement.id'),'pageAddSiteButton');
      await click('#pageAddSiteButton');await wait("document.getElementById('siteNameInput').value==='站点未完成'");
      await key('Escape');await click('[data-modal-discard]');await click('#pageAddSiteButton');
      await wait("!document.getElementById('siteNameInput').value");
      await fill('siteUrlInput',base+'/saved-only');await fill('siteNameInput','跨重启站点');
      await key('Escape');await click('[data-modal-keep]');
      await wait("!document.getElementById('addSiteModal').classList.contains('is-open')");
    }else if(phase===2){
      await click('#pageAddSiteButton');await wait("document.getElementById('siteNameInput').value==='跨重启站点'");
      await fill('siteUrlInput','javascript:blocked');await click('#siteSaveOnlyButton');
      await wait("Boolean(document.getElementById('siteFormError').textContent)");
      assert.equal(await read("document.getElementById('addSiteModal').classList.contains('is-open')"),true);
      assert.equal(await read("appState.sites.length"),0);
      await fill('siteUrlInput',base+'/saved-only');await click('#siteSaveOnlyButton');
      await wait("appState.sites.length===1&&!document.getElementById('addSiteModal').classList.contains('is-open')");
      assert.equal(await read('currentRoute'),'sites');assert.equal(await read('browserSnapshot.hasOpenPage'),false);
      await read("openEditSiteModal(appState.sites[0]);true");await wait("document.querySelector('#addSiteModal .form-draft-notice').textContent.includes('本机草稿')");
      await fill('siteNameInput','未完成的编辑');await key('Escape');await click('[data-modal-keep]');
      await wait("!document.getElementById('addSiteModal').classList.contains('is-open')");
      await read("window.siteNest.updateSite({...appState.sites[0],name:'其他位置的新名称'}).then(r=>{applyReturnedState(r.state);renderAll();openEditSiteModal(r.site);return true;})");
      await wait("document.querySelector('#addSiteModal .form-draft-notice').textContent.includes('当前内容或原记录已变化')");
      assert.equal(await read("document.getElementById('siteNameInput').value"),'其他位置的新名称');
      await click('#addSiteModal .form-draft-notice button:last-child');
      await wait("!window.QiyeFormDrafts.session(document.getElementById('addSiteModal')).conflict");
      await fill('siteNameInput','已核对的站点');await click('#siteFormSubmitButton');
      await wait("appState.sites[0].name==='已核对的站点'&&!document.getElementById('addSiteModal').classList.contains('is-open')");
      await click('#pageAddSiteButton');await wait("!document.getElementById('siteNameInput').value");
      await fill('siteUrlInput',base+'/opened');await fill('siteNameInput','保存并打开');await click('#siteFormSubmitButton');
      await wait(`browserSnapshot.url===${literal(base+'/opened')}&&!browserSnapshot.loading`);
      await read("navigateTo('sites');true");
      const controls=await read("[...document.querySelectorAll('#siteLibraryGrid .site-card-action')].map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}))");
      assert.ok(controls.length>=6);assert.ok(controls.every(b=>b.w>=36&&b.h>=36));await shot('site-actions');
      const footerHeights=await read("[...document.querySelectorAll('#siteLibraryGrid .site-card-footer')].map(e=>e.getBoundingClientRect().height)");
      assert.ok(Math.max(...footerHeights)-Math.min(...footerHeights)<1,'Card footer actions remain aligned');
      for(const [name,id] of [['Alpha 客户',167],['Beta 客户',168]])await read(`window.siteNest.saveCustomerShortcut(${literal({name,url:base+'/?appPage=credentials&customerId='+id,workspaceId:'personal'})})`);
      await read("window.QiyeCustomerShortcuts.show();true");await wait("document.querySelectorAll('[data-customer-shortcut-open]').length===2");
      await click('.customer-shortcut-row:nth-child(2) [data-customer-shortcut-pin]');
      await wait("document.querySelector('.customer-shortcut-row strong')?.textContent==='Beta 客户'");
      await shot('customer-pinned');
      await fill('customerShortcutSearch','Alpha');await wait("document.querySelectorAll('[data-customer-shortcut-open]').length===1&&!document.getElementById('customerShortcutList').hasAttribute('aria-busy')");
      await key('ArrowDown');assert.ok(await read("document.activeElement.hasAttribute('data-customer-shortcut-open')"));await key('Enter');
      await wait(`browserSnapshot.url===${literal(base+'/?appPage=credentials&customerId=167')}&&!browserSnapshot.loading`);
      await read("window.QiyeCustomerShortcuts.show();true");await click('[data-customer-filter="recent"]');
      await wait("document.querySelectorAll('[data-customer-shortcut-open]').length===1");
      assert.equal(await read("document.querySelector('.customer-shortcut-row strong').textContent"),'Alpha 客户');
      await click('#customerShortcutAddDetails > summary');
      await fill('customerShortcutName','Customer 草稿');await fill('customerShortcutUrl',base+'/?appPage=credentials&customerId=169');
      await key('Escape');await click('[data-modal-keep]');await wait("!document.getElementById('customerShortcutsModal').classList.contains('is-open')");
    }else{
      await read("window.QiyeCustomerShortcuts.show();true");await wait("document.getElementById('customerShortcutName').value==='Customer 草稿'");
      const items=await read("window.siteNest.listCustomerShortcuts('')");assert.equal(items[0].name,'Beta 客户');assert.equal(items[0].pinned,true);assert.ok(items.find(i=>i.name==='Alpha 客户').lastOpenedAt);
      assert.equal(await read('document.documentElement.scrollWidth<=innerWidth'),true);
      await shot('customer-restored-narrow');
      // A failed draft write must leave both the modal and input intact.
      await read("(()=>{const s=window.QiyeFormDrafts.session(document.getElementById('customerShortcutsModal'));window.originalDraftFlush=s.flush;s.flush=()=>Promise.reject(new Error('isolated failure'));return true;})()");
      await key('Escape');await click('[data-modal-keep]');
      await wait("document.querySelector('.modal-close-guard')?.textContent.includes('未能保存')");
      assert.equal(await read("document.getElementById('customerShortcutName').value"),'Customer 草稿');
      await read("window.QiyeFormDrafts.session(document.getElementById('customerShortcutsModal')).flush=window.originalDraftFlush;true");
      await click('[data-modal-continue]');await key('Escape');await click('[data-modal-discard]');
      await read("navigateTo('sites');true");await shot('sites-narrow');
      assert.equal(await read('document.documentElement.scrollWidth<=innerWidth'),true);
    }
    await fs.writeFile(path.join(artifacts,`${phase}-result.json`),JSON.stringify({phase,passed:true,executable,version:require('../../package.json').version},null,2));
    // Normal application exit flushes Chromium's OS encryption key as well as local state.
    // Killing a brand-new profile before its first exit can discard that key.
    await inspector.call('Runtime.evaluate',{expression:"setImmediate(()=>process.mainModule.require('electron').app.quit());true"});
    inspector.close();inspector=null;await Promise.race([exit,pause(8000)]);assert.equal(exited,true,'Normal exit timed out');
  }catch(error){if(cdp)try{const r=await cdp.call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(artifacts,`${phase}-failure.png`),Buffer.from(r.data,'base64'));}catch{}throw error;}
  finally{clearTimeout(timer);cdp?.close();inspector?.close();if(!exited)child.kill();await Promise.race([exit,pause(5000)]);await fs.writeFile(path.join(artifacts,`${phase}.log`),log);}
}
test('real forms protect and restore drafts, constrain focus, distinguish save from open, and persist keyboard-accessible Customer pins and recents', {timeout:160000},async t=>{
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'qiye-interaction-ui-'));
  const requests=[];const server=http.createServer((req,res)=>{requests.push(req.url);res.setHeader('content-type','text/html;charset=utf-8');res.end('<!doctype html><title>隔离界面验证</title><p>本地测试，不含用户数据</p>');});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(async()=>{await new Promise(r=>{server.closeAllConnections();server.close(r);});assert.equal(path.dirname(path.resolve(profile)),path.resolve(os.tmpdir()));assert.ok(path.basename(profile).startsWith('qiye-interaction-ui-'));assert.equal((await fs.lstat(profile)).isSymbolicLink(),false);await fs.rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200});});
  await fs.writeFile(path.join(profile,'site-nest-data.json'),JSON.stringify(createInitialState({defaultSites:[]})));
  const base=`http://127.0.0.1:${server.address().port}`,artifacts=process.env.QIYE_TEST_ARTIFACT_DIR||path.join(profile,'artifacts');await fs.mkdir(artifacts,{recursive:true});
  for(const phase of [1,2,3])await probe(profile,base,phase,artifacts);
  assert.ok(!requests.includes('/saved-only'),'Save-only must not navigate');assert.ok(requests.includes('/opened'));assert.ok(requests.includes('/?appPage=credentials&customerId=167'));
});
