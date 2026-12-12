const { app, BrowserWindow, ipcMain } = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const sourceRoot = process.env.QIYE_TEST_TRANSLATION_ASAR || path.resolve(__dirname, "../..");
const { PageTextExtractor } = require(path.join(sourceRoot, "electron/translation/page-text-extractor.cjs"));
const { PageTranslationRenderer } = require(path.join(sourceRoot, "electron/translation/page-translation-renderer.cjs"));
const { triggerScript } = require(path.join(sourceRoot, "electron/translation/selection-action-service.cjs"));
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-rich-editor-"));
app.setPath("userData", directory);
app.enableSandbox();
let window;
app.whenReady().then(async () => {
  window = new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,
    preload:path.join(sourceRoot,"electron/user-script-preload.cjs")}});
  let dynamicRequests = 0;
  const dirtyEvents = [];
  ipcMain.on("browser:form-guard", (_event, value) => dirtyEvents.push(value.dirty));
  window.webContents.setWindowOpenHandler(({url}) => {
    if (url === "qiye-action://translation-dynamic") dynamicRequests++;
    return {action:"deny"};
  });
  await window.loadURL(`data:text/html,${encodeURIComponent(`<!doctype html><p id="outside">Public paragraph</p>
    <div id="editor" contenteditable="true"></div><div id="plain" contenteditable="plaintext-only">Private plaintext draft</div>
    <iframe id="frame" srcdoc="<p>Private iframe draft</p>"></iframe><p id="late">Later editable</p>`)}`);
  await window.webContents.executeJavaScript("document.querySelector('iframe').contentDocument.designMode='on'");
  const extractor = new PageTextExtractor(), renderer = new PageTranslationRenderer();
  await window.webContents.executeJavaScript(triggerScript(true));
  const initial = await extractor.extract(window.webContents);
  assert.ok(!initial.segments.some(segment=>segment.text.startsWith("Private")), "automatic translation must exclude designMode and plaintext-only drafts");
  await window.webContents.executeJavaScript("document.getElementById('late').contentEditable='true'");
  await renderer.apply(window.webContents, initial.segments.map(item=>({segmentId:item.segmentId,translatedText:"Synthetic translation"})), {observe:true});
  assert.equal(await window.webContents.executeJavaScript("document.getElementById('late').textContent"), "Later editable", "a delayed response must not alter a newly editable node");
  const pause = () => new Promise(resolve=>setTimeout(resolve,600));
  await pause(); dynamicRequests = 0;
  const measurements = await window.webContents.executeJavaScript(`(async () => {
    const editor=document.getElementById('editor'); editor.focus();
    const rich='<h2>Rich text fixture</h2><ol>'+Array.from({length:1000},(_,i)=>'<li><b>Bold '+i+'</b><span> nested text</span></li>').join('')+'</ol>';
    const begin=performance.now();
    document.execCommand('insertHTML',false,rich);
    const insertMs=performance.now()-begin;
    const before=editor.innerHTML;
    let ticks=0; const timer=setInterval(()=>ticks++,10);
    for(let i=0;i<100;i++) editor.appendChild(document.createTextNode(' additional'));
    await new Promise(resolve=>setTimeout(resolve,120));clearInterval(timer);
    window.editorSnapshot=editor.innerHTML;
    return {insertMs,ticks,listItems:editor.querySelectorAll('li').length,bold:editor.querySelectorAll('b').length,hadMarkup:before.includes('<ol>')};
  })()`);
  await pause();
  assert.equal(dynamicRequests, 0, "rich editor mutation bursts must not trigger whole-page translation scans");
  assert.equal(measurements.listItems,1000);
  assert.equal(measurements.bold,1000);
  assert.equal(measurements.hadMarkup,true);
  assert.ok(measurements.ticks>=2,"renderer event loop remains responsive after insertion");
  assert.equal(dirtyEvents.filter(Boolean).length,1,"dirty state is published once without serializing the draft");
  const extracted = await extractor.extract(window.webContents,{onlyUntranslated:true});
  assert.equal(extracted.segments.length,0);
  assert.equal(await window.webContents.executeJavaScript("document.getElementById('editor').innerHTML===window.editorSnapshot"),true);
  // Public changes still notify, but stopping translation cancels pending work.
  await window.webContents.executeJavaScript("document.body.appendChild(Object.assign(document.createElement('p'),{textContent:'New public text'}))");
  await pause(); assert.equal(dynamicRequests,1);
  await window.webContents.executeJavaScript("document.body.appendChild(Object.assign(document.createElement('p'),{textContent:'Pending public text'}))");
  await renderer.restore(window.webContents);
  await pause(); assert.equal(dynamicRequests,1,"restore cancels queued dynamic work");
  assert.equal(await window.webContents.executeJavaScript("document.getElementById('editor').innerHTML===window.editorSnapshot"),true);
  console.log(JSON.stringify({richEditorProbe:{...measurements,dirtyNotifications:dirtyEvents.filter(Boolean).length,editorDynamicRequests:0}}));
  window.destroy(); app.quit();
}).catch(error=>{console.error(error.stack);window?.destroy();app.exit(1);});
app.on("quit",()=>{try{fs.rmSync(directory,{recursive:true,force:true});}catch{}});
