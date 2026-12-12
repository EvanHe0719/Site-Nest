const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const status = require("../../renderer/site-session-status.js");

const appSource = fs.readFileSync(path.join(__dirname, "../../renderer/app.js"), "utf8");
const wrapper = appSource.match(/function siteLibrarySessions\([^]*?\n\}/)?.[0];
assert.ok(wrapper, "exercise the production site-card navigation wrapper");

function deferred() {
  let resolve, reject, enter;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  const entered = new Promise(yes => { enter = yes; });
  const calls = [];
  return { resolve, reject, entered, calls, call: (...args) => { calls.push(args); enter(); return promise; } };
}

function fixture(patch = {}) {
  const session = { tabId: "selected-tab", siteId: "saved-site", workspaceId: "work", browserProfileId: "staff",
    url: "http://127.0.0.1:4174/?appPage=credentials&customerId=167", detached: false, ...patch };
  let sessions = [{ ...session }], options;
  const calls = { selected: [], detached: [], presented: [], committed: [], reconciled: 0, closed: 0 };
  const snapshot = (tab = sessions[0]) => ({ workspaceId: "work", activeTabId: tab.tabId, tabs: [{ ...tab }] });
  const context = {
    URL, siteLibrarySessionsController: null, workspacePresentationSequence: 1, currentRoute: "sites",
    dom: { siteLibraryGrid: {} }, appState: { sites: [] },
    allCurrentSessions: () => sessions,
    openSite() {}, openModal() {}, closeModal() {}, showToast() {}, browserBounds: () => ({ width: 900, height: 600 }),
    prepareBrowserWorkspace: async () => true,
    browserStateFromResult: value => value?.browserState || value,
    presentTransientBrowserResult: value => { calls.presented.push(value); context.currentRoute = "browser-tabs"; },
    commitBrowserTabResult: value => calls.committed.push(value),
    reconcileSiteActionPresentation: async () => { calls.reconciled += 1; },
    window: { QiyeSiteSessionStatus: { ...status, create(value) { options = value; return {}; } }, siteNest: {
      selectBrowserTab: async (...args) => { calls.selected.push(args); return snapshot(); },
      focusDetachedBrowserTab: async (...args) => { calls.detached.push(args); return snapshot(); },
    } },
  };
  vm.runInNewContext(`${wrapper}\nsiteLibrarySessions();`, context);
  return { context, session, calls, snapshot,
    select: () => options.selectSession({ ...session }, () => { calls.closed += 1; }),
    setSessions(value) { sessions = value; },
    navigate() { context.workspacePresentationSequence += 1; context.currentRoute = "settings"; },
  };
}

for (const detached of [false, true]) {
  for (const fails of [false, true]) {
    test(`site return ${detached ? "detached" : "embedded"} late ${fails ? "failure" : "success"} preserves newer navigation`, { timeout: 1000 }, async () => {
      const f = fixture({ detached }), ipc = deferred();
      f.context.window.siteNest[detached ? "focusDetachedBrowserTab" : "selectBrowserTab"] = ipc.call;
      const operation = f.select();
      await ipc.entered;
      f.navigate();
      if (fails) ipc.reject(new Error("late IPC error")); else ipc.resolve(f.snapshot());
      assert.equal(await operation, false);
      assert.equal(f.context.currentRoute, "settings");
      assert.equal(f.calls.closed, 0, "a stale action must not close a current picker");
      assert.equal(f.calls.presented.length, 0);
      assert.equal(f.calls.committed.length, 0);
      assert.equal(f.calls.reconciled, 1, "reconcile native presentation even when the stale IPC fails");
    });
  }
}

test("site return abandons an older preparation before issuing tab selection", async () => {
  const f = fixture();
  f.context.prepareBrowserWorkspace = async () => false;
  assert.equal(await f.select(), false);
  assert.deepEqual(f.calls.selected, []);
  assert.equal(f.calls.closed, 0);
});

