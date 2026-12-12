const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const appSource = fs.readFileSync(path.join(__dirname, "../../renderer/app.js"), "utf8");
function functionSource(name) {
  const source = appSource.match(new RegExp(`(?:async )?function ${name}\\([^]*?\\n\\}`))?.[0];
  assert.ok(source, `renderer function ${name} exists`);
  return source;
}
function deferred() {
  let resolve, reject, enter;
  const calls = [];
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  const entered = new Promise(yes => { enter = yes; });
  return { resolve, reject, entered, calls, call: (...args) => { calls.push(args); enter(); return promise; } };
}
function state(workspaceId = "personal") {
  return {
    activeWorkspaceId: workspaceId,
    sites: [{ id: "saved-site", workspaceId: "personal", url: "https://example.test/" }],
    workspaces: [{ id: "personal" }, { id: "work" }],
    recentlyClosedTabs: [{ id: "closed", workspaceId: "personal", title: "阅读页", url: "https://example.test/reading" }],
    workspaceBrowserStates: {},
  };
}
function result() {
  return { state: state(), tabIds: ["opened-tab"], opened: 1, reused: 0, deferred: 0,
    browserState: { workspaceId: "personal", activeTabId: "opened-tab", hasOpenPage: true, tabs: [{ tabId: "opened-tab" }] } };
}
function fixture(names) {
  const calls = { reconciled: 0, restored: [], handled: [], hidden: 0, shown: [], selected: [], applied: 0, toasts: [], renderedAll: 0 };
  const context = {
    appState: state(), openingSiteLibraryGroup: false, workspacePresentationSequence: 0,
    workspaceSwitchInProgress: false, workspaceSwitchChain: Promise.resolve(), currentRoute: "sites",
    currentSite: { id: "saved-site", workspaceId: "personal", url: "https://example.test/", transient: false },
    browserSnapshot: { workspaceId: "personal", activeTabId: "second-copy", url: "https://example.test/second", tabs: [{ tabId: "second-copy" }] },
    document: { querySelectorAll: () => [], querySelector: () => null },
    dom: { browserPage: { classList: { contains: () => context.currentRoute.startsWith("site:") || context.currentRoute === "browser-tabs" } } },
    window: { siteNest: {
      getState: async () => state(context.appState.activeWorkspaceId),
      hideBrowser: () => { calls.hidden += 1; },
      showBrowser: async input => { calls.shown.push(input); return result().browserState; },
      selectBrowserTab: async (...args) => { calls.selected.push(args); return result().browserState; },
    } },
    activeWorkspaceId: () => context.appState.activeWorkspaceId,
    canLeaveSettingsSection: () => true,
    prepareBrowserWorkspace: async workspaceId => {
      context.workspacePresentationSequence += 1;
      context.appState.activeWorkspaceId = workspaceId;
      return true;
    },
    activeBrowserTab: snapshot => snapshot.tabs.find(tab => tab.tabId === snapshot.activeTabId),
    browserBounds: () => ({ x: 272, y: 84, width: 900, height: 650 }),
    browserStateFromResult: value => value?.browserState || value,
    applyReturnedState: value => { calls.applied += 1; if (value?.state) context.appState = value.state; },
    restoreWorkspaceBrowserPresentation: value => { calls.restored.push(value); context.currentRoute = "site:restored"; return true; },
    handleBrowserState: value => { calls.handled.push(value); context.browserSnapshot = value; },
    renderAll: () => { calls.renderedAll += 1; }, renderCurrentSessions() {}, renderWorkspaceSwitcher() {}, renderSiteLibrary() {},
    showToast: (...args) => calls.toasts.push(args), hostFromUrl: () => "example.test",
    reconcileSiteActionPresentation: async () => { calls.reconciled += 1; },
  };
  vm.createContext(context);
  for (const name of names) vm.runInContext(functionSource(name), context);
  return {
    context, calls,
    navigate(route, workspaceId = context.appState.activeWorkspaceId) {
      context.workspacePresentationSequence += 1;
      context.currentRoute = route;
      context.appState = state(workspaceId);
    },
  };
}

