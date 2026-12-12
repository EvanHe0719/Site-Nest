const test = require("node:test");
const assert = require("node:assert/strict");
const { liveViewContents } = require("../../electron/browser/view-lifetime.cjs");

test("view lifetime handles missing, disposed and destroyed native contents", () => {
  for (const view of [null, undefined, {}, {webContents:null}, {webContents:{isDestroyed:()=>true}}]) {
    assert.equal(liveViewContents(view), null);
  }
  assert.equal(liveViewContents({get webContents() {throw new Error("Object has been destroyed");}}), null);
});

test("view lifetime captures a live native handle once instead of repeating the getter", () => {
  let reads = 0;
  const contents = {id:42,isDestroyed:()=>false};
  const view = {get webContents() {reads++; return reads === 1 ? contents : undefined;}};
  assert.equal(liveViewContents(view), contents);
  assert.equal(reads, 1);
  assert.equal(liveViewContents(view), null);
});
