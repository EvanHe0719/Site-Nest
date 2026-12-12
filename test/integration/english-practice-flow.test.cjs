const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { createInitialState } = require("../../electron/state-model.cjs");
const { launchEnglishProbe } = require("../fixtures/english-learning-probe.cjs");
const { englishWindowProbe } = require("../fixtures/english-window-probe.cjs");

async function visible(probe, selector) {
  await probe.wait(`(()=>{const node=document.querySelector(${JSON.stringify(selector)});if(!node||node.disabled)return false;const rect=node.getBoundingClientRect();return rect.width>0&&rect.height>0;})()`);
}
async function click(probe, selector) { await visible(probe, selector); await probe.click(selector); }
async function type(probe, selector, text) { await visible(probe, selector); await probe.type(selector, text); }
async function select(probe, selector, value) {
  await visible(probe, selector);
  await probe.evaluate(`(()=>{const node=document.querySelector(${JSON.stringify(selector)});node.value=${JSON.stringify(value)};node.dispatchEvent(new Event('change',{bubbles:true}));return node.value;})()`);
  await probe.wait(`document.querySelector(${JSON.stringify(selector)}).value===${JSON.stringify(value)}`);
}
async function openLibrary(probe) {
  if (!await probe.evaluate("document.getElementById('englishWordLibrary').open")) await click(probe, "#englishWordLibrary > summary");
  await probe.wait("document.getElementById('englishWordLibrary').open");
  await visible(probe, "#englishWordSearch");
}
async function chooseWord(probe, query, id, word) {
  await openLibrary(probe);
  await type(probe, "#englishWordSearch", query);
  await click(probe, `#englishWordList [data-word-id="${id}"]`);
  await probe.wait(`!document.getElementById('englishStudyCard').hidden&&document.getElementById('englishStudyWord').textContent===${JSON.stringify(word)}&&!document.getElementById('englishWordLibrary').open`);
}
async function answer(probe, text) {
  await type(probe, "#englishSpellingInput", text);
  await click(probe, "#englishSpellingCheck");
  await visible(probe, "#englishNextWord");
}
const wordIds = probe => probe.evaluate("Array.from(document.querySelectorAll('#englishWordList [data-word-id]'),node=>node.dataset.wordId)");

