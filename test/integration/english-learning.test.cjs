const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { launchEnglishProbe } = require('../fixtures/english-learning-probe.cjs');
const { createInitialState } = require('../../electron/state-model.cjs');

test('English beginner study, spelling, writing drafts, AI stream/cancel/retry and restart work through real Electron IPC', { timeout: 150000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-english-'));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), JSON.stringify(createInitialState({ defaultSites: [] })));
  let probe, exerciseId;
  try {
    probe = await launchEnglishProbe(profile, artifacts, 'practice');
    const { evaluate, inspect, wait, click, type, capture } = probe;
    await inspect(`(()=>{
      globalThis.__englishFixture={mode:'hold',calls:[],aborts:0};
      const localRequire=relative=>process.mainModule.require(process.mainModule.require('node:path').join(process.mainModule.require('electron').app.getAppPath(),'electron',relative));
      const reviewPrototype=localRequire('english/review-service.cjs').EnglishReviewService.prototype, realCancel=reviewPrototype.cancel;
      reviewPrototype.cancel=function(...args){if(globalThis.__englishFixture.failCancel)throw Error('isolated cancellation failure');return realCancel.apply(this,args);};
      localRequire('companion/ai-service.cjs').CompanionAIService.prototype.status=async()=>({configured:true,providerName:'隔离测试 AI'});
      localRequire('translation/translation-service.cjs').TranslationService.prototype.queryCompanion=async function(task,input,options){
        const f=globalThis.__englishFixture;f.calls.push({task,input});
        if(f.mode==='error')throw Object.assign(new Error('private fixture detail'),{code:'NETWORK_ERROR'});
        options.onDelta('测试点评：');
        if(f.mode==='hold')return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>{f.aborts++;reject(Object.assign(new Error('cancelled'),{code:'CANCELLED'}));},{once:true}));
        await new Promise(resolve=>setTimeout(resolve,120));options.onDelta('句子意思清楚。');
        return {answer:'测试点评：句子意思清楚。'};
      };return true;
    })()`);
    await click('[data-route="english"]');
    await wait("document.getElementById('englishLearningPage').classList.contains('is-visible')&&!document.getElementById('englishLayout').hidden");
    assert.equal(await evaluate("document.querySelector('.primary-nav [data-route=english]').textContent.includes('英语学习')"), true);
    const initial = await evaluate('window.siteNest.getEnglishLearning()');
    assert.equal(initial.catalog.words.length, 36); assert.equal(initial.catalog.sentences.length, 12); assert.equal(initial.catalog.emails.length, 4);
    assert.equal(initial.progress.totalCount, 0);
    await capture('study-first');
    await click('#englishBeginSpelling');
    await type('#englishSpellingInput', 'mornign'); await click('#englishSpellingCheck');
    await wait("document.getElementById('englishSpellingResult').textContent.includes('morning')&&!document.getElementById('englishNextWord').hidden");
    let state = await evaluate('window.siteNest.getEnglishLearning()');
    assert.equal(state.progress.totalCount, 1); assert.equal(state.progress.wordStats['daily-morning'].wrong, 1);
    await capture('spelling-feedback');
    await click('#englishNextWord'); await click('#englishBeginSpelling'); await click('#englishWordReveal');
    await type('#englishSpellingInput', 'ready'); await click('#englishSpellingCheck');
    await wait("document.getElementById('englishTodayCount').textContent.includes('2')");
    state = await evaluate('window.siteNest.getEnglishLearning()');
    assert.equal(state.progress.wordStats['daily-ready'].correct, 0); assert.equal(state.progress.wordStats['daily-ready'].streak, 0);

    await click('#englishTab-sentence');
    exerciseId = await evaluate("document.getElementById('englishExerciseSelect').value");
    await click('#englishUsePattern');
    assert.ok(await evaluate("document.getElementById('englishWritingInput').value.length>0"), 'A beginner can start with a supplied pattern');
    await type('#englishWritingInput', 'I learn English every day.');
    await wait("document.getElementById('englishDraftStatus').textContent.includes('草稿已保存在本机')");
    await click('#englishSavePractice');
    await wait("document.getElementById('englishPracticeStatus').textContent.includes('已记录')");
    state = await evaluate('window.siteNest.getEnglishLearning()');
    assert.equal(state.progress.totalCount, 3); assert.equal(state.recent[0].correct, null);
    await click('#englishReview');
    await wait("document.getElementById('englishReviewAnswer').textContent==='测试点评：'");
    assert.equal(await evaluate("document.getElementById('englishStopReview').hidden"), false);
    await inspect('globalThis.__englishFixture.failCancel=true;true');
    await click('#englishStopReview');
    await wait("document.getElementById('englishStopReview').textContent==='重试停止'");
    assert.equal(await evaluate("document.getElementById('englishStopReview').hidden"), false);
    await click('#englishTab-email');
    await wait("document.getElementById('englishStopReview').textContent==='重试停止'");
    assert.equal(await evaluate("document.getElementById('englishTab-sentence').getAttribute('aria-selected')"), 'true');
    await inspect('globalThis.__englishFixture.failCancel=false;true');
    await click('#englishStopReview');
    await wait("document.getElementById('englishStopReview').hidden");
    assert.equal(await inspect('globalThis.__englishFixture.aborts'), 1);
    await inspect("globalThis.__englishFixture.mode='error';true");
    await click('#englishReview');
    await wait("!document.getElementById('englishRetryReview').hidden");
    assert.equal(await evaluate("document.getElementById('englishReviewPanel').textContent.includes('private fixture detail')"), false);
    await inspect("globalThis.__englishFixture.mode='success';true");
    await click('#englishRetryReview');
    await wait("document.getElementById('englishReviewStatus').textContent.includes('已完成')");
    assert.equal((await evaluate('window.siteNest.getEnglishLearning()')).progress.totalCount, 3, 'AI requests never double-count practice');
    const calls = await inspect('globalThis.__englishFixture.calls');
    assert.equal(calls.length, 3);
    assert.ok(calls.every(call => call.task === 'ask' && call.input.history.length === 0 && call.input.memoryFacts.length === 0 && call.input.memoryEnabled === false));
    await capture('sentence-review');
    await click('#englishTab-email'); await type('#englishWritingInput', 'Could you please confirm the meeting time?');
    await click('#englishSavePractice');
    await wait("document.getElementById('englishPracticeStatus').textContent.includes('已记录')");
    await capture('email-scaffold');
    // Capture the minimum supported desktop size without relying on a phone viewport.
    await inspect("process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('index.html')).setSize(980,720);true");
    await capture('narrow');
    assert.equal(await evaluate("document.getElementById('englishLearningPage').scrollWidth<=document.getElementById('englishLearningPage').clientWidth+1"), true, 'No horizontal overflow');
    await click('#englishTab-sentence');
    assert.equal(await evaluate("document.getElementById('englishWritingInput').value"), 'I learn English every day.');
    await type('#englishWritingInput', 'I want to practice one sentence tomorrow.');
    // Quit immediately after typing: the close guard must finish the debounced write.
    await probe.quit(); await probe.close(); probe = null;

    probe = await launchEnglishProbe(profile, artifacts, 'restart');
    await probe.click('[data-route="english"]');
    await probe.wait("!document.getElementById('englishLayout').hidden");
    await probe.click('#englishTab-sentence');
    await probe.wait("document.getElementById('englishWritingInput').value==='I want to practice one sentence tomorrow.'");
    state = await probe.evaluate('window.siteNest.getEnglishLearning()');
    assert.equal(state.drafts[`sentence:${exerciseId}`].text, 'I want to practice one sentence tomorrow.');
    assert.equal(state.progress.totalCount, 4);
    assert.equal(await probe.evaluate("document.getElementById('englishReview').disabled"), true, 'Offline practice still works without AI credentials');
    await probe.capture('restored-offline');
    await fs.writeFile(path.join(artifacts, 'english-learning-result.json'), JSON.stringify({ passed: true, words: 36, sentenceExercises: 12, emailExercises: 4, storedPractices: 4, draftsRecovered: true, streamingCancelRetry: true, liveProviderUsed: false }, null, 2));
    await probe.quit();
  } catch (error) {
    if (probe) try { await probe.capture('failure'); } catch {}
    throw error;
  } finally {
    await probe?.close();
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-english-')); assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
