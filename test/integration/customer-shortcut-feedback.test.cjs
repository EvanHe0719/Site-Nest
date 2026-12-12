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

test('Customer shows pending work, retains filtered queries after failure, retries without reopening, and offers the current saved link', {timeout:90000},async t=>{
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'qiye-customer-feedback-'));
  const requests=[];
  const server=http.createServer((req,res)=>{requests.push(req.url);res.setHeader('content-type','text/html;charset=utf-8');res.end('<!doctype html><title>隔离客户入口</title><p>本地测试页面，不含账号资料。</p>');});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${server.address().port}`,savedUrl=base+'/?appPage=credentials&customerId=167';
  await fs.writeFile(path.join(profile,'site-nest-data.json'),JSON.stringify(createInitialState({defaultSites:[]})));
  const artifacts=process.env.QIYE_TEST_ARTIFACT_DIR||path.join(profile,'artifacts');await fs.mkdir(artifacts,{recursive:true});
  const executable=process.env.QIYE_TEST_PACKAGED_EXE||require('electron');
  const child=spawn(executable,[...(process.env.QIYE_TEST_PACKAGED_EXE?[]:[root]),'--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--inspect=127.0.0.1:0','--disable-features=CalculateNativeWinOcclusion'],{
    cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,QIYE_TEST_USER_DATA:profile,QIYE_ALLOW_TEST_CONCURRENT_INSTANCE:'true',QIYE_CAPTURE_PATH:'',QIYE_CAPTURE_ROUTE:'',QIYE_CAPTURE_WIDTH:'1060',QIYE_CAPTURE_HEIGHT:'820'},
  });
  let log='',exited=false,cdp,inspector;
  child.stdout.on('data',data=>log+=data);child.stderr.on('data',data=>log+=data);
  const exit=new Promise(r=>child.once('exit',()=>{exited=true;r();}));
  const watchdog=setTimeout(()=>child.kill(),80000);
  t.after(async()=>{
    clearTimeout(watchdog);cdp?.close();inspector?.close();
    if(!exited)child.kill();await Promise.race([exit,pause(5000)]);
    await fs.writeFile(path.join(artifacts,'customer-feedback.log'),log);
    await new Promise(r=>{server.closeAllConnections();server.close(r);});
    assert.equal(path.dirname(path.resolve(profile)),path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-customer-feedback-'));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(),false);
    await fs.rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200});
  });
  let target,mainURL;
  for(let i=0;i<220;i++){
    assert.equal(exited,false,log);
    const ws=log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];mainURL=log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
    if(ws&&mainURL){const targets=await(await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json();target=targets.find(item=>/renderer[\\/]index\.html/.test(item.url));if(target)break;}
    await pause(80);
  }
  assert.ok(target&&mainURL,log);cdp=await connectCdp(target.webSocketDebuggerUrl);inspector=await connectCdp(mainURL);
  const evaluate=async(connection,expression)=>{const result=await connection.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});assert.ok(!result.exceptionDetails,result.exceptionDetails?.exception?.description);return result.result?.value;};
  const read=expression=>evaluate(cdp,expression),main=expression=>evaluate(inspector,expression);
  const wait=async(expression,inspect=false)=>{for(let i=0;i<220;i++){if(await(inspect?main(expression):read(expression)))return;await pause(40);}throw new Error('Timed out: '+expression);};
  const click=async selector=>{
    const point=await read(`(()=>{const e=document.querySelector(${literal(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);assert.ok(point,selector);
    for(const type of ['mousePressed','mouseReleased'])await cdp.call('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});await pause(70);
  };
  const capture=async name=>{const result=await cdp.call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(artifacts,`${name}.png`),Buffer.from(result.data,'base64'));};
  try{
    await wait("typeof appInitialization!=='undefined'");await read('appInitialization.then(()=>true)');
    const identity=await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath})");
    assert.equal(path.resolve(identity.profile),path.resolve(profile));
    if(process.env.QIYE_TEST_PACKAGED_EXE)assert.equal(path.resolve(identity.exe),path.resolve(executable));
    await read(`window.siteNest.saveCustomerShortcut(${literal({name:'反馈测试客户',url:savedUrl,workspaceId:'personal'})})`);
    const target=await read("window.siteNest.listCustomerShortcuts('反馈').then(items=>items[0])");
    await read(`window.siteNest.pinCustomerShortcut(${literal({id:target.id,expectedUrl:savedUrl,pinned:true})})`);
    // IPC faults exist only in this isolated child. Successful requests still
    // use the original handlers, saved fixture, and real local webpage.
    await main(`(()=>{
      const ipc=process.mainModule.require('electron').ipcMain;
      globalThis.__feedback={listMode:'hold',openMode:'hold',queries:[],opens:0};
      for(const [kind,channel] of [['list','customer-shortcuts:list'],['open','customer-shortcuts:open']]){
        const original=ipc._invokeHandlers.get(channel);if(!original)throw Error('Missing fixture handler');
        ipc.removeHandler(channel);ipc.handle(channel,async(event,input)=>{
          if(kind==='list')__feedback.queries.push(input);else __feedback.opens++;
          while(__feedback[kind+'Mode']==='hold')await new Promise(r=>setTimeout(r,20));
          if(__feedback[kind+'Mode']==='fail')throw Error('Isolated recoverable failure');
          return original(event,input);
        });
      }return true;
    })()`);
    await read("window.QiyeCustomerShortcuts.show({query:'反馈'});true");
    await wait("document.querySelector('#customerShortcutFeedback[data-kind=loading]')?.textContent.includes('正在读取')");
    await click('[data-customer-filter="pinned"]');
    assert.equal(await read("document.getElementById('customerShortcutList').getAttribute('aria-busy')"),'true');
    await capture('customer-reading');
    await main("__feedback.listMode='fail';true");
    await wait("Boolean(document.querySelector('[data-customer-feedback-action=retry-list]:not(:disabled)'))");
    assert.equal(await read("document.getElementById('customerShortcutSearch').value"),'反馈');
    assert.equal(await read("document.querySelector('[data-customer-filter=pinned]').getAttribute('aria-pressed')"),'true');
    await capture('customer-list-error');
    await main("__feedback.listMode='pass';true");await click('[data-customer-feedback-action="retry-list"]');
    await wait("document.querySelectorAll('[data-customer-shortcut-open]:not(:disabled)').length===1");
    assert.equal(await read("document.getElementById('customerShortcutsModal').classList.contains('is-open')"),true);
    assert.equal(await read('document.activeElement.id'),'customerShortcutSearch');
    assert.equal(await main('__feedback.queries.every(q=>q===\'反馈\')'),true);
    await click('[data-customer-shortcut-open]');
    await wait("document.querySelector('[data-customer-shortcut-open]')?.textContent==='正在打开…'");
    assert.equal(await read("[...document.querySelectorAll('#customerShortcutList button')].every(b=>b.disabled)"),true);
    assert.equal(await read("document.getElementById('customerShortcutSearch').disabled"),true);
    await read("document.querySelector('[data-customer-shortcut-open]').click();true");
    assert.equal(await main('__feedback.opens'),1);
    await capture('customer-opening');
    await main("__feedback.openMode='fail';true");
    await wait("Boolean(document.querySelector('[data-customer-feedback-action=retry-open]:not(:disabled)'))");
    assert.equal(await read("document.activeElement.dataset.customerFeedbackAction"),'retry-open');
    assert.equal(await read("document.getElementById('customerShortcutSearch').value"),'反馈');
    await capture('customer-open-error');
    await click('[data-customer-feedback-action="check-link"]');
    await wait("document.getElementById('addSiteModal').classList.contains('is-open')&&document.activeElement.id==='siteUrlInput'");
    assert.equal(await read("document.getElementById('siteUrlInput').value"),savedUrl);
    await wait("Boolean(window.QiyeFormDrafts.session(document.getElementById('addSiteModal')))");
    await read("window.QiyeFormDrafts.session(document.getElementById('addSiteModal')).ready.then(()=>true)");
    await click('[data-close-modal="addSiteModal"]');
    await wait("!document.getElementById('addSiteModal').classList.contains('is-open')");
    await read("window.QiyeCustomerShortcuts.show({query:'反馈'});true");
    await wait("document.querySelectorAll('[data-customer-shortcut-open]:not(:disabled)').length===1");
    await click('[data-customer-shortcut-open]');
    await wait("Boolean(document.querySelector('[data-customer-feedback-action=retry-open]:not(:disabled)'))");
    await main("__feedback.openMode='pass';true");await click('[data-customer-feedback-action="retry-open"]');
    await wait(`browserSnapshot.url===${literal(savedUrl)}&&!browserSnapshot.loading`);
    assert.equal(await read("document.getElementById('customerShortcutsModal').classList.contains('is-open')"),false);
    assert.equal(await main('__feedback.opens'),3);
    assert.ok(requests.includes('/?appPage=credentials&customerId=167'));
    await fs.writeFile(path.join(artifacts,'customer-feedback-result.json'),JSON.stringify({passed:true,version:require('../../package.json').version,isolated:true,identity},null,2));
    await main("setImmediate(()=>process.mainModule.require('electron').app.quit());true");
    inspector.close();inspector=null;
    await Promise.race([exit,pause(7000)]);assert.equal(exited,true,'Isolated application must exit normally');
  }catch(error){if(cdp)try{await capture('customer-feedback-failure');}catch{}throw error;}
});
