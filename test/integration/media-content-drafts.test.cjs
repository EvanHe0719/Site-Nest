const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");

const root = path.resolve(__dirname, "../..");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const json = JSON.stringify;
const first = "media-draft-first", second = "media-draft-second";
const key = id => ({ kind: "media", workspaceId: "personal", id });

test("media protects successful summaries and restores encrypted drafts across full application restarts", { timeout: 150000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-media-content-"));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  await fs.mkdir(artifacts, { recursive: true });
  await fs.writeFile(path.join(profile, "site-nest-data.json"), json(createInitialState({ defaultSites: [] })));
  const sessions = [];
  t.after(async () => {
    for (const session of sessions) {
      session.cdp?.close(); session.inspector?.close();
      if (!session.exited) session.child.kill();
      await Promise.race([session.exit, pause(5000)]);
      await fs.writeFile(path.join(artifacts, `media-content-${session.number}.log`), session.log);
    }
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot);
    assert.ok(path.basename(profile).startsWith("qiye-media-content-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  const launch = async () => {
    const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
    const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]),
      "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], {
      cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true",
        QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1060", QIYE_CAPTURE_HEIGHT: "920" },
    });
    const session = { child, number: sessions.length + 1, log: "", exited: false };
    sessions.push(session);
    child.stdout.on("data", chunk => { session.log += chunk; });
    child.stderr.on("data", chunk => { session.log += chunk; });
    child.once("error", error => { session.spawnError = error; });
    session.exit = new Promise(resolve => child.once("exit", code => { session.exited = true; resolve(code); }));
    let target, mainURL;
    for (let i = 0; i < 240; i++) {
      if (session.spawnError) throw session.spawnError;
      assert.equal(session.exited, false, session.log);
      const ws = session.log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      mainURL = session.log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (ws && mainURL) {
        const pages = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json();
        target = pages.find(page => /renderer[\\/]index\.html/.test(page.url));
        if (target) break;
      }
      await pause(60);
    }
    assert.ok(target && mainURL, session.log);
    session.cdp = await connectCdp(target.webSocketDebuggerUrl);
    session.inspector = await connectCdp(mainURL);
    const evaluate = async (connection, expression) => {
      const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
      return result.result?.value;
    };
    session.read = expression => evaluate(session.cdp, expression);
    session.main = expression => evaluate(session.inspector, expression);
    session.wait = async (expression, inMain = false) => {
      for (let i = 0; i < 240; i++) {
        if (await (inMain ? session.main(expression) : session.read(expression))) return;
        await pause(35);
      }
      throw new Error(`Timed out: ${expression}`);
    };
    session.click = async selector => {
      await session.read(`document.querySelector(${json(selector)}).scrollIntoView({block:'center',behavior:'instant'});true`);
      await pause(35);
      const point = await session.read(`(()=>{const e=document.querySelector(${json(selector)});if(!e||e.disabled||!e.checkVisibility())return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null})()`);
      assert.ok(point, `Click target must be visible and unobscured: ${selector}`);
      for (const type of ["mousePressed", "mouseReleased"]) await session.cdp.call("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
    };
    session.edit = async (id, value) => {
      await session.click("#" + id);
      await session.read(`document.getElementById(${json(id)}).select();true`);
      await session.cdp.call("Input.insertText", { text: value });
    };
    session.open = async id => {
      await session.read(`void window.siteNestMediaLibrary.openItem(${json(id)},'video');true`);
      await session.wait(`document.getElementById('mediaDetailTitle').textContent===${json(id === first ? "隔离资料甲" : "隔离资料乙")}`);
    };
    session.draft = id => session.read(`window.siteNest.getFormDraft(${json(key(id))})`);
    session.item = id => session.read(`window.siteNest.mediaLibrary({action:'detail',id:${json(id)}})`);
    session.shot = async name => {
      const image = await session.cdp.call("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(path.join(artifacts, name + ".png"), Buffer.from(image.data, "base64"));
    };
    session.quit = async () => {
      await session.main("setImmediate(()=>process.mainModule.require('electron').app.quit());true");
      session.inspector.close(); session.inspector = null;
      await Promise.race([session.exit, pause(10000)]);
      assert.equal(session.exited, true, "The application must fully exit before reusing its profile");
      session.cdp.close(); session.cdp = null;
    };
    await session.cdp.call("Page.bringToFront");
    await session.wait("typeof appInitialization!=='undefined'");
    await session.read("appInitialization.then(()=>true)");
    await session.wait("document.readyState==='complete' && typeof window.siteNestMediaLibrary?.openItem==='function'");
    const identity = await session.main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath,version:process.mainModule.require('electron').app.getVersion()})");
    assert.equal(path.resolve(identity.profile), path.resolve(profile));
    assert.equal(identity.version, require("../../package.json").version);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
    session.identity = identity;
    // Capture the real service instance; the store, IPC handler and renderer remain production code.
    await session.main(`(()=>{
      const appPath=process.mainModule.require('electron').app.getAppPath();
      const prototype=process.mainModule.require(process.mainModule.require('node:path').join(appPath,'electron/media/library-service.cjs')).MediaLibraryService.prototype;
      const original=prototype.handle;
      prototype.handle=function(...args){globalThis.__mediaContentService=this;return original.apply(this,args)};
      return true;
    })()`);
    await session.read("window.siteNest.mediaLibrary({action:'list',kind:'video',limit:20})");
    await session.wait("Boolean(globalThis.__mediaContentService)", true);
    return session;
  };

  let current;
  try {
    current = await launch();
    await current.main(`(()=>{
      const store=__mediaContentService.getStore();
      store.upsertItem({id:${json(first)},kind:'video',status:'completed',title:'隔离资料甲',workspaceId:'personal',tags:['原标签'],transcript:'原始字幕甲',summary:'此前完整成功的总结'});
      store.upsertItem({id:${json(second)},kind:'video',status:'completed',title:'隔离资料乙',workspaceId:'personal',tags:['乙标签'],transcript:'原始字幕乙'});
      globalThis.__mediaContentAI={mode:'fail',entered:0};
      __mediaContentService.getAI=()=>({run:async(_id,_action,_input,{signal,onDelta})=>{
        const state=__mediaContentAI;state.entered++;onDelta('这次生成的第一段');
        if(state.mode==='hold')await new Promise((resolve,reject)=>{
          state.finish=resolve;signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})),{once:true});
        });
        signal.throwIfAborted();
        if(state.mode==='fail')throw Object.assign(new Error('isolated fixture failure'),{code:'API_ERROR'});
        return {answer:'新的完整成功总结'};
      }});
      return true;
    })()`);
    await current.open(first);
    await current.wait("document.getElementById('mediaSummary').textContent==='此前完整成功的总结'");
    await current.click("#mediaSaveTranscript");
    await current.wait("!document.getElementById('mediaSaveTranscript').disabled");
    assert.equal((await current.item(first)).item.summary, "此前完整成功的总结", "Saving identical subtitles retains the prior success");
    assert.equal((await current.item(first)).item.summaryStale, false);
    await current.click("#mediaSummarize");
    await current.wait("document.getElementById('mediaSummaryDraft').textContent.includes('未完成总结') && document.getElementById('mediaStopSummary').hidden");
    assert.equal((await current.item(first)).item.summary, "此前完整成功的总结");
    assert.equal((await current.item(first)).item.summaryDraftStatus, "error");
    assert.equal(await current.read("document.getElementById('mediaSummary').textContent"), "此前完整成功的总结");
    await current.main("__mediaContentAI.mode='hold';true");
    await current.click("#mediaSummarize");
    await current.wait("__mediaContentAI.entered===2", true);
    await current.wait("!document.getElementById('mediaStopSummary').hidden");
    assert.equal(await current.read("document.getElementById('mediaSummary').textContent"), "此前完整成功的总结");
    await current.click("#mediaStopSummary");
    await current.wait("document.getElementById('mediaStopSummary').hidden");
    assert.equal((await current.item(first)).item.summaryDraftStatus, "cancelled");
    assert.equal((await current.item(first)).item.summary, "此前完整成功的总结");
    await current.shot("media-summary-preserved");
    await current.main("__mediaContentAI.mode='success';true");
    await current.click("#mediaSummarize");
    await current.wait("document.getElementById('mediaSummary').textContent.includes('新的完整成功总结')");
    assert.equal((await current.item(first)).item.summaryDraft, "");
    assert.equal((await current.item(first)).item.summaryStale, false);
    const successful = (await current.item(first)).item.summary;

    await current.edit("mediaTags", "新标签，学习");
    await current.edit("mediaTranscript", "跨重启未提交的字幕甲");
    await current.edit("mediaNoteSeconds", "19");
    await current.edit("mediaNoteText", "初始未提交笔记甲");
    // Delay only the next detail read; edits still made to the visible old detail must survive.
    await current.main(`(()=>{
      const service=__mediaContentService,original=service.detail.bind(service);
      globalThis.__mediaContentDetail={hold:true,entered:false};
      service.detail=async id=>{
        if(id===${json(second)}&&__mediaContentDetail.hold){
          __mediaContentDetail.entered=true;await new Promise(resolve=>__mediaContentDetail.release=resolve);
        }
        return original(id);
      };return true;
    })()`);
    await current.read(`void window.siteNestMediaLibrary.openItem(${json(second)},'video');true`);
    await current.wait("__mediaContentDetail.entered", true);
    await current.edit("mediaNoteText", "切换等待期间继续输入的笔记甲");
    await current.main("__mediaContentDetail.hold=false;__mediaContentDetail.release();true");
    await current.wait("document.getElementById('mediaDetailTitle').textContent==='隔离资料乙'");
    await current.edit("mediaNoteText", "资料乙保留的独立草稿");
    await current.open(first);
    await current.wait("document.getElementById('mediaNoteText').value==='切换等待期间继续输入的笔记甲'");
    assert.equal(await current.read("document.getElementById('mediaTranscript').value"), "跨重启未提交的字幕甲");
    assert.equal((await current.item(first)).item.transcript, "原始字幕甲", "Automatic drafts do not submit library content");
    assert.equal((await current.item(first)).item.summary, successful);
    await current.edit("mediaNoteText", "立即退出前最后输入的笔记甲");
    // Do not await a debounce or call a flush helper: the real quit path must retain the last input.
    await current.quit();

    current = await launch();
    await current.open(first);
    await current.wait("document.getElementById('mediaNoteText').value==='立即退出前最后输入的笔记甲'");
    assert.equal(await current.read("document.getElementById('mediaTags').value"), "新标签，学习");
    assert.equal(await current.read("document.getElementById('mediaTranscript').value"), "跨重启未提交的字幕甲");
    assert.equal(await current.read("document.getElementById('mediaNoteSeconds').value"), "19");
    assert.match(await current.read("document.getElementById('mediaDraftStatus').textContent"), /草稿|恢复/);
    assert.equal((await current.draft(first)).localOnly, true);
    const encrypted = await current.main(`(()=>{
      const row=__mediaContentService.getStore().db.prepare("SELECT payload FROM qiye_form_drafts WHERE kind='media' AND record_id=?").get(${json(first)});
      const text=Buffer.from(row.payload).toString('utf8');
      return {present:row.payload.length>0,plaintext:text.includes('立即退出前最后输入的笔记甲')||text.includes('跨重启未提交的字幕甲')};
    })()`);
    assert.deepEqual(encrypted, { present: true, plaintext: false });
    await current.shot("media-draft-restored");
    await current.click("#mediaTagsForm button[type=submit]");
    await current.wait("(async()=>{const d=await window.siteNest.mediaLibrary({action:'detail',id:'media-draft-first'});return d.item.tags.includes('新标签')})()");
    assert.equal(await current.read("document.getElementById('mediaNoteText').value"), "立即退出前最后输入的笔记甲", "Saving tags does not clear another field's draft");
    await current.click("#mediaSaveTranscript");
    await current.wait("(async()=>{const d=await window.siteNest.mediaLibrary({action:'detail',id:'media-draft-first'});return d.item.transcript==='跨重启未提交的字幕甲'})()");
    assert.equal((await current.item(first)).item.summary, successful);
    assert.equal((await current.item(first)).item.summaryStale, true, "Changed subtitles retain the prior summary and mark it stale");
    await current.click("#mediaSaveNote");
    await current.wait("document.querySelectorAll('.media-note').length===1 && document.getElementById('mediaNoteText').value===''");
    await current.wait("(async()=>!(await window.siteNest.getFormDraft({kind:'media',workspaceId:'personal',id:'media-draft-first'})).data)()");
    await current.open(second);
    await current.wait("document.getElementById('mediaNoteText').value==='资料乙保留的独立草稿'");
    await current.click("#mediaDiscardDraft");
    await current.wait("document.getElementById('mediaNoteText').value===''");
    assert.equal((await current.draft(second)).data, null);
    await current.open(first);
    await current.read("[...document.querySelectorAll('.media-note button')].find(button=>button.textContent==='编辑').click();true");
    await current.wait("document.getElementById('mediaNoteText').value==='立即退出前最后输入的笔记甲'");
    await current.edit("mediaNoteText", "现有笔记的未提交编辑");
    await current.quit();

    current = await launch();
    await current.open(first);
    await current.wait("document.getElementById('mediaNoteText').value==='现有笔记的未提交编辑'");
    assert.equal(await current.read("document.getElementById('mediaTags').value"), "新标签，学习");
    const restored = await current.draft(first);
    assert.equal(restored.data.values.noteId, (await current.item(first)).notes[0].id, "Editing an existing note restores its identity");
    assert.equal((await current.item(first)).notes.length, 1, "The saved note is not restored as a new duplicate");
    await current.click("#mediaDiscardDraft");
    await current.wait("(async()=>!(await window.siteNest.getFormDraft({kind:'media',workspaceId:'personal',id:'media-draft-first'})).data)()");
    await current.open(second);
    assert.equal(await current.read("document.getElementById('mediaNoteText').value"), "");
    assert.equal((await current.draft(second)).data, null, "Discarded drafts do not return after restart");
    await current.quit();

    current = await launch();
    await current.open(first);
    assert.equal((await current.draft(first)).data, null);
    assert.equal(await current.read("document.getElementById('mediaNoteText').value"), "", "Discarded edits do not return after restart");
    assert.equal((await current.item(first)).notes[0].text, "立即退出前最后输入的笔记甲", "Discarding edits retains the saved note");
    assert.equal((await current.item(first)).item.summary, successful);
    await current.shot("media-saved-content-after-restart");
    await fs.writeFile(path.join(artifacts, "media-content-drafts-result.json"), json({
      passed: true, isolated: true, launches: sessions.length, identity: current.identity,
      successfulSummaryPreserved: true, failedAndCancelledDraftsSeparate: true, staleSummaryRetained: true,
      encryptedDrafts: true, restartRecovery: true, delayedSwitchInputRetained: true, partialSaveRetained: true,
      existingNoteDraftIdentity: true, discardPersists: true, finalInputOnQuit: true,
    }));
    await current.quit();
  } catch (error) {
    if (current?.cdp) try { await current.shot("media-content-failure"); } catch { /* Preserve original failure. */ }
    throw error;
  }
});
