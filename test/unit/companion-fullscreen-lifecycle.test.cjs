const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { CompanionRuntimeService } = require('../../electron/companion/runtime-service.cjs');

const main = fs.readFileSync(path.resolve(__dirname, '../../electron/main.cjs'), 'utf8');
function section(start, end) {
  const first = main.indexOf(start), last = main.indexOf(end, first);
  assert.ok(first >= 0 && last > first, `Actual lifecycle implementation found: ${start}`);
  return main.slice(first, last);
}

function fixture({ detached = false, asynchronous = false, alreadyFullscreen = false } = {}) {
  const events = new Map(), order = [], snapshots = [], timers = [];
  let actualFullscreen = alreadyFullscreen;
  const owner = {
    isDestroyed: () => false, isFullScreen: () => actualFullscreen,
    isVisible: () => true, isFocused: () => true, isMinimized: () => false,
    setFullScreen: value => {
      order.push(`set:${value}`);
      if (!asynchronous) { actualFullscreen = value; events.get(value ? 'enter-full-screen' : 'leave-full-screen')?.(); }
    },
    on: (event, callback) => { events.set(event, callback); },
    contentView: { removeChildView: () => { order.push('removed'); } },
  };
  const mainWindow = detached ? { ...owner, isFullScreen: () => false } : owner;
  const tab = { tabId: 'fixture-tab', workspaceId: 'personal', viewOwner: detached ? 'detached' : 'main',
    attached: true, detached, detachedWindow: detached ? owner : null,
    view: { webContents: { isDestroyed: () => false, getURL: () => 'https://example.test/video' } } };
  const scope = vm.createContext({
    mainWindow, mainWindowFullscreen: !detached && alreadyFullscreen, win: owner, tab, siteViewBounds: { x: 200, y: 80, width: 900, height: 600 },
    workspaceBrowserContexts: new Map(), splitMembers: () => [],
    activeBrowserContext: () => tab, browserOwnerWindow: () => owner,
    liveViewContents: view => view?.webContents || null,
    applySiteViewBounds: () => { order.push('main-bounds'); },
    applyDetachedViewBounds: () => { order.push('detached-bounds'); },
    setTimeout: callback => { timers.push(callback); return { unref() {} }; },
    companionSystemLocked: false, companionSystemSleeping: false,
    checkinScheduler: null, googleSyncMeta: null, URL,
  });
  vm.runInContext(section('function companionRuntimeContext()', 'function companionPageWidgetInput('), scope);
  const runtime = new CompanionRuntimeService({ settings: { enabled: true, wellness: { enabled: false } },
    now: () => 1792764000000, getContext: () => scope.companionRuntimeContext(), getIdleSeconds: () => 0,
    onSnapshot: snapshot => { snapshots.push(snapshot); order.push(`tick:${snapshot.quietReason || 'visible'}`); } });
  scope.companionRuntimeService = runtime;
  vm.runInContext(section('function enterHtmlFullscreen(', 'function attachSiteView('), scope);
  vm.runInContext(section('function detachSiteViewFromOwner(', 'function destroySiteView('), scope);
  const registrations = main.split('\n').filter(line => line.includes(`${detached ? 'win' : 'mainWindow'}.on("`) && /"(?:enter|leave)-full-screen"/.test(line));
  assert.equal(registrations.length, 2, 'Both final native fullscreen transitions must refresh geometry and companion state');
  vm.runInContext(registrations.join('\n'), scope);
  return { scope, tab, owner, order, snapshots, timers,
    native(value) { actualFullscreen = value; events.get(value ? 'enter-full-screen' : 'leave-full-screen')(); },
    nativeBeforeGetter(value) { events.get(value ? 'enter-full-screen' : 'leave-full-screen')(); },
    current: () => snapshots.at(-1), fullscreen: () => actualFullscreen };
}

