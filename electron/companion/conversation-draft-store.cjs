const { randomUUID } = require("node:crypto");
const path = require("node:path");

const DRAFT_SCHEMA_VERSION = 1;
const MAX_DRAFT_LENGTH = 4000;
const WORKSPACES = new Set(["personal", "work", "research"]);
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };

function draftKey(input = {}) {
  if (!WORKSPACES.has(input.workspaceId)) fail("INVALID_WORKSPACE", "草稿空间无效");
  const id = input.id == null || input.id === "" ? "" : input.id;
  if (typeof id !== "string" || (id && !/^[a-zA-Z0-9_-]{1,120}$/.test(id))) fail("INVALID_DRAFT_ID", "草稿对话标识无效");
  return { workspaceId: input.workspaceId, id };
}

function revision(value) {
  if (!Number.isSafeInteger(value) || value < 0 || value >= Number.MAX_SAFE_INTEGER) fail("INVALID_DRAFT_REVISION", "请先读取草稿版本，再保存");
  return value;
}

function draftText(value) {
  if (typeof value !== "string") fail("INVALID_DRAFT_TEXT", "草稿内容必须是文本");
  if (value.length > MAX_DRAFT_LENGTH) fail("DRAFT_TOO_LONG", `草稿最多 ${MAX_DRAFT_LENGTH} 个字符，请缩短后保存；原文未被截断`);
  return value;
}

class ConversationDraftStore {
  constructor({ db, databasePath, now = () => Date.now() }) {
    if (!db) throw new Error("对话草稿需要 SQLite 连接");
    this.db = db;
    this.databasePath = databasePath;
    this.now = now;
    this.migrate();
  }

  migrate() {
    const hasMeta = this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='qiye_conversation_draft_meta'").get();
    const current = hasMeta ? Number(this.db.prepare("SELECT version FROM qiye_conversation_draft_meta WHERE id=1").get()?.version || 0) : 0;
    if (current > DRAFT_SCHEMA_VERSION) throw new Error("对话草稿数据库版本高于当前支持的版本");
    if (current === DRAFT_SCHEMA_VERSION) return;
    // Drafts use the primary connection but never app_state or the sync outbox.
    // Keep its existing schema version intact, just as the local media tables do.
    const hasTables = this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' LIMIT 1").get();
    if (hasTables && this.databasePath && this.databasePath !== ":memory:") {
      const timestamp = new Date(this.now()).toISOString().replace(/[:.]/g, "-");
      this.migrationBackupPath = `${path.resolve(this.databasePath)}.pre-conversation-drafts-v${current}-${timestamp}-${randomUUID().slice(0, 8)}.db`;
      this.db.prepare("VACUUM INTO ?").run(this.migrationBackupPath);
    }
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS qiye_conversation_draft_meta (
          id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS qiye_conversation_drafts (
          workspace_id TEXT NOT NULL CHECK(workspace_id IN ('personal','work','research')),
          conversation_id TEXT NOT NULL,
          text TEXT NOT NULL,
          revision INTEGER NOT NULL CHECK(revision > 0),
          updated_at TEXT NOT NULL,
          PRIMARY KEY(workspace_id, conversation_id)
        );
      `);
      this.db.prepare("INSERT INTO qiye_conversation_draft_meta(id,version) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version").run(DRAFT_SCHEMA_VERSION);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  _read(key) {
    const row = this.db.prepare("SELECT text,revision,updated_at FROM qiye_conversation_drafts WHERE workspace_id=? AND conversation_id=?").get(key.workspaceId, key.id);
    return { text: row?.text || "", revision: Number(row?.revision || 0), updatedAt: row?.updated_at || null, localOnly: true, maxLength: MAX_DRAFT_LENGTH };
  }

  get(input) { return this._read(draftKey(input)); }

  countNonEmpty(workspaceId = null) {
    if (workspaceId !== null) {
      draftKey({ workspaceId });
      return Number(this.db.prepare("SELECT COUNT(*) AS count FROM qiye_conversation_drafts WHERE workspace_id=? AND text<>''").get(workspaceId).count);
    }
    return Number(this.db.prepare("SELECT COUNT(*) AS count FROM qiye_conversation_drafts WHERE text<>''").get().count);
  }

  clearAll() {
    // A savepoint joins the primary state transaction when called before commit,
    // and remains atomic when the local store is used on its own.
    this.db.exec("SAVEPOINT clear_conversation_drafts");
    try {
      const rows = this.db.prepare("SELECT workspace_id,conversation_id,revision,text<>'' AS non_empty FROM qiye_conversation_drafts").all();
      const newScopes = new Set();
      let clearedCount = 0;
      for (const row of rows) {
        this._write({ workspaceId: row.workspace_id, id: row.conversation_id }, "", Number(row.revision));
        if (!row.conversation_id) newScopes.add(row.workspace_id);
        if (row.non_empty) clearedCount += 1;
      }
      // Missing new-conversation keys also need a barrier against queued rev-0 saves.
      for (const workspaceId of WORKSPACES) if (!newScopes.has(workspaceId)) this._write({ workspaceId, id: "" }, "", 0);
      this.db.exec("RELEASE SAVEPOINT clear_conversation_drafts");
      return { clearedCount };
    } catch (error) {
      this.db.exec("ROLLBACK TO SAVEPOINT clear_conversation_drafts; RELEASE SAVEPOINT clear_conversation_drafts");
      throw error;
    }
  }

  _write(key, text, currentRevision) {
    // Retain an empty row's revision: an old save must not resurrect a cleared draft.
    const nextRevision = currentRevision + 1;
    const updatedAt = new Date(this.now()).toISOString();
    this.db.prepare(`INSERT INTO qiye_conversation_drafts(workspace_id,conversation_id,text,revision,updated_at)
      VALUES(?,?,?,?,?) ON CONFLICT(workspace_id,conversation_id) DO UPDATE SET
      text=excluded.text,revision=excluded.revision,updated_at=excluded.updated_at`).run(key.workspaceId, key.id, text, nextRevision, updatedAt);
    return { text, revision: nextRevision, updatedAt, localOnly: true, maxLength: MAX_DRAFT_LENGTH };
  }

  set(input) {
    const key = draftKey(input);
    const text = draftText(input.text);
    const expected = revision(input.expectedRevision);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const current = this._read(key);
      if (current.revision !== expected) {
        this.db.exec("COMMIT");
        return { ...current, applied: false, conflict: true };
      }
      const saved = this._write(key, text, current.revision);
      this.db.exec("COMMIT");
      return { ...saved, applied: true, conflict: false };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  move(input) {
    const targetKey = draftKey(input);
    if (!targetKey.id) fail("INVALID_DRAFT_ID", "请选择新建的对话来接收草稿");
    const sourceKey = { workspaceId: targetKey.workspaceId, id: "" };
    const expected = revision(input.expectedRevision);
    const expectedTarget = revision(input.expectedTargetRevision);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const source = this._read(sourceKey);
      const draft = this._read(targetKey);
      if (source.revision !== expected || draft.revision !== expectedTarget || draft.text !== "") {
        this.db.exec("COMMIT");
        return { applied: false, conflict: true, source, draft };
      }
      const moved = this._write(targetKey, source.text, draft.revision);
      const cleared = this._write(sourceKey, "", source.revision);
      this.db.exec("COMMIT");
      return { applied: true, conflict: false, source: cleared, draft: moved };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}

module.exports = { ConversationDraftStore, MAX_DRAFT_LENGTH, DRAFT_SCHEMA_VERSION, draftKey };
