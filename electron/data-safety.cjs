const crypto = require("node:crypto");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { promisify } = require("node:util");
const { CURRENT_SCHEMA_VERSION, migrateState } = require("./state-model.cjs");
const { atomicWriteJson } = require("./state-store.cjs");
const { sanitizeRuntimeEvent } = require("./runtime-diagnostics.cjs");

const scrypt = promisify(crypto.scrypt);
const FORMAT = "qiye-encrypted-backup";
const MAX_FILE_BYTES = 64 * 1024 * 1024;
const PORTABLE_FIELDS = Object.freeze([
  "version", "workspaces", "activeWorkspaceId", "browserProfiles", "tabGroups",
  "recentlyClosedTabs", "workspaceBrowserStates", "sites", "bookmarks", "automations",
  "assistantSettings", "assistantExecutionLogs", "searchHistory", "browsingHistory",
  "externalObjectLinks", "localTasks", "taskReminders", "taskSettings", "timelineTracks",
  "timelineEvents", "timelineUiSettings", "habits", "habitCheckIns", "habitReminders",
  "rewardLedger", "usageDayAggregates", "companionConversations", "companionConversationEntries", "companionMemoryFacts",
  "contentTagGroups", "contentTags", "contentTagAliases", "contentTagMergeRecords",
  "timeZone", "userScripts", "userScriptPermissions", "userScriptExecutions",
  "userScriptVersions", "userScriptValues", "shortcutProfiles", "shortcutBindings",
  "createdAt", "updatedAt",
]);
const UI_FIELDS = Object.freeze([
  "sessionVisibility", "contextAssistantCollapsed", "pageActionGroups", "usageTrackingEnabled", "sitePopupPolicies",
  "siteLibrary", "translation", "browserMemory", "search", "companion", "googleSync",
]);
const COUNT_FIELDS = Object.freeze({
  sites: "站点", bookmarks: "书签", localTasks: "日程", timelineEvents: "个人与工作记录",
  habits: "习惯", habitCheckIns: "习惯打卡", companionConversations: "AI 对话", companionConversationEntries: "对话消息",
  companionMemoryFacts: "长期记忆", contentTags: "内容标签", userScripts: "网页脚本",
});
const EXCLUSIONS = Object.freeze([
  "网站 Cookie 与登录会话、Chrome 扩展文件及密码库", "Google/OAuth 令牌、API Key、连接器凭据与本机安全存储",
  "临时运行状态、同步数据库与设备身份",
]);