function navigationFixture(name) {
  const f = fixture([name]);
  Object.assign(f.calls, { searchSnapshots: [], presented: [], committed: [], localPages: [], resumed: 0, navigationUpdates: 0 });
  Object.assign(f.context.dom.browserPage.classList, { add() {}, remove() {}, toggle() {} });
  Object.assign(f.context, {
    globalSearchOpen: false,
    searchState: { engines: [], settings: { defaultSearchEngineId: 'google' }, history: [] },
    applySearchSnapshot: snapshot => f.calls.searchSnapshots.push(snapshot),
    presentTransientBrowserResult: value => { f.calls.presented.push(value); f.context.currentRoute = 'browser-tabs'; return value.browserState; },
    commitBrowserTabResult: value => { f.calls.committed.push(value); f.context.applyReturnedState(value); },
    setVisibleLocalPage: route => f.calls.localPages.push(route),
    resumeBrowserAfterModal: async () => { f.calls.resumed += 1; },
    sessionTitle: () => '已有会话', shortName: () => '页', colorFromString: () => '#123456',
    updateActiveNavigation: () => { f.calls.navigationUpdates += 1; },
    requestAnimationFrame: callback => callback(), syncBrowserBounds() {},
  });
  return f;
}

for (const action of ['search', 'session']) {
  for (const outcome of ['success', 'failure']) {
    for (const workspaceId of ['personal', 'work']) {
      test(`${action} late ${outcome} preserves newer settings and ${workspaceId} workspace`, { timeout: 1000 }, async () => {
        const name = action === 'search' ? 'openGeneralInput' : 'showSession';
        const f = navigationFixture(name), ipc = deferred();
        f.context.window.siteNest[action === 'search' ? 'openSearchInput' : 'selectBrowserTab'] = ipc.call;
        const operation = action === 'search'
          ? f.context.openGeneralInput('https://example.test/search')
          : f.context.showSession({ tabId: 'opened-tab', workspaceId: 'personal', url: 'https://example.test/session' });
        await ipc.entered;
        f.navigate('settings', workspaceId);
        f.context.canLeaveSettingsSection = () => false; // The new settings form may now be saving.
        if (outcome === 'success') ipc.resolve(result());
        else ipc.reject(new Error('迟到的网页请求失败'));
        await operation;
        assert.equal(f.context.currentRoute, 'settings', 'late success or failure must not restore its previous page');
        assert.equal(f.context.appState.activeWorkspaceId, workspaceId);
        assert.equal(f.calls.reconciled, 1, 'native selection must be reconciled with the current local page');
        assert.equal(f.calls.applied, 0, 'stale response must not apply an old workspace snapshot');
        assert.equal(f.calls.presented.length, 0);
        assert.equal(f.calls.committed.length, 0);
        assert.equal(f.calls.searchSnapshots.length, 0, 'stale search settings must not overwrite a newer draft');
        assert.equal(f.calls.localPages.length, 0);
        assert.equal(f.calls.resumed, 0);
        assert.equal(f.calls.toasts.length, 0, 'do not show a stale request failure on the new form');
      });
    }
  }
}

test('session opening rechecks a settings save that starts while workspace preparation is pending', { timeout: 1000 }, async () => {
  const f = navigationFixture('showSession'), preparation = deferred();
  f.context.currentRoute = 'settings';
  let saving = false;
  const guards = [];
  f.context.canLeaveSettingsSection = (_next, options) => { guards.push(options); return !saving; };
  f.context.prepareBrowserWorkspace = preparation.call;
  const operation = f.context.showSession({ tabId: 'opened-tab', workspaceId: 'personal', url: 'https://example.test/session' });
  await preparation.entered;
  saving = true;
  preparation.resolve(true);
  await operation;
  assert.equal(f.context.currentRoute, 'settings');
  assert.equal(f.calls.selected.length, 0, 'a newly started save blocks native tab selection');
  assert.equal(f.calls.committed.length, 0);
  assert.equal(guards.length, 2);
  assert.equal(guards[1].skipDirty, true, 'the second guard checks busy without repeating an accepted dirty confirmation');
});

test('normal search still applies its history and presents the requested page', async () => {
  const f = navigationFixture('openGeneralInput');
  f.context.window.siteNest.openSearchInput = async () => result();
  await f.context.openGeneralInput('https://example.test/search');
  assert.equal(f.calls.presented.length, 1);
  assert.equal(f.calls.searchSnapshots.length, 1);
  assert.equal(f.calls.reconciled, 0);
  assert.equal(f.context.currentRoute, 'browser-tabs');
});

test('normal session opening still commits the selected session when no navigation intervenes', async () => {
  const f = navigationFixture('showSession');
  await f.context.showSession({ tabId: 'opened-tab', workspaceId: 'personal', url: 'https://example.test/session' });
  assert.equal(f.calls.committed.length, 1);
  assert.equal(f.calls.navigationUpdates, 1);
  assert.equal(f.calls.reconciled, 0);
  assert.equal(f.context.currentRoute, 'session:opened-tab');
});

