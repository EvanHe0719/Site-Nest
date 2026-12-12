const { createHash } = require("node:crypto");
const { cleanText, normalizeCues } = require("./subtitles.cjs");

const PAGE_HOSTS = new Set(["douyin.com", "www.douyin.com", "v.douyin.com", "iesdouyin.com", "www.iesdouyin.com"]);
const MAX_RESPONSE_BYTES = 6 * 1024 * 1024;
const TIMEOUT_MS = 15000;

function resolverError(code, message) {
  const error = new Error(message);
  error.code = code;
  error.isVideoResolverError = true;
  return error;
}

function safeHttpUrl(value) {
  try {
    if (typeof value !== "string" || value.length > 12000 || /[\u0000-\u0020\\]/.test(value)) return "";
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || !url.hostname) return "";
    url.hash = "";
    return url.href;
  } catch { return ""; }
}

function isDouyinUrl(value) {
  const valid = safeHttpUrl(value);
  if (!valid) return false;
  const url = new URL(valid);
  return PAGE_HOSTS.has(url.hostname) && (!url.port || url.port === "443" || url.port === "80");
}

function douyinId(value) {
  if (!isDouyinUrl(value)) return "";
  const url = new URL(value);
  const queryId = url.searchParams.get("modal_id") || url.searchParams.get("aweme_id");
  if (/^\d{8,25}$/.test(queryId || "")) return queryId;
  return url.pathname.match(/\/(?:share\/)?video\/(\d{8,25})(?:\/|$)/)?.[1] || "";
}

function parseDouyinShareText(text) {
  const value = String(text || "").trim();
  if (!value || value.length > 12000) throw resolverError("INVALID_SHARE_LINK", "请粘贴抖音视频链接或完整分享文字");
  if (/^(?:javascript|data|file|ftp):/i.test(value)) throw resolverError("INVALID_SHARE_LINK", "请粘贴 HTTP 或 HTTPS 抖音视频链接");
  const matches = value.match(/https?:\/\/[^\s<>"'`，。！？；：、（）【】《》“”‘’「」『』]+/gi) || [];
  const links = [];
  for (const match of matches) {
    const url = match.replace(/[，。！？；：、）】》〉”’」』,;!?)\]]+$/g, "");
    if (!isDouyinUrl(url)) continue;
    const parsed = new URL(url);
    if (douyinId(url) || parsed.hostname === "v.douyin.com" && /^\/[A-Za-z0-9_-]{3,100}\/?$/.test(parsed.pathname)) links.push(url);
  }
  const unique = [...new Set(links)];
  if (!unique.length) throw resolverError("INVALID_SHARE_LINK", "没有找到有效的抖音视频链接，请复制视频的分享链接");
  if (unique.length > 1) throw resolverError("MULTIPLE_SHARE_LINKS", "一次请粘贴一个抖音视频链接");
  return unique[0];
}

function canonicalDouyinUrl(id) { return `https://www.douyin.com/video/${id}`; }

