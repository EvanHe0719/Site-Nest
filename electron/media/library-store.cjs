const { createHash, randomUUID } = require("node:crypto");
const path = require("node:path");
const { searchMatch, normalizePlayback } = require("./content-navigation.cjs");

const MEDIA_SCHEMA_VERSION = 1;
const KINDS = new Set(["download", "video", "offline"]);
const STATUSES = new Set(["queued", "downloading", "paused", "completed", "failed", "cancelled", "interrupted", "saving"]);
const TRANSIENT_STATUSES = ["queued", "downloading", "paused", "saving"];

function text(value, max = 2000) { return String(value ?? "").replace(/\u0000/g, "").trim().slice(0, max); }
function canonicalSourceUrl(value) {
  if (!value) return "";
  let url;
  try { url = new URL(String(value)); } catch { throw new Error("来源链接无效"); }
  if (!["https:", "http:"].includes(url.protocol)) throw new Error("来源仅支持 HTTP 或 HTTPS 链接");
  url.username = "";
  url.password = "";
  url.hash = "";
  const videoId = url.searchParams.get("modal_id") || url.searchParams.get("aweme_id");
  if (/(^|\.)douyin\.com$/i.test(url.hostname) && /^\d{5,30}$/.test(videoId || "")) {
    return `https://www.douyin.com/video/${videoId}`;
  }
  const safeParams = new URLSearchParams();
  for (const key of ["id", "v", "vid", "item_id"]) {
    const value = url.searchParams.get(key);
    if (value && /^[\w-]{1,128}$/.test(value)) safeParams.set(key, value);
  }
  url.search = safeParams.toString();
  return url.href.slice(0, 4096);
}

function safeError(value) {
  return text(value, 2000).replace(/https?:\/\/\S+/gi, "[链接]")
    .replace(/(?:Bearer\s+|(?:token|cookie|authorization|password|secret)\s*[:=]\s*)\S+/gi, "[已隐藏]").slice(0, 500);
}

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  return [...new Set(tags.map((tag) => text(tag, 60)).filter(Boolean))].slice(0, 30);
}

function validDate(value, fallback) {
  if (!value) return fallback;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("日期无效");
  return date.toISOString();
}

function transcriptHash(value) {
  return createHash("sha256").update(text(value, 500000).replace(/\r\n?/g, "\n")).digest("hex");
}

function summaryState(value) {
  let summary = text(value.summary, 100000);
  let summaryDraft = text(value.summaryDraft, 100000);
  let summaryDraftStatus = ["error", "cancelled"].includes(value.summaryDraftStatus) ? value.summaryDraftStatus : "";
  // v1 stored explicitly labelled unfinished output in summary. Interpret it
  // without rewriting old rows or treating partial output as a successful result.
  const unfinished = summary.match(/^(已停止|生成失败)，以下为未完成总结(?:\r?\n|$)/);
  if (unfinished) {
    if (!summaryDraft) { summaryDraft = summary; summaryDraftStatus = unfinished[1] === "已停止" ? "cancelled" : "error"; }
    summary = "";
  }
  const currentTranscriptHash = summary ? transcriptHash(value.transcript) : "";
  const summaryTranscriptHash = summary ? /^[a-f0-9]{64}$/.test(value.summaryTranscriptHash || "")
    ? value.summaryTranscriptHash : currentTranscriptHash : "";
  return { summary, summaryTranscriptHash, summaryStale: Boolean(summary && summaryTranscriptHash !== currentTranscriptHash),
    summaryDraft, summaryDraftStatus: summaryDraft ? summaryDraftStatus : "" };
}

function normalizeItem(value, now) {
  const kind = value.kind || "download";
  const status = value.status || "queued";
  if (!KINDS.has(kind)) throw new Error("媒体类型无效");
  if (!STATUSES.has(status)) throw new Error("下载状态无效");
  const filePath = text(value.filePath, 32760);
  if (filePath && (!path.isAbsolute(filePath) || /\u0000/.test(String(value.filePath)))) throw new Error("保存路径必须为绝对路径");
  const number = (input) => Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(Number(input) || 0)));
  return {
    id: text(value.id || randomUUID(), 160), kind, status,
    sourceUrl: canonicalSourceUrl(value.sourceUrl), title: text(value.title || "未命名", 500),
    author: text(value.author, 200), workspaceId: text(value.workspaceId, 100), tags: normalizeTags(value.tags),
    filePath, mimeType: text(value.mimeType, 200), receivedBytes: number(value.receivedBytes),
    totalBytes: number(value.totalBytes), error: safeError(value.error), errorCode: /^[A-Z_]{1,60}$/.test(String(value.errorCode || "")) ? value.errorCode : "", transcript: text(value.transcript, 500000),
    ...summaryState(value), playback: value.playback && kind === "video" ? { ...normalizePlayback(value.playback), updatedAt: validDate(value.playback.updatedAt, now) } : null,
    createdAt: validDate(value.createdAt, now),
    updatedAt: now, completedAt: validDate(value.completedAt, status === "completed" ? now : ""),
  };
}