for (const siteId of ["saved-site", null]) {
  test(`Customer ${siteId ? "bound" : "unbound"} URL change during workspace preparation cannot switch to the wrong customer`, { timeout: 1000 }, async () => {
    const f = fixture({ siteId }), preparing = deferred();
    f.context.prepareBrowserWorkspace = preparing.call;
    const operation = f.select();
    await preparing.entered;
    f.setSessions([{ ...f.session, url: f.session.url.replace("167", "168") }]);
    preparing.resolve(true);
    await assert.rejects(operation, /已关闭或已跳到其他客户/);
    assert.deepEqual(f.calls.selected, []);
    assert.equal(f.calls.presented.length, 0);
    assert.equal(f.calls.closed, 0);
  });
}

test("a Customer navigation while selection is pending is reconciled and not presented as the requested customer", { timeout: 1000 }, async () => {
  const f = fixture(), ipc = deferred();
  f.context.window.siteNest.selectBrowserTab = ipc.call;
  const operation = f.select();
  await ipc.entered;
  ipc.resolve(f.snapshot({ ...f.session, url: f.session.url.replace("167", "168") }));
  await assert.rejects(operation, /网页状态已变化/);
  assert.equal(f.calls.reconciled, 1);
  assert.equal(f.calls.presented.length, 0);
  assert.equal(f.calls.closed, 0);
});

test("closed or moved-profile tab during workspace preparation cannot be selected", { timeout: 1000 }, async () => {
  for (const mutation of [() => [], tab => [{ ...tab, browserProfileId: "other" }], tab => [{ ...tab, workspaceId: "personal" }]]) {
    const f = fixture(), preparing = deferred();
    f.context.prepareBrowserWorkspace = preparing.call;
    const operation = f.select();
    await preparing.entered;
    f.setSessions(mutation(f.session));
    preparing.resolve(true);
    await assert.rejects(operation, /已关闭或已跳到其他客户/);
    assert.deepEqual(f.calls.selected, []);
  }
});

test("normal bound site keeps navigated page and fresh detached status determines focus behavior", async () => {
  const f = fixture({ url: "https://example.test/start" });
  f.setSessions([{ ...f.session, url: "https://example.test/reading", detached: true }]);
  assert.equal(await f.select(), true);
  assert.equal(f.calls.detached.length, 1);
  assert.deepEqual(f.calls.selected, []);
  assert.equal(f.calls.committed.length, 1);
  assert.equal(f.calls.presented.length, 0);
  assert.equal(f.calls.closed, 1);
});

test("current embedded selection presents without extra navigation or a redundant IPC", async () => {
  const f = fixture();
  assert.equal(await f.select(), true);
  assert.equal(f.calls.selected.length, 1);
  assert.equal(f.calls.selected[0][0], "selected-tab");
  assert.equal(f.calls.presented.length, 1);
  assert.equal(f.calls.committed.length, 0);
  assert.equal(f.calls.reconciled, 0);
  assert.equal(f.calls.closed, 1);
});

test("a current IPC failure remains retryable instead of reporting success", async () => {
  const f = fixture();
  f.context.window.siteNest.selectBrowserTab = async () => { throw new Error("temporary selection failure"); };
  await assert.rejects(f.select(), /temporary selection failure/);
  assert.equal(f.calls.closed, 0);
  assert.equal(f.calls.presented.length, 0);
});

test("a new form modal opened while site return is pending remains above the native webpage", { timeout: 1000 }, async () => {
  const f = fixture(), ipc = deferred();
  let modal = null;
  f.context.window.QiyeModals = { top: () => modal };
  f.context.window.siteNest.selectBrowserTab = ipc.call;
  const operation = f.select();
  await ipc.entered;
  modal = { id: "addSiteModal" };
  ipc.resolve(f.snapshot());
  assert.equal(await operation, false);
  assert.equal(f.calls.reconciled, 1);
  assert.equal(f.calls.closed, 0);
  assert.equal(f.calls.presented.length, 0);
  assert.equal(modal.id, "addSiteModal");
});

test("the originating site picker does not cancel its own successful selection", async () => {
  const f = fixture();
  const picker = { id: "siteSessionPicker" };
  f.context.window.QiyeModals = { top: () => picker };
  assert.equal(await f.select(), true);
  assert.equal(f.calls.closed, 1);
  assert.equal(f.calls.presented.length, 1);
  assert.equal(f.calls.reconciled, 0);
});
