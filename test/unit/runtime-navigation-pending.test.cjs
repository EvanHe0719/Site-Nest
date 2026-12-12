const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const deferred = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };
const turn = () => new Promise(resolve => setImmediate(resolve));
function fixture({ holdSession = false } = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../../electron/main.cjs"), "utf8");
  const calls = [], session = deferred(); let sessionCalls = 0, viewNumber = 0;
  const newView = () => {
    const value = { id: ++viewNumber, url: "", destroyed: false, stopped: 0 };
    return { value, webContents: { getURL: () => value.url, isDestroyed: () => value.destroyed,
      getTitle: () => "fixture", isLoading: () => !value.url, stop: () => { value.stopped++; }, navigationHistory: {} } };
  };
  const tab = { browserProfileId: "fixture", browserState: { currentURL: "https://fixture.invalid/a", url: "https://fixture.invalid/a" }, view: newView() };
  const context = vm.createContext({
    ensureSiteView: value => value.view, normalizeUrl: value => new URL(value).toString(), normalizeNavigationReferrer: (_url, referrer) => referrer || "",
    waitForBrowserSession: () => { sessionCalls++; return holdSession ? session.promise : Promise.resolve(); },
    loadUrlAllowingRedirectAbort: (contents, url, options) => { const pending = deferred(); calls.push({ contents, url, options, ...pending }); return pending.promise; },
    compactBrowserState: (patch, value) => { Object.assign(value.browserState, patch, patch.url ? { currentURL: patch.url } : {}); },
    completeNavigationPerformanceTrace() {}, navigationPerformanceTracer: { mark() {} }, isSafeWebUrl: value => /^https?:/.test(value),
  });
  const extract = (first, last) => source.slice(source.indexOf(first), source.indexOf(last, source.indexOf(first)));
  vm.runInContext(extract("function ensureRuntimeTabView(", "async function waitForRuntimeTabNavigation(") +
    extract("async function browserActionForContext(", "async function browserAction("), context);
  return { tab, calls, session, newView, sessionCalls: () => sessionCalls,
    ensure: options => context.ensureRuntimeTabView(tab, options), action: action => context.browserActionForContext(tab, action) };
}

test("selecting the same blank view after loadURL starts reuses its pending navigation", async () => {
  const h = fixture(); h.ensure(); await turn(); assert.equal(h.calls.length, 1);
  const pending = h.tab.pendingNavigation; const requestId = h.tab.navigationRequestId;
  h.ensure(); h.ensure(); await turn();
  assert.equal(h.calls.length, 1, "Selecting an uncommitted page must not issue another loadURL");
  assert.equal(h.tab.pendingNavigation, pending); assert.equal(h.tab.navigationRequestId, requestId);
  h.calls[0].resolve(); await pending; assert.equal(h.tab.pendingNavigation, null); assert.equal(h.tab.pendingNavigationRequest, null);
});

test("same-target selections also share session initialization before navigation starts", async () => {
  const h = fixture({ holdSession: true }); h.ensure(); const pending = h.tab.pendingNavigation; h.ensure();
  assert.equal(h.sessionCalls(), 1); assert.equal(h.calls.length, 0); assert.equal(h.tab.pendingNavigation, pending);
  h.session.resolve(); await turn(); assert.equal(h.calls.length, 1); h.calls[0].resolve(); await pending;
});

test("force and different targets replace a pending navigation without its finalizer clearing the newer request", async () => {
  const h = fixture(); h.ensure(); await turn(); const first = h.tab.pendingNavigation;
  h.ensure({ forceURL: true }); await turn(); const second = h.tab.pendingNavigation;
  assert.equal(h.calls.length, 2); assert.notEqual(second, first);
  h.ensure({ url: "https://fixture.invalid/b" }); await turn(); const newest = h.tab.pendingNavigation, metadata = h.tab.pendingNavigationRequest;
  assert.deepEqual(h.calls.map(call => call.url), ["https://fixture.invalid/a", "https://fixture.invalid/a", "https://fixture.invalid/b"]);
  h.calls[0].resolve(); h.calls[1].reject(Error("obsolete load failed")); await Promise.all([first, second]);
  assert.equal(h.tab.pendingNavigation, newest); assert.equal(h.tab.pendingNavigationRequest, metadata); assert.equal(h.tab.browserState.error, "");
  h.calls[2].resolve(); await newest; assert.equal(h.tab.pendingNavigation, null); assert.equal(h.tab.pendingNavigationRequest, null);
});

test("stop invalidates a held navigation and explicit reload starts a fresh request", async () => {
  const h = fixture(); h.ensure(); await turn(); const stopped = h.tab.pendingNavigation;
  await h.action("stop"); assert.equal(h.tab.view.value.stopped, 1); assert.equal(h.tab.pendingNavigation, null);
  assert.equal(h.tab.pendingNavigationRequest, null); assert.equal(h.tab.browserState.navigationStopped, true);
  await h.action("reload"); await turn(); const retry = h.tab.pendingNavigation;
  assert.equal(h.calls.length, 2); assert.notEqual(retry, stopped); assert.equal(h.tab.browserState.navigationStopped, false);
  h.calls[0].reject(Error("ERR_ABORTED")); await stopped; assert.equal(h.tab.pendingNavigation, retry); assert.equal(h.tab.browserState.error, "");
  h.calls[1].resolve(); await retry;
});

test("a replaced view never inherits its predecessor's pending load or late error", async () => {
  const h = fixture(); h.ensure(); await turn(); const previous = h.tab.pendingNavigation, oldView = h.tab.view;
  oldView.value.destroyed = true; h.tab.view = h.newView(); h.ensure(); await turn(); const current = h.tab.pendingNavigation;
  assert.equal(h.calls.length, 2); assert.notEqual(h.calls[0].contents, h.calls[1].contents);
  h.calls[0].reject(Error("old destroyed view")); await previous;
  assert.equal(h.tab.pendingNavigation, current); assert.equal(h.tab.pendingNavigationRequest.view, h.tab.view); assert.equal(h.tab.browserState.error, "");
  h.calls[1].resolve(); await current;
});

test("failed loads release reuse metadata, while a committed page is selected without a new navigation", async () => {
  const h = fixture(); h.ensure(); await turn(); const failed = h.tab.pendingNavigation;
  h.calls[0].reject(Error("isolated network failure")); await failed;
  assert.equal(h.tab.pendingNavigation, null); assert.equal(h.tab.pendingNavigationRequest, null); assert.match(h.tab.browserState.error, /network failure/);
  h.ensure(); await turn(); const retry = h.tab.pendingNavigation; assert.equal(h.calls.length, 2);
  h.tab.view.value.url = "https://fixture.invalid/a"; h.calls[1].resolve(); await retry;
  h.ensure(); await turn(); assert.equal(h.calls.length, 2); assert.equal(h.tab.browserState.loading, false);
});