// This function is serialized into the selected WebContents. Its result remains untrusted.
function inspectCurrentVideo() {
  const bounded = (value, length = 2000) => String(value || "").slice(0, length);
  const meta = name => document.querySelector(`meta[property="${name}"],meta[name="${name}"]`)?.content || "";
  const videoElements = [...document.querySelectorAll("video")].slice(0, 80);
  const videos = videoElements.map((video, index) => {
    const rect = video.getBoundingClientRect();
    const style = getComputedStyle(video);
    const visibleWidth = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(0, rect.left));
    const visibleHeight = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(0, rect.top));
    const visibleArea = style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0 ? 0 : visibleWidth * visibleHeight;
    const card = video.closest("[data-aweme-id],[data-item-id],[data-e2e='feed-active-video'],[data-e2e='feed-video'],[data-e2e='recommend-list-item']");
    const link = card?.querySelector('a[href*="/video/"],a[href*="modal_id="]');
    const tracks = [...video.querySelectorAll("track")].slice(0, 10).map(track => ({ url: track.src, language: track.srclang, label: track.label }));
    for (const track of [...video.textTracks].slice(0, 10)) {
      let cues = [];
      try { cues = [...(track.cues || [])].slice(0, 12000).map(cue => ({ start: cue.startTime, end: cue.endTime, text: bounded(cue.text) })); } catch { /* Track may be unavailable cross-origin. */ }
      if (cues.length) tracks.push({ language: track.language, label: track.label, cues });
    }
    return { index, url: bounded(video.currentSrc || video.src, 12000), poster: bounded(video.poster, 12000), width: video.videoWidth, height: video.videoHeight,
      paused: video.paused, ended: video.ended, readyState: video.readyState, visibleArea, drm: Boolean(video.mediaKeys),
      currentTime: video.currentTime, duration: Number.isFinite(video.duration) ? video.duration : 0,
      sourceId: bounded(card?.getAttribute("data-aweme-id") || card?.getAttribute("data-item-id"), 30), sourceUrl: bounded(link?.href, 12000),
      title: bounded(card?.querySelector('[data-e2e="video-desc"]')?.textContent), author: bounded(card?.querySelector('[data-e2e="video-author-name"]')?.textContent), subtitles: tracks };
  });
  const data = [];
  for (const script of [...document.querySelectorAll('script#RENDER_DATA,script#__NEXT_DATA__,script#__UNIVERSAL_DATA_FOR_REHYDRATION__,script[type="application/ld+json"]')].slice(0, 15)) {
    const text = script.textContent || "";
    if (text.length && text.length <= 4 * 1024 * 1024) data.push(text);
  }
  // Douyin's playing element can use a blob while its own React props contain the
  // direct file. Read only the current player's ancestors and match the URL's ID;
  // adjacent/preloaded feed videos must never supply metadata for this request.
  let expectedId = "";
  try {
    const page = new URL(location.href);
    if (["douyin.com", "www.douyin.com"].includes(page.hostname)) expectedId = page.searchParams.get("modal_id") || page.pathname.match(/\/video\/(\d{8,25})(?:\/|$)/)?.[1] || "";
  } catch { /* Generic pages use normal HTML video discovery only. */ }
  if (/^\d{8,25}$/.test(expectedId)) {
    const activeCandidates = videos.filter(video => video.visibleArea > 0 && (!video.sourceId || video.sourceId === expectedId))
      .sort((a, b) => Number(b.paused === false && !b.ended) - Number(a.paused === false && !a.ended) || b.visibleArea - a.visibleArea).slice(0, 6);
    const own = (object, key) => object && typeof object === "object" ? Object.getOwnPropertyDescriptor(object, key)?.value : undefined;
    const address = value => {
      const urls = typeof value === "string" ? [value] : Array.isArray(value) ? value : own(value, "url_list") || own(value, "urlList") || [own(value, "url") || own(value, "src")];
      return { url_list: (Array.isArray(urls) ? urls : []).filter(url => typeof url === "string").slice(0, 4).map(url => bounded(url, 12000)), height: Number(own(value, "height")) || 0 };
    };
    let matched = false;
    for (const active of activeCandidates) {
    const queue = []; const seen = new Set();
    let node = videoElements[active.index];
    for (let depth = 0; node && depth < 9; depth += 1, node = node.parentElement) {
      if (node === document.body || node === document.documentElement) break;
      for (const key of Object.keys(node).filter(key => /^__(?:reactFiber|reactProps|reactInternalInstance)\$/.test(key)).slice(0, 3)) {
        const value = own(node, key);
        if (key.startsWith("__reactProps")) queue.push({ value, depth: 0 });
        else for (const name of ["memoizedProps", "pendingProps"]) queue.push({ value: own(value, name), depth: 0 });
      }
    }
    for (let index = 0; index < queue.length && index < 6000; index += 1) {
      const { value, depth } = queue[index];
      if (!value || typeof value !== "object" || seen.has(value) || depth > 8) continue;
      seen.add(value);
      const id = bounded(own(value, "aweme_id") || own(value, "awemeId"), 30);
      const video = own(value, "video");
      if (id === expectedId && video && typeof video === "object") {
        const author = own(value, "author") || own(value, "authorInfo");
        const rates = own(video, "bit_rate") || own(video, "bitRate") || own(video, "bitRateList");
        const captions = own(own(video, "cla_info") || own(video, "claInfo") || own(value, "claInfo"), "caption_infos") || own(own(value, "claInfo"), "captionInfos");
        data.unshift(JSON.stringify({ aweme_id: id, desc: bounded(own(value, "desc") || own(value, "itemTitle"), 1000), author: { nickname: bounded(own(author, "nickname"), 100) },
          video: { duration: Number(own(video, "duration")) || 0, width: Number(own(video, "width")) || 0, height: Number(own(video, "height")) || 0,
            is_drm: Boolean(own(video, "is_drm") || own(video, "drm_type") || own(video, "drmType") || own(video, "drm_info")),
            play_addr: address(own(video, "play_addr") || own(video, "playAddr")), download_addr: address(own(video, "download_addr") || own(video, "downloadAddr")),
            cover: address(own(video, "coverUrlList") || own(video, "originCoverUrlList") || own(video, "cover")),
            bit_rate: (Array.isArray(rates) ? rates : []).slice(0, 20).map(rate => ({ gear_name: bounded(own(rate, "gear_name") || own(rate, "gearName"), 80), play_addr: address(own(rate, "play_addr") || own(rate, "playAddr")) })),
            subtitle_infos: (Array.isArray(captions) ? captions : []).slice(0, 10).map(caption => ({ url: bounded(own(caption, "url") || own(caption, "Url"), 12000), language: bounded(own(caption, "language") || own(caption, "LanguageCodeName"), 40) })) } }));
        active.sourceId = expectedId;
        matched = true;
        break;
      }
      for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value)).slice(0, 120)) {
        if (["return", "_owner", "stateNode", "alternate", "parent", "window", "document", "authenticationToken", "cookie", "cookies"].includes(key)) continue;
        const child = descriptor.value;
        if (child && typeof child === "object" && queue.length < 7500) queue.push({ value: child, depth: depth + 1 });
      }
    }
    if (matched) break;
    }
  }
  return { url: location.href, title: bounded(meta("og:title") || document.title), author: bounded(meta("author")), thumbnail: bounded(meta("og:image"), 12000), videos, data };
}

