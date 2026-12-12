const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { connectCdp } = require("./site-library-bulk-probe.cjs");

const projectRoot = path.resolve(__dirname, "../..");
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const literal = value => JSON.stringify(value);
const targetId = "management-target";
const draftText = "待恢复的本机草稿\n这段尚未发送，不进入导出。";

async function runConversationManagementProbe({ profile, phase, baseUrl }) {
  const resolvedProfile = path.resolve(profile);
  assert.equal(path.dirname(resolvedProfile), path.resolve(os.tmpdir()));
  assert.ok(path.basename(resolvedProfile).startsWith("qiye-conversation-management-"));
  assert.equal((await fs.lstat(resolvedProfile)).isSymbolicLink(), false);
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  const exportDirectory = path.join(resolvedProfile, "exports"); await fs.mkdir(exportDirectory, { recursive: true });
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const args = process.env.QIYE_TEST_PACKAGED_EXE ? [] : [projectRoot];
  args.push("--disable-features=CalculateNativeWinOcclusion", "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--inspect=127.0.0.1:0");
  const env = { ...process.env, QIYE_TEST_USER_DATA: resolvedProfile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
    QIYE_CAPTURE_WIDTH: phase === "exercise" ? "1480" : "1060", QIYE_CAPTURE_HEIGHT: phase === "exercise" ? "920" : "780" };
  for (const key of ["ELECTRON_RUN_AS_NODE", "QIYE_CAPTURE_PATH", "QIYE_CAPTURE_ROUTE", "NODE_OPTIONS"]) delete env[key];
  const child = spawn(executable, args, { cwd: projectRoot, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "", exited = false, spawnError, cdp, inspector, completed = false;
  child.stdout.on("data", value => { stdout += value; }); child.stderr.on("data", value => { stderr += value; });
  const exit = new Promise(resolve => {
    child.once("error", error => { spawnError = error; exited = true; resolve(null); });
    child.once("exit", code => { exited = true; resolve(code); });
  });
  const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile; await fs.mkdir(artifacts, { recursive: true });
  const watchdog = setTimeout(() => { if (!exited) child.kill(); }, 75000);
  try {
    let target, inspectorURL;
    const deadline = Date.now() + 18000;
    while (Date.now() < deadline) {
      if (spawnError) throw spawnError;
      assert.equal(exited, false, stderr);
      const browserURL = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      inspectorURL = stderr.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (browserURL && inspectorURL) {
        assert.equal(new URL(browserURL).hostname, "127.0.0.1"); assert.equal(new URL(inspectorURL).hostname, "127.0.0.1");
        try {
          const targets = await (await fetch(`http://127.0.0.1:${new URL(browserURL).port}/json/list`, { signal: AbortSignal.timeout(1000) })).json();
          target = targets.find(item => item.type === "page" && /renderer[\\/]index\.html(?:$|[?#])/.test(item.url));
          if (target) break;
        } catch { /* Wait for only this isolated app's endpoints. */ }
      }
      await pause(50);
    }
    assert.ok(target?.webSocketDebuggerUrl && inspectorURL, stderr);
    cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(inspectorURL);
    const evaluateWith = async (connection, expression) => {
      const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description || "Conversation management expression failed");
      return result.result?.value;
    };
    const evaluate = expression => evaluateWith(cdp, expression), inspect = expression => evaluateWith(inspector, expression);
    const wait = async (expression, label = expression, main = false) => {
      const until = Date.now() + 10000;
      while (Date.now() < until) { if (await (main ? inspect(expression) : evaluate(expression))) return; await pause(35); }
      throw new Error(`Conversation management wait timed out: ${label}`);
    };
    const settle = () => evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    const click = async selector => {
      const rect = await evaluate(`(()=>{const node=document.querySelector(${literal(selector)});if(!node||node.disabled)return null;node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=node.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};})()`);
      assert.ok(rect?.w && rect?.h, `Visible enabled control: ${selector}`);
      const point = { x: rect.x, y: rect.y };
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", buttons: 1, clickCount: 1 });
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", buttons: 0, clickCount: 1 }); await settle();
    };
    const fill = async (selector, value, event = "input") => {
      await evaluate(`(()=>{const node=document.querySelector(${literal(selector)});node.value=${literal(value)};node.dispatchEvent(new Event(${literal(event)},{bubbles:true}));return true;})()`); await settle();
    };
    const capture = async name => {
      await wait("document.getElementById('toastStack').children.length===0", "transient notices finish");
      await settle(); const image = await cdp.call("Page.captureScreenshot", { format: "png" });
      await fs.writeFile(path.join(artifacts, `conversation-management-${phase}-${name}.png`), Buffer.from(image.data, "base64"));
    };
    const detail = (id = targetId, workspaceId = "personal") => evaluate(`window.siteNest.conversations(${literal({ action: "detail", workspaceId, id })})`);
    const draft = () => evaluate(`window.siteNest.conversations(${literal({ action: "draft-get", workspaceId: "personal", id: targetId })})`);
    const listIds = () => evaluate("[...document.querySelectorAll('#conversationList [data-conversation-id]')].map(node=>node.dataset.conversationId)");
    const select = async id => {
      await wait("!document.getElementById('conversationTrash').disabled", "topic management is ready for selection");
      await click(`#conversationList [data-conversation-id="${id}"]`);
      await wait(`document.querySelector('#conversationList [data-conversation-id="${id}"]')?.getAttribute('aria-pressed')==='true'&&!document.getElementById('conversationDraftStatus').textContent.includes('正在读取')`, "selected topic and its draft load");
    };
    const checked = async (selector, value) => {
      if (await evaluate(`document.querySelector(${literal(selector)}).checked`) !== value) await click(selector);
    };
    const more = async action => {
      await wait("!document.getElementById('conversationMoreActions').disabled", "topic actions are available");
      if (await evaluate("document.getElementById('conversationActionMenu').hidden")) await click("#conversationMoreActions");
      await click(`#${action}`);
    };
    await wait("typeof appInitialization!=='undefined'"); await evaluate("appInitialization.then(()=>true)"); await cdp.call("Page.bringToFront"); await cdp.call("Page.enable");
    const identity = await inspect("(()=>{const e=process.mainModule.require('electron');return {version:e.app.getVersion(),profile:e.app.getPath('userData'),exe:process.execPath};})()");
    assert.equal(path.resolve(identity.profile), resolvedProfile); assert.equal(identity.version, require("../../package.json").version);
    if (process.env.QIYE_TEST_PACKAGED_EXE) assert.equal(path.resolve(identity.exe), path.resolve(process.env.QIYE_TEST_PACKAGED_EXE));
    // Stub only the operating-system file picker in this validated temporary
    // process. The real production export handler still validates and writes.
    await inspect(`(()=>{const e=process.mainModule.require('electron');if(e.app.getPath('userData')!==${literal(resolvedProfile)})throw Error('Profile mismatch');const fixture={original:e.dialog.showSaveDialog,answers:[],calls:[]};globalThis.__conversationManagementDialogFixture=fixture;e.dialog.showSaveDialog=async(...args)=>{const options=args.at(-1);fixture.calls.push({defaultPath:options.defaultPath,filters:options.filters});if(!fixture.answers.length)throw Error('Unexpected fixture save dialog');return fixture.answers.shift();};return true;})()`);
    const answers = [], dialogs = [], dialogErrors = [];
    cdp.on("Page.javascriptDialogOpening", dialog => {
      dialogs.push(dialog.message);
      void cdp.call("Page.handleJavaScriptDialog", { accept: answers.length ? answers.shift() : false }).catch(error => dialogErrors.push(error.message));
    });
    const exportTopic = async (format, cancelled = false) => {
      const extension = format === "markdown" ? "md" : "txt";
      const filename = path.join(exportDirectory, cancelled ? `cancelled.${extension}` : `selected-topic.${extension}`);
      assert.equal(path.dirname(filename), exportDirectory);
      const prior = await inspect("globalThis.__conversationManagementDialogFixture.calls.length");
      await inspect(`globalThis.__conversationManagementDialogFixture.answers.push(${literal(cancelled ? { canceled: true } : { canceled: false, filePath: filename })});true`);
      await more(format === "markdown" ? "exportConversationMarkdown" : "exportConversationText");
      await wait(`globalThis.__conversationManagementDialogFixture.calls.length===${prior + 1}`, "real export asks the system save picker", true);
      await wait("!document.getElementById('conversationMoreActions').disabled", "export action completes");
      const call = await inspect("globalThis.__conversationManagementDialogFixture.calls.at(-1)");
      assert.ok(call.filters.some(filter => filter.extensions.includes(extension)), `${format} has the correct system dialog file filter`);
      if (cancelled) await assert.rejects(fs.stat(filename), { code: "ENOENT" });
      else {
        const until = Date.now() + 5000;
        while (Date.now() < until) { try { if ((await fs.stat(filename)).size > 0) break; } catch {} await pause(25); }
        const body = await fs.readFile(filename, "utf8");
        assert.match(body, /只属于本主题的问题内容/); assert.match(body, /唯一回答正文/);
        assert.doesNotMatch(body, /PRIVATE_SENTINEL|待恢复的本机草稿/);
      }
    };
    await click('#appSidebar [data-route="conversations"]');
    await wait("Boolean(document.getElementById('conversationTrash'))&&document.querySelectorAll('#conversationList [data-conversation-id]').length>0", "conversation list is ready");
    if (phase === "exercise") {
      assert.equal((await listIds())[0], "management-other");
      assert.equal((await listIds()).includes("management-trash"), false); assert.equal((await listIds()).includes("management-archive"), false);
      await select(targetId); await fill("#conversationInput", draftText);
      await wait(`window.siteNest.conversations({action:'draft-get',workspaceId:'personal',id:'${targetId}'}).then(value=>value.text===${literal(draftText)})`, "local draft is durable before management");
      await click("#pinConversation"); await wait(`document.querySelector('#conversationList [data-conversation-id]')?.dataset.conversationId==='${targetId}'`, "pin moves an older topic to the top");
      assert.equal((await detail()).thread.pinned, true); await capture("wide-pinned");
      answers.push(false); await more("deleteConversation");
      assert.equal((await detail()).thread.deletedAt, null); assert.equal((await draft()).text, draftText);
      assert.equal(await evaluate("document.getElementById('conversationInput').value"), draftText);
      assert.match(dialogs.at(-1), /管理验收唯一主题/);
      await click("#conversationMoreActions"); await capture("wide-action-menu");
      await exportTopic("markdown", true); assert.deepEqual(await fs.readdir(exportDirectory), [], "Cancelling the picker writes no export artifact");
      await exportTopic("markdown");

      await checked("#conversationArchived", true); await wait("Boolean(document.querySelector('[data-conversation-id=\"management-archive\"]'))", "archive filter loads");
      assert.deepEqual(await listIds(), ["management-archive"]); await select("management-archive");
      await more("archiveConversation"); await wait("!document.getElementById('conversationArchived').checked", "restore from archive returns to active topics");
      assert.equal((await detail("management-archive")).thread.archived, false);
      await more("archiveConversation"); await wait("document.getElementById('conversationArchived').checked", "archive action stays distinct from deletion");
      assert.equal((await detail("management-archive")).thread.archived, true);
      await checked("#conversationArchived", false); await wait("Boolean(document.querySelector('[data-conversation-id=\"management-stream\"]'))");
      await select("management-stream");
      await evaluate(`window.siteNest.configureTranslation({apiKey:'isolated-test-only',baseUrl:${literal(baseUrl)},model:'test-stream'})`);
      await fill("#conversationInput", "生成期间禁止删除的隔离问题"); await click("#sendConversation");
      await wait("document.getElementById('streamingConversationAnswer')?.textContent.includes('隔离回答正在生成')", "controlled local answer is streaming");
      assert.equal(await evaluate("document.getElementById('deleteConversation').disabled"), true, "UI cannot delete while generating");
      const busyThread = (await detail("management-stream")).thread;
      const blocked = await evaluate(`window.siteNest.conversations(${literal({ action: "delete", workspaceId: "personal", id: busyThread.id, expectedUpdatedAt: busyThread.updatedAt })}).then(()=>({rejected:false}),error=>({rejected:true,message:error.message}))`);
      assert.equal(blocked.rejected, true); assert.match(blocked.message, /停止|生成|回答/);
      assert.equal((await detail("management-stream")).thread.deletedAt, null); await capture("wide-generation-protected");
      await click("#stopConversation"); await wait("document.getElementById('stopConversation').hidden", "actual stop releases the generation lock");
      await select(targetId); assert.equal(await evaluate("document.getElementById('conversationInput').value"), draftText);
      answers.push(true); await more("deleteConversation");
      await wait(`!document.querySelector('#conversationList [data-conversation-id="${targetId}"]')`, "deleted topic leaves the active list");
      assert.ok((await detail()).thread.deletedAt); assert.equal((await draft()).text, draftText);
      assert.equal(await evaluate("document.querySelectorAll('#conversationMessages .library-message').length"), 0, "Deleting the selected topic clears its detail without creating a new draft");
      await fill("#conversationSearch", "管理验收唯一主题"); await wait("document.querySelectorAll('#conversationList [data-conversation-id]').length===0", "normal search excludes recycle bin");
      assert.equal((await evaluate("window.siteNest.searchLibrary('管理验收唯一主题')")).conversations.length, 0, "Unified search excludes recycled messages and titles");
      await click("#globalSearchTrigger"); await fill("#globalSearchInput", "管理验收唯一主题");
      await wait("globalSearchItems.some(item=>item.id==='internet-search')&&document.getElementById('globalSearchResults').textContent.includes('管理验收唯一主题')", "unified search finishes without opening a website");
      assert.equal(await evaluate("globalSearchItems.some(item=>item.group==='AI 对话')"), false);
      await cdp.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await cdp.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await fill("#conversationSearch", ""); await checked("#conversationTrash", true);
      await wait(`Boolean(document.querySelector('#conversationList [data-conversation-id="${targetId}"]'))`, "recycle bin exposes the deleted topic");
      assert.deepEqual((await listIds()).sort(), [targetId, "management-trash"].sort());
      assert.equal(await evaluate("document.getElementById('conversationArchived').disabled"), true);
      await select(targetId); assert.equal(await evaluate("document.getElementById('conversationInput').disabled"), true);
      assert.equal((await detail()).readOnly, true); await capture("wide-recycle-bin");
    } else if (phase === "restore") {
      await checked("#conversationTrash", true); await wait(`Boolean(document.querySelector('#conversationList [data-conversation-id="${targetId}"]'))`); await select(targetId);
      assert.ok((await detail()).thread.deletedAt); assert.equal((await detail()).thread.pinned, true); assert.equal((await draft()).text, draftText);
      assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
      await capture("narrow-recycled-draft"); await click("#conversationMoreActions"); await capture("narrow-trash-export-menu"); await exportTopic("text");
      await click("#restoreConversation");
      await wait("!document.getElementById('conversationTrash').checked&&!document.getElementById('conversationInput').disabled", "restore returns to the active composer");
      assert.equal(await evaluate("document.getElementById('conversationInput').value"), draftText);
      assert.equal((await listIds())[0], targetId); await capture("narrow-restored-pinned");
      await fill("#conversationWorkspace", "work", "change"); await wait("Boolean(document.querySelector('[data-conversation-id=\"management-work\"]'))");
      assert.deepEqual(await listIds(), ["management-work"]);
      await fill("#conversationWorkspace", "personal", "change"); await wait(`Boolean(document.querySelector('#conversationList [data-conversation-id="${targetId}"]'))`); await select(targetId);
      assert.equal(await evaluate("document.getElementById('conversationInput').value"), draftText);
    } else {
      assert.equal((await listIds())[0], targetId); await select(targetId);
      assert.equal(await evaluate("document.getElementById('conversationInput').value"), draftText);
      assert.equal((await detail()).thread.deletedAt, null);
      await capture("narrow-reopened-restoration");
      await evaluate("window.siteNest.updateUiSettings({companion:{memory:{enabled:false}}})");
      await wait("document.getElementById('exportConversationMarkdown').disabled", "history disabled blocks export");
      await select(targetId);
      const hiddenHistory = await detail();
      assert.equal(hiddenHistory.memoryEnabled, false);
      const blockedExport = await evaluate(`window.siteNest.exportConversation(${literal({id:targetId,workspaceId:'personal',expectedUpdatedAt:hiddenHistory.thread.updatedAt,format:'markdown'})}).then(()=>false,()=>true)`);
      assert.equal(blockedExport, true, "main process rejects export while history is disabled");
      await evaluate(`window.siteNest.conversations(${literal({action:'delete',id:targetId,workspaceId:'personal',expectedUpdatedAt:hiddenHistory.thread.updatedAt})})`);
      await wait("document.getElementById('conversationTrash').checked&&document.getElementById('conversationInput').disabled", "external metadata notification makes history-disabled topic read-only");
      assert.equal((await draft()).text, draftText);
      await capture("narrow-history-off-recycled");
      const recycled = await detail();
      await evaluate(`window.siteNest.conversations(${literal({action:'restore',id:targetId,workspaceId:'personal',expectedUpdatedAt:recycled.thread.updatedAt})})`);
      await wait("!document.getElementById('conversationTrash').checked&&!document.getElementById('conversationInput').disabled", "history-disabled restore notification reenables composer");
      await evaluate("window.siteNest.updateUiSettings({companion:{memory:{enabled:true}}})");
      await wait("!document.getElementById('exportConversationMarkdown').disabled", "saved history is available again");
      await select(targetId);
      assert.equal((await detail()).messages.length, 2);
      assert.equal(await evaluate("document.getElementById('conversationInput').value"), draftText);
    }
    assert.equal(answers.length, 0); assert.deepEqual(dialogErrors, []);
    assert.equal(await inspect("globalThis.__conversationManagementDialogFixture.answers.length"), 0);
    const result = { ...(await detail()), draft: await draft(), version: identity.version, phase, packaged: Boolean(process.env.QIYE_TEST_PACKAGED_EXE), confirmationCount: dialogs.length };
    await fs.writeFile(path.join(artifacts, `conversation-management-${phase}.json`), JSON.stringify(result, null, 2));
    completed = true; return result;
  } catch (error) {
    if (cdp) try { const image = await cdp.call("Page.captureScreenshot", { format: "png" }); await fs.writeFile(path.join(artifacts, `conversation-management-${phase}-failure.png`), Buffer.from(image.data, "base64")); } catch { /* Preserve the actual failure. */ }
    throw error;
  } finally {
    clearTimeout(watchdog);
    if (inspector && !exited) try { await inspector.call("Runtime.evaluate", { expression: "(()=>{const fixture=globalThis.__conversationManagementDialogFixture;if(fixture)process.mainModule.require('electron').dialog.showSaveDialog=fixture.original;return true;})()", awaitPromise: true, returnByValue: true }); } catch { /* App may already be closed. */ }
    if (completed && inspector && !exited) try { await inspector.call("Runtime.evaluate", { expression: "setImmediate(()=>process.mainModule.require('electron').app.quit());true", awaitPromise: true, returnByValue: true }); } catch { /* Normal exit may close the connection first. */ }
    inspector?.close(); cdp?.close();
    if (!exited) await Promise.race([exit, pause(4000)]);
    if (!exited) child.kill();
    await fs.writeFile(path.join(artifacts, `conversation-management-${phase}.log`), stdout + stderr);
    await Promise.race([exit, pause(5000).then(() => { throw new Error("Isolated conversation management process did not exit"); })]);
  }
}

module.exports = { runConversationManagementProbe };
