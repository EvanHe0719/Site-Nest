const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { connectCdp } = require('../fixtures/site-library-bulk-probe.cjs');
const { createInitialState } = require('../../electron/state-model.cjs');
const { parseUserScript, upsertUserScript } = require('../../electron/userscripts/index.cjs');
const root = path.resolve(__dirname, '../..');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const json = JSON.stringify;

test('IME candidate keys preserve address, work search and script dialogs while ordinary keys still act', { timeout: 90000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-input-method-'));
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url); res.setHeader('content-type', 'text/html;charset=utf-8');
    res.end('<!doctype html><title>输入法隔离网页</title><p>仅本机测试页面。</p>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let state = createInitialState({ defaultSites: [] });
  const source = `// ==UserScript==\n// @name 中文输入隔离脚本\n// @namespace fixture.input\n// @version 1.0.0\n// @match ${base}/*\n// @grant none\n// ==/UserScript==\nvoid 0;`;
  state = upsertUserScript(state, parseUserScript(source, { id: 'ime-script', sourceType: 'pasted', enabled: false })).state;
  const now = new Date().toISOString();
  state.sites = [{ id: 'ime-site', name: '输入法隔离站点', url: `${base}/initial`, workspaceId: 'personal', order: 0,
    browserProfileId: 'default', siteKind: 'normal', openMode: 'internal', source: 'custom', color: '#278876', createdAt: now, updatedAt: now }];
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), json(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  const child = spawn(process.env.QIYE_TEST_PACKAGED_EXE || require('electron'), [
    ...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--disable-features=CalculateNativeWinOcclusion',
  ], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: {
    ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true',
    QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', QIYE_CAPTURE_WIDTH: '1320', QIYE_CAPTURE_HEIGHT: '840',
  } });
  let log = '', cdp, exited = false, spawnError;
  child.stdout.on('data', data => log += data); child.stderr.on('data', data => log += data);
  child.once('error', error => { spawnError = error; });
  const exit = new Promise(resolve => child.once('exit', () => { exited = true; resolve(); }));
  const timer = setTimeout(() => child.kill(), 80000);
  try {
    let target;
    for (let i = 0; i < 220; i++) {
      if (spawnError) throw spawnError;
      assert.equal(exited, false, log);
      const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      if (ws) {
        try { target = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`, { signal: AbortSignal.timeout(1000) })).json()).find(t => /renderer[\\/]index\.html/.test(t.url)); } catch { /* app startup */ }
        if (target) break;
      }
      await pause(80);
    }
    assert.ok(target, log); cdp = await connectCdp(target.webSocketDebuggerUrl);
    const read = async expression => { const r = await cdp.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result?.value; };
    const wait = async expression => { for (let i = 0; i < 180; i++) { if (await read(expression)) return; await pause(40); } throw Error(`Timed out: ${expression}`); };
    const key = async (name, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await cdp.call('Input.dispatchKeyEvent', { type, key: name, code: name, modifiers, text: type === 'keyDown' && name === 'Enter' ? '\r' : undefined, windowsVirtualKeyCode: { Tab: 9, Enter: 13, Escape: 27 }[name] }); await pause(50); };
    const click = async selector => {
      let point, lastBlocker;
      for (let i = 0; i < 180; i++) {
        const target = await read(`(()=>{const e=document.querySelector(${json(selector)});if(!e||e.disabled||!e.checkVisibility())return{blocker:!e?'missing':e.disabled?'disabled':'hidden'};e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),point={x:r.x+r.width/2,y:r.y+r.height/2},hit=document.elementFromPoint(point.x,point.y);if(hit===e||e.contains(hit))return{point};return{blocker:hit?[hit.tagName,hit.id,hit.getAttribute('class')].filter(Boolean).join(' '):'outside-viewport'};})()`);
        if (target.point) { point = target.point; break; }
        if (target.blocker !== lastBlocker) {
          lastBlocker = target.blocker;
          console.log('input-method-click-wait', { selector, blocker: lastBlocker });
        }
        // Keep the pointer away from an intercepted target: hovering a toast
        // pauses its dismissal timer and would turn a brief overlap into a stall.
        await pause(40);
      }
      assert.ok(point, `Click blocked: ${selector} (${lastBlocker})`);
      for (const type of ['mousePressed', 'mouseReleased']) await cdp.call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 }); await pause(80);
    };
    const fill = (selector, value) => read(`(()=>{const e=document.querySelector(${json(selector)});e.focus();e.value=${json(value)};e.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
    const compose = (selector, type) => read(`document.querySelector(${json(selector)}).dispatchEvent(new CompositionEvent(${json(type)},{bubbles:true}));true`);
    // Synthetic IME events cover the renderer contract. This does not claim control
    // of the OS candidate window; ordinary actions below use real CDP keyboard input.
    const imeKey = (selector, name, fields = {}) => read(`document.querySelector(${json(selector)}).dispatchEvent(new KeyboardEvent('keydown',{key:${json(name)},bubbles:true,cancelable:true,...${json(fields)}}));true`);
    const exerciseIme = async (selector, name, check, fields = {}) => {
      await imeKey(selector, name, { ...fields, isComposing: true }); await check();
      await imeKey(selector, name, { ...fields, keyCode: 229 }); await check();
      await compose(selector, 'compositionstart');
      await imeKey(selector, name, fields); await check();
      await compose(selector, 'compositionend');
    };
    await wait("typeof appInitialization!=='undefined'"); await read('appInitialization.then(()=>true)'); await cdp.call('Page.bringToFront');
    assert.equal(await read("typeof window.QiyeInputGuard.isComposing"), 'function');
    await click('[data-library-site-id="ime-site"] .site-card-open');
    await wait(`browserSnapshot.url===${json(base + '/initial')}&&!browserSnapshot.loading`);
    await fill('#addressInput', `${base}/confirmed`);
    await exerciseIme('#addressInput', 'Enter', async () => {
      assert.equal(await read('browserSnapshot.url'), `${base}/initial`);
      assert.equal(await read('document.activeElement.id'), 'addressInput');
      assert.equal(requests.includes('/confirmed'), false);
    });
    await key('Enter'); await wait(`browserSnapshot.url===${json(base + '/confirmed')}&&!browserSnapshot.loading`);
    assert.ok(requests.includes('/confirmed'));

    await read("switchWorkspace('work');navigateTo('home');true");
    await wait("dom.workGlobalSearch.checkVisibility()"); await fill('#workGlobalSearch', '中文候选');
    await exerciseIme('#workGlobalSearch', 'Enter', async () => assert.equal(await read('globalSearchOpen'), false));
    await key('Enter'); await wait('globalSearchOpen'); await key('Escape');
    await wait('!globalSearchOpen');

    await read("navigateTo('automations');selectAutomationTab('scripts');true");
    await wait("Boolean(document.querySelector('[data-edit-user-script=ime-script]'))");
    await fill('#userScriptLibrarySearch', '中文输入');
    await exerciseIme('#userScriptLibrarySearch', 'Escape', async () => assert.equal(await read("document.getElementById('userScriptLibrarySearch').value"), '中文输入'));
    await key('Escape'); assert.equal(await read("document.getElementById('userScriptLibrarySearch').value"), '');

    await click('[data-edit-user-script="ime-script"]');
    await wait("document.getElementById('userScriptEditorModal').getAttribute('aria-busy')==='false'&&!document.getElementById('userScriptEditorSource').disabled");
    await read("document.getElementById('userScriptEditorSource').focus();true");
    const editorOpen = async () => assert.equal(await read("document.getElementById('userScriptEditorModal').classList.contains('is-open')"), true);
    await exerciseIme('#userScriptEditorSource', 'Escape', editorOpen);
    await exerciseIme('#userScriptEditorSource', 'Enter', async () => {
      await editorOpen(); assert.equal(await read("document.getElementById('userScriptReviewModal').classList.contains('is-open')"), false);
    }, { ctrlKey: true });
    await read("document.getElementById('userScriptEditorSource').setSelectionRange(0,0);true");
    await key('Tab'); assert.equal(await read("document.getElementById('userScriptEditorSource').value"), `  ${source}`);
    await key('Tab', 8); assert.equal(await read("document.getElementById('userScriptEditorSource').value"), source);
    await key('Escape'); await wait("!document.getElementById('userScriptEditorModal').classList.contains('is-open')");
    assert.equal(await read('document.activeElement.dataset.editUserScript'), 'ime-script');

    await click('[data-script-settings="ime-script"]');
    await wait("document.getElementById('userScriptSettingsModal').getAttribute('aria-busy')==='false'&&Boolean(document.getElementById('userScriptScopeWorkspace-personal'))");
    await read("document.getElementById('userScriptBlockedHosts').focus();true");
    await exerciseIme('#userScriptBlockedHosts', 'Escape', async () => assert.equal(await read("document.getElementById('userScriptSettingsModal').classList.contains('is-open')"), true));
    const image = await cdp.call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(artifacts, 'input-method-settings.png'), Buffer.from(image.data, 'base64'));
    await key('Escape'); await wait("!document.getElementById('userScriptSettingsModal').classList.contains('is-open')");
    assert.equal(await read('document.activeElement.dataset.scriptSettings'), 'ime-script');
    await fs.writeFile(path.join(artifacts, 'input-method-result.json'), json({ version: require('../../package.json').version, isolatedProfile: true,
      syntheticImeFlagsAndLifecycle: true, ordinaryAddressAndSearchEnter: true, ordinaryEditorIndentAndEscape: true, ordinaryLibraryAndSettingsEscape: true }));
  } catch (error) {
    if (cdp) try { const shot = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, 'input-method-failure.png'), Buffer.from(shot.data, 'base64')); } catch {}
    throw error;
  } finally {
    clearTimeout(timer); cdp?.close(); if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, 'input-method.log'), log);
    await new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-input-method-')); assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