function selectActiveVideo(videos, expectedId = "") {
  return (Array.isArray(videos) ? videos : []).filter(video => video && Number(video.visibleArea) > 0 && (!expectedId || !(video.sourceId || douyinId(video.sourceUrl)) || (video.sourceId || douyinId(video.sourceUrl)) === expectedId))
    .sort((a, b) => {
      const score = video => (video.paused === false && !video.ended ? 1e12 : 0) + (expectedId && (video.sourceId || douyinId(video.sourceUrl)) === expectedId ? 1e14 : 0) + Math.min(1e9, Number(video.visibleArea) || 0);
      return score(b) - score(a);
    })[0] || null;
}

function parseEmbeddedData(text) {
  if (typeof text !== "string" || text.length > MAX_RESPONSE_BYTES) return null;
  for (const value of [text, (() => { try { return decodeURIComponent(text); } catch { return ""; } })()]) {
    try { return JSON.parse(value); } catch { /* Only parse JSON; never execute site scripts. */ }
  }
  return null;
}

function findAwemeDetail(data, expectedId) {
  const queue = [data];
  const seen = new Set();
  for (let index = 0; index < queue.length && index < 20000; index += 1) {
    const value = queue[index];
    if (!value || typeof value !== "object" || seen.has(value)) continue;
    seen.add(value);
    const id = String(value.aweme_id || value.awemeId || "");
    if (id === expectedId && value.video && typeof value.video === "object") return value;
    for (const child of Object.values(value).slice(0, 300)) if (child && typeof child === "object" && queue.length < 25000) queue.push(child);
  }
  return null;
}

