const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const root = path.resolve(__dirname, "../.."), pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test("media preserves applied filters and note edits through delayed reads, failures and stop retries", { timeout: 90000 }, async t => {
  const temporaryRoot = await fs.realpath(os.tmpdir());
  const profile = await fs.mkdtemp(path.join(temporaryRoot, "qiye-media-continuity-"));
  const state = createInitialState({ defaultSites: [] });
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts"); await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1060", QIYE_CAPTURE_HEIGHT: "760" },
  });
  let log = "", exited = false, cdp, inspector;
  child.stdout.on("data", chunk => { log += chunk; }); child.stderr.on("data", chunk => { log += chunk; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 80000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, "media-continuity.log"), log);
    assert.equal(path.dirname(path.resolve(profile)), temporaryRoot);
    assert.ok(path.basename(profile).startsWith("qiye-media-continuity-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  let target, mainURL;
  for (let i = 0; i < 220; i++) {
    assert.equal(exited, false, log);
    const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1]; mainURL = log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
    if (ws && mainURL) { const targets = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json(); target = targets.find(item => /renderer[\\/]index\.html/.test(item.url)); if (target) break; }
    await pause(80);
  }
  assert.ok(target && mainURL, log); cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
  const evaluate = async (connection, expression) => { const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value; };
  const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
  const wait = async expression => { for (let i = 0; i < 220; i++) { if (await read(expression)) return; await pause(40); } throw Error(`Timed out: ${expression}; ${await read("document.getElementById('mediaListStatus').textContent")}`); };
  const edit = (id, value) => read(`(()=>{const field=document.getElementById(${JSON.stringify(id)});field.value=${JSON.stringify(value)};field.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  const click = id => read(`document.getElementById(${JSON.stringify(id)}).click();true`);
  const submit = () => read("document.getElementById('mediaFilters').requestSubmit();true");
  const capture = async name => { const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `${name}.png`), Buffer.from(image.data, "base64")); };
  await cdp.call("Page.bringToFront");
  await wait("typeof appInitialization !== 'undefined'"); await read("appInitialization.then(()=>true)");
  await wait("document.readyState==='complete' && typeof window.siteNestMediaLibrary?.activate==='function'");
  const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath})");
  assert.equal(path.resolve(identity.profile), path.resolve(profile));
  if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
  await main(`(()=>{
    const ipc=process.mainModule.require('electron').ipcMain;
    globalThis.__mediaProbe={mode:'pass',calls:[],release:[],fileHold:'',fileRelease:[],noteHold:false,noteFail:false,noteRelease:[],deleteHold:false,deleteRelease:[],notes:[],cancelFail:true,
      items:Array.from({length:55},(_,i)=>({id:'video-'+i,kind:'video',status:'completed',title:'隔离视频 '+i,author:i<3?'特别作者':'普通作者',tags:[],createdAt:'2026-10-15T00:00:00Z',transcript:'测试逐字稿',summary:''}))};
    ipc.removeHandler('media:library');ipc.handle('media:library',async(event,input)=>{
      const p=__mediaProbe;p.calls.push(input);const item=p.items.find(row=>row.id===input.id);
      if(input.action==='list'){
        if(input.limit===20&&p.mode==='hold')await new Promise(resolve=>p.release.push(resolve));
        if(input.limit===20&&p.mode==='fail')throw Error('Isolated failure C:\\fixture\\internal.json');
        let items=p.items.filter(row=>input.kind!=='offline');
        if(input.author)items=items.filter(row=>row.author.includes(input.author));
        if(input.query)items=items.filter(row=>row.title.includes(input.query));
        return {items:items.slice(input.offset||0,(input.offset||0)+input.limit),total:items.length};
      }
      if(['file-check','file-relocate'].includes(input.action)&&p.fileHold===input.action)await new Promise(resolve=>p.fileRelease.push(resolve));
      if(input.action==='file-relocate')return {item,relocated:true};
      if(input.action==='detail'||input.action==='file-check')return {item,notes:p.notes.filter(note=>note.itemId===input.id),fileState:{status:'available'}};
      if(input.action==='note-save'){
        if(p.noteHold)await new Promise(resolve=>p.noteRelease.push(resolve));
        if(p.noteFail)throw Error('隔离笔记保存失败');
        let note=p.notes.find(row=>row.id===input.noteId);
        if(note)Object.assign(note,{text:input.text,seconds:input.seconds});else{note={id:'note-'+p.notes.length,itemId:input.id,text:input.text,seconds:input.seconds};p.notes.push(note);}
        return {note,notes:p.notes.filter(row=>row.itemId===input.id)};
      }
      if(input.action==='note-delete'){if(p.deleteHold)await new Promise(resolve=>p.deleteRelease.push(resolve));p.notes=p.notes.filter(note=>note.id!==input.noteId);return {notes:p.notes.filter(row=>row.itemId===input.id)};}
      if(input.action==='transcript-save'){item.transcript=input.text;return {item};}
      if(input.action==='summarize'){p.summaryId=input.requestId;event.sender.send('media:summary-progress',{requestId:input.requestId,text:'已收到部分总结'});await new Promise(resolve=>p.finishSummary=resolve);item.summaryDraft='已停止，以下为未完成总结：已收到部分总结';item.summaryDraftStatus='cancelled';return {item,cancelled:true};}
      if(input.action==='summary-cancel'){if(p.cancelFail){p.cancelFail=false;throw Error('隔离停止请求失败');}p.finishSummary?.();return {cancelled:true};}
      return {};
    });return true;
  })()`);
  const listCalls = () => main("__mediaProbe.calls.filter(call=>call.action==='list'&&call.limit===20)");
  const noteSubmit = () => read("document.getElementById('mediaNoteForm').requestSubmit();true");
  await read("navigateTo('media');true"); await wait("document.getElementById('mediaPageInfo').textContent==='1–20 / 55 条'");
  await edit("mediaAuthor", "特别作者");
  assert.match(await read("document.getElementById('mediaFilterHint').textContent"), /筛选已修改/);
  let count = (await listCalls()).length;
  await main("process.mainModule.require('electron').BrowserWindow.getAllWindows()[0].webContents.send('media:changed',{});true");
  for (let i=0;i<50&&(await listCalls()).length===count;i++) await pause(30);
  assert.equal((await listCalls()).at(-1).author, "", "Background progress does not apply unfinished advanced filters");
  await wait("document.getElementById('mediaList').getAttribute('aria-busy')==='false'");
  count = (await listCalls()).length; await main("__mediaProbe.mode='hold';true");
  await read("document.getElementById('mediaNext').click();document.getElementById('mediaNext').click();true");
  await wait("document.getElementById('mediaList').inert");
  assert.equal((await listCalls()).length,count+1); assert.equal((await listCalls()).at(-1).offset,20);
  assert.equal(await read("document.getElementById('mediaPageInfo').textContent"), "1–20 / 55 条");
  await capture("media-list-loading");
  await main("__mediaProbe.mode='pass';__mediaProbe.release.splice(0).forEach(resolve=>resolve());true");
  await wait("document.getElementById('mediaPageInfo').textContent==='21–40 / 55 条'");
  await main("__mediaProbe.mode='fail';true"); await click("mediaNext");
  await wait("!document.getElementById('mediaRetryList').hidden");
  assert.equal(await read("document.getElementById('mediaPageInfo').textContent"), "21–40 / 55 条");
  assert.doesNotMatch(await read("document.getElementById('mediaListStatus').textContent"), /fixture|internal|invoke/);
  await capture("media-list-retry");
  count=(await listCalls()).length;
  await main("process.mainModule.require('electron').BrowserWindow.getAllWindows()[0].webContents.send('media:changed',{});true"); await pause(400);
  assert.equal((await listCalls()).length,count,"Background events do not repeatedly retry a failed request");
  await main("__mediaProbe.mode='pass';true"); await click("mediaRetryList");
  await wait("document.getElementById('mediaPageInfo').textContent==='41–55 / 55 条'");
  await submit(); await wait("document.getElementById('mediaPageInfo').textContent==='1–3 / 3 条'");
  await click("mediaResetFilters"); await wait("document.getElementById('mediaPageInfo').textContent==='1–20 / 55 条'");
  await edit("mediaDateFrom","2026-10-16"); await edit("mediaDateTo","2026-10-15");
  count=(await listCalls()).length; await submit();
  assert.equal((await listCalls()).length,count); assert.equal(await read("document.getElementById('mediaDateTo').validity.customError"),true);
  await click("mediaResetFilters"); await wait("document.getElementById('mediaList').getAttribute('aria-busy')==='false'");
  // A slow global-search opening must not reclaim detail after a newer opening.
  await main("__mediaProbe.mode='hold';true");
  await read("window.siteNestMediaLibrary.openItem('video-4','video');true"); await wait("document.getElementById('mediaList').getAttribute('aria-busy')==='true'");
  await read("window.siteNestMediaLibrary.openItem('video-5','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 5'");
  await main("__mediaProbe.mode='pass';__mediaProbe.release.splice(0).forEach(resolve=>resolve());true");
  await wait("document.getElementById('mediaList').getAttribute('aria-busy')==='false'"); await pause(100);
  assert.equal(await read("document.getElementById('mediaDetailTitle').textContent"),"隔离视频 5");
  await main("__mediaProbe.mode='hold';true");
  await read("window.siteNestMediaLibrary.openItem('video-6','video');true"); await wait("document.getElementById('mediaList').getAttribute('aria-busy')==='true'");
  await click("mediaCloseDetail");
  await main("__mediaProbe.mode='pass';__mediaProbe.release.splice(0).forEach(resolve=>resolve());true");
  await wait("document.getElementById('mediaList').getAttribute('aria-busy')==='false'"); await pause(100);
  assert.equal(await read("document.getElementById('mediaDetail').hidden"),true,"Closing detail cancels an unfinished opening");
  await main("__mediaProbe.mode='hold';true");
  await read("window.siteNestMediaLibrary.openItem('video-7','video');true"); await wait("document.getElementById('mediaList').getAttribute('aria-busy')==='true'");
  await read("navigateTo('sites');true");
  await main("__mediaProbe.mode='pass';__mediaProbe.release.splice(0).forEach(resolve=>resolve());true");
  await wait("document.getElementById('mediaList').getAttribute('aria-busy')==='false'"); await pause(100);
  assert.equal(await read("document.getElementById('sitesPage').classList.contains('is-visible') && document.getElementById('mediaDetail').hidden"),true,"Leaving media cancels an unfinished opening");
  for (const [action, label] of [["file-check", "重新检查文件"], ["file-relocate", "重新定位原文件"]]) {
    await read("window.siteNestMediaLibrary.openItem('video-9','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 9'");
    await edit("mediaNoteText", `${action} 后要保留的草稿`);
    await read("window.siteNestMediaLibrary.openItem('video-8','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 8'");
    const previousDetails = await main("__mediaProbe.calls.filter(call=>call.action==='detail'&&call.id==='video-8').length");
    await main(`__mediaProbe.fileHold=${JSON.stringify(action)};true`);
    await read(`[...document.querySelectorAll('#mediaFileRecovery button')].find(button=>button.textContent===${JSON.stringify(label)}).click();true`);
    for (let i=0;i<100 && !(await main("__mediaProbe.fileRelease.length"));i++) await pause(20);
    assert.equal(await main("__mediaProbe.fileRelease.length"),1);
    await main("__mediaProbe.mode='hold';true");
    await read("window.siteNestMediaLibrary.openItem('video-9','video');true"); await wait("document.getElementById('mediaList').getAttribute('aria-busy')==='true'");
    await main("__mediaProbe.fileHold='';__mediaProbe.fileRelease.splice(0).forEach(resolve=>resolve());true");
    await wait(action === "file-check" ? "document.getElementById('mediaStatus').textContent==='本地文件可访问。'" : "document.getElementById('mediaStatus').textContent.includes('文件位置已更新')");
    assert.equal(await main("__mediaProbe.calls.filter(call=>call.action==='detail'&&call.id==='video-8').length"),previousDetails,"Late file maintenance cannot create a fresh navigation intent for the previous item");
    await main("__mediaProbe.mode='pass';__mediaProbe.release.splice(0).forEach(resolve=>resolve());true");
    await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 9'");
    assert.equal(await read("document.getElementById('mediaNoteText').value"),`${action} 后要保留的草稿`);
  }
  await read("window.siteNestMediaLibrary.openItem('video-0','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 0'");
  await edit("mediaNoteText","先提交的笔记"); await edit("mediaNoteSeconds","12");
  await main("__mediaProbe.noteHold=true;true");
  const detailsBefore=await main("__mediaProbe.calls.filter(call=>call.action==='detail').length");
  await noteSubmit(); await noteSubmit();
  assert.equal(await main("__mediaProbe.calls.filter(call=>call.action==='note-save').length"),1);
  await edit("mediaNoteText","保存期间新写的内容"); await edit("mediaNoteSeconds","18");
  await main("__mediaProbe.noteHold=false;__mediaProbe.noteRelease.splice(0).forEach(resolve=>resolve());true");
  await wait("!document.getElementById('mediaSaveNote').disabled && document.querySelectorAll('.media-note').length===1");
  assert.equal(await read("document.getElementById('mediaNoteText').value"),"保存期间新写的内容");
  assert.equal(await main("__mediaProbe.calls.filter(call=>call.action==='detail').length"),detailsBefore,"Save consumes returned notes without a second potentially failing detail read");
  await capture("media-note-edit-retained");
  await main("__mediaProbe.noteFail=true;true"); await noteSubmit();
  await wait("!document.getElementById('mediaSaveNote').disabled && document.getElementById('mediaStatus').textContent.includes('保存失败')");
  assert.equal(await read("document.getElementById('mediaNoteText').value"),"保存期间新写的内容");
  await main("__mediaProbe.noteFail=false;__mediaProbe.noteHold=true;true"); await noteSubmit();
  await read("window.siteNestMediaLibrary.openItem('video-1','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 1'");
  await edit("mediaNoteText","另一个视频的草稿");
  await main("__mediaProbe.noteHold=false;__mediaProbe.noteRelease.splice(0).forEach(resolve=>resolve());true");
  await pause(150);
  assert.equal(await read("document.getElementById('mediaNoteText').value"),"另一个视频的草稿");
  assert.equal(await read("document.querySelectorAll('.media-note').length"),0);
  await read("window.siteNestMediaLibrary.openItem('video-0','video');true"); await wait("document.querySelectorAll('.media-note').length===2");
  assert.equal(await read("document.getElementById('mediaNoteText').value"),"","A saved draft does not reappear as an unsaved duplicate after revisiting");
  const deleteDetails=await main("__mediaProbe.calls.filter(call=>call.action==='detail').length");
  await read("[...document.querySelectorAll('.media-note button')].find(button=>button.textContent==='删除').click();true");
  await wait("[...document.querySelectorAll('.media-note button')].some(button=>button.textContent==='确认删除'&&!button.disabled)");
  await main("__mediaProbe.deleteHold=true;true");
  await read("[...document.querySelectorAll('.media-note button')].find(button=>button.textContent==='确认删除').click();true");
  await wait("document.getElementById('mediaSaveNote').disabled");
  await read("window.siteNestMediaLibrary.openItem('video-1','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 1'");
  await read("window.siteNestMediaLibrary.openItem('video-0','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 0'");
  await edit("mediaNoteText","删除期间新输入的内容");
  await main("__mediaProbe.deleteHold=false;__mediaProbe.deleteRelease.splice(0).forEach(resolve=>resolve());true");
  await wait("document.querySelectorAll('.media-note').length===1 && !document.getElementById('mediaSaveNote').disabled");
  assert.equal(await read("document.getElementById('mediaNoteText').value"),"删除期间新输入的内容");
  assert.equal(await main("__mediaProbe.calls.filter(call=>call.action==='detail').length"),deleteDetails+2,"Deletion uses returned notes even after leaving and reopening the item");
  // Returning to A while A's save is in flight must acknowledge that save once.
  await read("window.siteNestMediaLibrary.openItem('video-2','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 2'");
  await edit("mediaNoteText","切换回来仍只保存一次"); await main("__mediaProbe.noteHold=true;true"); await noteSubmit();
  await read("window.siteNestMediaLibrary.openItem('video-3','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 3'");
  await read("window.siteNestMediaLibrary.openItem('video-2','video');true"); await wait("document.getElementById('mediaDetailTitle').textContent==='隔离视频 2'");
  assert.equal(await read("document.getElementById('mediaSaveNote').disabled"),true);
  await main("__mediaProbe.noteHold=false;__mediaProbe.noteRelease.splice(0).forEach(resolve=>resolve());true");
  await wait("!document.getElementById('mediaSaveNote').disabled && document.querySelectorAll('.media-note').length===1");
  assert.equal(await read("document.getElementById('mediaNoteText').value"),"");
  assert.equal(await main("__mediaProbe.calls.filter(call=>call.action==='note-save'&&call.id==='video-2').length"),1);
  await click("mediaSummarize"); await wait("!document.getElementById('mediaStopSummary').hidden && document.getElementById('mediaSummaryDraft').textContent.includes('已收到部分总结')");
  await click("mediaStopSummary"); await wait("document.getElementById('mediaStopSummary').textContent==='重试停止'");
  assert.equal(await read("document.getElementById('mediaStopSummary').disabled"),false);
  await capture("media-summary-stop-retry");
  await click("mediaStopSummary"); await wait("document.getElementById('mediaStopSummary').hidden");
  assert.equal(await main("__mediaProbe.calls.filter(call=>call.action==='summary-cancel').length"),2);
  assert.equal(await read("document.documentElement.scrollWidth<=innerWidth"),true);
  await main("process.mainModule.require('electron').app.quit();true"); inspector.close(); inspector=null;
});
