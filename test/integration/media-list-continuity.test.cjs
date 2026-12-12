const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { launchEnglishProbe } = require('../fixtures/english-learning-probe.cjs');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test('media search invalidates retained results during composition and download events survive a pending list read', { timeout: 60000 }, async () => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, 'qiye-english-media-list-'));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
  const completeFile = path.join(profile, 'completed-fixture.txt');
  await fs.writeFile(completeFile, 'Local test fixture, no download or account access.');
  let app;
  try {
    app = await launchEnglishProbe(profile, artifacts, 'media-list-continuity');
    // Delay only the list response. The renderer, IPC, list filters, SQLite
    // records and media-change notification remain the production paths.
    await app.inspect(`(() => {
      const path = process.mainModule.require('node:path');
      const appPath = process.mainModule.require('electron').app.getAppPath();
      const prototype = process.mainModule.require(path.join(appPath, 'electron/media/library-service.cjs')).MediaLibraryService.prototype;
      const original = prototype.handle;
      globalThis.__mediaListTest = { calls: [], holdNext: false, failNext: false, release: null };
      prototype.handle = async function(owner, input, ...rest) {
        globalThis.__mediaListTest.service = this;
        if (input?.action !== 'list' || input.recoverable !== true) return original.call(this, owner, input, ...rest);
        const state = __mediaListTest, hold = state.holdNext, fail = state.failNext;
        state.holdNext = false; state.failNext = false;
        state.calls.push({ ...input });
        const result = await original.call(this, owner, input, ...rest);
        if (hold) await new Promise(resolve => { state.release = () => { state.release = null; resolve(); }; });
        return fail ? { ok: false, issue: { code: 'TEST_MEDIA_READ', message: '隔离测试读取失败' } } : result;
      };
      return true;
    })()`);
    await app.evaluate("siteNest.mediaLibrary({action:'list',kind:'download',limit:20,recoverable:true})");
    await app.inspect(`(() => {
      const store = __mediaListTest.service.getStore();
      for (let index = 0; index < 45; index++) store.upsertItem({ id: 'media-list-' + index, kind: 'download', status: 'downloading', title: '列表资料 ' + index,
        createdAt: new Date(Date.UTC(2026, 9, 23, 10, 0, index)).toISOString(), workspaceId: 'personal' });
      store.upsertItem({ id: 'media-list-needle', kind: 'download', status: 'downloading', title: '定位条目', createdAt: '2026-10-23T11:00:00Z', workspaceId: 'personal' });
      store.upsertItem({ id: 'media-list-progress', kind: 'download', status: 'downloading', title: '完成状态', createdAt: '2026-10-23T12:00:00Z', workspaceId: 'personal' });
      __mediaListTest.calls = [];
      return true;
    })()`);
    await app.evaluate("navigateTo('media');true");
    await app.wait("document.querySelectorAll('#mediaList .media-item').length===20 && document.getElementById('mediaList').getAttribute('aria-busy')==='false'");
    assert.equal(await app.evaluate("document.getElementById('mediaPageInfo').textContent"), '1–20 / 47 条');
    const calls = () => app.inspect('__mediaListTest.calls');
    const holdNext = () => app.inspect('__mediaListTest.holdNext=true;true');
    const waitHeld = async () => {
      for (let end = Date.now() + 10000; Date.now() < end;) {
        if (await app.inspect('Boolean(__mediaListTest.release)')) return;
        await pause(40);
      }
      throw new Error('The isolated media response was not held');
    };
    const notify = () => app.inspect("__mediaListTest.service.notify('media-list-progress');true");
    const release = () => app.inspect('__mediaListTest.release();true');

    const beforeChange = (await calls()).length;
    await holdNext(); await app.click('#mediaRefresh'); await waitHeld();
    await app.inspect(`__mediaListTest.service.getStore().updateItem('media-list-progress', {status:'completed', filePath:${JSON.stringify(completeFile)}});true`);
    await notify(); await notify(); await notify();
    await pause(360);
    assert.equal((await calls()).length, beforeChange + 1, 'Events must not start duplicate reads while the response is pending');
    await release();
    await app.wait("document.querySelector('[data-media-id=media-list-progress] .media-state')?.textContent==='已完成' && document.getElementById('mediaList').getAttribute('aria-busy')==='false'");
    assert.equal((await calls()).length, beforeChange + 2, 'The last download change must receive one fresh read');

    await holdNext(); await app.click('#mediaRefresh'); await waitHeld();
    const beforeComposition = (await calls()).length;
    await app.evaluate(`(() => {
      const input = document.getElementById('mediaQuery'); input.focus();
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      input.value = '定'; input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: '定' }));
      return true;
    })()`);
    assert.equal(await app.evaluate("document.getElementById('mediaList').inert && document.getElementById('mediaNext').disabled"), true);
    await release(); await pause(240);
    assert.equal((await calls()).length, beforeComposition, 'No search may run while the Chinese candidate is being composed');
    assert.equal(await app.evaluate("document.getElementById('mediaList').inert"), true, 'The old response cannot unlock retained results');
    assert.match(await app.evaluate("document.getElementById('mediaListStatus').textContent"), /输入完成/);
    await app.evaluate(`(() => {
      const input = document.getElementById('mediaQuery'); input.value = '定位';
      input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '定位' }));
      input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: false, data: '定位' }));
      return true;
    })()`);
    await app.wait("document.querySelectorAll('#mediaList .media-item').length===1 && Boolean(document.querySelector('[data-media-id=media-list-needle]')) && !document.getElementById('mediaList').inert");
    assert.equal((await calls()).length, beforeComposition + 1, 'Composition end plus the final input event issue one query');
    assert.equal((await calls()).at(-1).query, '定位');
    assert.equal(await app.evaluate("document.activeElement.id"), 'mediaQuery');
    await app.capture('search-ready');

    await app.type('#mediaQuery', '');
    await app.wait("document.getElementById('mediaPageInfo').textContent==='1–20 / 47 条' && !document.getElementById('mediaList').inert");
    const beforeFailure = (await calls()).length;
    await app.inspect('__mediaListTest.holdNext=true;__mediaListTest.failNext=true;true');
    await app.click('#mediaRefresh'); await waitHeld(); await notify(); await pause(360); await release();
    await app.wait("!document.getElementById('mediaRetryList').hidden && document.getElementById('mediaList').getAttribute('aria-busy')==='false'");
    await notify(); await pause(360);
    assert.equal((await calls()).length, beforeFailure + 1, 'Failed reads wait for an explicit retry even after queued or new download events');
    await app.click('#mediaRetryList');
    await app.wait("document.getElementById('mediaRetryList').hidden && document.getElementById('mediaList').getAttribute('aria-busy')==='false'");
    const afterRetry = await calls();
    assert.equal(afterRetry.length, beforeFailure + 2);
    assert.deepEqual(afterRetry.at(-1), afterRetry.at(-2), 'Retry retains the failed request rather than silently changing filters');
    await app.quit();
  } finally {
    await app?.close();
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot);
    assert.ok(path.basename(profile).startsWith('qiye-english-media-list-'));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