test("English word search, spelling correction, assisted review and narrow independent practice survive restart", { timeout: 150000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-english-practice-flow-"));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  const inputPath = path.join(profile, "phonetic-words.csv");
  let probe, popup;
  try {
    await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(createInitialState({ defaultSites: [] })));
    await fs.writeFile(inputPath, "word,meaning,phonetic\napple,苹果,/ˈæpəl/\n", "utf8");
    probe = await launchEnglishProbe(profile, artifacts, "practice-flow");
    await click(probe, '[data-route="english"]');
    await probe.wait("Boolean(document.getElementById('englishLayout'))&&!document.getElementById('englishLayout').hidden");
    await openLibrary(probe);
    await probe.wait("document.querySelectorAll('#englishWordList [data-word-id]').length===20");
    const firstPage = await wordIds(probe);
    assert.equal(firstPage[0], "daily-morning");
    await click(probe, "#englishWordsNext");
    await probe.wait("document.querySelectorAll('#englishWordList [data-word-id]').length===16");
    assert.ok((await wordIds(probe)).every(id => !firstPage.includes(id)), "Paging must advance to distinct words");
    await click(probe, "#englishWordsPrevious");
    await probe.wait("document.querySelectorAll('#englishWordList [data-word-id]').length===20");
    assert.deepEqual(await wordIds(probe), firstPage);

    await select(probe, "#englishWordMode", "new");
    await chooseWord(probe, "早晨", "daily-morning", "morning");
    assert.match(await probe.evaluate("document.getElementById('englishWordMeta').textContent"), /第 1 \/ 36 词/);
    await click(probe, "#englishBeginSpelling");
    await answer(probe, "mornng");
    assert.equal(await probe.evaluate("Boolean(document.querySelector('.english-spelling-diff .english-diff-change'))"), true);
    assert.match(await probe.evaluate("document.querySelector('.english-spelling-diff').textContent"), /你的拼写.*正确拼写/s);
    let state = await probe.evaluate("window.siteNest.getEnglishLearning()");
    assert.equal(state.progress.wordStats["daily-morning"].lastOutcome, "incorrect");
    assert.equal(state.progress.wordStats["daily-morning"].wrong, 1);
    await probe.capture("spelling-difference");

    await click(probe, "#englishRetryWord");
    await visible(probe, "#englishSpellingInput");
    assert.equal(await probe.evaluate("document.getElementById('englishSpellingInput').value"), "");
    assert.equal(await probe.evaluate("document.getElementById('englishStudyCard').hidden&&document.getElementById('englishSpellingResult').hidden"), true);
    assert.equal(await probe.evaluate("document.getElementById('englishRecent').innerText.toLowerCase().includes('morning')"), false, "Immediate retry must hide the current answer in recent records too");
    await type(probe, "#englishSpellingInput", "morning");
    await click(probe, "#englishTab-sentence");
    await probe.wait("!document.getElementById('englishWritingPanel').hidden");
    await click(probe, "#englishTab-spelling");
    await visible(probe, "#englishSpellingInput");
    assert.equal(await probe.evaluate("document.getElementById('englishSpellingInput').value"), "morning");
    assert.equal(await probe.evaluate("document.getElementById('englishStudyWord').textContent"), "morning", "Changing tabs must not retarget a retry when it has left the new-word filter");
    await click(probe, "#englishSpellingCheck");
    await visible(probe, "#englishNextWord");
    state = await probe.evaluate("window.siteNest.getEnglishLearning()");
    assert.equal(state.progress.totalCount, 2);
    assert.equal(state.progress.wordStats["daily-morning"].lastOutcome, "assisted");
    assert.equal(state.progress.wordStats["daily-morning"].wrong, 1);
    assert.equal(state.progress.wordStats["daily-morning"].streak, 0);
    assert.equal(state.progress.wordStats["daily-morning"].correct, 0);

    await select(probe, "#englishWordMode", "wrong");
    await probe.wait("!document.getElementById('englishWordEmpty').hidden");
    assert.match(await probe.evaluate("document.getElementById('englishWordEmpty').textContent"), /没有错词/);
    await select(probe, "#englishWordMode", "review");
    await probe.wait("!document.getElementById('englishWordBody').hidden");
    assert.equal(await probe.evaluate("document.getElementById('englishStudyWord').textContent"), "morning");
    assert.match(await probe.evaluate("document.getElementById('englishRangeNote').textContent"), /提示/);
    await openLibrary(probe);
    await type(probe, "#englishWordSearch", "");
    await probe.wait("document.querySelectorAll('#englishWordList [data-word-id]').length===1");
    assert.deepEqual(await wordIds(probe), ["daily-morning"]);

    await select(probe, "#englishWordMode", "all");
    await chooseWord(probe, "准备", "daily-ready", "ready");
    await click(probe, "#englishBeginSpelling");
    await openLibrary(probe);
    await probe.wait("document.getElementById('englishHintText').textContent.includes('已查看词表')");
    await click(probe, "#englishWordLibrary > summary");
    await probe.wait("!document.getElementById('englishWordLibrary').open");
    await answer(probe, "ready");
    state = await probe.evaluate("window.siteNest.getEnglishLearning()");
    assert.equal(state.progress.totalCount, 3);
    assert.equal(state.progress.wordStats["daily-ready"].lastOutcome, "assisted");
    assert.equal(state.progress.wordStats["daily-ready"].streak, 0);

    // Leave one genuinely incorrect and one independently correct word for restart checks.
    await chooseWord(probe, "learn", "daily-learn", "learn");
    await click(probe, "#englishBeginSpelling"); await answer(probe, "leran");
    await chooseWord(probe, "help", "daily-help", "help");
    await probe.inspect(`(()=>{const p=process.mainModule.require(process.mainModule.require('node:path').join(process.mainModule.require('electron').app.getAppPath(),'electron/english/learning-store.cjs')).EnglishLearningStore.prototype;const original=p.submit;p.submit=function(input){const result=original.call(this,input);if(input.exerciseId!=='daily-help')return result;return new Promise(resolve=>{globalThis.__finishEnglishPractice=()=>{p.submit=original;resolve(result);delete globalThis.__finishEnglishPractice;};});};return true;})()`);
    await click(probe, "#englishBeginSpelling"); await type(probe, "#englishSpellingInput", "help");
    await click(probe, "#englishSpellingCheck");
    await probe.wait("document.getElementById('englishSpellingCheck').disabled");
    await click(probe, "#englishWordLibrary > summary");
    assert.equal(await probe.evaluate("document.getElementById('englishWordLibrary').open"), false, "The answer list stays closed while saving");
    await click(probe, "#englishTab-sentence");
    assert.equal(await probe.evaluate("document.getElementById('englishTab-spelling').getAttribute('aria-selected')"), "true");
    await probe.inspect("globalThis.__finishEnglishPractice();true");
    await visible(probe, "#englishNextWord");
    assert.match(await probe.evaluate("document.getElementById('englishSpellingResult').textContent"), /拼写正确，很好/);
    assert.equal(await probe.evaluate("document.getElementById('englishRetryWord').hidden"), true);
    state = await probe.evaluate("window.siteNest.getEnglishLearning()");
    assert.equal(state.progress.totalCount, 5);
    assert.equal(state.progress.wordStats["daily-learn"].lastOutcome, "incorrect");
    assert.equal(state.progress.wordStats["daily-help"].lastOutcome, "correct");

    // Stub only the native chooser; the file parser, confirmation token and persistence are real.
    await probe.inspect(`(()=>{const e=process.mainModule.require('electron');e.dialog.showOpenDialog=async()=>({canceled:false,filePaths:[${JSON.stringify(inputPath)}]});e.dialog.showMessageBox=async()=>({response:0});return true;})()`);
    await click(probe, "#englishChooseImport");
    await probe.wait("!document.getElementById('englishImportPanel').hidden");
    await type(probe, "#englishImportName", "Phonetic practice");
    await click(probe, "#englishConfirmImport");
    await probe.wait("document.getElementById('englishImportPanel').hidden&&document.getElementById('englishStudyWord').textContent==='apple'");
    assert.equal(await probe.evaluate("document.getElementById('englishStudyPhonetic').hidden"), false);
    assert.equal(await probe.evaluate("document.getElementById('englishStudyPhonetic').textContent"), "/ˈæpəl/");
    const imported = (await probe.evaluate("window.siteNest.getEnglishLearning()")).catalog.words.find(word => word.word === "apple");
    assert.ok(imported);
    await select(probe, "#englishWordMode", "new");
    await openLibrary(probe);
    await type(probe, "#englishWordSearch", "苹果");
    await probe.wait("document.querySelectorAll('#englishWordList [data-word-id]').length===1");
    assert.deepEqual(await wordIds(probe), [imported.id]);
    await chooseWord(probe, "苹果", imported.id, "apple");
    await probe.capture("practice-search-main");
    await click(probe, "#englishOpenWindow");
    popup = englishWindowProbe(probe, "spelling", artifacts);
    await popup.wait("Boolean(window.englishWindowReady)&&Boolean(document.getElementById('englishLayout'))&&!document.getElementById('englishLayout').hidden");
    await popup.native("(()=>{win.setSize(440,540);return true;})()");
    await popup.wait("document.getElementById('englishLearningPage').clientWidth<500");
    await visible(popup, "#englishSpellingInput");
    await visible(popup, "#englishSpellingCheck");
    assert.equal(await popup.evaluate("document.getElementById('englishWordMode').value"), "new", "The focused window must use the practice range selected in the main page");
    assert.equal(await popup.evaluate("document.getElementById('englishWordMeaning').innerText"), "苹果");
    assert.deepEqual(await popup.evaluate("['.english-heading','.english-toolbar','#englishTabs','.english-filters','#englishWordLibrary','.english-progress-column','#englishRecent'].filter(selector=>{const node=document.querySelector(selector);if(!node)return true;const rect=node.getBoundingClientRect();return rect.width>0&&rect.height>0;})"), [], "Focused practice hides management, searches and learning records");
    assert.equal(await popup.evaluate("document.getElementById('englishStudyCard').hidden&&document.getElementById('englishStudyPhonetic').getBoundingClientRect().height===0&&!document.getElementById('englishLearningPage').innerText.toLowerCase().includes('apple')&&!document.getElementById('englishLearningPage').innerText.includes('/ˈæpəl/')"), true, "The English answer and phonetic spelling remain hidden until help is requested");
    assert.equal(await popup.evaluate("document.documentElement.scrollWidth<=innerWidth+1&&document.getElementById('englishLearningPage').scrollWidth<=document.getElementById('englishLearningPage').clientWidth+1"), true, "Chinese recall and spelling controls must fit the narrow independent window");
    await popup.capture("practice-focus-narrow");
    await click(popup, "#englishWordHint");
    await popup.wait("document.getElementById('englishHintText').textContent.includes('a')");
    await answer(popup, "apple");
    state = await probe.evaluate("window.siteNest.getEnglishLearning()");
    assert.equal(state.progress.totalCount, 6);
    assert.equal(state.progress.wordStats[imported.id].lastOutcome, "assisted");
    assert.equal(state.progress.wordStats[imported.id].streak, 0);
    await probe.wait("document.getElementById('englishTodayCount').textContent.includes('6')");
    await popup.capture("practice-focus-feedback");
    await click(popup, "#englishNextWord");
    await popup.wait("!document.getElementById('englishWordEmpty').hidden&&document.getElementById('englishWordBody').hidden");
    assert.match(await popup.evaluate("document.getElementById('englishWordEmpty').textContent"), /都练过了/);
    await popup.capture("practice-focus-range-complete");

    await probe.quit(); await probe.close(); probe = null; popup = null;
    probe = await launchEnglishProbe(profile, artifacts, "practice-flow-restart");
    state = await probe.evaluate("window.siteNest.getEnglishLearning()");
    assert.equal(state.progress.totalCount, 6);
    assert.equal(state.progress.wordStats["daily-morning"].lastOutcome, "assisted");
    assert.equal(state.progress.wordStats["daily-ready"].lastOutcome, "assisted");
    assert.equal(state.progress.wordStats["daily-learn"].lastOutcome, "incorrect");
    assert.equal(state.progress.wordStats["daily-help"].lastOutcome, "correct");
    assert.equal(state.progress.wordStats[imported.id].lastOutcome, "assisted");
    assert.equal(state.catalog.words.find(word => word.id === imported.id).phonetic, "/ˈæpəl/");
    await click(probe, '[data-route="english"]');
    await probe.wait("!document.getElementById('englishLayout').hidden");
    await select(probe, "#englishPackSelect", "all");
    await select(probe, "#englishWordMode", "wrong");
    await openLibrary(probe); await type(probe, "#englishWordSearch", "");
    await probe.wait("document.querySelectorAll('#englishWordList [data-word-id]').length===1");
    assert.deepEqual(await wordIds(probe), ["daily-learn"]);
    await select(probe, "#englishWordMode", "review"); await openLibrary(probe);
    await probe.wait("document.querySelectorAll('#englishWordList [data-word-id]').length===4");
    assert.deepEqual(await wordIds(probe), ["daily-morning", "daily-ready", "daily-learn", imported.id]);
    await select(probe, "#englishWordMode", "due"); await openLibrary(probe);
    await probe.wait("document.querySelectorAll('#englishWordList [data-word-id]').length===4");
    assert.deepEqual(await wordIds(probe), ["daily-morning", "daily-ready", "daily-learn", imported.id]);
    await select(probe, "#englishWordMode", "new"); await openLibrary(probe);
    await probe.wait("document.querySelectorAll('#englishWordList [data-word-id]').length===20");
    const newWords = await wordIds(probe);
    assert.ok(newWords.length > 0);
    assert.ok(newWords.every(id => !["daily-morning", "daily-ready", "daily-learn", "daily-help", imported.id].includes(id)));
    await probe.capture("review-states-restored");
    await probe.quit();
  } catch (error) {
    if (popup) try { await popup.capture("practice-flow-failure"); } catch {}
    if (probe) try { await probe.capture("practice-flow-failure"); } catch {}
    throw error;
  } finally {
    await probe?.close();
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-english-practice-flow-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