function failure(code, message) { return Object.assign(new Error(message), { code }); }
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function digest(value) { return crypto.createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex"); }
function portableState(state) {
  const result = {};
  for (const key of PORTABLE_FIELDS) if (Object.hasOwn(state, key)) result[key] = clone(state[key]);
  result.uiSettings = {};
  for (const key of UI_FIELDS) if (Object.hasOwn(state.uiSettings || {}, key)) result.uiSettings[key] = clone(state.uiSettings[key]);
  return result;
}
function validateState(state) {
  if (!state || typeof state !== "object" || Array.isArray(state) || !Number.isInteger(state.version) || state.version < 1 || state.version > CURRENT_SCHEMA_VERSION) {
    throw failure("BACKUP_SCHEMA", "备份数据版本不受支持，请使用相同或更新版本的栖页");
  }
  for (const key of ["workspaces", "sites", "bookmarks", "localTasks", "timelineEvents", "companionConversationEntries", "companionMemoryFacts"]) {
    if (!Array.isArray(state[key])) throw failure("BACKUP_SCHEMA", "备份缺少完整的数据结构，未进行恢复");
  }
  const normalized = migrateState(portableState(state)).state;
  for (const key of Object.keys(COUNT_FIELDS)) {
    if (Array.isArray(state[key]) && normalized[key]?.length < state[key].length) {
      throw failure("BACKUP_INVALID_RECORDS", "备份中存在无法读取的记录；为避免丢失数据，已停止恢复");
    }
  }
  return portableState(normalized);
}
function checkPassword(password) {
  if (typeof password !== "string" || password.length < 10 || password.length > 1024) {
    throw failure("BACKUP_PASSWORD", "备份密码须为 10–1024 个字符，请妥善保管；栖页无法找回密码");
  }
}
async function keyFor(password, salt) {
  checkPassword(password);
  return scrypt(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}
async function encryptBackup(state, password, options = {}) {
  const data = portableState(state);
  validateState(data);
  const payload = JSON.stringify({ schemaVersion: data.version, appVersion: String(options.appVersion || ""), createdAt: new Date(options.now || Date.now()).toISOString(), checksum: digest(data), state: data });
  if (Buffer.byteLength(payload) > MAX_FILE_BYTES / 1.5) throw failure("BACKUP_TOO_LARGE", "应用数据超过备份大小上限（约 42 MB）");
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = await keyFor(password, salt);
  try {
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(`${FORMAT}:1`));
    const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
    return { format: FORMAT, version: 1, algorithm: "aes-256-gcm", kdf: "scrypt-32768-8-1", salt: salt.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: encrypted.toString("base64") };
  } finally { key.fill(0); }
}
function decode(value, expectedLength) {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw failure("BACKUP_FORMAT", "备份文件格式无效");
  const decoded = Buffer.from(value, "base64");
  if (decoded.toString("base64") !== value || (expectedLength && decoded.length !== expectedLength)) throw failure("BACKUP_FORMAT", "备份文件格式无效");
  return decoded;
}
async function decryptBackup(raw, password) {
  if (typeof raw !== "string" || Buffer.byteLength(raw) > MAX_FILE_BYTES) throw failure("BACKUP_TOO_LARGE", "备份文件过大，未读取数据");
  let envelope;
  try { envelope = JSON.parse(raw); } catch { throw failure("BACKUP_FORMAT", "所选文件不是有效的栖页加密备份"); }
  if (envelope?.format !== FORMAT || envelope.version !== 1 || envelope.algorithm !== "aes-256-gcm" || envelope.kdf !== "scrypt-32768-8-1") throw failure("BACKUP_FORMAT", "所选文件不是支持的栖页加密备份");
  const salt = decode(envelope.salt, 16), iv = decode(envelope.iv, 12), tag = decode(envelope.tag, 16), encrypted = decode(envelope.data);
  const key = await keyFor(password, salt);
  let payload;
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(`${FORMAT}:1`));
    decipher.setAuthTag(tag);
    payload = JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8"));
  } catch { throw failure("BACKUP_UNLOCK", "密码不正确或备份已损坏，当前数据未修改"); }
  finally { key.fill(0); }
  if (!payload?.state || payload.checksum !== digest(payload.state) || payload.schemaVersion !== payload.state.version) throw failure("BACKUP_CHECKSUM", "备份校验失败，当前数据未修改");
  return { state: validateState(payload.state), appVersion: String(payload.appVersion || "").slice(0, 40), createdAt: payload.createdAt };
}
function buildPreview(current, incoming) {
  const rows = Object.entries(COUNT_FIELDS).map(([key, label]) => {
    const before = new Map((current[key] || []).map((record, index) => [String(record.id || `row-${index}`), digest(record)]));
    const after = new Map((incoming[key] || []).map((record, index) => [String(record.id || `row-${index}`), digest(record)]));
    return { key, label, before: before.size, after: after.size, added: [...after.keys()].filter((id) => !before.has(id)).length, removed: [...before.keys()].filter((id) => !after.has(id)).length, changed: [...after].filter(([id, value]) => before.has(id) && before.get(id) !== value).length };
  });
  const beforeGroups = current.uiSettings?.siteLibrary?.groups || [], afterGroups = incoming.uiSettings?.siteLibrary?.groups || [];
  rows.push({ key: "siteGroups", label: "站点分组", before: beforeGroups.length, after: afterGroups.length, changed: digest(beforeGroups) === digest(afterGroups) ? 0 : 1 });
  return { rows, exclusions: [...EXCLUSIONS], settingsChanged: digest(portableState(current).uiSettings) !== digest(incoming.uiSettings), mode: "replace", warning: "确认后用备份替换上述应用记录与可迁移设置；会影响后续云同步。恢复前自动保存加密回退备份。恢复会关闭当前网页与登录弹窗以停止旧脚本，未提交的网页表单将丢失，请先保存；不会清除 Cookie。恢复的签到和网页脚本将暂停，检查后可重新开启。" };
}
function restoredState(current, incoming) {
  const next = { ...clone(current), ...clone(incoming), uiSettings: { ...clone(current.uiSettings || {}), ...clone(incoming.uiSettings || {}) }, updatedAt: new Date().toISOString() };
  for (const config of Object.values(next.automations || {})) if (config && typeof config === "object") config.enabled = false;
  next.userScripts = (next.userScripts || []).map((script) => ({ ...script, enabled: false }));
  return migrateState(next).state;
}

