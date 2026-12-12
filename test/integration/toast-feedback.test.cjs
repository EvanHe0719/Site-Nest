const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const { createInitialState } = require("../../electron/state-model.cjs");
const { parseUserScript, upsertUserScript } = require("../../electron/userscripts/index.cjs");
const root = path.resolve(__dirname, "../.."), pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test("real toast hover/focus pause, dismissal restores focus, and modal actions remain keyboard reachable", { timeout: 65000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-toast-ui-"));
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || path.join(profile, "artifacts");
  await fs.mkdir(artifacts, { recursive: true });
  const script = parseUserScript("// ==UserScript==\n// @name 通知编辑器隔离测试\n// @version 1.0.0\n// @match https://toast.fixture.invalid/*\n// @grant none\n// ==/UserScript==\n// Disabled fixture; never executes.\n", { id: "toast-editor-fixture", sourceType: "createdInApp", enabled: false });
  const state = upsertUserScript(createInitialState({ defaultSites: [] }), script).state;
  await fs.writeFile(path.join(profile, "site-nest-data.json"), JSON.stringify(state));
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--disable-features=CalculateNativeWinOcclusion"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
      QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", QIYE_CAPTURE_WIDTH: "1060", QIYE_CAPTURE_HEIGHT: "780" },
  });
  let log = "", cdp, exited = false, spawnError;
  child.stdout.on("data", data => { log += data; }); child.stderr.on("data", data => { log += data; }); child.once("error", error => { spawnError = error; });
  const exit = new Promise(resolve => child.once("exit", () => { exited = true; resolve(); }));
  const watchdog = setTimeout(() => child.kill(), 55000);
  try {
    let target;
    for (let i = 0; i < 180; i += 1) {
      if (spawnError) throw spawnError;
      const ws = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      if (ws) { const pages = await (await fetch(`http://127.0.0.1:${new URL(ws).port}/json/list`)).json(); target = pages.find(page => /renderer[\\/]index\.html/.test(page.url)); if (target) break; }
      await pause(80);
    }
    assert.ok(target, log); cdp = await connectCdp(target.webSocketDebuggerUrl);
    const read = async expression => { const result = await cdp.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description); return result.result?.value; };
    const wait = async expression => { for (let i = 0; i < 120; i += 1) { if (await read(expression)) return; await pause(40); } throw new Error(`Timed out: ${expression}`); };
    const point = selector => read(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e?.checkVisibility())return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    const click = async selector => { const p = await point(selector); assert.ok(p, selector); for (const type of ["mousePressed", "mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", { type, ...p, button: "left", clickCount: 1 }); };
    const key = async (key, shift = false) => { for (const type of ["keyDown", "keyUp"]) await cdp.call("Input.dispatchKeyEvent", { type, key, code: key, modifiers: shift ? 8 : 0, windowsVirtualKeyCode: { Tab: 9, Enter: 13, Escape: 27 }[key], text: type === "keyDown" && key === "Enter" ? "\r" : undefined }); await pause(40); };
    const shot = async name => { await pause(180); const result = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `toast-${name}.png`), Buffer.from(result.data, "base64")); };
    await wait("typeof appInitialization!=='undefined'"); await read("appInitialization.then(()=>true)"); await read("navigateTo('sites');true");
    await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 20, y: 100 });

    await read("showToast('悬停暂停测试','','success',{key:'hover-test',durationMs:700});true");
    const hover = await point('[data-toast-key="hover-test"]'); assert.ok(hover);
    await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...hover });
    await pause(950);
    assert.equal(await read("Boolean(document.querySelector('[data-toast-key=hover-test]'))"), true, "hover must pause a 700ms notification");
    await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 20, y: 100 });
    await wait("!document.querySelector('[data-toast-key=hover-test]')");

    await read("document.getElementById('pageAddSiteButton').focus();showToast('键盘暂停测试','','success',{key:'focus-test',durationMs:600});document.querySelector('[data-toast-key=focus-test] .toast-close').focus();true");
    await pause(850);
    assert.equal(await read("Boolean(document.querySelector('[data-toast-key=focus-test]'))"), true, "keyboard focus must pause a 600ms notification");
    await key("Enter");
    assert.equal(await read("document.activeElement.id"), "pageAddSiteButton");
    assert.equal(await read("Boolean(document.querySelector('[data-toast-key=focus-test]'))"), false);

    await read("window.toastTestActions=0;showToast('待处理的操作','可稍后执行，也可关闭提示。','info',{key:'action-test',actionLabel:'执行',actionCallback:()=>{window.toastTestActions+=1;}});true");
    await pause(1000);
    assert.equal(await read("Boolean(document.querySelector('[data-toast-key=action-test]'))"), true);
    await click('[data-toast-key="action-test"] .toast-close');
    assert.equal(await read("document.activeElement.id"), "pageAddSiteButton");
    assert.equal(await read("window.toastTestActions"), 0, "closing must not execute the action");

    await read("navigateTo('settings?section=shortcuts&panel=shortcuts');true");
    await wait("document.getElementById('settingsPage').classList.contains('is-visible')&&Boolean(document.querySelector('.shortcut-enabled input'))");
    await read("for(let i=0;i<5;i++)showToast('设置已保存 '+i,'快速连续保存的反馈应保留且不遮挡控件。','success',{key:'settings-burst-'+i,durationMs:30000});showToast('设置操作需重试','可继续修改表单，稍后手动重试。','error',{key:'settings-action',actionLabel:'重试',actionCallback:()=>{window.toastTestActions+=1;}});true");
    await wait("document.getElementById('toastStack').parentElement.classList.contains('settings-layout')");
    assert.equal(await read("document.querySelectorAll('[data-toast-key^=settings-]').length"), 6, "all burst notices and the retry action remain available");
    assert.equal(await read("(()=>{const p=document.querySelector('.settings-content-panel').getBoundingClientRect(),s=document.getElementById('toastStack').getBoundingClientRect();return s.height<=161&&p.bottom<=s.top&&s.bottom<=innerHeight;})()"), true, "settings reserve a bounded notification row outside the form");
    await read("document.querySelector('.shortcut-enabled input').scrollIntoView({block:'center',behavior:'instant'});true");
    const beforeEnabled = await read("document.querySelector('.shortcut-enabled input').checked");
    const enabledPoint = await point('.shortcut-enabled input');
    assert.ok(enabledPoint);
    assert.equal(await read(`document.querySelector('.shortcut-enabled input')===document.elementFromPoint(${enabledPoint.x},${enabledPoint.y})`), true, "stacked notices do not intercept the actual shortcut checkbox");
    await click('.shortcut-enabled input');
    await wait(`document.querySelector('.shortcut-enabled input').checked!==${beforeEnabled}`);
    await shot('settings-reserved-notification-row');
    await read("document.querySelector('[data-toast-key=settings-action] .toast-action').focus();true");
    await key('Enter'); await wait("window.toastTestActions===1&&!document.querySelector('[data-toast-key=settings-action]')");
    await read("document.querySelectorAll('#toastStack .toast-close').forEach(button=>button.click());window.toastTestActions=0;navigateTo('sites');true");
    await wait("document.getElementById('toastStack').parentElement===document.body");

    await click("#pageAddSiteButton"); await wait("document.getElementById('addSiteModal').classList.contains('is-open')&&document.activeElement.id==='siteUrlInput'");
    await read("showToast('暂时无法连接','连接未完成，可以检查网络后重试。','error',{key:'error-visible',durationMs:500});showToast('有一项操作需要处理','提示在弹窗中也可以通过键盘操作。','info',{key:'modal-action',actionLabel:'重试',actionCallback:()=>{window.toastTestActions+=1;}});true");
    assert.equal(await read("document.getElementById('addSiteModal').contains(document.getElementById('toastStack'))"), true, "toast controls must be inside the active modal keyboard boundary");
    await pause(750);
    assert.equal(await read("Boolean(document.querySelector('[data-toast-key=error-visible]'))"), true, "explicit short duration must not hide an error prematurely");
    await shot("error-and-action-narrow");
    assert.equal(await read("document.documentElement.scrollWidth<=innerWidth"), true);
    assert.equal(await read("(()=>{const r=document.getElementById('toastStack').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&r.height<=161;})()"), true, "the modal reserves a bounded scrollable notification region");
    assert.equal(await read("(()=>{const save=document.getElementById('siteFormSubmitButton').getBoundingClientRect(),r=document.getElementById('toastStack').getBoundingClientRect();return r.top>=save.bottom||r.bottom<=save.top||r.left>=save.right||r.right<=save.left;})()"), true, "notifications must not cover the primary form button");
    let reached = false;
    for (let i = 0; i < 24; i += 1) { await key("Tab"); if (await read("document.activeElement.matches('[data-toast-key=modal-action] .toast-action')")) { reached = true; break; } }
    assert.equal(reached, true, "Tab must reach the actionable toast while the modal remains open");
    assert.equal(await read("(()=>{const a=document.activeElement.getBoundingClientRect(),s=document.getElementById('toastStack').getBoundingClientRect();return a.top>=s.top&&a.bottom<=s.bottom;})()"), true, "Tab scrolls the notification region to reveal the focused action");
    await key("Enter"); await wait("window.toastTestActions===1&&!document.querySelector('[data-toast-key=modal-action]')");
    assert.equal(await read("document.activeElement.id"), "siteUrlInput");
    await read("document.querySelector('[data-toast-key=error-visible] .toast-close').focus();true"); await key("Escape");
    assert.equal(await read("document.getElementById('addSiteModal').classList.contains('is-open')"), true, "Escape on a toast must not dismiss the underlying form");
    assert.equal(await read("document.activeElement.id"), "siteUrlInput");
    await key("Escape"); await wait("!document.getElementById('addSiteModal').classList.contains('is-open')");
    assert.equal(await read("document.getElementById('toastStack').parentElement===document.body"), true, "closing the modal returns the notification region to the shell");
    await read("showToast('搜索内的提示','','info',{key:'search-action',actionLabel:'处理',actionCallback:()=>{}});openGlobalSearchPalette();true");
    await wait("document.getElementById('globalSearchPalette').contains(document.getElementById('toastStack'))");
    await read("closeGlobalSearchPalette();true");
    await wait("document.getElementById('toastStack').parentElement===document.body");
    await read("userScriptEditor.open('toast-editor-fixture')");
    await wait("document.getElementById('userScriptEditorModal').classList.contains('is-open')&&document.getElementById('userScriptEditorModal').getAttribute('aria-busy')==='false'");
    await wait("document.getElementById('userScriptEditorModal').contains(document.getElementById('toastStack'))");
    await pause(180); // Let the editor's opening animation and delayed source focus finish.
    await read("document.querySelector('[data-toast-key=search-action] .toast-close').focus();true");
    await key("Tab", true);
    assert.equal(await read("document.activeElement.matches('[data-toast-key=search-action] .toast-action')"), true, "custom editor's keyboard boundary includes the notification action");
    await key("Escape");
    assert.equal(await read("document.getElementById('userScriptEditorModal').classList.contains('is-open')"), true, "custom editor must not intercept Escape intended for a notification");
    assert.equal(await read("Boolean(document.querySelector('[data-toast-key=search-action]'))"), false);
    await read("showToast('编辑器中的提示','关闭编辑器后，提示仍可在主界面查看。','error',{key:'editor-persist'});true");
    await shot("custom-editor-narrow");
    await click("#closeUserScriptEditor");
    await wait("!document.getElementById('userScriptEditorModal').classList.contains('is-open')&&document.getElementById('toastStack').parentElement===document.body");
    assert.equal(await read("document.querySelector('[data-toast-key=editor-persist]').checkVisibility()"), true, "closing a dynamic editor must not strand notifications in a hidden modal");
    await click('[data-toast-key="editor-persist"] .toast-close');
    for (const [open, id, close] of [["userScriptSettings.open('toast-editor-fixture')", "userScriptSettingsModal", "closeUserScriptSettings"], ["openRecentlyClosedList()", "recentlyClosedModal", "closeRecentlyClosed"]]) {
      await read(open); await wait(`document.getElementById(${JSON.stringify(id)}).classList.contains('is-open')`); await pause(180);
      await read("showToast('弹窗内的错误提示','按 Esc 只关闭这条提示。','error',{key:'custom-modal'});document.querySelector('[data-toast-key=custom-modal] .toast-close').focus();true");
      assert.equal(await read(`document.getElementById(${JSON.stringify(id)}).contains(document.getElementById('toastStack'))`), true);
      await key("Escape");
      assert.equal(await read(`document.getElementById(${JSON.stringify(id)}).classList.contains('is-open')`), true, `${id} must preserve itself when Escape dismisses a notification`);
      assert.equal(await read("Boolean(document.querySelector('[data-toast-key=custom-modal]'))"), false);
      await click(`#${close}`); await wait("document.getElementById('toastStack').parentElement===document.body");
    }
    await fs.writeFile(path.join(artifacts, "toast-result.json"), JSON.stringify({ passed: true, executable, isolation: true, width: 1060, checks: ["hover pause", "focus pause", "dismiss restores focus", "action persists", "modal action Tab reachable", "modal remains open on toast Escape", "custom editor Escape boundary", "custom editor close migrates notification", "script settings Escape boundary", "recently closed Escape boundary"] }, null, 2));
  } catch (error) {
    if (cdp) try { const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, "toast-failure.png"), Buffer.from(image.data, "base64")); } catch {}
    throw error;
  } finally {
    clearTimeout(watchdog); cdp?.close(); if (!exited) child.kill(); await Promise.race([exit, pause(5000)]);
    await fs.writeFile(path.join(artifacts, "toast.log"), log);
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir())); assert.ok(path.basename(profile).startsWith("qiye-toast-ui-")); assert.equal((await fs.lstat(profile)).isSymbolicLink(), false);
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
