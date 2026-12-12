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
const first = "11111111-1111-4111-8111-111111111111", second = "22222222-2222-4222-8222-222222222222", longVideo = "33333333-3333-4333-8333-333333333333";
const key = id => ({ kind: "media", workspaceId: "personal", id });

test("media restores real local playback across restarts and locates search matches without executing content", { timeout: 150000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-media-playback-"));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  await fs.mkdir(artifacts, { recursive: true });
  await fs.writeFile(path.join(profile, "site-nest-data.json"), json(createInitialState({ defaultSites: [] })));
  const sessions = [];
  t.after(async () => {
    for (const session of sessions) {
      session.cdp?.close(); session.inspector?.close();
      if (!session.exited) session.child.kill();
      await Promise.race([session.exit, pause(5000)]);
      await fs.writeFile(path.join(artifacts, `media-playback-${session.number}.log`), session.log);
    }
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot);
    assert.ok(path.basename(profile).startsWith("qiye-media-playback-"));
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
    await session.read("(()=>{const original=showToast;window.__mediaPlaybackErrors=[];showToast=(title,detail,type,...rest)=>{if(type==='error')window.__mediaPlaybackErrors.push({title,detail});return original(title,detail,type,...rest)};return true})()");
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

  const wav = Buffer.alloc(44 + 80 * 8000 * 2);
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
  const file = path.join(profile,'isolated-playback.wav'); await fs.writeFile(file,wav);
  let current;
  try {
    current = await launch();
    await current.main(`(()=>{
      const store=__mediaContentService.getStore();
      store.upsertItem({id:${json(first)},kind:'video',status:'completed',title:'隔离资料甲',workspaceId:'personal',filePath:${json(file)},transcript:${json('[0:03] 第一段介绍\n[0:17] 字幕中的核验位置\n[1:00] 结束介绍')},summary:'保留的完整总结'});
      store.upsertItem({id:${json(second)},kind:'offline',status:'completed',title:'隔离网页乙',workspaceId:'personal',transcript:${json('正文第一段\n' + Array(30).fill('这里是不会匹配的中间正文。').join('\n') + '\n正文命中位置 <img src=x onerror=alert(1)>\n最后一段')}});
      store.addNote(${json(first)},{seconds:35,text:'笔记中的关键核对点 <img src=x onerror=alert(1)>'});return true;
    })()`);
    await current.main(`__mediaContentService.getStore().upsertItem({id:${json(longVideo)},kind:'video',status:'completed',title:'长字幕隔离视频',workspaceId:'personal',filePath:${json(file)},transcript:${json(Array.from({length:240},(_,i)=>`[${Math.floor(i/60)}:${String(i%60).padStart(2,'0')}] 字幕编号 ${i}`).join('\n'))}});true`);
    await current.open(first);
    await current.wait("document.getElementById('mediaPlayer').readyState>=1 && document.getElementById('mediaPlayer').duration===80");
    await current.read("document.getElementById('mediaPlayer').muted=true;document.getElementById('mediaPlayer').currentTime=25;true");
    await current.wait("!document.getElementById('mediaPlayer').seeking");
    await current.read("window.siteNestMediaLibrary.flushDrafts()");
    assert.equal((await current.item(first)).item.playback.seconds,25);
    await current.quit();
    current = await launch(); await current.open(first);
    await current.wait("!document.getElementById('mediaContinuePlayback').disabled");
    assert.match(await current.read("document.getElementById('mediaResumeText').textContent"),/0:25/);
    assert.equal(await current.read("document.getElementById('mediaResume').hidden"),false);
    await current.shot('media-resume-after-restart');
    await current.read("document.getElementById('mediaPlayer').muted=true;true");
    await current.click('#mediaContinuePlayback');
    await current.wait("document.getElementById('mediaPlayer').currentTime>=25 && !document.getElementById('mediaPlayer').paused");
    await current.read("document.getElementById('mediaPlayer').pause();true");
    assert.equal(await current.read("document.getElementById('mediaResume').hidden"),true);
    await current.open(first); await current.wait("!document.getElementById('mediaContinuePlayback').disabled");
    await current.click('#mediaRestartPlayback');
    await current.wait("document.getElementById('mediaPlayer').currentTime<2 && !document.getElementById('mediaPlayer').paused");
    await current.read("document.getElementById('mediaPlayer').pause();true");
    const search = await current.read("window.siteNest.searchLibrary('关键核对点')");
    const noteHit = search.media.find(item=>item.id===first);
    assert.equal(noteHit.match.field,'note');assert.equal(noteHit.match.seconds,35);assert.match(noteHit.match.excerpt,/关键核对点/);
    await current.read(`window.siteNestMediaLibrary.openItem(${json(first)},'video',${json({query:'关键核对点',match:noteHit.match})})`);
    await current.wait("document.querySelector('#mediaNotes mark')?.textContent==='关键核对点'");
    assert.equal(await current.read("document.querySelectorAll('#mediaNotes img').length"),0);
    await current.wait("document.getElementById('mediaPlayer').readyState>=1");
    await current.shot('media-search-note');
    await current.click('#mediaSearchMatch button');
    await current.wait("document.getElementById('mediaPlayer').currentTime===35 && !document.getElementById('mediaPlayer').seeking");
    const subtitleHit = (await current.read("window.siteNest.searchLibrary('核验位置')")).media.find(item=>item.id===first);
    assert.equal(subtitleHit.match.seconds,17);
    await current.read(`window.siteNestMediaLibrary.openItem(${json(first)},'video',${json({query:'核验位置',match:subtitleHit.match})})`);
    assert.equal(await current.read("document.getElementById('mediaTranscript').value.slice(document.getElementById('mediaTranscript').selectionStart,document.getElementById('mediaTranscript').selectionEnd)"),'核验位置');
    assert.equal(await current.read("document.getElementById('mediaCues').open"),true);
    await current.wait("document.getElementById('mediaPlayer').readyState>=1");
    await current.click('.media-cue[data-seconds="17"] button');
    await current.wait("document.getElementById('mediaPlayer').currentTime===17");
    await current.shot('media-search-subtitle');
    assert.deepEqual(await current.read("window.__mediaPlaybackErrors"),[],"Playback navigation must not produce an error toast");
    const offlineHit = (await current.read("window.siteNest.searchLibrary('正文命中位置')")).media.find(item=>item.id===second);
    assert.equal(offlineHit.match.field,'offline');
    await current.read(`window.siteNestMediaLibrary.openItem(${json(second)},'offline',${json({query:'正文命中位置',match:offlineHit.match})})`);
    assert.equal(await current.read("document.querySelector('#mediaOfflineText mark').textContent"),'正文命中位置');
    assert.equal(await current.read("document.querySelectorAll('#mediaOfflineText img').length"),0);
    const visible = await current.read("(()=>{const r=document.querySelector('#mediaOfflineText mark').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()");
    assert.equal(visible,true);await current.shot('media-search-offline');
    const lateHit = (await current.read("window.siteNest.searchLibrary('字幕编号 205')")).media.find(item=>item.id===longVideo);
    await current.read(`window.siteNestMediaLibrary.openItem(${json(longVideo)},'video',${json({query:'字幕编号 205',match:lateHit.match})})`);
    assert.equal(await current.read("document.querySelector('#mediaCues .media-cue span').textContent"),'字幕编号 200');
    assert.equal(await current.read("document.querySelectorAll('#mediaCues .media-cue').length"),40);
    await current.click('#mediaCuesStart');
    assert.equal(await current.read("document.querySelector('#mediaCues .media-cue span').textContent"),'字幕编号 0');
    assert.equal(await current.read("document.querySelectorAll('#mediaCues .media-cue').length"),100);
    await current.open(first);await current.wait("!document.getElementById('mediaContinuePlayback').disabled");
    await current.click('#mediaContinuePlayback');
    await current.read("document.getElementById('mediaPlayer').currentTime=79.8;true");
    await current.wait("document.getElementById('mediaPlayer').ended");
    await current.read("window.siteNestMediaLibrary.flushDrafts()");
    assert.equal((await current.item(first)).item.playback.completed,true);
    assert.equal((await current.item(first)).item.playback.seconds,0);
    await current.open(first);await current.wait("!document.getElementById('mediaContinuePlayback').disabled");
    assert.equal(await current.read("document.getElementById('mediaResume').hidden"),true);
    assert.equal((await current.item(first)).item.summary,'保留的完整总结');
    assert.deepEqual(await current.read("window.__mediaPlaybackErrors"),[],"Normal playback and search navigation must remain free of error toasts");
    await fs.writeFile(path.join(artifacts,'media-playback-search-result.json'),json({passed:true,isolated:true,launches:sessions.length,identity:current.identity,realMediaProtocol:true,resumeAfterRestart:true,startOver:true,completedCleared:true,noteSeek:true,subtitleSeek:true,offlineHighlight:true,htmlEscaped:true,noSpuriousPlaybackErrors:true,lateCueReturnToStart:true}));
    await current.quit();
  } catch(error) {
    if(current?.cdp)try{await current.shot('media-playback-failure')}catch{}
    throw error;
  }
});