async function globalHistoryFixture() {
  const f = navigationFixture('openGeneralInput');
  Object.assign(f.calls, { switches: [], searches: [] });
  Object.assign(f.context, {
    localSearchMatches: () => [], workspaceName: id => id,
    searchEngineById: () => ({ id: 'google', name: 'Google' }),
    switchWorkspace: workspaceId => {
      f.calls.switches.push(workspaceId);
      f.context.workspacePresentationSequence += 1;
      f.context.appState.activeWorkspaceId = workspaceId;
      return Promise.resolve();
    },
  });
  Object.assign(f.context.window.siteNest, {
    searchLibrary: async () => ({ history: [{ id: 'visit', workspaceId: 'work', title: '工作空间历史', host: 'example.test', url: 'https://example.test/history' }] }),
    resolveSearchInput: async () => null,
    openSearchInput: async payload => { f.calls.searches.push(payload); return result(); },
  });
  for (const name of ['prepareBrowserWorkspace', 'globalResult', 'buildGlobalSearchItems']) vm.runInContext(functionSource(name), f.context);
  const items = await f.context.buildGlobalSearchItems('历史', 'google');
  const history = items.find(item => item.id === 'visit:visit');
  assert.ok(history, 'exercise the actual global history result callback');
  return { ...f, open: history.execute };
}

test('global history does not start an open after slow cross-workspace preparation is superseded', { timeout: 1000 }, async () => {
  const f = await globalHistoryFixture(), preparation = deferred();
  const switchWorkspace = f.context.switchWorkspace;
  f.context.switchWorkspace = workspaceId => { switchWorkspace(workspaceId); return preparation.call(workspaceId); };
  const operation = f.open();
  await preparation.entered;
  f.navigate('settings', 'personal');
  preparation.resolve();
  await operation;
  assert.equal(f.context.currentRoute, 'settings');
  assert.equal(f.context.appState.activeWorkspaceId, 'personal');
  assert.equal(f.calls.searches.length, 0, 'cancelled preparation must not dispatch openSearchInput');
  assert.equal(f.calls.presented.length, 0);
});

test('global history still prepares its own workspace and opens when navigation remains current', async () => {
  const f = await globalHistoryFixture();
  await f.open();
  assert.deepEqual(f.calls.switches, ['work']);
  assert.equal(f.calls.searches.length, 1);
  assert.equal(f.calls.searches[0].workspaceId, 'work');
  assert.equal(f.calls.searches[0].input, 'https://example.test/history');
  assert.equal(f.calls.presented.length, 1);
});

test('global history refuses workspace preparation and opening while settings are already saving', async () => {
  const f = await globalHistoryFixture();
  f.context.currentRoute = 'settings';
  f.context.canLeaveSettingsSection = () => false;
  await f.open();
  assert.equal(f.context.currentRoute, 'settings');
  assert.equal(f.calls.switches.length, 0);
  assert.equal(f.calls.searches.length, 0);
});

test('global history rechecks a settings save that starts during workspace preparation', { timeout: 1000 }, async () => {
  const f = await globalHistoryFixture(), preparation = deferred();
  f.context.currentRoute = 'settings';
  const switchWorkspace = f.context.switchWorkspace;
  f.context.switchWorkspace = workspaceId => { switchWorkspace(workspaceId); return preparation.call(workspaceId); };
  const operation = f.open();
  await preparation.entered;
  f.context.canLeaveSettingsSection = () => false;
  preparation.resolve();
  await operation;
  assert.equal(f.context.currentRoute, 'settings');
  assert.equal(f.calls.searches.length, 0, 'approved departure does not bypass a newly started save');
  assert.equal(f.calls.presented.length, 0);
});

