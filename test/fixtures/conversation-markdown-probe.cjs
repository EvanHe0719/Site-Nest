const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { app } = require("electron");

const profile = process.env.QIYE_TEST_USER_DATA;
assert.ok(profile && path.basename(profile).startsWith("qiye-conversation-markdown-"), "An isolated Markdown test profile is required");
if (process.platform === "win32") {
  const disabled = new Set(app.commandLine.getSwitchValue("disable-features").split(",").map(value => value.trim()).filter(Boolean));
  disabled.add("CalculateNativeWinOcclusion");
  app.commandLine.appendSwitch("disable-features", [...disabled].join(","));
}
const artifactDir = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
fs.mkdirSync(artifactDir, { recursive: true });
const question = "请说明 **订单** 并给出 SQL";
const code = `SELECT T0.DocEntry, T0.DocNum, '${"column_".repeat(35)}' AS Description\nFROM ORDR T0;`;
const first = `# 订单检查\n\n先核对 **订单状态**，再检查 *明细*。\n\n\`\`\`sql\n${code}`;
const continuedCode = "\n-- 流式追加";
const calls = [];
const imageRequests = [];
let source = "";
let response;
const frame = text => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`;
const server = http.createServer(async (req, res) => {
  if (req.method !== "POST") {
    if (req.url.startsWith("/tracking")) imageRequests.push(req.url);
    res.writeHead(200, { "content-type": "image/svg+xml" }); res.end('<svg xmlns="http://www.w3.org/2000/svg"/>'); return;
  }
  let body = ""; for await (const chunk of req) body += chunk;
  const input = JSON.parse(body); calls.push(input); assert.equal(input.stream, true);
  response = res;
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.write(frame(first));
});
const finish = () => {
  assert.ok(response && !response.destroyed, "The mock stream remains open until the test completes it");
  response.end(frame(source.slice(first.length)) + 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
};
const stopServer = () => { server.closeAllConnections(); server.close(); };
let started = false;
app.on("browser-window-created", (_event, win) => {
  if (started) return;
  started = true;
  win.webContents.once("did-finish-load", async () => {
    const execute = async script => {
      try { return await win.webContents.executeJavaScript(script); }
      catch (error) { throw new Error(`${script.slice(0, 180)}: ${error.message}`); }
    };
    const wait = async (predicate, label = predicate) => {
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        if (await (typeof predicate === "function" ? predicate() : execute(predicate))) return;
        await new Promise(resolve => setTimeout(resolve, 35));
      }
      throw new Error(`Timed out: ${label}; status=${await execute("document.getElementById('conversationStatus').textContent")}`);
    };
    const click = selector => execute(`document.querySelector(${JSON.stringify(selector)}).click(); true`);
    const capture = async name => {
      // A DOM scroll or native resize can precede the compositor's next frame.
      // Let the two scheduled frames settle before capturing the target region.
      await execute("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))");
      for (let attempt = 0; attempt < 3; attempt++) {
        try { fs.writeFileSync(path.join(artifactDir, `${name}.png`), (await win.webContents.capturePage()).toPNG()); return; }
        catch (error) { if (attempt === 2) throw error; await new Promise(resolve => setTimeout(resolve, 120)); }
      }
    };
    const content = ".library-message--assistant .library-message-content";
    const presentation = async () => execute(`(() => {
      const body=document.querySelector(${JSON.stringify(content)});
      return {heading:body.querySelector('h3')?.textContent,tableCount:body.querySelectorAll('table').length,
        headerCells:[...body.querySelectorAll('thead th')].map(node=>node.textContent),
        unordered:body.querySelectorAll('ul li').length,ordered:body.querySelectorAll('ol li').length,
        quote:body.querySelector('blockquote')?.textContent.trim(),strong:body.querySelector('strong')?.textContent,
        emphasized:body.querySelector('em')?.textContent,codes:[...body.querySelectorAll('pre code')].map(node=>node.textContent),
        codeButtons:body.querySelectorAll('[data-copy-code]').length,
        dangerousElements:body.querySelectorAll('script,img,iframe,object,embed,input,form,svg').length,
        unsafeLinks:[...body.querySelectorAll('a')].filter(node=>!/^https?:/i.test(node.getAttribute('href')||'')).length,
        safeLink:body.querySelector('a[href="https://example.com/docs"]')?.textContent,
        executed:globalThis.__markdownPayloadExecuted===true};
    })()`);
    const assertRendered = async () => {
      assert.deepEqual(await presentation(), {
        heading: "订单检查", tableCount: 1, headerCells: ["字段", "说明"], unordered: 2, ordered: 2,
        quote: "先备份，再检查。", strong: "订单状态", emphasized: "明细", codes: [code], codeButtons: 1,
        dangerousElements: 0, unsafeLinks: 0, safeLink: "参考文档", executed: false,
      }, "The assistant answer renders readable Markdown without executable HTML or automatic images");
      assert.equal(await execute("document.querySelectorAll('.library-message--user strong').length"), 0, "User input stays literal text");
      assert.equal(await execute("document.querySelectorAll('.library-message--assistant [data-copy-answer]').length"), 1);
      assert.deepEqual(imageRequests, [], "Rendering a remote Markdown image must not request the tracking URL");
    };
    try {
      await execute("appInitialization.then(() => true)");
      win.setSize(1320, 880); win.show();
      if (process.env.QIYE_MARKDOWN_REOPEN === "true") {
        const expected = JSON.parse(fs.readFileSync(path.join(profile, "markdown-expectation.json"), "utf8"));
        source = expected.source;
        const saved = await execute(`window.siteNest.conversations({action:'detail',workspaceId:'personal',id:${JSON.stringify(expected.id)}})`);
        assert.equal(saved.messages.length, 2); assert.equal(saved.messages[1].content, source); assert.equal(saved.messages[1].status, "complete");
        await execute(`window.QiyeLibrary.openConversation(${JSON.stringify(expected.id)}, 'personal').then(()=>true)`);
        await wait(`Boolean(document.querySelector(${JSON.stringify(content + " h3")}))`, "Reopened Markdown answer");
        await assertRendered(); await capture("markdown-reopened");
        console.log("CONVERSATION_MARKDOWN_REOPEN_OK"); stopServer(); app.exit(0); return;
      }
      await execute(`window.siteNest.configureTranslation({apiKey:'isolated-test-only',baseUrl:'http://127.0.0.1:${server.address().port}',model:'test-stream'})`);
      await execute("window.siteNest.updateUiSettings({companion:{enabled:true,memory:{enabled:true,autoCapture:false}}})");
      const fallbacks = await execute(`['- '.repeat(59000)+'x','+ '.repeat(59000)+'x','1. '.repeat(39000)+'x','x'.repeat(120001)].map(source=>{
        const container=document.createElement('div');const start=performance.now();window.QiyeMarkdown.render(container,source);
        return {plain:container.classList.contains('qiye-markdown--plain'),preserved:container.textContent===source,length:source.length,elapsed:Math.round(performance.now()-start)};
      })`);
      assert.deepEqual(fallbacks.map(({ plain, preserved, length }) => ({ plain, preserved, length })),
        [118001, 118001, 117001, 120001].map(length => ({ plain: true, preserved: true, length })),
        "Pathological list lines and over-budget answers fall back to complete literal text before parsing");
      await execute("navigateTo('conversations'); window.QiyeLibrary.activate('conversations',{force:true}).then(()=>true)");
      await click("#newConversation");
      await wait("document.getElementById('conversationTitle').textContent === '新对话' && !document.getElementById('newConversation').disabled", "New conversation ready");
      // This spy verifies the exact requested clipboard payload and feedback;
      // it deliberately never changes the user's real operating-system clipboard.
      await execute("window.__clipboardWrites=[]; window.__clipboardFail=false; window.__clipboardDefer=false; Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{if(window.__clipboardFail)throw new Error('隔离测试：剪贴板不可用');window.__clipboardWrites.push(text);if(window.__clipboardDefer)await new Promise(resolve=>{window.__clipboardResolve=resolve;});}}}); true");
      await execute(`document.getElementById('conversationInput').value=${JSON.stringify(question)}; document.getElementById('conversationForm').requestSubmit(); true`);
      await wait("document.querySelector('#streamingConversationAnswer pre code')?.textContent.includes('FROM ORDR T0;')", "Unclosed streaming code fence renders immediately");
      assert.equal(await execute("document.querySelectorAll('#streamingConversationAnswer pre code').length"), 1);
      assert.equal(await execute("document.getElementById('stopConversation').hidden"), false);
      await execute("window.__clipboardDefer=true;window.__streamContentBefore=document.querySelector('#streamingConversationAnswer .library-message-content').firstChild;true");
      await click("#streamingConversationAnswer [data-copy-answer]");
      await wait("window.__clipboardWrites.length===1", "Deferred copy started");
      assert.equal(await execute("document.querySelector('#streamingConversationAnswer [data-copy-answer]').disabled"), true);
      response.write(frame(continuedCode));
      await wait("document.querySelector('#streamingConversationAnswer .library-message-content').firstChild!==window.__streamContentBefore", "The same streaming answer redraws during a pending copy");
      assert.equal(await execute("document.querySelector('#streamingConversationAnswer [data-copy-answer]').disabled"), true, "Streaming updates preserve the pending clipboard lock");
      await click("#streamingConversationAnswer [data-copy-answer]");
      assert.deepEqual(await execute("window.__clipboardWrites"), [first], "A pending copy keeps its source snapshot and ignores duplicate clicks");
      await execute("window.__clipboardDefer=false;window.__clipboardResolve();true");
      await wait("document.querySelector('#streamingConversationAnswer [data-copy-answer]').textContent==='已复制' && !document.querySelector('#streamingConversationAnswer [data-copy-answer]').disabled", "Deferred copy completes and restores the button");
      await execute("window.__clipboardWrites=[];true");
      await capture("markdown-streaming");
      await click("#stopConversation");
      await wait("document.getElementById('stopConversation').hidden && document.querySelector('[data-retry-message-id]')", "Stopped Markdown answer remains retryable");
      const stopped = await execute("window.siteNest.conversations({action:'detail',workspaceId:'personal'})");
      assert.equal(stopped.messages.length, 2); assert.equal(stopped.messages[1].status, "cancelled"); assert.equal(stopped.messages[1].content, first + continuedCode);
      assert.equal(await execute(`document.querySelector(${JSON.stringify(content + " pre code")}).textContent`), code + continuedCode);
      await click("[data-retry-message-id]");
      await wait(() => calls.length === 2, "Retry sends a second request");
      await wait("document.querySelector('#streamingConversationAnswer pre code')?.textContent.includes('FROM ORDR T0;')", "Retried Markdown streams again");
      await execute("window.__clipboardDefer=true;true");
      await click("#streamingConversationAnswer [data-copy-answer]");
      await wait("window.__clipboardWrites.length===1", "Copy remains pending as generation finishes");
      finish();
      await wait("document.getElementById('conversationStatus').textContent === '回答完成'", "Completed answer");
      assert.equal(await execute("[...document.querySelectorAll('[data-copy-answer],[data-copy-code]')].every(button=>button.disabled)"), true,
        "Replacing a completed answer preserves the clipboard lock on its new buttons");
      await click("[data-copy-answer]");
      assert.deepEqual(await execute("window.__clipboardWrites"), [first]);
      await execute("window.__clipboardDefer=false;window.__clipboardResolve();true");
      await wait("[...document.querySelectorAll('[data-copy-answer],[data-copy-code]')].every(button=>!button.disabled)", "Copy resolution restores buttons after the final render");
      await execute("window.__clipboardWrites=[];true");
      await assertRendered();
      const saved = await execute("window.siteNest.conversations({action:'detail',workspaceId:'personal'})");
      assert.equal(saved.messages.length, 2, "Retry replaces the interrupted answer instead of duplicating the exchange");
      assert.equal(saved.messages[0].content, question); assert.equal(saved.messages[1].content, source); assert.equal(saved.messages[1].status, "complete");
      assert.deepEqual(calls.map(call => call.messages.filter(message => message.role === "user").map(message => message.content)), [[question], [question]]);
      fs.writeFileSync(path.join(profile, "markdown-expectation.json"), JSON.stringify({ id: saved.thread.id, source }));
      await click("[data-copy-code]");
      await wait("document.querySelector('[data-copy-code]').textContent.includes('已复制')", "Code copy success feedback");
      assert.deepEqual(await execute("window.__clipboardWrites"), [code]);
      await click("[data-copy-answer]");
      await wait("document.querySelector('[data-copy-answer]').textContent.includes('已复制')", "Answer copy success feedback");
      assert.deepEqual(await execute("window.__clipboardWrites"), [code, source], "Whole answer copies original Markdown including its fences");
      assert.ok(await execute("Boolean(document.querySelector('.library-copy-status[role=status], .library-copy-status[aria-live]'))"), "Copy feedback is announced accessibly");
      await execute("window.__clipboardFail=true; true");
      await click("[data-copy-code]");
      await wait("document.querySelector('[data-copy-code]').textContent.includes('复制失败')", "Clipboard failure remains visible");
      assert.equal(await execute("document.querySelector('[data-copy-code]').disabled"), false, "Failed copy allows immediate retry");
      assert.deepEqual(await execute("window.__clipboardWrites"), [code, source]);
      await execute("window.__clipboardFail=false; true");
      await click("[data-copy-code]");
      await wait("document.querySelector('[data-copy-code]').textContent.includes('已复制')", "Clipboard retry succeeds");
      assert.deepEqual(await execute("window.__clipboardWrites"), [code, source, code]);
      await execute("document.getElementById('conversationMessages').scrollTop=0; true");
      await capture("markdown-wide");
      win.setSize(1060, 780);
      await wait("innerWidth===1060", "Narrow viewport");
      await execute("document.getElementById('sidebarResizeHandle').dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true})); true");
      await wait("Math.round(document.getElementById('appSidebar').getBoundingClientRect().width)===420", "Maximum sidebar width in a narrow viewport");
      const overflow = await execute(`(() => {
        const body=document.querySelector(${JSON.stringify(content)});
        const scrollContainer=child=>{let node=child;while(node&&node!==body.parentElement){if(/auto|scroll/.test(getComputedStyle(node).overflowX)&&node.scrollWidth>node.clientWidth+1)return {width:node.clientWidth,scroll:node.scrollWidth};node=node.parentElement;}return null;};
        const rect=body.getBoundingClientRect();
        return {page:document.documentElement.scrollWidth<=innerWidth,bodyRight:rect.right,viewport:innerWidth,
          table:scrollContainer(body.querySelector('table')),code:scrollContainer(body.querySelector('pre code')),
          list:document.getElementById('conversationMessages').scrollWidth<=document.getElementById('conversationMessages').clientWidth};
      })()`);
      assert.equal(overflow.page, true, JSON.stringify(overflow)); assert.equal(overflow.list, true, JSON.stringify(overflow));
      assert.ok(overflow.bodyRight <= overflow.viewport, JSON.stringify(overflow));
      assert.ok(overflow.table, "A wide table scrolls within its own container"); assert.ok(overflow.code, "A long code line scrolls within its own container");
      await capture("markdown-narrow");
      await execute(`document.querySelector(${JSON.stringify(content + " table")}).scrollIntoView({block:'center'}); true`);
      await capture("markdown-table-narrow");
      console.log("CONVERSATION_MARKDOWN_OK " + JSON.stringify({ calls: calls.length, stopRetry: true, safeRendering: true, clipboard: "isolated spy only", narrow: true, persistedRawMarkdown: true }));
      stopServer(); app.exit(0);
    } catch (error) {
      await capture("markdown-failure").catch(() => {});
      console.error(error); stopServer(); app.exit(1);
    }
  });
});
server.listen(0, "127.0.0.1", () => {
  const base = `http://127.0.0.1:${server.address().port}`;
  source = `${first}\n\`\`\`\n\n| 字段 | 说明 |\n| --- | --- |\n| DocEntry | ${"字段说明_".repeat(30)} |\n\n- 检查取消状态\n- 检查冲销记录\n\n1. 备份查询\n2. 对比结果\n\n> 先备份，再检查。\n\n[参考文档](https://example.com/docs)\n\n[危险脚本](javascript:alert(1)) [本地文件](file:///C:/secret.txt) [数据链接](data:text/html,test)\n\n![追踪图片](${base}/tracking-markdown.svg)\n\n<img src="${base}/tracking-html.svg" onerror="globalThis.__markdownPayloadExecuted=true"><script>globalThis.__markdownPayloadExecuted=true</script><iframe src="${base}/tracking-frame"></iframe>`;
  require("../../electron/main.cjs");
});
