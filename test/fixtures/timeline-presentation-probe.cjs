const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

module.exports = async function (win, artifactDir) {
  if (!process.env.QIYE_TEST_USER_DATA) throw new Error('Isolated data required');
  const contents = win.webContents;
  contents.setBackgroundThrottling(false);
  const errors = [];
  contents.on('console-message', (_event, details) => { if (details?.level === 'error') errors.push(details.message); });
  await contents.executeJavaScript(`(async () => {
    await appInitialization;
    navigateTo('plan'); currentTaskView = 'timeline'; renderPlan();
    for (const [track, date, title, level, direction] of [
      ['personal','2026-09-04','完成一次学习记录',2,'positive'],
      ['personal','2026-09-10','收到了祥瑞1000元礼品卡',1,'neutral'],
      ['personal','2026-09-20','记录一次调整',2,'negative'],
      ['work','2026-09-12','工作隔离测试',4,'positive']
    ]) await window.siteNest.addTimelineEvent({ title, startDate:date, trackId:track, workspaceId:track,
      impactLevel:level, impactDirection:direction, summary:'用 SAP B1 知识解决了网友遇到的问题', background:'隔离测试内容，不写入真实记录' });
    applyTimelineSnapshot(await window.siteNest.updateTimelineSettings({ selectedTrackId:'personal', selectedYear:2026,
      viewMode:'timeline', trackViews:{personal:{selectedYear:2026,selectedMonth:9,scope:'month',zoom:1}} }));
    dom.timelinePanel.scrollIntoView({block:'start', behavior:'instant'});
  })()`);
  await new Promise(r => setTimeout(r,250));
  const check = await contents.executeJavaScript(`(() => {
    const ticks = [...document.querySelectorAll('.timeline-date-tick[data-recorded="true"]')];
    const result = { labels:ticks.map(t=>t.textContent), paths:document.querySelectorAll('.timeline-waveform-path').length,
      track:document.querySelector('.timeline-waveform-svg').dataset.track,
      smooth:document.querySelector('.timeline-waveform-path').getAttribute('d').includes('C') };
    ticks.find(t=>t.textContent==='9/10').dispatchEvent(new MouseEvent('click',{bubbles:true}));
    result.title = dom.timelineDetailTitle.textContent;
    result.open = dom.timelineDetailLayer.classList.contains('is-open');
    result.more = !!document.querySelector('.timeline-detail-more');
    return result;
  })()`);
  assert.deepEqual(check.labels,['9/4','9/10','9/20']);
  assert.equal(check.paths,1); assert.equal(check.track,'personal'); assert.equal(check.smooth,true);
  assert.equal(check.title,'收到了祥瑞1000元礼品卡'); assert.equal(check.open,true); assert.equal(check.more,true);
  await contents.executeJavaScript(`(() => {
    closeTimelineDetail();
    const event = timelineState.events.find(e=>e.title==='收到了祥瑞1000元礼品卡');
    const node = document.querySelector('.timeline-waveform-node[data-timeline-event-id="'+event.id+'"]');
    node.dispatchEvent(new MouseEvent('click',{bubbles:true}));
  })()`);
  await new Promise(r => setTimeout(r,220));
  assert.equal(await contents.executeJavaScript(`dom.timelineDetailCard.getBoundingClientRect().bottom < document.querySelector('.timeline-date-tick').getBoundingClientRect().top`),true,'Details must not cover the date axis');
  const width = win.getBounds().width;
  if (artifactDir) {
    await fs.mkdir(artifactDir,{recursive:true});
    await fs.writeFile(path.join(artifactDir,`timeline-${width}.png`),(await contents.capturePage()).toPNG());
    const clip = await contents.executeJavaScript(`(() => { const r=dom.timelinePanel.getBoundingClientRect(); return {x:Math.floor(r.x),y:Math.floor(r.y),width:Math.floor(r.width),height:Math.min(Math.ceil(r.height),innerHeight-Math.ceil(r.y))}; })()`);
    await fs.writeFile(path.join(artifactDir,`timeline-panel-${width}.png`),(await contents.capturePage(clip)).toPNG());
  }
  const originalBounds = win.getBounds();
  win.setSize(width - 80, originalBounds.height);
  await new Promise(r => setTimeout(r,200));
  const resized = await contents.executeJavaScript(`(async () => {
    let snapshot;
    for(let i=0;i<20;i++) {
      snapshot={width:Number(document.querySelector('.timeline-waveform-svg').getAttribute('width')),canvas:dom.timelineCanvas.clientWidth,route:currentRoute,zoom:timelineTrackView().zoom};
      if(Math.abs(snapshot.width-Math.max(620,snapshot.canvas-2))<=1) return snapshot;
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    return snapshot;
  })()`);
  assert.ok(Math.abs(resized.width - Math.max(620, resized.canvas - 2)) <= 1, JSON.stringify(resized));
  win.setBounds(originalBounds);
  await new Promise(r => setTimeout(r,200));
  const interaction = await contents.executeJavaScript(`(async () => {
    dom.timelineDetailEdit.click();
    const editWorks = dom.timelineEventTitle.value==='收到了祥瑞1000元礼品卡';
    closeModal(dom.timelineEventModal); closeTimelineDetail();
    await setTimelineSettings({viewMode:'list'});
    const listCount = document.querySelectorAll('.timeline-list-row').length;
    const listVisible = !dom.timelineList.hidden && dom.timelineCanvas.hidden;
    await setTimelineSettings({selectedTrackId:'work',viewMode:'timeline'});
    await setTimelineTrackView({selectedMonth:9,scope:'month',selectedYear:2026});
    const workLabels = [...document.querySelectorAll('.timeline-date-tick[data-recorded="true"]')].map(t=>t.textContent);
    const workNodes = document.querySelectorAll('.timeline-waveform-node').length;
    return {editWorks,listCount,listVisible,workLabels,workNodes};
  })()`);
  assert.equal(interaction.editWorks,true); assert.equal(interaction.listCount,3); assert.equal(interaction.listVisible,true);
  assert.deepEqual(interaction.workLabels,['9/12']); assert.equal(interaction.workNodes,1);
  if (artifactDir) await fs.writeFile(path.join(artifactDir,`timeline-work-${width}.png`),(await contents.capturePage()).toPNG());
  await contents.executeJavaScript(`setTimelineSettings({selectedTrackId:'personal',viewMode:'list'})`);
  if (artifactDir) await fs.writeFile(path.join(artifactDir,`timeline-list-${width}.png`),(await contents.capturePage()).toPNG());
  const edgeCases = await contents.executeJavaScript(`(async () => {
    for(const date of ['2026-09-09','2026-09-11']) await window.siteNest.addTimelineEvent({title:'相邻日期测试',startDate:date,trackId:'personal',workspaceId:'personal'});
    await setTimelineSettings({viewMode:'timeline'});
    const keyboardTick = [...document.querySelectorAll('.timeline-date-tick text')].find(t=>t.textContent==='9/4');
    keyboardTick.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    const keyboard = dom.timelineDetailTitle.textContent==='完成一次学习记录' && dom.timelineDetailLayer.classList.contains('is-open');
    closeTimelineDetail();
    const pills = [...document.querySelectorAll('.timeline-date-tick rect')].map(e=>e.getBoundingClientRect());
    const overlap = pills.some((a,i)=>pills.slice(i+1).some(b=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top));
    await setTimelineSettings({search:'不存在的测试记录'});
    const empty = !!document.querySelector('.timeline-waveform-empty') && !document.querySelector('.timeline-date-tick[data-recorded="true"]');
    await setTimelineSettings({search:''});
    return {overlap,empty,keyboard};
  })()`);
  assert.equal(edgeCases.overlap,false); assert.equal(edgeCases.empty,true); assert.equal(edgeCases.keyboard,true);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({timelinePresentationProbe:{...check,...interaction,consoleErrors:errors.length}}));
};
