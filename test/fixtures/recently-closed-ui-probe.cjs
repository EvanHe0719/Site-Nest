const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { app, webContents } = require("electron");

const profile = process.env.QIYE_TEST_USER_DATA;
assert.ok(profile && path.basename(profile).startsWith("qiye-recently-closed-"), "Isolated recently closed profile required");
const base = process.env.QIYE_RECENTLY_CLOSED_BASE_URL;
assert.ok(base?.startsWith("http://127.0.0.1:"), "Only the local fixture server is allowed");
const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
if (process.platform === "win32") {
  const disabled = new Set(app.commandLine.getSwitchValue("disable-features").split(",").filter(Boolean));
  disabled.add("CalculateNativeWinOcclusion"); app.commandLine.appendSwitch("disable-features", [...disabled].join(","));
}
let started = false;
app.on("browser-window-created", (_event, win) => {
  if (started) return; started = true;
  win.webContents.once("did-finish-load", async () => {
    const execute = script => win.webContents.executeJavaScript(script);
    const wait = async (predicate, label = predicate) => {
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        if (await (typeof predicate === "function" ? predicate() : execute(predicate))) return;
        await new Promise(resolve => setTimeout(resolve, 35));
      }
      throw new Error(`Timed out: ${label}`);
    };
    const click = selector => execute(`document.querySelector(${JSON.stringify(selector)}).click();true`);
    const ids = () => execute("[...document.querySelectorAll('#recentlyClosedList [data-closed-id]')].map(node=>node.dataset.closedId)");
    const open = async () => {
      await execute("document.getElementById('recentlyClosedButton').focus();document.getElementById('recentlyClosedButton').click();true");
      await wait("document.getElementById('recentlyClosedModal')?.classList.contains('is-open') && document.activeElement.id==='recentlyClosedSearch'", "The picker finishes its state refresh and focuses search");
    };
    const type = text => execute(`(()=>{const input=document.getElementById('recentlyClosedSearch');input.value=${JSON.stringify(text)};input.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
    const capture = async name => {
      await execute("Promise.all((document.querySelector('.recently-closed-card')?.getAnimations({subtree:true})||[]).map(animation=>animation.finished.catch(()=>{}))).then(()=>true)");
      await execute("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
      await fs.mkdir(artifacts, { recursive: true });
      await fs.writeFile(path.join(artifacts, `${name}.png`), (await win.webContents.capturePage()).toPNG());
    };
    const nativeVisible = contents => win.contentView.children.some(child => child.webContents?.id === contents?.id && child.getVisible());
    const page = suffix => webContents.getAllWebContents().find(contents => contents.getURL().startsWith(`${base}/${suffix}`));
    try {
      await execute("appInitialization.then(()=>true)"); win.setSize(1280, 820); win.show(); win.focus();
      await execute("openSite(appState.sites.find(site=>site.id==='recently-closed-saved-site')).then(()=>true)");
      await wait(() => Boolean(page("active") && nativeVisible(page("active"))), "The local native page is visible before opening the list");
      const firstPage = page("active");
      const firstTabId = await execute("browserSnapshot.activeTabId");
      assert.equal(await execute("currentSite.transient===true"), false, "The duplicate-tab regression uses a saved site, not a transient search page");
      await wait(() => firstPage.executeJavaScript("Boolean(document.getElementById('draft'))"), "The original saved site finishes its local form");
      await firstPage.executeJavaScript("document.getElementById('draft').value='原页草稿';window.__duplicateMarker='original';true");
      await execute("window.siteNest.setBrowserTabKeepRunning(browserSnapshot.activeTabId,true).then(()=>true)");
      const duplicateTabId = await execute("window.siteNest.duplicateBrowserTab(browserSnapshot.activeTabId,browserBounds()).then(result=>{commitBrowserTabResult(result);return browserSnapshot.activeTabId;})");
      assert.notEqual(duplicateTabId, firstTabId);
      await wait(() => webContents.getAllWebContents().some(contents => contents.id !== firstPage.id && contents.getURL() === `${base}/active` && nativeVisible(contents)), "The duplicate saved-site page is active");
      const secondPage = webContents.getAllWebContents().find(contents => contents.id !== firstPage.id && contents.getURL() === `${base}/active` && nativeVisible(contents));
      const secondContentsId = secondPage.id;
      await wait(() => secondPage.executeJavaScript("Boolean(document.getElementById('draft'))"), "The duplicate page finishes its local form");
      await secondPage.executeJavaScript("document.getElementById('draft').value='第二页未提交草稿';window.__duplicateMarker='selected-duplicate';true");
      for (const dismiss of ["escape", "close-button"]) {
        await open();
        await wait(() => !nativeVisible(secondPage), `${dismiss}: the duplicate native page hides for the picker`);
        if (dismiss === "escape") {
          win.webContents.sendInputEvent({ type: "keyDown", keyCode: "ESC" });
          win.webContents.sendInputEvent({ type: "keyUp", keyCode: "ESC" });
        } else await click("#closeRecentlyClosed");
        await wait(() => nativeVisible(secondPage), `${dismiss}: the exact selected duplicate is resumed`);
        assert.equal(await execute("browserSnapshot.activeTabId"), duplicateTabId, `${dismiss}: activeTabId stays on the second saved-site tab`);
        assert.equal(secondPage.id, secondContentsId, `${dismiss}: the same WebContents remains attached`);
        assert.equal(nativeVisible(firstPage), false, `${dismiss}: cancelling must not jump to the first tab for the same site`);
        assert.deepEqual(await secondPage.executeJavaScript("({draft:document.getElementById('draft').value,marker:window.__duplicateMarker})"),
          { draft: "第二页未提交草稿", marker: "selected-duplicate" }, `${dismiss}: unsent form input and JavaScript state survive`);
        assert.equal(await firstPage.executeJavaScript("document.getElementById('draft').value"), "原页草稿");
      }
      await open();
      await wait("document.activeElement.id==='recentlyClosedSearch'", "Opening the picker focuses search");
      await wait(() => !nativeVisible(secondPage), "The shared modal helper hides native web content");
      assert.deepEqual(await ids(), ["closed-personal-new", "closed-personal-old"]);
      assert.equal(await execute("document.getElementById('recentlyClosedList').textContent.includes('private-token')"), false);
      await click("#recentlyClosedAll");
      assert.deepEqual(await ids(), ["closed-work-new", "closed-personal-new", "closed-personal-old"]);
      await type("alpha 127.0.0.1"); assert.deepEqual(await ids(), ["closed-work-new"]);
      await type("private-token"); assert.equal((await ids()).length, 3, "Full local URL remains searchable without being displayed");
      await type("没有这篇文章"); assert.match(await execute("document.getElementById('recentlyClosedList').textContent"), /没有找到匹配/);
      await type("");
      await capture("recently-closed-wide");
      win.setSize(900, 660);
      await capture("recently-closed-narrow");
      assert.equal(await execute("document.documentElement.scrollWidth<=innerWidth"), true);
      assert.ok(await execute("(()=>{const card=document.querySelector('.recently-closed-card').getBoundingClientRect();return card.left>=0&&card.right<=innerWidth&&card.top>=0&&card.bottom<=innerHeight;})()"));
      await click('[data-closed-id="closed-personal-old"]');
      await wait(() => Boolean(page("closed-personal-old") && nativeVisible(page("closed-personal-old"))), "Chosen older personal record restores into native view");
      await wait("!appState.recentlyClosedTabs.some(record=>record.id==='closed-personal-old')", "Restore result commits the consumed closed record");
      assert.equal(await execute("document.getElementById('recentlyClosedModal').classList.contains('is-open')"), false);
      assert.deepEqual(await execute("appState.recentlyClosedTabs.map(record=>record.id).sort()"), ["closed-personal-new", "closed-work-new"]);
      await open(); await click("#recentlyClosedAll"); await click('[data-closed-id="closed-work-new"]');
      await wait("activeWorkspaceId()==='work'", "An all-space selection switches to the original workspace");
      await wait(() => Boolean(page("closed-work-new") && nativeVisible(page("closed-work-new"))), "The chosen work record restores to its workspace");
      await wait("!appState.recentlyClosedTabs.some(record=>record.id==='closed-work-new') && document.getElementById('recentlyClosedModal').getAttribute('aria-busy')!=='true'", "Cross-space restore commits its record and finishes the pending action");

      // Exercise asynchronous failures independently of the network. The shared
      // real modal helpers still hide/resume the actual native page above.
      await execute(`window.__closedUiProbe={records:[
        {id:'fake-old',workspaceId:'work',title:'<img src=x onerror=alert(1)>',url:'https://example.test/private?token=secret',closedAt:'2026-10-01T01:00:00Z'},
        {id:'fake-new',workspaceId:'work',title:'https://example.test/private?token=secret',url:'https://example.test/private?token=secret',closedAt:'2026-10-01T02:00:00Z'}
      ],calls:[],closes:[]};
      window.__openClosedUiProbe=()=>window.QiyeRecentlyClosed.open({records:()=>window.__closedUiProbe.records,workspaces:()=>workspaces(),workspaceId:'work',
        openModal,closeModal:(modal,resume)=>{window.__closedUiProbe.closes.push(resume);closeModal(modal,resume);},
        onRestore:id=>{window.__closedUiProbe.calls.push(id);return new Promise((resolve,reject)=>{window.__closedUiProbe.resolve=resolve;window.__closedUiProbe.reject=reject;});}});
      document.getElementById('recentlyClosedButton').focus();window.__openClosedUiProbe();true`);
      await wait("document.activeElement.id==='recentlyClosedSearch'");
      assert.equal(await execute("document.querySelectorAll('#recentlyClosedList img,#recentlyClosedList script').length"), 0);
      assert.equal(await execute("document.getElementById('recentlyClosedList').textContent.includes('secret')"), false);
      assert.match(await execute("document.getElementById('recentlyClosedList').textContent"), /<img src=x onerror=alert\(1\)>/);
      await execute("(()=>{const button=document.querySelector('[data-closed-id=\"fake-old\"]');button.click();button.click();return true;})()");
      assert.deepEqual(await execute("window.__closedUiProbe.calls"), ["fake-old"]);
      assert.deepEqual(await execute("window.__closedUiProbe.closes"), [false], "Restore dismisses the modal without resuming the former page");
      assert.equal(await execute("window.__openClosedUiProbe()"), false, "The list cannot be reopened during the same pending restore");
      await execute("window.__closedUiProbe.records=window.__closedUiProbe.records.filter(record=>record.id!=='fake-old');window.__closedUiProbe.reject(new Error('network https://example.test/?token=secret'));true");
      await wait("document.getElementById('recentlyClosedModal').classList.contains('is-open') && document.activeElement.id==='recentlyClosedSearch'", "A failed stale selection reopens search");
      assert.deepEqual(await ids(), ["fake-new"]);
      assert.match(await execute("document.getElementById('recentlyClosedStatus').textContent"), /已恢复或已不在/);
      assert.equal(await execute("document.getElementById('recentlyClosedModal').textContent.includes('secret')"), false);
      // The toast regression separately checks notifications in the modal's
      // keyboard boundary. Dismiss prior restore feedback before asserting the
      // original list-only focus ring, using the new visible close controls.
      for (let i = 0; i < 10 && await execute("Boolean(document.querySelector('#toastStack .toast-close'))"); i += 1) {
        const point = await execute("(()=>{const e=document.querySelector('#toastStack .toast-close');e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return{x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()");
        win.webContents.sendInputEvent({ type: "mouseDown", ...point, button: "left", clickCount: 1 });
        win.webContents.sendInputEvent({ type: "mouseUp", ...point, button: "left", clickCount: 1 });
        await execute("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
      }
      assert.equal(await execute("document.getElementById('toastStack').children.length"), 0);
      await execute("document.getElementById('closeRecentlyClosed').focus();document.getElementById('closeRecentlyClosed').dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true}));true");
      assert.equal(await execute("document.activeElement.dataset.closedId"), "fake-new", "Shift-Tab wraps focus inside the dialog");
      await execute("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));true");
      assert.equal(await execute("document.activeElement.id"), "closeRecentlyClosed");
      await execute("document.getElementById('recentlyClosedSearch').focus();true");
      win.webContents.sendInputEvent({ type: "keyDown", keyCode: "ESC" }); win.webContents.sendInputEvent({ type: "keyUp", keyCode: "ESC" });
      await wait("!document.getElementById('recentlyClosedModal').classList.contains('is-open')");
      assert.deepEqual(await execute("window.__closedUiProbe.closes"), [false, true], "Esc dismisses once without the global handler resuming twice");
      assert.equal(await execute("document.activeElement.id"), "recentlyClosedButton", "Cancelling returns focus to the invoking button");
      await wait(() => nativeVisible(page("closed-work-new")), "Cancelling resumes the same native page");
      await execute("document.getElementById('recentlyClosedButton').focus();window.__openClosedUiProbe();true");
      await execute("window.__closedUiProbe.records=[];document.querySelector('[data-closed-id=\"fake-new\"]').click();true");
      assert.deepEqual(await execute("window.__closedUiProbe.calls"), ["fake-old"], "A record removed since rendering never calls restore or falls back to another record");
      assert.match(await execute("document.getElementById('recentlyClosedStatus').textContent"), /已恢复或已不在/);
      assert.match(await execute("document.getElementById('recentlyClosedList').textContent"), /当前空间没有/);
      await capture("recently-closed-stale-empty");
      console.log("RECENTLY_CLOSED_UI_OK"); app.quit();
    } catch (error) { console.error(error.stack); try { await capture("recently-closed-failed"); } catch {} app.exit(1); }
  });
});
require("../../electron/main.cjs");
