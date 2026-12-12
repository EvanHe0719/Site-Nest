const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const { VideoResolver, parseDouyinShareText, douyinId, selectActiveVideo, inspectCurrentVideo, detailToCandidate, metadataFromHtml } = require("../../electron/media/video-resolver.cjs");
const { parseSubtitleText, parseSubtitles } = require("../../electron/media/subtitles.cjs");

const ID = "7561234567890123456";
const OTHER = "7561234567890123457";
const pageUrl = `https://www.douyin.com/video/${ID}`;
const mediaUrl = "https://v3.douyinvod.com/media/video.mp4?token=example";
const detail = (id = ID) => ({ aweme_id: id, desc: `视频 ${id}`, author: { nickname: "测试作者" }, video: { play_addr: { url_list: [mediaUrl] }, cover: { url_list: ["https://p3.douyinpic.com/cover.jpg"] }, duration: 31000 } });
const video = (overrides = {}) => ({ url: mediaUrl, paused: false, ended: false, visibleArea: 50000, height: 720, currentTime: 12, duration: 31, ...overrides });
const contents = (snapshot, url = pageUrl) => ({ getURL: () => url, isDestroyed: () => false, getUserAgent: () => "test-agent", session: {}, executeJavaScript: async () => ({ url, videos: [], data: [], ...snapshot }) });

test("Douyin share parser extracts copied text, modal links and short links", () => {
  assert.equal(parseDouyinShareText(`3.21 长按复制 ${pageUrl} 作者文案`), pageUrl);
  assert.equal(parseDouyinShareText("分享 https://v.douyin.com/AB_cd-12/，打开抖音"), "https://v.douyin.com/AB_cd-12/");
  assert.equal(douyinId(`https://www.douyin.com/?modal_id=${ID}`), ID);
  assert.equal(douyinId(`https://www.iesdouyin.com/share/video/${ID}/`), ID);
});

test("Douyin parser refuses spoofed domains, credentials, unsafe protocols and ambiguous links", () => {
  for (const url of [`https://www.douyin.com.evil.test/video/${ID}`, `https://www.douyin.com@evil.test/video/${ID}`, `https://user:password@www.douyin.com/video/${ID}`, `file://www.douyin.com/video/${ID}`, `javascript:${pageUrl}`, `https://www.douyin.com:8000/video/${ID}`, `https://v.douyin.com/%2f%2fevil.test`, "https://127.0.0.1/admin"]) {
    assert.throws(() => parseDouyinShareText(url), { code: "INVALID_SHARE_LINK" });
  }
  assert.throws(() => parseDouyinShareText(`${pageUrl} https://www.douyin.com/video/${OTHER}`), { code: "MULTIPLE_SHARE_LINKS" });
});

test("active video selection ignores invisible autoplay and mismatched SPA identity", () => {
  const expected = video({ sourceId: ID, paused: true });
  assert.equal(selectActiveVideo([video({ visibleArea: 0 }), video({ sourceId: OTHER }), expected], ID), expected);
  assert.equal(selectActiveVideo([video({ url: "https://example.com/login-decoration.mp4" }), expected], ID), expected, "an anonymous playing login animation cannot outrank the matching target player");
  assert.equal(selectActiveVideo([video({ paused: true, visibleArea: 100000 }), video({ currentTime: 9 })]).currentTime, 9);
});

test("page inspection collects only visible playback fields and loaded subtitle cues", () => {
  const element = { currentSrc: mediaUrl, src: "", poster: "", videoWidth: 1920, videoHeight: 1080, paused: false, ended: false, readyState: 4, currentTime: 6, duration: 30,
    getBoundingClientRect: () => ({ left: 0, right: 500, top: 0, bottom: 300 }), closest: () => null, querySelectorAll: () => [], textTracks: [{ language: "zh", label: "中文", cues: [{ startTime: 1, endTime: 2, text: "测试字幕" }] }] };
  const snapshot = vm.runInNewContext(`(${inspectCurrentVideo.toString()})()`, { document: { title: "测试视频", querySelector: () => null, querySelectorAll: selector => selector === "video" ? [element] : [] }, location: { href: pageUrl }, getComputedStyle: () => ({ visibility: "visible", display: "block", opacity: "1" }), innerWidth: 1000, innerHeight: 700 });
  assert.equal(snapshot.videos[0].visibleArea, 150000);
  assert.equal(snapshot.videos[0].subtitles[0].cues[0].text, "测试字幕");
  assert.equal(snapshot.title, "测试视频");
});

