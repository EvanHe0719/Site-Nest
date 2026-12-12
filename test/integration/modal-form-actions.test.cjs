const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { connectCdp } = require('../fixtures/site-library-bulk-probe.cjs');
const { createInitialState } = require('../../electron/state-model.cjs');
const root = path.resolve(__dirname, '../..'), pause = ms => new Promise(r => setTimeout(r, ms)), literal = JSON.stringify;

test('modal forms retain failed input, prevent duplicate submissions, keep actions visible, and separate saved records from draft cleanup', { timeout: 120000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-modal-actions-'));
  t.after(async () => {
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-modal-actions-'));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), JSON.stringify(createInitialState({ defaultSites: [] })));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--inspect=127.0.0.1:0', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', QIYE_CAPTURE_WIDTH: '1480', QIYE_CAPTURE_HEIGHT: '920' },
  });
  let log = '', cdp, inspector, exited = false;
  child.stdout.on('data', d => log += d); child.stderr.on('data', d => log += d);
  const exit = new Promise(r => child.once('exit', () => { exited = true; r(); }));
  const timer = setTimeout(() => child.kill(), 100000);
  try {
    let target;
    for (let i = 0; i < 240; i++) {
      const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      if (ws) { const all = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json(); target = all.find(item => /renderer[\\/]index\.html/.test(item.url)); if (target) break; }
      await pause(80);
    }
    assert.ok(target, log); cdp = await connectCdp(target.webSocketDebuggerUrl);
    inspector = await connectCdp(log.match(/Debugger listening on (ws:\/\/[^\s]+)/)[1]);
    const evaluate = async (connection, expression) => {
      const result = await connection.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value;
    };
    const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
    const wait = async expression => { for (let i = 0; i < 240; i++) { if (await read(expression)) return; await pause(50); } throw new Error('Timed out: ' + expression); };
    const click = async selector => {
      const point = await read(`(()=>{const e=document.querySelector(${literal(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'nearest',behavior:'instant'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      assert.ok(point, selector); for (const type of ['mousePressed', 'mouseReleased']) await cdp.call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 }); await pause(80);
    };
    const fill = async (id, value) => { await click('#' + id); await read(`(()=>{const e=document.getElementById(${literal(id)});e.value=${literal(value)};e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`); };
    const shot = async name => { const result = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, name + '.png'), Buffer.from(result.data, 'base64')); };
    const actionVisible = async selector => assert.equal(await read(`(()=>{const b=document.querySelector(${literal(selector)}),r=b.getBoundingClientRect();return b.checkVisibility()&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth;})()`), true, selector + ' stays inside the viewport');
    await wait("typeof appInitialization!=='undefined'"); await read('appInitialization.then(()=>true)'); await read("navigateTo('sites');true");
    // Instrument only this isolated test process. The original handlers still
    // perform successful writes; injected failures occur before those writes.
    await main(`(()=>{const ipc=process.mainModule.require('electron').ipcMain;globalThis.modalActionsProbe={siteCalls:0,customerCalls:0,failSite:true,failCustomer:true,failDraft:false};for(const [channel,counter,flag] of [['sites:add','siteCalls','failSite'],['customer-shortcuts:save','customerCalls','failCustomer']]){const original=ipc._invokeHandlers.get(channel);ipc.removeHandler(channel);ipc.handle(channel,async(event,input)=>{const p=globalThis.modalActionsProbe;p[counter]++;await new Promise(r=>setTimeout(r,220));if(p[flag]){p[flag]=false;throw new Error('ENOSPC private-file C:\\\\private\\\\record.sqlite token=do-not-display');}return original(event,input);});}const originalDraft=ipc._invokeHandlers.get('form-draft:save');ipc.removeHandler('form-draft:save');ipc.handle('form-draft:save',(event,input)=>{if(input.data===null&&globalThis.modalActionsProbe.failDraft){globalThis.modalActionsProbe.failDraft=false;throw new Error('EBUSY isolated draft cleanup');}return originalDraft(event,input);});return true;})()`);
    await click('#pageAddSiteButton'); await wait("Boolean(window.QiyeFormActions.get(document.getElementById('addSiteForm')))");
    await fill('siteUrlInput', 'https://example.invalid/form-actions'); await fill('siteNameInput', '隔离表单测试');
    assert.equal(await read("document.querySelector('#addSiteForm .form-save-status').dataset.state"), 'dirty');
    await click('#siteAdvancedSettings > summary');
    await cdp.call('Emulation.setDeviceMetricsOverride', { width: 900, height: 560, deviceScaleFactor: 1, mobile: false });
    await read("document.querySelector('#addSiteForm .modal-form-scroll').scrollTop=0;true");
    await actionVisible('#siteSaveOnlyButton'); await actionVisible('#addSiteForm [data-close-modal]');
    await read("document.querySelector('#addSiteForm .modal-form-scroll').scrollTop=10000;true");
    await actionVisible('#siteSaveOnlyButton'); await shot('site-fixed-actions-narrow');
    await click('#siteSaveOnlyButton');
    await wait("document.querySelector('#addSiteForm .form-save-status').dataset.state==='saving'");
    await read("document.getElementById('addSiteForm').dispatchEvent(new SubmitEvent('submit',{bubbles:true,cancelable:true,submitter:document.getElementById('siteSaveOnlyButton')}));true");
    await wait("document.querySelector('#addSiteForm .form-save-status').dataset.state==='error'");
    assert.equal(await main('globalThis.modalActionsProbe.siteCalls'), 1);
    const errorText = await read("document.getElementById('siteFormError').textContent");
    assert.match(errorText, /空间不足/); assert.doesNotMatch(errorText, /private|token|invoke|ENOSPC/);
    assert.equal(await read("document.getElementById('siteNameInput').value"), '隔离表单测试');
    assert.equal(await read("document.getElementById('siteFormSubmitText')===dom.siteFormSubmitText"), true, 'The original label node survives errors');
    await pause(300); assert.equal(await main('globalThis.modalActionsProbe.siteCalls'), 1, 'No automatic save retry');
    await shot('site-retained-error');
    await click('#siteFormSubmitButton'); await wait("appState.sites.length===1&&!document.getElementById('addSiteModal').classList.contains('is-open')");
    assert.equal(await main('globalThis.modalActionsProbe.siteCalls'), 2);
    assert.equal(await read('appState.sites[0].url'), 'https://example.invalid/form-actions');
    assert.equal(await read('browserSnapshot.hasOpenPage'), false);
    await read('openEditSiteModal(appState.sites[0]);true');
    assert.equal(await read("document.getElementById('siteFormSubmitText').textContent"), '保存更改');
    assert.equal(await read("document.querySelector('#addSiteForm .form-save-status').dataset.state"), 'clean');
    await click('#addSiteForm [data-close-modal]'); await wait("!document.getElementById('addSiteModal').classList.contains('is-open')");

    await read("window.QiyeCustomerShortcuts.show({add:true});true");
    await fill('customerShortcutName', '客户表单测试'); await fill('customerShortcutUrl', 'http://127.0.0.1:4174/?appPage=credentials&customerId=551');
    await actionVisible('#saveCustomerShortcut');
    await read("document.querySelector('.customer-shortcut-scroll').scrollTop=0;true");
    await actionVisible('#saveCustomerShortcut'); await shot('customer-fixed-actions-narrow');
    await click('#saveCustomerShortcut'); await wait("document.querySelector('#customerShortcutActions .form-save-status').dataset.state==='error'");
    assert.equal(await main('globalThis.modalActionsProbe.customerCalls'), 1);
    assert.equal(await read("document.getElementById('customerShortcutName').value"), '客户表单测试');
    assert.match(await read("document.getElementById('customerShortcutStatus').textContent"), /空间不足/);
    await wait("document.querySelector('#customerShortcutsModal .form-draft-notice').textContent.includes('已加密')");
    await main('globalThis.modalActionsProbe.failDraft=true;true');
    await click('#saveCustomerShortcut');
    await wait("document.getElementById('customerShortcutStatus').textContent.includes('客户入口已保存，旧草稿未清理')");
    assert.equal(await main('globalThis.modalActionsProbe.customerCalls'), 2);
    assert.equal((await read("window.siteNest.listCustomerShortcuts('客户表单测试')")).length, 1);
    assert.equal(await read("window.QiyeFormActions.get(document.getElementById('customerShortcutForm')).isDirty"), false);
    await shot('record-saved-draft-cleanup-failed');
    await click('[data-toast-key="saved-form-draft:customerShortcutsModal"] .toast-action');
    await wait("!document.querySelector('[data-toast-key=\"saved-form-draft:customerShortcutsModal\"]')");
    assert.equal(await main('globalThis.modalActionsProbe.customerCalls'), 2, 'Draft cleanup does not resubmit a saved customer');
    assert.equal(await read("window.siteNest.getFormDraft({kind:'customer',workspaceId:'personal',id:''}).then(r=>r.data===null)"), true);
    assert.equal(await read("document.getElementById('customerShortcutStatus').textContent"), '客户入口已保存，旧草稿已清理。');
    const customer = (await read("window.siteNest.listCustomerShortcuts('客户表单测试')"))[0];
    await click(`[data-customer-shortcut-aliases="${customer.id}"]`);
    await fill('customerAliasesInput', Array.from({ length: 11 }, (_, i) => `别名${i}`).join('\n'));
    await click('#saveCustomerAliases'); await wait("document.querySelector('#customerAliasesForm .form-save-status').dataset.state==='error'");
    assert.equal(await read("document.getElementById('customerAliasesInput').value.split('\\n').length"), 11);
    await fill('customerAliasesInput', '表单测试别名'); await click('#saveCustomerAliases');
    await wait("!document.getElementById('customerAliasesModal').classList.contains('is-open')");
    await click(`[data-customer-shortcut-aliases="${customer.id}"]`);
    assert.equal(await read("document.querySelector('#customerAliasesForm .form-save-status').dataset.state"), 'clean');
    assert.equal(await read("document.getElementById('saveCustomerAliases').textContent"), '保存别名');
    assert.equal(await read('document.documentElement.scrollWidth<=innerWidth'), true);
    await shot('alias-reopened-clean');
    await fs.writeFile(path.join(artifacts, 'result.json'), JSON.stringify({ passed: true, version: require('../../package.json').version, executable }, null, 2));
    await main("setImmediate(()=>process.mainModule.require('electron').app.quit());true");
    inspector.close(); inspector = null; await Promise.race([exit, pause(8000)]); assert.equal(exited, true);
  } catch (error) {
    if (cdp) try { const result = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, 'failure.png'), Buffer.from(result.data, 'base64')); } catch { /* Preserve the original failure. */ }
    throw error;
  } finally {
    clearTimeout(timer); cdp?.close(); inspector?.close(); if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, 'electron.log'), log);
  }
});
