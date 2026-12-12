const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { createMediaDraftShutdownGuard } = require("../../electron/media/draft-shutdown.cjs");

function fixture(flushDrafts, flushContext, flushEnglish) {
  const value = { destroyed: false, calls: 0, url: "file:///isolated/renderer/index.html" };
  const context = { setTimeout, clearTimeout, window: { siteNestMediaLibrary: flushDrafts ? { flushDrafts } : undefined,
    QiyeEnglishLearning: flushEnglish ? { flushDrafts: flushEnglish } : undefined,
    siteNestSiteLibraryContext: flushContext ? { flush: flushContext } : undefined } };
  value.window = {
    isDestroyed: () => value.destroyed,
    webContents: {
      isDestroyed: () => value.destroyed,
      getURL: () => value.url,
      executeJavaScript: script => { value.calls += 1; return vm.runInNewContext(script, context); },
    },
  };
  return value;
}

test("shutdown waits for the renderer's durable draft acknowledgement and coalesces repeated closes", async () => {
  let finish;
  const value = fixture(() => new Promise(resolve => { finish = resolve; }));
  const guard = createMediaDraftShutdownGuard();
  const first = guard.flush(value.window);
  assert.equal(guard.flush(value.window), first);
  let settled = false;
  void first.then(() => { settled = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  assert.equal(value.calls, 1);
  finish(true);
  assert.equal(await first, true);
});

test("site reading positions flush on exit but failure cannot bypass media acknowledgement", async () => {
  let calls = 0;
  const context = () => { calls += 1; throw Error("private navigation detail"); };
  const guard = createMediaDraftShutdownGuard();
  assert.equal(await guard.flush(fixture(async () => true, context).window), true);
  assert.equal(await guard.flush(fixture(async () => false, context).window), false);
  assert.equal(calls, 2);
});

test("English practice drafts must finish durably before exit alongside media drafts", async () => {
  const guard = createMediaDraftShutdownGuard();
  assert.equal(await guard.flush(fixture(async () => true, undefined, async () => false).window), false);
  assert.equal(await guard.flush(fixture(async () => false, undefined, async () => true).window), false);
  assert.equal(await guard.flush(fixture(async () => true, undefined, async () => true).window), true);
  assert.equal(await guard.flush(fixture(undefined, undefined, async () => { throw Error("private English draft"); }).window), false);
});

test("a hanging site position write is bounded independently of the media draft gate", async () => {
  const started = Date.now(); let mediaSaved = false;
  const value = fixture(async () => { mediaSaved = true; return true; }, () => new Promise(() => {}));
  assert.equal(await createMediaDraftShutdownGuard({ timeoutMs: 1500 }).flush(value.window), true);
  assert.equal(mediaSaved, true); assert.ok(Date.now() - started < 1300);
});

test("failed draft saves cancel shutdown and a subsequent explicit attempt can retry", async () => {
  let saved = false;
  const value = fixture(async () => saved), failures = [];
  const guard = createMediaDraftShutdownGuard({ onFailure: (_window, reason) => failures.push(reason) });
  assert.equal(await guard.flush(value.window), false);
  assert.deepEqual(failures, ["failed"]);
  saved = true;
  assert.equal(await guard.flush(value.window), true);
  assert.equal(value.calls, 2);
});

test("a timed out save never approves the original exit when it completes later", async () => {
  let finish;
  const value = fixture(() => new Promise(resolve => { finish = resolve; })), failures = [];
  const guard = createMediaDraftShutdownGuard({ timeoutMs: 15, onFailure: (_window, reason) => failures.push(reason) });
  assert.equal(await guard.flush(value.window), false);
  assert.deepEqual(failures, ["timeout"]);
  finish(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(failures, ["timeout"]);
});

test("renderer failures do not leak draft errors or permit exit even if reporting fails", async () => {
  const value = fixture(async () => { throw new Error("private draft content"); }), failures = [];
  const guard = createMediaDraftShutdownGuard({ onFailure: (_window, reason) => { failures.push(reason); throw new Error("report unavailable"); } });
  assert.equal(await guard.flush(value.window), false);
  assert.deepEqual(failures, ["failed"]);
});

test("uncreated, destroyed and not-yet-loaded media renderers do not block exit", async () => {
  const guard = createMediaDraftShutdownGuard();
  assert.equal(await guard.flush(null), true);
  const unloaded = fixture();
  assert.equal(await guard.flush(unloaded.window), true);
  unloaded.url = "";
  assert.equal(await guard.flush(unloaded.window), true);
  assert.equal(unloaded.calls, 1);
  unloaded.destroyed = true;
  assert.equal(await guard.flush(unloaded.window), true);
  assert.equal(unloaded.calls, 1);
});

test("a window destroyed during preparation settles safely without a failure prompt", async () => {
  let finish;
  const value = fixture(() => new Promise(resolve => { finish = resolve; })), failures = [];
  const guard = createMediaDraftShutdownGuard({ onFailure: (_window, reason) => failures.push(reason) });
  const result = guard.flush(value.window);
  await new Promise(resolve => setImmediate(resolve));
  value.destroyed = true;
  finish(false);
  assert.equal(await result, true);
  assert.deepEqual(failures, []);
});

const mainSource = fs.readFileSync(path.join(__dirname, "../../electron/main.cjs"), "utf8");
function quitFixture(flush, { sync, pendingUploads = 0 } = {}) {
  const calls = { prevented: 0, quit: 0, sync: 0, cleanup: 0, flush: 0 };
  let listener;
  const context = vm.createContext({
    isQuitting: true, quitSyncAttempted: false, quitDraftsApproved: false, quitPreparation: undefined,
    traceCheckin() {}, mainWindow: {}, setTimeout() {}, clearTimeout() {}, clearInterval() {},
    recordSyncStore: { runtimeSummary: () => ({ pendingUploadCount: pendingUploads }) },
    net: { isOnline: () => true },
    runAutomaticIncrementalSync: () => { calls.sync += 1; return sync?.(); },
    mediaDraftShutdownGuard: { flush: async () => { calls.flush += 1; return flush(); } },
    mediaLibraryService: { stop: () => { calls.cleanup += 1; } },
    app: {
      on: (_event, callback) => { listener = callback; },
      quit: () => { calls.quit += 1; listener({ preventDefault: () => { calls.prevented += 1; } }); },
    },
  });
  for (const name of [
    "incrementalSyncDebounceTimer", "incrementalSyncTimer", "zohoDashboardAbortController", "taskReminderScheduler",
    "usageTrackerTimer", "usageTracker", "userScriptMetricsFlushTimer", "userScriptMetricsDirty", "desktopNotificationService",
    "companionRuntimeService", "weatherService", "conversationService", "englishReviewService", "englishWindowController", "companionAIService", "downloadManager",
    "companionWidgetAlertTimer", "companionWidgetAlertMessage", "trayService", "webViewLifecycleManager",
    "lifecycleEnforcementTimer", "pageResourceService", "checkinScheduler", "nodeSeekCheckinWindow", "automationWindow",
  ]) context[name] = undefined;
  const start = mainSource.indexOf('app.on("before-quit", (event) => {');
  assert.ok(start > 0);
  vm.runInContext(mainSource.slice(start), context);
  return { context, calls, quit: () => listener({ preventDefault: () => { calls.prevented += 1; } }) };
}

test("production quit preparation serializes sync and draft flush, and duplicate attempts do not clean up early", async () => {
  let finishSync, finishDraft;
  const sync = new Promise(resolve => { finishSync = resolve; });
  const draft = new Promise(resolve => { finishDraft = resolve; });
  const h = quitFixture(() => draft, { sync: () => sync, pendingUploads: 1 });
  h.quit(); h.quit();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.sync, 1);
  assert.equal(h.calls.flush, 0);
  assert.equal(h.calls.cleanup, 0);
  finishSync();
  await new Promise(resolve => setImmediate(resolve));
  h.quit();
  assert.equal(h.calls.flush, 1);
  assert.equal(h.calls.cleanup, 0);
  finishDraft(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.quit, 1);
  assert.equal(h.calls.cleanup, 1);
  assert.equal(h.context.quitDraftsApproved, true);
  assert.equal(h.context.isQuitting, true);
});

test("production cancelled quit restores running state and permits a later successful attempt", async () => {
  let saved = false;
  const h = quitFixture(() => saved);
  h.quit();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.cleanup, 0);
  assert.equal(h.calls.quit, 0);
  assert.equal(h.context.isQuitting, false);
  assert.equal(h.context.quitSyncAttempted, false);
  assert.equal(h.context.quitDraftsApproved, false);
  assert.equal(h.context.quitPreparation, undefined);
  saved = true;
  h.quit();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.quit, 1);
  assert.equal(h.calls.cleanup, 1);
});