test("current Douyin React metadata recovers only matching aweme media and never serializes unrelated state", () => {
  const aweme = { awemeId: ID, desc: "运行时视频", authorInfo: { nickname: "作者" }, authenticationToken: "must-not-cross-boundary", video: { playAddr: [mediaUrl], duration: 2000, coverUrlList: ["https://p3.douyinpic.com/cover.jpg"], bitRateList: [{ gearName: "高清", playAddr: ["https://v3.douyinvod.com/high.mp4"] }] } };
  const element = { currentSrc: `blob:${pageUrl}`, poster: "", videoWidth: 1920, videoHeight: 1080, paused: false, ended: false, readyState: 4, currentTime: 1, duration: 2,
    getBoundingClientRect: () => ({ left: 0, right: 500, top: 0, bottom: 300 }), closest: () => null, querySelectorAll: () => [], textTracks: [] };
  const parent = { "__reactProps$fixture": { old: { ...aweme, awemeId: OTHER, video: { playAddr: ["https://v3.douyinvod.com/wrong.mp4"] } }, children: { props: { awemeInfo: aweme } } } };
  element.parentElement = parent;
  const loginAnimation = { ...element, currentSrc: "https://example.com/login-decoration.mp4", parentElement: null };
  Object.defineProperty(parent["__reactProps$fixture"], "secretGetter", { get() { throw new Error("Getter must never execute"); } });
  const context = { URL, document: { title: "测试视频", body: {}, documentElement: {}, querySelector: () => null, querySelectorAll: selector => selector === "video" ? [loginAnimation, element] : [] }, location: { href: pageUrl }, getComputedStyle: () => ({ visibility: "visible", display: "block", opacity: "1" }), innerWidth: 1000, innerHeight: 700 };
  const snapshot = vm.runInNewContext(`(${inspectCurrentVideo.toString()})()`, context);
  assert.equal(snapshot.data.length, 1);
  assert.doesNotMatch(snapshot.data[0], /must-not-cross-boundary|authenticationToken|wrong\.mp4/);
  const result = detailToCandidate(JSON.parse(snapshot.data[0]), ID);
  assert.equal(result.title, "运行时视频"); assert.equal(result.author, "作者"); assert.equal(result.formats[0].label, "高清");
  assert.ok(result.formats.some(format => format.url === mediaUrl));
  assert.equal(selectActiveVideo(snapshot.videos, ID).index, 1);
  aweme.awemeId = OTHER;
  const stale = vm.runInNewContext(`(${inspectCurrentVideo.toString()})()`, context);
  assert.equal(stale.data.length, 0, "a stale/preloaded React aweme cannot stand in for the current URL identity");
});

test("current visible video preserves in-app session and bounded title, current time and subtitles", async () => {
  const active = contents({ title: "<b>视频标题</b>", videos: [video({ sourceId: ID, subtitles: [{ language: "zh", cues: [{ start: 1, end: 2, text: "你好" }] }] })] });
  const candidate = await new VideoResolver({ now: () => 1234 }).resolve({ contents: active });
  assert.equal(candidate.sourceId, ID);
  assert.equal(candidate.title, "视频标题");
  assert.equal(candidate.currentTime, 12);
  assert.equal(candidate.formats[0].url, mediaUrl);
  assert.equal(candidate.session, active.session);
  assert.equal(candidate.requestHeaders.Referer, pageUrl);
  assert.equal(candidate.resolvedAt, 1234);
  assert.equal(candidate.subtitles[0].cues[0].text, "你好");
});

test("an unbound Douyin login animation is never returned as the requested video", async () => {
  const active = contents({ title: "正确的页面标题", videos: [video({ url: "https://example.com/login-decoration.mp4", duration: 2.6 })] });
  const resolver = new VideoResolver({ fetchFn: async () => new Response("<html>没有匹配元数据</html>") });
  await assert.rejects(resolver.resolve({ contents: active }), { code: "VIDEO_NOT_FOUND" });
});

