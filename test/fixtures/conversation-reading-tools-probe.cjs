const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");

const profile = process.env.QIYE_TEST_USER_DATA;
assert.ok(profile && path.basename(profile).startsWith("qiye-reading-tools-"), "An isolated reading tools profile is required");
if (process.platform === "win32") {
  const disabled = new Set(app.commandLine.getSwitchValue("disable-features").split(",").filter(Boolean));
  disabled.add("CalculateNativeWinOcclusion"); app.commandLine.appendSwitch("disable-features", [...disabled].join(","));
}
const phase = process.env.QIYE_READING_TOOLS_PHASE || "exercise";
const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
fs.mkdirSync(artifacts, { recursive: true });
let started = false;
app.on("browser-window-created", (_event, win) => {
  if (started) return; started = true;
  win.webContents.once("did-finish-load", async () => {
    const execute = script => win.webContents.executeJavaScript(script);
    const wait = async (predicate, label = predicate) => {
      const deadline = Date.now() + 7500;
      while (Date.now() < deadline) {
        if (await (typeof predicate === "function" ? predicate() : execute(predicate))) return;
        await new Promise(resolve => setTimeout(resolve, 35));
      }
      throw new Error(`Timed out: ${label}`);
    };
    const settle = () => execute("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
    const click = id => execute(`document.getElementById(${JSON.stringify(id)}).click();true`);
    const visible = id => execute(`Boolean(document.getElementById(${JSON.stringify(id)}).getClientRects().length)`);
    const type = (id, text) => execute(`(()=>{const el=document.getElementById(${JSON.stringify(id)});el.value=${JSON.stringify(text)};el.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
    const capture = async name => { await settle(); fs.writeFileSync(path.join(artifacts, `${name}.png`), (await win.webContents.capturePage()).toPNG()); };
    const find = async text => {
      await type("conversationFindInput", text);
      await wait(`document.getElementById('conversationFindCount').textContent.startsWith('1 / ')&&[...(CSS.highlights.get('qiye-conversation-current')||[])].some(range=>range.toString()===${JSON.stringify(text)})`, "A current-message match is selected");
      await settle();
    };
    const selectedRanges = () => execute("[...(CSS.highlights.get('qiye-conversation-current')||[])].map(range=>range.toString())");
    const scrollTop = () => execute("document.getElementById('conversationMessages').scrollTop");
    try {
      await execute("appInitialization.then(()=>true)"); win.setSize(1360, 900); win.show();
      await execute("window.QiyeLibrary.openConversation('reading-tools','personal').then(()=>true)");
      await wait("document.querySelectorAll('#conversationMessages .library-message').length===6");
      if (phase === "reopen") {
        assert.equal(await visible("conversationThreads"), false, "List collapse survives an app restart");
        assert.equal(await execute("document.getElementById('conversationFontSize').value"), "18");
        assert.equal(await execute("getComputedStyle(document.querySelector('.library-message')).fontSize"), "18px");
        assert.equal(await execute("document.getElementById('conversationPage').classList.contains('is-reading-focus')"), false,
          "A transient focus mode cannot trap the next startup");
        assert.equal(await execute("document.getElementById('conversationInput').value"), "字号调整与专注模式保留的草稿");
        await capture("reading-tools-reopened"); console.log("CONVERSATION_READING_TOOLS_REOPEN_OK"); app.quit(); return;
      }
      await type("conversationInput", "字号调整与专注模式保留的草稿");
      await wait("window.siteNest.conversations({action:'draft-get',workspaceId:'personal',id:'reading-tools'}).then(result=>result.text==='字号调整与专注模式保留的草稿')");
      await type("conversationSearch", "定位示例");
      await wait("document.querySelector('#conversationList .library-thread span')?.textContent.includes('定位示例')");
      await execute("document.querySelector('#conversationList .library-thread').click();true");
      await wait("document.getElementById('conversationFindCount').textContent==='1 / 2'", "A library search opens and highlights its message");
      await settle();
      assert.deepEqual(await selectedRanges(), ["定位示例"]);
      assert.ok(await execute("(()=>{const range=[...CSS.highlights.get('qiye-conversation-current')][0];const rect=range.getBoundingClientRect();const bounds=document.getElementById('conversationMessages').getBoundingClientRect();return rect.top>=bounds.top&&rect.bottom<=bounds.bottom;})()"), "The matching words are visible without a manual scroll");
      const firstTop = await scrollTop(); await click("conversationFindNext");
      assert.equal(await execute("document.getElementById('conversationFindCount').textContent"), "2 / 2");
      assert.ok(await scrollTop() > firstTop, "Next match moves forward within the same old answer");
      await click("conversationFindPrevious"); assert.equal(await execute("document.getElementById('conversationFindCount').textContent"), "1 / 2");
      await capture("reading-tools-search-match");
      const before = await execute("document.querySelector('[data-message-id=\"tools-message-1\"] .library-message-content').innerHTML");
      await find("跨段样式"); assert.deepEqual(await selectedRanges(), ["跨段样式"], "A highlight can span Markdown strong text");
      await find("<img onerror=alert(1)>"); assert.deepEqual(await selectedRanges(), ["<img onerror=alert(1)>"]);
      assert.equal(await execute("document.querySelectorAll('#conversationMessages img,#conversationMessages script').length"), 0);
      assert.equal(await execute("document.querySelector('[data-message-id=\"tools-message-1\"] .library-message-content').innerHTML"), before,
        "Searching untrusted content never rewrites Markdown markup or copy data");
      await find("最右列定位");
      assert.ok(await execute("(()=>{const range=[...CSS.highlights.get('qiye-conversation-current')][0];const table=range.startContainer.parentElement.closest('.qiye-markdown-table-scroll');const rect=range.getBoundingClientRect();const bounds=table.getBoundingClientRect();return table.scrollLeft>0&&rect.left>=bounds.left&&rect.right<=bounds.right+1;})()"),
        "A far-right table match is scrolled into the horizontal viewport");
      await type("conversationFindInput", "不存在的词"); await wait("document.getElementById('conversationFindCount').textContent==='无匹配'");
      assert.equal(await execute("document.getElementById('conversationFindNext').disabled"), true);
      await execute("window.QiyeLibrary.openConversation('reading-tools','personal',{query:'only-in-target',messageId:'tools-message-1'}).then(()=>true)");
      assert.equal(await execute("document.getElementById('conversationFindCount').textContent"), "已定位原文匹配",
        "A raw link-URL result explains why the visible text has no substring highlight");
      assert.equal(await execute("document.querySelector('[data-message-id=\"tools-message-1\"]').dataset.searchTarget"), "true");
      assert.deepEqual(await selectedRanges(), [], "A visible hit in another answer never overrides the explicitly requested raw-Markdown target");
      await click("closeConversationFind");
      assert.equal(await execute("CSS.highlights.has('qiye-conversation-current')"), false);
      await execute("(()=>{const list=document.getElementById('conversationMessages');list.scrollTop=180;list.dispatchEvent(new Event('scroll'));return true;})()");
      const earlier = await scrollTop();
      await click("toggleConversationThreads"); await settle(); assert.equal(await visible("conversationThreads"), false);
      assert.ok(Math.abs(await scrollTop() - earlier) <= 3, "List collapse preserves an older reading anchor");
      await execute("document.getElementById('conversationFontSize').value='18';document.getElementById('conversationFontSize').dispatchEvent(new Event('change'));true");
      await settle(); assert.equal(await execute("getComputedStyle(document.querySelector('.library-message')).fontSize"), "18px");
      await click("toggleConversationFocus"); await settle();
      assert.equal(await visible("appSidebar"), true, "Focus mode keeps app navigation available");
      assert.equal(await visible("conversationForm"), true, "Focus mode keeps writing and generation controls available");
      assert.equal(await execute("document.getElementById('toggleConversationFocus').textContent"), "退出专注");
      await capture("reading-tools-focus-wide");
      win.setSize(1060, 700); await settle();
      assert.equal(await execute("document.documentElement.scrollWidth<=window.innerWidth"), true);
      for (const id of ["toggleConversationThreads", "toggleConversationFocus", "toggleConversationFind", "conversationFontSize", "conversationInput", "sendConversation"]) {
        assert.ok(await execute(`(()=>{const rect=document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();return rect.width>0&&rect.left>=0&&rect.right<=innerWidth+1&&rect.bottom<=innerHeight+1;})()`), `${id} stays usable in a narrow window`);
      }
      await capture("reading-tools-focus-narrow");
      await execute("document.dispatchEvent(new KeyboardEvent('keydown',{key:'f',ctrlKey:true,bubbles:true,cancelable:true}));true");
      assert.equal(await visible("conversationFindForm"), true, "Ctrl+F opens the local conversation finder");
      await execute("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));true");
      assert.equal(await visible("conversationFindForm"), false);
      await execute("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));true");
      assert.equal(await execute("document.getElementById('conversationPage').classList.contains('is-reading-focus')"), false);
      await click("toggleConversationFocus"); await execute("navigateTo('sites');true");
      await wait("!document.getElementById('conversationPage').classList.contains('is-reading-focus')", "Leaving the page exits temporary focus mode");
      await execute("window.QiyeLibrary.openConversation('reading-tools','personal').then(()=>true)");
      assert.equal(await execute("document.getElementById('conversationInput').value"), "字号调整与专注模式保留的草稿");
      await capture("reading-tools-normal-narrow");
      console.log("CONVERSATION_READING_TOOLS_EXERCISE_OK"); app.quit();
    } catch (error) { console.error(error.stack); try { await capture("reading-tools-failed"); } catch {} app.exit(1); }
  });
});
require("../../electron/main.cjs");
