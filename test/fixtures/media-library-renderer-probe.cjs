const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { app, BrowserWindow } = require("electron");

const root = path.resolve(__dirname, "../..");
const profile = process.env.QIYE_TEST_USER_DATA;
if (!profile || !path.basename(profile).startsWith("qiye-media-renderer-")) throw new Error("An isolated renderer test profile is required");
app.setPath("userData", profile);
const wait = async (window, expression) => {
  const deadline = Date.now() + 7000;
  while (Date.now() < deadline) {
    if (await window.webContents.executeJavaScript(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 30));
  }
  throw new Error(`Timed out: ${expression}`);
};
const assertLayout = async (window, width) => {
  const geometry = await window.webContents.executeJavaScript(`(() => {
    const rect = selector => { const node = document.querySelector(selector), value = node.getBoundingClientRect(), style = getComputedStyle(node); return { x:value.x,y:value.y,right:value.right,bottom:value.bottom,width:value.width,height:value.height,row:style.gridRow,rows:style.gridTemplateRows,position:style.position }; };
    return { layout:rect('#mediaLayout'),list:rect('#mediaListPanel'),pagination:rect('.media-pagination'),detail:rect('#mediaDetail') };
  })()`);
  const a = geometry.pagination; const b = geometry.detail;
  assert.equal(a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y, false, `Pagination must not overlap detail at ${width}px: ${JSON.stringify(geometry)}`);
  if (width <= 1150) assert.ok(geometry.list.y >= geometry.detail.bottom + 10, `Narrow media detail and list need separate rows: ${JSON.stringify(geometry)}`);
};

