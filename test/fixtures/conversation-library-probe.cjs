const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { app, webContents } = require("electron");

assert.ok(process.env.QIYE_TEST_USER_DATA, "An isolated profile is required");
// The runner may cover this test window. Keep native child-view painting and
// trusted input available instead of letting Windows occlusion pause them.
if (process.platform === "win32") app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");
const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || process.env.QIYE_TEST_USER_DATA;
fs.mkdirSync(artifacts, { recursive: true });
const calls = [];
let lastResponse;
let failureSent = false;
const frame = text => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`;
const finish = () => {
  assert.ok(lastResponse && !lastResponse.destroyed);
  lastResponse.end(frame("，回答完成。") + 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
};
const server = http.createServer(async (req, res) => {
  if (req.method !== "POST") { res.setHeader("content-type", "text/html; charset=utf-8"); res.end("<!doctype html><title>隔离历史页面</title><h1>订单文档</h1>"); return; }
  let body = ""; for await (const chunk of req) body += chunk;
  const input = JSON.parse(body); calls.push(input);
  assert.equal(input.stream, true);
  lastResponse = res;
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.write(frame("已经开始生成"));
  if (input.messages.at(-1).content === "失败重试" && !failureSent) { failureSent = true; res.end(); }
});

let started = false;
app.on("browser-window-created", (_event, win) => {
  if (started) return; started = true;
  win.webContents.once("did-finish-load", async () => {
    const execute = async code => {
      try { return await win.webContents.executeJavaScript(code); }
      catch (error) { throw new Error(`Renderer probe failed at ${code.slice(0, 180)}: ${error.message}`); }
    };
    const wait = async (code, label) => {
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) { if (await execute(code)) return; await new Promise(resolve => setTimeout(resolve, 35)); }
      throw new Error(`Timed out: ${label}; status=${await execute("document.getElementById('conversationStatus').textContent")}`);
    };
    const click = id => execute(`document.getElementById(${JSON.stringify(id)}).click(); true`);
    const ask = question => execute(`document.getElementById('conversationInput').value=${JSON.stringify(question)}; document.getElementById('conversationForm').requestSubmit(); true`);
    const snapshot = name => win.webContents.capturePage().then(img => fs.writeFileSync(path.join(artifacts, name + ".png"), img.toPNG()));
    const assertMessagePresentation = async (question, answer) => {
      const messages = await execute(`['user', 'assistant'].map(role => {
        const bubble = [...document.querySelectorAll('.library-message--' + role)].at(-1);
        const style = getComputedStyle(bubble);
        return { speaker: bubble.getAttribute('aria-label'), visibleText: bubble.querySelector('.library-message-content').innerText,
          visibleRoleLabels: [...bubble.querySelectorAll('small')].filter(node => ['你', '小序'].includes(node.textContent.trim()) && node.getClientRects().length).length,
          background: style.backgroundColor, color: style.color, alignment: style.alignSelf };
      })`);
      assert.deepEqual(messages, [
        { speaker: '你', visibleText: question, visibleRoleLabels: 0, background: 'rgb(210, 227, 255)', color: 'rgb(23, 54, 93)', alignment: 'flex-end' },
        { speaker: '小序', visibleText: answer, visibleRoleLabels: 0, background: 'rgb(243, 246, 243)', color: 'rgb(37, 62, 50)', alignment: 'flex-start' },
      ], 'speaker names remain accessible while only message content occupies the bubbles');
    };
    try {
      await execute("appInitialization.then(() => true)");
      if (process.env.QIYE_CONVERSATION_REOPEN === "true") {
        const list = await execute("window.siteNest.conversations({action:'list',workspaceId:'personal'})");
        const thread = list.items.find(item => item.title === "订单主题");
        assert.ok(thread);
        const saved = await execute(`window.siteNest.conversations({action:'detail',workspaceId:'personal',id:${JSON.stringify(thread.id)}})`);
        assert.equal(saved.messages.length, 4); assert.equal(saved.thread.archived, false);
        assert.ok(saved.messages.filter(item => item.role === "assistant").every(item => item.status === "complete"));
        console.log("CONVERSATION_REOPEN_OK"); server.close(); app.exit(0); return;
      }
      win.setSize(1320, 880); win.show();
      const configured = await execute(`window.siteNest.configureTranslation({apiKey:'isolated-test-only', baseUrl:'http://127.0.0.1:${server.address().port}',model:'test-stream'})`);
      assert.equal(configured.settings.publicConfig.baseUrl, `http://127.0.0.1:${server.address().port}`);
      await execute("window.siteNest.updateUiSettings({companion:{enabled:true,memory:{enabled:true,autoCapture:false}}})");
      await execute("navigateTo('conversations'); true");
      await wait("document.querySelector('[data-conversation-id=\"legacy-personal\"]')", "legacy thread");
      assert.match(await execute("document.getElementById('conversationMessages').textContent"), /原有对话/);
      await click("newConversation");
      await wait("document.getElementById('conversationTitle').textContent === '新对话' && !document.getElementById('newConversation').disabled", "new thread");
      await ask("订单计划");
      await wait("document.getElementById('streamingConversationAnswer')?.textContent.includes('已经开始生成')", "stream visible before completion");
      assert.equal(await execute("document.getElementById('stopConversation').hidden"), false);
      await assertMessagePresentation("订单计划", "已经开始生成");
      await snapshot("conversation-streaming");
      await click("stopConversation");
      await wait("document.getElementById('stopConversation').hidden && document.querySelector('[data-retry-message-id]')", "cancel persists and offers retry");
      const stopped = await execute("window.siteNest.conversations({action:'detail',workspaceId:'personal'})");
      const personalId = stopped.thread.id;
      assert.equal(stopped.messages.length, 2);
      assert.equal(stopped.messages[1].status, "cancelled");
      assert.equal(stopped.messages[1].content, "已经开始生成");
      await execute("document.querySelector('[data-retry-message-id]').click(); true");
      await wait("document.getElementById('streamingConversationAnswer')?.textContent.includes('已经开始生成')", "retry streams");
      finish();
      await wait("document.getElementById('conversationStatus').textContent === '回答完成'", "retry completed");
      await assertMessagePresentation("订单计划", "已经开始生成，回答完成。");
      assert.equal((await execute("window.siteNest.conversations({action:'detail',workspaceId:'personal'})")).messages.length, 2);
      await click("conversationMoreActions"); await click("renameConversation");
      await execute("document.getElementById('conversationRenameInput').value='订单主题'; document.getElementById('conversationRenameForm').requestSubmit(); true");
      await wait("document.getElementById('conversationTitle').textContent === '订单主题'", "rename");
      await ask("失败重试");
      await wait("document.getElementById('stopConversation').hidden && document.querySelector('[data-retry-message-id]')", "incomplete stream failure");
      await execute("document.querySelector('[data-retry-message-id]').click(); true");
      await wait("document.getElementById('streamingConversationAnswer')?.textContent.includes('已经开始生成')", "failure retry streams");
      finish();
      await wait("document.getElementById('conversationStatus').textContent === '回答完成'", "failure retry completes");
      const completed = await execute("window.siteNest.conversations({action:'detail',workspaceId:'personal'})");
      assert.equal(completed.messages.length, 4);
      assert.equal(completed.messages.filter(item => item.content === '失败重试').length, 1);
      await click("conversationMoreActions"); await click("archiveConversation");
      await wait("document.getElementById('archiveConversation').textContent === '恢复对话'", "archive");
      assert.equal(await execute("document.getElementById('sendConversation').disabled"), true);
      await execute("document.getElementById('conversationWorkspace').value='research'; document.getElementById('conversationWorkspace').dispatchEvent(new Event('change')); true");
      await wait("document.getElementById('conversationMeta').textContent.startsWith('研究') && document.getElementById('conversationTitle').textContent === '选择或新建一段对话' && document.querySelectorAll('#conversationMessages .library-message').length === 0", "empty research space");
      await execute("document.getElementById('conversationInput').value='未发送的研究草稿'; document.getElementById('conversationInput').dispatchEvent(new Event('input')); true");
      await execute("document.getElementById('conversationWorkspace').value='work'; document.getElementById('conversationWorkspace').dispatchEvent(new Event('change')); true");
      await wait("document.getElementById('conversationMeta').textContent.startsWith('工作') && document.getElementById('conversationTitle').textContent === '选择或新建一段对话' && document.querySelectorAll('#conversationMessages .library-message').length === 0", "work space");
      assert.equal(await execute("document.getElementById('conversationInput').value"), "", "unsent drafts do not move across workspaces");
      await ask("工作独立问题");
      await wait("document.getElementById('streamingConversationAnswer')?.textContent.includes('已经开始生成')", "work stream");
      const workCall = calls.at(-1);
      assert.deepEqual(workCall.messages.filter(item => item.role === "user").map(item => item.content), ["工作独立问题"]);
      finish();
      await wait("document.getElementById('conversationStatus').textContent === '回答完成'", "work completed");
      await click("globalSearchTrigger");
      await execute("document.getElementById('globalSearchInput').value='订单'; document.getElementById('globalSearchInput').dispatchEvent(new Event('input')); true");
      await wait("document.getElementById('globalSearchResults').textContent.includes('AI 对话') && document.getElementById('globalSearchResults').textContent.includes('浏览历史')", "unified results");
      await snapshot("library-search");
      await execute("[...document.querySelectorAll('#globalSearchResults button')].find(b=>b.textContent.includes('订单主题')).click(); true");
      await wait("document.getElementById('conversationTitle').textContent === '订单主题' && document.getElementById('conversationWorkspace').value === 'personal'", "search opens archived personal thread");
      await click("conversationMoreActions"); await click("archiveConversation");
      await wait("document.getElementById('archiveConversation').textContent === '归档'", "restore archive");
      await snapshot("conversation-library");
      await execute("navigateTo('history'); true");
      await wait("document.querySelectorAll('[data-history-id]').length >= 3", "history page");
      await execute("document.getElementById('historyQuery').value='订单'; document.getElementById('historyWebsite').value='127.0.0.1'; document.getElementById('historyWorkspace').value='work'; document.getElementById('historyFrom').value='2026-09-21'; document.getElementById('historyTo').value='2026-09-21'; document.getElementById('historyFilters').requestSubmit(); true");
      await wait("document.querySelectorAll('[data-history-id]').length === 1", "history intersects filters");
      assert.equal(await execute("document.querySelector('[data-history-id]').dataset.historyId"), "visit-work");
      await snapshot("history-library");
      win.setSize(1060, 700);
      await new Promise(resolve => setTimeout(resolve, 150));
      assert.equal(await execute("document.documentElement.scrollWidth <= innerWidth"), true);
      await snapshot("history-compact");
      await execute("document.querySelector('[data-history-id]').click(); true");
      await wait("activeWorkspaceId() === 'work' && document.getElementById('browserPage').classList.contains('is-visible') && document.getElementById('addressInput').value.endsWith('/work')", "history opens in original workspace");
      const targetUrl = `http://127.0.0.1:${server.address().port}/work`;
      const pageDeadline = Date.now() + 6000;
      let page;
      while (Date.now() < pageDeadline) {
        page = webContents.getAllWebContents().find(item => item.getURL() === targetUrl);
        if (page && !page.isLoading()) break;
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      assert.ok(page && !page.isLoading(), "history target really loads");
      const widget = code => page.executeJavaScriptInIsolatedWorld(1002, [{ code }]);
      const clickPage = rect => {
        const point = { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
        page.sendInputEvent({ type: "mouseDown", button: "left", clickCount: 1, ...point });
        page.sendInputEvent({ type: "mouseUp", button: "left", clickCount: 1, ...point });
      };
      const waitWidget = async predicate => {
        let state;
        for (let attempt = 0; attempt < 160; attempt++) {
          state = await widget("globalThis.__qiyeXiaoxuWidget?.inspect()");
          if (state && predicate(state)) return state;
          await new Promise(resolve => setTimeout(resolve, 35));
        }
        throw new Error("Widget state did not arrive: " + JSON.stringify({ windowFocused: win.isFocused(), pageFocused: page.isFocused(),
          panelOpen: state?.panelOpen, requestBusy: state?.requestBusy, askFocused: state?.askFocused,
          composerDocumentFocused: state?.composerDocumentFocused, inputLength: state?.askValue?.length,
          messageCount: state?.conversationMessageCount, retryVisible: state?.retryVisible,
          children: win.contentView.children.map(view => ({ id: view.webContents?.id, bounds: view.getBounds(), visible: view.getVisible() })),
          visibility: await page.executeJavaScript("document.visibilityState") }));
      };
      await waitWidget(state => state.hostConnected);
      await widget("globalThis.__qiyeXiaoxuWidget.togglePanel(); true");
      await waitWidget(state => state.panelOpen && state.threadTitle === "工作 · 工作独立问题");
      win.focus();
      page.focus();
      await widget("globalThis.__qiyeXiaoxuWidget.probe('type', {value:'网页流式提问'}); true");
      const composer = await waitWidget(state => state.askFocused && state.composerDocumentFocused);
      clickPage(composer.askInputRect);
      await waitWidget(state => state.askFocused && state.composerDocumentFocused);
      page.sendInputEvent({ type: "keyDown", keyCode: "Return" });
      page.sendInputEvent({ type: "char", keyCode: "\r" });
      page.sendInputEvent({ type: "keyUp", keyCode: "Return" });
      const streaming = await waitWidget(state => state.requestBusy && state.latestAssistantText === "已经开始生成");
      const workThread = (await execute("window.siteNest.conversations({action:'detail',workspaceId:'work'})")).thread;
      await execute("window.siteNest.conversations({action:'create',workspaceId:'work',title:'另一窗口选择的主题'})");
      await new Promise(resolve => setTimeout(resolve, 90));
      assert.equal((await widget("globalThis.__qiyeXiaoxuWidget.inspect()")).threadTitle, "工作 · 工作独立问题", "another window must not relabel the active answer");
      clickPage(streaming.stopRect);
      const cancelled = await waitWidget(state => !state.requestBusy && state.retryVisible);
      assert.equal(cancelled.latestAssistantText, "已经开始生成");
      clickPage(cancelled.retryRect);
      await waitWidget(state => state.requestBusy && state.latestAssistantText === "已经开始生成");
      finish();
      await waitWidget(state => !state.requestBusy && !state.retryVisible && state.latestAssistantText.includes("回答完成"));
      fs.writeFileSync(path.join(artifacts, "widget-conversation.png"), (await page.capturePage()).toPNG());
      const workDetail = await execute(`window.siteNest.conversations({action:'detail',workspaceId:'work',id:${JSON.stringify(workThread.id)}})`);
      assert.equal(workDetail.messages.length, 4); assert.equal(workDetail.messages.filter(item => item.content === '网页流式提问').length, 1);
      const saved = await execute("window.siteNest.conversations({action:'detail',id:" + JSON.stringify(personalId) + ",workspaceId:'personal'})");
      assert.equal(saved.messages.length, 4);
      console.log("CONVERSATION_LIBRARY_OK " + JSON.stringify({ calls: calls.length, personalId, messages: saved.messages.length, migrated: true, streamed: true, stopped: true, retried: true, history: true, unifiedSearch: true }));
      server.closeAllConnections(); server.close(); app.exit(0);
    } catch (error) {
      await snapshot("failure").catch(() => {});
      console.error(error); server.closeAllConnections(); server.close(); app.exit(1);
    }
  });
});
server.listen(0, "127.0.0.1", () => {
  const statePath = path.join(process.env.QIYE_TEST_USER_DATA, "site-nest-data.json");
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  state.browsingHistory = state.browsingHistory.map(item => ({ ...item, url: item.url.replace(":9/", `:${server.address().port}/`) }));
  fs.writeFileSync(statePath, JSON.stringify(state));
  require("../../electron/main.cjs");
});
