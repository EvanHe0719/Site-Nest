const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { connectCdp } = require('../fixtures/site-library-bulk-probe.cjs');
const { createInitialState } = require('../../electron/state-model.cjs');
const root = path.resolve(__dirname, '../..'), pause = ms => new Promise(resolve => setTimeout(resolve, ms)), json = JSON.stringify;

test('settings saves retain failed input, block duplicates and expose pinned actions without overwriting edits', { timeout: 100000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-settings-actions-'));
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), JSON.stringify(createInitialState({ defaultSites: [] })));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--inspect=127.0.0.1:0', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', QIYE_CAPTURE_WIDTH: '1100', QIYE_CAPTURE_HEIGHT: '850' },
  });
  let log = '', exited = false, spawnError, cdp, inspector;
  child.stdout.on('data', data => { log += data; }); child.stderr.on('data', data => { log += data; }); child.once('error', error => { spawnError = error; });
  const exit = new Promise(resolve => child.once('exit', () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 90000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, 'settings-form-actions.log'), log);
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-settings-actions-'));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  let target, mainURL;
  for (let i = 0; i < 220; i++) {
    if (spawnError) throw spawnError; assert.equal(exited, false, log);
    const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1]; mainURL = log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
    if (ws && mainURL) { const pages = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json(); target = pages.find(page => /renderer[\\/]index\.html/.test(page.url)); if (target) break; }
    await pause(80);
  }
  assert.ok(target && mainURL, log); cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
  const evaluate = async (connection, expression) => { const result = await connection.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value; };
  const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
  const wait = async (expression, onMain = false) => { for (let i = 0; i < 200; i++) { if (await (onMain ? main(expression) : read(expression))) return; await pause(40); } throw new Error('Timed out: ' + expression); };
  const click = async selector => {
    await read(`(()=>{const e=document.querySelector(${json(selector)});if(e)e.scrollIntoView({block:'center',behavior:'instant'});return true;})()`);
    await pause(100);
    const point = await read(`(()=>{const e=document.querySelector(${json(selector)});if(!e||e.disabled||!e.checkVisibility())return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(!e.contains(document.elementFromPoint(x,y)))return null;return {x,y};})()`); assert.ok(point, selector);
    for (const type of ['mousePressed', 'mouseReleased']) await cdp.call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 }); await pause(60);
  };
  const edit = async (selector, value) => { await click(selector); await read(`(()=>{const e=document.querySelector(${json(selector)});e.focus();e.select();})()`); await cdp.call('Input.insertText', { text: value }); };
  const capture = async name => { const result = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, `settings-actions-${name}.png`), Buffer.from(result.data, 'base64')); };
  const navigate = async route => { await read(`navigateTo(${json(route)});true`); await pause(160); };
  try {
    await wait("typeof appInitialization!=='undefined'"); await read('appInitialization.then(()=>true)');
    const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile));
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    await main(`(()=>{
      const ipc=process.mainModule.require('electron').ipcMain;
      globalThis.__forms={mode:'pass',calls:[],released:false};
      for(const channel of ['settings:update-ui','translation:configure','tasks:update-settings','shortcuts:update','shortcuts:reset']){
        const original=ipc._invokeHandlers.get(channel);if(!original)throw Error('Missing '+channel);
        ipc.removeHandler(channel);ipc.handle(channel,async(event,payload)=>{
          __forms.calls.push({channel,payload});
          while(__forms.mode==='hold')await new Promise(r=>setTimeout(r,20));
          if(__forms.mode==='fail')throw Error('ENOSPC C:\\private\\fixture API_KEY=not-a-real-key');
          return original(event,payload);
        });
      }return true;
    })()`);
    await navigate('settings?section=notifications&panel=companion');
    await edit('#companionWeatherCity', '测试城市甲');
    assert.equal(await read("settingsFormActions.get('companion').isDirty"), true);
    await read('renderAll();true'); assert.equal(await read('dom.companionWeatherCity.value'), '测试城市甲', 'background renderer must retain unsaved settings');
    await main("__forms.mode='hold';__forms.calls=[];true"); await click('#saveCompanionSettings');
    await wait('__forms.calls.some(c=>c.payload.companion)', true);
    assert.equal(await read("settingsFormActions.get('companion').status.dataset.state"), 'saving');
    assert.equal(await read('dom.companionWeatherCity.inert'), true);
    await read("dom.saveCompanionSettings.click();dom.saveCompanionSettings.dispatchEvent(new MouseEvent('click'));true");
    assert.equal(await main('__forms.calls.filter(c=>c.payload.companion).length'), 1);
    await main("__forms.mode='fail';true"); await wait("settingsFormActions.get('companion').status.dataset.state==='error'");
    assert.equal(await read('dom.companionWeatherCity.value'), '测试城市甲');
    assert.doesNotMatch(await read("settingsFormActions.get('companion').status.textContent"), /private|API_KEY/);
    await capture('save-error');
    await edit('#companionWeatherCity', '测试城市乙'); await main("__forms.mode='pass';true"); await click('#saveCompanionSettings');
    await wait("settingsFormActions.get('companion').status.dataset.state==='saved'");
    assert.equal(await main('__forms.calls.filter(c=>c.payload.companion).at(-1).payload.companion.weather.city'), '测试城市乙', 'retry must use current fields');
    await edit('#companionWeatherCity', '取消的修改');
    await read("window.__confirm=window.confirm;window.confirm=()=>true;true"); await click('#companionSettingsCard .form-discard-button');
    assert.equal(await read('dom.companionWeatherCity.value'), '测试城市乙');
    await read('window.confirm=window.__confirm;true');
    await cdp.call('Emulation.setDeviceMetricsOverride', { width: 900, height: 640, deviceScaleFactor: 1, mobile: false }); await pause(150);
    await read("dom.companionFocusSeconds.scrollIntoView({block:'start',behavior:'instant'});true");
    assert.equal(await read("(()=>{const r=settingsFormActions.get('companion').actions.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.width>0;})()"), true, 'long form save actions stay in viewport');
    assert.equal(await read('document.documentElement.scrollWidth<=innerWidth'), true);
    assert.equal(await read("(()=>{const h=document.querySelector('#settingsPage .content-header').getBoundingClientRect(),s=document.querySelector('#settingsPage .settings-scroll');return innerWidth===900&&h.top>=document.querySelector('.titlebar').getBoundingClientRect().bottom&&h.bottom<innerHeight&&s.scrollTop===0;})()"), true, 'scrolling long settings keeps the heading visible without scrolling the outer page');
    await capture('companion-narrow');
    await click('#companionSettingsCard .settings-card-toggle');
    assert.equal(await read("settingsFormActions.get('companion').actions.checkVisibility()"), false, 'collapsed cards cannot leave a floating action bar');
    await navigate('settings?section=translation&panel=translation');
    await edit('#translationModel', 'fixture-model'); await edit('#translationApiKey', 'fixture-only-not-a-real-key');
    await main("__forms.mode='fail';true"); await click('#translationConfigForm button[type=submit]');
    await wait("settingsFormActions.get('translation').status.dataset.state==='error'");
    assert.equal(await read('dom.translationApiKey.value'), 'fixture-only-not-a-real-key');
    await read('renderTranslationSettings();true'); assert.equal(await read('dom.translationModel.value'), 'fixture-model');
    await main("__forms.mode='pass';true"); await click('#translationConfigForm button[type=submit]');
    await wait("settingsFormActions.get('translation').status.dataset.state==='saved'");
    assert.equal(await read('dom.translationApiKey.value'), '', 'secret clears only after successful persistence');
    await navigate('settings?section=browsing&panel=memory');
    await read("dom.browserMemoryMode.value='performance';dom.browserMemoryMode.dispatchEvent(new Event('change',{bubbles:true}));renderBrowserMemorySettings({settings:{mode:'saver',inactiveMinutes:5},counts:{}});true");
    assert.equal(await read('dom.browserMemoryMode.value'), 'performance');
    await click('#saveBrowserMemorySettings'); await wait("settingsFormActions.get('memory').status.dataset.state==='saved'");
    await navigate('settings?section=notifications&panel=notifications');
    await click('#taskNotificationSound'); await main("__forms.mode='fail';true"); await click('#saveTaskSettingsButton');
    await wait("settingsFormActions.get('notifications').status.dataset.state==='error'");
    assert.equal(await read('dom.taskNotificationSound.checked'), false);
    await main("__forms.mode='pass';true"); await click('#saveTaskSettingsButton'); await wait("settingsFormActions.get('notifications').status.dataset.state==='saved'");
    await navigate('settings?section=connections&panel=zoho'); await wait('Boolean(dom.zohoConfigForm)');
    await edit('#zohoOrgId', '100001');
    await read('loadZohoConnectorStatus().then(()=>true)'); assert.equal(await read('dom.zohoOrgId.value'), '100001', 'background connector status cannot erase typed org ID');
    await click('#saveZohoConfig'); await wait("settingsFormActions.get('zoho').status.dataset.state==='saved'");
    await capture('zoho-saved');
    await navigate('settings?section=shortcuts&panel=shortcuts');
    await main("__forms.mode='fail';true");
    const shortcutId = await read("document.querySelector('.shortcut-row').dataset.shortcutActionId");
    await click('.shortcut-row .shortcut-enabled input');
    await wait("settingsFormActions.get('shortcuts').status.dataset.state==='error'");
    assert.equal(await read("pendingShortcutChange.actionId"), shortcutId);
    await main("__forms.mode='pass';true"); await click('#retryShortcutSave');
    await wait("settingsFormActions.get('shortcuts').status.dataset.state==='saved'");
    assert.equal(await main('__forms.calls.filter(c=>c.channel==="shortcuts:update").length'), 2, 'shortcut retry is manual and keeps the selected action');
    await fs.writeFile(path.join(artifacts, 'settings-form-actions-result.json'), JSON.stringify({ passed: true, version: require('../../package.json').version, identity, isolated: true, checks: ['failed input retention', 'duplicate prevention', 'current input retry', 'background refresh preserves draft', 'explicit cancel restores saved state', 'secret clears only after success', 'narrow pinned controls', 'collapse hides actions', 'notifications persistence', 'Zoho input retention'] }, null, 2));
    await main("setImmediate(()=>process.mainModule.require('electron').app.quit());true"); inspector.close(); inspector = null;
    await Promise.race([exit, pause(7000)]); assert.equal(exited, true);
  } catch (error) {
    if (cdp) try {
      await capture('failure');
      const diagnostics = await read("({activePanel:expandedSettingsPanel,forms:[...settingsFormActions].map(([name,c])=>({name,busy:c.isBusy,dirty:c.isDirty,state:c.status.dataset.state})),memoryButton:(()=>{const e=dom.saveBrowserMemorySettings,r=e.getBoundingClientRect();return {disabled:e.disabled,inert:e.inert,visible:e.checkVisibility(),rect:{x:r.x,y:r.y,width:r.width,height:r.height},hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id};})()})");
      diagnostics.callCounts = inspector ? await main("__forms.calls.reduce((r,c)=>(r[c.channel]=(r[c.channel]||0)+1,r),{})") : {};
      await fs.writeFile(path.join(artifacts, 'settings-form-actions-failure.json'), JSON.stringify(diagnostics, null, 2));
    } catch {}
    throw error;
  }
});
