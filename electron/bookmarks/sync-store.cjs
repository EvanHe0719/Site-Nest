const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { normalizeTree, fingerprint, identifier, failure, expectedMatches, validateCommand, LIMITS } = require("./tree.cjs");

const MAX_PENDING = 100, MAX_TRASH = 50, MAX_CLIENTS = 8, MAX_RECEIPTS = 1000;
const RECEIPT_STATES = new Set(["applied", "conflict", "failed", "uncertain"]);
function copy(value) { return JSON.parse(JSON.stringify(value)); }
function labelText(value) { return typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 100) || "Chrome" : "Chrome"; }
function safeCode(value) { return typeof value === "string" && /^[A-Z0-9_]{1,100}$/.test(value) ? value : "CHROME_OPERATION_FAILED"; }
function summary(client) {
  return {
    clientId: client.clientId, label: client.label, connected: client.connected, initialized: client.initialized,
    revision: client.revision, nodeCount: client.nodes.length, pendingCount: client.pending.length,
    conflictCount: client.pending.filter(item => ["conflict", "failed", "uncertain"].includes(item.state)).length,
    lastSeenAt: client.lastSeenAt,
  };
}
function publicState(client) { return { ...summary(client), nodes: copy(client.nodes), pending: copy(client.pending), trash: copy(client.trash) }; }
function wireCommand(pending) {
  if (!pending) return null;
  const { state: _state, code: _code, sentAt: _sentAt, ...command } = pending;
  return copy(command);
}
function normalizeReceipt(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || !RECEIPT_STATES.has(value.status)) throw failure("BOOKMARK_INVALID_RECEIPT", "Chrome 操作回执格式无效");
  return { id: identifier(value.id), commandId: identifier(value.commandId), status: value.status, ...(value.code ? { code: safeCode(value.code) } : {}) };
}
function assertRevision(client, revision) {
  if (!Number.isInteger(revision) || revision !== client.revision) throw failure("BOOKMARK_STALE_REVISION", "书签在预览后又有变化，请刷新后重试");
}
function assertActive(client) {
  if (!client.connected) throw failure("BOOKMARK_DISCONNECTED", "该 Chrome 连接已断开，请先重新配对");
  if (!client.initialized) throw failure("BOOKMARK_NOT_INITIALIZED", "请等待 Chrome 首次读取完成后再编辑");
}
function trashBytes(entries) { return Buffer.byteLength(JSON.stringify(entries), "utf8"); }
function reserveTrash(client, command, timestamp) {
  if (client.trash.length >= MAX_TRASH) throw failure("BOOKMARK_TRASH_FULL", "已保留 50 份删除记录；请先明确清理不再需要的恢复记录，本次未继续删除");
  const root = command.expectedSubtree[0];
  const entry = {
    id: randomUUID(), commandId: command.id, rootId: root.id, title: root.title,
    parentId: root.parentId, index: root.index, nodes: copy(command.expectedSubtree),
    status: "reserved", restorable: false, createdAt: timestamp,
  };
  if (trashBytes([...client.trash, entry]) > LIMITS.bytes) throw failure("BOOKMARK_TRASH_FULL", "删除恢复记录超过 20 MB，请先恢复需要保留的记录");
  client.trash.push(entry); command.trashId = entry.id;
}
function finishReceipt(client, receipt) {
  const known = client.receipts.find(item => item.id === receipt.id);
  if (known) {
    if (JSON.stringify(known) !== JSON.stringify(receipt)) throw failure("BOOKMARK_RECEIPT_MISMATCH", "Chrome 回执标识重复但内容不同，已暂停处理");
    return false;
  }
  const head = client.pending[0];
  if (!head || head.id !== receipt.commandId) throw failure("BOOKMARK_UNEXPECTED_RECEIPT", "Chrome 回执与当前操作不一致，未更改队列");
  if (receipt.status === "applied") {
    if (head.type === "remove") {
      const deleted = client.trash.find(item => item.id === head.trashId);
      if (deleted) { deleted.status = "deleted"; deleted.restorable = true; }
    } else if (head.type === "restore") {
      const restored = client.trash.find(item => item.id === head.trashId);
      if (restored) { restored.status = "restored"; restored.restorable = false; }
    }
    client.pending.shift();
  } else {
    head.state = receipt.status; head.code = receipt.code || `CHROME_${receipt.status.toUpperCase()}`;
    if (head.type === "restore" && receipt.status === "uncertain") {
      const entry = client.trash.find(item => item.id === head.trashId);
      if (entry) { entry.status = "uncertain"; entry.restorable = false; }
    }
  }
  client.receipts.push(receipt);
  if (client.receipts.length > MAX_RECEIPTS) client.receipts.splice(0, client.receipts.length - MAX_RECEIPTS);
  return true;
}

