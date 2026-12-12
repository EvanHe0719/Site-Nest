const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { app, webContents } = require("electron");
const { DatabaseSync } = require("node:sqlite");
const { LibraryStore } = require("../../electron/media/library-store.cjs");

const profile = process.env.QIYE_TEST_USER_DATA;
if (!profile || !path.basename(profile).startsWith("qiye-sidebar-redesign-")) throw new Error("An isolated sidebar test profile is required");
// The runner can cover this isolated window. Preserve native child-view frames
// and trusted input instead of allowing Windows occlusion to pause them.
if (process.platform === "win32") {
  const disabledFeatures = new Set(app.commandLine.getSwitchValue("disable-features").split(",").map(value => value.trim()).filter(Boolean));
  disabledFeatures.add("CalculateNativeWinOcclusion");
  app.commandLine.appendSwitch("disable-features", [...disabledFeatures].join(","));
}
const baseUrl = process.env.QIYE_SIDEBAR_BASE_URL;
const artifactDir = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
let started = false;

app.on("browser-window-created", (_event, win) => {
  if (started) return;
  started = true;
  win.webContents.once("did-finish-load", async () => {
    const execute = async code => {
      try { return await win.webContents.executeJavaScript(code); }
      catch (error) { throw new Error(`${code.slice(0, 140)}: ${error.message}`); }
    };
    const wait = async (expression, label = expression) => {
      const deadline = Date.now() + 7000;
      while (Date.now() < deadline) {
        if (await (typeof expression === "function" ? expression() : execute(expression))) return;
        await new Promise(resolve => setTimeout(resolve, 35));
      }
      const snapshot = await execute("({route:currentRoute,url:browserSnapshot.url,title:browserSnapshot.title,loading:browserSnapshot.loading,error:browserSnapshot.error,visible:document.getElementById('browserPage').classList.contains('is-visible'),toasts:document.getElementById('toastStack').textContent})");
      throw new Error(`Timed out: ${label}; state=${JSON.stringify(snapshot)}; pages=${JSON.stringify(webContents.getAllWebContents().filter(contents => contents.getURL().startsWith(baseUrl)).map(contents => ({url:contents.getURL(),loading:contents.isLoading()})))}`);
    };
    const click = selector => execute(`document.querySelector(${JSON.stringify(selector)}).click(); true`);
    const ids = selector => execute(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(item => item.dataset.siteId || item.dataset.librarySiteId)`);
    const changeScope = scope => execute(`document.getElementById('siteWorkspaceFilter').value=${JSON.stringify(scope)};document.getElementById('siteWorkspaceFilter').dispatchEvent(new Event('change'));true`);
    const snapshot = async name => {
      await fs.mkdir(artifactDir, { recursive: true });
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await fs.writeFile(path.join(artifactDir, `${name}.png`), (await win.webContents.capturePage()).toPNG());
          return;
        } catch (error) {
          if (attempt === 2) throw new Error(`Capture ${name}: ${error.message}`);
          // Native resize/show can briefly leave the compositor without a capturable frame.
          await new Promise(resolve => setTimeout(resolve, 150));
        }
      }
    };
    const page = () => webContents.getAllWebContents().find(contents => contents.getURL() === `${baseUrl}/alpha`);
    const visible = selector => execute(`(() => {const node=document.querySelector(${JSON.stringify(selector)});return Boolean(node && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');})()`);
    const verifySidebarIcons = async label => {
      const icons = await execute(`Array.from(document.querySelectorAll('.sidebar .nav-icon, .sidebar-tools-icon, .sidebar-footer .settings-link > [data-icon]')).filter(node=>node.getClientRects().length).map(node=>{
        const rect=node.getBoundingClientRect(),svg=node.querySelector('svg'),graphic=svg?.getBoundingClientRect();
        return {name:node.dataset.icon,width:rect.width,height:rect.height,svgWidth:graphic?.width,svgHeight:graphic?.height,stroke:svg?getComputedStyle(svg).strokeWidth:null};
      })`);
      assert.ok(icons.length >= 6, `${label}: primary, pinned, tools and settings icons are visible`);
      for (const icon of icons) {
        assert.deepEqual([icon.width, icon.height, icon.svgWidth, icon.svgHeight], [20, 20, 20, 20],
          `${label}: ${icon.name} keeps the same 20px navigation icon size`);
        assert.equal(icon.stroke, "1.8px", `${label}: ${icon.name} keeps the same stroke weight`);
      }
    };
    const verifySidebarNavigation = async label => {
      const navigation = await execute(`(() => {
        const rect = node => { const r=node.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}; };
        const toolsList=document.getElementById('sidebarToolsList');
        const toolsToggle=document.getElementById('sidebarToolsToggle');
        const toolsVisible=Boolean(toolsList.getClientRects().length);
        const selectors=['.primary-nav [data-route="sites"]','.primary-nav [data-route="english"]','#sidebarPinnedTools','#sidebarToolsToggle',...(toolsVisible?['#sidebarToolsList']:[]),'#currentSessionsHeading'];
        return {
          controls:selectors.map(selector=>({selector,...rect(document.querySelector(selector))})),
          tools:toolsVisible?{...rect(toolsList),toggle:rect(toolsToggle),children:[...toolsList.querySelectorAll('.nav-item')].map(node=>rect(node)),followsToggle:toolsToggle.nextElementSibling===toolsList}:null,
          pinnedBeforeTools:toolsToggle.previousElementSibling?.id==='sidebarPinnedTools',
          commonRoutes:[...document.querySelectorAll('#sidebarPinnedTools [data-route]')].map(node=>node.dataset.route),
          workspaces:[...document.querySelectorAll('#workspaceSwitcher [data-workspace-id]')].map(node=>({label:node.textContent.trim(),...rect(node)})),
          duplicateSiteRegion:Boolean(document.getElementById('sidebarPinnedList')||document.querySelector('.sidebar-fixed-sites')),
          footer:rect(document.querySelector('.sidebar-footer')),height:innerHeight,
        };
      })()`);
      assert.equal(navigation.duplicateSiteRegion, false, `${label}: saved sites appear only in their library groups`);
      assert.equal(navigation.pinnedBeforeTools, true, `${label}: tools follow common entries in DOM and keyboard order`);
      assert.deepEqual(navigation.commonRoutes.slice(0, 2), ["conversations", "media"], `${label}: chat and downloads stay ahead of tools`);
      assert.deepEqual(navigation.workspaces.map(item => item.label), ["个人", "工作", "研究"]);
      for (let index = 1; index < navigation.workspaces.length; index++) {
        assert.ok(Math.abs(navigation.workspaces[index].top - navigation.workspaces[0].top) <= 1, `${label}: all three spaces remain on one horizontal row`);
        assert.ok(navigation.workspaces[index].left >= navigation.workspaces[index - 1].right - 1, `${label}: horizontal space buttons do not overlap`);
      }
      for (let index = 1; index < navigation.controls.length; index++) {
        assert.ok(navigation.controls[index].top >= navigation.controls[index - 1].bottom - 1,
          `${label}: sites, English, common entries, tools, expanded children, then opened pages keep the reference order ${JSON.stringify(navigation.controls)}`);
      }
      if (navigation.tools) {
        assert.equal(navigation.tools.followsToggle, true, `${label}: expanded tools immediately follow their parent in navigation order`);
        assert.ok(navigation.tools.top - navigation.tools.toggle.bottom >= -1 && navigation.tools.top - navigation.tools.toggle.bottom <= 8,
          `${label}: expanded tools stay directly below their parent ${JSON.stringify(navigation.tools)}`);
        assert.ok(navigation.tools.left >= navigation.tools.toggle.left + 8, `${label}: expanded tools visibly indent beneath their parent`);
        for (const child of navigation.tools.children) {
          assert.ok(child.left >= navigation.tools.toggle.left + 16, `${label}: every expanded tool uses the child hierarchy`);
        }
      }
      assert.ok(navigation.footer.bottom <= navigation.height + 1, `${label}: account and settings footer remains inside the window`);
      await verifySidebarIcons(label);
    };
    const checkSyncAttention = async () => {
      // Renderer-only synthetic states: never trigger authorization, sync, restore, or account writes.
      await execute("window.__sidebarOriginalGoogleState=googleSyncState;window.__sidebarOriginalGoogleBusy=googleSyncBusyAction;googleSyncBusyAction='';true");
      try {
        for (const status of ["authorizationRequired", "conflict", "networkError"]) {
          await execute(`googleSyncState={...window.__sidebarOriginalGoogleState,configured:true,signedIn:true,email:'isolated-fixture@example.test',identity:{status:'signedIn'},drive:{status:${JSON.stringify(status)}},status:${JSON.stringify(status)},error:${JSON.stringify(status === "networkError" ? "隔离界面测试：网络不可用" : "")},errorCode:${JSON.stringify(status === "networkError" ? "GOOGLE_NETWORK_ERROR" : "")}};renderGoogleSync();true`);
          assert.equal(await execute("document.getElementById('googleSyncCard').dataset.status"), "attention", `${status}: footer retains the warning state`);
          assert.equal(await visible("#googleSyncCardSubtitle"), true, `${status}: warning subtitle remains visible`);
          assert.match(await execute("document.getElementById('googleSyncCardSubtitle').textContent"), /点击修复/);
          await click("#googleSyncCard");
          await wait("!document.getElementById('googleSyncPopover').hidden", `${status}: details remain accessible`);
          if (status === "authorizationRequired") {
            assert.equal(await visible("#googleSignInButton"), true);
            assert.equal(await execute("document.getElementById('googleSignInButton').disabled"), false);
            assert.match(await execute("document.getElementById('googleSignInButton').textContent"), /重新授权 Drive/);
            await new Promise(resolve => setTimeout(resolve, 160));
            await snapshot("sidebar-sync-attention-fixture");
          } else if (status === "conflict") {
            assert.equal(await visible('[data-google-conflict="details"]'), true);
            assert.match(await execute("document.getElementById('googleSyncConflict').textContent"), /逐条确认|查看记录冲突/);
          } else {
            assert.equal(await visible("#googleSyncError"), true);
            assert.match(await execute("document.getElementById('googleSyncError').textContent"), /隔离界面测试：网络不可用/);
          }
          await click("#closeGoogleSyncPopover");
        }
      } finally {
        await execute("setGoogleSyncPopoverOpen(false);googleSyncState=window.__sidebarOriginalGoogleState;googleSyncBusyAction=window.__sidebarOriginalGoogleBusy;delete window.__sidebarOriginalGoogleState;delete window.__sidebarOriginalGoogleBusy;renderGoogleSync();true");
      }
    };
    const verifyBrowserBounds = async label => {
      await wait("!document.getElementById('browserPage').hidden && document.getElementById('browserPage').classList.contains('is-visible')");
      let geometry;
      let view;
      let bounds;
      try {
        await wait(async () => {
          geometry = await execute(`(() => {
            const rect = node => {const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
            return {sidebar:rect(document.querySelector('.sidebar')),host:rect(document.getElementById('webviewFrame')),width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth > innerWidth,animating:document.getElementById('appWorkspace').getAnimations().some(animation=>animation.pending||animation.playState==='running')};
          })()`);
          view = win.contentView.children.find(child => child.webContents?.id === page()?.id);
          bounds = view?.getBounds();
          return Boolean(!geometry.animating && view?.getVisible() && bounds && bounds.width > 100 && bounds.height > 100 &&
            ["x", "y", "width", "height"].every(axis => Math.abs(bounds[axis] - geometry.host[axis]) <= 2));
        }, `${label}: native browser bounds converge with the renderer host`);
      } catch (error) {
        throw new Error(`${error.message}; geometry=${JSON.stringify(geometry)}; nativeBounds=${JSON.stringify(bounds)}`);
      }
      assert.ok(view, `${label}: active browser view remains attached`);
      assert.equal(view.getVisible(), true, `${label}: active browser view is visible`);
      assert.ok(bounds.width > 100 && bounds.height > 100, `${label}: positive browser bounds ${JSON.stringify(bounds)}`);
      assert.ok(bounds.x >= geometry.sidebar.right - 2, `${label}: browser cannot cover sidebar ${JSON.stringify({ geometry, bounds })}`);
      assert.ok(bounds.x + bounds.width <= geometry.width + 2 && bounds.y + bounds.height <= geometry.height + 2, `${label}: browser remains inside window`);
      assert.ok(Math.abs(bounds.x - geometry.host.x) <= 2 && Math.abs(bounds.width - geometry.host.width) <= 2, `${label}: native browser follows renderer host ${JSON.stringify({ geometry, bounds })}`);
      assert.ok(Math.abs(bounds.y - geometry.host.y) <= 2 && Math.abs(bounds.height - geometry.host.height) <= 2, `${label}: native browser vertical bounds follow renderer host ${JSON.stringify({ geometry, bounds })}`);
      assert.equal(geometry.overflow, false, `${label}: shell has no horizontal overflow`);
      return bounds;
    };
    const sidebarWidth = () => execute("document.getElementById('appSidebar').getBoundingClientRect().width");
    const waitForSidebarWidth = (width, label) => wait(`Math.abs(document.getElementById('appSidebar').getBoundingClientRect().width-${width}) <= 1`, label);
    const resizeHandleGeometry = () => execute(`(() => {
      const handle=document.getElementById('sidebarResizeHandle'),rect=handle.getBoundingClientRect();
      return {x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2),width:document.getElementById('appSidebar').getBoundingClientRect().width,min:Number(handle.getAttribute('aria-valuemin')),max:Number(handle.getAttribute('aria-valuemax'))};
    })()`);
    const waitForPageVisibility = () => wait(() => win.contentView.children.some(child => child.webContents?.id === page()?.id && child.getVisible()), "same browser view becomes visible after resizing");
    const dragSidebar = async (targetWidth, { cancel = false } = {}) => {
      win.focus();
      win.webContents.focus();
      await execute(`(() => {
        window.__sidebarPointerTrace = [];
        if (window.__sidebarPointerTraceInstalled) return true;
        window.__sidebarPointerTraceInstalled = true;
        const record = event => {
          if (!window.__sidebarPointerTrace) return;
          const handle = document.getElementById('sidebarResizeHandle');
          window.__sidebarPointerTrace.push({ type: event.type, target: event.target?.id,
            x: event.clientX, y: event.clientY, pointerId: event.pointerId, buttons: event.buttons,
            capture: event.pointerId === undefined ? null : handle.hasPointerCapture(event.pointerId),
            width: document.getElementById('appSidebar').getBoundingClientRect().width,
            resizing: document.querySelector('.app-shell').classList.contains('is-sidebar-resizing'),
            focused: document.hasFocus(), active: document.activeElement?.id });
          if (window.__sidebarPointerTrace.length > 80) window.__sidebarPointerTrace.shift();
        };
        for (const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture','focus','blur']) window.addEventListener(type, record, true);
        return true;
      })()`);
      const start = await resizeHandleGeometry();
      const end = { x: Math.round(start.x + targetWidth - start.width), y: start.y };
      win.webContents.sendInputEvent({ type: "mouseMove", x: start.x, y: start.y });
      win.webContents.sendInputEvent({ type: "mouseDown", button: "left", clickCount: 1, x: start.x, y: start.y });
      await wait("document.querySelector('.app-shell').classList.contains('is-sidebar-resizing')", "real pointer starts sidebar drag");
      await wait(() => win.contentView.children.some(child => child.webContents?.id === page()?.id && !child.getVisible()), "native page stays attached but hides for dragging across its old bounds");
      const resourceDuringDrag = await execute("(async()=>{const resources=await window.siteNest.getBrowserResources();return resources.tabs.find(tab=>tab.tabId===browserSnapshot.activeTabId);})()");
      assert.equal(resourceDuringDrag?.state, "active", "Dragging keeps the page active in the lifecycle manager");
      assert.equal(resourceDuringDrag?.canSuspend, false, "A hidden page cannot be suspended while its sidebar is being dragged");
      for (let step = 1; step <= 4; step++) {
        win.webContents.sendInputEvent({ type: "mouseMove", x: Math.round(start.x + (end.x - start.x) * step / 4), y: end.y, modifiers: ["leftButtonDown"] });
        await execute("new Promise(resolve => requestAnimationFrame(resolve))");
      }
      try {
        await waitForSidebarWidth(Math.max(start.min, Math.min(start.max, targetWidth)), "pointer movement updates the sidebar within its limits");
      } catch (error) {
        throw new Error(`${error.message}; pointerTrace=${JSON.stringify(await execute("window.__sidebarPointerTrace"))}; focused=${win.isFocused()}; nativeVisible=${win.contentView.children.find(child => child.webContents?.id === page()?.id)?.getVisible()}`);
      }
      if (cancel) {
        win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
        win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
      }
      win.webContents.sendInputEvent({ type: "mouseUp", button: "left", clickCount: 1, ...end });
      await wait("!document.querySelector('.app-shell').classList.contains('is-sidebar-resizing')", "pointer drag finishes");
      await waitForPageVisibility();
      if (cancel) await waitForSidebarWidth(start.width, "Escape restores the width before dragging");
      return sidebarWidth();
    };
    const resizeByKey = async (keyCode, expected, modifiers = []) => {
      win.focus();
      win.webContents.focus();
      await execute("document.getElementById('sidebarResizeHandle').focus();true");
      win.webContents.sendInputEvent({ type: "keyDown", keyCode, modifiers });
      win.webContents.sendInputEvent({ type: "keyUp", keyCode, modifiers });
      await waitForSidebarWidth(expected, `${keyCode} changes sidebar width from the keyboard`);
    };
    const doubleClickResizeHandle = async () => {
      win.focus();
      win.webContents.focus();
      for (const clickCount of [1, 2]) {
        const { x, y } = await resizeHandleGeometry();
        win.webContents.sendInputEvent({ type: "mouseMove", x, y });
        win.webContents.sendInputEvent({ type: "mouseDown", button: "left", clickCount, x, y });
        await wait("document.querySelector('.app-shell').classList.contains('is-sidebar-resizing')", "double-click press reaches resize handle");
        win.webContents.sendInputEvent({ type: "mouseUp", button: "left", clickCount, x, y });
        await wait("!document.querySelector('.app-shell').classList.contains('is-sidebar-resizing')", "double-click releases resize handle");
        await waitForPageVisibility();
      }
    };
    try {
      await execute("appInitialization.then(() => true)");
      win.setSize(1420, 920);
      win.show();
      if (process.env.QIYE_SIDEBAR_REOPEN === "true") {
        await wait("currentRoute === 'site:alpha' && browserSnapshot.title === '实际页面 /alpha' && !browserSnapshot.loading", "restored active page");
        assert.ok(page(), "Actual saved page webContents restores on restart");
        assert.equal(await execute("document.getElementById('sidebarToolsToggle').getAttribute('aria-expanded')"), "false");
        assert.equal(await visible('#sidebarPinnedTools [data-route="history"]'), true, "Pinned tools persist and remain reachable on restart");
        assert.deepEqual(await ids("#siteLibraryGrid [data-library-site-id]"), ["beta", "gamma", "alpha", "delta"], "Group-local pins and their manual order persist on restart");
        assert.deepEqual(await execute("appState.uiSettings.siteLibrary.groups"), [{ id: "saved-community", name: "原有分组" }]);
        assert.equal(await execute("appState.sites.filter(site=>site.pinned && site.workspaceId==='personal').length"), 3);
        await waitForSidebarWidth(326, "custom sidebar width restores after restarting the process");
        assert.equal(await execute("localStorage.getItem('site-nest.sidebar-width')"), "326");
        await verifyBrowserBounds("restored custom sidebar width");
        await verifySidebarNavigation("restored window");
        await snapshot("sidebar-restored");
        console.log("SIDEBAR_REOPEN_OK");
      } else {
        assert.equal(await execute("currentRoute"), "sites");
        assert.equal(await execute("document.querySelector('.local-page.is-visible')?.dataset.page"), "sites");
        assert.equal(await execute("document.getElementById('siteWorkspaceFilter').value"), "current");
        assert.deepEqual(await execute("[...document.querySelectorAll('.primary-nav [data-route]')].map(node=>node.dataset.route)"), ["sites", "english"], "English learning is a separate entry below the site library");
        assert.deepEqual(await ids("#siteLibraryGrid [data-library-site-id]"), ["beta", "gamma", "alpha", "delta"], "Existing pinned sites sort before the earlier unpinned site inside its original group");
        assert.deepEqual(await execute("appState.uiSettings.siteLibrary.groups"), [{ id: "saved-community", name: "原有分组" }]);
        assert.equal(await execute("document.querySelector('#siteLibraryGrid .site-library-group-heading').textContent.trim()"), "原有分组 · 4");
        assert.equal(await execute("document.getElementById('sidebarSiteCount').textContent.trim()"), "4");
        await verifySidebarNavigation("wide window");
        await wait("document.getElementById('siteRecentPages').textContent.includes('个人具体文章标题')", "personal history surfaced on sites page");
        assert.doesNotMatch(await execute("document.getElementById('siteRecentPages').textContent"), /工作具体文章标题/);
        await wait("!document.getElementById('siteTodayTasks').hidden", "today reminder surfaced");
        await snapshot("sidebar-sites-desktop");
        await click('#siteRecentPages [data-recent-kind="history"]');
        await wait("browserSnapshot.url.endsWith('/history-personal') && !browserSnapshot.loading && document.getElementById('browserPage').classList.contains('is-visible')", "closed recent page opens from history");
        assert.ok(webContents.getAllWebContents().some(contents => contents.getURL() === `${baseUrl}/history-personal`));
        assert.ok(win.contentView.children.some(child => child.webContents?.getURL() === `${baseUrl}/history-personal`), `Opening closed history attaches the actual page to the main window; children=${JSON.stringify(win.contentView.children.map(child=>child.webContents?.getURL()))}`);
        await click('#currentSessionList button[title="关闭会话"]');
        await wait("browserSnapshot.tabs.length === 0 && allCurrentSessions().length === 0", "close history test page");
        await click('.primary-nav [data-route="sites"]');

        const toggleBetaPin = async label => {
          await click('#siteLibraryGrid [data-library-site-id="beta"] .site-card-action[title^="更多"]');
          await wait("!document.getElementById('appContextMenu').hidden", "site actions menu opens");
          assert.equal(await execute(`(() => {
            const action=[...document.querySelectorAll('#appContextMenu .app-context-menu-button')].find(button=>button.textContent.trim()===${JSON.stringify(label)});
            if(!action)return false;action.click();return true;
          })()`), true, `${label} stays available through the site's more menu`);
        };
        await toggleBetaPin("取消组内置顶");
        await wait("appState.sites.find(site=>site.id==='beta').pinned === false", "unpin reflected immediately");
        assert.deepEqual(await ids("#siteLibraryGrid [data-library-site-id]"), ["gamma", "alpha", "delta", "beta"]);
        await toggleBetaPin("组内置顶");
        await wait("appState.sites.find(site=>site.id==='beta').pinned === true", "pin reflected immediately");
        assert.deepEqual(await ids("#siteLibraryGrid [data-library-site-id]"), ["beta", "gamma", "alpha", "delta"]);
        const temporaryGroup = await execute(`(async () => {
          await organizeSiteLibrary({action:'create',name:'布局回归分组'});
          const id=siteLibrarySettings().groups.find(group=>group.name==='布局回归分组').id;
          await organizeSiteLibrary({action:'assign',siteId:'gamma',groupId:id});return id;
        })()`);
        await click('[data-site-library-view="list"]');
        await wait("document.getElementById('siteLibraryGrid').classList.contains('is-list')", "grouped list view");
        assert.deepEqual(await execute("[...document.querySelectorAll('#siteLibraryGrid .site-library-group-section')].map(section=>({name:section.querySelector('.site-library-group-heading').textContent.trim(),ids:[...section.querySelectorAll('[data-library-site-id]')].map(card=>card.dataset.librarySiteId)}))"),
          [{ name: "原有分组 · 3", ids: ["beta", "alpha", "delta"] }, { name: "布局回归分组 · 1", ids: ["gamma"] }], "Pinned sites keep their actual group instead of moving into a duplicate navigation list");
        assert.equal(await execute("appState.sites.find(site=>site.id==='gamma').pinned"), true, "Moving a site and changing layout preserves its existing pin");
        await execute(`(async()=>{await organizeSiteLibrary({action:'assign',siteId:'gamma',groupId:'saved-community'});await organizeSiteLibrary({action:'delete',groupId:${JSON.stringify(temporaryGroup)}});return true;})()`);
        await click('[data-site-library-view="grid"]');
        await wait("!document.getElementById('siteLibraryGrid').classList.contains('is-list')", "restored grouped card view");
        const addedPins = await execute(`(async () => {
          const added=[];
          for(let index=0;index<4;index++) {
            const result=await window.siteNest.addSite({name:'置顶补充 '+index,url:${JSON.stringify(baseUrl)}+'/overflow-'+index,workspaceId:'personal',pinned:true,color:'#278876'});
            applyReturnedState(result);added.push(result.site.id);
          }
          renderAll();return added;
        })()`);
        assert.equal((await ids("#siteLibraryGrid [data-library-site-id]")).length, 8, "Every saved site remains available without a sidebar pin limit");
        assert.equal(await execute("appState.sites.filter(site=>site.workspaceId==='personal' && site.pinned).length"), 7);
        win.setSize(1060, 700);
        await click("#sidebarToolsToggle");
        await new Promise(resolve => setTimeout(resolve, 220));
        await verifySidebarNavigation("compact window with expanded tools");
        for (const selector of ['#sidebarPinnedTools [data-route="media"]', '#sidebarToolsList [data-route="home"]']) {
          assert.equal(await execute(`(() => {
            const button=document.querySelector(${JSON.stringify(selector)});button.focus();button.scrollIntoView({block:'nearest'});
            const r=button.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
            return button===hit||button.contains(hit);
          })()`), true, "Expanded tools keep both common and additional entries reachable");
        }
        assert.equal(await execute("(()=>{const r=document.querySelector('.sidebar-footer').getBoundingClientRect();return r.bottom<=innerHeight&&r.height>0;})()"), true);
        await snapshot("sidebar-compact-expanded-tools");
        await checkSyncAttention();
        await click("#sidebarToolsToggle");
        win.setSize(1420, 920);
        assert.equal(await execute("appState.sites.filter(site=>site.workspaceId==='personal' && site.pinned).length"), 7, "Collapsing tools never changes site pin data");
        await execute(`(async()=>{for(const id of ${JSON.stringify(addedPins)})applyReturnedState(await window.siteNest.deleteSite(id));renderAll();return true;})()`);

        assert.equal(await execute("document.getElementById('sidebarToolsToggle').getAttribute('aria-expanded')"), "false");
        assert.equal(await visible('#sidebarPinnedTools [data-route="conversations"]'), true);
        assert.equal(await visible('#sidebarPinnedTools [data-route="media"]'), true);
        await click("#sidebarToolsToggle");
        await wait("document.getElementById('sidebarToolsToggle').getAttribute('aria-expanded') === 'true'");
        assert.equal(await visible('#sidebarToolsList [data-route="home"]'), true, "Overview is discoverable under tools");
        await verifySidebarNavigation("wide window with expanded tools");
        await click('[data-pin-tool="history"]');
        await verifySidebarNavigation("expanded tools after pinning history");
        await click('[data-pin-tool="history"]');
        assert.equal(await visible('#sidebarToolsList [data-route="history"]'), true, "Unpinning history returns it to the expanded child group");
        await verifySidebarNavigation("expanded tools after unpinning history");
        await click('[data-pin-tool="history"]');
        await click("#sidebarToolsToggle");
        assert.equal(await visible('#sidebarPinnedTools [data-route="history"]'), true);
        assert.equal(await visible('#sidebarToolsList [data-route="home"]'), false);
        assert.equal(await visible("#sidebarToolsStatus"), true, "Pending task status remains discoverable with tools collapsed");
        // Seed only this isolated SQLite database; exercise the actual media IPC and change event.
        await execute("window.siteNest.mediaLibrary({action:'list',limit:1})");
        const db = new DatabaseSync(path.join(profile, "site-nest.db"));
        try {
          const mediaStore = new LibraryStore({ db, databasePath: path.join(profile, "site-nest.db") });
          for (const [index, status] of ["downloading", "queued", "failed", "completed", "completed"].entries()) {
            mediaStore.upsertItem({ id: `sidebar-media-${index}`, kind: "download", status, title: `隔离下载 ${index}`, sourceUrl: `${baseUrl}/download-${index}`, workspaceId: "personal" });
          }
          win.webContents.send("media:changed", { id: "sidebar-media-0" });
          await wait("document.getElementById('sidebarToolsStatus').textContent.includes('处理中 2') && document.getElementById('sidebarToolsStatus').textContent.includes('下载待处理 1')", "download counts remain accurate with tools collapsed");
          assert.equal(await execute("document.querySelector('.sidebar-media-count').textContent"), "2", "Status uses complete SQL counts, not the one-row result page");
          assert.equal(await execute("document.querySelectorAll('.sidebar-tool-row').length"), 6, "Moving and refreshing tools does not duplicate navigation rows");
          assert.equal(await execute("document.querySelectorAll('.sidebar-tool-row [data-route=\"media\"]').length"), 1);
          assert.equal(await execute("document.querySelectorAll('.sidebar-media-count').length"), 1);
          await snapshot("sidebar-download-status");
          for (let index = 0; index < 5; index++) mediaStore.deleteItem(`sidebar-media-${index}`);
          win.webContents.send("media:changed", { id: null });
          await wait("!document.getElementById('sidebarToolsStatus').textContent.includes('处理中') && document.getElementById('sidebarToolsStatus').textContent.includes('待办 1')", "download status clears after records leave the queue");
        } finally { db.close(); }
        win.webContents.focus();
        await execute("document.querySelector('#sidebarPinnedTools [data-route=\"history\"]').focus();true");
        assert.equal(await execute("document.activeElement?.dataset.route"), "history");
        win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Return" });
        win.webContents.sendInputEvent({ type: "char", keyCode: "\r" });
        win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Return" });
        await wait("currentRoute === 'history'", "pinned tools activate from keyboard");
        await click('.primary-nav [data-route="sites"]');

        await changeScope("all");
        assert.equal((await ids("#siteLibraryGrid [data-library-site-id]")).length, 5);
        assert.equal(await execute("document.querySelectorAll('.sidebar-fixed-sites, #sidebarPinnedList').length"), 0, "All-space filtering does not add duplicate site navigation");
        await changeScope("current");
        await click('#workspaceSwitcher [data-workspace-id="work"]');
        await wait("activeWorkspaceId() === 'work' && document.querySelectorAll('#siteLibraryGrid [data-library-site-id]').length === 1");
        assert.deepEqual(await ids("#siteLibraryGrid [data-library-site-id]"), ["work-one"]);
        await wait("document.getElementById('siteRecentPages').textContent.includes('工作具体文章标题')");
        assert.doesNotMatch(await execute("document.getElementById('siteRecentPages').textContent"), /个人具体文章标题/);
        assert.equal(await execute("document.getElementById('siteTodayTasks').hidden"), true, "No empty calendar block in a workspace without today's tasks");
        await click('#workspaceSwitcher [data-workspace-id="personal"]');
        await wait("activeWorkspaceId() === 'personal' && document.querySelectorAll('#siteLibraryGrid [data-library-site-id]').length === 4");

        await execute("document.querySelector('#workspaceSwitcher [data-workspace-id=\"work\"]').click();document.querySelector('#siteLibraryGrid [data-library-site-id=\"work-one\"] .site-card-open').click();navigateTo('settings');workspaceSwitchChain.then(()=>true)");
        await new Promise(resolve => setTimeout(resolve, 120));
        assert.equal(await execute("currentRoute"), "settings", "A newer local navigation wins over a site click queued behind a space switch");
        assert.equal(await execute("document.getElementById('browserPage').classList.contains('is-visible')"), false);
        await click('.primary-nav [data-route="sites"]');
        await click('#workspaceSwitcher [data-workspace-id="personal"]');
        await wait("activeWorkspaceId() === 'personal' && document.querySelectorAll('#siteLibraryGrid [data-library-site-id]').length === 4");

        await click('#siteLibraryGrid [data-library-site-id="alpha"] .site-card-open');
        await wait("currentRoute === 'site:alpha' && browserSnapshot.title === '实际页面 /alpha' && !browserSnapshot.loading", "grouped site opens actual page");
        const contentsId = page()?.id;
        assert.ok(contentsId);
        const firstBounds = await verifyBrowserBounds("expanded sidebar");
        const draft = "isolated draft survives sidebar resizing";
        await page().executeJavaScript("window.__sidebarResizeState={counter:17};document.getElementById('draft').focus();true");
        await page().insertText(draft);
        const verifyLivePageAfterResize = async label => {
          assert.equal(page()?.id, contentsId, `${label}: resizing reuses the live webContents`);
          assert.deepEqual(await page().executeJavaScript("({draft:document.getElementById('draft').value,counter:window.__sidebarResizeState?.counter})"), { draft, counter: 17 }, `${label}: unsubmitted input and JavaScript state survive`);
          return verifyBrowserBounds(label);
        };
        assert.equal(await dragSidebar(352), 352, "Pointer dragging widens the sidebar");
        const wideSidebarBounds = await verifyLivePageAfterResize("dragged wider sidebar");
        assert.ok(wideSidebarBounds.width < firstBounds.width, "Widening the sidebar gives the native page less width");
        await snapshot("sidebar-browser-resized-wide");
        assert.equal(await dragSidebar(250), 250, "Pointer dragging narrows the sidebar");
        const narrowSidebarBounds = await verifyLivePageAfterResize("dragged narrower sidebar");
        assert.ok(narrowSidebarBounds.width > wideSidebarBounds.width);
        assert.equal(await dragSidebar(150), 220, "Pointer dragging respects the minimum width");
        await verifyLivePageAfterResize("minimum sidebar width");
        assert.equal(await dragSidebar(570), 420, "Pointer dragging respects the maximum width");
        await verifyLivePageAfterResize("maximum sidebar width");
        await resizeByKey("Left", 410);
        await resizeByKey("Left", 370, ["shift"]);
        await resizeByKey("Right", 380);
        await resizeByKey("Home", 220);
        await resizeByKey("End", 420);
        await verifyLivePageAfterResize("keyboard sidebar resizing");
        await resizeByKey("Return", 272);
        assert.equal(await execute("localStorage.getItem('site-nest.sidebar-width')"), null, "Enter restores the responsive default instead of saving a fixed width");
        await dragSidebar(350);
        await doubleClickResizeHandle();
        await waitForSidebarWidth(272, "Double-click restores the default sidebar width");
        assert.equal(await execute("localStorage.getItem('site-nest.sidebar-width')"), null, "Double-click clears the saved override");
        await verifyLivePageAfterResize("double-click reset");
        await dragSidebar(326);
        assert.equal(await execute("localStorage.getItem('site-nest.sidebar-width')"), "326");
        await dragSidebar(390, { cancel: true });
        assert.equal(await execute("localStorage.getItem('site-nest.sidebar-width')"), "326", "Cancelled drag keeps the previously saved width");
        await verifyLivePageAfterResize("cancelled sidebar drag");
        await click('.primary-nav [data-route="sites"]');
        await wait("[...document.querySelectorAll('.site-recent-card')].some(node=>node.textContent.includes('实际页面 /alpha'))", "recent list contains the specific live page title");
        await click('#siteRecentPages [data-recent-kind="session"]');
        await wait("currentRoute === 'site:alpha'");
        assert.equal(page()?.id, contentsId, "Recent-page entry switches to its existing live webContents");
        assert.equal(await execute("browserSnapshot.tabs.length"), 1);
        await click('.primary-nav [data-route="sites"]');
        await click('#siteLibraryGrid [data-library-site-id="alpha"] .site-card-open');
        await wait("currentRoute === 'site:alpha'");
        assert.equal(page()?.id, contentsId, "Grouped site reuses the original live webContents");
        assert.equal(await execute("browserSnapshot.tabs.length"), 1);
        assert.deepEqual(await ids("#siteLibraryGrid [data-library-site-id]"), ["beta", "gamma", "alpha", "delta"], "Opening a pinned site does not reshuffle manual order");
        await click("#sidebarToggle");
        const collapsedBounds = await verifyBrowserBounds("collapsed sidebar");
        assert.ok(collapsedBounds.width > firstBounds.width, "Collapsing sidebar releases browser width");
        assert.equal(await visible('.primary-nav [data-route="sites"]'), true, "Sites remain reachable through the main entry in the collapsed rail");
        assert.equal(await visible('#sidebarToolsToggle'), true, "Tools stay accessible in the collapsed rail");
        await verifySidebarIcons("collapsed sidebar");
        await snapshot("sidebar-browser-collapsed");
        await click("#sidebarToggle");
        await waitForSidebarWidth(326, "Expanding the sidebar restores its custom width");
        await verifyLivePageAfterResize("custom width after sidebar expansion");
        win.setSize(1060, 700);
        await verifyBrowserBounds("narrow window");
        const compactMaximum = await execute("Math.min(420,innerWidth-640)");
        await resizeByKey("End", compactMaximum);
        assert.ok(await execute("innerWidth-document.getElementById('appSidebar').getBoundingClientRect().width >= 640"), "Compact windows retain at least 640 pixels for the main content");
        await verifyLivePageAfterResize("compact window maximum sidebar width");
        await dragSidebar(326);
        await verifyLivePageAfterResize("compact window custom sidebar width");
        await snapshot("sidebar-browser-compact");
        await click('.primary-nav [data-route="sites"]');
        await wait("currentRoute === 'sites' && document.querySelector('.primary-nav [data-route=\"sites\"]').classList.contains('is-active')", "sites navigation highlights its single main entry");
        await new Promise(resolve => setTimeout(resolve, 300));
        assert.equal(await execute("currentRoute"), "sites");
        assert.equal(await execute("document.querySelector('.primary-nav [data-route=\"sites\"]').classList.contains('is-active')"), true);
        assert.equal(await execute("document.querySelectorAll('.sidebar [data-route=\"sites\"]').length"), 1, "The site library has one sidebar entry");
        assert.equal(await execute("document.documentElement.scrollWidth <= innerWidth"), true);
        await verifySidebarNavigation("compact sites window");
        await snapshot("sidebar-sites-compact");
        await click('#siteLibraryGrid [data-library-site-id="alpha"] .site-card-open');
        await wait("currentRoute === 'site:alpha'");
        const preferences = await execute("JSON.parse(localStorage.getItem('site-nest.sidebar-tools'))");
        assert.equal(preferences.expanded, false);
        assert.ok(preferences.pinned.includes("history"));
        assert.equal(await execute("localStorage.getItem('site-nest.sidebar-width')"), "326", "The final width remains saved alongside existing tool preferences");
        console.log("SIDEBAR_RESIZE_OK");
        console.log("SIDEBAR_REDESIGN_OK");
      }
      await win.webContents.session.flushStorageData();
      app.quit();
    } catch (error) {
      await snapshot("sidebar-failure").catch(() => {});
      console.error(error);
      app.exit(1);
    }
  });
});
require("../../electron/main.cjs");
