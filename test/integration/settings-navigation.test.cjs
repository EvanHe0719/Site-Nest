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

test('settings navigation preserves rejected destinations and stops navigation before browser or modal effects', { timeout: 90000 }, async t => {
  const temp = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temp, 'qiye-settings-navigation-'));
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), JSON.stringify(createInitialState({ defaultSites: [] })));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--inspect=127.0.0.1:0', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', QIYE_CAPTURE_WIDTH: '1100', QIYE_CAPTURE_HEIGHT: '850' },
  });
  let log = '', exited = false, spawnError, cdp, inspector;
  child.stdout.on('data', data => { log += data; }); child.stderr.on('data', data => { log += data; });
  child.once('error', error => { spawnError = error; });
  const exit = new Promise(resolve => child.once('exit', () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 80000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, 'settings-navigation.log'), log);
    assert.equal(path.dirname(path.resolve(profile)), temp);
    assert.ok(path.basename(profile).startsWith('qiye-settings-navigation-'));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  let target, mainURL;
  for (let i = 0; i < 220; i++) {
    if (spawnError) throw spawnError;
    assert.equal(exited, false, log);
    const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
    mainURL = log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
    if (ws && mainURL) {
      const pages = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json();
      target = pages.find(page => /renderer[\\/]index\.html/.test(page.url));
      if (target) break;
    }
    await pause(80);
  }
  assert.ok(target && mainURL, log);
  cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
  const evaluate = async (connection, expression) => {
    const result = await connection.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
    return result.result?.value;
  };
  const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
  const wait = async (expression, connection = read) => {
    for (let i = 0; i < 200; i++) { if (await connection(expression)) return; await pause(40); }
    throw new Error('Timed out: ' + expression);
  };
  const capture = async name => {
    const shot = await cdp.call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(artifacts, `settings-navigation-${name}.png`), Buffer.from(shot.data, 'base64'));
  };
  try {
    await cdp.call('Page.bringToFront');
    await wait("typeof appInitialization!=='undefined'"); await read('appInitialization.then(()=>true)');
    const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath})");
    assert.equal(await fs.realpath(identity.profile), profile);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    await main(`(()=>{
      const ipc=process.mainModule.require('electron').ipcMain;
      globalThis.__nav={hold:false,saves:0,opens:0};
      const save=ipc._invokeHandlers.get('settings:update-ui');
      ipc.removeHandler('settings:update-ui');ipc.handle('settings:update-ui',async(event,payload)=>{
        if(payload.companion){__nav.saves++;while(__nav.hold)await new Promise(r=>setTimeout(r,20));}
        return save(event,payload);
      });
      for(const channel of ['browser:show','browser:open-input']){
        ipc.removeHandler(channel);ipc.handle(channel,()=>{__nav.opens++;throw Error('隔离测试阻止真实网页打开');});
      }
      return true;
    })()`);
    await read(`navigateTo('settings?section=notifications&panel=companion');
      window.__navConfirm={answer:false,calls:[]};window.confirm=message=>{__navConfirm.calls.push(message);return __navConfirm.answer;};
      dom.companionWeatherCity.value='导航中保留的城市';dom.companionWeatherCity.dispatchEvent(new Event('input',{bubbles:true}));true`);
    const originalHash = await read('location.hash');
    assert.equal(await read("settingsFormActions.get('companion').isDirty"), true);

    await cdp.call('Emulation.setDeviceMetricsOverride', { width: 900, height: 640, deviceScaleFactor: 1, mobile: false });
    await read("dom.settingsSectionSelect.value='about';dom.settingsSectionSelect.dispatchEvent(new Event('change',{bubbles:true}));true");
    assert.deepEqual(await read('({section:activeSettingsSection,selected:dom.settingsSectionSelect.value,hash:location.hash})'), { section: 'notifications', selected: 'notifications', hash: originalHash });
    await read("dom.settingsSearchInput.value='DeepSeek';renderSettingsSearchResults();dom.settingsSearchResults.querySelector('button').click();true");
    assert.equal(await read('dom.settingsSearchInput.value'), 'DeepSeek');
    assert.equal(await read('dom.settingsSearchResults.hidden'), false);
    assert.equal(await read('location.hash'), originalHash);
    await read("history.pushState({},'', '#settings?section=about');dispatchEvent(new PopStateEvent('popstate'));true");
    assert.equal(await read('location.hash'), originalHash, 'rejected Back/Forward destination must restore the displayed location');
    assert.equal(await read("navigateTo('sites')"), false);
    assert.equal(await read('currentRoute'), 'settings');
    assert.equal(await read('dom.companionWeatherCity.value'), '导航中保留的城市');
    const workspace = await read('activeWorkspaceId()');
    await read("openSite({id:'navigation-fixture',url:'http://127.0.0.1:1/',workspaceId:'work',name:'隔离页面'}).then(()=>true)");
    assert.equal(await read('activeWorkspaceId()'), workspace, 'reject before switching a site workspace');
    assert.equal(await main('__nav.opens'), 0);
    await read("showSite({id:'navigation-fixture',url:'http://127.0.0.1:1/',name:'隔离页面'}).then(()=>true)");
    await read("showSession({tabId:'navigation-fixture',workspaceId:'work',url:'http://127.0.0.1:1/'}).then(()=>true)");
    await read("openGeneralInput('http://127.0.0.1:1/').then(()=>true)");
    await read("executeShortcutAction('task.quick-create').then(()=>true)");
    assert.equal(await read('document.querySelectorAll(".modal-backdrop.is-open").length'), 0, 'rejected quick-create must not open a modal anyway');
    assert.equal(await main('__nav.opens'), 0);
    assert.equal(await read('currentRoute'), 'settings');
    await capture('rejected-narrow');

    const confirmations = await read('__navConfirm.calls.length');
    await read("switchWorkspace(activeWorkspaceId()==='work'?'personal':'work').then(()=>true)");
    assert.equal(await read('currentRoute'), 'settings', 'changing workspace keeps global settings visible');
    assert.equal(await read('__navConfirm.calls.length'), confirmations, 'same-page workspace changes do not need departure confirmation');
    assert.equal(await read('dom.companionWeatherCity.value'), '导航中保留的城市');

    await read("__navConfirm.answer=true;__navConfirm.calls=[];true");
    assert.equal(await read("navigateTo('settings?section=about')"), true);
    assert.equal(await read('__navConfirm.calls.length'), 1, 'one navigation requires one confirmation');
    assert.match(await read('__navConfirm.calls[0]'), /本次运行|退出栖页/);
    await read("navigateTo('settings?section=notifications&panel=companion');true");
    assert.equal(await read('dom.companionWeatherCity.value'), '导航中保留的城市', 'confirmed departure retains in-session edits');
    await read("__navConfirm.calls=[];true");
    await main('__nav.hold=true;true');
    await read('dom.saveCompanionSettings.click();true');
    await wait('__nav.saves===1', main);
    assert.equal(await read("navigateTo('sites')"), false);
    assert.equal(await read("showSettingsSection('about')"), false);
    assert.equal(await read('__navConfirm.calls.length'), 0, 'saving blocks departure without a discard confirmation');
    await pause(120);
    assert.equal(await read('currentRoute'), 'settings');
    assert.equal(await read('activeSettingsSection'), 'notifications');
    assert.equal(await read("document.activeElement===settingsFormActions.get('companion').status"), true);
    assert.equal(await read("(()=>{const r=settingsFormActions.get('companion').actions.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;})()"), true, 'busy navigation reveals pinned save feedback');
    await capture('saving-narrow');
    await main('__nav.hold=false;true');
    await wait("settingsFormActions.get('companion').status.dataset.state==='saved'");
    assert.equal(await read("navigateTo('sites')"), true);
    assert.equal(await read('__navConfirm.calls.length'), 0, 'saved form leaves without confirmation');

    await read("navigateTo('settings?section=notifications&panel=companion');dom.companionWeatherCity.value='继续打开测试';dom.companionWeatherCity.dispatchEvent(new Event('input',{bubbles:true}));__navConfirm.calls=[];true");
    await read("openSite({id:'navigation-fixture',url:'http://127.0.0.1:1/',workspaceId:activeWorkspaceId(),name:'隔离页面'}).then(()=>true)");
    assert.equal(await read('__navConfirm.calls.length'), 1, 'openSite and showSite must share the same confirmation');
    assert.equal(await main('__nav.opens'), 1);
    assert.match(await read('currentRoute'), /^site:/);
    await read("navigateTo('settings?section=shortcuts&panel=shortcuts');true");
    await wait('shortcutSnapshot.bindings.length>0');
    await read("beginShortcutCapture(shortcutSnapshot.bindings[0].actionId);__navConfirm.calls=[];__navConfirm.answer=false;true");
    assert.equal(await read("navigateTo('sites')"), false);
    assert.ok(await read('shortcutCaptureActionId'), 'declining to leave keeps capture active');
    await read('__navConfirm.answer=true;true');
    assert.equal(await read("navigateTo('sites')"), true);
    assert.equal(await read('shortcutCaptureActionId'), '', 'confirmed departure must not capture unrelated keys on the next page');
    assert.equal(await read("settingsFormActions.get('shortcuts').isDirty"), false);
    assert.match(await read('__navConfirm.calls[1]'), /停止按键录入/);
    await main("setTimeout(()=>process.mainModule.require('electron').app.quit(),10);true");
    inspector.close(); inspector = null;
    await Promise.race([exit, pause(5000)]);
    assert.equal(exited, true);
  } catch (error) {
    if (cdp) await capture('failure').catch(() => {});
    throw error;
  }
});
