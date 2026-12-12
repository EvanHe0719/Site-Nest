const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { Readable } = require("node:stream");
const { classifyPageForAI } = require("../companion/content-guard.cjs");

function offlineExtractionScript() {
  return `(() => {
    const excluded = 'script,style,noscript,input,textarea,select,button,[contenteditable],[hidden],[aria-hidden="true"],[data-qiye-companion-host],[data-qiye-translation-ui]';
    const root = document.querySelector('article, main, [role="main"]') || document.body;
    if (!root) return { title: document.title, text: '', truncated: false };
    const visibility = new WeakMap();
    const visible = element => {
      if (!element) return true;
      if (visibility.has(element)) return visibility.get(element);
      const style = getComputedStyle(element);
      const result = style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0 && visible(element.parentElement);
      visibility.set(element, result); return result;
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const parts = []; let total = 0, nodes = 0, node;
    while ((node = walker.nextNode()) && nodes++ < 100000 && total < 120000) {
      const parent = node.parentElement;
      if (!parent || parent.closest(excluded) || !parent.getClientRects().length) continue;
      if (!visible(parent)) continue;
      const text = String(node.nodeValue || '').replace(/\\s+/g, ' ').trim();
      if (!text) continue;
      const part = text.slice(0, 120000 - total); parts.push(part); total += part.length + 1;
    }
    return { title: String(document.title || '').slice(0, 500), text: parts.join('\\n'), truncated: Boolean(node) };
  })()`;
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function snapshotHtml({ title, text, sourceUrl, savedAt, truncated }) {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${escapeHtml(title)}</title><style>body{font:17px/1.8 system-ui,sans-serif;max-width:850px;margin:50px auto;padding:0 24px;color:#233b36}h1{font-size:28px}.meta{font-size:13px;color:#64716e;word-break:break-all}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>${escapeHtml(title)}</h1><p class="meta">来源：${escapeHtml(sourceUrl)}<br>保存于 ${escapeHtml(savedAt)} · 静态文字快照${truncated ? " · 超出 120,000 字的部分未保存" : ""}</p><pre>${escapeHtml(text)}</pre></html>`;
}

async function saveOfflinePage({ contents, format, directory, store, workspaceId = "personal" }) {
  if (!["pdf", "snapshot"].includes(format)) throw new Error("请选择 PDF 或文字快照");
  if (!contents || contents.isDestroyed()) throw new Error("请先打开要保存的网页");
  const originalUrl = contents.getURL();
  const classification = classifyPageForAI(originalUrl);
  if (!classification.allowed) throw new Error("当前页面不支持离线保存");
  const unchanged = () => {
    if (contents.isDestroyed() || contents.getURL() !== originalUrl) throw new Error("网页已切换，请在目标页面重新保存");
  };
  const data = await contents.executeJavaScript(offlineExtractionScript(), true);
  unchanged();
  const title = String(data.title || contents.getTitle() || "离线网页").slice(0, 500);
  let text = String(data.text || "").slice(0, 120000);
  if (!text.trim() && format === "snapshot") throw new Error("当前页面没有可保存的正文，请尝试 PDF");
  const truncated = data.truncated === true;
  if (truncated) text += "\n\n[正文超过 120,000 字，文字快照与搜索仅保留前半部分。]";
  const id = randomUUID();
  const savedAt = new Date().toISOString();
  const filePath = path.join(directory, `${id}.${format === "pdf" ? "pdf" : "html"}`);
  const buffer = format === "pdf"
    ? await contents.printToPDF({ printBackground: true, pageSize: "A4", generateTaggedPDF: true })
    : Buffer.from(snapshotHtml({ title, text, sourceUrl: classification.safeUrl, savedAt, truncated }), "utf8");
  unchanged();
  await fsp.mkdir(directory, { recursive: true });
  await fsp.writeFile(filePath, buffer, { flag: "wx" });
  try {
    return store.upsertItem({ id, kind: "offline", status: "completed", title, author: classification.hostname,
      sourceUrl: classification.safeUrl, workspaceId, filePath, mimeType: format === "pdf" ? "application/pdf" : "text/html",
      receivedBytes: buffer.length, totalBytes: buffer.length, completedAt: savedAt, transcript: text });
  } catch (error) {
    // Only the UUID file just created by this request is removed on commit failure.
    await fsp.unlink(filePath).catch(() => undefined);
    throw error;
  }
}

function byteRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header));
  if (!match || !size || (!match[1] && !match[2])) return false;
  let start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  let end = match[1] && match[2] ? Number(match[2]) : size - 1;
  if (![start, end].every(Number.isSafeInteger) || start < 0 || start >= size || end < start) return false;
  end = Math.min(end, size - 1);
  return { start, end };
}

const playableExtensions = new Map([[".mp4", "video/mp4"], [".webm", "video/webm"], [".m4v", "video/mp4"], [".mov", "video/quicktime"], [".mp3", "audio/mpeg"], [".m4a", "audio/mp4"], [".ogg", "audio/ogg"], [".wav", "audio/wav"]]);

async function localMediaResponse(request, getItem) {
  try {
    const url = new URL(request.url);
    if (url.protocol !== "qiye-media:" || url.hostname !== "asset" || url.username || url.password || url.port || !/^\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(url.pathname) || url.search || url.hash) return new Response(null, { status: 404 });
    if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
    const item = getItem(url.pathname.slice(1));
    if (!item || item.kind !== "video" || item.status !== "completed" || !item.filePath) return new Response(null, { status: 404 });
    const mime = playableExtensions.get(path.extname(item.filePath).toLowerCase());
    if (!mime) return new Response(null, { status: 415 });
    const stat = await fsp.stat(item.filePath);
    if (!stat.isFile()) return new Response(null, { status: 404 });
    const range = byteRange(request.headers.get("range"), stat.size);
    if (range === false) return new Response(null, { status: 416, headers: { "content-range": `bytes */${stat.size}` } });
    const headers = { "content-type": mime, "accept-ranges": "bytes", "content-length": String(range ? range.end - range.start + 1 : stat.size), "x-content-type-options": "nosniff", "cache-control": "no-store" };
    if (range) headers["content-range"] = `bytes ${range.start}-${range.end}/${stat.size}`;
    const stream = request.method === "HEAD" || !stat.size ? null : fs.createReadStream(item.filePath, range || undefined);
    return new Response(stream ? Readable.toWeb(stream) : null, { status: range ? 206 : 200, headers });
  } catch { return new Response(null, { status: 404 }); }
}

module.exports = { byteRange, localMediaResponse, offlineExtractionScript, saveOfflinePage, snapshotHtml, playableExtensions };