app.whenReady().then(async () => {
  let window;
  try {
    const html = (await fs.readFile(path.join(root, "renderer/index.html"), "utf8"))
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
      .replace(/href="\.\/([^\"]+\.css)"/g, (_match, file) => `href="${pathToFileURL(path.join(root, "renderer", file)).href}"`);
    const htmlPath = path.join(profile, "media-test.html"); await fs.writeFile(htmlPath, html);
    window = new BrowserWindow({ width: 1480, height: 1020, show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, offscreen: true } });
    await window.loadFile(htmlPath);
    await window.webContents.executeJavaScript(`
      window.__mediaCalls = []; window.__summaryListener = null; window.__changeListener = null; window.__mediaDrafts = new Map();
      window.__items = [
        {id:'video-one',kind:'video',status:'completed',title:'城市漫步 <img src=x onerror=alert(1)>',author:'小林',tags:['旅行'],sourceUrl:'https://www.douyin.com/video/123',mimeType:'video/mp4',receivedBytes:12500000,totalBytes:12500000,createdAt:'2026-09-26T08:00:00Z',transcript:'城市街道与老建筑，适合慢慢走。',summary:'此前成功生成的城市漫步总结',summaryStale:false,summaryDraft:'',summaryDraftStatus:''},
        {id:'pending',kind:'video',status:'downloading',title:'成都：从街角开始的一天',author:'城市观察',tags:[],sourceUrl:'https://www.douyin.com/video/456',receivedBytes:5000000,totalBytes:20000000,speedBytesPerSecond:800000,createdAt:'2026-09-26T08:00:00Z'},
        {id:'offline-one',kind:'offline',status:'completed',title:'周末路线收藏',author:'旅行手记',tags:['待阅读'],mimeType:'text/plain',sourceUrl:'https://example.test/guide',createdAt:'2026-09-26T08:00:00Z'}
      ];
      window.__notes = [{id:'note-one',itemId:'video-one',seconds:12,text:'这里适合拍照'}];
      window.__duplicate = true;
      window.showToast = () => {};
      window.navigateTo = route => { window.__route = route; document.querySelectorAll('.local-page').forEach(node => node.classList.toggle('is-visible',node.dataset.page===route)); window.siteNestMediaLibrary?.activate(route); };
      window.siteNest = {
        getFormDraft: async key => structuredClone(window.__mediaDrafts.get(JSON.stringify(key)) || {data:null,revision:0,localOnly:true}),
        saveFormDraft: async ({key,revision,data}) => { const saved={data:structuredClone(data),revision:revision+1,localOnly:true};window.__mediaDrafts.set(JSON.stringify(key),saved);return{revision:saved.revision,localOnly:true}; },
        onMediaLibraryChanged: fn => { window.__changeListener = fn; },
        onMediaSummaryProgress: fn => { window.__summaryListener = fn; },
        mediaLibrary: async input => {
          window.__mediaCalls.push(input);
          const item = window.__items.find(entry=>entry.id===input.id);
          if(input.action==='list') {
            let items = window.__items.filter(entry=>input.kind==='download'?['video','download'].includes(entry.kind):entry.kind===input.kind);
            if(input.status) items=items.filter(entry=>entry.status===input.status);
            if(input.query) items=items.filter(entry=>entry.title.includes(input.query));
            return {items:items.slice(input.offset,input.offset+input.limit),total:items.length};
          }
          if(input.action==='detail'||input.action==='file-check') return {item:structuredClone(item),fileState:item.fileState,issue:item.issue,notes:structuredClone(window.__notes.filter(note=>note.itemId===input.id))};
          if(input.action==='file-relocate') { if(window.__relocateCancelled)return{cancelled:true}; if(window.__holdRelocate)await new Promise(resolve=>window.__releaseRelocate=resolve); item.fileState={status:'available'};item.issue=null;return{item,relocated:true}; }
          if(input.action==='resolve') { if(window.__resolveError) throw new Error('请先在栖页中打开并播放视频后重试'); return {token:'preview-token',title:'第一次去大理，留一段日落给自己',author:'漫步日记',thumbnail:'https://untrusted.test/tracking.jpg',formats:[{id:'hd',label:'高清 1080p'},{id:'sd',label:'流畅 720p'}]}; }
          if(input.action==='download') { if(window.__cancelSave)return{cancelled:true}; if(window.__duplicate&&!input.allowDuplicate)return{duplicate:window.__items[0]}; window.__items.push({id:'new-video',kind:'video',status:'queued',title:'第一次去大理，留一段日落给自己',author:'漫步日记',tags:[],createdAt:'2026-09-26T08:00:00Z'}); return {item:window.__items.at(-1)}; }
          if(input.action==='control') { item.status={pause:'paused',resume:'downloading',cancel:'cancelled',retry:'queued'}[input.operation]; return {item}; }
          if(input.action==='tags') { item.tags=input.tags; return{item}; }
          if(input.action==='note-save') { const existing=window.__notes.find(note=>note.id===input.noteId); if(existing)Object.assign(existing,{seconds:input.seconds,text:input.text}); else window.__notes.push({id:'note-'+window.__notes.length,itemId:input.id,seconds:input.seconds,text:input.text}); return {note:existing||window.__notes.at(-1),notes:structuredClone(window.__notes.filter(note=>note.itemId===input.id))}; }
          if(input.action==='note-delete') { window.__notes=window.__notes.filter(note=>note.id!==input.noteId); return{notes:structuredClone(window.__notes.filter(note=>note.itemId===input.id))}; }
          if(input.action==='transcript-save') { if(item.transcript!==input.text&&item.summary)item.summaryStale=true; item.transcript=input.text; return{item}; }
          if(input.action==='subtitle-import') { item.transcript='导入字幕：一个清晨，沿着河岸散步。'; if(item.summary)item.summaryStale=true; return{item}; }
          if(input.action==='offline-read') return {item,text:'周末路线：沿河散步，然后去老街。\\n<img src=x onerror=alert(1)> 这是纯文本。'};
          if(input.action==='offline-save') { return {item:window.__items[2]}; }
          if(input.action==='summary-cancel') { window.__summaryCancelled=true; if(window.__finishSummary){window.__finishSummary(); window.__finishSummary=null;} return{cancelled:true}; }
          if(input.action==='summarize') {
            window.__summaryCancelled=false;
            if(window.__summaryError) { item.summaryDraft='生成失败，以下为未完成总结\\n已收到的一部分文字'; item.summaryDraftStatus='error'; return{item,error:'连接中断'}; }
            window.__summaryListener({requestId:input.requestId,id:input.id,delta:'这段视频介绍了河岸散步路线。',status:'streaming'});
            await new Promise(resolve=>{window.__finishSummary=resolve;});
            if(window.__summaryCancelled) { item.summaryDraft='已停止，以下为未完成总结\\n这段视频介绍了河岸散步路线。'; item.summaryDraftStatus='cancelled'; return{item,cancelled:true}; }
            item.summary='这段视频介绍了河岸散步路线。'; item.summaryStale=false; item.summaryDraft=''; item.summaryDraftStatus=''; return{item};
          }
          return {};
        }
      };
      void 0;
    `);
    await window.webContents.executeJavaScript(await fs.readFile(path.join(root, "renderer/media-drafts.js"), "utf8"));
    await window.webContents.executeJavaScript(await fs.readFile(path.join(root, "renderer/media-library.js"), "utf8"));
    await window.webContents.executeJavaScript("navigateTo('media')");
    await wait(window, "document.querySelectorAll('.media-item').length === 2");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaAdvancedFilters').open"), false, "Advanced filters are collapsed for first use");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaAuthor').getBoundingClientRect().height"), 0, "First download does not expose author/date fields");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaStepLink').getAttribute('aria-current')"), "step");
    assert.equal(await window.webContents.executeJavaScript("document.querySelector('.media-item-copy img')===null"), true, "Untrusted video titles must remain text");
    await window.webContents.executeJavaScript("__resolveError=true; document.getElementById('mediaShareInput').value='分享文字 https://v.douyin.com/example/'; document.getElementById('mediaResolveForm').requestSubmit()");
    await wait(window, "document.getElementById('mediaStatus').textContent.includes('打开并播放') && !document.getElementById('mediaResolveButton').disabled");
    assert.match(await window.webContents.executeJavaScript("document.getElementById('mediaShareInput').value"), /example/);
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaRecovery').hidden"), false);
    assert.equal(await window.webContents.executeJavaScript("[...document.querySelectorAll('#mediaRecovery button')].some(button=>button.textContent==='打开分享原网页')"), true);
    await window.webContents.executeJavaScript("[...document.querySelectorAll('#mediaRecovery button')].find(button=>button.textContent==='打开分享原网页').click()");
    await wait(window, "__mediaCalls.some(call=>call.action==='share-source')");
    await window.webContents.executeJavaScript("navigateTo('media')");
    await window.webContents.executeJavaScript("__resolveError=false");
    await window.webContents.executeJavaScript("document.getElementById('mediaShareInput').value='分享文字 https://v.douyin.com/example/'; document.getElementById('mediaResolveForm').requestSubmit()");
    await wait(window, "!document.getElementById('mediaPreview').hidden");
    assert.equal(await window.webContents.executeJavaScript("document.querySelector('#mediaPreviewCover img')===null"), true, "Remote thumbnails must not make unapproved renderer network requests");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaStepPreview').getAttribute('aria-current')"), "step");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaQualityOptions').open"), false);
    assert.match(await window.webContents.executeJavaScript("document.getElementById('mediaQualitySummary').textContent"), /1080p/);
    await window.webContents.executeJavaScript("__cancelSave=true; document.getElementById('mediaDownload').click()");
    await wait(window, "document.getElementById('mediaStatus').textContent.includes('已取消选择') && !document.getElementById('mediaDownload').disabled");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaPreview').hidden"), false, "Save cancellation preserves preview and source");
    await window.webContents.executeJavaScript("__cancelSave=false; document.getElementById('mediaQualityOptions').open=true; document.getElementById('mediaFormat').value='sd'; document.getElementById('mediaFormat').dispatchEvent(new Event('change')); document.getElementById('mediaDownload').click()");
    await wait(window, "!document.getElementById('mediaDuplicateNotice').hidden");
    assert.equal(await window.webContents.executeJavaScript("__items.length"), 3);
    await window.webContents.executeJavaScript("document.getElementById('mediaQuery').value='旧筛选条件'; document.getElementById('mediaAuthor').value='旧作者'; document.getElementById('mediaDownloadDuplicate').click()");
    await wait(window, "__items.length===4 && document.querySelectorAll('.media-item').length===3");
    assert.equal(await window.webContents.executeJavaScript("__mediaCalls.findLast(call=>call.action==='download').formatId"), "sd");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaQuery').value + document.getElementById('mediaAuthor').value"), "", "New downloads are not hidden behind stale filters");
    await window.webContents.executeJavaScript("[...document.querySelectorAll('[data-media-id=pending] button')].find(button=>button.textContent==='暂停').click()");
    await wait(window, "__items.find(item=>item.id==='pending').status==='paused'");
    await window.webContents.executeJavaScript("document.getElementById('mediaVideoTab').click()");
    await wait(window, "document.querySelectorAll('.media-item').length===1");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaCapture').hidden"), true, "Video library focuses on completed videos, without repeating the download form");
    await window.webContents.executeJavaScript("document.querySelector('.media-item-main').click()");
    await wait(window, "!document.getElementById('mediaDetail').hidden");
    await window.webContents.executeJavaScript("document.getElementById('mediaNoteSeconds').value='35';document.getElementById('mediaNoteText').value='记下这家小店';document.getElementById('mediaNoteForm').requestSubmit()");
    await wait(window, "document.querySelectorAll('.media-note').length===2");
    await window.webContents.executeJavaScript("document.getElementById('mediaTags').value='旅行，周末';document.getElementById('mediaTagsForm').requestSubmit();document.getElementById('mediaImportSubtitle').click()");
    await wait(window, "document.getElementById('mediaTranscript').value.startsWith('导入字幕')");
    await window.webContents.executeJavaScript("document.getElementById('mediaSummarize').click()");
    await wait(window, "document.getElementById('mediaSummaryDraft').textContent.includes('河岸散步路线') && !document.getElementById('mediaStopSummary').hidden");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaSummary').textContent"), "此前成功生成的城市漫步总结", "Streaming keeps the prior successful result readable");
    await window.webContents.executeJavaScript("document.getElementById('mediaStopSummary').click()");
    await wait(window, "document.getElementById('mediaStopSummary').hidden");
    assert.match(await window.webContents.executeJavaScript("document.getElementById('mediaSummaryStatus').textContent"), /已停止/);
    await window.webContents.executeJavaScript("window.__summaryError=true;document.getElementById('mediaSummarize').click()");
    await wait(window, "document.getElementById('mediaSummaryStatus').textContent.includes('连接中断')");
    assert.match(await window.webContents.executeJavaScript("document.getElementById('mediaSummaryDraft').textContent"), /未完成总结/);
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaSummary').textContent"), "此前成功生成的城市漫步总结", "Cancellation and failure do not replace the successful summary");
    assert.doesNotMatch(await window.webContents.executeJavaScript("document.getElementById('mediaSummaryStatus').textContent"), /总结已保存/);
    assert.deepEqual(await window.webContents.executeJavaScript("__items[0].tags"), ["旅行", "周末"]);
    await assertLayout(window, 1480);
    const screenshotDir = process.env.QIYE_TEST_ARTIFACT_DIR;
    if (screenshotDir) {
      await fs.mkdir(screenshotDir, { recursive: true });
      await new Promise(resolve => setTimeout(resolve, 120));
      await fs.writeFile(path.join(screenshotDir, "media-library-1480.png"), (await window.webContents.capturePage()).toPNG());
    }
    window.setSize(1060, 920); await new Promise(resolve => setTimeout(resolve, 80));
    await assertLayout(window, 1060);
    if (screenshotDir) {
      await fs.writeFile(path.join(screenshotDir, "media-library-1060.png"), (await window.webContents.capturePage()).toPNG());
      await window.webContents.executeJavaScript("document.getElementById('mediaPage').scrollTop = document.getElementById('mediaPage').scrollHeight; void 0");
      await new Promise(resolve => setTimeout(resolve, 80));
      await fs.writeFile(path.join(screenshotDir, "media-library-1060-bottom.png"), (await window.webContents.capturePage()).toPNG());
      await window.webContents.executeJavaScript("document.getElementById('mediaPage').scrollTop = 0; void 0");
    }
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaPage').scrollWidth <= document.getElementById('mediaPage').clientWidth+1"), true, "Media page must fit the 1060px viewport");
    await window.webContents.executeJavaScript("document.getElementById('mediaOfflineTab').click()");
    await wait(window, "document.querySelector('[data-media-id=offline-one]')!==null");
    await window.webContents.executeJavaScript("document.querySelector('[data-media-id=offline-one] .media-item-main').click()");
    await wait(window, "document.getElementById('mediaOfflineText').textContent.includes('周末路线')");
    assert.equal(await window.webContents.executeJavaScript("document.querySelector('#mediaOfflineText img')===null"), true);
    await window.webContents.executeJavaScript("document.getElementById('mediaQuery').value='不存在的关键词';document.getElementById('mediaFilters').requestSubmit()");
    await wait(window, "document.querySelector('.media-empty strong')?.textContent==='没有匹配的资料'");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaNext').disabled"), true);
    await window.webContents.executeJavaScript("window.siteNestMediaLibrary.openItem('video-one','video')");
    await wait(window, "document.getElementById('mediaVideoTab').getAttribute('aria-selected')==='true' && document.getElementById('mediaDetailTitle').textContent.includes('城市漫步')");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaQuery').value"), "", "Search result opening clears stale library filters");
    await window.webContents.executeJavaScript("window.siteNestMediaLibrary.openItem('offline-one','offline')");
    await wait(window, "document.getElementById('mediaOfflineTab').getAttribute('aria-selected')==='true' && document.getElementById('mediaOfflineText').textContent.includes('周末路线')");
    await window.webContents.executeJavaScript(`
      __items.push(
        {id:'ordinary-file',kind:'download',status:'completed',title:'项目资料.zip',sourceUrl:'https://example.test/files',mimeType:'application/zip',tags:[],createdAt:'2026-09-26T08:00:00Z'},
        {id:'ordinary-pending',kind:'download',status:'downloading',title:'安装说明.txt',sourceUrl:'https://example.test/files',mimeType:'text/plain',tags:[],createdAt:'2026-09-26T08:00:00Z'}
      );
      document.getElementById('mediaDownloadTab').click();
    `);
    await wait(window, "document.querySelector('[data-media-id=ordinary-file]')!==null");
    assert.equal(await window.webContents.executeJavaScript("document.querySelector('[data-media-id=ordinary-file] .media-item-badge').textContent"), "文件");
    assert.doesNotMatch(await window.webContents.executeJavaScript("document.querySelector('[data-media-id=ordinary-file]').textContent"), /播放|笔记|视频/);
    await window.webContents.executeJavaScript("[...document.querySelectorAll('[data-media-id=ordinary-file] button')].find(button=>button.textContent==='查看详情').click()");
    await wait(window, "document.getElementById('mediaDetailKind').textContent==='普通文件'");
    assert.equal(await window.webContents.executeJavaScript("['mediaPlayer','mediaPlayerHint','mediaNotesSection','mediaTranscriptSection','mediaOpenFile'].every(id=>document.getElementById(id).hidden)"), true);
    await window.webContents.executeJavaScript("document.getElementById('mediaRevealFile').click();document.getElementById('mediaOpenSource').click();document.getElementById('mediaTags').value='资料';document.getElementById('mediaTagsForm').requestSubmit()");
    await wait(window, "__items.find(item=>item.id==='ordinary-file').tags.includes('资料')");
    assert.equal(await window.webContents.executeJavaScript("['reveal','source'].every(action=>__mediaCalls.some(call=>call.action===action&&call.id==='ordinary-file'))"), true);
    await window.webContents.executeJavaScript("[...document.querySelectorAll('[data-media-id=ordinary-pending] button')].find(button=>button.textContent==='暂停').click()");
    await wait(window, "__items.find(item=>item.id==='ordinary-pending').status==='paused'");
    await window.webContents.executeJavaScript("document.getElementById('mediaCloseDetail').click(); document.getElementById('mediaAdvancedFilters').open=true; document.getElementById('mediaAuthor').value='城市'; document.getElementById('mediaDateFrom').value='2026-09-01';document.getElementById('mediaFilters').requestSubmit()");
    await wait(window, "__mediaCalls.findLast(call=>call.action==='list').author==='城市'");
    const filters = await window.webContents.executeJavaScript("(()=>{const main=document.querySelector('.media-filter-main').getBoundingClientRect(),fields=document.querySelector('.media-filter-fields').getBoundingClientRect(),form=document.getElementById('mediaFilters').getBoundingClientRect();return {mainBottom:main.bottom,fieldsTop:fields.top,fieldsWidth:fields.width,formWidth:form.width};})()");
    assert.ok(filters.fieldsTop >= filters.mainBottom + 8, "Expanded advanced filters occupy a separate row beneath search");
    assert.ok(Math.abs(filters.fieldsWidth - filters.formWidth) <= 2, "Expanded advanced filters use the full row width");
    if (screenshotDir) {
      await window.webContents.executeJavaScript("document.getElementById('mediaPage').scrollTop=0;new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
      await fs.writeFile(path.join(screenshotDir, "media-filters-1060.png"), (await window.webContents.capturePage()).toPNG());
    }
    await window.webContents.executeJavaScript("document.getElementById('mediaAdvancedFilters').open=false");
    assert.match(await window.webContents.executeJavaScript("document.getElementById('mediaAdvancedSummary').textContent"), /2 项/);
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaResetFilters').hidden"), false, "Hidden active filters still have a visible clear action");
    await window.webContents.executeJavaScript("document.getElementById('mediaResetFilters').click(); document.getElementById('mediaShareInput').value='https://v.douyin.com/example/'; document.getElementById('mediaResolveForm').requestSubmit()");
    await wait(window, "!document.getElementById('mediaPreview').hidden");
    await window.webContents.executeJavaScript("document.getElementById('mediaShareInput').value='https://v.douyin.com/changed/';document.getElementById('mediaShareInput').dispatchEvent(new Event('input'))");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaPreview').hidden"), true, "Editing the link invalidates the old preview so a different video is not downloaded");
    await window.webContents.executeJavaScript(`
      __items[0].fileState={status:'missing',code:'FILE_MISSING'};
      __items[0].issue={code:'FILE_MISSING',title:'找不到本地文件',message:'文件可能已移动，请重新定位原文件。',recovery:['relocate','check']};
      window.siteNestMediaLibrary.openItem('video-one','video');
    `);
    await wait(window, "document.getElementById('mediaFileRecovery').dataset.issue==='FILE_MISSING'");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaOpenFile').disabled && document.getElementById('mediaRevealFile').disabled"), true);
    assert.doesNotMatch(await window.webContents.executeJavaScript("document.getElementById('mediaPlayerHint').textContent"), /格式|编码|系统播放器/);
    if(screenshotDir) {
      for(const width of [1060,1480]) {
        window.setSize(width,920);
        await window.webContents.executeJavaScript("document.getElementById('mediaDetail').scrollIntoView({block:'start'});new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
        await fs.writeFile(path.join(screenshotDir,`media-recovery-missing-${width}.png`),(await window.webContents.capturePage()).toPNG());
      }
    }
    await window.webContents.executeJavaScript("__relocateCancelled=true;[...document.querySelectorAll('#mediaFileRecovery button')].find(button=>button.textContent==='重新定位原文件').click()");
    await wait(window,"document.getElementById('mediaStatus').textContent.includes('已取消重新定位')");
    assert.equal(await window.webContents.executeJavaScript("__items[0].fileState.status"),"missing");
    await window.webContents.executeJavaScript("__relocateCancelled=false;__holdRelocate=true;[...document.querySelectorAll('#mediaFileRecovery button')].find(button=>button.textContent==='重新定位原文件').click()");
    await wait(window,"Boolean(__releaseRelocate)");
    await window.webContents.executeJavaScript("window.siteNestMediaLibrary.openItem('offline-one','offline')");
    await wait(window,"document.getElementById('mediaDetailTitle').textContent==='周末路线收藏'");
    await window.webContents.executeJavaScript("__releaseRelocate();__holdRelocate=false");
    await wait(window,"document.getElementById('mediaStatus').textContent.includes('文件位置已更新')");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaDetailTitle').textContent"),"周末路线收藏","A stale relocation must not change the user's selected detail");
    await window.webContents.executeJavaScript("window.siteNestMediaLibrary.openItem('video-one','video')");
    await wait(window,"document.getElementById('mediaFileRecovery').dataset.issue==='' && document.getElementById('mediaDetailTitle').textContent.includes('城市漫步')");
    assert.equal(await window.webContents.executeJavaScript("document.getElementById('mediaOpenFile').disabled"),false);
    assert.match(await window.webContents.executeJavaScript("document.getElementById('mediaNotes').textContent"),/记下这家小店/);
    await window.webContents.executeJavaScript("document.getElementById('mediaDownloadTab').click()");
    await wait(window,"document.getElementById('mediaDownloadTab').getAttribute('aria-selected')==='true'");
    await window.webContents.executeJavaScript("__items=[]; document.getElementById('mediaRefresh').click()");
    await wait(window, "document.querySelector('.media-empty strong')?.textContent==='让喜欢的视频留下来'");
    await window.webContents.executeJavaScript("document.querySelector('.media-empty button').click()");
    await wait(window, "document.activeElement===document.getElementById('mediaShareInput')");
    if (screenshotDir) {
      await window.webContents.executeJavaScript("document.getElementById('mediaPage').scrollTop=0; new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
      await fs.writeFile(path.join(screenshotDir, "media-first-download-1060.png"), (await window.webContents.capturePage()).toPNG());
      window.setSize(1480, 920);
      await window.webContents.executeJavaScript("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
      await fs.writeFile(path.join(screenshotDir, "media-first-download-1480.png"), (await window.webContents.capturePage()).toPNG());
      await window.webContents.executeJavaScript("document.getElementById('mediaResolveForm').requestSubmit()");
      await wait(window, "!document.getElementById('mediaPreview').hidden");
      await window.webContents.executeJavaScript("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
      await fs.writeFile(path.join(screenshotDir, "media-preview-1480.png"), (await window.webContents.capturePage()).toPNG());
    }
    console.log("MEDIA_RENDERER_OK"); window.destroy(); app.exit(0);
  } catch (error) { console.error(error.stack); window?.destroy(); app.exit(1); }
});
