const MAX_CUES = 12000;
const MAX_TEXT = 500000;

function cleanText(value, limit = 2000) {
  return String(value || "").replace(/<[^>]*>/g, "").replace(/&(?:amp|lt|gt|quot|apos|nbsp);/g, item => ({ "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&nbsp;": " " })[item]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, limit);
}

function normalizeCues(value, maxCueText = 2000) {
  if (!Array.isArray(value)) return [];
  let total = 0;
  return value.slice(0, MAX_CUES).flatMap(item => {
    if (!item || typeof item !== "object") return [];
    const start = Number(item.start ?? item.startTime ?? item.from);
    const end = Number(item.end ?? item.endTime ?? item.to);
    const text = cleanText(item.text ?? item.content, maxCueText);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || !text || total >= MAX_TEXT) return [];
    total += text.length;
    return [{ start, end, text }];
  }).sort((a, b) => a.start - b.start);
}

function seconds(value) {
  const parts = String(value).replace(",", ".").split(":");
  if (parts.length < 2 || parts.length > 3 || !parts.every(part => /^\d+(?:\.\d+)?$/.test(part))) return NaN;
  return parts.reduce((total, part) => total * 60 + Number(part), 0);
}

function parseSubtitles(input) {
  const text = String(input || "").replace(/^\uFEFF/, "");
  if (Buffer.byteLength(text, "utf8") > 2 * 1024 * 1024) throw new Error("字幕文件超过 2 MB，请先缩小文件后导入");
  let value;
  try { value = JSON.parse(text); } catch { /* VTT and SRT are text formats. */ }
  const records = Array.isArray(value) ? value : Array.isArray(value?.body) ? value.body : Array.isArray(value?.utterances) ? value.utterances.map(item => ({ start: Number(item.start_time) / 1000, end: Number(item.end_time) / 1000, text: item.text })) : null;
  if (records) {
    if (records.length > MAX_CUES) throw new Error("字幕条目过多，请分段导入");
    return normalizeCues(records, MAX_TEXT);
  }
  const cues = [];
  for (const block of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    if (/^\s*(?:NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/.test(block)) continue;
    const lines = block.split("\n");
    const index = lines.findIndex(line => line.includes("-->"));
    if (index < 0) continue;
    const timing = lines[index].match(/([\d:.,]+)\s*-->\s*([\d:.,]+)/);
    if (!timing) continue;
    cues.push({ start: seconds(timing[1]), end: seconds(timing[2]), text: lines.slice(index + 1).join("\n") });
    if (cues.length > MAX_CUES) throw new Error("字幕条目过多，请分段导入");
  }
  return normalizeCues(cues, MAX_TEXT);
}

function subtitlesToText(cues) {
  return normalizeCues(cues, MAX_TEXT).map(cue => `[${Math.floor(cue.start / 60)}:${String(Math.floor(cue.start % 60)).padStart(2, "0")}] ${cue.text}`).join("\n");
}

function parseSubtitleText(input) {
  const source = String(input || "").replace(/^\uFEFF/, "");
  if (Buffer.byteLength(source, "utf8") > 2 * 1024 * 1024) throw new Error("字幕文件超过 2 MB，请先缩小文件后导入");
  const parsed = parseSubtitles(source);
  let cues;
  let text;
  if (parsed.length) {
    cues = parsed.map(cue => ({ seconds: cue.start, text: cue.text }));
    text = subtitlesToText(parsed);
  } else {
    cues = [];
    text = source.replace(/\r/g, "").split(/\n\s*\n/).filter(block => !/^\s*(?:WEBVTT|NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/.test(block)).map(block => cleanText(block, 120001)).join("\n\n").trim();
    if (/-->/m.test(text)) throw new Error("未识别到有效字幕时间轴，请检查 SRT 或 VTT 文件格式");
  }
  if (text.length > 120000) throw new Error("字幕文本超过 12 万字，请分段导入后再生成总结");
  if (!text) throw new Error("字幕中没有可用的文本内容");
  return { text, cues, truncated: false };
}

module.exports = { cleanText, normalizeCues, parseSubtitles, subtitlesToText, parseSubtitleText };