for (const action of ["group", "restore"]) {
  for (const workspaceId of ["personal", "work"]) {
    test(`${action} late IPC preserves newer local route and ${workspaceId} workspace`, { timeout: 1000 }, async () => {
      const name = action === "group" ? "openSiteLibraryGroup" : "performRecentlyClosedRestore";
      const f = fixture([name]), ipc = deferred();
      f.context.window.siteNest[action === "group" ? "openSiteGroup" : "restoreRecentlyClosedBrowserTab"] = ipc.call;
      const operation = f.context[name](action === "group" ? "group-a" : "closed");
      await ipc.entered;
      f.navigate("settings", workspaceId);
      ipc.resolve(result());
      await operation;
      assert.equal(f.context.currentRoute, "settings", "late response must not reopen its webpage");
      assert.equal(f.context.appState.activeWorkspaceId, workspaceId, "late state must not replace current workspace");
      assert.equal(f.calls.restored.length, 0);
      assert.equal(f.calls.reconciled, 1, "native presentation is reconciled after stale selection");
      assert.equal(f.calls.renderedAll, 0, "stale response must not rebuild the current settings form");
      assert.equal(f.context.openingSiteLibraryGroup, false);
    });
  }
}

test("restore initial state read cannot overwrite a newer workspace or start a stale restore", { timeout: 1000 }, async () => {
  const f = fixture(["performRecentlyClosedRestore"]), read = deferred();
  let restores = 0;
  f.context.window.siteNest.getState = read.call;
  f.context.window.siteNest.restoreRecentlyClosedBrowserTab = async () => { restores += 1; return result(); };
  const operation = f.context.performRecentlyClosedRestore("closed");
  await read.entered;
  f.navigate("settings", "work");
  read.resolve(state());
  await operation;
  assert.equal(restores, 0);
  assert.equal(f.context.appState.activeWorkspaceId, "work");
  assert.equal(f.context.currentRoute, "settings");
});

test("group response still presents the requested page when no newer navigation intervenes", async () => {
  const f = fixture(["openSiteLibraryGroup"]);
  f.context.window.siteNest.openSiteGroup = async () => result();
  await f.context.openSiteLibraryGroup("group-a");
  assert.equal(f.calls.restored.length, 1);
  assert.equal(f.calls.reconciled, 0);
  assert.equal(f.context.currentRoute, "site:restored");
});

test("closing a modal resumes the exact duplicate saved-site tab instead of its first site session", async () => {
  const f = fixture(["resumeBrowserAfterModal"]);
  f.context.currentRoute = "site:saved-site";
  await f.context.resumeBrowserAfterModal();
  assert.equal(f.calls.selected.length, 1);
  assert.equal(f.calls.selected[0][0], "second-copy");
  assert.equal(f.calls.shown.length, 0);
});

test("late modal resume reconciles instead of applying its stale tab snapshot", { timeout: 1000 }, async () => {
  const f = fixture(["resumeBrowserAfterModal"]), ipc = deferred();
  f.context.currentRoute = "site:saved-site";
  f.context.window.siteNest.selectBrowserTab = ipc.call;
  const operation = f.context.resumeBrowserAfterModal();
  await ipc.entered;
  f.navigate("settings", "work");
  ipc.resolve(result().browserState);
  await operation;
  assert.equal(f.context.currentRoute, "settings");
  assert.equal(f.context.appState.activeWorkspaceId, "work");
  assert.equal(f.calls.handled.length, 0);
  assert.equal(f.calls.reconciled, 1);
});

test("real reconciliation hides native views and restores the user's current workspace on a local page", async () => {
  const f = fixture(["reconcileSiteActionPresentation"]);
  f.navigate("settings", "work");
  const switched = [];
  f.context.window.siteNest.getState = async () => state("personal");
  f.context.window.siteNest.setActiveWorkspace = async workspaceId => {
    switched.push(workspaceId);
    return { state: state(workspaceId) };
  };
  await f.context.reconcileSiteActionPresentation();
  assert.deepEqual(switched, ["work"]);
  assert.equal(f.calls.hidden, 2, "hide before reading state and again after any workspace activation");
  assert.equal(f.context.currentRoute, "settings");
  assert.equal(f.context.appState.activeWorkspaceId, "work");
  assert.equal(f.calls.selected.length, 0);
  assert.equal(f.calls.restored.length, 0);
  assert.equal(f.calls.renderedAll, 0);
});

test("real reconciliation stops when newer navigation wins during its state read", { timeout: 1000 }, async () => {
  const f = fixture(["reconcileSiteActionPresentation"]), read = deferred();
  f.navigate("settings", "work");
  f.context.window.siteNest.getState = read.call;
  let workspaceChanges = 0;
  f.context.window.siteNest.setActiveWorkspace = async () => { workspaceChanges += 1; return { state: state() }; };
  const operation = f.context.reconcileSiteActionPresentation();
  await read.entered;
  f.navigate("site:newer-page", "work");
  read.resolve(state("personal"));
  await operation;
  assert.equal(f.context.currentRoute, "site:newer-page");
  assert.equal(f.context.appState.activeWorkspaceId, "work");
  assert.equal(workspaceChanges, 0);
  assert.equal(f.calls.hidden, 1, "do not hide the newer page after a stale response");
});

