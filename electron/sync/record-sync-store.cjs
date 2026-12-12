const { randomUUID } = require("node:crypto");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const {
  applyEntityOperationToState,
  buildSyncEntities,
  conflictPolicyFor,
  payloadHash,
  syncOptionEnabled,
} = require("./entity-adapters.cjs");
const { normalizeVector, mergeVectors, nextVector, compareVectors } = require("./version-vector.cjs");

const DATABASE_SCHEMA_VERSION = 2;
const DEFAULT_PROVIDER_ID = "google-drive";

function json(value) {
  return JSON.stringify(value == null ? null : value);
}

function parseJson(value, fallback = null) {
  try {
    return JSON.parse(String(value));
  } catch {
    return fallback;
  }
}

function nowIso(now) {
  return new Date(now()).toISOString();
}

class RecordSyncStore {
  constructor(filePath, options = {}) {
    this.filePath = path.resolve(filePath);
    this.now = typeof options.now === "function" ? options.now : () => Date.now();
    this.deviceName = String(options.deviceName || "This device").slice(0, 160);
    this.platform = String(options.platform || process.platform).slice(0, 40);
    this.appVersion = String(options.appVersion || "unknown").slice(0, 40);
    this.schemaVersion = Number(options.schemaVersion) || 0;
    this.db = null;
    this.deviceId = null;
  }

  open() {
    if (this.db) return this.db;
    this.db = new DatabaseSync(this.filePath);
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
    try {
      this._migrate();
      this._ensureDevice();
    } catch (error) {
      this.db.close();
      this.db = null;
      throw error;
    }
    return this.db;
  }

  close() {
    if (!this.db) return;
    this.db.close();
    this.db = null;
  }

  readState() {
    this.open();
    return parseJson(this.db.prepare("SELECT state_json FROM app_state WHERE id='primary'").get()?.state_json, {});
  }

