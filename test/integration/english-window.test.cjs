const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { createInitialState } = require("../../electron/state-model.cjs");
const { launchEnglishProbe } = require("../fixtures/english-learning-probe.cjs");
const { englishWindowProbe } = require("../fixtures/english-window-probe.cjs");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function assertFocusChromeHidden(probe) {
  const selectors = [".english-heading", ".english-toolbar", "#englishTabs", ".english-filters", "#englishWordLibrary", ".english-progress-column", "#englishRecent", "#englishExerciseSelect"];
  assert.deepEqual(await probe.evaluate(`(${JSON.stringify(selectors)}).filter(selector=>{const node=document.querySelector(selector);if(!node)return true;const rect=node.getBoundingClientRect();return rect.width>0&&rect.height>0;})`), [], "Independent practice must hide management, navigation and learning records");
}

async function closePracticeWindow(probe) {
  await probe.native("(()=>{win.close();return true;})()");
  const deadline = Date.now() + 6000;
  while (Date.now() < deadline && await probe.exists()) await pause(50);
  assert.equal(await probe.exists(), false);
}

async function selectWordMode(probe, mode) {
  await probe.evaluate(`(()=>{const node=document.getElementById('englishWordMode');node.value=${JSON.stringify(mode)};node.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  await probe.wait(`document.getElementById('englishWordMode').value===${JSON.stringify(mode)}&&!document.getElementById('englishStudyCard').hidden`);
}

test("spelling, sentence and email open focused resizable practice windows with safe drafts and shared progress", { timeout: 130000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-english-windows-"));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  let probe;
  try {
    await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(createInitialState({ defaultSites: [] })));
    probe = await launchEnglishProbe(profile, artifacts, "windows");
    await probe.inspect("process.mainModule.require('electron').dialog.showMessageBox=async()=>({response:0});true");
    await probe.click('[data-route="english"]');
    await probe.wait("!document.getElementById('englishLayout').hidden");
    assert.equal(await probe.evaluate("['.english-heading','.english-toolbar','#englishTabs','.english-filters','.english-progress-column'].every(selector=>{const rect=document.querySelector(selector).getBoundingClientRect();return rect.width>0&&rect.height>0;})"), true, "The main page keeps its full learning and management interface");
    await probe.click("#englishOpenWindow");
    const spelling = englishWindowProbe(probe, "spelling", artifacts);
    await spelling.wait("window.englishWindowReady&&document.getElementById('englishTab-spelling').getAttribute('aria-selected')==='true'&&!document.getElementById('englishLayout').hidden");
    assert.equal(await spelling.evaluate("Boolean(window.siteNest.getState||window.siteNest.openExternal)"), false);
    assert.equal(await spelling.evaluate("document.getElementById('englishOpenWindow').hidden"), true);
    assert.equal(await spelling.native("win.isResizable()&&win.isMinimizable()&&win.isMaximizable()"), true);
    await assertFocusChromeHidden(spelling);
    await spelling.wait("!document.getElementById('englishSpellingForm').hidden&&!document.getElementById('englishSpellingInput').disabled");
    assert.match(await spelling.evaluate("document.getElementById('englishWordMeaning').innerText"), /早晨/);
    assert.equal(await spelling.evaluate("document.getElementById('englishStudyCard').hidden&&document.getElementById('englishStudyPhonetic').getBoundingClientRect().height===0&&!document.getElementById('englishLearningPage').innerText.toLowerCase().includes('morning')"), true, "A focused spelling window starts from Chinese without displaying the answer or phonetic spelling");
    await spelling.type("#englishSpellingInput", "morning"); await spelling.click("#englishSpellingCheck");
    await spelling.wait("document.getElementById('englishSpellingResult').textContent.includes('morning')&&!document.getElementById('englishNextWord').hidden");
    await probe.wait("document.getElementById('englishTodayCount').textContent.includes('1')");
    await spelling.native("(()=>{win.setSize(440,540);return true;})()");
    await spelling.wait("document.getElementById('englishLearningPage').clientWidth<500");
    assert.equal(await spelling.evaluate("document.documentElement.scrollWidth<=innerWidth+1&&document.getElementById('englishLearningPage').scrollWidth<=document.getElementById('englishLearningPage').clientWidth+1"), true);
    await spelling.capture("narrow");
    await spelling.native("(()=>{win.minimize();return true;})()");
    await probe.evaluate("window.siteNest.openEnglishWindow({kind:'spelling',wordId:'daily-ready'})");
    await spelling.waitNative("!win.isMinimized()");
    assert.equal(await spelling.native("win.isMinimized()"), false);
    assert.equal(await spelling.evaluate("document.getElementById('englishSpellingInput').value"), "morning", "Reopening a window preserves its existing exercise input");
    assert.equal(await probe.inspect("process.mainModule.require('electron').BrowserWindow.getAllWindows().filter(w=>w.webContents.getURL().includes('english-window.html')&&w.webContents.getURL().includes('mode=spelling')).length"), 1);
    await spelling.native("(()=>{win.maximize();return true;})()");
    await spelling.waitNative("win.isMaximized()");
    assert.equal(await spelling.native("win.isMaximized()"), true);
    await spelling.capture("maximized");
    await spelling.native("(()=>{win.unmaximize();return true;})()");
    await spelling.click("#englishNextWord");
    await spelling.wait("!document.getElementById('englishSpellingForm').hidden&&!document.getElementById('englishSpellingInput').disabled&&document.getElementById('englishSpellingInput').value===''");
    assert.equal(await spelling.evaluate("document.getElementById('englishStudyCard').hidden&&document.getElementById('englishSpellingResult').hidden"), true, "The next word goes straight to recall without an English study card");
    assert.notEqual(await spelling.evaluate("document.getElementById('englishStudyWord').textContent"), "morning");
    await assertFocusChromeHidden(spelling);
    await spelling.native("(()=>{win.setSize(360,320);return true;})()");
    await spelling.wait("innerWidth<=360");
    assert.equal(await spelling.evaluate("document.documentElement.scrollWidth<=innerWidth+1&&['#englishWordMeaning','#englishSpellingInput','#englishSpellingCheck','#englishWordHint'].every(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})"), true, "The minimum focus window keeps Chinese, input, check and hints on screen");
    await spelling.capture("focus-small");
    await closePracticeWindow(spelling);

    // The main page retains its just-completed card, but a fresh popup must revalidate the selected range.
    await selectWordMode(probe, "new");
    const completedNewWord = await probe.evaluate("document.getElementById('englishStudyWord').textContent");
    await probe.click("#englishBeginSpelling");
    await probe.type("#englishSpellingInput", completedNewWord); await probe.click("#englishSpellingCheck");
    await probe.wait("!document.getElementById('englishNextWord').hidden");
    await probe.click("#englishOpenWindow");
    await spelling.wait("window.englishWindowReady&&!document.getElementById('englishLayout').hidden&&!document.getElementById('englishWordBody').hidden");
    assert.equal(await spelling.evaluate("document.getElementById('englishWordMode').value"), "new");
    const remainingNewWord = await spelling.evaluate("document.getElementById('englishStudyWord').textContent");
    assert.notEqual(remainingNewWord, completedNewWord, "A newly opened window must skip the completed word that has left the new-word range");
    const afterNew = await probe.evaluate("window.siteNest.getEnglishLearning()");
    const remainingNewId = afterNew.catalog.words.find(word => word.word === remainingNewWord)?.id;
    assert.ok(remainingNewId);
    assert.equal(Boolean(afterNew.progress.wordStats[remainingNewId]?.attempts), false);
    assert.equal(await spelling.evaluate("document.getElementById('englishStudyCard').hidden&&!document.getElementById('englishSpellingForm').hidden"), true);

    // Inject one storage-read failure through the existing inspector and change notification.
    await spelling.type("#englishSpellingInput", "unfinished recall");
    await probe.inspect("(()=>{const p=process.mainModule.require(process.mainModule.require('node:path').join(process.mainModule.require('electron').app.getAppPath(),'electron/english/learning-store.cjs')).EnglishLearningStore.prototype;const original=p.snapshot;p.snapshot=function(){p.snapshot=original;throw Error('Test-only snapshot read failure');};return true;})()");
    await spelling.native("(()=>{win.webContents.send('english:changed',{type:'practice'});return true;})()");
    await spelling.wait("document.getElementById('englishLoadStatus').textContent.includes('暂未同步')&&!document.getElementById('englishRetryLoad').hidden");
    assert.equal(await spelling.evaluate("['#englishLoadStatus','#englishRetryLoad'].every(selector=>{const rect=document.querySelector(selector).getBoundingClientRect();return rect.width>0&&rect.height>0;})"), true, "Refresh failure and recovery stay visible despite the hidden management toolbar");
    assert.equal(await spelling.evaluate("document.getElementById('englishSpellingInput').value"), "unfinished recall");
    await spelling.capture("focus-refresh-retry");
    await spelling.click("#englishRetryLoad");
    await spelling.wait("document.getElementById('englishLoadStatus').textContent===''&&document.getElementById('englishRetryLoad').hidden");
    assert.equal(await spelling.evaluate("document.getElementById('englishSpellingInput').value"), "unfinished recall", "Recovering a shared refresh must not discard the in-progress spelling input");
    await closePracticeWindow(spelling);

    await selectWordMode(probe, "all");
    const reviewWord = await probe.evaluate("document.getElementById('englishStudyWord').textContent");
    await probe.click("#englishBeginSpelling");
    await probe.type("#englishSpellingInput", "wrong"); await probe.click("#englishSpellingCheck");
    await probe.wait("!document.getElementById('englishNextWord').hidden");
    await selectWordMode(probe, "review");
    assert.equal(await probe.evaluate("document.getElementById('englishStudyWord').textContent"), reviewWord);
    await probe.click("#englishBeginSpelling");
    await probe.type("#englishSpellingInput", reviewWord); await probe.click("#englishSpellingCheck");
    await probe.wait("!document.getElementById('englishNextWord').hidden");
    await probe.click("#englishOpenWindow");
    await spelling.wait("window.englishWindowReady&&!document.getElementById('englishLayout').hidden&&!document.getElementById('englishWordEmpty').hidden");
    assert.equal(await spelling.evaluate("document.getElementById('englishWordMode').value"), "review");
    assert.equal(await spelling.evaluate("document.getElementById('englishWordBody').hidden"), true, "A completed review range must not reopen the just-completed word");
    assert.match(await spelling.evaluate("document.getElementById('englishWordEmpty').innerText"), /当前没有待巩固的词/);
    assert.match(await spelling.evaluate("document.getElementById('englishWordEmpty').innerText"), /本轮练习已结束/);
    await spelling.capture("focus-review-complete-on-open");
    await closePracticeWindow(spelling);

    await probe.click("#englishTab-sentence"); await probe.click("#englishOpenWindow");
    const sentence = englishWindowProbe(probe, "sentence", artifacts);
    await sentence.wait("document.getElementById('englishTab-sentence').getAttribute('aria-selected')==='true'&&!document.getElementById('englishLayout').hidden");
    await assertFocusChromeHidden(sentence);
    assert.equal(await sentence.evaluate("document.getElementById('englishScaffold').hidden"), true, "Writing opens with the current task and input, keeping help collapsed");
    await sentence.click("#englishFocusHelp");
    await sentence.wait("!document.getElementById('englishScaffold').hidden");
    assert.match(await sentence.evaluate("document.getElementById('englishScaffoldChinese').innerText"), /[\u4e00-\u9fff]/);
    assert.equal(await sentence.evaluate("document.querySelector('.english-reference > summary').getBoundingClientRect().height>0"), true);
    await sentence.click("#englishFocusHelp");
    await sentence.wait("document.getElementById('englishScaffold').hidden");
    const exerciseId = await sentence.evaluate("document.getElementById('englishExerciseSelect').value");
    await sentence.type("#englishWritingInput", "I practice English every day.");
    await sentence.wait("document.getElementById('englishDraftStatus').textContent.includes('草稿已保存在本机')");
    await sentence.capture("writing");
    // The guard rejects a failed flush and leaves the renderer and its input alive.
    await sentence.evaluate("window.__realEnglishFlush=window.QiyeEnglishLearning.flushDrafts;window.QiyeEnglishLearning.flushDrafts=async()=>false;true");
    await sentence.native("(()=>{win.close();return true;})()");
    await sentence.wait("!document.getElementById('englishWindowStatus').hidden");
    assert.equal(await sentence.evaluate("document.getElementById('englishWritingInput').value"), "I practice English every day.");
    await sentence.evaluate("window.QiyeEnglishLearning.flushDrafts=window.__realEnglishFlush;true");
    await sentence.type("#englishWritingInput", "Please confirm the time.");
    await sentence.native("(()=>{win.close();return true;})()");
    const closeDeadline = Date.now() + 6000;
    while (Date.now() < closeDeadline && await sentence.exists()) await pause(50);
    assert.equal(await sentence.exists(), false);
    const snapshot = await probe.evaluate("window.siteNest.getEnglishLearning()");
    assert.equal(snapshot.drafts[`sentence:${exerciseId}`].text, "Please confirm the time.");
    assert.equal(await probe.evaluate("Boolean(document.getElementById('englishLearningPage'))"), true, "Closing a practice window keeps the main app alive");

    await probe.click("#englishTab-email"); await probe.click("#englishOpenWindow");
    const email = englishWindowProbe(probe, "email", artifacts);
    await email.wait("document.getElementById('englishTab-email').getAttribute('aria-selected')==='true'&&!document.getElementById('englishLayout').hidden");
    await assertFocusChromeHidden(email);
    assert.equal(await email.evaluate("document.getElementById('englishScaffold').hidden"), true);
    await email.type("#englishWritingInput", "Thank you for your message.");
    await email.wait("document.getElementById('englishWritingInput').value==='Thank you for your message.'");
    await email.capture("email");
    await email.click("#englishAISettings");
    await probe.wait("currentRoute==='settings'&&document.getElementById('translationApiBase').getBoundingClientRect().height>0");
    await probe.quit();
    await fs.mkdir(artifacts, { recursive: true });
    await fs.writeFile(path.join(artifacts, "english-window-result.json"), JSON.stringify({ passed: true, kinds: ["spelling", "sentence", "email"], focusedContentOnly: true, chineseRecallFirst: true, writingHelpCollapsible: true, completedRangeRevalidatedOnOpen: true, refreshFailureVisibleAndRecoverable: true, nativeResizeMinimizeMaximize: true, existingWindowPreservesInput: true, failedSaveKeepsWindow: true, closeFlushSavedDraft: true, sharedProgress: true }, null, 2));
  } catch (error) {
    for (const kind of ["spelling", "sentence", "email"]) {
      if (probe) try { const window = englishWindowProbe(probe, kind, artifacts); if (await window.exists()) await window.capture("failure"); } catch {}
    }
    if (probe) try { await probe.capture("window-failure"); } catch {}
    throw error;
  } finally {
    await probe?.close();
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-english-windows-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