test("generic current-page media works without accepting pasted arbitrary URL requests", async () => {
  const resolver = new VideoResolver();
  const result = await resolver.resolve({ contents: contents({ videos: [video()] }, "https://example.com/watch") });
  assert.match(result.id, /^web:/);
  await assert.rejects(resolver.resolve({ text: "https://example.com/watch" }), { code: "INVALID_SHARE_LINK" });
});

test("page navigation during inspection is rejected instead of downloading another video", async () => {
  let current = pageUrl;
  const active = contents({ videos: [video()] });
  active.getURL = () => current;
  active.executeJavaScript = async () => { current = `https://www.douyin.com/video/${OTHER}`; return { url: current, videos: [video()] }; };
  await assert.rejects(new VideoResolver().resolve({ contents: active }), { code: "PAGE_CHANGED" });
});

test("matching embedded metadata does not use the previous feed video's title or format", async () => {
  const active = contents({ videos: [video({ url: `blob:${pageUrl}`, sourceId: ID })], data: [JSON.stringify({ old: detail(OTHER), current: detail() })] });
  const result = await new VideoResolver().resolve({ contents: active });
  assert.equal(result.sourceId, ID);
  assert.equal(result.title, `视频 ${ID}`);
  assert.equal(result.formats[0].url, mediaUrl);
});

test("pasted short links follow bounded same-site redirects and decode RENDER_DATA", async () => {
  const calls = [];
  const session = {};
  const resolver = new VideoResolver({ getSession: () => session, fetchFn: async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1) return new Response(null, { status: 302, headers: { location: pageUrl } });
    return new Response(`<script id="RENDER_DATA">${encodeURIComponent(JSON.stringify({ aweme_detail: detail() }))}</script>`);
  } });
  const result = await resolver.resolve({ text: "文案 https://v.douyin.com/abc123/" });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.redirect, "manual");
  assert.equal(calls[0].options.credentials, "include");
  assert.equal(result.title, `视频 ${ID}`);
  assert.equal(result.session, session);
});

test("offsite short-link redirects are refused before requesting the destination", async () => {
  let calls = 0;
  const resolver = new VideoResolver({ fetchFn: async () => { calls += 1; return new Response(null, { status: 302, headers: { location: "http://127.0.0.1/admin" } }); } });
  await assert.rejects(resolver.resolve({ text: "https://v.douyin.com/abc123/" }), { code: "UNSAFE_REDIRECT" });
  assert.equal(calls, 1);
});

test("short-link loops terminate after the redirect limit", async () => {
  let calls = 0;
  const resolver = new VideoResolver({ fetchFn: async () => { calls += 1; return new Response(null, { status: 302, headers: { location: "https://v.douyin.com/loop123/" } }); } });
  await assert.rejects(resolver.resolve({ text: "https://v.douyin.com/loop123/" }), { code: "TOO_MANY_REDIRECTS" });
  assert.equal(calls, 6);
});

test("detail endpoint uses requested identity and ignores unrelated active tab", async () => {
  let inspected = false;
  const active = contents({ videos: [video()] }, `https://www.douyin.com/video/${OTHER}`);
  active.executeJavaScript = async () => { inspected = true; return {}; };
  const resolver = new VideoResolver({ fetchFn: async url => {
    assert.equal(url, `https://www.douyin.com/aweme/v1/web/aweme/detail/?aweme_id=${ID}`);
    return Response.json({ aweme_detail: detail() });
  } });
  const result = await resolver.resolve({ text: pageUrl, contents: active });
  assert.equal(result.sourceId, ID);
  assert.equal(inspected, false);
});

test("detail format metadata normalizes qualities and subtitle URLs without executing scripts", () => {
  const data = detail();
  data.video.bit_rate = [{ play_addr: { height: 1080, url_list: ["https://v3.douyinvod.com/high.mp4"] } }];
  data.video.cla_info = { caption_infos: [{ LanguageCodeName: "zh", LanguageName: "中文", url: "https://v3.douyinvod.com/sub.vtt" }] };
  const result = detailToCandidate(data, ID);
  assert.equal(result.formats[0].label, "1080p");
  assert.equal(result.subtitles[0].language, "zh");
  assert.equal(result.duration, 31);
  assert.equal(metadataFromHtml('<script id="RENDER_DATA">process.exit()</script>', ID), null);
});

