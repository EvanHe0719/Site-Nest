const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { app, dialog, session, webContents } = require("electron");

assert.ok(process.env.QIYE_TEST_USER_DATA, "Media integration must use an isolated profile");
const profile = process.env.QIYE_TEST_USER_DATA;
const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR || profile;
fs.mkdirSync(artifacts, { recursive: true });
// A generated 32x32, two-second VP8 WebM; no external fixture or ffmpeg runtime is needed.
const media = Buffer.from("GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAJUEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEyTbuMU6uEHFO7a1OsggI+7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjMuMS4xMDBXQYxMYXZmNjMuMS4xMDBEiYhAn0AAAAAAABZUrmvXrgEAAAAAAABO14EBc8WICCSoPp0AZ5WcgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QdzWUA4JCwgSC6gSCagQJVsIRVuYEBVe6BAOwBAAAAAAAAAgAAElTDZ/pzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYzLjEuMTAwc3PVY8CLY8WICCSoPp0AZ5VnyKBFo4dFTkNPREVSRIeTTGF2YzYzLjEuMTAwIGxpYnZweGfIoUWjiERVUkFUSU9ORIeTMDA6MDA6MDIuMDAwMDAwMDAwAB9DtnVAh+eBAKO9gQAAgNACAJ0BKiAAIAAARwiFhYiFhIgCAgJ1qgP4AgghCD0A/v9NEv/8WFfxYV/FhX/xYV/8/M7txfzmAKOVgQH0ALEBAAEQEAAYABhYL/QACHAAo5WBA+gAsQEAARAQABgAGFgv9AAIcACjlYEF3ACxAQABEBAAGAAYWC/0AAhwABxTu2uRu4+zgQC3iveBAfGCAbHwgQM=", "base64");
const slowMedia = Buffer.concat([media, Buffer.alloc(1024 * 1024)]);
const mediaRequests = [];
const aiCalls = [];
let aiResponse;
let saveCount = 0;
const srtPath = path.join(profile, "fixture-subtitles.srt");
fs.writeFileSync(srtPath, "1\n00:00:01,000 --> 00:00:02,000\n这是测试字幕的第一段。\n\n2\n00:00:02,000 --> 00:00:03,000\n第二段包含可核对的重点。", "utf8");
dialog.showSaveDialog = async () => ({ canceled: false, filePath: path.join(profile, `saved-video-${++saveCount}.webm`) });
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [srtPath] });
const frame = text => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`;
const server = http.createServer(async (req, res) => {
  if (req.method === "POST") {
    let body = ""; for await (const chunk of req) body += chunk;
    const input = JSON.parse(body); aiCalls.push(input); assert.equal(input.stream, true);
    aiResponse = res; res.writeHead(200, { "content-type": "text/event-stream" }); res.write(frame("字幕的第一项重点")); return;
  }
  if (req.url === "/fast.webm" || req.url === "/slow.webm") {
    mediaRequests.push({ url: req.url, referer: req.headers.referer || "" });
    const source = req.url === "/slow.webm" ? slowMedia : media;
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
    const start = range ? Number(range[1]) : 0; const end = range?.[2] ? Math.min(source.length - 1, Number(range[2])) : source.length - 1;
    res.writeHead(range ? 206 : 200, { "content-type": "video/webm", "content-length": end - start + 1, "accept-ranges": "bytes", ...(range ? { "content-range": `bytes ${start}-${end}/${source.length}` } : {}) });
    if (req.url === "/fast.webm") { res.end(source.subarray(start, end + 1)); return; }
    let offset = start;
    const send = () => { if (res.destroyed) return; const next = Math.min(end + 1, offset + 65536); res.write(source.subarray(offset, next)); offset = next; if (offset > end) res.end(); };
    send(); const timer = setInterval(send, 100); res.once("close", () => clearInterval(timer)); return;
  }
  if (req.url === "/fixture.vtt") { res.writeHead(200, { "content-type": "text/vtt" }); res.end("WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n网页已加载字幕\n"); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  if (req.url === "/watch") { res.end('<!doctype html><title>本地测试视频</title><main><h1>本地测试视频</h1><video muted controls loop style="width:640px;height:360px" src="/fast.webm"><track default kind="subtitles" src="/fixture.vtt" srclang="zh" label="中文"></video></main>'); return; }
  res.end('<!doctype html><title>隔离离线文章</title><article><h1>离线资料测试</h1><p>保存后仍可搜索的正文关键词：海边旅程。</p><input value="不应进入快照的输入框"><script>window.fixture=true</script></article>');
});

let started = false;
app.on("browser-window-created", (_event, win) => {
  if (started) return; started = true;
  win.webContents.once("did-finish-load", async () => {
    const execute = async code => {
      try { return await win.webContents.executeJavaScript(code); }
      catch (error) { throw new Error(`Media renderer probe ${code.slice(0, 150)}: ${error.message}`); }
    };
    const invoke = input => execute(`window.siteNest.mediaLibrary(${JSON.stringify(input)})`);
    const wait = async (predicate, label, milliseconds = 12000) => {
      const deadline = Date.now() + milliseconds;
      while (Date.now() < deadline) { const value = await predicate(); if (value) return value; await new Promise(resolve => setTimeout(resolve, 45)); }
      throw new Error(`Timed out: ${label}`);
    };
    const status = async (id, wanted) => {
      const value = await invoke({ action: "detail", id });
      if (value.item.status === "failed" && !wanted.includes("failed")) throw new Error(`Download failed: ${value.item.error}`);
      return wanted.includes(value.item.status) && value;
    };
    const snapshot = name => win.webContents.capturePage().then(image => fs.writeFileSync(path.join(artifacts, `${name}.png`), image.toPNG()));
    try {
      await execute("appInitialization.then(() => true)");
      if (process.env.QIYE_MEDIA_REOPEN === "true") {
        const saved = JSON.parse(fs.readFileSync(path.join(profile, "media-probe-result.json"), "utf8"));
        const videoDetail = await invoke({ action: "detail", id: saved.videoId });
        assert.equal(videoDetail.item.status, "completed"); assert.equal(videoDetail.notes[0].text, "第一秒的时间点笔记");
        assert.deepEqual(videoDetail.item.tags, ["旅程", "学习"]); assert.match(videoDetail.summary, /总结完成/);
        assert.match(videoDetail.transcript, /第一段/); assert.equal(videoDetail.missing, false);
        const offline = await invoke({ action: "list", kind: "offline", query: "海边旅程" }); assert.equal(offline.total, 2);
        assert.ok(fs.existsSync(videoDetail.item.filePath));
        console.log("MEDIA_LIBRARY_REOPEN_OK"); server.closeAllConnections(); server.close(); app.exit(0); return;
      }
      win.setSize(1280, 860); win.show();
      const baseUrl = `http://127.0.0.1:${server.address().port}`;
      const browserSession = session.fromPartition("persist:qiye-sites");
      const douyinId = "7561234567890123456";
      const douyinUrl = `https://www.douyin.com/video/${douyinId}`;
      const douyinRequests = [];
      await browserSession.protocol.handle("https", request => {
        const url = new URL(request.url); douyinRequests.push(url.hostname + url.pathname);
        if (url.hostname === "v.douyin.com" && url.pathname === "/QiyeFixture/") return new Response(null, { status: 302, headers: { location: douyinUrl } });
        if (url.hostname === "v.douyin.com" && url.pathname === "/QiyeUnsafe/") return new Response(null, { status: 302, headers: { location: `${baseUrl}/must-not-request` } });
        if (url.hostname === "v.douyin.com" && url.pathname === "/QiyeLoop/") return new Response(null, { status: 302, headers: { location: "https://v.douyin.com/QiyeLoop/" } });
        if (url.hostname === "www.douyin.com" && url.pathname === `/video/${douyinId}`) {
          const aweme = { awemeId: douyinId, desc: "抖音当前运行时视频", authorInfo: { nickname: "运行时作者" }, authenticationToken: "do-not-copy", video: { duration: 2000, playAddr: ["https://www.douyin.com/fixture-download.webm"] } };
          return new Response(`<!doctype html><title>不能用于命名的视频页面标题</title><main><video id="decoration" muted autoplay loop style="width:100px;height:100px"></video><div id="current-card"><video id="current-player" muted style="width:640px;height:360px"></video></div></main><script>const bytes=Uint8Array.from(atob('${media.toString("base64")}'),c=>c.charCodeAt(0));const blob=URL.createObjectURL(new Blob([bytes],{type:'video/webm'}));document.querySelectorAll('video').forEach(video=>video.src=blob);document.getElementById('current-card')['__reactProps$fixture']={children:{props:{awemeInfo:${JSON.stringify(aweme)}}}};</script>`, { headers: { "content-type": "text/html; charset=utf-8" } });
        }
        if (url.hostname === "www.douyin.com" && url.pathname === "/aweme/v1/web/aweme/detail/" && url.searchParams.get("aweme_id") === douyinId) return Response.json({ aweme_detail: { aweme_id: douyinId, desc: "抖音隔离测试视频", author: { nickname: "本地测试作者" }, video: { duration: 2000, play_addr: { url_list: ["https://www.douyin.com/fixture-download.webm"] } } } });
        if (url.hostname === "www.douyin.com" && url.pathname === "/fixture-download.webm") {
          mediaRequests.push({ url: "/slow.webm", referer: request.headers.get("referer") || request.referrer || "" });
          let timer;
          const body = new ReadableStream({ start(controller) {
            let offset = 0;
            timer = setInterval(() => { const next = Math.min(slowMedia.length, offset + 65536); controller.enqueue(slowMedia.subarray(offset, next)); offset = next; if (offset === slowMedia.length) { clearInterval(timer); controller.close(); } }, 100);
          }, cancel() { clearInterval(timer); } });
          return new Response(body, { headers: { "content-type": "video/webm", "content-length": String(slowMedia.length) } });
        }
        return new Response(null, { status: 404 });
      });
      const show = async url => {
        await execute(`window.siteNest.showBrowser({url:${JSON.stringify(url)},workspaceId:'personal',bounds:{x:180,y:160,width:980,height:580}})`);
        return wait(() => webContents.getAllWebContents().find(item => item.getURL() === url && !item.isLoading()), "browser fixture load");
      };
      const page = await show(`${baseUrl}/watch`);
      await page.executeJavaScript("document.querySelector('video').textTracks[0].mode='hidden'; document.querySelector('video').play().then(()=>true)", true);
      await wait(() => page.executeJavaScript("document.querySelector('video').readyState>=2"), "real VP8 fixture decoding");
      const preview = await invoke({ action: "resolve", current: true });
      assert.equal(preview.title, "本地测试视频"); assert.ok(preview.formats.length);
      assert.equal(Object.hasOwn(preview.formats[0], "url"), false, "renderer must receive format identifiers, not transfer URLs");
      const queued = await invoke({ action: "download", token: preview.token, formatId: preview.formats[0].id });
      const videoId = queued.item.id;
      const downloaded = await wait(() => status(videoId, ["completed"]), "actual file download");
      assert.deepEqual(fs.readFileSync(downloaded.item.filePath), media);
      assert.equal(downloaded.item.receivedBytes, media.length);
      const duplicate = await invoke({ action: "download", token: preview.token, formatId: preview.formats[0].id });
      assert.equal(duplicate.duplicate, true); assert.equal(duplicate.item.id, videoId); assert.equal(saveCount, 1);
      const playback = await win.webContents.session.fetch(downloaded.playbackUrl, { headers: { Range: "bytes=0-31" } });
      assert.equal(playback.status, 206); assert.equal(playback.headers.get("content-range"), `bytes 0-31/${media.length}`);
      assert.deepEqual(Buffer.from(await playback.arrayBuffer()), media.subarray(0, 32));
      const badRange = await win.webContents.session.fetch(downloaded.playbackUrl, { headers: { Range: "bytes=999999-" } }); assert.equal(badRange.status, 416);
      await execute(`(async()=>{const video=document.createElement('video');video.id='media-playback-probe';video.muted=true;video.src=${JSON.stringify(downloaded.playbackUrl)};document.body.append(video);await new Promise((resolve,reject)=>{video.onloadedmetadata=resolve;video.onerror=()=>reject(new Error('local playback decode failed'));});const duration=video.duration;video.remove();return duration;})()`).then(duration => assert.equal(duration, 2));
      const share = await invoke({ action: "resolve", text: "复制整段分享 https://v.douyin.com/QiyeFixture/ 打开抖音" });
      assert.equal(share.title, "抖音隔离测试视频"); assert.equal(share.author, "本地测试作者"); assert.ok(douyinRequests.some(value => value.includes("aweme/detail")));
      const slow = await invoke({ action: "download", token: share.token, formatId: share.formats[0].id });
      await wait(async () => { const detail = await invoke({ action: "detail", id: slow.item.id }); return detail.item.status === "downloading" && detail.item.receivedBytes > 0; }, "progress stored before completion");
      await invoke({ action: "control", id: slow.item.id, operation: "cancel" });
      await wait(() => status(slow.item.id, ["cancelled"]), "download cancelled");
      await invoke({ action: "control", id: slow.item.id, operation: "retry" });
      const retried = await wait(() => status(slow.item.id, ["completed"]), "cancelled download retry");
      assert.equal(retried.item.id, slow.item.id); assert.deepEqual(fs.readFileSync(retried.item.filePath), slowMedia);
      assert.ok(mediaRequests.some(request => request.url === "/slow.webm" && request.referer === douyinUrl), "download must preserve validated source Referer");
      await assert.rejects(invoke({ action: "resolve", text: "https://v.douyin.com/QiyeUnsafe/" }), /不支持的网站/);
      await assert.rejects(invoke({ action: "resolve", text: "https://v.douyin.com/QiyeLoop/" }), /跳转异常/);
      const douyinPage = await show(douyinUrl);
      await wait(() => douyinPage.executeJavaScript("document.getElementById('current-player')?.readyState>=2"), "blob video and runtime props loaded");
      const detailCallsBefore = douyinRequests.filter(value => value.includes("aweme/detail")).length;
      const runtimePreview = await invoke({ action: "resolve", current: true });
      assert.equal(runtimePreview.title, "抖音当前运行时视频"); assert.equal(runtimePreview.author, "运行时作者"); assert.equal(runtimePreview.duration, 2);
      assert.equal(douyinRequests.filter(value => value.includes("aweme/detail")).length, detailCallsBefore, "current blob media resolves from identity-bound React props without another detail request");
      await invoke({ action: "tags", id: videoId, tags: ["旅程", "学习", "旅程"] });
      const note = await invoke({ action: "note-save", id: videoId, seconds: 1, text: "第一秒的时间点笔记" });
      assert.equal(note.notes[0].seconds, 1);
      const imported = await invoke({ action: "subtitle-import", id: videoId }); assert.match(imported.transcript, /\[0:01\].*第一段/);
      const found = await invoke({ action: "list", kind: "video", query: "旅程" }); assert.ok(found.items.some(item => item.id === videoId));
      await execute(`window.siteNest.configureTranslation({apiKey:'isolated-media-test',baseUrl:${JSON.stringify(baseUrl)},model:'media-stream-test'})`);
      await execute("globalThis.mediaSummaryEvents=[]; window.siteNest.onMediaSummaryProgress(event=>globalThis.mediaSummaryEvents.push(event)); true");
      await execute(`globalThis.mediaSummaryPromise=window.siteNest.mediaLibrary({action:'summarize',id:${JSON.stringify(videoId)},requestId:'media-stop'}); true`);
      await wait(() => execute("globalThis.mediaSummaryEvents.some(event=>event.requestId==='media-stop' && event.text.includes('第一项重点'))"), "summary streams before completion");
      await invoke({ action: "summary-cancel", requestId: "media-stop" });
      const stopped = await execute("globalThis.mediaSummaryPromise"); assert.equal(stopped.cancelled, true);
      assert.equal(stopped.item.summary, "", "A cancelled first generation is not a successful summary");
      assert.match(stopped.item.summaryDraft, /未完成总结/); assert.equal(stopped.item.summaryDraftStatus, "cancelled");
      await execute(`globalThis.mediaSummaryPromise=window.siteNest.mediaLibrary({action:'summarize',id:${JSON.stringify(videoId)},requestId:'media-complete'}); true`);
      await wait(() => execute("globalThis.mediaSummaryEvents.some(event=>event.requestId==='media-complete' && event.text.includes('第一项重点'))"), "summary retry stream");
      assert.ok(aiResponse && !aiResponse.destroyed); aiResponse.end(frame("；总结完成。") + 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
      const summarized = await execute("globalThis.mediaSummaryPromise"); assert.match(summarized.item.summary, /总结完成/); assert.equal(aiCalls.length, 2);
      assert.equal(summarized.item.summaryDraft, ""); assert.equal(summarized.item.summaryDraftStatus, "");
      assert.ok(aiCalls[0].messages.some(message => String(message.content).includes("第一段")));
      await show(`${baseUrl}/article`);
      const offline = await invoke({ action: "offline-save", format: "snapshot" });
      assert.match(fs.readFileSync(offline.item.filePath, "utf8"), /海边旅程/); assert.doesNotMatch(fs.readFileSync(offline.item.filePath, "utf8"), /不应进入快照的输入框/);
      const pdf = await invoke({ action: "offline-save", format: "pdf" }); assert.equal(fs.readFileSync(pdf.item.filePath).subarray(0, 5).toString(), "%PDF-");
      const article = await invoke({ action: "offline-read", id: offline.item.id }); assert.match(article.text, /海边旅程/);
      const offlineMatches = await invoke({ action: "list", kind: "offline", query: "海边旅程" }); assert.equal(offlineMatches.total, 2);
      await execute("window.siteNest.hideBrowser(); navigateTo('media'); true");
      await wait(() => execute("document.getElementById('mediaPage').classList.contains('is-visible') && document.getElementById('mediaList').textContent.includes('本地测试视频')"), "media page list visible");
      await execute("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
      await snapshot("media-library-real-ipc");
      const movedPath = path.join(profile, "relocated-original.webm");
      fs.renameSync(downloaded.item.filePath, movedPath);
      const missing = await invoke({ action: "file-check", id: videoId }); assert.equal(missing.issue.code, "FILE_MISSING"); assert.equal(missing.playbackUrl, "");
      await execute(`window.siteNestMediaLibrary.openItem(${JSON.stringify(videoId)},'video')`);
      await wait(() => execute("document.getElementById('mediaFileRecovery').dataset.issue === 'FILE_MISSING'"), "missing file recovery visible");
      assert.equal(await execute("document.getElementById('mediaOpenFile').disabled"), true);
      assert.doesNotMatch(await execute("document.getElementById('mediaPlayerHint').textContent"), /格式|编码|系统播放器/);
      await snapshot("media-recovery-missing-real-ipc");
      await assert.rejects(invoke({ action: "file-relocate", id: videoId, filePath: movedPath }), /原文件|匹配/);
      dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
      assert.equal((await invoke({ action: "file-relocate", id: videoId })).cancelled, true);
      assert.equal((await invoke({ action: "detail", id: videoId })).item.filePath, downloaded.item.filePath);
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [movedPath] });
      await execute("[...document.querySelectorAll('#mediaFileRecovery button')].find(button=>button.textContent==='重新定位原文件').click()");
      await wait(() => execute("document.getElementById('mediaStatus').textContent.includes('文件位置已更新')"), "renderer relocation completed");
      const relocated = await invoke({ action: "detail", id: videoId });
      assert.equal(relocated.item.filePath, fs.realpathSync.native(movedPath)); assert.equal(relocated.fileState.status, "available");
      assert.deepEqual(relocated.notes, note.notes); assert.deepEqual(relocated.item.tags, ["旅程", "学习"]);
      assert.equal(relocated.item.transcript, imported.transcript); assert.equal(relocated.item.summary, summarized.item.summary);
      const relocatedRange = await win.webContents.session.fetch(relocated.playbackUrl, { headers: { Range: "bytes=0-31" } });
      assert.equal(relocatedRange.status, 206); assert.deepEqual(Buffer.from(await relocatedRange.arrayBuffer()), media.subarray(0, 32));
      await wait(() => execute("document.getElementById('mediaPlayer').readyState >= 1"), "relocated video decodes");
      assert.equal(await execute("document.getElementById('mediaOpenFile').disabled || document.getElementById('mediaRevealFile').disabled || document.getElementById('mediaCaptureTime').disabled"), false);
      await snapshot("media-recovery-relocated-real-ipc");
      const result = { videoId, retryId: slow.item.id, offlineIds: [offline.item.id, pdf.item.id], streamed: true, stopped: true, downloads: true, range: true, subtitleImport: true, notes: true, pdf: true, snapshot: true, douyinFixture: true, relocation: true, metadataPreserved: true };
      fs.writeFileSync(path.join(profile, "media-probe-result.json"), JSON.stringify(result));
      console.log("MEDIA_LIBRARY_OK " + JSON.stringify(result));
      server.closeAllConnections(); server.close(); app.exit(0);
    } catch (error) {
      console.error("MEDIA_PROBE_STATE", JSON.stringify(await invoke({ action: "list" }).catch(() => null)));
      console.error("MEDIA_PROBE_REQUESTS", JSON.stringify(mediaRequests));
      await snapshot("media-library-failure").catch(() => {}); console.error(error);
      server.closeAllConnections(); server.close(); app.exit(1);
    }
  });
});
server.listen(0, "127.0.0.1", () => require("../../electron/main.cjs"));
