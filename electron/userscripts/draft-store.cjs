const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { sourceHash } = require("./metadata-parser.cjs");
const { MAX_SOURCE_BYTES } = require("./source-service.cjs");

function editorError(code, message, details) { return Object.assign(new Error(message), { code, ...(details ? { details } : {}) }); }
function scriptId(value) {
  if (typeof value !== "string" || !value || value.length > 120 || /[\u0000-\u001f]/.test(value)) throw editorError("USERSCRIPT_EDIT_INVALID", "脚本标识无效。");
  return value;
}
function baseHash(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) throw editorError("USERSCRIPT_EDIT_INVALID", "脚本来源版本无效，请重新打开编辑器。");
  return value;
}
function revision(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value >= Number.MAX_SAFE_INTEGER) throw editorError("USERSCRIPT_DRAFT_CONFLICT", "请先读取最新草稿，再保存。");
  return value;
}
function sourceText(value) {
  if (typeof value !== "string") throw editorError("USERSCRIPT_EDIT_INVALID", "脚本代码必须是文本。");
  if (Buffer.byteLength(value, "utf8") > MAX_SOURCE_BYTES) throw editorError("USERSCRIPT_DRAFT_TOO_LARGE", "脚本草稿不能超过 1 MB；原草稿未被截断。");
  return value;
}

// This independent database is intentionally absent from app_state, sync and backup exports.
class UserScriptDraftStore {
  constructor({ filePath, now = () => Date.now() }) {
    if (filePath !== ":memory:" && (!filePath || !path.isAbsolute(filePath))) throw new Error("脚本草稿数据库需要绝对路径");
    this.filePath = filePath; this.now = now; this.db = new DatabaseSync(filePath);
    try {
      this.db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
      const current = Number(this.db.prepare("PRAGMA user_version").get().user_version);
      if (current > 1) throw new Error("脚本草稿数据库版本高于当前支持的版本");
      this.db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS user_script_drafts (
          script_id TEXT PRIMARY KEY, base_hash TEXT NOT NULL, source_code TEXT NOT NULL,
          revision INTEGER NOT NULL CHECK(revision>0), has_draft INTEGER NOT NULL,
          updated_at TEXT NOT NULL
        );
        PRAGMA user_version=1; COMMIT;`);
    } catch (error) { this.db.close(); this.db = null; throw error; }
  }

  get(id) {
    const row = this.db.prepare("SELECT * FROM user_script_drafts WHERE script_id=?").get(scriptId(id));
    return { id, baseHash: row?.base_hash || null, sourceCode: row?.source_code || "", revision: Number(row?.revision || 0),
      updatedAt: row?.updated_at || null, hasDraft: Boolean(row?.has_draft), localOnly: true, maxBytes: MAX_SOURCE_BYTES };
  }

  _write(id, hash, sourceCode, currentRevision, hasDraft) {
    const nextRevision = currentRevision + 1, updatedAt = new Date(this.now()).toISOString();
    this.db.prepare(`INSERT INTO user_script_drafts(script_id,base_hash,source_code,revision,has_draft,updated_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(script_id) DO UPDATE SET base_hash=excluded.base_hash,
      source_code=excluded.source_code,revision=excluded.revision,has_draft=excluded.has_draft,updated_at=excluded.updated_at`)
      .run(id, hash, sourceCode, nextRevision, hasDraft ? 1 : 0, updatedAt);
    return { ...this.get(id), applied: true };
  }

  set(input) {
    const id = scriptId(input.id), hash = baseHash(input.baseHash), expected = revision(input.expectedRevision), source = sourceText(input.sourceCode);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const current = this.get(id);
      if (current.revision !== expected) throw editorError("USERSCRIPT_DRAFT_CONFLICT", "草稿已在其他编辑请求中变化；你的输入仍保留，请重新打开后核对。");
      if (current.hasDraft && current.baseHash !== hash) throw editorError("USERSCRIPT_EDIT_CONFLICT", "已有草稿来自旧版脚本，请先核对并丢弃旧草稿，再编辑新版本。");
      const result = this._write(id, hash, source, current.revision, true);
      this.db.exec("COMMIT"); return result;
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }

  discard(input) {
    const id = scriptId(input.id), hash = baseHash(input.baseHash), expected = revision(input.expectedRevision);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const current = this.get(id);
      if (current.revision !== expected || (current.hasDraft && current.baseHash !== hash)) throw editorError("USERSCRIPT_DRAFT_CONFLICT", "草稿已变化，请重新读取后再丢弃。");
      // Keep a revision tombstone so delayed saves cannot resurrect a discarded draft.
      const result = this._write(id, hash, "", current.revision, false);
      this.db.exec("COMMIT"); return result;
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }

  clearCommitted(input) {
    const id = scriptId(input.id), hash = baseHash(input.baseHash), expected = revision(input.expectedRevision), installedHash = baseHash(input.sourceHash);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const current = this.get(id);
      const matches = current.hasDraft && current.baseHash === hash && current.revision === expected && sourceHash(current.sourceCode) === installedHash;
      const result = matches ? this._write(id, installedHash, "", current.revision, false) : { ...current, applied: false };
      this.db.exec("COMMIT"); return result;
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }

  close() { if (this.db) this.db.close(); this.db = null; }
}

module.exports = { UserScriptDraftStore, editorError, scriptId, baseHash, revision, sourceText };
