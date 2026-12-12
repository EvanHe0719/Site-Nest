const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { connectCdp } = require('../fixtures/site-library-bulk-probe.cjs');
const { createInitialState } = require('../../electron/state-model.cjs');
const root = path.resolve(__dirname, '../..'), pause = ms => new Promise(resolve => setTimeout(resolve, ms)), literal = JSON.stringify;

test('old file management requires a fresh preview and explicit confirmation, preserves failures and protects retained files', { timeout: 90000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-cleanup-ui-'));
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), JSON.stringify(createInitialState({ defaultSites: [] })));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--inspect=127.0.0.1:0', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', QIYE_CAPTURE_WIDTH: '1060', QIYE_CAPTURE_HEIGHT: '860' },
  });
  let log = '', exited = false, spawnError, cdp, inspector;
  child.stdout.on('data', data => { log += data; }); child.stderr.on('data', data => { log += data; }); child.once('error', error => { spawnError = error; });
  const exit = new Promise(resolve => child.once('exit', () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 80000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, 'release-cleanup-ui.log'), log);
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-cleanup-ui-'));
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
  const wait = async (expression, onMain = false) => { for (let i = 0; i < 180; i++) { if (await (onMain ? main(expression) : read(expression))) return; await pause(40); } throw new Error('Timed out: ' + expression); };
  const click = async selector => {
    const point = await read(`(()=>{const e=document.querySelector(${literal(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`); assert.ok(point, selector);
    for (const type of ['mousePressed', 'mouseReleased']) await cdp.call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 }); await pause(60);
  };
  const key = async key => { for (const type of ['keyDown', 'keyUp']) await cdp.call('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: { Escape: 27, Enter: 13, Tab: 9, Space: 32 }[key], text: type === 'keyDown' && key === 'Enter' ? '\r' : undefined }); await pause(40); };
  const capture = async name => { const result = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, `release-cleanup-${name}.png`), Buffer.from(result.data, 'base64')); };
  const selector = key => `[data-cleanup="${key}"]`;
  try {
    await wait("typeof appInitialization!=='undefined'"); await read('appInitialization.then(()=>true)');
    const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile));
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    // Replace all cleanup IPC handlers in this isolated process before invoking
    // any control. Every path is a string fixture; no directories are deleted.
    await main(`(()=>{
      const ipc=process.mainModule.require('electron').ipcMain;
      const base=process.mainModule.require('node:path').join(${literal(profile)},'simulated-project');
      globalThis.__cleanup={scans:0,previews:[],cleanups:[],scanMode:'hold',previewMode:'pass',cleanupMode:'partial',items:[],preview:null};
      const item=(id,kind,name,protectedValue=false,reason='')=>({id,kind,name,path:base+'\\\\'+(kind==='release'?'release':'artifacts')+'\\\\'+name,bytes:1024*1024,fileCount:3,protected:protectedValue,reason});
      __cleanup.items=[item('current','release','0.5.50',true,'当前运行版本'),item('fallback','release','0.5.49',true,'保留一个可回退版本'),item('old','release','0.5.48'),...Array.from({length:15},(_,i)=>item('art-'+i,'artifacts','release-0.5.'+(20+i)))];
      __cleanup.items[4].name='<img src=x onerror="window.cleanupInjected=true">';
      for(const channel of ['system:scan-old-files','system:preview-old-files','system:cleanup-old-files']) { if(!ipc._invokeHandlers.has(channel))throw Error('Missing '+channel);ipc.removeHandler(channel); }
      ipc.handle('system:scan-old-files',async()=>{__cleanup.scans++;while(__cleanup.scanMode==='hold')await new Promise(r=>setTimeout(r,20));if(__cleanup.scanMode==='fail')throw Error('检查未完成，请稍后重试。');if(__cleanup.scanMode==='unavailable')return {available:false,reason:'当前目录无法识别正式版本，请从目录版启动后重试。'};return {available:true,items:__cleanup.items,totalBytes:__cleanup.items.length*1024*1024,warnings:[]};});
      ipc.handle('system:preview-old-files',async(event,input)=>{__cleanup.previews.push(input);while(__cleanup.previewMode==='hold')await new Promise(r=>setTimeout(r,20));const items=__cleanup.items.filter(item=>input.ids.includes(item.id)&&!item.protected);__cleanup.preview={token:'fixture-'+__cleanup.previews.length,items,totalBytes:items.length*1024*1024,totalFiles:items.length*3,expiresAt:new Date(Date.now()+(__cleanup.previewMode==='expired'?-1000:120000)).toISOString()};return __cleanup.preview;});
      ipc.handle('system:cleanup-old-files',async(event,input)=>{__cleanup.cleanups.push(input);while(__cleanup.cleanupMode==='hold')await new Promise(r=>setTimeout(r,20));if(__cleanup.cleanupMode==='throw')throw Error('目录已变化，请重新检查并预览。');const chosen=__cleanup.preview.items,deleted=__cleanup.cleanupMode==='partial'?chosen.slice(0,1):chosen,failed=__cleanup.cleanupMode==='partial'?chosen.slice(1).map(item=>({...item,error:'文件可能被占用，请关闭相关程序后重试。'})):[];__cleanup.items=__cleanup.items.filter(item=>!deleted.some(done=>done.id===item.id));return {ok:!failed.length,deleted,failed,totalBytes:deleted.length*1024*1024};});
      return true;
    })()`);
    await read("navigateTo('settings?section=about&panel=runtime-location');true");
    await wait("document.querySelector('[data-cleanup=scan]')?.checkVisibility()");
    assert.equal(await main('__cleanup.scans'), 0, 'opening settings must not scan automatically');
    assert.equal(await read("document.querySelector('[data-cleanup=results]').hidden"), true);
    await click(selector('scan')); await wait('__cleanup.scans===1', true);
    assert.equal(await read("document.querySelector('[data-cleanup=scan]').disabled"), true);
    await read("document.querySelector('[data-cleanup=scan]').click();true"); assert.equal(await main('__cleanup.scans'), 1);
    await main("__cleanup.scanMode='fail';true");
    await wait("document.querySelector('[data-cleanup=status]').dataset.kind==='error'&&!document.querySelector('[data-cleanup=scan]').disabled");
    await main("__cleanup.scanMode='pass';true"); await click(selector('scan'));
    await wait("document.querySelectorAll('[data-cleanup-select]').length===18");
    assert.equal(await read("document.querySelectorAll('[data-cleanup-select]:checked').length"), 0, 'scan must never preselect files');
    assert.equal(await read("[...document.querySelectorAll('[data-protected=true]')].every(e=>e.disabled&&!e.checked)"), true);
    assert.equal(await read("document.querySelectorAll('#releaseCleanupPanel img').length"), 0, 'filesystem names must be rendered as text');
    assert.equal(await read('Boolean(window.cleanupInjected)'), false);
    await click('[data-cleanup-select="old"]'); await click('[data-cleanup-select="art-0"]');
    assert.equal(await read("document.querySelectorAll('[data-cleanup-select]:checked').length"), 2);
    assert.equal(await main('__cleanup.cleanups.length'), 0);
    await capture('choices');
    await main("__cleanup.previewMode='hold';true"); await click(selector('preview'));
    await wait('__cleanup.previews.length===1', true);
    assert.equal(await read("document.querySelector('[data-cleanup=preview]').disabled"), true);
    await read("document.querySelector('[data-cleanup=preview]').click();true"); assert.equal(await main('__cleanup.previews.length'), 1);
    await main("__cleanup.previewMode='pass';true"); await wait("!document.querySelector('[data-cleanup=confirmation]').hidden&&!document.querySelector('[data-cleanup=confirm]').disabled");
    assert.deepEqual(await main('__cleanup.previews[0].ids'), ['old', 'art-0']);
    assert.equal(await read('document.activeElement.id'), 'releaseCleanupPreviewTitle');
    const expectedPaths = await main('__cleanup.preview.items.map(item=>item.path)');
    assert.deepEqual(await read("[...document.querySelectorAll('[data-cleanup=previewList] code')].map(e=>e.textContent)"), expectedPaths);
    assert.equal(await main('__cleanup.cleanups.length'), 0, 'preview must not clean');
    await key('Escape'); assert.equal(await read("document.querySelector('[data-cleanup=confirmation]').hidden"), true);
    assert.equal(await read("document.querySelectorAll('[data-cleanup-select]:checked').length"), 2);
    assert.equal(await read("document.activeElement.dataset.cleanup"), 'preview');
    await click(selector('preview')); await wait("!document.querySelector('[data-cleanup=confirmation]').hidden");
    await click(selector('scan')); await wait('__cleanup.scans===3', true);
    await wait("!document.querySelector('[data-cleanup=scan]').disabled");
    assert.equal(await read("document.querySelector('[data-cleanup=confirmation]').hidden"), true, 'rescan invalidates old confirmation');
    assert.equal(await read("document.querySelectorAll('[data-cleanup-select]:checked').length"), 2);
    await read("document.querySelector('[data-cleanup=confirm]').click();true"); assert.equal(await main('__cleanup.cleanups.length'), 0);
    await click(selector('preview')); await wait("!document.querySelector('[data-cleanup=confirm]').disabled");
    await main("process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()).setSize(940,820);true"); await pause(200);
    await read("document.querySelector('[data-cleanup=confirmation]').scrollIntoView({block:'center',behavior:'instant'});true");
    assert.equal(await read("document.documentElement.scrollWidth<=innerWidth"), true, 'narrow cleanup must not cause page overflow');
    assert.equal(await read("(()=>{const list=document.querySelector('[data-cleanup=previewList]').getBoundingClientRect(),button=document.querySelector('[data-cleanup=confirm]').getBoundingClientRect();return button.top>=list.bottom&&button.bottom<=innerHeight;})()"), true, 'confirmation remains outside the scroll list and visible');
    await capture('preview-narrow');
    await main("__cleanup.cleanupMode='hold';true"); await click(selector('confirm')); await wait('__cleanup.cleanups.length===1', true);
    assert.equal(await read("document.querySelector('[data-cleanup=confirm]').disabled&&document.querySelector('[data-cleanup=scan]').disabled&&document.querySelector('[data-cleanup=cancel]').disabled"), true);
    await read("document.querySelector('[data-cleanup=confirm]').click();true"); assert.equal(await main('__cleanup.cleanups.length'), 1);
    assert.deepEqual(await main('__cleanup.cleanups[0]'), { token: 'fixture-3' });
    await main("__cleanup.cleanupMode='partial';true"); await wait("!document.querySelector('[data-cleanup=outcome]').hidden&&!document.querySelector('[data-cleanup=preview]').disabled");
    assert.equal(await read("Boolean(document.querySelector('[data-cleanup-select=old]'))"), false);
    assert.equal(await read("document.querySelector('[data-cleanup-select=art-0]').checked"), true);
    assert.equal(await read("document.querySelector('[data-cleanup=outcome]').textContent.includes('文件可能被占用')"), true);
    assert.equal(await read("document.querySelectorAll('[data-protected=true]').length"), 2);
    await read("document.querySelector('[data-cleanup=outcome]').scrollIntoView({block:'center',behavior:'instant'});true"); await capture('partial-failure');
    await main("__cleanup.cleanupMode='throw';true"); await click(selector('preview')); await wait("!document.querySelector('[data-cleanup=confirm]').disabled"); await click(selector('confirm'));
    await wait("document.querySelector('[data-cleanup=status]').dataset.kind==='error'&&!document.querySelector('[data-cleanup=preview]').disabled");
    assert.equal(await read("document.querySelector('[data-cleanup=status]').textContent"), '目录已变化，请重新检查并预览。');
    assert.equal(await read("document.querySelector('[data-cleanup-select=art-0]').checked"), true);
    assert.equal(await read("document.querySelector('[data-cleanup=confirmation]').hidden"), true);
    await main("__cleanup.previewMode='expired';true"); await click(selector('preview')); await wait("document.querySelector('[data-cleanup=expiry]').textContent.includes('已过期')");
    assert.equal(await read("document.querySelector('[data-cleanup=confirm]').disabled"), true);
    await read("document.querySelector('[data-cleanup=confirm]').click();true"); assert.equal(await main('__cleanup.cleanups.length'), 2);
    await click(selector('cancel')); await main("__cleanup.previewMode='pass';__cleanup.cleanupMode='pass';true");
    await click(selector('preview')); await wait("!document.querySelector('[data-cleanup=confirm]').disabled");
    await read("document.querySelector('[data-cleanup=confirm]').focus();true"); await key('Enter');
    await wait("document.querySelector('[data-cleanup=status]').textContent==='清理已完成，可以在回收站查看已处理目录。'");
    assert.equal(await read("document.querySelectorAll('[data-cleanup-select]:checked').length"), 0);
    assert.equal(await main('__cleanup.cleanups.length'), 3);
    await main("__cleanup.scanMode='unavailable';true"); await click(selector('scan'));
    await wait("document.querySelector('[data-cleanup=status]').textContent.includes('当前目录无法识别')");
    assert.equal(await read("document.querySelector('[data-cleanup=results]').hidden"), true);
    assert.equal(await read("document.querySelector('[data-cleanup=preview]').disabled"), true);
    await fs.writeFile(path.join(artifacts, 'release-cleanup-ui-result.json'), JSON.stringify({ passed: true, version: require('../../package.json').version, identity, isolated: true, realCleanup: false, checks: ['no automatic scan or selection', 'scan error recovery', 'protected rows', 'escaped filesystem names', 'explicit preview and confirmation', 'rescan invalidates preview', 'duplicate prevention', 'partial failure retains selection', 'expired preview cannot clean', 'keyboard confirmation', 'narrow layout', 'unavailable installation'] }, null, 2));
    await main("setImmediate(()=>process.mainModule.require('electron').app.quit());true"); inspector.close(); inspector = null;
    await Promise.race([exit, pause(7000)]); assert.equal(exited, true);
  } catch (error) { if (cdp) try { await capture('failure'); } catch {} throw error; }
});
