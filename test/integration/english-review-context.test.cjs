const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { createInitialState } = require("../../electron/state-model.cjs");
const { launchEnglishProbe } = require("../fixtures/english-learning-probe.cjs");
const { englishWindowProbe } = require("../fixtures/english-window-probe.cjs");

test("English feedback tracks edited and restored drafts across main and focused windows without automatic AI requests", { timeout: 120000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-english-review-context-"));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  let probe, popup;
  try {
    await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(createInitialState({ defaultSites: [] })));
    probe = await launchEnglishProbe(profile, artifacts, "review-context");
    await probe.inspect(`(()=>{
      globalThis.__englishContextFixture={mode:'success',calls:0};
      const localRequire=relative=>process.mainModule.require(process.mainModule.require('node:path').join(process.mainModule.require('electron').app.getAppPath(),'electron',relative));
      localRequire('companion/ai-service.cjs').CompanionAIService.prototype.status=async()=>({configured:true,providerName:'隔离测试 AI'});
      localRequire('translation/translation-service.cjs').TranslationService.prototype.queryCompanion=async function(_task,_input,options){
        const f=globalThis.__englishContextFixture;f.calls++;
        options.onDelta('隔离测试点评：');
        if(f.mode==='hold')return new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(Object.assign(new Error('cancelled'),{code:'CANCELLED'})),{once:true}));
        if(f.mode==='error')throw Object.assign(new Error('private fixture detail'),{code:'NETWORK_ERROR'});
        return {answer:'隔离测试点评：原句意思清楚。'};
      };return true;
    })()`);
    await probe.click('[data-route="english"]');
    await probe.wait("!document.getElementById('englishLayout').hidden");
    await probe.click("#englishTab-sentence");
    const originalText = "I learn English every day.";
    await probe.type("#englishWritingInput", originalText);
    await probe.click("#englishReview");
    await probe.wait("document.getElementById('englishReviewStatus').textContent==='点评已完成'&&document.getElementById('englishStopReview').hidden");
    const completedAnswer = await probe.evaluate("document.getElementById('englishReviewAnswer').textContent");
    assert.equal(await probe.evaluate("document.getElementById('englishReviewPanel').dataset.contextState"), "current");

    await probe.type("#englishWritingInput", "I practice English every day.");
    await probe.wait("!document.getElementById('englishReviewContextNote').hidden");
    assert.match(await probe.evaluate("document.getElementById('englishReviewContextNote').textContent"), /对应修改前的内容/);
    assert.equal(await probe.evaluate("document.getElementById('englishReviewAnswer').textContent"), completedAnswer);
    assert.equal(await probe.evaluate("document.getElementById('englishReview').textContent"), "重新点评");
    assert.equal(await probe.inspect("globalThis.__englishContextFixture.calls"), 1);
    await probe.type("#englishWritingInput", originalText);
    await probe.wait("document.getElementById('englishReviewContextNote').hidden&&document.getElementById('englishReviewPanel').dataset.contextState==='current'");
    assert.equal(await probe.inspect("globalThis.__englishContextFixture.calls"), 1, "Restoring the reviewed wording never starts a new request");

    await probe.click("#englishOpenWindow");
    popup = englishWindowProbe(probe, "sentence", artifacts);
    await popup.wait("window.englishWindowReady&&!document.getElementById('englishLayout').hidden&&!document.getElementById('englishReview').disabled");
    assert.equal(await popup.evaluate("document.getElementById('englishWritingInput').value"), originalText);
    await popup.click("#englishReview");
    await popup.wait("document.getElementById('englishReviewStatus').textContent==='点评已完成'&&document.getElementById('englishStopReview').hidden");
    const remoteText = "I practice one sentence every day.";
    await popup.type("#englishWritingInput", remoteText);
    await popup.wait("!document.getElementById('englishReviewContextNote').hidden&&document.getElementById('englishDraftStatus').textContent==='草稿已保存在本机'");
    await probe.wait(`document.getElementById('englishWritingInput').value===${JSON.stringify(remoteText)}&&!document.getElementById('englishReviewContextNote').hidden`);
    assert.equal(await probe.evaluate("document.getElementById('englishReviewAnswer').textContent"), completedAnswer);
    assert.equal(await probe.inspect("globalThis.__englishContextFixture.calls"), 2, "A remote draft update only changes the context label");
    await popup.native("(()=>{win.setSize(440,540);return true;})()");
    await popup.wait("innerWidth<=440");
    assert.equal(await popup.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), true);
    await popup.evaluate("document.getElementById('englishReviewPanel').scrollIntoView({block:'center',behavior:'instant'});true");
    await popup.capture("outdated-feedback-narrow");
    await probe.evaluate("document.getElementById('englishReviewPanel').scrollIntoView({block:'center',behavior:'instant'});true");
    await probe.capture("remote-draft-feedback");

    await probe.inspect("globalThis.__englishContextFixture.mode='hold';true");
    await probe.click("#englishReview");
    await probe.wait("document.getElementById('englishReviewAnswer').textContent==='隔离测试点评：'&&!document.getElementById('englishStopReview').hidden");
    await probe.click("#englishStopReview");
    await probe.wait("document.getElementById('englishStopReview').hidden");
    assert.equal(await probe.evaluate("document.getElementById('englishReviewContextNote').hidden"), true);
    await probe.type("#englishWritingInput", "I will practice again tomorrow.");
    await probe.wait("document.getElementById('englishReviewPanel').dataset.contextState==='outdated'");
    assert.equal(await probe.evaluate("document.getElementById('englishReviewAnswer').textContent"), "隔离测试点评：", "Stopped partial feedback stays available for comparison");
    assert.equal(await probe.inspect("globalThis.__englishContextFixture.calls"), 3);

    await probe.inspect("globalThis.__englishContextFixture.mode='error';true");
    await probe.click("#englishReview");
    await probe.wait("!document.getElementById('englishRetryReview').hidden");
    assert.equal(await probe.evaluate("document.getElementById('englishReviewContextNote').hidden"), true);
    await probe.type("#englishWritingInput", "I want to write a short email.");
    await probe.wait("document.getElementById('englishReviewPanel').dataset.contextState==='outdated'&&document.getElementById('englishRetryReview').hidden");
    assert.equal(await probe.evaluate("document.getElementById('englishReviewAnswer').textContent"), "隔离测试点评：", "Failed partial feedback also keeps its original context");
    assert.equal(await probe.evaluate("document.getElementById('englishReview').textContent"), "重新点评");
    assert.equal(await probe.inspect("globalThis.__englishContextFixture.calls"), 4);
    await probe.click("#englishTab-email");
    await probe.wait("document.getElementById('englishTab-email').getAttribute('aria-selected')==='true'");
    assert.equal(await probe.evaluate("document.getElementById('englishReviewPanel').hidden&&document.getElementById('englishReviewPanel').dataset.contextState==='none'"), true, "Switching exercises clears the previous context");
    assert.equal((await probe.evaluate("window.siteNest.getEnglishLearning()")).progress.totalCount, 0, "Feedback context does not add practice records");
    await probe.quit();
  } catch (error) {
    console.error(error.stack);
    if (popup) try { await popup.capture("review-context-failure"); } catch {}
    if (probe) try { await probe.capture("review-context-failure"); } catch {}
    throw error;
  } finally {
    await probe?.close();
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-english-review-context-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