function normalizeSubtitles(values) {
  const seen = new Set();
  return (Array.isArray(values) ? values : []).slice(0, 30).flatMap(item => {
    if (!item || typeof item !== "object") return [];
    const url = safeHttpUrl(item.url || item.Url || item.url_list?.[0]);
    const cues = normalizeCues(item.cues);
    if (!url && !cues.length) return [];
    const language = cleanText(item.language || item.lang || item.LanguageCodeName || item.LanguageCode || "und", 40);
    const key = `${language}:${url}:${cues.length}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ language, label: cleanText(item.label || item.LanguageName || language, 100), ...(url ? { url } : {}), ...(cues.length ? { cues } : {}) }];
  });
}

function detailToCandidate(detail, expectedId) {
  if (!detail || String(detail.aweme_id || detail.awemeId) !== expectedId) return null;
  const video = detail.video || {};
  if (video.is_drm || video.drm_type || video.drmType || video.drm_info || video.drmInfo) throw resolverError("DRM_VIDEO", "该视频使用受保护的播放方式，无法保存");
  const formats = [];
  const seen = new Set();
  const add = (address, label, height) => {
    const list = Array.isArray(address) ? address : address?.url_list || address?.urlList || [address?.url || address?.src || address];
    for (const value of list) {
      const url = safeHttpUrl(value);
      if (!url || seen.has(url) || /\.(?:m3u8|mpd)(?:[?#]|$)/i.test(url)) continue;
      seen.add(url);
      formats.push({ id: `format-${formats.length + 1}`, label: cleanText(label || (height ? `${height}p` : "原始画质"), 80), url, mime: "video/mp4", extension: "mp4" });
      break;
    }
  };
  for (const bitrate of (video.bit_rate || video.bitRate || []).slice(0, 20)) {
    const address = bitrate.play_addr || bitrate.playAddr;
    add(address, address?.height ? `${address.height}p` : bitrate.gear_name || bitrate.gearName, address?.height);
  }
  add(video.play_addr || video.playAddr, "原始画质", video.height);
  add(video.download_addr || video.downloadAddr, "可下载画质", video.height);
  const thumbnail = safeHttpUrl((video.cover || video.origin_cover || video.originCover)?.url_list?.[0] || (video.cover || video.originCover)?.urlList?.[0]);
  return { id: `douyin:${expectedId}`, sourceId: expectedId, sourceUrl: canonicalDouyinUrl(expectedId), title: cleanText(detail.desc || detail.title || `抖音视频 ${expectedId}`, 300),
    author: cleanText(detail.author?.nickname || detail.author?.unique_id, 100), thumbnail, formats,
    duration: Math.max(0, Number(video.duration || detail.duration) / 1000 || 0), currentTime: 0,
    subtitles: normalizeSubtitles(video.cla_info?.caption_infos || video.claInfo?.captionInfos || video.subtitle_infos || video.subtitleInfos || []) };
}

function metadataFromHtml(html, expectedId) {
  for (const match of String(html || "").matchAll(/<script\b[^>]*(?:id\s*=\s*["'](?:RENDER_DATA|__NEXT_DATA__|__UNIVERSAL_DATA_FOR_REHYDRATION__)["']|type\s*=\s*["']application\/json["'])[^>]*>([\s\S]*?)<\/script>/gi)) {
    const detail = findAwemeDetail(parseEmbeddedData(match[1]), expectedId);
    if (detail) return detailToCandidate(detail, expectedId);
  }
  return null;
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw resolverError("CANCELLED", "已取消视频识别");
}

async function bounded(promise, signal, milliseconds = TIMEOUT_MS) {
  throwIfAborted(signal);
  let timer;
  let abort;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(resolverError("RESOLVE_TIMEOUT", "视频识别超时，请稍后重试或打开视频后再识别")), milliseconds);
      abort = () => reject(resolverError("CANCELLED", "已取消视频识别"));
      signal?.addEventListener("abort", abort, { once: true });
    })]);
  } finally { clearTimeout(timer); if (abort) signal?.removeEventListener("abort", abort); }
}

async function readResponseText(response, signal) {
  if (Number(response.headers?.get?.("content-length")) > MAX_RESPONSE_BYTES) throw resolverError("RESPONSE_TOO_LARGE", "视频信息过大，无法安全识别");
  if (!response.body?.getReader) {
    const text = await bounded(response.text(), signal);
    if (Buffer.byteLength(text) > MAX_RESPONSE_BYTES) throw resolverError("RESPONSE_TOO_LARGE", "视频信息过大，无法安全识别");
    return text;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await bounded(reader.read(), signal);
      if (done) break;
      length += value.byteLength;
      if (length > MAX_RESPONSE_BYTES) throw resolverError("RESPONSE_TOO_LARGE", "视频信息过大，无法安全识别");
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally { await reader.cancel().catch(() => {}); }
}

class VideoResolver {
  constructor({ getSession, fetchFn, now = Date.now } = {}) {
    this.getSession = getSession;
    this.fetchFn = fetchFn;
    this.now = now;
  }

  async fetchPage(url, session, signal, headers = {}) {
    // Electron's fetch cancels manual redirects without exposing Location. ClientRequest
    // lets the main process validate each redirect before Chromium follows it.
    if (!this.fetchFn && process.versions.electron) return this.fetchElectronPage(url, session, signal, headers);
    let current = url;
    const fetchFn = this.fetchFn || session?.fetch?.bind(session);
    if (!fetchFn) throw resolverError("SESSION_UNAVAILABLE", "请先在栖页中打开抖音视频后重试");
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      throwIfAborted(signal);
      if (!isDouyinUrl(current)) throw resolverError("UNSAFE_REDIRECT", "视频链接跳转到了不支持的网站");
      const response = await bounded(fetchFn(current, { method: "GET", redirect: "manual", credentials: "include", signal, headers }), signal);
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers?.get?.("location");
        await response.body?.cancel?.().catch(() => {});
        if (!location || redirects === 5) throw resolverError("TOO_MANY_REDIRECTS", "视频链接跳转异常，请复制原视频链接后重试");
        try { current = new URL(location, current).href; } catch { throw resolverError("UNSAFE_REDIRECT", "视频链接跳转异常"); }
        continue;
      }
      if (!response.ok) throw resolverError("VIDEO_UNAVAILABLE", "视频暂时无法访问，请在栖页中打开并播放后重试");
      return { url: current, text: await readResponseText(response, signal) };
    }
    throw resolverError("TOO_MANY_REDIRECTS", "视频链接跳转异常");
  }

  async fetchElectronPage(url, session, signal, headers) {
    if (!session) throw resolverError("SESSION_UNAVAILABLE", "请先在栖页中打开抖音视频后重试");
    if (!isDouyinUrl(url)) throw resolverError("UNSAFE_REDIRECT", "视频链接跳转到了不支持的网站");
    throwIfAborted(signal);
    const { net } = require("electron");
    return bounded(new Promise((resolve, reject) => {
      const request = net.request({ url, session, method: "GET", redirect: "manual", credentials: "include", headers, cache: "no-store" });
      let current = url, redirects = 0, settled = false;
      const finish = (error, result) => {
        if (settled) return;
        settled = true; signal?.removeEventListener("abort", abort);
        if (error) { reject(error); request.abort(); } else resolve(result);
      };
      const abort = () => finish(resolverError("CANCELLED", "已取消视频识别"));
      signal?.addEventListener("abort", abort, { once: true });
      request.on("redirect", (_status, _method, destination) => {
        if (!isDouyinUrl(destination)) return finish(resolverError("UNSAFE_REDIRECT", "视频链接跳转到了不支持的网站"));
        if (++redirects > 5) return finish(resolverError("TOO_MANY_REDIRECTS", "视频链接跳转异常，请复制原视频链接后重试"));
        current = destination;
        request.followRedirect();
      });
      request.once("error", error => finish(error));
      request.on("response", response => {
        if (response.statusCode < 200 || response.statusCode >= 300) return finish(resolverError("VIDEO_UNAVAILABLE", "视频暂时无法访问，请在栖页中打开并播放后重试"));
        if (Number(response.headers["content-length"]?.[0]) > MAX_RESPONSE_BYTES) return finish(resolverError("RESPONSE_TOO_LARGE", "视频信息过大，无法安全识别"));
        const chunks = []; let size = 0;
        response.on("data", chunk => {
          if (settled) return;
          size += chunk.length;
          if (size > MAX_RESPONSE_BYTES) return finish(resolverError("RESPONSE_TOO_LARGE", "视频信息过大，无法安全识别"));
          chunks.push(Buffer.from(chunk));
        });
        response.once("error", error => finish(error));
        response.once("aborted", () => finish(resolverError("RESOLVE_FAILED", "视频信息读取中断，请重试")));
        response.once("end", () => finish(null, { url: current, text: Buffer.concat(chunks).toString("utf8") }));
      });
      if (signal?.aborted) abort(); else request.end();
    }), signal);
  }

  async resolve({ text = "", contents, signal } = {}) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) controller.abort();
    const timer = setTimeout(cancel, TIMEOUT_MS);
    try {
      return await this.resolveInternal({ text, contents, signal: controller.signal });
    } catch (error) {
      if (signal?.aborted) throw resolverError("CANCELLED", "已取消视频识别");
      if (controller.signal.aborted) throw resolverError("RESOLVE_TIMEOUT", "视频识别超时，请在栖页中打开视频后重试");
      if (error?.isVideoResolverError) throw error;
      throw resolverError("RESOLVE_FAILED", "暂时无法识别视频，请在栖页中打开并播放后重试");
    } finally { clearTimeout(timer); controller.abort(); signal?.removeEventListener("abort", cancel); }
  }

  async resolveInternal({ text, contents, signal }) {
    throwIfAborted(signal);
    const active = contents && !contents.isDestroyed?.() ? contents : null;
    const pageUrl = safeHttpUrl(active?.getURL?.() || "");
    const session = active?.session || this.getSession?.(active);
    let sourceUrl = text ? parseDouyinShareText(text) : pageUrl;
    if (!sourceUrl) throw resolverError("NO_ACTIVE_PAGE", "请先打开含有视频的网页");
    let expectedId = douyinId(sourceUrl);
    const requestHeaders = {};
    const userAgent = active?.getUserAgent?.();
    if (typeof userAgent === "string" && !/[\r\n]/.test(userAgent)) requestHeaders["User-Agent"] = userAgent.slice(0, 1000);
    let candidate;
    let selected;
    let snapshot;
    if (text && !expectedId) {
      const page = await this.fetchPage(sourceUrl, session, signal, requestHeaders);
      expectedId = douyinId(page.url);
      if (!expectedId) throw resolverError("VIDEO_LINK_REQUIRED", "该分享链接未指向单个视频，请打开视频后重新复制链接");
      sourceUrl = canonicalDouyinUrl(expectedId);
      candidate = metadataFromHtml(page.text, expectedId);
    }
    if (active && (!text || expectedId && expectedId === douyinId(pageUrl))) {
      snapshot = await bounded(active.executeJavaScript(`(${inspectCurrentVideo.toString()})()`, true), signal);
      const afterUrl = safeHttpUrl(active.getURL());
      if (afterUrl !== pageUrl || safeHttpUrl(snapshot?.url) !== pageUrl) throw resolverError("PAGE_CHANGED", "视频页面已切换，请重新识别当前视频");
      selected = selectActiveVideo(snapshot.videos, expectedId);
      if (selected?.drm) throw resolverError("DRM_VIDEO", "该视频使用受保护的播放方式，无法保存");
      if (!expectedId && isDouyinUrl(pageUrl)) expectedId = /^\d{8,25}$/.test(selected?.sourceId || "") ? selected.sourceId : douyinId(selected?.sourceUrl);
      if (expectedId) {
        sourceUrl = canonicalDouyinUrl(expectedId);
        for (const data of (Array.isArray(snapshot.data) ? snapshot.data : []).slice(0, 15)) {
          const detail = findAwemeDetail(parseEmbeddedData(data), expectedId);
          if (detail) { candidate = detailToCandidate(detail, expectedId); break; }
        }
      }
      const visibleUrl = safeHttpUrl(selected?.url);
      const visibleMatchesIdentity = !isDouyinUrl(pageUrl) || Boolean(expectedId && (selected?.sourceId === expectedId || candidate?.formats?.some(format => format.url === visibleUrl)));
      if (visibleMatchesIdentity && visibleUrl && !/\.(?:m3u8|mpd)(?:[?#]|$)/i.test(visibleUrl)) {
        const extension = /\.webm(?:[?#]|$)/i.test(visibleUrl) ? "webm" : "mp4";
        candidate ||= { id: expectedId ? `douyin:${expectedId}` : `web:${createHash("sha256").update(sourceUrl).digest("hex").slice(0, 24)}`, sourceId: expectedId || "", sourceUrl,
          title: cleanText(selected.title || snapshot.title || "网页视频", 300), author: cleanText(selected.author || snapshot.author, 100), thumbnail: safeHttpUrl(selected.poster || snapshot.thumbnail), formats: [], subtitles: [] };
        const height = Math.max(0, Math.min(8640, Math.round(Number(selected.height) || 0)));
        if (!candidate.formats.some(format => format.url === visibleUrl)) candidate.formats.unshift({ id: "current", label: height ? `当前播放 · ${height}p` : "当前播放画质", url: visibleUrl, mime: `video/${extension}`, extension });
      }
    }
    if (!candidate?.formats?.length && expectedId) {
      requestHeaders.Referer = canonicalDouyinUrl(expectedId);
      try {
        const result = await this.fetchPage(`https://www.douyin.com/aweme/v1/web/aweme/detail/?aweme_id=${expectedId}`, session, signal, requestHeaders);
        const detail = findAwemeDetail(parseEmbeddedData(result.text), expectedId);
        if (detail) candidate = detailToCandidate(detail, expectedId);
      } catch (error) {
        if (["CANCELLED", "RESOLVE_TIMEOUT", "DRM_VIDEO"].includes(error.code)) throw error;
      }
      if (!candidate?.formats?.length) {
        const page = await this.fetchPage(canonicalDouyinUrl(expectedId), session, signal, requestHeaders);
        candidate = metadataFromHtml(page.text, expectedId);
      }
    }
    throwIfAborted(signal);
    if (!candidate?.formats?.length) {
      if (selected?.url?.startsWith("blob:") || /\.(?:m3u8|mpd)(?:[?#]|$)/i.test(selected?.url || "")) throw resolverError("SEGMENTED_VIDEO", "当前视频使用分段播放，暂未找到可直接保存的视频文件；抖音视频可尝试复制分享链接识别");
      throw resolverError("VIDEO_NOT_FOUND", expectedId ? "暂未取得视频文件，请先在栖页中打开抖音、完成网页验证并播放该视频后重试" : "没有找到可保存的当前视频，请开始播放后重试");
    }
    const selectedMatchesIdentity = !isDouyinUrl(pageUrl) || Boolean(expectedId && (selected?.sourceId === expectedId || candidate.formats.some(format => format.url === safeHttpUrl(selected?.url))));
    candidate.currentTime = selectedMatchesIdentity ? Math.max(0, Number(selected?.currentTime) || 0) : 0;
    candidate.duration = Math.max(0, Number(selectedMatchesIdentity && selected?.duration || candidate.duration) || 0);
    candidate.subtitles = normalizeSubtitles([...(selectedMatchesIdentity && selected?.subtitles || []), ...candidate.subtitles]);
    candidate.formats = candidate.formats.slice(0, 20);
    candidate.session = session;
    candidate.requestHeaders = { ...requestHeaders, Referer: candidate.sourceUrl };
    candidate.resolvedAt = this.now();
    return candidate;
  }
}

module.exports = { VideoResolver, safeHttpUrl, isDouyinUrl, douyinId, parseDouyinShareText, inspectCurrentVideo, selectActiveVideo, parseEmbeddedData, findAwemeDetail, detailToCandidate, metadataFromHtml };