class LibraryStore {
  constructor({ db, databasePath, now = () => Date.now() }) {
    if (!db) throw new Error("媒体库需要 SQLite 连接");
    this.db = db;
    this.databasePath = databasePath;
    this.now = now;
    this.migrate();
    this.recoverInterrupted();
  }

  timestamp() { return new Date(this.now()).toISOString(); }

  migrate() {
    const hasMeta = this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='qiye_media_meta'").get();
    const current = hasMeta ? Number(this.db.prepare("SELECT version FROM qiye_media_meta WHERE id=1").get()?.version || 0) : 0;
    if (current > MEDIA_SCHEMA_VERSION) throw new Error("媒体库版本高于当前支持的版本");
    if (current === MEDIA_SCHEMA_VERSION) return;
    const tables = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
    const populated = tables.some(({ name }) => this.db.prepare(`SELECT 1 FROM "${String(name).replace(/"/g, '""')}" LIMIT 1`).get());
    if (populated && this.databasePath && this.databasePath !== ":memory:") {
      this.migrationBackupPath = `${path.resolve(this.databasePath)}.pre-media-v${current}-${this.timestamp().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}.db`;
      this.db.prepare("VACUUM INTO ?").run(this.migrationBackupPath);
    }
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS qiye_media_meta (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS qiye_media_items (
          id TEXT PRIMARY KEY, kind TEXT NOT NULL, status TEXT NOT NULL, source_url TEXT NOT NULL,
          title TEXT NOT NULL, author TEXT NOT NULL, workspace_id TEXT NOT NULL, created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL, item_json TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS qiye_media_items_status ON qiye_media_items(status, updated_at DESC);
        CREATE INDEX IF NOT EXISTS qiye_media_items_source ON qiye_media_items(source_url, status);
        CREATE INDEX IF NOT EXISTS qiye_media_items_kind_date ON qiye_media_items(kind, created_at DESC);
        CREATE TABLE IF NOT EXISTS qiye_media_notes (
          id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES qiye_media_items(id) ON DELETE CASCADE,
          seconds REAL NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS qiye_media_notes_item ON qiye_media_notes(item_id, seconds);
      `);
      this.db.prepare("INSERT INTO qiye_media_meta(id,version) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version").run(MEDIA_SCHEMA_VERSION);
      this.db.exec("COMMIT");
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }

  recoverInterrupted() {
    const rows = this.db.prepare(`SELECT item_json FROM qiye_media_items WHERE status IN (${TRANSIENT_STATUSES.map(() => "?").join(",")})`).all(...TRANSIENT_STATUSES);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const row of rows) this.updateItem(JSON.parse(row.item_json).id, { status: "interrupted", error: "上次运行已结束，请重试下载或重新保存网页", errorCode: "TRANSFER_INTERRUPTED" });
      this.db.exec("COMMIT");
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
    return rows.length;
  }

  upsertItem(value) {
    const previous = value.id ? this.getItem(value.id) : null;
    const item = normalizeItem({ ...previous, ...value, createdAt: previous?.createdAt || value.createdAt }, this.timestamp());
    this.db.prepare(`INSERT INTO qiye_media_items(id,kind,status,source_url,title,author,workspace_id,created_at,updated_at,item_json)
      VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,status=excluded.status,
      source_url=excluded.source_url,title=excluded.title,author=excluded.author,workspace_id=excluded.workspace_id,
      updated_at=excluded.updated_at,item_json=excluded.item_json`).run(item.id, item.kind, item.status, item.sourceUrl,
      item.title, item.author, item.workspaceId, item.createdAt, item.updatedAt, JSON.stringify(item));
    return item;
  }

  getItem(id) {
    const row = this.db.prepare("SELECT item_json FROM qiye_media_items WHERE id=?").get(text(id, 160));
    if (!row) return null;
    const item = JSON.parse(row.item_json);
    return { ...item, ...summaryState(item) };
  }

  updateItem(id, patch) {
    const previous = this.getItem(id);
    if (!previous) throw new Error("媒体记录不存在");
    return this.upsertItem({ ...previous, ...patch, id: previous.id, createdAt: previous.createdAt });
  }

  findCompletedBySource(sourceUrl) {
    const canonical = canonicalSourceUrl(sourceUrl);
    if (!canonical) return null;
    const row = this.db.prepare("SELECT item_json FROM qiye_media_items WHERE source_url=? AND status='completed' AND kind!='offline' ORDER BY updated_at DESC LIMIT 1").get(canonical);
    if (!row) return null;
    const item = JSON.parse(row.item_json);
    return { ...item, ...summaryState(item) };
  }

  listItems(filters = {}) {
    const conditions = [];
    const params = [];
    if (filters.kind === "download") conditions.push("kind IN ('download','video')");
    else if (filters.kind && KINDS.has(filters.kind)) { conditions.push("kind=?"); params.push(filters.kind); }
    if (filters.status && STATUSES.has(filters.status)) { conditions.push("status=?"); params.push(filters.status); }
    const like = (value) => `%${text(value, 500).replace(/[\\%_]/g, "\\$&")}%`;
    if (filters.query) {
      conditions.push("(title LIKE ? ESCAPE '\\' OR author LIKE ? ESCAPE '\\' OR source_url LIKE ? ESCAPE '\\' OR item_json LIKE ? ESCAPE '\\' OR EXISTS(SELECT 1 FROM qiye_media_notes WHERE item_id=qiye_media_items.id AND text LIKE ? ESCAPE '\\'))");
      params.push(...Array(5).fill(like(filters.query)));
    }
    if (filters.author) { conditions.push("author LIKE ? ESCAPE '\\'"); params.push(like(filters.author)); }
    if (filters.workspaceId) { conditions.push("workspace_id=?"); params.push(text(filters.workspaceId, 100)); }
    const dateFrom = filters.dateFrom || filters.from;
    const dateTo = filters.dateTo || filters.to;
    if (dateFrom) { conditions.push("created_at>=?"); params.push(validDate(/^\d{4}-\d{2}-\d{2}$/.test(dateFrom) ? `${dateFrom}T00:00:00` : dateFrom)); }
    if (dateTo) { conditions.push("created_at<=?"); params.push(validDate(/^\d{4}-\d{2}-\d{2}$/.test(dateTo) ? `${dateTo}T23:59:59.999` : dateTo)); }
    for (const tag of normalizeTags(filters.tags)) {
      conditions.push("EXISTS(SELECT 1 FROM json_each(item_json,'$.tags') WHERE value=?)"); params.push(tag);
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const total = Number(this.db.prepare(`SELECT COUNT(*) AS count FROM qiye_media_items ${where}`).get(...params).count);
    const limit = Math.min(100, Math.max(1, Math.floor(Number(filters.limit) || 30)));
    const offset = Math.min(1000000, Math.max(0, Math.floor(Number(filters.offset) || 0)));
    const items = this.db.prepare(`SELECT item_json FROM qiye_media_items ${where} ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset).map((row) => {
      const stored = JSON.parse(row.item_json);
      const item = { ...stored, ...summaryState(stored) };
      const match = filters.query ? searchMatch(item, this.listNotes(item.id), filters.query) : null;
      return { ...item, ...(match ? { match } : {}), hasTranscript: Boolean(item.transcript), hasSummary: Boolean(item.summary), hasSummaryDraft: Boolean(item.summaryDraft),
        transcript: "", summary: item.summary.slice(0, 160), summaryDraft: "" };
    });
    const counts = Object.fromEntries(this.db.prepare(`SELECT status,COUNT(*) AS count FROM qiye_media_items ${where} GROUP BY status`).all(...params).map((row) => [row.status, Number(row.count)]));
    return { items, total, offset, limit, counts };
  }

  deleteItem(id) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.prepare("DELETE FROM qiye_media_notes WHERE item_id=?").run(text(id, 160));
      const result = this.db.prepare("DELETE FROM qiye_media_items WHERE id=?").run(text(id, 160));
      this.db.exec("COMMIT");
      return Number(result.changes) > 0;
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }

  addNote(itemId, value) {
    if (!this.getItem(itemId)) throw new Error("媒体记录不存在");
    const content = text(value.text, 20000);
    const seconds = Number(value.seconds || 0);
    if (!content) throw new Error("笔记内容不能为空");
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600000) throw new Error("笔记时间点无效");
    const note = { id: randomUUID(), itemId: text(itemId, 160), text: content, seconds, createdAt: this.timestamp(), updatedAt: this.timestamp() };
    this.db.prepare("INSERT INTO qiye_media_notes(id,item_id,seconds,text,created_at,updated_at) VALUES(?,?,?,?,?,?)").run(note.id, note.itemId, seconds, content, note.createdAt, note.updatedAt);
    return note;
  }