class BookmarkSyncStore {
  constructor(filePath, { now = () => Date.now() } = {}) {
    if (typeof filePath !== "string" || (!path.isAbsolute(filePath) && filePath !== ":memory:")) throw failure("BOOKMARK_DATABASE_PATH", "书签数据库需要绝对路径");
    if (filePath !== ":memory:") fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const { DatabaseSync } = require("node:sqlite");
    this.db = new DatabaseSync(filePath); this.now = now;
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.exec(`CREATE TABLE IF NOT EXISTS qiye_bookmark_meta(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS qiye_bookmark_clients(client_id TEXT PRIMARY KEY,payload_json TEXT NOT NULL);
        INSERT INTO qiye_bookmark_meta(id,version) VALUES(1,1) ON CONFLICT(id) DO NOTHING;`);
      if (this.db.prepare("SELECT version FROM qiye_bookmark_meta WHERE id=1").get().version !== 1) throw failure("BOOKMARK_DATABASE_VERSION", "书签数据库版本不受支持，原数据已保留");
      this.db.exec("COMMIT");
    } catch (error) { this.db.exec("ROLLBACK"); this.db.close(); throw error; }
  }
  timestamp() { return new Date(this.now()).toISOString(); }
  read(clientId) {
    const row = this.db.prepare("SELECT payload_json FROM qiye_bookmark_clients WHERE client_id=?").get(identifier(clientId));
    if (!row) return null;
    try { return JSON.parse(row.payload_json); } catch { throw failure("BOOKMARK_DATABASE_CORRUPT", "本机书签数据无法读取，原记录已保留"); }
  }
  change(clientId, operation) {
    identifier(clientId); this.db.exec("BEGIN IMMEDIATE");
    try {
      const client = this.read(clientId);
      const result = operation(client);
      if (result.client) this.db.prepare("INSERT INTO qiye_bookmark_clients(client_id,payload_json) VALUES(?,?) ON CONFLICT(client_id) DO UPDATE SET payload_json=excluded.payload_json")
        .run(clientId, JSON.stringify(result.client));
      this.db.exec("COMMIT"); return result.value;
    } catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  list() {
    return this.db.prepare("SELECT payload_json FROM qiye_bookmark_clients ORDER BY rowid").all().map(row => summary(JSON.parse(row.payload_json)));
  }
  get(clientId) {
    const client = this.read(clientId);
    return client ? publicState(client) : null;
  }
  connect(clientId, label) {
    return this.change(clientId, current => {
      if (!current?.connected && this.list().filter(item => item.connected).length >= MAX_CLIENTS) throw failure("BOOKMARK_CLIENT_LIMIT", "最多同时连接 8 个 Chrome 配置");
      const client = current || { clientId, label: labelText(label), connected: true, initialized: false, revision: 0, nodes: [], pending: [], trash: [], receipts: [], lastSeenAt: null };
      client.connected = true; client.label = labelText(label || client.label); client.awaitingSnapshot = true; client.revision++;
      return { client, value: publicState(client) };
    });
  }
  receive(clientId, label, input) {
    const nodes = normalizeTree(input?.nodes);
    const receipt = input?.receipt == null ? null : normalizeReceipt(input.receipt);
    return this.change(clientId, client => {
      if (!client) throw failure("BOOKMARK_CLIENT_NOT_FOUND", "Chrome 配对不存在，请重新连接扩展");
      if (!client.connected) throw failure("BOOKMARK_DISCONNECTED", "Chrome 配对已断开，本次未同步书签");
      let changed = !client.initialized || fingerprint(nodes) !== fingerprint(client.nodes);
      client.nodes = nodes; client.initialized = true; client.awaitingSnapshot = false;
      client.lastSeenAt = this.timestamp();
      const labelValue = labelText(label || client.label);
      if (labelValue !== client.label) { client.label = labelValue; changed = true; }
      if (receipt) changed = finishReceipt(client, receipt) || changed;
      const head = client.pending[0];
      if (head?.state === "queued") {
        if (!expectedMatches(nodes, head)) { head.state = "conflict"; head.code = "CHROME_CHANGED_BEFORE_APPLY"; }
        else { head.state = "sent"; head.sentAt = this.timestamp(); }
        changed = true;
      }
      if (changed) client.revision++;
      const command = head?.state === "sent" ? wireCommand(head) : null;
      return { client, value: { command, ackReceiptId: receipt?.id || null, revision: client.revision } };
    });
  }
  queue(clientId, input) {
    return this.change(clientId, client => {
      if (!client) throw failure("BOOKMARK_CLIENT_NOT_FOUND", "Chrome 配对不存在，请重新连接扩展");
      assertActive(client); assertRevision(client, input?.revision);
      if (client.pending.length >= MAX_PENDING) throw failure("BOOKMARK_QUEUE_FULL", "等待同步的操作已达 100 条，请先连接 Chrome 完成同步");
      const command = { id: randomUUID(), ...validateCommand(client.nodes, input, client.trash), createdAt: this.timestamp(), state: "queued" };
      if (client.pending.some(item => command.nodeId && item.nodeId === command.nodeId || command.trashId && item.trashId === command.trashId)) throw failure("BOOKMARK_ALREADY_QUEUED", "这个书签已有等待处理的操作，请先完成或处理冲突");
      if (client.pending.some(item => item.type === "remove" && item.expectedSubtree.some(node => node.id === command.nodeId || node.id === command.parentId))) throw failure("BOOKMARK_ALREADY_QUEUED", "这个位置属于等待删除的文件夹，请先完成或处理该删除操作");
      if (command.type === "remove") {
        const ids = new Set(command.expectedSubtree.map(node => node.id));
        if (client.pending.some(item => ids.has(item.nodeId) || ids.has(item.parentId))) throw failure("BOOKMARK_ALREADY_QUEUED", "该文件夹中还有等待同步的操作，请先处理完成");
        reserveTrash(client, command, command.createdAt);
      }
      client.pending.push(command); client.revision++;
      return { client, value: publicState(client) };
    });
  }
  resolve(clientId, commandId, choice, revision) {
    identifier(commandId);
    if (!["keep-chrome", "retry-qiye"].includes(choice)) throw failure("BOOKMARK_RESOLUTION_INVALID", "请选择保留 Chrome 当前内容或按栖页操作重试");
    return this.change(clientId, client => {
      if (!client) throw failure("BOOKMARK_CLIENT_NOT_FOUND", "Chrome 配对不存在，请重新连接扩展");
      assertActive(client); assertRevision(client, revision);
      const head = client.pending[0];
      if (!head || head.id !== commandId || !["conflict", "failed", "uncertain"].includes(head.state)) throw failure("BOOKMARK_RESOLUTION_STALE", "这条操作当前不需要处理，请刷新列表");
      if (choice === "keep-chrome") {
        if (head.type === "remove") {
          const exists = client.nodes.some(node => node.id === head.nodeId);
          if (exists) client.trash = client.trash.filter(item => item.id !== head.trashId);
          else {
            const entry = client.trash.find(item => item.id === head.trashId);
            if (entry) { entry.status = "deleted"; entry.restorable = true; }
          }
        }
        client.pending.shift();
      } else {
        if (head.state === "uncertain" && ["create", "restore"].includes(head.type)) throw failure("BOOKMARK_UNCERTAIN_CREATE", "创建结果尚不确定，请先核对 Chrome 后保留当前内容，不能直接重试以免重复新增");
        const rebuilt = validateCommand(client.nodes, head, client.trash);
        if (head.type === "remove") {
          const entry = client.trash.find(item => item.id === head.trashId);
          if (entry) {
            const replacement = { ...entry, nodes: copy(rebuilt.expectedSubtree), rootId: rebuilt.expected.id, title: rebuilt.expected.title,
              parentId: rebuilt.expected.parentId, index: rebuilt.expected.index, status: "reserved", restorable: false };
            const nextTrash = client.trash.map(item => item.id === entry.id ? replacement : item);
            if (trashBytes(nextTrash) > LIMITS.bytes) throw failure("BOOKMARK_TRASH_FULL", "最新子树超过删除恢复容量，本次未重试");
            client.trash = nextTrash;
          }
        }
        client.pending[0] = { id: randomUUID(), ...rebuilt, ...(head.trashId ? { trashId: head.trashId } : {}), createdAt: this.timestamp(), state: "queued" };
        const entry = client.trash.find(item => item.id === head.trashId);
        if (entry) entry.commandId = client.pending[0].id;
      }
      client.revision++;
      return { client, value: publicState(client) };
    });
  }
  disconnect(clientId) {
    return this.change(clientId, client => {
      if (!client) throw failure("BOOKMARK_CLIENT_NOT_FOUND", "Chrome 配对不存在，请重新连接扩展");
      if (client.connected) { client.connected = false; client.revision++; }
      return { client, value: publicState(client) };
    });
  }
  purgeTrash(clientId, trashId, revision) {
    identifier(trashId);
    return this.change(clientId, client => {
      if (!client) throw failure("BOOKMARK_CLIENT_NOT_FOUND", "Chrome 配对不存在，请重新连接扩展");
      assertRevision(client, revision);
      const entry = client.trash.find(item => item.id === trashId);
      if (!entry) throw failure("BOOKMARK_TRASH_UNAVAILABLE", "这份恢复记录已不存在，请刷新列表");
      if (!["deleted", "restored"].includes(entry.status) || client.pending.some(item => item.trashId === trashId)) throw failure("BOOKMARK_TRASH_IN_USE", "这份恢复记录仍有关联操作或结果尚不确定，暂时不能清理");
      client.trash = client.trash.filter(item => item.id !== trashId); client.revision++;
      return { client, value: publicState(client) };
    });
  }
  close() { if (this.db) { this.db.close(); this.db = null; } }
}

function createBookmarkSyncStore(filePath, options) { return new BookmarkSyncStore(filePath, options); }
module.exports = { createBookmarkSyncStore, BookmarkSyncStore, MAX_PENDING, MAX_TRASH, MAX_CLIENTS };