test('HTML fullscreen hides immediately and restores companion after the owned window exits fullscreen', () => {
  const f = fixture();
  f.scope.enterHtmlFullscreen(f.tab);
  assert.equal(f.current().quietReason, 'fullscreen'); assert.equal(f.current().state, 'silentHidden');
  assert.equal(f.fullscreen(), true);
  f.order.length = 0;
  f.scope.leaveHtmlFullscreen(f.tab);
  assert.equal(f.fullscreen(), false); assert.equal(f.current().quietReason, null);
  assert.notEqual(f.current().state, 'silentHidden');
  assert.ok(f.order.indexOf('set:false') < f.order.indexOf('tick:visible'));
  const before = f.order.length; f.timers.forEach(callback => callback());
  assert.equal(f.order.length, before, 'A delayed enter callback cannot resize or resurrect the ended fullscreen context');
});

test('the final native exit event restores companion when the OS fullscreen transition is asynchronous', () => {
  const f = fixture({ asynchronous: true });
  f.scope.enterHtmlFullscreen(f.tab); f.native(true);
  f.scope.leaveHtmlFullscreen(f.tab);
  assert.equal(f.current().quietReason, 'fullscreen', 'The OS can still report fullscreen immediately after the exit request');
  f.native(false);
  assert.equal(f.current().quietReason, null); assert.notEqual(f.current().state, 'silentHidden');
  assert.deepEqual(f.order.slice(-2), ['main-bounds', 'tick:visible']);
});

test('native main-window fullscreen alone updates companion without waiting for the periodic tick', () => {
  const f = fixture();
  f.native(true); assert.equal(f.current().quietReason, 'fullscreen'); assert.equal(f.current().state, 'silentHidden');
  f.native(false); assert.equal(f.current().quietReason, null); assert.notEqual(f.current().state, 'silentHidden');
});

test('native fullscreen event direction wins while the Windows getter still reports the previous value', () => {
  const f = fixture({ asynchronous: true });
  f.nativeBeforeGetter(true);
  assert.equal(f.fullscreen(), false, 'The getter still reflects the pre-enter state');
  assert.equal(f.current().quietReason, 'fullscreen'); assert.equal(f.current().state, 'silentHidden');
  assert.equal(f.scope.companionRuntimeContext().fullscreen, true);
  f.native(true);
  f.nativeBeforeGetter(false);
  assert.equal(f.fullscreen(), true, 'The getter still reflects the pre-exit state');
  assert.equal(f.current().quietReason, null); assert.notEqual(f.current().state, 'silentHidden');
  assert.equal(f.scope.companionRuntimeContext().fullscreen, false);
});

test('leaving HTML fullscreen preserves a window that was already fullscreen before the video', () => {
  const f = fixture({ alreadyFullscreen: true });
  f.scope.enterHtmlFullscreen(f.tab); f.scope.leaveHtmlFullscreen(f.tab);
  assert.equal(f.fullscreen(), true); assert.equal(f.current().quietReason, 'fullscreen');
  assert.equal(f.order.some(item => item.startsWith('set:')), false);
});

test('detaching or closing either owner clears HTML fullscreen before removing its native page view', () => {
  for (const detached of [false, true]) {
    const f = fixture({ detached }); f.scope.enterHtmlFullscreen(f.tab);
    f.native(true); f.order.length = 0;
    f.scope.detachSiteViewFromOwner(f.tab);
    assert.equal(f.tab.htmlFullscreenActive, false); assert.equal(f.tab.htmlFullscreenOwner, null);
    assert.equal(f.tab.viewOwner, 'none'); assert.equal(f.tab.attached, false);
    assert.equal(f.current().quietReason, null);
    assert.ok(f.order.indexOf('tick:visible') < f.order.indexOf('removed'));
    const before = f.snapshots.length; f.native(false);
    assert.equal(f.snapshots.length, before + 1);
    assert.deepEqual(f.order.slice(-2), [detached ? 'detached-bounds' : 'main-bounds', 'tick:visible']);
  }
});