test("real reconciliation keeps a newly opened modal visible over a browser page", async () => {
  const f = fixture(["reconcileSiteActionPresentation"]);
  f.context.currentRoute = "site:saved-site";
  f.context.document.querySelector = selector => selector === ".modal-backdrop.is-open" ? {} : null;
  await f.context.reconcileSiteActionPresentation();
  assert.equal(f.calls.hidden, 2);
  assert.equal(f.calls.selected.length, 0);
});

test("real reconciliation reselects the exact current tab when its browser page remains visible", async () => {
  const f = fixture(["reconcileSiteActionPresentation"]);
  f.context.currentRoute = "site:saved-site";
  const snapshot = state();
  snapshot.workspaceBrowserStates.personal = { tabs: [{ tabId: "second-copy" }] };
  f.context.window.siteNest.getState = async () => snapshot;
  const committed = [];
  f.context.commitBrowserTabResult = value => committed.push(value);
  await f.context.reconcileSiteActionPresentation();
  assert.equal(f.calls.selected.length, 1);
  assert.equal(f.calls.selected[0][0], "second-copy");
  assert.equal(committed.length, 1);
  assert.equal(f.calls.hidden, 0);
});

function sitePresentationFixture() {
  const f = fixture(["showSite", "handleBrowserState", "clearWorkspaceBrowserPresentation", "restoreWorkspaceBrowserPresentation"]);
  const element = () => {
    const classes = new Set();
    return { classList: { add: key => classes.add(key), remove: key => classes.delete(key),
      contains: key => classes.has(key), toggle: (key, enabled) => enabled ? classes.add(key) : classes.delete(key) },
    style: { setProperty() {} }, querySelector: () => null, replaceChildren() {} };
  };
  f.context.dom = new Proxy({}, { get(target, key) { return target[key] ||= element(); } });
  const empty = workspaceId => ({ workspaceId, tabs: [], tabGroups: [], hasOpenPage: false, url: "", currentURL: null, loading: false });
  Object.assign(f.context, {
    emptyBrowserSnapshot: empty,
    normalizeWorkspaceBrowserState: (value, workspaceId) => ({ ...empty(workspaceId), ...value }),
    siteForWorkspaceBrowserState: snapshot => f.context.appState.sites.find(site => site.id === snapshot.siteId),
    siteWorkspaceId: site => site.workspaceId,
    shortName: () => "站", workspaceName: () => "个人", colorFromString: () => "#123456",
    pageActionPanelOpen: false, currentZohoTicketId: () => null,
    setPageActionPanelOpen() {}, closeAllModals() {}, updateActiveNavigation() {}, renderQuickSites() {},
    renderBrowserTabs() {}, renderBrowserSiteNotice() {}, renderPageResources() {}, renderCompanionShell() {},
    refreshBrowserExtensionActions() {}, setVisibleLocalPage() {}, createIconElement: () => ({}),
    syncBrowserBounds() {}, requestAnimationFrame: callback => callback(),
  });
  f.context.commitBrowserTabResult = value => f.context.handleBrowserState(f.context.browserStateFromResult(value));
  let nativeVisible = false;
  f.context.window.siteNest.hideBrowser = () => { nativeVisible = false; f.calls.hidden += 1; };
  const confirmed = { ...empty("personal"), siteId: "saved-site", activeTabId: "confirmed-tab",
    hasOpenPage: true, url: "https://example.test/", currentURL: "https://example.test/", title: "已加载网页",
    tabs: [{ tabId: "confirmed-tab", siteId: "saved-site" }] };
  f.context.window.siteNest.selectBrowserTab = async (...args) => {
    f.calls.selected.push(args); nativeVisible = true; return confirmed;
  };
  return { ...f, confirmed,
    nativeVisible: () => nativeVisible,
    setNativeVisible(value) { nativeVisible = value; },
    emitLateEmpty() { nativeVisible = true; f.context.handleBrowserState(empty("personal")); },
    leaveForSettings() { f.navigate("settings", "work"); f.context.dom.browserPage.classList.remove("is-visible"); },
  };
}

