const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTimelineWaveform, dateAxis, trendPath } = require('../../renderer/timeline-trend.js');

test('date pills use only recorded dates from the selected track, respecting precision and duration', () => {
  const events = [
    {id:'a', trackId:'personal', startDate:'2026-09-04'},
    {id:'b', trackId:'personal', startDate:'2026-09-10'},
    {id:'c', trackId:'work', startDate:'2026-09-11'},
    {id:'d', trackId:'personal', startDate:'2026-08-01', ongoing:true},
    {id:'e', trackId:'personal', startDate:'2026-09'},
    {id:'f', trackId:'personal', startDate:'2026-09-04'},
  ];
  const ticks = dateAxis(buildTimelineWaveform(events,{year:2026,month:9,scope:'month',trackId:'personal'}));
  assert.equal(ticks.length,30);
  assert.deepEqual(ticks.filter(t=>t.events.length).map(t=>[t.label,t.events.length]),[['9/4',2],['9/10',1]]);
  const work = dateAxis(buildTimelineWaveform(events,{year:2026,month:9,scope:'month',trackId:'work'}));
  assert.deepEqual(work.filter(t=>t.events.length).map(t=>t.label),['9/11']);
  assert.equal(dateAxis(buildTimelineWaveform([],{year:2028,month:2,scope:'month'})).length,29);
});

test('smooth curve connects observations only with bounded controls and no extrapolated days', () => {
  assert.equal(trendPath([],v=>v,v=>v),'');
  assert.equal(trendPath([{position:.3,value:1}],v=>v*100,v=>v*10),'M30.00,10.00');
  assert.equal(trendPath([{position:.3,value:1},{position:.9,value:-5}],v=>v*100,v=>v*10),
    'M30.00,10.00 C50.00,10.00 70.00,-50.00 90.00,-50.00');
});
