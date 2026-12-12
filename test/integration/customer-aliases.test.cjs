const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {spawn}=require('node:child_process');
const {connectCdp}=require('../fixtures/site-library-bulk-probe.cjs');
const {createInitialState}=require('../../electron/state-model.cjs');
const root=path.resolve(__dirname,'../..'),pause=ms=>new Promise(r=>setTimeout(r,ms)),literal=JSON.stringify;

async function probe(profile,artifacts,phase){
  const executable=process.env.QIYE_TEST_PACKAGED_EXE||require('electron');
  const child=spawn(executable,[...(process.env.QIYE_TEST_PACKAGED_EXE?[]:[root]),'--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--inspect=127.0.0.1:0','--disable-features=CalculateNativeWinOcclusion'],{
    cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,QIYE_TEST_USER_DATA:profile,QIYE_ALLOW_TEST_CONCURRENT_INSTANCE:'true',QIYE_CAPTURE_PATH:'',QIYE_CAPTURE_ROUTE:'',QIYE_CAPTURE_WIDTH:phase===2?'900':'1480',QIYE_CAPTURE_HEIGHT:'920'},
  });
  let log='',cdp,inspector,exited=false;child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
  const exit=new Promise(r=>child.once('exit',()=>{exited=true;r();}));const timer=setTimeout(()=>child.kill(),75000);
  try{
    let target;
    for(let i=0;i<200;i++){
      const ws=log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      if(ws){const targets=await(await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json();target=targets.find(item=>/renderer[\\/]index\.html/.test(item.url));if(target)break;}
      await pause(80);
    }
    assert.ok(target,log);cdp=await connectCdp(target.webSocketDebuggerUrl);
    inspector=await connectCdp(log.match(/Debugger listening on (ws:\/\/[^\s]+)/)[1]);
    const read=async expression=>{const result=await cdp.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});assert.ok(!result.exceptionDetails,result.exceptionDetails?.exception?.description);return result.result?.value;};
    const wait=async expression=>{for(let i=0;i<200;i++){if(await read(expression))return;await pause(50);}throw new Error('Timed out: '+expression);};
    const click=async selector=>{
      const point=await read(`(()=>{const e=document.querySelector(${literal(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      assert.ok(point,selector);for(const type of ['mousePressed','mouseReleased'])await cdp.call('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});await pause(80);
    };
    const fill=async(id,value)=>{await click('#'+id);await read(`(()=>{const e=document.getElementById(${literal(id)});e.value=${literal(value)};e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);};
    const shot=async name=>{const result=await cdp.call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(artifacts,`${phase}-${name}.png`),Buffer.from(result.data,'base64'));};
    await wait("typeof appInitialization!=='undefined'");await read('appInitialization.then(()=>true)');await read("navigateTo('sites');true");
    if(phase===1){
      // Links are only saved and edited. This test never opens a customer account page.
      for(const [name,id] of [['目标公司',167],['YS 分部',168],['YS',169]]){
        await read(`window.siteNest.saveCustomerShortcut(${literal({name,url:`http://127.0.0.1:4174/?appPage=credentials&customerId=${id}`,workspaceId:'personal'})})`);
      }
      const targets=await read("window.siteNest.listCustomerShortcuts('')"),aliasTarget=targets.find(item=>item.name==='目标公司'),partial=targets.find(item=>item.name==='YS 分部');
      await read(`window.siteNest.pinCustomerShortcut(${literal({id:partial.id,expectedUrl:partial.url,pinned:true})})`);
      await read("window.QiyeCustomerShortcuts.show();true");await wait("document.querySelectorAll('[data-customer-shortcut-open]').length===3&&!document.getElementById('customerShortcutList').hasAttribute('aria-busy')");
      await click(`[data-customer-shortcut-aliases="${aliasTarget.id}"]`);
      await wait("document.getElementById('customerAliasesModal').classList.contains('is-open')");
      assert.match(await read("document.getElementById('customerAliasesHint').textContent"),/本机/);
      await fill('customerAliasesInput',Array.from({length:11},(_,i)=>`别名${i}`).join('\n'));
      await click('#saveCustomerAliases');await wait("document.getElementById('customerAliasesStatus').textContent.includes('最多 10')");
      assert.equal(await read("document.getElementById('customerAliasesInput').value.split('\\n').length"),11);
      await fill('customerAliasesInput','ＹＳ\nys\n赢胜\n赢 胜');
      await click('#saveCustomerAliases');await wait("!document.getElementById('customerAliasesModal').classList.contains('is-open')&&!document.getElementById('customerShortcutList').hasAttribute('aria-busy')");
      assert.equal(await read('document.activeElement.dataset.customerShortcutAliases'),aliasTarget.id);
      assert.deepEqual((await read("window.siteNest.listCustomerShortcuts('赢胜')"))[0].aliases,['YS','赢胜']);
      await fill('customerShortcutSearch','ys');await wait("document.querySelectorAll('.customer-shortcut-exact').length===2&&!document.getElementById('customerShortcutList').hasAttribute('aria-busy')");
      const names=await read("[...document.querySelectorAll('.customer-shortcut-row strong')].map(e=>e.textContent)");
      assert.equal(names.at(-1),'YS 分部');assert.deepEqual(names.slice(0,2).sort(),['YS','目标公司']);
      await shot('exact-match-priority');
      await click(`[data-customer-shortcut-aliases="${aliasTarget.id}"]`);await fill('customerAliasesInput','未保存别名');
      await click('#customerAliasesForm [data-close-modal]');await wait("Boolean(document.querySelector('#customerAliasesModal [data-modal-continue]'))");
      await click('#customerAliasesModal [data-modal-continue]');assert.equal(await read("document.getElementById('customerAliasesInput').value"),'未保存别名');
      await click('#customerAliasesForm [data-close-modal]');await click('#customerAliasesModal [data-modal-discard]');
      await wait("!document.getElementById('customerAliasesModal').classList.contains('is-open')");
      assert.deepEqual((await read("window.siteNest.listCustomerShortcuts('赢胜')"))[0].aliases,['YS','赢胜']);
      const blocked=await inspector.call('Runtime.evaluate',{expression:"(async()=>{const e=process.mainModule.require('electron');const w=e.BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html'));try{await e.ipcMain._invokeHandlers.get('customer-shortcuts:update-aliases')({sender:w.webContents,senderFrame:{}},{});return false;}catch{return true;}})()",awaitPromise:true,returnByValue:true});
      assert.equal(blocked.result?.value,true,'Alias writes require the main frame');
    }else{
      const matches=await read("window.siteNest.listCustomerShortcuts('赢胜')");assert.equal(matches.length,1);assert.deepEqual(matches[0].aliases,['YS','赢胜']);
      const aliasTarget=matches[0];
      await read("window.QiyeCustomerShortcuts.show({query:'赢胜'});true");await wait("document.querySelectorAll('[data-customer-shortcut-open]').length===1&&!document.getElementById('customerShortcutList').hasAttribute('aria-busy')");
      await click(`[data-customer-shortcut-aliases="${aliasTarget.id}"]`);await wait("document.getElementById('customerAliasesInput').value==='YS\\n赢胜'");
      assert.equal(await read('document.documentElement.scrollWidth<=innerWidth'),true);await shot('aliases-narrow');
      await fill('customerAliasesInput','');await click('#saveCustomerAliases');
      await wait("!document.getElementById('customerAliasesModal').classList.contains('is-open')&&!document.getElementById('customerShortcutList').hasAttribute('aria-busy')");
      assert.deepEqual(await read("window.siteNest.listCustomerShortcuts('赢胜')"),[]);
      await fill('customerShortcutSearch','目标');await wait("document.querySelectorAll('[data-customer-shortcut-open]').length===1&&!document.getElementById('customerShortcutList').hasAttribute('aria-busy')");
      await click(`[data-customer-shortcut-aliases="${aliasTarget.id}"]`);await fill('customerAliasesInput','旧地址不能继承');
      await read(`window.siteNest.getState().then(s=>window.siteNest.updateSite({...s.sites.find(i=>i.id===${literal(aliasTarget.id)}),url:'http://127.0.0.1:4174/?appPage=credentials&customerId=170'}))`);
      await click('#saveCustomerAliases');await wait("document.getElementById('customerAliasesStatus').textContent.includes('变化')");
      assert.equal(await read("document.getElementById('customerAliasesInput').value"),'旧地址不能继承');
      assert.deepEqual(await read("window.siteNest.listCustomerShortcuts('旧地址不能继承')"),[]);
      assert.equal(await read('browserSnapshot.hasOpenPage'),false);await shot('stale-target-error');
    }
    await fs.writeFile(path.join(artifacts,`${phase}-result.json`),JSON.stringify({passed:true,phase,version:require('../../package.json').version,executable},null,2));
    await inspector.call('Runtime.evaluate',{expression:"setImmediate(()=>process.mainModule.require('electron').app.quit());true"});
    inspector.close();inspector=null;await Promise.race([exit,pause(8000)]);assert.equal(exited,true);
  }catch(error){if(cdp)try{const result=await cdp.call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(artifacts,`${phase}-failure.png`),Buffer.from(result.data,'base64'));}catch{}throw error;}
  finally{clearTimeout(timer);cdp?.close();inspector?.close();if(!exited)child.kill();await Promise.race([exit,pause(5000)]);await fs.writeFile(path.join(artifacts,`${phase}.log`),log);}
}

test('customer aliases support editing, validation, explicit close protection, exact priority, restart and stale-target rejection',{timeout:150000},async t=>{
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'qiye-customer-aliases-'));
  t.after(async()=>{assert.equal(path.dirname(path.resolve(profile)),path.resolve(os.tmpdir()));assert.ok(path.basename(profile).startsWith('qiye-customer-aliases-'));assert.equal((await fs.lstat(profile)).isSymbolicLink(),false);await fs.rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200});});
  await fs.writeFile(path.join(profile,'site-nest-data.json'),JSON.stringify(createInitialState({defaultSites:[]})));
  const artifacts=process.env.QIYE_TEST_ARTIFACT_DIR||path.join(profile,'artifacts');await fs.mkdir(artifacts,{recursive:true});
  for(const phase of [1,2])await probe(profile,artifacts,phase);
});
