const path = require("node:path");

const DEFINITIONS = {
  FILE_MISSING: ["file", "找不到本地文件", "文件可能已移动、删除，或所在磁盘未连接。可重新定位原文件；笔记、标签和总结仍保留。", ["relocate", "check", "source"]],
  FILE_UNAVAILABLE: ["file", "本地文件暂时无法访问", "请检查磁盘连接或文件权限，再重新检查。", ["check", "relocate", "source"]],
  FILE_PENDING: ["transfer", "文件尚未下载完成", "下载完成后才能打开或重新定位文件。", []],
  FILE_CHANGED: ["file", "资料位置已变化", "此记录已被其他操作更新，请刷新后重试。", ["check"]],
  RELOCATION_BUSY: ["file", "正在重新定位", "请先完成已经打开的文件选择窗口。", []],
  FILE_MISMATCH: ["file", "所选文件与原记录不匹配", "请选择原文件，文件格式和已记录的大小必须一致。", ["relocate"]],
  FORMAT_UNSUPPORTED: ["format", "内置播放器不支持此文件", "文件仍然存在，可尝试系统播放器或打开文件夹。", ["open", "reveal"]],
  PLAYBACK_FAILED: ["format", "视频无法解码", "文件仍然存在，可能使用了不支持的编码或文件已损坏。可尝试系统播放器。", ["open", "reveal"]],
  TRANSFER_INTERRUPTED: ["transfer", "下载已中断", "检查网络后继续或重新下载；重试可能从头开始。", ["retry", "source"]],
  TRANSFER_FAILED: ["transfer", "下载未完成", "检查网络和保存位置后重试；若地址已失效，请打开原网页。", ["retry", "source"]],
  RESOLVE_REQUIRED: ["resolve", "需要重新识别视频地址", "打开原网页并播放视频后重试，抖音地址会在重试时刷新。", ["retry", "source"]],
  INVALID_SHARE_LINK: ["resolve", "分享链接无效", "请复制一条抖音视频的完整分享文字或链接。", ["edit"]],
  MULTIPLE_SHARE_LINKS: ["resolve", "一次只能识别一个视频", "请保留一条抖音视频分享链接后重新识别。", ["edit"]],
  NO_ACTIVE_PAGE: ["resolve", "尚未打开视频网页", "先打开原网页并开始播放，再识别当前视频。", ["share-source", "current"]],
  DRM_VIDEO: ["format", "受保护的视频无法保存", "可继续在原网页观看。", ["share-source"]],
  SEGMENTED_VIDEO: ["format", "暂不支持此播放格式", "当前视频使用分段播放；抖音视频可尝试分享链接识别。", ["edit", "share-source"]],
  RESOLVE_TIMEOUT: ["network", "视频识别超时", "检查网络，或打开原网页完成页面提示并播放后再识别。", ["resolve", "share-source", "current"]],
  RESOLVE_FAILED: ["resolve", "暂时无法识别视频", "打开原网页，完成页面提示并播放视频后再识别。", ["resolve", "share-source", "current"]],
};

function mediaIssue(error, action = "") {
  let code = String(error?.code || "");
  if (!DEFINITIONS[code]) code = action === "resolve" ? "RESOLVE_FAILED" : action === "control" ? "TRANSFER_FAILED" : "";
  if (!code) return null;
  const [category, title, message, recovery] = DEFINITIONS[code];
  return { code, category, title, message, recovery: [...recovery] };
}

function mediaError(code) {
  const issue = mediaIssue({ code });
  return Object.assign(new Error(issue?.message || "资料操作未完成"), { code });
}

function transferIssue(item) {
  if (item.errorCode && DEFINITIONS[item.errorCode]) return mediaIssue({ code: item.errorCode });
  if (item.status === "interrupted" || item.status === "paused" && item.error) return mediaIssue({ code: "TRANSFER_INTERRUPTED" });
  if (item.status === "failed") return mediaIssue({ code: "TRANSFER_FAILED" });
  return null;
}

function validateRelocationPath(filePath, item) {
  if (typeof filePath !== "string" || !path.isAbsolute(filePath) || /[\u0000-\u001f]/.test(filePath) || /^\\\\[.?]\\/.test(filePath)) throw mediaError("FILE_MISMATCH");
  const oldExtension = path.extname(item.filePath || "").toLowerCase();
  if (!oldExtension || path.extname(filePath).toLowerCase() !== oldExtension) throw mediaError("FILE_MISMATCH");
  return filePath;
}

function validFileHeader(item, header) {
  const extension = path.extname(item.filePath || "").toLowerCase();
  if (item.kind === "offline" && item.mimeType === "application/pdf") return header.subarray(0, 5).toString() === "%PDF-";
  if (item.kind !== "video") return true;
  const first = header.subarray(0, 4).toString("binary");
  if ([".mp4", ".m4v", ".m4a", ".mov"].includes(extension)) return ["ftyp", "moov", "mdat", "wide", "free"].includes(header.subarray(4, 8).toString());
  if ([".webm", ".mkv"].includes(extension)) return first === "\x1aE\xdf\xa3";
  if (extension === ".ogg") return first === "OggS";
  if (extension === ".wav" || extension === ".avi") return first === "RIFF" && header.subarray(8, 12).toString() === (extension === ".wav" ? "WAVE" : "AVI ");
  if (extension === ".mp3") return header.subarray(0, 3).toString() === "ID3" || header[0] === 0xff && (header[1] & 0xe0) === 0xe0;
  return false;
}

module.exports = { mediaIssue, mediaError, transferIssue, validateRelocationPath, validFileHeader };
