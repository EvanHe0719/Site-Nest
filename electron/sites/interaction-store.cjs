const { createHash, randomUUID } = require("node:crypto");
const path = require("node:path");
const { normalizeCustomerAliases, savedCustomerAliases } = require("./customer-aliases.cjs");
const WORKSPACES = new Set(["personal", "work", "research"]);
const FIELDS = {
  site: { name: 80, url: 4096, workspaceId: 20, siteKind: 20, openMode: 20, description: 120, color: 20, pinned: "boolean", assistantIds: "array", tagIds: "array", expanded: "boolean" },
  customer: { name: 80, url: 4096, workspaceId: 20 },
  media: { tags: 2000, transcript: 200000, note: 4000, seconds: 32, noteId: 160 },
  "site-library-context": { query: 512, filter: 20, workspaceFilter: 20, groupId: 512, scrollTop: 32, scrollLeft: 32 },
};
function keyOf(key = {}) {
  if (!key || !Object.hasOwn(FIELDS,key.kind) || !WORKSPACES.has(key.workspaceId)) throw new Error("草稿位置无效");
  const media = key.kind === "media";
  if (media ? typeof key.id !== "string" || !/^[a-zA-Z0-9_-]{1,160}$/.test(key.id)
    : key.id != null && (typeof key.id !== "string" || (key.id && !/^[a-zA-Z0-9_-]{1,120}$/.test(key.id)))) throw new Error("草稿位置无效");
  return [key.kind, key.workspaceId, key.id || ""];
}
function cleanFields(kind, value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("草稿格式无效");
  const result = {};
  for (const [name, item] of Object.entries(value)) {
    const rule = Object.hasOwn(FIELDS[kind],name) ? FIELDS[kind][name] : null;
    if (!rule) throw new Error("草稿字段无效");
    if (rule === "boolean") { if (typeof item !== "boolean") throw new Error("草稿选项无效"); }
    else if (rule === "array") {
      if (!Array.isArray(item) || item.length > 100 || item.some(id => typeof id !== "string" || id.length > 120)) throw new Error("草稿列表无效");
    } else if (typeof item !== "string" || item.length > rule) throw new Error("草稿内容过长或格式无效");
    result[name] = item;
  }
  return result;
}
function fingerprint(url) { return createHash("sha256").update(String(url)).digest("hex"); }