class DataSafetyService {
  constructor({ getState, commitState, backupDirectory, appVersion, now = () => Date.now() }) {
    Object.assign(this, { getState, commitState, backupDirectory, appVersion, now });
    this.previews = new Map();
    this.busy = false;
  }
  async exportFile(filePath, password) {
    const state = clone(await this.getState());
    await atomicWriteJson(filePath, await encryptBackup(state, password, { appVersion: this.appVersion }));
    return { fileName: path.basename(filePath), exclusions: [...EXCLUSIONS] };
  }
  async previewFile(filePath, password) {
    const stats = await fsp.stat(filePath);
    if (!stats.isFile() || stats.size > MAX_FILE_BYTES) throw failure("BACKUP_TOO_LARGE", "备份须为小于 64 MB 的文件");
    const raw = await fsp.readFile(filePath, "utf8");
    const decoded = await decryptBackup(raw, password);
    const current = clone(await this.getState());
    const previewId = crypto.randomUUID();
    this.previews.clear();
    this.previews.set(previewId, { raw, baseDigest: digest(current), expiresAt: this.now() + 10 * 60 * 1000 });
    return { ...buildPreview(current, decoded.state), previewId, fileName: path.basename(filePath), createdAt: decoded.createdAt, appVersion: decoded.appVersion };
  }
  async restore(previewId, password) {
    if (this.busy) throw failure("BACKUP_BUSY", "正在恢复，请稍候");
    const pending = this.previews.get(previewId);
    if (!pending || pending.expiresAt <= this.now()) throw failure("BACKUP_EXPIRED", "恢复预览已过期，请重新选择备份");
    this.busy = true;
    try {
      const decoded = await decryptBackup(pending.raw, password);
      const current = clone(await this.getState());
      if (digest(current) !== pending.baseDigest) throw failure("BACKUP_STALE", "预览后本机数据已变化，请重新预览，避免覆盖刚修改的内容");
      const recoveryPath = path.join(this.backupDirectory, `恢复前-${new Date(this.now()).toISOString().replace(/[:.]/g, "-")}-${crypto.randomUUID().slice(0, 8)}.qiyebackup`);
      await atomicWriteJson(recoveryPath, await encryptBackup(current, password, { appVersion: this.appVersion }));
      if (digest(await this.getState()) !== pending.baseDigest) throw failure("BACKUP_STALE", "本机数据刚刚发生变化，已停止恢复，请重新预览");
      const next = restoredState(current, decoded.state);
      const committed = await this.commitState(next, { expectedDigest: pending.baseDigest, recoveryPath });
      this.previews.delete(previewId);
      return { restored: true, recoveryPath, recoveryPassword: "与本次导入备份使用相同密码", state: committed || next };
    } finally { this.busy = false; }
  }
}

// Deliberately allowlist fixed categories/codes. Free-form errors can contain page
// text, URLs, usernames or secrets even after regular-expression redaction.
const DIAGNOSTIC_CODES = new Set(["EPIPE", "CHECKIN_CANCELLED", "CHECKIN_TIMEOUT", "ERR_FAILED", "ERR_ABORTED", "ERR_CONNECTION_REFUSED", "ERR_CONNECTION_RESET", "ERR_NAME_NOT_RESOLVED", "ERR_TIMED_OUT", "STATE_READ_FAILED", "STATE_WRITE_FAILED", "STATE_CORRUPT", "GOOGLE_NOT_SIGNED_IN", "DRIVE_SCOPE_MISSING", "AUTH_REQUIRED", "UNKNOWN"]);
function safeCode(value) { return DIAGNOSTIC_CODES.has(String(value)) ? String(value) : "UNKNOWN"; }
function safeDate(value) { const date = new Date(value); return value && !Number.isNaN(date.valueOf()) ? date.toISOString() : null; }
function diagnosticReport({ appVersion, versions = {}, platform, arch, osRelease, state = {}, errorLog = "", runtimeEvents = [], now = new Date() }) {
  const version = (value) => /^\d+(?:[.\w+-]){0,60}$/.test(String(value)) ? String(value) : "unknown";
  const checks = Object.fromEntries(["naixi", "nodeseek"].map((id) => {
    const config = state.automations?.[id] || {};
    return [id, { enabled: config.enabled === true, status: ["idle", "running", "success", "error", "needs-login", "needs-action"].includes(config.status) ? config.status : "unknown", code: safeCode(config.errorCode), lastRunAt: safeDate(config.lastRunAt), recentRuns: (Array.isArray(config.runs) ? config.runs : []).slice(-10).map((run) => ({ timestamp: safeDate(run.timestamp), status: ["success", "error", "needs-login", "needs-action"].includes(run.status) ? run.status : "unknown", code: safeCode(run.errorCode) })) }];
  }));
  const recentErrors = String(errorLog).split(/\r?\n/).slice(-100).flatMap((line) => {
    try { const entry = JSON.parse(line); return [{ timestamp: safeDate(entry.timestamp), phase: ["read", "parse", "migrate", "save", "backup", "write-migration"].includes(entry.phase) ? entry.phase : "unknown", code: safeCode(entry.code) }]; } catch { return []; }
  }).slice(-30);
  return { format: "qiye-private-diagnostics", version: 1, generatedAt: safeDate(now), appVersion: version(appVersion), runtime: { electron: version(versions.electron), chrome: version(versions.chrome), node: version(versions.node), platform: ["win32", "linux", "darwin"].includes(platform) ? platform : "unknown", arch: ["x64", "arm64", "ia32"].includes(arch) ? arch : "unknown", osRelease: version(osRelease) }, schemaVersion: Number.isInteger(state.version) ? state.version : null, checkins: checks, recentErrors, runtimeEvents: (Array.isArray(runtimeEvents) ? runtimeEvents : []).map(sanitizeRuntimeEvent).filter(Boolean).slice(-30), privacy: "仅包含运行版本、签到状态、时间、进程退出原因与允许的错误码。不包含账号、路径、URL、网页正文、对话、密码、令牌或原始错误消息。" };
}

module.exports = { DataSafetyService, PORTABLE_FIELDS, EXCLUSIONS, portableState, encryptBackup, decryptBackup, buildPreview, restoredState, diagnosticReport, digest };
