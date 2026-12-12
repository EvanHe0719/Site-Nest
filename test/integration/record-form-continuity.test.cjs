const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { connectCdp } = require('../fixtures/site-library-bulk-probe.cjs');
const { createInitialState } = require('../../electron/state-model.cjs');
const root = path.resolve(__dirname, '../..'), pause = ms => new Promise(resolve => setTimeout(resolve, ms)), json = JSON.stringify;

test('schedule, timeline, goal and check-in forms protect pending input, serialize mutations and preserve successful writes', { timeout: 160000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-record-forms-'));
  await fs.writeFile(path.join(profile, 'site-nest-data.json'), JSON.stringify(createInitialState({ defaultSites: [] })));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, 'artifacts');
  await fs.mkdir(artifacts, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--inspect=127.0.0.1:0', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', QIYE_CAPTURE_WIDTH: '1060', QIYE_CAPTURE_HEIGHT: '760' },
  });
  let log = '', exited = false, spawnError, cdp, inspector;
  child.stdout.on('data', data => { log += data; }); child.stderr.on('data', data => { log += data; }); child.once('error', error => { spawnError = error; });
  const exit = new Promise(resolve => child.once('exit', () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 150000);
  t.after(async () => {
    clearTimeout(watchdog); cdp?.close(); inspector?.close();
    if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, 'record-form-continuity.log'), log);
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith('qiye-record-forms-'));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  });
  let target, mainURL;
  for (let i = 0; i < 220; i++) {
    if (spawnError) throw spawnError; assert.equal(exited, false, log);
    const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1]; mainURL = log.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
    if (ws && mainURL) { const pages = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json(); target = pages.find(page => /renderer[\\/]index\.html/.test(page.url)); if (target) break; }
    await pause(80);
  }
  assert.ok(target && mainURL, log); cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
  const evaluate = async (connection, expression) => { const result = await connection.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value; };
  const read = expression => evaluate(cdp, expression), main = expression => evaluate(inspector, expression);
  const wait = async (expression, onMain = false) => { for (let i = 0; i < 200; i++) { if (await (onMain ? main(expression) : read(expression))) return; await pause(40); } throw new Error('Timed out: ' + expression); };
  const click = async selector => {
    await read(`document.querySelector(${json(selector)}).scrollIntoView({block:'center',behavior:'instant'});true`); await pause(80);
    const point = await read(`(()=>{const e=document.querySelector(${json(selector)});if(!e||e.disabled||!e.checkVisibility())return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`); assert.ok(point, selector);
    for (const type of ['mousePressed', 'mouseReleased']) await cdp.call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 }); await pause(40);
  };
  const edit = async (selector, value) => { await click(selector); await read(`document.querySelector(${json(selector)}).select();true`); await cdp.call('Input.insertText', { text: value }); };
  const capture = async name => { const result = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(artifacts, `record-forms-${name}.png`), Buffer.from(result.data, 'base64')); };
  await wait("typeof appInitialization!=='undefined'"); await read('appInitialization.then(()=>true)');
  const identity = await main("({profile:process.mainModule.require('electron').app.getPath('userData'),exe:process.execPath})");
  assert.equal(path.resolve(identity.profile), path.resolve(profile));
  if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(executable));
  await read("navigateTo('plan');window.__recordConfirm=window.confirm;window.confirm=()=>true;true");
  await read("(async()=>{const r=await window.siteNest.addHabit({name:'打卡隔离目标',startDate:localDateKey(new Date()),frequencyType:'daily',workspaceId:'personal'});window.__recordHabit=r.habit;applyHabitSnapshot(r);return true})()");
  await main(`(()=>{
    const ipc=process.mainModule.require('electron').ipcMain;
    globalThis.__recordForms={mode:'pass',channel:'',calls:[]};
    for(const channel of ['tasks:add','tasks:update','tasks:delete','timeline:add','timeline:update','timeline:delete','habits:add','habits:update','habits:delete','habits:upsert-check-in','habits:delete-check-in']){
      const original=ipc._invokeHandlers.get(channel);if(!original)throw Error('Missing '+channel);
      ipc.removeHandler(channel);ipc.handle(channel,async(event,payload)=>{
        __recordForms.calls.push({channel,payload});
        if(__recordForms.channel===channel){while(__recordForms.mode==='hold')await new Promise(r=>setTimeout(r,20));if(__recordForms.mode==='fail')throw Error('ENOSPC C:\\private\\fixture API_KEY=not-a-real-key');}
        return original(event,payload);
      });
    }return true;
  })()`);
  const cases = [
    { key:'task', modal:'taskModal', form:'taskForm', field:'taskTitle', remove:'deleteTaskButton', open:'openTaskModal()', reopen:'openTaskModal(window.__recordCurrent)', add:'tasks:add', update:'tasks:update', del:'tasks:delete', list:'(await window.siteNest.getTasks()).tasks', value:'title' },
    { key:'timeline', modal:'timelineEventModal', form:'timelineEventForm', field:'timelineEventTitle', remove:'deleteTimelineEventButton', open:'openTimelineEventModal()', reopen:'openTimelineEventModal(window.__recordCurrent)', add:'timeline:add', update:'timeline:update', del:'timeline:delete', list:'(await window.siteNest.getTimeline({year:new Date().getFullYear(),trackId:"personal"})).events', value:'title' },
    { key:'goal', modal:'habitModal', form:'habitForm', field:'habitName', remove:'deleteHabitButton', open:'openHabitModal()', reopen:'openHabitModal(window.__recordCurrent)', add:'habits:add', update:'habits:update', del:'habits:delete', list:'(await window.siteNest.getHabits()).habits', value:'name' },
    { key:'checkin', modal:'habitCheckInModal', form:'habitCheckInForm', field:'habitCheckInNote', remove:'deleteHabitCheckInButton', open:'openHabitCheckInModal(window.__recordHabit,localDateKey(new Date()))', reopen:'openHabitCheckInModal(window.__recordHabit,localDateKey(new Date()))', add:'habits:upsert-check-in', update:'habits:upsert-check-in', del:'habits:delete-check-in', list:'[await window.siteNest.getHabitCheckIn(window.__recordHabit.id,localDateKey(new Date()))].filter(Boolean)', value:'note' },
  ];
  for (const c of cases) {
    const modal = `document.getElementById(${json(c.modal)})`, form = `document.getElementById(${json(c.form)})`, field = `document.getElementById(${json(c.field)})`, status = `window.QiyeFormActions.get(${form}).status`;
    const records = () => read(`(async()=>${c.list})()`), opened = `${modal}.classList.contains('is-open')`;
    await read(`${c.open};true`); await wait(opened); await edit('#'+c.field, c.key+'待保存');
    await main(`__recordForms.channel=${json(c.add)};__recordForms.mode='hold';__recordForms.calls=[];true`);
    await click(`#${c.form} button[type=submit]`); await wait('__recordForms.calls.length===1', true);
    assert.equal(await read(`${modal}.getAttribute('aria-busy')`), 'true');
    assert.equal(await read(`${form}.inert&&${field}.inert`), true);
    await read(`${form}.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));document.getElementById(${json(c.remove)}).dispatchEvent(new MouseEvent('click',{bubbles:true}));${c.open};true`);
    if (c.key==='task'||c.key==='timeline') await read(`openCompanionDraft({kind:${json(c.key)},draft:{title:'不得覆盖的新草稿'}});true`);
    await read(`${modal}.querySelectorAll('[data-close-modal]').forEach(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true})));${modal}.dispatchEvent(new MouseEvent('click',{bubbles:true}));true`);
    await read(`window.QiyeModals.requestClose(${modal}).then(()=>true)`);
    for (const type of ['keyDown', 'keyUp']) await cdp.call('Input.dispatchKeyEvent', { type, key:'Escape', code:'Escape', windowsVirtualKeyCode:27 });
    await read(`${field}.focus();true`); await cdp.call('Input.insertText', { text:'不能插入' });
    assert.equal(await read(field+'.value'), c.key+'待保存', 'pending input and reopen must retain the submitted form');
    assert.equal(await read(opened), true); assert.equal(await read(`${modal}.querySelector('.modal-close-guard')===null`), true);
    assert.equal(await main('__recordForms.calls.length'), 1, 'duplicate submit and delete cannot race the save');
    await main("__recordForms.mode='fail';true"); await wait(`${status}.dataset.state==='error'&&!${modal}.hasAttribute('aria-busy')`);
    assert.equal(await read(`${form}.inert||${field}.inert`), false); assert.equal(await read(field+'.value'), c.key+'待保存');
    assert.equal(await read(`${form}.querySelector('[data-close-modal]').disabled`), false, 'cancel must unlock after failure');
    assert.doesNotMatch(await read(status+'.textContent'), /private|API_KEY/); assert.match(await read(`${form}.querySelector('button[type=submit]').textContent`), /重试/);
    if (c.key==='task') {
      await capture('save-retry');
      assert.equal(await read(`(()=>{const a=${form}.querySelector('.modal-actions').getBoundingClientRect(),s=${status}.getBoundingClientRect(),b=${form}.querySelector('button[type=submit]').getBoundingClientRect(),p=document.querySelector('.schedule-day-preview').getBoundingClientRect();return a.bottom<=innerHeight&&s.top>=b.bottom&&s.right<=p.left&&b.right<=p.left;})()`), true, 'schedule feedback occupies its own row without covering save or preview');
    }
    await edit('#'+c.field, c.key+'重试成功'); await main("__recordForms.mode='pass';true"); await click(`#${c.form} button[type=submit]`); await wait('!'+opened);
    const saved = (await records()).filter(record => record[c.value]===c.key+'重试成功'); assert.equal(saved.length, 1, 'failed creation retries once with current input');
    await read(`window.__recordCurrent=${json(saved[0])};${c.reopen};true`); await wait(opened); await edit('#'+c.field, c.key+'编辑成功');
    await main(`__recordForms.channel=${json(c.update)};__recordForms.mode='hold';__recordForms.calls=[];true`);
    await click(`#${c.form} button[type=submit]`); await wait('__recordForms.calls.length===1', true);
    await read(`document.getElementById(${json(c.remove)}).dispatchEvent(new MouseEvent('click',{bubbles:true}));true`);
    assert.equal(await main('__recordForms.calls.length'), 1, 'editing save blocks deletion');
    await main("__recordForms.mode='pass';true"); await wait('!'+opened);
    const updated = (await records()).find(record => record.id===saved[0].id); assert.equal(updated[c.value], c.key+'编辑成功');
    await read(`window.__recordCurrent=${json(updated)};${c.reopen};true`); await wait(opened);
    await main(`__recordForms.channel=${json(c.del)};__recordForms.mode='hold';__recordForms.calls=[];true`);
    await click('#'+c.remove); await wait('__recordForms.calls.length===1', true);
    await read(`${form}.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));document.getElementById(${json(c.remove)}).dispatchEvent(new MouseEvent('click',{bubbles:true}));${c.open};true`);
    await read(`window.QiyeModals.requestClose(${modal}).then(()=>true)`);
    assert.equal(await main('__recordForms.calls.length'), 1, 'delete blocks repeated delete and save'); assert.equal(await read(opened), true);
    await main("__recordForms.mode='fail';true"); await wait(`${status}.dataset.state==='error'&&!${modal}.hasAttribute('aria-busy')`);
    assert.equal((await records()).some(record => record.id===saved[0].id), true);
    assert.doesNotMatch(await read(`${form}.querySelector('button[type=submit]').textContent`), /重试保存/, 'failed delete must not relabel save as the recovery action');
    await main("__recordForms.mode='pass';true"); await click('#'+c.remove); await wait('!'+opened);
    assert.equal((await records()).some(record => record.id===saved[0].id), false);
  }
  // A slow check-in read must not reopen a dialog after the user has moved on,
  // including navigation away and back to the same route.
  await main(`(()=>{const ipc=process.mainModule.require('electron').ipcMain,original=ipc._invokeHandlers.get('habits:get-check-in');globalThis.__recordCheckReads=[];
    ipc.removeHandler('habits:get-check-in');ipc.handle('habits:get-check-in',async(event,payload)=>{
      const call={finished:false};__recordCheckReads.push(call);
      try{await new Promise(resolve=>{call.release=resolve});return await original(event,payload);}finally{call.finished=true;}
    });return true;})()`);
  await read("void openHabitCheckInModal(window.__recordHabit,localDateKey(new Date()));true"); await wait('__recordCheckReads.length===1', true);
  await read("navigateTo('sites');navigateTo('plan');true");
  await main('__recordCheckReads[0].release();true'); await wait('__recordCheckReads[0].finished', true); await pause(100);
  assert.equal(await read("dom.habitCheckInModal.classList.contains('is-open')"), false, 'late check-in read cannot undo navigation away and back');
  await read("void openHabitCheckInModal(window.__recordHabit,localDateKey(new Date()));true"); await wait('__recordCheckReads.length===2', true);
  await read('openTaskModal();true'); await edit('#taskTitle', '正在填写其他表单');
  await main('__recordCheckReads[1].release();true'); await wait('__recordCheckReads[1].finished', true); await pause(100);
  assert.equal(await read("dom.habitCheckInModal.classList.contains('is-open')"), false, 'late check-in read cannot cover another form');
  assert.equal(await read("dom.taskModal.classList.contains('is-open')&&dom.taskTitle.value==='正在填写其他表单'"), true);
  await read('closeModal(dom.taskModal);true');
  await read("void openHabitCheckInModal(window.__recordHabit,localDateKey(new Date()));true"); await wait('__recordCheckReads.length===3', true);
  await main('__recordCheckReads[2].release();true'); await wait("dom.habitCheckInModal.classList.contains('is-open')");
  await read("void openHabitCheckInModal(window.__recordHabit,localDateKey(new Date(Date.now()+86400000)));true"); await wait('__recordCheckReads.length===4', true);
  await click('#habitCheckInModal .modal-actions [data-close-modal]'); await wait("!dom.habitCheckInModal.classList.contains('is-open')");
  await main('__recordCheckReads[3].release();true'); await wait('__recordCheckReads[3].finished', true); await pause(100);
  assert.equal(await read("dom.habitCheckInModal.classList.contains('is-open')"), false, 'closing the current check-in invalidates a pending read of another date');
  // The write succeeds, then only the returned snapshot's UI application fails.
  // Broadcast snapshots still use the original function; no persistence error is fabricated.
  await read("openTaskModal();true"); await edit('#taskTitle', '已保存显示失败');
  await read("window.__recordApplyTask=applyTaskSnapshot;applyTaskSnapshot=s=>{if(s.task)throw Error('fixture renderer failure');return window.__recordApplyTask(s)};true");
  await main("__recordForms.channel='tasks:add';__recordForms.mode='pass';__recordForms.calls=[];true");
  await click('#taskForm button[type=submit]'); await wait("!dom.taskModal.classList.contains('is-open')&&!dom.taskModal.hasAttribute('aria-busy')");
  assert.equal(await read("(async()=>{const r=await window.siteNest.getTasks();return r.tasks.filter(t=>t.title==='已保存显示失败').length})()"), 1);
  assert.match(await read("document.getElementById('toastStack').textContent"), /无需再次提交/);
  assert.equal(await main('__recordForms.calls.length'), 1);
  await read("applyTaskSnapshot=window.__recordApplyTask;openTaskModal();true");
  assert.equal(await read('dom.taskTitle.value'), ''); assert.equal(await read("dom.taskForm.querySelector('[data-close-modal]').disabled"), false);
  await cdp.call('Emulation.setDeviceMetricsOverride', { width:1060, height:700, deviceScaleFactor:1, mobile:false });
  await pause(120); await capture('narrow-form');
  assert.equal(await read('document.documentElement.scrollWidth<=innerWidth'), true);
  await read('window.confirm=window.__recordConfirm;true');
});