  listNotes(itemId) {
    return this.db.prepare("SELECT id,item_id AS itemId,seconds,text,created_at AS createdAt,updated_at AS updatedAt FROM qiye_media_notes WHERE item_id=? ORDER BY seconds,created_at").all(text(itemId, 160)).map((row) => ({ ...row }));
  }

  updateNote(id, patch) {
    const previous = this.db.prepare("SELECT id,item_id AS itemId,seconds,text,created_at AS createdAt FROM qiye_media_notes WHERE id=?").get(text(id, 160));
    if (!previous) throw new Error("笔记不存在");
    const content = text(patch.text ?? previous.text, 20000);
    const seconds = Number(patch.seconds ?? previous.seconds);
    if (!content || !Number.isFinite(seconds) || seconds < 0 || seconds > 3600000) throw new Error("笔记内容或时间点无效");
    const note = { ...previous, text: content, seconds, updatedAt: this.timestamp() };
    this.db.prepare("UPDATE qiye_media_notes SET text=?,seconds=?,updated_at=? WHERE id=?").run(content, seconds, note.updatedAt, previous.id);
    return note;
  }

  deleteNote(id) { return Number(this.db.prepare("DELETE FROM qiye_media_notes WHERE id=?").run(text(id, 160)).changes) > 0; }
}

module.exports = { LibraryStore, MEDIA_SCHEMA_VERSION, canonicalSourceUrl, safeError, normalizeTags, transcriptHash };
