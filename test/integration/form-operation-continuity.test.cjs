const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { connectCdp } = require('../fixtures/site-library-bulk-probe.cjs');
const { createInitialState } = require('../../electron/state-model.cjs');
const root = path.resolve(__dirname, '../..'), pause = ms => new Promise(resolve => setTimeout(resolve, ms)), json = JSON.stringify;

test('tab group saves are exclusive and canceled Customer lookups cannot replace newer dialogs', { timeout: 90000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-form-continuity-'));
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), json(createInitialState({ defaultSites: [] })));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]),
    '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--inspect=127.0.0.1:0', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env,
      QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '',
      QIYE_CAPTURE_WIDTH: '1060', QIYE_CAPTURE_HEIGHT: '820' },
  });
  let log = '', exited = false, cdp, inspector, spawnError;
  child.stdout.on('data', data => log += data); child.stderr.on('data', data => log += data);
  child.once('error', error => { spawnError = error; });
  const exit = new Promise(resolve => child.once('exit', () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 80000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, 'form-continuity.log'), log);
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-form-continuity-'));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  let target, mainURL;
  for (let i = 0; i < 220; i++) {
    if (spawnError) throw spawnError; assert.equal(exited, false, log);
    const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
    mainURL = log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
    if (ws && mainURL) {
      try { target = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`, { signal: AbortSignal.timeout(1000) })).json()).find(item => /renderer[\\/]index\.html/.test(item.url)); } catch { /* startup */ }
      if (target) break;
    }
    await pause(80);
  }
  assert.ok(target && mainURL, log); cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
  const evaluate = async (connection, expression) => {
    const result = await connection.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value;
  };
  const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
  const wait = async (expression, inspect = false) => {
    for (let i = 0; i < 220; i++) { if (await (inspect ? main(expression) : read(expression))) return; await pause(40); }
    throw Error('Timed out: ' + expression);
  };
  const click = async selector => {
    const point = await read(`(()=>{const e=document.querySelector(${json(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    assert.ok(point, selector);
    for (const type of ['mousePressed', 'mouseReleased']) await cdp.call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    await pause(70);
  };
  const fill = (id, value) => read(`(()=>{const e=document.getElementById(${json(id)});e.focus();e.value=${json(value)};e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  const shot = async name => { const result = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, name + '.png'), Buffer.from(result.data, 'base64')); };
  try {
    await wait("document.readyState==='complete'&&typeof appInitialization!=='undefined'&&typeof window.QiyeCustomerShortcuts?.show==='function'");
    await read('appInitialization.then(()=>true)'); await cdp.call('Page.bringToFront');
    const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath,version:process.mainModule.require('electron').app.getVersion()})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile));
    assert.equal(identity.version, require('../../package.json').version);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    // Only this isolated process delays IPC. Passing writes still use the real
    // handlers and database; no external pages or Customer credentials are read.
    await main(`(()=>{
      const ipc=process.mainModule.require('electron').ipcMain;
      globalThis.__formProbe={createCalls:0,updateCalls:0,groupMode:'hold',holdRead:false,reads:[]};
      for(const channel of ['tab-groups:create','tab-groups:update','state:get']){
        const original=ipc._invokeHandlers.get(channel);if(!original)throw Error('Missing handler: '+channel);
        ipc.removeHandler(channel);ipc.handle(channel,async(...args)=>{
          if(channel==='state:get'){
            if(__formProbe.holdRead){__formProbe.holdRead=false;const entry={};__formProbe.reads.push(entry);const outcome=await new Promise(resolve=>entry.resolve=resolve);if(outcome==='fail')throw Error('Isolated stale lookup failure');}
          }else{
            __formProbe[channel==='tab-groups:create'?'createCalls':'updateCalls']++;
            while(__formProbe.groupMode==='hold')await new Promise(resolve=>setTimeout(resolve,20));
            if(__formProbe.groupMode==='fail')throw Error('Isolated group save failure');
          }
          return original(...args);
        });
      }return true;
    })()`);
    await read("openTabGroupModal({name:'连续保存测试'});true");
    await click('#tabGroupForm [type=submit]');
    await wait('__formProbe.createCalls===1', true);
    assert.equal(await read("document.getElementById('tabGroupModal').getAttribute('aria-busy')"), 'true');
    await read("dom.tabGroupForm.requestSubmit();dom.tabGroupForm.dispatchEvent(new Event('submit',{cancelable:true}));true");
    await read('window.QiyeModals.requestClose(dom.tabGroupModal).then(()=>true)');
    assert.equal(await read("openTabGroupModal({name:'不应替换'})"), false);
    assert.equal(await read('dom.tabGroupName.value'), '连续保存测试');
    assert.equal(await read("dom.tabGroupModal.classList.contains('is-open')"), true);
    assert.equal(await main('__formProbe.createCalls'), 1);
    await shot('tab-group-saving');
    await main("__formProbe.groupMode='fail';true");
    await wait("document.querySelector('#tabGroupForm .form-save-status').dataset.state==='error'");
    assert.equal(await read('dom.tabGroupName.value'), '连续保存测试');
    assert.equal(await read("dom.tabGroupForm.querySelector('[type=submit]').textContent"), '重试保存');
    await shot('tab-group-retry');
    await main("__formProbe.groupMode='pass';true"); await click('#tabGroupForm [type=submit]');
    await wait("!dom.tabGroupModal.classList.contains('is-open')");
    const groups = await read('window.siteNest.getState().then(s=>s.tabGroups)');
    assert.equal(groups.filter(group => group.name === '连续保存测试').length, 1);
    await main("__formProbe.groupMode='hold';true");
    await read(`openTabGroupModal({group:${json(groups[0])}});true`); await fill('tabGroupName', '修改后分组');
    await click('#tabGroupForm [type=submit]'); await wait('__formProbe.updateCalls===1', true);
    await read("dom.tabGroupForm.dispatchEvent(new Event('submit',{cancelable:true}));true");
    assert.equal(await main('__formProbe.updateCalls'), 1);
    await main("__formProbe.groupMode='pass';true"); await wait("!dom.tabGroupModal.classList.contains('is-open')");
    assert.equal(await read('window.siteNest.getState().then(s=>s.tabGroups.length)'), 1);

    // A renderer failure after a committed create is reported as saved and
    // cannot leave the form offering to create the same group again.
    await read("window.originalGroupCommit=commitTabOrganizationResult;commitTabOrganizationResult=()=>{throw Error('Isolated render failure');};openTabGroupModal({name:'已保存显示失败'});true");
    await click('#tabGroupForm [type=submit]'); await wait("!dom.tabGroupModal.classList.contains('is-open')");
    assert.equal(await read('window.siteNest.getState().then(s=>s.tabGroups.length)'), 2);
    assert.equal(await read("document.querySelector('#tabGroupForm .form-save-status').textContent"), '页签组已保存 · 显示待刷新');
    await read('commitTabOrganizationResult=window.originalGroupCommit;true');
    assert.equal(await main('__formProbe.createCalls'), 3);

    for (const [name, id] of [['隔离客户甲', 601], ['隔离客户乙', 602]]) {
      await read(`window.siteNest.saveCustomerShortcut(${json({ name, url: `http://127.0.0.1:4174/?appPage=credentials&customerId=${id}`, workspaceId: 'personal' })})`);
    }
    const openPicker = async query => {
      await read(`window.QiyeCustomerShortcuts.show({query:${json(query)}});true`);
      await wait("document.querySelectorAll('[data-customer-shortcut-open]:not(:disabled)').length===1");
      await read("window.QiyeFormDrafts.session(document.getElementById('customerShortcutsModal')).ready.then(()=>true)");
    };
    const startEdit = async count => {
      await main('__formProbe.holdRead=true;true');
      await click('#customerShortcutList .customer-shortcut-row > button:last-child');
      await wait(`__formProbe.reads.length===${count}`, true);
    };
    await openPicker('隔离客户甲'); await startEdit(1);
    await click('[data-close-modal=customerShortcutsModal]'); await wait("!document.getElementById('customerShortcutsModal').classList.contains('is-open')");
    await openPicker('隔离客户乙'); await startEdit(2);
    await main("__formProbe.reads[0].resolve('pass');true"); await pause(160);
    assert.equal(await read("document.getElementById('customerShortcutsModal').classList.contains('is-open')"), true);
    assert.equal(await read("document.getElementById('addSiteModal').classList.contains('is-open')"), false);
    assert.equal(await read("document.getElementById('customerShortcutSearch').disabled"), true, 'Old completion must not unlock the newer lookup');
    await main("__formProbe.reads[1].resolve('pass');true");
    await wait("document.getElementById('addSiteModal').classList.contains('is-open')");
    assert.equal(await read("document.getElementById('siteNameInput').value"), '隔离客户乙');
    await shot('customer-current-editor');
    await read("window.QiyeFormDrafts.session(document.getElementById('addSiteModal')).ready.then(()=>true)");
    await click('[data-close-modal=addSiteModal]'); await wait("!document.getElementById('addSiteModal').classList.contains('is-open')");

    await openPicker('隔离客户甲'); await startEdit(3); await click('[data-close-modal=customerShortcutsModal]');
    await wait("!document.getElementById('customerShortcutsModal').classList.contains('is-open')");
    await openPicker('隔离客户乙'); await main("__formProbe.reads[2].resolve('fail');true"); await pause(160);
    assert.equal(await read("document.getElementById('customerShortcutSearch').value"), '隔离客户乙');
    assert.equal(await read("document.getElementById('customerShortcutSearch').disabled"), false);
    assert.equal(await read("document.querySelector('[data-customer-feedback-action=retry-check]')!==null"), false);
    assert.equal(await read("document.getElementById('customerShortcutFeedback').hidden"), true);
    await shot('customer-stale-lookup-discarded');
    await fs.writeFile(path.join(artifacts, 'form-continuity-result.json'), json({ passed: true, version: require('../../package.json').version, isolated: true, identity }));
    await main("setImmediate(()=>process.mainModule.require('electron').app.quit());true"); inspector.close(); inspector = null;
    await Promise.race([exit, pause(7000)]); assert.equal(exited, true, 'Isolated app exits normally');
  } catch (error) { if (cdp) try { await shot('form-continuity-failure'); } catch { /* preserve original failure */ } throw error; }
});
