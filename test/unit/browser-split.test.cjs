const test = require('node:test');
const assert = require('node:assert/strict');
const { splitRatio, splitLayout, splitMembers } = require('../../electron/browser/split-layout.cjs');

test('split leaves a ten pixel pointer gap, conserves viewport width, clamps ratio and scales with sidebar', () => {
  const area = { x: 270, y: 150, width: 1000, height: 620 };
  for (const ratio of [0, 0.25, 0.5, 0.75, 1, NaN, Infinity]) {
    const layout = splitLayout(area, ratio);
    assert.equal(layout.left.x, area.x);
    assert.equal(layout.right.x + layout.right.width, area.x + area.width);
    assert.equal(layout.right.x - layout.left.x - layout.left.width, 10);
    assert.equal(layout.divider.x, layout.left.x + layout.left.width);
    assert.equal(layout.left.height, area.height);
    assert.ok(layout.left.width >= 247 && layout.right.width >= 247);
  }
  assert.equal(splitRatio(NaN), 0.5);
  const narrow = splitLayout({ ...area, x: 420, width: 650 }, 0.5);
  assert.equal(narrow.left.width, 320);
  assert.equal(narrow.right.x, 750);
});

test('split must reference two live attached-capable tabs from the same workspace', () => {
  const left = { tabId: 'left' }, right = { tabId: 'right' };
  const workspace = { tabs: new Map([['left', left], ['right', right]]), split: { leftTabId: 'left', rightTabId: 'right' } };
  assert.deepEqual(splitMembers(workspace), [left, right]);
  right.detached = true; assert.deepEqual(splitMembers(workspace), []);
  right.detached = false; workspace.tabs.delete('left'); assert.deepEqual(splitMembers(workspace), []);
  workspace.split.leftTabId = 'right'; assert.deepEqual(splitMembers(workspace), []);
  assert.deepEqual(splitMembers(null), []);
});