test("production quit waits for independent English drafts and leaves every window open on conflict", async () => {
  const h = quitFixture(() => true);
  let saved = false, closeCalls = 0;
  h.context.englishWindowController = { flushAll: async () => saved, closeAll: async () => { closeCalls++; return true; } };
  h.quit();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls.quit, 0);
  assert.equal(h.calls.flush, 0);
  assert.equal(h.calls.cleanup, 0);
  assert.equal(closeCalls, 0);
  saved = true;
  h.quit();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(closeCalls, 1);
  assert.equal(h.calls.flush, 1);
  assert.equal(h.calls.quit, 1);
});

test("production quit continues to protect local drafts after final cloud sync fails", async () => {
  for (const saved of [true, false]) {
    const h = quitFixture(() => saved, {
      pendingUploads: 1,
      sync: () => Promise.reject(new Error("isolated sync failure")),
    });
    h.quit();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(h.calls.sync, 1);
    assert.equal(h.calls.flush, 1);
    assert.equal(h.calls.quit, saved ? 1 : 0);
    assert.equal(h.calls.cleanup, saved ? 1 : 0);
    assert.equal(h.context.quitDraftsApproved, saved);
    assert.equal(h.context.isQuitting, saved);
  }
});

test("production close preserves other windows and browser views until approved while hiding to tray remains available", async () => {
  const calls = { quit: 0, hidden: 0, destroyed: 0, flush: 0, closed: 0 };
  let listener, hide = false, finish;
  let pending = new Promise(resolve => { finish = resolve; });
  let prevented = 0;
  const close = () => listener({ preventDefault: () => { prevented += 1; } });
  const context = vm.createContext({
    isQuitting: false, quitDraftsApproved: false, cachedState: { taskSettings: {} },
    appBackgroundService: { shouldHideOnClose: () => hide },
    mainWindow: { on: (_event, callback) => { listener = callback; }, hide: () => { calls.hidden += 1; },
      isDestroyed: () => false, close: () => { calls.closed += 1; close(); } },
    mediaDraftShutdownGuard: { flush: () => { calls.flush += 1; return pending; } },
    managedPopupService: undefined, trayService: undefined,
    destroyAllWorkspaceBrowserViews: () => { calls.destroyed += 1; },
    app: { quit: () => { calls.quit += 1; } },
  });
  const start = mainSource.indexOf("  let closeDraftPreparation;");
  const end = mainSource.indexOf('  mainWindow.on("closed"', start);
  assert.ok(start > 0 && end > start);
  vm.runInContext(mainSource.slice(start, end), context);
  close(); close();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(prevented, 2); assert.equal(calls.quit, 0); assert.equal(calls.destroyed, 0);
  assert.equal(calls.flush, 1); assert.equal(calls.closed, 0);
  finish(false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.destroyed, 0); assert.equal(calls.closed, 0);
  pending = Promise.resolve(true);
  close();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.closed, 1); assert.equal(calls.destroyed, 1); assert.equal(calls.quit, 0);
  // Simulate another close that was cancelled by a separate lifecycle handler:
  // the approval is one-shot, so a new close must check drafts again.
  close();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.flush, 3); assert.equal(calls.closed, 2); assert.equal(calls.quit, 0);
  hide = true;
  close();
  assert.equal(calls.quit, 0); assert.equal(calls.hidden, 1); assert.equal(calls.flush, 4);
  hide = false; context.quitDraftsApproved = true;
  close();
  assert.equal(prevented, 5); assert.equal(calls.destroyed, 4); assert.equal(calls.quit, 0);
});