test("protected playback and generic segmented media return specific useful errors", async () => {
  const resolver = new VideoResolver();
  await assert.rejects(resolver.resolve({ contents: contents({ videos: [video({ drm: true })] }) }), { code: "DRM_VIDEO" });
  await assert.rejects(resolver.resolve({ contents: contents({ videos: [video({ url: "blob:https://example.com/abc" })] }, "https://example.com/watch") }), { code: "SEGMENTED_VIDEO" });
});

test("resolver cancellation interrupts a hanging fetch and removes internal network error text", async () => {
  const controller = new AbortController();
  const pending = new VideoResolver({ fetchFn: () => new Promise(() => {}) }).resolve({ text: "https://v.douyin.com/abc123/", signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { code: "CANCELLED" });
  const resolver = new VideoResolver({ fetchFn: async () => { const error = new Error("secret cookie or signed URL"); error.code = "ECONNRESET"; throw error; } });
  await assert.rejects(resolver.resolve({ text: "https://v.douyin.com/abc123/" }), error => error.code === "RESOLVE_FAILED" && !error.message.includes("secret"));
});

test("oversized fetched metadata is rejected without keeping the response body", async () => {
  const resolver = new VideoResolver({ fetchFn: async () => new Response("small", { headers: { "content-length": "9000000" } }) });
  await assert.rejects(resolver.resolve({ text: "https://v.douyin.com/abc123/" }), { code: "RESPONSE_TOO_LARGE" });
});

test("streamed oversized metadata is rejected even without a content-length header", async () => {
  let cancelled = false;
  const stream = new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(1024 * 1024)); }, cancel() { cancelled = true; } });
  const resolver = new VideoResolver({ fetchFn: async () => new Response(stream) });
  await assert.rejects(resolver.resolve({ text: "https://v.douyin.com/abc123/" }), { code: "RESPONSE_TOO_LARGE" });
  assert.equal(cancelled, true);
});

test("cancelled DOM inspection returns promptly without requiring page script completion", async () => {
  const controller = new AbortController();
  const active = contents({});
  active.executeJavaScript = () => new Promise(() => {});
  const promise = new VideoResolver().resolve({ contents: active, signal: controller.signal });
  controller.abort();
  await assert.rejects(promise, { code: "CANCELLED" });
});

test("subtitle import preserves SRT and VTT timing, removes markup and cue metadata", () => {
  const result = parseSubtitleText("WEBVTT\n\nNOTE metadata\nignored\n\n1\n00:00:01.250 --> 00:00:03.000 align:start\n<c.green>你好</c> &amp; 世界\n\n2\n00:01:02.000 --> 00:01:03.000\n第二段");
  assert.equal(result.text, "[0:01] 你好 & 世界\n[1:02] 第二段");
  assert.deepEqual(result.cues[0], { seconds: 1.25, text: "你好 & 世界" });
  assert.equal(result.truncated, false);
  assert.equal(parseSubtitleText("1\n00:00:01,500 --> 00:00:03,000\nSRT 字幕").cues[0].seconds, 1.5);
});

test("subtitle import accepts plain transcript but rejects oversized or malformed content", () => {
  assert.equal(parseSubtitleText("<b>字幕文字</b>\n下一行").text, "字幕文字\n下一行");
  assert.throws(() => parseSubtitleText("x".repeat(2 * 1024 * 1024 + 1)), /2 MB/);
  assert.throws(() => parseSubtitleText("x".repeat(120001)), /12 万字/);
  assert.throws(() => parseSubtitleText("1\ninvalid --> unknown\ntext"), /时间轴/);
  assert.equal(parseSubtitles('[{"start":1,"end":2,"text":"json"}]')[0].text, "json");
  assert.throws(() => parseSubtitleText(JSON.stringify(Array.from({ length: 12001 }, () => ({ start: 1, end: 2, text: "x" })))), /条目过多/);
  const longCue = "x".repeat(3000);
  assert.equal(parseSubtitleText(`1\n00:00:01,500 --> 00:00:03,000\n${longCue}`).cues[0].text, longCue);
  assert.throws(() => parseSubtitleText(`1\n00:00:01,500 --> 00:00:03,000\n${"x".repeat(120001)}`), /12 万字/);
});