test("a delayed empty workspace event cannot leave a successfully opened site hidden", { timeout: 1000 }, async () => {
  const f = sitePresentationFixture(), opening = deferred();
  f.context.window.siteNest.showBrowser = opening.call;
  const operation = f.context.showSite(f.context.appState.sites[0]);
  await opening.entered;
  f.emitLateEmpty();
  assert.equal(f.context.currentRoute, "browser-empty", "exercise the actual empty-event presentation branch");
  assert.equal(f.context.dom.browserPage.classList.contains("is-visible"), false);
  opening.resolve(f.confirmed);
  await operation;
  assert.equal(f.context.currentRoute, "site:saved-site");
  assert.equal(f.context.dom.browserPage.classList.contains("is-visible"), true);
  assert.equal(f.context.browserSnapshot.title, "已加载网页");
  assert.equal(f.nativeVisible(), true, "recovery must also reattach the native view");
  assert.equal(f.calls.selected.length, 1);
  assert.equal(f.calls.selected[0][0], "confirmed-tab");
});

test("normal site opening does not add a redundant tab-selection IPC", async () => {
  const f = sitePresentationFixture();
  f.context.window.siteNest.showBrowser = async () => f.confirmed;
  await f.context.showSite(f.context.appState.sites[0]);
  assert.equal(f.context.currentRoute, "site:saved-site");
  assert.equal(f.calls.selected.length, 0);
});

test("site opening interrupted by a newer local route reconciles rather than reviving its hidden page", { timeout: 1000 }, async () => {
  const f = sitePresentationFixture(), opening = deferred();
  f.context.window.siteNest.showBrowser = opening.call;
  const operation = f.context.showSite(f.context.appState.sites[0]);
  await opening.entered;
  f.emitLateEmpty();
  f.leaveForSettings();
  opening.resolve(f.confirmed);
  await operation;
  assert.equal(f.context.currentRoute, "settings");
  assert.equal(f.context.appState.activeWorkspaceId, "work");
  assert.equal(f.calls.selected.length, 0);
  assert.equal(f.calls.reconciled, 1);
});

test("a modal opened before the site response remains above its native page", { timeout: 1000 }, async () => {
  const f = sitePresentationFixture(), opening = deferred();
  f.context.window.siteNest.showBrowser = opening.call;
  const operation = f.context.showSite(f.context.appState.sites[0]);
  await opening.entered;
  const modal = {};
  f.context.document.querySelector = selector => selector === ".modal-backdrop.is-open" ? modal : null;
  f.setNativeVisible(true); // Main-process selection attaches before its IPC reply arrives.
  opening.resolve(f.confirmed);
  await operation;
  assert.equal(f.context.document.querySelector(".modal-backdrop.is-open"), modal);
  assert.equal(f.nativeVisible(), false);
  assert.equal(f.calls.selected.length, 0);
});

test("a modal opened during recovery reattachment hides the view again after selection completes", { timeout: 1000 }, async () => {
  const f = sitePresentationFixture(), opening = deferred(), reattachment = deferred();
  f.context.window.siteNest.showBrowser = opening.call;
  f.context.window.siteNest.selectBrowserTab = reattachment.call;
  const operation = f.context.showSite(f.context.appState.sites[0]);
  await opening.entered;
  f.emitLateEmpty();
  opening.resolve(f.confirmed);
  await reattachment.entered;
  const modal = {};
  f.context.document.querySelector = selector => selector === ".modal-backdrop.is-open" ? modal : null;
  f.setNativeVisible(true);
  reattachment.resolve(f.confirmed);
  await operation;
  assert.equal(f.context.document.querySelector(".modal-backdrop.is-open"), modal);
  assert.equal(f.nativeVisible(), false);
  assert.equal(reattachment.calls.length, 1);
});

test("a newer route during recovery reattachment still wins over the confirmed old tab", { timeout: 1000 }, async () => {
  const f = sitePresentationFixture(), opening = deferred(), reattachment = deferred();
  f.context.window.siteNest.showBrowser = opening.call;
  f.context.window.siteNest.selectBrowserTab = reattachment.call;
  const operation = f.context.showSite(f.context.appState.sites[0]);
  await opening.entered;
  f.emitLateEmpty();
  opening.resolve(f.confirmed);
  await reattachment.entered;
  f.leaveForSettings();
  reattachment.resolve(f.confirmed);
  await operation;
  assert.equal(f.context.currentRoute, "settings");
  assert.equal(f.context.appState.activeWorkspaceId, "work");
  assert.equal(f.calls.reconciled, 1);
});