class InteractionStore {
  constructor({ db, databasePath, safeStorage, now = () => Date.now() }) {
    this.db = db; this.safeStorage = safeStorage; this.now = now;
    const meta = db.prepare("SELECT 1 FROM sqlite_master WHERE name='qiye_interaction_meta'").get();
    const version = meta ? db.prepare("SELECT version FROM qiye_interaction_meta WHERE id=1").get()?.version : 0;
    if (version === 2) return;
    if (meta && version !== 1) throw new Error("本机交互数据库版本不受支持");
    if (databasePath && databasePath !== ":memory:" && db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' LIMIT 1").get()) {
      this.migrationBackupPath = `${path.resolve(databasePath)}.pre-interactions-${randomUUID()}.db`;
      db.prepare("VACUUM INTO ?").run(this.migrationBackupPath);
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      if (version === 1) {
        db.exec(`ALTER TABLE qiye_customer_shortcut_preferences ADD COLUMN aliases_json TEXT NOT NULL DEFAULT '[]';
          UPDATE qiye_interaction_meta SET version=2 WHERE id=1;`);
      } else db.exec(`CREATE TABLE qiye_interaction_meta(id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL);
        INSERT INTO qiye_interaction_meta VALUES(1,2);
        CREATE TABLE qiye_form_drafts(kind TEXT NOT NULL, workspace_id TEXT NOT NULL, record_id TEXT NOT NULL,
          payload BLOB, revision INTEGER NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(kind,workspace_id,record_id));
        CREATE TABLE qiye_customer_shortcut_preferences(site_id TEXT PRIMARY KEY, target_hash TEXT NOT NULL,
          pinned INTEGER NOT NULL DEFAULT 0, last_opened_at TEXT, aliases_json TEXT NOT NULL DEFAULT '[]');`);
      db.exec("COMMIT");
    } catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  getDraft(key) {
    const row = this.db.prepare("SELECT payload,revision,updated_at FROM qiye_form_drafts WHERE kind=? AND workspace_id=? AND record_id=?").get(...keyOf(key));
    let data = null;
    if (row?.payload) {
      try { data = JSON.parse(this.safeStorage.decryptString(Buffer.from(row.payload))); }
      catch { throw new Error("本机草稿无法读取，原稿已保留"); }
    }
    return { data, revision: row?.revision || 0, updatedAt: row?.updated_at || null, localOnly: true };
  }
  saveDraft({ key, revision, data }) {
    const values = keyOf(key);
    if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER) throw new Error("请重新读取草稿");
    const current = this.db.prepare("SELECT revision FROM qiye_form_drafts WHERE kind=? AND workspace_id=? AND record_id=?").get(...values)?.revision || 0;
    if (current !== revision) throw new Error("草稿已在其他位置变化，请重新打开后核对");
    let payload = null;
    if (data !== null) {
      const text = JSON.stringify({ values: cleanFields(key.kind, data?.values), base: cleanFields(key.kind, data?.base) });
      // A media draft keeps both the submitted baseline and current text. Reserve
      // enough for every allowed character to use JSON's six-character escape.
      const maxLength = key.kind === "media" ? 2_500_000 : 32000;
      if (text.length > maxLength) throw new Error("草稿过长，请缩短后重试");
      if (!this.safeStorage?.isEncryptionAvailable()) throw new Error("本机加密草稿暂不可用，请保留当前输入");
      payload = this.safeStorage.encryptString(text);
    }
    const updatedAt = new Date(this.now()).toISOString();
    this.db.prepare(`INSERT INTO qiye_form_drafts VALUES(?,?,?,?,?,?) ON CONFLICT(kind,workspace_id,record_id)
      DO UPDATE SET payload=excluded.payload,revision=excluded.revision,updated_at=excluded.updated_at`).run(...values,payload,current+1,updatedAt);
    return { revision: current+1, updatedAt, localOnly: true };
  }
  preferences() {
    return Object.fromEntries(this.db.prepare("SELECT * FROM qiye_customer_shortcut_preferences").all().map(row => {
      let aliases = [];
      try { aliases = savedCustomerAliases(JSON.parse(row.aliases_json)); } catch { /* Preserve malformed storage without using it for matching. */ }
      return [row.site_id, { targetHash: row.target_hash, pinned: Boolean(row.pinned), lastOpenedAt: row.last_opened_at, aliases }];
    }));
  }
  updateCustomer(target, patch) {
    const prior = this.preferences()[target.id];
    const hash = fingerprint(target.url), same = prior?.targetHash === hash;
    const pinned = typeof patch.pinned === "boolean" ? patch.pinned : same && prior.pinned;
    const lastOpenedAt = patch.opened ? new Date(this.now()).toISOString() : same ? prior.lastOpenedAt : null;
    const aliases = Object.hasOwn(patch, "aliases") ? normalizeCustomerAliases(patch.aliases) : same ? prior.aliases : [];
    this.db.prepare(`INSERT INTO qiye_customer_shortcut_preferences(site_id,target_hash,pinned,last_opened_at,aliases_json) VALUES(?,?,?,?,?) ON CONFLICT(site_id)
      DO UPDATE SET target_hash=excluded.target_hash,pinned=excluded.pinned,last_opened_at=excluded.last_opened_at,aliases_json=excluded.aliases_json`).run(target.id,hash,pinned?1:0,lastOpenedAt,JSON.stringify(aliases));
    return { aliases };
  }
}
module.exports = { InteractionStore, fingerprint };