  _migrate() {
    const db = this.db;
    const current = Number(db.prepare("PRAGMA user_version").get().user_version) || 0;
    if (current > DATABASE_SCHEMA_VERSION) {
      throw new Error(`同步数据库版本 ${current} 高于当前支持的版本 ${DATABASE_SCHEMA_VERSION}`);
    }
    if (current > 0 && current < DATABASE_SCHEMA_VERSION) {
      // VACUUM INTO reads a consistent SQLite snapshot, including committed WAL data.
      // A unique local-only file preserves the old format before any DDL is changed.
      const backupPath = `${this.filePath}.pre-migration-v${current}-${new Date(this.now()).toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}.db`;
      db.prepare("VACUUM INTO ?").run(backupPath);
      this.migrationBackupPath = backupPath;
    }
    db.exec("BEGIN IMMEDIATE");
    try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_state (
        id TEXT PRIMARY KEY,
        state_json TEXT NOT NULL,
        schema_version INTEGER NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sync_devices (
        device_id TEXT PRIMARY KEY,
        device_name TEXT NOT NULL,
        platform TEXT NOT NULL,
        app_version TEXT NOT NULL,
        schema_version INTEGER NOT NULL,
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        is_local INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS sync_state (
        provider_id TEXT PRIMARY KEY,
        account_id TEXT,
        local_revision INTEGER NOT NULL DEFAULT 0,
        last_uploaded_revision INTEGER NOT NULL DEFAULT 0,
        last_downloaded_revision INTEGER NOT NULL DEFAULT 0,
        drive_page_token TEXT,
        last_sync_at TEXT,
        last_successful_sync_at TEXT,
        last_error_code TEXT,
        status TEXT NOT NULL DEFAULT 'notConfigured'
      );
      CREATE TABLE IF NOT EXISTS sync_entities (
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        revision INTEGER NOT NULL,
        payload_json TEXT NOT NULL,
        payload_hash TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        device_id TEXT NOT NULL,
        PRIMARY KEY(entity_type, entity_id)
      );
      CREATE TABLE IF NOT EXISTS sync_outbox (
        operation_id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        operation TEXT NOT NULL CHECK(operation IN ('create','update','delete')),
        base_revision INTEGER NOT NULL,
        entity_revision INTEGER NOT NULL,
        local_revision INTEGER NOT NULL,
        payload_json TEXT,
        device_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'pending',
        retry_count INTEGER NOT NULL DEFAULT 0,
        last_error_code TEXT,
        uploaded_batch_id TEXT
      );
      CREATE INDEX IF NOT EXISTS sync_outbox_pending_idx ON sync_outbox(state, local_revision);
      CREATE TABLE IF NOT EXISTS sync_inbox (
        operation_id TEXT PRIMARY KEY,
        operation_json TEXT NOT NULL,
        received_at TEXT NOT NULL,
        batch_id TEXT
      );
      CREATE TABLE IF NOT EXISTS sync_applied_operations (
        operation_id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        applied_at TEXT NOT NULL,
        batch_id TEXT
      );
      CREATE TABLE IF NOT EXISTS sync_tombstones (
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        deleted_at TEXT NOT NULL,
        deleted_by_device_id TEXT NOT NULL,
        revision INTEGER NOT NULL,
        expires_at TEXT NOT NULL,
        PRIMARY KEY(entity_type, entity_id)
      );
      CREATE TABLE IF NOT EXISTS sync_conflicts (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        local_version TEXT,
        remote_version TEXT,
        base_version TEXT,
        conflict_type TEXT NOT NULL,
        detected_at TEXT NOT NULL,
        resolved_at TEXT,
        resolution TEXT
      );
      CREATE INDEX IF NOT EXISTS sync_conflicts_open_idx ON sync_conflicts(resolved_at, detected_at);
      CREATE TABLE IF NOT EXISTS sync_snapshots (
        id TEXT PRIMARY KEY,
        revision INTEGER NOT NULL,
        checksum TEXT NOT NULL,
        created_at TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'local'
      );
      CREATE TABLE IF NOT EXISTS shortcut_profiles (
        id TEXT PRIMARY KEY,
        platform TEXT NOT NULL,
        name TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS shortcut_bindings (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES shortcut_profiles(id) ON DELETE CASCADE,
        action_id TEXT NOT NULL,
        platform TEXT NOT NULL,
        scope TEXT NOT NULL,
        accelerator TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        is_default INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL,
        UNIQUE(profile_id, action_id)
      );
    `);
    for (const table of ["sync_entities", "sync_tombstones", "sync_outbox"]) {
      if (!db.prepare(`PRAGMA table_info(${table})`).all().some((column) => column.name === "vector_json")) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN vector_json TEXT`);
      }
    }
    if (current < DATABASE_SCHEMA_VERSION) db.exec(`PRAGMA user_version=${DATABASE_SCHEMA_VERSION}`);
    db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  _ensureDevice() {
    const db = this.db;
    const existing = db.prepare("SELECT device_id FROM sync_devices WHERE is_local=1 LIMIT 1").get();
    const timestamp = nowIso(this.now);
    this.deviceId = existing?.device_id || randomUUID();
    db.prepare(`INSERT INTO sync_devices
      (device_id, device_name, platform, app_version, schema_version, first_seen_at, last_seen_at, is_local)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT(device_id) DO UPDATE SET
        device_name=excluded.device_name, platform=excluded.platform,
        app_version=excluded.app_version, schema_version=excluded.schema_version,
        last_seen_at=excluded.last_seen_at, is_local=1`).run(
      this.deviceId, this.deviceName, this.platform, this.appVersion,
      this.schemaVersion, timestamp, timestamp,
    );
    db.prepare(`INSERT INTO sync_state(provider_id, status) VALUES (?, 'notConfigured')
      ON CONFLICT(provider_id) DO NOTHING`).run(DEFAULT_PROVIDER_ID);
  }

  backupBeforeStateMigration(nextVersion) {
    this.open();
    const row = this.db.prepare("SELECT schema_version FROM app_state WHERE id='primary'").get();
    if (!row || Number(row.schema_version) >= nextVersion) return null;
    const target = `${this.filePath}.pre-state-v${row.schema_version}-${randomUUID().slice(0, 8)}.db`;
    this.db.prepare("VACUUM INTO ?").run(target);
    return target;
  }

  initialize(fallbackState) {
    this.open();
    const row = this.db.prepare("SELECT state_json FROM app_state WHERE id='primary'").get();
    if (row) {
      const state = parseJson(row.state_json);
      if (!state || typeof state !== "object") throw new Error("本地同步数据库中的应用状态已损坏");
      return { state, migrated: false, deviceId: this.deviceId };
    }
    this._seed(fallbackState);
    return { state: fallbackState, migrated: true, deviceId: this.deviceId };
  }

  _seed(state) {
    const timestamp = nowIso(this.now);
    const entities = buildSyncEntities(state);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.prepare("INSERT INTO app_state(id,state_json,schema_version,updated_at) VALUES('primary',?,?,?)")
        .run(json(state), Number(state?.version) || this.schemaVersion, timestamp);
      const insert = this.db.prepare(`INSERT INTO sync_entities
        (entity_type,entity_id,revision,payload_json,payload_hash,updated_at,device_id,vector_json)
        VALUES(?,?,?,?,?,?,?,?)`);
      for (const entity of entities.values()) {
        insert.run(entity.entityType, entity.entityId, 1, json(entity.payload), entity.payloadHash, entity.updatedAt, this.deviceId, json({ legacy: 1 }));
      }
      this._replaceShortcutTables(state);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  _replaceShortcutTables(state) {
    const profiles = Array.isArray(state?.shortcutProfiles) ? state.shortcutProfiles : [];
    const bindings = Array.isArray(state?.shortcutBindings) ? state.shortcutBindings : [];
    this.db.prepare("DELETE FROM shortcut_bindings").run();
    this.db.prepare("DELETE FROM shortcut_profiles").run();
    const insertProfile = this.db.prepare("INSERT INTO shortcut_profiles(id,platform,name,updated_at) VALUES(?,?,?,?)");
    const validProfileIds = new Set();
    for (const profile of profiles) {
      const id = String(profile?.id || "").trim();
      const platform = String(profile?.platform || "").trim();
      if (!id || !["windows", "macos", "linux"].includes(platform)) continue;
      insertProfile.run(id, platform, String(profile.name || `${platform} shortcuts`).slice(0, 160), String(profile.updatedAt || nowIso(this.now)));
      validProfileIds.add(id);
    }
    const insertBinding = this.db.prepare(`INSERT INTO shortcut_bindings
      (id,profile_id,action_id,platform,scope,accelerator,enabled,is_default,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?)`);
    for (const binding of bindings) {
      const profileId = String(binding?.profileId || "").trim();
      if (!validProfileIds.has(profileId)) continue;
      insertBinding.run(
        String(binding.id || randomUUID()), profileId, String(binding.actionId || "").slice(0, 128),
        String(binding.platform || "").slice(0, 20), String(binding.scope || "app").slice(0, 20),
        binding.accelerator == null ? null : String(binding.accelerator).slice(0, 100),
        binding.enabled === false ? 0 : 1, binding.isDefault === true ? 1 : 0,
        String(binding.updatedAt || nowIso(this.now)),
      );
    }
  }

  commitState(state, options = {}) {
    this.open();
    const emitOutbox = options.emitOutbox !== false;
    const timestamp = nowIso(this.now);
    const nextEntities = buildSyncEntities(state);
    const currentRows = this.db.prepare("SELECT * FROM sync_entities").all();
    const current = new Map(currentRows.map((row) => [`${row.entity_type}:${row.entity_id}`, row]));
    const syncState = this.db.prepare("SELECT local_revision FROM sync_state WHERE provider_id=?").get(DEFAULT_PROVIDER_ID);
    let localRevision = Number(syncState?.local_revision) || 0;
    let changeCount = 0;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const upsertEntity = this.db.prepare(`INSERT INTO sync_entities
        (entity_type,entity_id,revision,payload_json,payload_hash,updated_at,device_id)
        VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(entity_type,entity_id) DO UPDATE SET
          revision=excluded.revision,payload_json=excluded.payload_json,payload_hash=excluded.payload_hash,
          updated_at=excluded.updated_at,device_id=excluded.device_id`);
      const insertOutbox = this.db.prepare(`INSERT INTO sync_outbox
        (operation_id,entity_type,entity_id,operation,base_revision,entity_revision,local_revision,payload_json,device_id,created_at,state)
        VALUES(?,?,?,?,?,?,?,?,?,?,'pending')`);
      for (const [key, entity] of nextEntities) {
        const previous = current.get(key);
        if (previous?.payload_hash === entity.payloadHash) continue;
        const previousTombstone = previous ? null : this.db.prepare("SELECT * FROM sync_tombstones WHERE entity_type=? AND entity_id=?").get(entity.entityType, entity.entityId);
        const baseRevision = Number(previous?.revision || previousTombstone?.revision) || 0;
        const entityRevision = baseRevision + 1;
        const vector = nextVector(parseJson(previous?.vector_json || previousTombstone?.vector_json), this.deviceId, baseRevision);
        localRevision += 1;
        changeCount += 1;
        upsertEntity.run(
          entity.entityType, entity.entityId, entityRevision, json(entity.payload),
          entity.payloadHash, entity.updatedAt, this.deviceId,
        );
        this.db.prepare("UPDATE sync_entities SET vector_json=? WHERE entity_type=? AND entity_id=?")
          .run(json(vector), entity.entityType, entity.entityId);
        this.db.prepare("DELETE FROM sync_tombstones WHERE entity_type=? AND entity_id=?")
          .run(entity.entityType, entity.entityId);
        const operationId = randomUUID();
        if (emitOutbox) insertOutbox.run(
          operationId, entity.entityType, entity.entityId,
          previous ? "update" : "create", baseRevision, entityRevision, localRevision,
          json(entity.payload), this.deviceId, timestamp,
        );
        if (emitOutbox) this.db.prepare("UPDATE sync_outbox SET vector_json=? WHERE operation_id=?").run(json(vector), operationId);
      }
      for (const [key, previous] of current) {
        if (nextEntities.has(key)) continue;
        // An opted-out category is absent from the sync projection, not deleted by the user.
        if (!syncOptionEnabled(state, previous.entity_type)) continue;
        const entityRevision = Number(previous.revision) + 1;
        const vector = nextVector(parseJson(previous.vector_json), this.deviceId, Number(previous.revision));
        localRevision += 1;
        changeCount += 1;
        this.db.prepare("DELETE FROM sync_entities WHERE entity_type=? AND entity_id=?")
          .run(previous.entity_type, previous.entity_id);
        this.db.prepare(`INSERT INTO sync_tombstones
          (entity_type,entity_id,deleted_at,deleted_by_device_id,revision,expires_at)
          VALUES(?,?,?,?,?,?)
          ON CONFLICT(entity_type,entity_id) DO UPDATE SET
            deleted_at=excluded.deleted_at,deleted_by_device_id=excluded.deleted_by_device_id,
            revision=excluded.revision,expires_at=excluded.expires_at`).run(
          previous.entity_type, previous.entity_id, timestamp, this.deviceId, entityRevision,
          new Date(this.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
        );
        this.db.prepare("UPDATE sync_tombstones SET vector_json=? WHERE entity_type=? AND entity_id=?")
          .run(json(vector), previous.entity_type, previous.entity_id);
        const operationId = randomUUID();
        if (emitOutbox) insertOutbox.run(
          operationId, previous.entity_type, previous.entity_id, "delete",
          Number(previous.revision), entityRevision, localRevision, null, this.deviceId, timestamp,
        );
        if (emitOutbox) this.db.prepare("UPDATE sync_outbox SET vector_json=? WHERE operation_id=?").run(json(vector), operationId);
      }
      this.db.prepare(`INSERT INTO app_state(id,state_json,schema_version,updated_at)
        VALUES('primary',?,?,?) ON CONFLICT(id) DO UPDATE SET
        state_json=excluded.state_json,schema_version=excluded.schema_version,updated_at=excluded.updated_at`)
        .run(json(state), Number(state?.version) || this.schemaVersion, timestamp);
      this.db.prepare("UPDATE sync_state SET local_revision=? WHERE provider_id=?")
        .run(localRevision, DEFAULT_PROVIDER_ID);
      this._replaceShortcutTables(state);
      if (typeof options.beforeCommit === "function") options.beforeCommit();
      this.db.exec("COMMIT");
      return { state, changeCount, localRevision, deviceId: this.deviceId };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  pendingOperations(limit = 100) {
    this.open();
    const state = parseJson(this.db.prepare("SELECT state_json FROM app_state WHERE id='primary'").get()?.state_json, {});
    return this.db.prepare(`SELECT * FROM sync_outbox WHERE state='pending'
      ORDER BY local_revision ASC`).all().filter((row) => syncOptionEnabled(state, row.entity_type))
      .slice(0, Math.max(1, Math.min(500, Number(limit) || 100))).map((row) => ({
      operationId: row.operation_id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      operation: row.operation,
      baseRevision: Number(row.base_revision),
      entityRevision: Number(row.entity_revision),
      localRevision: Number(row.local_revision),
      payload: row.payload_json ? parseJson(row.payload_json) : null,
      deviceId: row.device_id,
      deviceName: this.deviceName,
      createdAt: row.created_at,
      versionVector: parseJson(row.vector_json),
    }));
  }

  markUploaded(operationIds, batchId) {
    this.open();
    const ids = Array.from(new Set((operationIds || []).map(String).filter(Boolean)));
    if (!ids.length) return;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const update = this.db.prepare("UPDATE sync_outbox SET state='uploaded',uploaded_batch_id=?,last_error_code=NULL WHERE operation_id=?");
      for (const id of ids) update.run(String(batchId || ""), id);
      const last = this.db.prepare("SELECT MAX(local_revision) value FROM sync_outbox WHERE state='uploaded'").get();
      this.db.prepare("UPDATE sync_state SET last_uploaded_revision=? WHERE provider_id=?")
        .run(Number(last?.value) || 0, DEFAULT_PROVIDER_ID);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  markUploadFailure(operationIds, errorCode) {
    this.open();
    const update = this.db.prepare("UPDATE sync_outbox SET retry_count=retry_count+1,last_error_code=? WHERE operation_id=?");
    for (const id of operationIds || []) update.run(String(errorCode || "SYNC_UPLOAD_FAILED").slice(0, 120), String(id));
  }

  hasAppliedOperation(operationId) {
    this.open();
    return Boolean(this.db.prepare("SELECT 1 found FROM sync_applied_operations WHERE operation_id=?").get(String(operationId || "")));
  }

  applyRemoteOperations(operations, options = {}) {
    this.open();
    let state = parseJson(this.db.prepare("SELECT state_json FROM app_state WHERE id='primary'").get()?.state_json, {});
    const batchId = String(options.batchId || "");
    const timestamp = nowIso(this.now);
    let appliedCount = 0;
    let conflictCount = 0;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const raw of Array.isArray(operations) ? operations : []) {
        const operation = {
          operationId: String(raw.operationId || ""),
          deviceId: String(raw.deviceId || "unknown"),
          deviceName: String(raw.deviceName || "").slice(0, 160),
          entityType: String(raw.entityType || ""),
          entityId: String(raw.entityId || ""),
          operation: ["create", "update", "delete"].includes(raw.operation) ? raw.operation : "update",
          baseRevision: Number(raw.baseRevision) || 0,
          entityRevision: Number(raw.entityRevision) || 1,
          payload: raw.payload == null ? null : raw.payload,
          createdAt: raw.createdAt || timestamp,
          versionVector: normalizeVector(raw.versionVector),
        };
        if (!operation.operationId || !operation.entityType || !operation.entityId) continue;
        if (this.db.prepare("SELECT 1 found FROM sync_applied_operations WHERE operation_id=?").get(operation.operationId)) continue;
        if (!syncOptionEnabled(state, operation.entityType)) {
          // Do not mark deferred operations applied: the Drive changes cursor may move on,
          // but this local inbox preserves them until the user enables the category again.
          this.db.prepare("INSERT OR IGNORE INTO sync_inbox(operation_id,operation_json,received_at,batch_id) VALUES(?,?,?,?)")
            .run(operation.operationId, json(operation), timestamp, batchId);
          continue;
        }
        const local = this.db.prepare("SELECT * FROM sync_entities WHERE entity_type=? AND entity_id=?")
          .get(operation.entityType, operation.entityId);
        const tombstone = this.db.prepare("SELECT * FROM sync_tombstones WHERE entity_type=? AND entity_id=?")
          .get(operation.entityType, operation.entityId);
        const localRevision = Number(local?.revision || tombstone?.revision) || 0;
        const localVector = parseJson(local?.vector_json || tombstone?.vector_json);
        const order = compareVectors(localVector, operation.versionVector);
        const remoteHash = operation.payload == null ? "" : payloadHash(operation.payload);
        const sameContent = operation.operation === "delete" ? !local : local?.payload_hash === remoteHash;
        const diverged = Boolean(
          !sameContent && (local || tombstone) && (order === "concurrent" || order === "equal" ||
            (order === "unknown" && localRevision !== operation.baseRevision)),
        );
        let shouldApply = order !== "local";
        if (order === "unknown" && operation.entityRevision < localRevision) shouldApply = false;
        if (diverged && shouldApply) {
          const policy = conflictPolicyFor(operation.entityType);
          if (policy === "manual") {
            const conflictId = randomUUID();
            this.db.prepare(`INSERT INTO sync_conflicts
              (id,entity_type,entity_id,local_version,remote_version,base_version,conflict_type,detected_at)
              VALUES(?,?,?,?,?,?,?,?)`).run(
              conflictId, operation.entityType, operation.entityId,
              local?.payload_json || "null", json(operation.operation === "delete" ? null : operation.payload),
              json({ revision: operation.baseRevision, localRevision, remoteRevision: operation.entityRevision,
                localVector, remoteVector: operation.versionVector, remoteOperationId: operation.operationId,
                localDeviceId: local?.device_id || tombstone?.deleted_by_device_id,
                remoteDeviceId: operation.deviceId, remoteDeviceName: operation.deviceName }),
              `${operation.entityType}-${operation.operation === "delete" || tombstone ? "delete-update" : "concurrent-update"}`, timestamp,
            );
            conflictCount += 1;
            shouldApply = false;
          } else {
            const localUpdated = Date.parse(local?.updated_at || tombstone?.deleted_at || "") || 0;
            const remoteUpdated = Date.parse(operation.payload?.updatedAt || operation.createdAt || "") || 0;
            shouldApply = remoteUpdated > localUpdated || (remoteUpdated === localUpdated && operation.deviceId > (local?.device_id || tombstone?.deleted_by_device_id || ""));
          }
        }
        if (shouldApply) {
          if (operation.operation === "delete") {
            this.db.prepare("DELETE FROM sync_entities WHERE entity_type=? AND entity_id=?")
              .run(operation.entityType, operation.entityId);
            this.db.prepare(`INSERT INTO sync_tombstones
              (entity_type,entity_id,deleted_at,deleted_by_device_id,revision,expires_at)
              VALUES(?,?,?,?,?,?) ON CONFLICT(entity_type,entity_id) DO UPDATE SET
              deleted_at=excluded.deleted_at,deleted_by_device_id=excluded.deleted_by_device_id,
              revision=MAX(sync_tombstones.revision,excluded.revision),expires_at=excluded.expires_at`).run(
              operation.entityType, operation.entityId, operation.createdAt, operation.deviceId,
              operation.entityRevision, new Date(this.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
            );
            this.db.prepare("UPDATE sync_tombstones SET vector_json=? WHERE entity_type=? AND entity_id=?")
              .run(json(sameContent ? mergeVectors(localVector, operation.versionVector) : operation.versionVector), operation.entityType, operation.entityId);
          } else {
            if (!tombstone || order === "remote" || Number(tombstone.revision) < operation.entityRevision) {
              this.db.prepare(`INSERT INTO sync_entities
                (entity_type,entity_id,revision,payload_json,payload_hash,updated_at,device_id)
                VALUES(?,?,?,?,?,?,?) ON CONFLICT(entity_type,entity_id) DO UPDATE SET
                revision=excluded.revision,payload_json=excluded.payload_json,payload_hash=excluded.payload_hash,
                updated_at=excluded.updated_at,device_id=excluded.device_id`).run(
                operation.entityType, operation.entityId,
                Math.max(localRevision, operation.entityRevision), json(operation.payload), remoteHash,
                operation.payload?.updatedAt || operation.createdAt, operation.deviceId,
              );
              this.db.prepare("UPDATE sync_entities SET vector_json=? WHERE entity_type=? AND entity_id=?")
                .run(json(sameContent ? mergeVectors(localVector, operation.versionVector) : operation.versionVector), operation.entityType, operation.entityId);
              this.db.prepare("DELETE FROM sync_tombstones WHERE entity_type=? AND entity_id=?")
                .run(operation.entityType, operation.entityId);
            } else {
              shouldApply = false;
            }
          }
          if (shouldApply) {
            state = applyEntityOperationToState(state, operation);
            appliedCount += 1;
            // A resolution is an ordinary edit whose clock includes both reviewed branches.
            // Receiving it closes only conflicts that it causally covers, never newer edits.
            for (const conflict of this.db.prepare("SELECT id,base_version FROM sync_conflicts WHERE entity_type=? AND entity_id=? AND resolved_at IS NULL").all(operation.entityType, operation.entityId)) {
              const base = parseJson(conflict.base_version, {});
              const covers = [base.localVector, base.remoteVector].every((vector) =>
                vector && ["remote", "equal"].includes(compareVectors(vector, operation.versionVector)));
              if (covers) this.db.prepare("UPDATE sync_conflicts SET resolved_at=?,resolution='remote-resolution' WHERE id=?").run(timestamp, conflict.id);
            }
          }
        }
        this.db.prepare(`INSERT INTO sync_applied_operations(operation_id,device_id,applied_at,batch_id)
          VALUES(?,?,?,?)`).run(operation.operationId, operation.deviceId, timestamp, batchId);
        this.db.prepare("DELETE FROM sync_inbox WHERE operation_id=?").run(operation.operationId);
      }
      this.db.prepare("UPDATE app_state SET state_json=?,schema_version=?,updated_at=? WHERE id='primary'")
        .run(json(state), Number(state.version) || this.schemaVersion, timestamp);
      const remaining = Number(this.db.prepare("SELECT COUNT(*) value FROM sync_conflicts WHERE resolved_at IS NULL").get().value);
      this.db.prepare("UPDATE sync_state SET last_downloaded_revision=last_downloaded_revision+?,status=? WHERE provider_id=?")
        .run(appliedCount, remaining ? "conflict" : "idle", DEFAULT_PROVIDER_ID);
      this._replaceShortcutTables(state);
      this.db.exec("COMMIT");
      return { state, appliedCount, conflictCount };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  createSnapshot() {
    this.open();
    const state = parseJson(this.db.prepare("SELECT state_json FROM app_state WHERE id='primary'").get()?.state_json, {});
    const entities = this.db.prepare("SELECT entity_type,entity_id,revision,payload_json,payload_hash,updated_at,device_id,vector_json FROM sync_entities ORDER BY entity_type,entity_id").all()
      .filter((row) => syncOptionEnabled(state, row.entity_type))
      .map((row) => ({
        entityType: row.entity_type, entityId: row.entity_id, revision: Number(row.revision),
        payload: parseJson(row.payload_json), payloadHash: row.payload_hash,
        updatedAt: row.updated_at, deviceId: row.device_id,
        versionVector: parseJson(row.vector_json),
      }));
    const revision = Number(this.db.prepare("SELECT local_revision FROM sync_state WHERE provider_id=?").get(DEFAULT_PROVIDER_ID)?.local_revision) || 0;
    const tombstones = this.db.prepare(`SELECT entity_type,entity_id,deleted_at,deleted_by_device_id,revision,expires_at,vector_json
      FROM sync_tombstones WHERE expires_at>? ORDER BY entity_type,entity_id`).all(nowIso(this.now))
      .filter((row) => syncOptionEnabled(state, row.entity_type)).map((row) => ({
      entityType: row.entity_type,
      entityId: row.entity_id,
      deletedAt: row.deleted_at,
      deletedByDeviceId: row.deleted_by_device_id,
      revision: Number(row.revision),
      expiresAt: row.expires_at,
      versionVector: parseJson(row.vector_json),
    }));
    return { revision, entities, tombstones };
  }

  applyDeferredOperations() {
    this.open();
    const state = parseJson(this.db.prepare("SELECT state_json FROM app_state WHERE id='primary'").get()?.state_json, {});
    const operations = this.db.prepare("SELECT operation_json FROM sync_inbox ORDER BY received_at,operation_id").all()
      .map((row) => parseJson(row.operation_json)).filter((operation) => operation && syncOptionEnabled(state, operation.entityType));
    return operations.length ? this.applyRemoteOperations(operations, { batchId: "deferred-inbox" }) : { state: null, appliedCount: 0, conflictCount: 0 };
  }

  recordSnapshot(snapshot) {
    this.open();
    this.db.prepare(`INSERT INTO sync_snapshots(id,revision,checksum,created_at,state)
      VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      revision=excluded.revision,checksum=excluded.checksum,created_at=excluded.created_at,state=excluded.state`).run(
      String(snapshot?.id || randomUUID()),
      Number(snapshot?.revision) || 0,
      String(snapshot?.checksum || ""),
      String(snapshot?.createdAt || nowIso(this.now)),
      "uploaded",
    );
  }

  applySnapshot(snapshot) {
    this.open();
    const operations = (snapshot?.entities || []).map((entity) => ({
      operationId: `snapshot:${snapshot.id || snapshot.checksum}:${entity.entityType}:${entity.entityId}`,
      deviceId: entity.deviceId || "snapshot",
      entityType: entity.entityType,
      entityId: entity.entityId,
      operation: "create",
      baseRevision: 0,
      entityRevision: Number(entity.revision) || 1,
      payload: entity.payload,
      createdAt: entity.updatedAt,
      versionVector: entity.versionVector,
    }));
    for (const tombstone of snapshot?.tombstones || []) {
      operations.push({
        operationId: `snapshot:${snapshot.id || snapshot.checksum}:delete:${tombstone.entityType}:${tombstone.entityId}`,
        deviceId: tombstone.deletedByDeviceId || snapshot.deviceId || "snapshot",
        entityType: tombstone.entityType,
        entityId: tombstone.entityId,
        operation: "delete",
        baseRevision: Math.max(0, Number(tombstone.revision) - 1),
        entityRevision: Number(tombstone.revision) || 1,
        payload: null,
        createdAt: tombstone.deletedAt || snapshot.createdAt,
        versionVector: tombstone.versionVector,
      });
    }
    return this.applyRemoteOperations(operations, { batchId: snapshot.id || "snapshot" });
  }

  setRuntimeState(patch = {}) {
    this.open();
    const allowed = {
      account_id: patch.accountId,
      drive_page_token: patch.drivePageToken,
      last_sync_at: patch.lastSyncAt,
      last_successful_sync_at: patch.lastSuccessfulSyncAt,
      last_error_code: patch.lastErrorCode,
      status: patch.status,
    };
    const entries = Object.entries(allowed).filter(([, value]) => value !== undefined);
    if (!entries.length) return this.runtimeSummary();
    const sql = `UPDATE sync_state SET ${entries.map(([key]) => `${key}=?`).join(",")} WHERE provider_id=?`;
    this.db.prepare(sql).run(...entries.map(([, value]) => value), DEFAULT_PROVIDER_ID);
    return this.runtimeSummary();
  }

  runtimeSummary() {
    this.open();
    const state = this.db.prepare("SELECT * FROM sync_state WHERE provider_id=?").get(DEFAULT_PROVIDER_ID) || {};
    const appState = this.db.prepare("SELECT updated_at FROM app_state WHERE id='primary'").get() || {};
    const currentState = parseJson(this.db.prepare("SELECT state_json FROM app_state WHERE id='primary'").get()?.state_json, {});
    const queuedByType = this.db.prepare("SELECT entity_type,COUNT(*) value FROM sync_outbox WHERE state='pending' GROUP BY entity_type").all();
    const pendingUploadCount = queuedByType.filter((row) => syncOptionEnabled(currentState, row.entity_type)).reduce((sum, row) => sum + Number(row.value), 0);
    const pausedUploadCount = queuedByType.filter((row) => !syncOptionEnabled(currentState, row.entity_type)).reduce((sum, row) => sum + Number(row.value), 0);
    const conflictCount = Number(this.db.prepare("SELECT COUNT(*) value FROM sync_conflicts WHERE resolved_at IS NULL").get().value) || 0;
    return {
      deviceId: this.deviceId,
      deviceName: this.deviceName,
      databasePath: this.filePath,
      databaseHealthy: true,
      status: state.status || "notConfigured",
      accountId: state.account_id || null,
      localRevision: Number(state.local_revision) || 0,
      lastUploadedRevision: Number(state.last_uploaded_revision) || 0,
      lastDownloadedRevision: Number(state.last_downloaded_revision) || 0,
      drivePageToken: state.drive_page_token || null,
      lastSyncAt: state.last_sync_at || null,
      lastSuccessfulSyncAt: state.last_successful_sync_at || null,
      lastErrorCode: state.last_error_code || null,
      lastLocalSaveAt: appState.updated_at || null,
      pendingUploadCount,
      pausedUploadCount,
      pendingApplyCount: Number(this.db.prepare("SELECT COUNT(*) value FROM sync_inbox").get().value) || 0,
      conflictCount,
    };
  }

  listConflicts() {
    this.open();
    return this.db.prepare("SELECT * FROM sync_conflicts WHERE resolved_at IS NULL ORDER BY detected_at DESC").all().map((row) => {
      const current = this.db.prepare("SELECT * FROM sync_entities WHERE entity_type=? AND entity_id=?").get(row.entity_type, row.entity_id);
      const tombstone = current ? null : this.db.prepare("SELECT * FROM sync_tombstones WHERE entity_type=? AND entity_id=?").get(row.entity_type, row.entity_id);
      const localVersion = current ? parseJson(current.payload_json) : null;
      const remoteVersion = parseJson(row.remote_version);
      const baseVersion = parseJson(row.base_version, {});
      return {
      id: row.id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      localVersion,
      remoteVersion,
      baseVersion,
      localDeviceId: current?.device_id || tombstone?.deleted_by_device_id || this.deviceId,
      remoteDeviceId: baseVersion.remoteDeviceId || "其他设备",
      remoteDeviceName: baseVersion.remoteDeviceName || "",
      canKeepBoth: ["task", "timelineEvent", "companionMemoryFact"].includes(row.entity_type) && Boolean(localVersion && remoteVersion),
      reviewToken: payloadHash({ id: row.id, localVersion, remoteVersion, revision: current?.revision || tombstone?.revision || 0, vector: parseJson(current?.vector_json || tombstone?.vector_json) }),
      conflictType: row.conflict_type,
      detectedAt: row.detected_at,
      };
    });
  }

  resolveConflict(request = {}) {
    this.open();
    const strategy = String(request.strategy || "");
    if (!["local", "remote", "both"].includes(strategy)) throw new Error("请选择保留本机、保留另一设备或保留两份");
    const conflict = this.listConflicts().find((item) => item.id === String(request.id || ""));
    if (!conflict) throw Object.assign(new Error("该冲突已解决或不存在，请刷新冲突列表"), { code: "SYNC_CONFLICT_NOT_FOUND" });
    if (request.reviewToken !== conflict.reviewToken) throw Object.assign(new Error("记录在预览后又有修改，请重新核对最新差异"), { code: "SYNC_CONFLICT_STALE" });
    if (strategy === "both" && !conflict.canKeepBoth) throw new Error("此记录不能保留两份；删除冲突请明确选择保留的版本");
    const timestamp = nowIso(this.now);
    let state = parseJson(this.db.prepare("SELECT state_json FROM app_state WHERE id='primary'").get()?.state_json, {});
    let localRevision = this.runtimeSummary().localRevision;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const current = this.db.prepare("SELECT * FROM sync_entities WHERE entity_type=? AND entity_id=?").get(conflict.entityType, conflict.entityId);
      const tombstone = current ? null : this.db.prepare("SELECT * FROM sync_tombstones WHERE entity_type=? AND entity_id=?").get(conflict.entityType, conflict.entityId);
      const baseRevision = Math.max(Number(current?.revision || tombstone?.revision) || 0, Number(conflict.baseVersion.remoteRevision) || 0, Number(conflict.baseVersion.revision) + 1 || 0);
      const vector = nextVector(mergeVectors(parseJson(current?.vector_json || tombstone?.vector_json),
        conflict.baseVersion.localVector, conflict.baseVersion.remoteVector || { legacy: baseRevision }), this.deviceId, baseRevision);
      const selected = strategy === "remote" ? conflict.remoteVersion : conflict.localVersion;
      const operations = [{ entityId: conflict.entityId, payload: selected, entityRevision: baseRevision + 1, baseRevision, versionVector: vector }];
      if (strategy === "both") {
        const duplicateId = randomUUID();
        const duplicate = { ...conflict.remoteVersion, id: duplicateId, createdAt: timestamp, updatedAt: timestamp };
        if (duplicate.title) duplicate.title = `${duplicate.title}（冲突副本）`;
        if (conflict.entityType === "task") {
          duplicate.reminderOffsets = [];
          duplicate.reminders = [];
        }
        operations.push({ entityId: duplicateId, payload: duplicate, entityRevision: 1, baseRevision: 0,
          versionVector: nextVector(null, this.deviceId) });
      }
      for (const operation of operations) {
        localRevision += 1;
        const deleting = operation.payload == null;
        if (deleting) {
          this.db.prepare("DELETE FROM sync_entities WHERE entity_type=? AND entity_id=?").run(conflict.entityType, operation.entityId);
          this.db.prepare(`INSERT INTO sync_tombstones(entity_type,entity_id,deleted_at,deleted_by_device_id,revision,expires_at,vector_json)
            VALUES(?,?,?,?,?,?,?) ON CONFLICT(entity_type,entity_id) DO UPDATE SET
            deleted_at=excluded.deleted_at,deleted_by_device_id=excluded.deleted_by_device_id,revision=excluded.revision,
            expires_at=excluded.expires_at,vector_json=excluded.vector_json`).run(conflict.entityType, operation.entityId, timestamp,
            this.deviceId, operation.entityRevision, new Date(this.now() + 180 * 86400000).toISOString(), json(operation.versionVector));
        } else {
          this.db.prepare(`INSERT INTO sync_entities(entity_type,entity_id,revision,payload_json,payload_hash,updated_at,device_id,vector_json)
            VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(entity_type,entity_id) DO UPDATE SET
            revision=excluded.revision,payload_json=excluded.payload_json,payload_hash=excluded.payload_hash,
            updated_at=excluded.updated_at,device_id=excluded.device_id,vector_json=excluded.vector_json`).run(conflict.entityType, operation.entityId,
            operation.entityRevision, json(operation.payload), payloadHash(operation.payload), timestamp, this.deviceId, json(operation.versionVector));
          this.db.prepare("DELETE FROM sync_tombstones WHERE entity_type=? AND entity_id=?").run(conflict.entityType, operation.entityId);
        }
        // Even "keep local" must upload a causal resolution, otherwise another device cannot converge.
        this.db.prepare(`INSERT INTO sync_outbox(operation_id,entity_type,entity_id,operation,base_revision,entity_revision,local_revision,payload_json,device_id,created_at,state,vector_json)
          VALUES(?,?,?,?,?,?,?,?,?,?,'pending',?)`).run(randomUUID(), conflict.entityType, operation.entityId, deleting ? "delete" : operation.baseRevision ? "update" : "create",
          operation.baseRevision, operation.entityRevision, localRevision, deleting ? null : json(operation.payload), this.deviceId, timestamp, json(operation.versionVector));
        state = applyEntityOperationToState(state, { entityType: conflict.entityType, entityId: operation.entityId, operation: deleting ? "delete" : "update", payload: operation.payload });
      }
      state.updatedAt = timestamp;
      this.db.prepare("UPDATE app_state SET state_json=?,updated_at=? WHERE id='primary'").run(json(state), timestamp);
      this.db.prepare("UPDATE sync_conflicts SET resolved_at=?,resolution=? WHERE id=?").run(timestamp, strategy, conflict.id);
      for (const older of this.db.prepare("SELECT id,base_version FROM sync_conflicts WHERE entity_type=? AND entity_id=? AND resolved_at IS NULL").all(conflict.entityType, conflict.entityId)) {
        const base = parseJson(older.base_version, {});
        if ([base.localVector, base.remoteVector].every((clock) => clock && ["remote", "equal"].includes(compareVectors(clock, vector)))) {
          this.db.prepare("UPDATE sync_conflicts SET resolved_at=?,resolution='superseded-resolution' WHERE id=?").run(timestamp, older.id);
        }
      }
      const remaining = Number(this.db.prepare("SELECT COUNT(*) value FROM sync_conflicts WHERE resolved_at IS NULL").get().value);
      this.db.prepare("UPDATE sync_state SET local_revision=?,status=? WHERE provider_id=?").run(localRevision, remaining ? "conflict" : "idle", DEFAULT_PROVIDER_ID);
      this._replaceShortcutTables(state);
      this.db.exec("COMMIT");
      return { state, resolvedId: conflict.id, strategy, queuedCount: operations.length, conflicts: this.listConflicts() };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}

module.exports = {
  DATABASE_SCHEMA_VERSION,
  DEFAULT_PROVIDER_ID,
  RecordSyncStore,
};
