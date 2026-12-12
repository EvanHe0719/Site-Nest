const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { createInitialState } = require("../../electron/state-model.cjs");
const { launchEnglishProbe } = require("../fixtures/english-learning-probe.cjs");

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const json = value => JSON.stringify(value);
const hostId = "qiye-xiaoxu-widget-host";
const fixtureHtml = `<!doctype html><meta charset="utf-8"><title>Fullscreen hit test</title>
  <style>
    html,body{margin:0;min-height:100%;background:#192b3a;color:white;font:16px sans-serif}
    #player{width:100%;min-height:100vh;background:#192b3a;position:relative}
    video{width:300px;height:180px;background:#304b60}iframe{width:320px;height:190px;border:0}
    button.exit{position:fixed;right:18px;bottom:18px;width:48px;height:48px;padding:0;border:0;border-radius:8px;background:#e6f4eb;color:#113b2c;z-index:20}
    :fullscreen{width:100vw;height:100vh;max-width:none;max-height:none}
  </style>
  <div id="player"><h1>Local video player</h1><video id="video" muted playsinline></video>
    <iframe id="innerFrame" src="/frame" allow="fullscreen" allowfullscreen></iframe>
    <button class="exit" id="exitFullscreen">退出全屏</button>
  </div>
  <script>
    window.exitClicks=0;window.lastExitTrusted=false;
    document.getElementById('exitFullscreen').addEventListener('click',event=>{
      window.exitClicks++;window.lastExitTrusted=event.isTrusted;void document.exitFullscreen();
    });
    const canvas=document.createElement('canvas');canvas.width=300;canvas.height=180;
    const paint=()=>{canvas.getContext('2d').fillRect(0,0,300,180);requestAnimationFrame(paint);};paint();
    const video=document.getElementById('video');video.srcObject=canvas.captureStream(10);void video.play();
  </script>`;
const frameHtml = `<!doctype html><meta charset="utf-8"><title>Fullscreen iframe player</title>
  <style>html,body{margin:0;background:#284336;color:white;font:16px sans-serif}#innerPlayer{min-height:100vh;background:#284336}:fullscreen{width:100vw;height:100vh}#exitFrame{position:fixed;right:18px;bottom:18px;width:48px;height:48px;border:0;padding:0;background:#f6efcf;z-index:20}</style>
  <div id="innerPlayer"><h1>Local iframe player</h1><video muted></video><button id="exitFrame">退出全屏</button></div>
  <script>window.exitClicks=0;window.lastExitTrusted=false;document.getElementById('exitFrame').addEventListener('click',event=>{window.exitClicks++;window.lastExitTrusted=event.isTrusted;void document.exitFullscreen();});</script>`;

