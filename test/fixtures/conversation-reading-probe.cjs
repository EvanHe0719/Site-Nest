const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { app } = require("electron");

const profile = process.env.QIYE_TEST_USER_DATA;
assert.ok(profile && path.basename(profile).startsWith("qiye-conversation-reading-"), "An isolated reading test profile is required");
if (process.platform === "win32") {
  const disabled = new Set(app.commandLine.getSwitchValue("disable-features").split(",").filter(Boolean));
  disabled.add("CalculateNativeWinOcclusion");
  app.commandLine.appendSwitch("disable-features", [...disabled].join(","));
}
const phase = process.env.QIYE_READING_PHASE || "seed";
const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
fs.mkdirSync(artifacts, { recursive: true });
const drafts = {
  personalA: "个人甲草稿\n保留空行与中文。", personalB: "个人乙：尚未发送",
  work: "工作空间的独立草稿", research: "研究空间首次提问草稿",
};
const identities = { personalA: "reading-personal-a", personalB: "reading-personal-b", work: "reading-work" };
const finalPersonalDraft = "重启后继续写的个人草稿";
const finalResearchDraft = "研究新主题中的后续草稿";
const frame = text => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`;
const calls = [];
let response;
const server = http.createServer(async (req, res) => {
  if (req.method !== "POST") { res.writeHead(404); res.end(); return; }
  let body = ""; for await (const chunk of req) body += chunk;
  const input = JSON.parse(body); assert.equal(input.stream, true); calls.push(input); response = res;
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.write(frame(`开始回答：${input.messages.at(-1).content}\n\n`));
});
const append = text => { assert.ok(response && !response.destroyed); response.write(frame(text)); };
const complete = () => {
  assert.ok(response && !response.destroyed);
  response.end(frame("\n\n这一轮已经回答完成。") + 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
};
const fail = () => { assert.ok(response && !response.destroyed); response.end(); };
const stopServer = () => { server.closeAllConnections(); server.close(); };
let started = false;
app.on("browser-window-created", (_event, win) => {
  if (started) return; started = true;
  win.webContents.once("did-finish-load", async () => {
    const execute = async script => {
      try { return await win.webContents.executeJavaScript(script); }
      catch (error) { throw new Error(`${script.slice(0, 140)}: ${error.message}`); }
    };
    const wait = async (predicate, label = predicate) => {
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        if (await (typeof predicate === "function" ? predicate() : execute(predicate))) return;
        await new Promise(resolve => setTimeout(resolve, 35));
      }
      throw new Error(`Timed out: ${label}; status=${await execute("document.getElementById('conversationStatus').textContent")}`);
    };
    const settle = () => execute("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    const capture = async name => { await settle(); fs.writeFileSync(path.join(artifacts, `${name}.png`), (await win.webContents.capturePage()).toPNG()); };
    const click = selector => execute(`document.querySelector(${JSON.stringify(selector)}).click();true`);
    const type = text => execute(`document.getElementById('conversationInput').value=${JSON.stringify(text)};document.getElementById('conversationInput').dispatchEvent(new Event('input',{bubbles:true}));true`);
    const input = () => execute("document.getElementById('conversationInput').value");
    const detail = (workspaceId, id) => execute(`window.siteNest.conversations(${JSON.stringify({ action: "detail", workspaceId, ...(id ? { id } : {}) })})`);
    const draft = (workspaceId, id) => execute(`window.siteNest.conversations(${JSON.stringify({ action: "draft-get", workspaceId, ...(id ? { id } : {}) })})`);
    const savedDraft = (workspaceId, id, text) => wait(async () => (await draft(workspaceId, id)).text === text, `Persisted ${workspaceId}/${id || "new"} draft`);
    const select = async (workspaceId, id) => {
      await execute(`window.QiyeLibrary.activate('conversations',${JSON.stringify({ workspaceId, ...(id ? { id } : {}), force: true })}).then(()=>true)`);
      await wait(`document.getElementById('conversationWorkspace').value===${JSON.stringify(workspaceId)}`, "Selected workspace");
    };
    const ask = async question => {
      const count = calls.length;
      await type(question); await execute("document.getElementById('conversationForm').requestSubmit();true");
      await wait(() => calls.length === count + 1, "AI request accepted");
      await wait(`document.getElementById('streamingConversationAnswer')?.textContent.includes(${JSON.stringify("开始回答：" + question)})`, "Streaming answer visible");
    };
    const scrolling = () => execute("(()=>{const list=document.getElementById('conversationMessages');return {top:list.scrollTop,height:list.scrollHeight,client:list.clientHeight,gap:list.scrollHeight-list.clientHeight-list.scrollTop};})()");
    const latestVisible = () => execute("(()=>{const button=document.getElementById('conversationJumpLatest');return Boolean(button&&!button.hidden&&button.getClientRects().length);})()");
    const followLatest = () => wait(async () => (await scrolling()).gap <= 8, "Latest messages followed");
    const readEarlier = async top => {
      await execute(`(()=>{const list=document.getElementById('conversationMessages');list.scrollTop=${top};list.dispatchEvent(new Event('scroll'));return true;})()`);
      await wait(latestVisible, "Return-to-latest control appears away from the bottom");
      await settle();
      const position = await scrolling(); assert.ok(position.gap > 200, "The test is reading older messages");
      return position.top;
    };
    const keptReading = async (top, label) => {
      await settle(); const position = await scrolling();
      assert.ok(Math.abs(position.top - top) <= 3, `${label}: earlier reading stays at ${top}, got ${JSON.stringify(position)}`);
      assert.ok(position.gap > 200, `${label}: must not silently follow the latest message`);
      assert.equal(await latestVisible(), true, `${label}: the explicit jump control stays available`);
    };
    const retry = async () => {
      const count = calls.length;
      await click("[data-retry-message-id]"); await wait(() => calls.length === count + 1, "Retry sends one request");
      await wait("Boolean(document.getElementById('streamingConversationAnswer')?.textContent.includes('开始回答：'))", "Retry streams");
    };
    const expectRestored = async (workspaceId, id, text) => {
      await select(workspaceId, id); await wait(async () => (await input()) === text, `${workspaceId}/${id || "new"} draft restored`);
      assert.equal((await draft(workspaceId, id)).text, text);
    };
    const close = () => { console.log(`CONVERSATION_READING_${phase.toUpperCase()}_OK`); stopServer(); app.quit(); };
    try {
      await execute("appInitialization.then(()=>true)"); win.setSize(1320, 880); win.show();
      await execute("navigateTo('conversations');true");
      if (phase === "seed") {
        await execute("window.siteNest.updateUiSettings({companion:{enabled:true,memory:{enabled:true,autoCapture:false}}})");
        await select("personal", identities.personalA); await type(drafts.personalA);
        // Switch immediately, before a debounce could save: changing topic must
        // flush or retain the previous topic's input without moving it elsewhere.
        await select("personal", identities.personalB); assert.equal(await input(), ""); await type(drafts.personalB);
        await expectRestored("personal", identities.personalA, drafts.personalA);
        await select("work", identities.work); assert.equal(await input(), ""); await type(drafts.work);
        await select("research"); assert.equal(await input(), ""); await type(drafts.research);
        await savedDraft("personal", identities.personalA, drafts.personalA);
        await savedDraft("personal", identities.personalB, drafts.personalB);
        await savedDraft("work", identities.work, drafts.work);
        await savedDraft("research", undefined, drafts.research);
        assert.equal((await detail("personal", identities.personalA)).messages.length, 6);
        for (const [workspaceId, id] of [["personal", identities.personalB], ["work", identities.work], ["research", undefined]]) assert.equal((await detail(workspaceId, id)).messages.length, 0);
        assert.equal(calls.length, 0, "Saving drafts never invokes AI or sends a message");
        await capture("reading-drafts-seeded"); close(); return;
      }
      if (phase === "verify") {
        const expected = JSON.parse(fs.readFileSync(path.join(profile, "reading-expectation.json"), "utf8"));
        await expectRestored("personal", identities.personalA, finalPersonalDraft);
        await expectRestored("personal", identities.personalB, drafts.personalB);
        await expectRestored("work", identities.work, drafts.work);
        await expectRestored("research", expected.researchId, finalResearchDraft);
        assert.equal((await draft("research")).text, "", "The unassigned-space draft was moved into its new conversation");
        const personal = await detail("personal", identities.personalA);
        assert.equal(personal.messages.length, expected.personalMessageCount);
        for (const text of [finalPersonalDraft, drafts.personalB, drafts.work, finalResearchDraft]) assert.equal(personal.messages.some(message => message.content === text), false);
        const research = await detail("research", expected.researchId);
        assert.equal(research.messages.length, 2); assert.equal(research.messages[0].content, drafts.research);
        assert.equal(research.messages.some(message => message.content === finalResearchDraft), false);
        assert.equal(calls.length, 0, "Reopening drafts never resends an old question");
        await capture("reading-drafts-reopened");
        await execute(`window.siteNest.configureTranslation({apiKey:'isolated-test-only',baseUrl:'http://127.0.0.1:${server.address().port}',model:'test-stream'})`);
        await select("personal", identities.personalA);
        await ask("清除记忆时尚未完成的问题");
        await type("清除时新输入但未发送的草稿");
        await savedDraft("personal", identities.personalA, "清除时新输入但未发送的草稿");
        const inFlight = await execute(`({requestId:document.getElementById('streamingConversationAnswer').dataset.messageId.replace(/:assistant$/,''),conversationId:${JSON.stringify(identities.personalA)},workspaceId:'personal',text:'清除之后迟到的回答不应出现'})`);
        const obsoleteDraft = await draft("personal", identities.personalA);
        const spaceDrafts = [];
        for (const workspaceId of ["personal", "work", "research"]) {
          const before = await draft(workspaceId);
          const saved = await execute(`window.siteNest.conversations(${JSON.stringify({ action: "draft-set", workspaceId, text: workspaceId + "待清除的未建主题草稿", expectedRevision: before.revision })})`);
          assert.equal(saved.applied, true); spaceDrafts.push({ workspaceId, ...saved });
        }
        assert.ok((await execute("window.siteNest.getCompanionMemory()")).localDraftCount > 0,
          "Memory settings include locally saved drafts in their clearable count");
        assert.equal(await execute("dom.clearCompanionMemory.disabled"), false,
          "The existing memory settings expose the confirmed clear action");
        // This invokes the confirmed clear action only in the temporary test
        // profile. It never clicks or mutates the user's running application.
        assert.equal((await execute("window.siteNest.clearCompanionMemory()")).ok, true);
        await wait("document.getElementById('conversationInput').value===''&&document.getElementById('stopConversation').hidden", "Clear removes cached and pending draft input");
        for (const old of spaceDrafts) {
          const cleared = await draft(old.workspaceId); assert.equal(cleared.text, ""); assert.ok(cleared.revision > old.revision);
          const lateSave = await execute(`window.siteNest.conversations(${JSON.stringify({ action: "draft-set", workspaceId: old.workspaceId, text: old.text, expectedRevision: old.revision })})`);
          assert.equal(lateSave.applied, false, "An old unassigned-draft write cannot resurrect cleared text"); assert.equal(lateSave.text, "");
          assert.equal((await execute(`window.siteNest.conversations(${JSON.stringify({ action: "list", workspaceId: old.workspaceId, archived: "all" })})`)).total, 0);
        }
        assert.equal(await execute(`window.siteNest.conversations(${JSON.stringify({ action: "draft-set", workspaceId: "personal", id: identities.personalA, text: obsoleteDraft.text, expectedRevision: obsoleteDraft.revision })}).then(()=>false,()=>true)`), true,
          "A removed conversation rejects any late draft write");
        // Deliver a deliberately late main-to-renderer progress event for the
        // cancelled request, after clear has completed; no real AI is contacted.
        win.webContents.send("companion:chat-progress", inFlight);
        await new Promise(resolve => setTimeout(resolve, 180)); await settle();
        assert.equal(await input(), "");
        assert.equal(await execute("document.querySelectorAll('#conversationMessages .library-message').length"), 0);
        assert.equal((await draft("personal")).text, "");
        await capture("reading-drafts-cleared"); close(); return;
      }
      await expectRestored("personal", identities.personalA, drafts.personalA);
      await expectRestored("personal", identities.personalB, drafts.personalB);
      await expectRestored("work", identities.work, drafts.work);
      await expectRestored("research", undefined, drafts.research);
      await execute(`(()=>{const box=document.getElementById('conversationInput');box.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));box.value='中文正在组词';box.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,inputType:'insertCompositionText',data:'词'}));box.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true,isComposing:true}));box.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'中文正在组词'}));box.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
      await savedDraft("research", undefined, "中文正在组词");
      assert.equal(calls.length, 0, "An IME composition Enter must not submit the form");
      assert.equal((await detail("research")).messages.length, 0);
      await type(drafts.research); await savedDraft("research", undefined, drafts.research);
      await execute(`window.siteNest.configureTranslation({apiKey:'isolated-test-only',baseUrl:'http://127.0.0.1:${server.address().port}',model:'test-stream'})`);
      await select("personal", identities.personalA);
      await readEarlier(130);
      await ask("首轮阅读问题"); await followLatest();
      assert.equal(await input(), "", "Submitting clears the visible composer");
      await savedDraft("personal", identities.personalA, "首轮阅读问题");
      // Re-entering exactly the submitted text is still a new edit, even though
      // its value equals the durable draft retained while the request is pending.
      const nextDraft = "首轮阅读问题";
      await type(nextDraft); await savedDraft("personal", identities.personalA, nextDraft);
      let top = await readEarlier(140);
      append("向下增加的片段。\n\n".repeat(18) + "分段标记甲");
      await wait("document.getElementById('streamingConversationAnswer')?.textContent.includes('分段标记甲')", "New stream content arrived");
      await keptReading(top, "Streaming append");
      complete(); await wait("document.getElementById('conversationStatus').textContent==='回答完成'", "First completion");
      await keptReading(top, "Completion"); assert.equal(await input(), nextDraft);
      await savedDraft("personal", identities.personalA, nextDraft);
      assert.equal((await detail("personal", identities.personalA)).messages.filter(message => message.role === "user" && message.content === nextDraft).length, 1,
        "The repeated but unsent draft is preserved without adding a second question");
      await capture("reading-older-message-complete");
      await click("#conversationJumpLatest"); await followLatest();
      await wait(async () => !await latestVisible(), "Jump button hides at the latest answer");
      await readEarlier(150);
      await ask("失败和重试阅读问题"); await followLatest();
      const failureDraft = "失败期间已经写好的新草稿";
      await type(failureDraft); top = await readEarlier(220);
      fail(); await wait("document.getElementById('stopConversation').hidden&&Boolean(document.querySelector('[data-retry-message-id]'))", "Incomplete stream fails and offers retry");
      await keptReading(top, "Failure"); assert.equal(await input(), failureDraft);
      await savedDraft("personal", identities.personalA, failureDraft);
      await retry(); await keptReading(top, "Retry begins");
      append("重试中的更多文字。\n\n".repeat(12) + "重试标记乙");
      await wait("document.getElementById('streamingConversationAnswer')?.textContent.includes('重试标记乙')", "Retried answer grows");
      await keptReading(top, "Retry streaming");
      await click("#stopConversation");
      await wait("document.getElementById('stopConversation').hidden&&Boolean(document.querySelector('[data-retry-message-id]'))", "Stop remains retryable");
      await keptReading(top, "Stop"); assert.equal(await input(), failureDraft);
      await retry(); await keptReading(top, "Stopped answer retry");
      complete(); await wait("document.getElementById('conversationStatus').textContent==='回答完成'", "Retried answer completed");
      await keptReading(top, "Retry completion"); assert.equal(await input(), failureDraft);
      let personal = await detail("personal", identities.personalA);
      assert.equal(personal.messages.filter(message => message.content === "失败和重试阅读问题").length, 1, "Retries never duplicate a question");
      await ask("没有新输入时恢复这个问题"); top = await readEarlier(180);
      fail(); await wait(async () => (await input()) === "没有新输入时恢复这个问题", "Failed send restores the untouched submitted draft");
      await keptReading(top, "Failure with restored question");
      await savedDraft("personal", identities.personalA, "没有新输入时恢复这个问题");
      await ask("主动清空后不要恢复的问题");
      await type("这段输入随后主动清空"); await type(""); top = await readEarlier(160);
      fail(); await wait("document.getElementById('stopConversation').hidden&&Boolean(document.querySelector('[data-retry-message-id]'))", "Cleared draft request fails");
      await keptReading(top, "Failure after intentional clear"); assert.equal(await input(), "", "An intentional clear must not resurrect the previous question");
      await savedDraft("personal", identities.personalA, "");
      await type(finalPersonalDraft); await savedDraft("personal", identities.personalA, finalPersonalDraft);
      win.setSize(1060, 780); await wait("innerWidth===1060", "Narrow window");
      await execute("document.getElementById('sidebarResizeHandle').dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));true");
      await wait("Math.round(document.getElementById('appSidebar').getBoundingClientRect().width)===420", "Wide sidebar");
      await readEarlier(170);
      const layout = await execute("(()=>{const button=document.getElementById('conversationJumpLatest').getBoundingClientRect();const input=document.getElementById('conversationInput').getBoundingClientRect();return {right:button.right,bottom:button.bottom,inputTop:input.top,viewport:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth};})()");
      assert.equal(layout.overflow, false, JSON.stringify(layout)); assert.ok(layout.right <= layout.viewport + 1, JSON.stringify(layout));
      assert.ok(layout.bottom <= layout.inputTop + 1, "Return-to-latest must not cover the composer: " + JSON.stringify(layout));
      await capture("reading-jump-latest-narrow");
      await click("#conversationJumpLatest"); await followLatest();
      assert.equal(await input(), finalPersonalDraft);
      await expectRestored("research", undefined, drafts.research);
      await ask(drafts.research);
      const research = await detail("research"); assert.ok(research.thread?.id);
      await savedDraft("research", undefined, "");
      await type(finalResearchDraft); await savedDraft("research", research.thread.id, finalResearchDraft);
      complete(); await wait("document.getElementById('conversationStatus').textContent==='回答完成'", "New workspace conversation completes");
      assert.equal(await input(), finalResearchDraft);
      assert.equal((await execute("window.siteNest.conversations({action:'list',workspaceId:'research'})")).total, 1, "First send creates one topic and migrates its draft exactly once");
      personal = await detail("personal", identities.personalA);
      fs.writeFileSync(path.join(profile, "reading-expectation.json"), JSON.stringify({ researchId: research.thread.id, personalMessageCount: personal.messages.length }));
      console.log("READING_BEHAVIOR " + JSON.stringify({ requests: calls.length, drafts: "SQLite local-only", nativeClipboardTouched: false, composition: "DOM composition events", streamStopRetryPosition: true }));
      close();
    } catch (error) {
      await capture(`reading-${phase}-failure`).catch(() => {});
      console.error(error); stopServer(); app.exit(1);
    }
  });
});
server.listen(0, "127.0.0.1", () => require("../../electron/main.cjs"));
