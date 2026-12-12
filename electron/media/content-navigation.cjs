const { parseSubtitleText } = require("./subtitles.cjs");

function transcriptCues(transcript) {
  const source = String(transcript || "");
  const cues = [];
  const pattern = /^\[(?:(\d+):(\d{2})(?::(\d{2}))?|(\d+(?:\.\d+)?)s)\][ \t]*/gm;
  let match;
  while ((match = pattern.exec(source)) && cues.length < 12000) {
    const seconds = match[4] != null ? Number(match[4]) : match[3] != null
      ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : Number(match[1]) * 60 + Number(match[2]);
    if (seconds >= 0 && seconds <= 3600000) cues.push({ seconds, text: "", offset: match.index, length: match[0].length });
  }
  if (cues.length) return cues.map((cue, index) => {
    const end = cues[index + 1]?.offset ?? source.length;
    return { ...cue, text: source.slice(cue.offset + cue.length, end).trim(), length: end - cue.offset };
  }).filter(cue => cue.text);
  if (!source.includes("-->")) return cues;
  try { return parseSubtitleText(source).cues.map(cue => ({ ...cue, offset: source.indexOf(cue.text), length: cue.text.length })); }
  catch { return []; }
}

function searchMatch(item, notes, query) {
  const term = String(query || "").trim().slice(0, 500);
  if (!term) return null;
  const locate = (text, field, extra = {}) => {
    const source = String(text || ""), offset = source.toLocaleLowerCase().indexOf(term.toLocaleLowerCase());
    if (offset < 0) return null;
    const from = Math.max(0, offset - 32), to = Math.min(source.length, offset + term.length + 72);
    return { field, offset, length: term.length, excerpt: `${from ? "…" : ""}${source.slice(from, to).replace(/\s+/g, " ")}${to < source.length ? "…" : ""}`, ...extra };
  };
  for (const note of notes || []) {
    const found = locate(note.text, "note", { noteId: note.id, seconds: note.seconds });
    if (found) return found;
  }
  const transcript = locate(item.transcript, item.kind === "offline" ? "offline" : "transcript");
  if (transcript) {
    if (item.kind === "video") {
      const cue = transcriptCues(item.transcript).find(cue => transcript.offset >= cue.offset && transcript.offset < cue.offset + cue.length);
      if (cue) return { ...transcript, seconds: cue.seconds };
    }
    return transcript;
  }
  return locate(item.summary, "summary") || locate(item.summaryDraft, "summaryDraft") || locate(item.title, "title")
    || locate(item.author, "author") || locate((item.tags || []).join("，"), "tags") || locate(item.sourceUrl, "source");
}

function normalizePlayback(input = {}) {
  const seconds = Number(input.seconds), duration = Number(input.duration);
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || seconds < 0 || duration <= 0 || duration > 3600000 || seconds > duration + 2) {
    throw new Error("播放位置无效，请重新打开视频后重试");
  }
  const completed = input.completed === true || duration > 2 && seconds >= duration - 1;
  return { seconds: completed ? 0 : Math.round(Math.min(seconds, duration) * 1000) / 1000,
    duration: Math.round(duration * 1000) / 1000, completed };
}

module.exports = { transcriptCues, searchMatch, normalizePlayback };