test("fullscreen players suppress the whole assistant hit surface and restore one working orb with its draft", { timeout: 110000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-english-companion-fullscreen-"));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  const server = http.createServer((request, response) => {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(request.url === "/frame" ? frameHtml : fixtureHtml);
  });
  let probe, stage = "startup";
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const fixtureUrl = `http://127.0.0.1:${server.address().port}/player`;
  const results = [];
  try {
    await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(createInitialState({ defaultSites: [] })));
    probe = await launchEnglishProbe(profile, artifacts, "companion-fullscreen");
    await probe.evaluate(`(async()=>{const added=await window.siteNest.addSite({name:'Fullscreen fixture',url:${json(fixtureUrl)},workspaceId:'personal'});appState=added.state;await showSite(added.site);return true;})()`);
    await probe.wait(`browserSnapshot.url===${json(fixtureUrl)}&&!browserSnapshot.loading`);
    assert.equal(await probe.inspect(`(()=>{const electron=process.mainModule.require('electron');globalThis.__fullscreenPage=electron.webContents.getAllWebContents().find(item=>item.getURL()===${json(fixtureUrl)});globalThis.__fullscreenOwner=electron.BrowserWindow.getAllWindows().find(win=>/renderer[\\/]index\.html/.test(win.webContents.getURL()));globalThis.__fullscreenWidgetModule=process.mainModule.require(process.mainModule.require('node:path').join(electron.app.getAppPath(),'electron/companion/page-widget.cjs'));return Boolean(globalThis.__fullscreenPage&&globalThis.__fullscreenOwner);})()`), true);
    const page = expression => probe.inspect(`globalThis.__fullscreenPage.executeJavaScript(${json(expression)},true)`);
    const world = expression => probe.inspect(`globalThis.__fullscreenPage.executeJavaScriptInIsolatedWorld(globalThis.__fullscreenWidgetModule.COMPANION_WIDGET_WORLD_ID,[{code:${json(expression)}}],true)`);
    const wait = async (read, description) => {
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) { if (await read()) return; await pause(50); }
      throw new Error(`Fullscreen test timed out at ${stage}: ${description}`);
    };
    const inspectWidget = () => world("globalThis.__qiyeXiaoxuWidget?.inspect?.() || null");
    const hostState = () => page(`(()=>{const host=document.getElementById(${json(hostId)});if(!host)return null;const style=getComputedStyle(host);const rect=host.getBoundingClientRect();return {hidden:host.hidden,display:style.display,pointerEvents:style.pointerEvents,inert:host.inert,parentIsRoot:host.parentElement===document.documentElement,count:document.querySelectorAll('#'+${json(hostId)}).length,width:rect.width,height:rect.height,fullscreenTag:document.fullscreenElement?.tagName||null};})()`);
    const sendClick = async point => {
      await probe.inspect(`(()=>{const contents=globalThis.__fullscreenPage;globalThis.__fullscreenOwner.focus();contents.focus();for(const type of ['mouseMove','mouseDown','mouseUp'])contents.sendInputEvent({type,x:${Math.round(point.x)},y:${Math.round(point.y)},button:'left',clickCount:1});return true;})()`);
    };
    const capture = async name => {
      await fs.mkdir(artifacts, { recursive: true });
      const bytes = await probe.inspect("globalThis.__fullscreenPage.capturePage().then(image=>image.toPNG().toString('base64'))");
      await fs.writeFile(path.join(artifacts, `companion-fullscreen-${name}.png`), Buffer.from(bytes, "base64"));
    };
    const update = input => probe.inspect(`globalThis.__fullscreenPage.executeJavaScriptInIsolatedWorld(globalThis.__fullscreenWidgetModule.COMPANION_WIDGET_WORLD_ID,[{code:globalThis.__fullscreenWidgetModule.companionWidgetUpdateScript(${json(input)})}],true)`);
    const assertHidden = async label => {
      await wait(async () => (await hostState())?.hidden === true, `${label}: host hidden`);
      const state = await hostState();
      assert.equal(state.display, "none", `${label}: hidden host must leave layout and hit testing`);
      assert.equal(state.pointerEvents, "none", `${label}: no transparent interactive area`);
      assert.equal(state.inert, true, `${label}: no keyboard focus remains`);
      assert.equal(state.parentIsRoot, true, `${label}: host stays outside the player`);
      assert.equal(state.count, 1);
      assert.equal(state.width, 0);
      assert.equal(state.height, 0);
      assert.equal((await inspectWidget()).panelOpen, false);
      assert.equal(await world("globalThis.__qiyeXiaoxuWidget.togglePanel()"), false, `${label}: a hidden widget cannot reopen its panel`);
      results.push({ phase: label, ...state });
    };
    const assertRestored = async label => {
      await wait(async () => !await page("Boolean(document.fullscreenElement)") && !await probe.inspect("globalThis.__fullscreenOwner.isFullScreen()"), `${label}: fullscreen ended`);
      await wait(async () => { const state = await hostState(); return state && !state.hidden && state.display !== "none"; }, `${label}: host restored`);
      const state = await hostState();
      assert.equal(state.inert, false);
      assert.equal(state.pointerEvents, "auto");
      assert.equal(state.parentIsRoot, true);
      assert.equal(state.count, 1);
      assert.equal((await inspectWidget()).panelOpen, false, "Restoring the orb must not reopen the panel automatically");
      const { orbRect } = await inspectWidget();
      await sendClick({ x: orbRect.x + orbRect.width / 2, y: orbRect.y + orbRect.height / 2 });
      await wait(async () => (await inspectWidget()).panelOpen, `${label}: trusted orb click opens panel`);
      assert.equal((await inspectWidget()).askValue, "Full screen must keep this unsent draft.");
      assert.equal(await world("globalThis.__qiyeXiaoxuWidget.togglePanel()"), false);
    };
    const clickPlayerExit = async frame => {
      const code = frame
        ? "(()=>{const doc=document.getElementById('innerFrame').contentDocument;const b=doc.getElementById('exitFrame').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,hit:doc.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.id,before:doc.defaultView.exitClicks};})()"
        : "(()=>{const b=document.getElementById('exitFullscreen').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.id,before:window.exitClicks};})()";
      const point = await page(code);
      assert.equal(point.hit, frame ? "exitFrame" : "exitFullscreen", "The player exit occupies the original bottom-right orb position");
      await sendClick(point);
      await wait(async () => await page(frame ? "document.getElementById('innerFrame').contentWindow.exitClicks" : "window.exitClicks") === point.before + 1, "trusted player exit click delivered");
      assert.equal(await page(frame ? "document.getElementById('innerFrame').contentWindow.lastExitTrusted" : "window.lastExitTrusted"), true);
    };

    await wait(async () => Boolean(await inspectWidget()), "widget installed by the actual application");
    await wait(() => page("document.getElementById('video').readyState>=2&&Boolean(document.getElementById('innerFrame').contentDocument?.getElementById('innerPlayer'))"), "local video and iframe ready");
    await world("globalThis.__qiyeXiaoxuWidget.probe('open');globalThis.__qiyeXiaoxuWidget.probe('type',{value:'Full screen must keep this unsent draft.'});true");
    await wait(async () => (await inspectWidget()).askValue === "Full screen must keep this unsent draft.", "draft entered");
    const frameCount = await probe.inspect("globalThis.__fullscreenPage.mainFrame.framesInSubtree.length");

    for (const target of ["player", "root", "player"]) {
      stage = `${target}-fullscreen`;
      await page(`${target === "root" ? "document.documentElement" : "document.getElementById('player')"}.requestFullscreen().then(()=>true)`);
      await wait(() => page(`document.fullscreenElement===${target === "root" ? "document.documentElement" : "document.getElementById('player')"}`), "real DOM fullscreen element selected");
      await assertHidden(stage);
      await update({ settings: { enabled: true }, runtime: { state: "bubbleTip", reminder: { kind: "water", message: "Fixture reminder" } }, alertMessage: "Fixture alert" });
      await assertHidden(`${stage}-reminder`);
      await update({ settings: { enabled: true }, runtime: { state: "idle" } });
      await assertHidden(`${stage}-late-normal-update`);
      if (target === "root") await capture("root-hidden-hit-surface");
      await clickPlayerExit(false);
      await assertRestored(stage);
    }

    stage = "video-fullscreen";
    await page("document.getElementById('video').requestFullscreen().then(()=>true)");
    await wait(() => page("document.fullscreenElement?.tagName==='VIDEO'"), "video is the actual fullscreen element");
    await assertHidden(stage);
    // A native video fullscreen surface has no custom DOM exit button.
    await probe.inspect("(()=>{const c=globalThis.__fullscreenPage;c.focus();c.sendInputEvent({type:'keyDown',keyCode:'Escape'});c.sendInputEvent({type:'keyUp',keyCode:'Escape'});return true;})()");
    await assertRestored(stage);

    stage = "iframe-fullscreen";
    await page("document.getElementById('innerFrame').contentDocument.getElementById('innerPlayer').requestFullscreen().then(()=>true)");
    await wait(() => page("document.fullscreenElement?.tagName==='IFRAME'&&document.getElementById('innerFrame').contentDocument.fullscreenElement?.id==='innerPlayer'"), "iframe and its player entered fullscreen");
    await assertHidden(stage);
    await update({ settings: { enabled: true }, runtime: { state: "idle" } });
    await assertHidden(`${stage}-late-normal-update`);
    await capture("iframe-hidden-hit-surface");
    await clickPlayerExit(true);
    await assertRestored(stage);

    stage = "native-fullscreen";
    await probe.inspect("(()=>{globalThis.__fullscreenNativeEvents=[];for(const name of ['enter-full-screen','leave-full-screen'])globalThis.__fullscreenOwner.on(name,()=>globalThis.__fullscreenNativeEvents.push({name,fullscreen:globalThis.__fullscreenOwner.isFullScreen()}));return true;})()");
    await probe.inspect("globalThis.__fullscreenOwner.setFullScreen(true);true");
    await wait(() => probe.inspect("globalThis.__fullscreenOwner.isFullScreen()"), "native owner entered fullscreen");
    assert.equal(await page("Boolean(document.fullscreenElement)"), false, "Native fullscreen is independent of the DOM fullscreen path");
    await assertHidden(stage);
    await probe.inspect("globalThis.__fullscreenOwner.setFullScreen(false);true");
    await assertRestored(stage);
    assert.equal(await probe.inspect("globalThis.__fullscreenPage.mainFrame.framesInSubtree.length"), frameCount, "Repeated fullscreen transitions reuse the existing composer frame");
    await capture("restored-single-orb");
    await fs.writeFile(path.join(artifacts, "companion-fullscreen-result.json"), JSON.stringify({ passed: true, realDomFullscreen: true, nativeFullscreen: true, trustedPlayerExit: true, draftPreserved: true, externalNetworkUsed: false, results }, null, 2));
    await probe.quit();
  } catch (error) {
    console.error(`Companion fullscreen failed at ${stage}: ${error.stack}`);
    if (probe) {
      try {
        const evidence = await probe.inspect("globalThis.__fullscreenPage?.executeJavaScript('({fullscreen:document.fullscreenElement?.tagName||null,host:document.getElementById(\"qiye-xiaoxu-widget-host\")?.outerHTML})')");
        await fs.mkdir(artifacts, { recursive: true });
        const runtime = await probe.evaluate("window.siteNest.getCompanionRuntime()");
        const native = await probe.inspect("({fullscreen:globalThis.__fullscreenOwner?.isFullScreen(),events:globalThis.__fullscreenNativeEvents||[]})");
        await fs.writeFile(path.join(artifacts, "companion-fullscreen-failure.json"), JSON.stringify({ stage, evidence, runtime, native }, null, 2));
        const bytes = await probe.inspect("globalThis.__fullscreenPage.capturePage().then(image=>image.toPNG().toString('base64'))");
        await fs.writeFile(path.join(artifacts, "companion-fullscreen-failure.png"), Buffer.from(bytes, "base64"));
      } catch {}
    }
    throw error;
  } finally {
    await probe?.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-english-companion-fullscreen-"));
    assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
