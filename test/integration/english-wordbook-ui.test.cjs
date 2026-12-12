const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { createInitialState } = require("../../electron/state-model.cjs");
const { launchEnglishProbe } = require("../fixtures/english-learning-probe.cjs");
const { englishWindowProbe } = require("../fixtures/english-window-probe.cjs");

test("wordbook preview imports local CSV, keeps progress on repeat, and resolves real cross-window drafts", { timeout: 130000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-english-import-ui-"));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  const inputPath = path.join(profile, "my-words.csv"), templatePath = path.join(profile, "template.csv");
  let probe;
  try {
    await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(createInitialState({ defaultSites: [] })));
    await fs.writeFile(inputPath, "word,meaning\napple,苹果\nthank you,谢谢你\nApple,重复项\nbroken,\n", "utf8");
    probe = await launchEnglishProbe(profile, artifacts, "import");
    await probe.inspect(`(()=>{const e=process.mainModule.require('electron');e.dialog.showOpenDialog=async()=>({canceled:false,filePaths:[${JSON.stringify(inputPath)}]});e.dialog.showSaveDialog=async()=>({canceled:false,filePath:${JSON.stringify(templatePath)}});e.dialog.showMessageBox=async()=>({response:0});return true;})()`);
    await probe.click('[data-route="english"]');
    await probe.wait("!document.getElementById('englishLayout').hidden");
    await probe.click("#englishShowSources");
    await probe.wait("document.getElementById('englishSourceList').children.length===3");
    await probe.click("#englishSaveTemplate");
    await probe.wait("document.getElementById('englishSourcesStatus').textContent.includes('模板已保存')");
    assert.ok((await fs.readFile(templatePath, "utf8")).startsWith("\uFEFF单词,释义"));
    await probe.click("#englishCloseSources");
    await probe.click("#englishChooseImport");
    await probe.wait("!document.getElementById('englishImportPanel').hidden");
    assert.match(await probe.evaluate("document.getElementById('englishImportSummary').textContent"), /可导入 2 条.*无效 1 条.*重复 1 条/);
    assert.equal((await probe.evaluate("window.siteNest.getEnglishLearning()")).catalog.packs.length, 3);
    await probe.type("#englishImportName", "My daily words");
    await probe.capture("preview");
    await probe.click("#englishConfirmImport");
    await probe.wait("document.getElementById('englishImportPanel').hidden&&document.getElementById('englishStudyWord').textContent==='apple'");
    assert.equal(await probe.evaluate("document.getElementById('englishStudyExample').hidden"), true);
    await probe.click("#englishBeginSpelling");
    await probe.type("#englishSpellingInput", "apple"); await probe.click("#englishSpellingCheck");
    await probe.wait("!document.getElementById('englishNextWord').hidden");
    const before = await probe.evaluate("window.siteNest.getEnglishLearning()");
    const word = before.catalog.words.find(item => item.word === "apple");
    assert.equal(before.progress.wordStats[word.id].attempts, 1);
    await probe.click("#englishChooseImport");
    await probe.wait("!document.getElementById('englishImportPanel').hidden");
    await probe.type("#englishImportName", "My daily words");
    await probe.click("#englishConfirmImport");
    await probe.wait("document.getElementById('englishImportPanel').hidden&&document.getElementById('englishToolbarStatus').textContent.includes('新增 0')");
    const repeated = await probe.evaluate("window.siteNest.getEnglishLearning()");
    assert.equal(repeated.catalog.packs.length, 4);
    assert.equal(repeated.progress.wordStats[word.id].attempts, 1);
    await probe.click("#englishTab-sentence"); await probe.click("#englishOpenWindow");
    const other = englishWindowProbe(probe, "sentence", artifacts);
    await other.wait("window.englishWindowReady&&!document.getElementById('englishLayout').hidden");
    // Pause only the peer's incoming draft events to exercise the real stale-write path.
    const senderId = await other.native("win.webContents.id");
    await probe.inspect(`(()=>{const wc=process.mainModule.require('electron').webContents.fromId(${senderId});wc.__englishSend=wc.send;wc.send=function(channel,...args){if(channel!=='english:changed')return wc.__englishSend.call(wc,channel,...args);};return true;})()`);
    await probe.type("#englishWritingInput", "The main window sentence.");
    await probe.wait("document.getElementById('englishDraftStatus').textContent.includes('已保存在本机')");
    await other.type("#englishWritingInput", "The independent window sentence.");
    await other.wait("!document.getElementById('englishDraftConflict').hidden");
    assert.equal(await other.evaluate("document.getElementById('englishWritingInput').value"), "The independent window sentence.");
    assert.equal(await other.evaluate("document.getElementById('englishConflictRemote').textContent"), "The main window sentence.");
    assert.equal(await other.evaluate("window.QiyeEnglishLearning.flushDrafts()"), false);
    await other.capture("conflict");
    await other.click("#englishKeepLocalDraft");
    await other.wait("document.getElementById('englishDraftConflict').hidden&&document.getElementById('englishDraftStatus').textContent.includes('已保存在本机')");
    await probe.wait("document.getElementById('englishWritingInput').value==='The independent window sentence.'");
    await probe.inspect(`(()=>{const wc=process.mainModule.require('electron').webContents.fromId(${senderId});wc.send=wc.__englishSend;delete wc.__englishSend;return true;})()`);
    await probe.quit(); await probe.close(); probe = null;
    probe = await launchEnglishProbe(profile, artifacts, "import-restart");
    const restored = await probe.evaluate("window.siteNest.getEnglishLearning()");
    assert.equal(restored.catalog.packs.length, 4);
    assert.equal(restored.progress.wordStats[word.id].attempts, 1);
    assert.ok(Object.values(restored.drafts).some(item => item.text === "The independent window sentence."));
    await probe.quit();
  } catch (error) {
    if (probe) try { await probe.capture("failure"); } catch {}
    throw error;
  } finally {
    await probe?.close();
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-english-import-ui-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
