const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function fixture() {
  const source = fs.readFileSync(path.join(__dirname, "../../electron/main.cjs"), "utf8");
  const state = { minimized:false, area:{width:1200,height:800}, applied:null };
  const tab = { view:{setBounds:bounds => {state.applied = {...bounds};}} };
  const scope = vm.createContext({
    mainWindow:{isDestroyed:()=>false,isMinimized:()=>state.minimized,getContentBounds:()=>state.area},
    siteViewBounds:{x:250,y:80,width:950,height:720},
    activeBrowserContext:()=>tab, liveViewContents:view=>view ? {} : null,
  });
  vm.runInContext(source.slice(source.indexOf("function sanitizeBounds("), source.indexOf("function enterHtmlFullscreen(")), scope);
  return { state, tab, scope, apply:bounds=>scope.applySiteViewBounds(bounds), cached:()=>({...scope.siteViewBounds}) };
}

test("native clipping never replaces requested bounds, including before minimized is reported", () => {
  const f = fixture();
  f.apply();
  const expected = f.cached();
  f.state.area = {width:0,height:0};
  f.apply();
  assert.deepEqual(f.cached(), expected);
  assert.deepEqual(f.state.applied, expected);
  f.state.area = {width:800,height:600};
  f.apply();
  assert.deepEqual(f.state.applied, {x:250,y:80,width:550,height:520});
  assert.deepEqual(f.cached(), expected);
  f.state.area = {width:1200,height:800};
  f.apply();
  assert.deepEqual(f.state.applied, expected);
});

test("minimized and invalid DOM measurements are ignored and detached views are not resized", () => {
  const f = fixture();
  f.apply();
  const expected = f.cached();
  f.state.minimized = true;
  f.apply({x:0,y:0,width:120,height:120});
  assert.deepEqual(f.cached(), expected);
  f.state.minimized = false;
  for (const width of [0,-1,Infinity,NaN]) f.apply({...expected,width});
  assert.deepEqual(f.cached(), expected);
  f.tab.detached = true;
  f.apply({...expected,width:800});
  assert.deepEqual(f.state.applied, expected);
});
