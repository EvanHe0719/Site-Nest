const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { connectCdp } = require('../fixtures/site-library-bulk-probe.cjs');
const { createInitialState } = require('../../electron/state-model.cjs');
const root = path.resolve(__dirname, '../..');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const json = JSON.stringify;

test('search invalidates old results before debounce, rejects stale replies and IME Enter, and preserves keyboard focus', { timeout: 85000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-search-focus-'));
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url); res.setHeader('content-type', 'text/html;charset=utf-8');
    res.end('<!doctype html><title>本机测试页面</title><p>隔离测试，不含用户资料。</p>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const state = createInitialState({ defaultSites: [] }), now = new Date().toISOString();
  state.sites = ['Alpha', 'Beta'].map((name, i) => ({ id: `search-${i}`, name: `${name} 示例`, url: `${base}/${name.toLowerCase()}`, workspaceId: 'personal', order: i, pinned: false, browserProfileId: 'default', siteKind: 'normal', openMode: 'internal', source: 'custom', color: '#278876', description: '隔离交互验证', createdAt: now, updatedAt: now }));
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), json(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', QIYE_CAPTURE_WIDTH: '1320', QIYE_CAPTURE_HEIGHT: '840' },
  });
  let log = '', cdp, exited = false;
  child.stdout.on('data', data => log += data); child.stderr.on('data', data => log += data);
  const exit = new Promise(resolve => child.once('exit', () => { exited = true; resolve(); }));
  const timer = setTimeout(() => child.kill(), 70000);
  try {
    let target;
    for (let i = 0; i < 180; i++) {
      const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      if (ws) { target = (await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json()).find(t => /renderer[\\/]index\.html/.test(t.url)); if (target) break; }
      await pause(80);
    }
    assert.ok(target, log); cdp = await connectCdp(target.webSocketDebuggerUrl);
    const read = async expression => { const r = await cdp.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result?.value; };
    const wait = async expression => { for (let i = 0; i < 160; i++) { if (await read(expression)) return; await pause(40); } throw Error(`Timed out: ${expression}`); };
    const key = async (name, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await cdp.call('Input.dispatchKeyEvent', { type, key: name, code: name, modifiers, text: type === 'keyDown' && name === 'Enter' ? '\r' : undefined, windowsVirtualKeyCode: { Tab: 9, Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, Home: 36, End: 35 }[name] }); };
    const click = async selector => { const p = await read(`(()=>{const e=document.querySelector(${json(selector)});if(!e||e.disabled||!e.checkVisibility())return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`); assert.ok(p, selector); for (const type of ['mousePressed', 'mouseReleased']) await cdp.call('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: 1 }); await pause(90); };
    const fill = value => read(`(()=>{dom.globalSearchInput.value=${json(value)};dom.globalSearchInput.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
    const shot = async name => { const r = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, `search-${name}.png`), Buffer.from(r.data, 'base64')); };
    await wait("typeof appInitialization!=='undefined'"); await read('appInitialization.then(()=>true)');
    await click('#globalSearchTrigger'); await fill('Alpha'); await wait("globalSearchItems.some(x=>x.title==='Alpha 示例')");
    // Keep the controlled delay at the async search boundary; real keyboard, renderer and local navigation remain active.
    await read("window.originalBuildSearch=buildGlobalSearchItems;buildGlobalSearchItems=async(q,e)=>{await new Promise(r=>setTimeout(r,q==='Beta'?450:15));return window.originalBuildSearch(q,e)};true");
    await fill('Beta'); assert.equal(await read('globalSearchItems.length'), 0);
    await key('Enter'); assert.equal(await read('globalSearchOpen'), true); assert.equal(requests.length, 0);
    assert.equal(await read("dom.globalSearchResults.getAttribute('aria-busy')"), 'true'); await shot('pending');
    await wait("globalSearchItems.some(x=>x.title==='Beta 示例')");
    assert.equal(requests.length, 0, 'Pending Enter must not queue a delayed open');
    for (let i = 0; i < 15; i++) { await key('Tab', i % 2 ? 8 : 0); assert.equal(await read('dom.globalSearchPalette.contains(document.activeElement)'), true); }
    await read('dom.globalSearchInput.focus();true');
    for (let i = 0; i < 12; i++) { await key('Tab'); assert.equal(await read('dom.globalSearchPalette.contains(document.activeElement)'), true); }
    await key('Escape'); await pause(80); assert.equal(await read('document.activeElement.id'), 'globalSearchTrigger');

    await click('#globalSearchTrigger'); await fill('Beta'); await pause(160); await fill('Alpha');
    await wait("globalSearchItems.some(x=>x.title==='Alpha 示例')"); await pause(550);
    assert.equal(await read('globalSearchItems[0].title'), 'Alpha 示例', 'Late Beta result must be discarded');
    await read("dom.globalSearchInput.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true}));true");
    assert.equal(await read('globalSearchOpen'), true); assert.equal(requests.length, 0);
    await read("dom.globalSearchInput.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));true");
    await fill('Beta'); await key('Enter');
    // Synthetic composition does not start the OS candidate window: dispatch its Escape
    // with isComposing instead of triggering the search input's native clear command.
    await read("dom.globalSearchInput.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing:true,bubbles:true,cancelable:true}));true");
    assert.equal(await read('globalSearchOpen'), true); assert.equal(await read('globalSearchItems.length'), 0);
    await read("dom.globalSearchInput.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));true");
    await wait("globalSearchItems.some(x=>x.title==='Beta 示例')");
    await read("dom.globalSearchEngine.value='bing';dom.globalSearchEngine.dispatchEvent(new Event('change',{bubbles:true}));true");
    assert.equal(await read('globalSearchItems.length'), 0); await key('Enter'); assert.equal(await read('globalSearchOpen'), true);
    await wait("globalSearchItems.some(x=>x.source==='Bing')");
    await shot('ready'); await key('Enter'); await wait(`browserSnapshot.url===${json(base + '/beta')}&&!browserSnapshot.loading`);
    for (let i = 0; i < 100 && !requests.includes('/beta'); i++) await pause(40);
    assert.ok(requests.includes('/beta')); assert.ok(!requests.includes('/alpha'), 'No stale Alpha navigation');
    await read("navigateTo('sites');true"); await click('#globalSearchTrigger'); await fill('Beta'); await pause(160);
    await key('Escape'); await click('#globalSearchTrigger'); await fill('Alpha');
    await wait("globalSearchItems.some(x=>x.title==='Alpha 示例')"); await pause(550);
    assert.equal(await read('globalSearchItems[0].title'), 'Alpha 示例', 'Closed search cannot replace a reopened search');
    await key('Escape'); await read('buildGlobalSearchItems=window.originalBuildSearch;true');
    await click('[data-library-site-id="search-0"] .site-card-action:last-child');
    await wait('!dom.appContextMenu.hidden');
    await key('End'); assert.equal(await read("document.activeElement===dom.appContextMenu.querySelector('[role=menuitem]:last-child')"), true);
    await key('ArrowDown'); assert.equal(await read("document.activeElement===dom.appContextMenu.querySelector('[role=menuitem]')"), true);
    await key('Escape'); assert.equal(await read("document.activeElement.closest('[data-library-site-id]')?.dataset.librarySiteId"), 'search-0');
    await read('dom.siteSearch.focus();true');
    const point = await read("(()=>{const r=document.querySelector('[data-library-site-id=search-0] .site-card-open').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()");
    for (const type of ['mousePressed', 'mouseReleased']) await cdp.call('Input.dispatchMouseEvent', { type, ...point, button: 'right', clickCount: 1 });
    await wait('!dom.appContextMenu.hidden'); await key('Escape');
    assert.equal(await read("document.activeElement.matches('[data-library-site-id=search-0] .site-card-open')"), true, 'Card context menu returns to a focusable card control');
    assert.equal(await read('document.documentElement.scrollWidth<=innerWidth'), true);
    await fs.writeFile(path.join(artifacts, 'search-result.json'), json({ version: require('../../package.json').version, isolation: true, staleNavigationPrevented: true, lateResponseDiscarded: true, imeEventsGuarded: true, focusContained: true, menuKeyboard: true }));
  } catch (error) {
    if (cdp) try { const r = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, 'search-failure.png'), Buffer.from(r.data, 'base64')); } catch {}
    throw error;
  } finally {
    clearTimeout(timer); cdp?.close(); if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, 'search.log'), log);
    await new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-search-focus-')); assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
