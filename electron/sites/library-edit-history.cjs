const { randomUUID } = require("node:crypto");
const { normalizeSiteLibrary } = require("../site-library.cjs");
const {
  StateModelError,
  browserSnapshotFromTabs,
  findSiteByWorkspaceUrl,
  normalizeSiteOrders,
} = require("../state-model.cjs");

const MAX_BULK_SITES = 500;
const UNDO_TTL_MS = 5 * 60 * 1000;
const EDIT_FIELDS = ["order", "pinned"];
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const clone = (value) => structuredClone(value);

function failure(code, message, details) {
  throw new StateModelError(code, message, details);
}

function timestamp(value) {
  const input = typeof value === "function" ? value() : value;
  return new Date(input === undefined ? Date.now() : input).toISOString();
}

function validateSelection(state, input) {
  const workspaceId = typeof input?.workspaceId === "string" ? input.workspaceId.trim() : "";
  if (!state.workspaces?.some((workspace) => workspace.id === workspaceId)) {
    failure("WORKSPACE_NOT_FOUND", "找不到要整理的空间，请刷新后重试");
  }
  if (!Array.isArray(input?.siteIds) || !input.siteIds.length || input.siteIds.length > MAX_BULK_SITES
    || input.siteIds.some((id) => typeof id !== "string" || !id || id.length > 200)) {
    failure("INVALID_SITE_SELECTION", `请选择 1–${MAX_BULK_SITES} 个站点`);
  }
  const ids = new Set(input.siteIds);
  if (ids.size !== input.siteIds.length) failure("INVALID_SITE_SELECTION", "站点选择重复，请刷新后重试");
  const byId = new Map(state.sites.map((site) => [site.id, site]));
  const selected = input.siteIds.map((id) => byId.get(id));
  if (selected.some((site) => !site)) failure("SITE_NOT_FOUND", "部分站点已不存在，本次未作更改，请刷新后重试");
  if (selected.some((site) => site.workspaceId !== workspaceId)) {
    failure("SITE_WORKSPACE_MISMATCH", "只能同时整理同一空间的站点，本次未作更改");
  }
  return { workspaceId, ids, selected };
}

/** Pure batch edit. Validate every item before changing a cloned candidate. */
function applySiteBulkEdit(state, input, options = {}) {
  const { workspaceId, ids, selected } = validateSelection(state, input);
  const action = input?.action;
  if (!["move", "pin", "delete"].includes(action)) failure("INVALID_SITE_ACTION", "不支持这个站点整理操作");
  const library = normalizeSiteLibrary(state.uiSettings?.siteLibrary);
  let groupId = "";
  if (action === "move") {
    if (!own(input, "targetGroupId")) failure("SITE_GROUP_REQUIRED", "请选择目标分组");
    groupId = input.targetGroupId === null || input.targetGroupId === "ungrouped" ? "" : input.targetGroupId;
    if (typeof groupId !== "string" || (groupId && !library.groups.some((group) => group.id === groupId))) {
      failure("SITE_GROUP_NOT_FOUND", "目标分组已不存在，本次未作更改，请刷新后重试");
    }
  }
  if (action === "pin" && typeof input.pinned !== "boolean") failure("INVALID_SITE_PIN", "请明确选择置顶或取消置顶");
  if (action === "delete" && selected.some((site) => site.source === "built-in")) {
    failure("BUILT_IN_SITE_DELETE", "内置站点不能删除，请取消选中内置站点后重试；本次未删除任何站点", {
      blockedSiteIds: selected.filter((site) => site.source === "built-in").map((site) => site.id),
    });
  }
  const now = timestamp(options.now);
  const next = clone(state);
  const affected = new Set();
  const deletedSites = [];
  if (action === "pin") {
    for (const site of next.sites) {
      if (ids.has(site.id) && (site.pinned !== false) !== input.pinned) {
        site.pinned = input.pinned;
        affected.add(site.id);
      }
    }
  } else if (action === "move") {
    // Already-in-group items retain their position; only incoming items append,
    // keeping their existing relative order inside each pinned/unpinned lane.
    const workspaceSites = next.sites.filter((site) => site.workspaceId === workspaceId).sort((a, b) => a.order - b.order);
    const incoming = workspaceSites.filter((site) => ids.has(site.id) && (library.assignments[site.id] || "") !== groupId);
    const incomingIds = new Set(incoming.map((site) => site.id));
    const remaining = workspaceSites.filter((site) => !incomingIds.has(site.id));
    for (const pinned of [true, false]) {
      const additions = incoming.filter((site) => (site.pinned !== false) === pinned);
      if (!additions.length) continue;
      const last = remaining.findLastIndex((site) => (site.pinned !== false) === pinned
        && (library.assignments[site.id] || "") === groupId);
      remaining.splice(last < 0 ? remaining.length : last + 1, 0, ...additions);
    }
    for (const site of incoming) {
      if (groupId) library.assignments[site.id] = groupId;
      else delete library.assignments[site.id];
      affected.add(site.id);
    }
    if (incoming.length) {
      remaining.forEach((site, order) => {
        if (site.order !== order) { site.order = order; affected.add(site.id); }
      });
      next.uiSettings.siteLibrary = library;
    }
  } else {
    deletedSites.push(...selected.map(clone));
    next.sites = normalizeSiteOrders(next.sites.filter((site) => !ids.has(site.id)), workspaceId);
    const beforeOrders = new Map(state.sites.map((site) => [site.id, site.order]));
    for (const site of next.sites) if (site.order !== beforeOrders.get(site.id)) affected.add(site.id);
    for (const id of ids) delete library.assignments[id];
    next.uiSettings.siteLibrary = library;
    const browserState = next.workspaceBrowserStates?.[workspaceId];
    if (browserState?.tabs?.some((tab) => ids.has(tab.siteId))) {
      next.workspaceBrowserStates[workspaceId] = browserSnapshotFromTabs(
        browserState.tabs.filter((tab) => !ids.has(tab.siteId)), browserState.activeTabId,
      );
    }
  }
  const changed = affected.size > 0 || deletedSites.length > 0;
  if (changed) {
    for (const site of next.sites) if (affected.has(site.id)) site.updatedAt = now;
    next.updatedAt = now;
  }
  return {
    state: next, changed, action, workspaceId, count: selected.length,
    siteIds: [...ids], affectedSiteIds: [...new Set([...affected, ...ids])],
    sites: next.sites.filter((site) => ids.has(site.id)).map(clone), deletedSites,
  };
}

function fieldValue(site, field) {
  return field === "pinned" ? site.pinned !== false : site[field];
}

function placementSnapshot(state, workspaceId, library) {
  return state.sites.filter((site) => site.workspaceId === workspaceId)
    .map((site) => [site.id, site.order, site.pinned !== false, library.assignments[site.id] || ""])
    .sort((left, right) => left[0].localeCompare(right[0]));
}

function validateOwner(ownerId) {
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) failure("SITE_UNDO_OWNER", "无法确认整理操作所属窗口");
}

/**
 * One latest edit, held only in main-process memory; never serialized or synced.
 * Caller serializes candidate -> persist -> record, and prepare -> persist -> commit.
 * Persist failures must neither record a new operation nor consume an undo.
 */
function createSiteLibraryEditHistory(options = {}) {
  const clock = typeof options.now === "function" ? options.now : Date.now;
  const ttlMs = Number.isFinite(options.ttlMs) ? Math.max(1000, Math.min(UNDO_TTL_MS, options.ttlMs)) : UNDO_TTL_MS;
  let entry = null;
  const metadata = () => entry ? {
    undoId: entry.id, label: entry.label, action: entry.action, count: entry.count,
    expiresAt: new Date(entry.expiresAt).toISOString(),
  } : null;
  function expire() { if (entry && clock() >= entry.expiresAt) entry = null; }
  function peek(ownerId) {
    validateOwner(ownerId);
    expire();
    return entry?.ownerId === ownerId ? metadata() : null;
  }
  function record(before, after, details) {
    validateOwner(details?.ownerId);
    const beforeLibrary = normalizeSiteLibrary(before.uiSettings?.siteLibrary);
    const afterLibrary = normalizeSiteLibrary(after.uiSettings?.siteLibrary);
    const afterSites = new Map(after.sites.map((site) => [site.id, site]));
    const changes = [];
    const orderedWorkspaces = new Set();
    for (let index = 0; index < before.sites.length; index += 1) {
      const site = before.sites[index];
      const current = afterSites.get(site.id);
      const beforeGroup = beforeLibrary.assignments[site.id] || "";
      const afterGroup = afterLibrary.assignments[site.id] || "";
      if (!current) {
        changes.push({ id: site.id, deleted: clone(site), index, beforeGroup, afterGroup });
        orderedWorkspaces.add(site.workspaceId);
        continue;
      }
      const fields = EDIT_FIELDS.filter((field) => fieldValue(site, field) !== fieldValue(current, field))
        .map((field) => ({ field, before: fieldValue(site, field), after: fieldValue(current, field) }));
      if (!fields.length && beforeGroup === afterGroup) continue;
      if (site.workspaceId !== current.workspaceId) {
        // General site editing is not a library undo action; do not turn it into
        // an incomplete cross-space restore that might reopen browser contexts.
        entry = null;
        return null;
      }
      changes.push({ id: site.id, workspaceId: site.workspaceId, fields, beforeGroup, afterGroup });
      if (fields.some((patch) => patch.field === "order")) orderedWorkspaces.add(site.workspaceId);
    }
    if (!changes.length) return peek(details.ownerId);
    entry = {
      id: randomUUID(), ownerId: details.ownerId, expiresAt: clock() + ttlMs,
      label: String(details.label || "站点整理").slice(0, 80), action: String(details.action || "edit").slice(0, 30),
      count: Array.isArray(details.siteIds) ? new Set(details.siteIds).size : changes.length,
      changes, orderGuards: [...orderedWorkspaces].map((workspaceId) => ({
        workspaceId, value: placementSnapshot(after, workspaceId, afterLibrary),
      })),
    };
    return metadata();
  }
  function requireEntry(input) {
    validateOwner(input?.ownerId);
    expire();
    if (!entry || typeof input?.undoId !== "string" || input.undoId !== entry.id || input.ownerId !== entry.ownerId) {
      failure("SITE_UNDO_UNAVAILABLE", "这次撤销已过期或已被后续整理替换，请刷新站点列表");
    }
    return entry;
  }
  function prepareUndo(state, input, mutationOptions = {}) {
    const operation = requireEntry(input);
    const library = normalizeSiteLibrary(state.uiSettings?.siteLibrary);
    const byId = new Map(state.sites.map((site) => [site.id, site]));
    const conflict = () => failure("SITE_UNDO_CONFLICT", "站点或分组已有后续更改，无法安全撤销；已保留当前内容");
    for (const guard of operation.orderGuards) {
      if (JSON.stringify(placementSnapshot(state, guard.workspaceId, library)) !== JSON.stringify(guard.value)) conflict();
    }
    for (const change of operation.changes) {
      const current = byId.get(change.id);
      if ((change.deleted || change.beforeGroup !== change.afterGroup)
        && change.beforeGroup && !library.groups.some((group) => group.id === change.beforeGroup)) conflict();
      if (change.deleted) {
        const saved = change.deleted;
        if (current || !state.workspaces.some((workspace) => workspace.id === saved.workspaceId)
          || !state.browserProfiles.some((profile) => profile.id === saved.browserProfileId)
          || findSiteByWorkspaceUrl(state, saved.workspaceId, saved.url)
          || (library.assignments[change.id] || "") !== change.afterGroup) conflict();
      } else {
        if (!current || current.workspaceId !== change.workspaceId
          || change.fields.some((patch) => fieldValue(current, patch.field) !== patch.after)) conflict();
        if (change.beforeGroup !== change.afterGroup && (library.assignments[change.id] || "") !== change.afterGroup) conflict();
      }
    }
    const next = clone(state);
    const now = timestamp(mutationOptions.now === undefined ? clock() : mutationOptions.now);
    const nextSites = new Map(next.sites.map((site) => [site.id, site]));
    const restoredSites = [];
    for (const change of operation.changes) {
      if (change.deleted) {
        const restored = { ...clone(change.deleted), updatedAt: now };
        next.sites.splice(Math.min(change.index, next.sites.length), 0, restored);
        restoredSites.push(clone(restored));
      } else {
        const site = nextSites.get(change.id);
        for (const patch of change.fields) site[patch.field] = patch.before;
        site.updatedAt = now;
      }
      if (change.deleted || change.beforeGroup !== change.afterGroup) {
        if (change.beforeGroup) library.assignments[change.id] = change.beforeGroup;
        else delete library.assignments[change.id];
      }
    }
    next.uiSettings.siteLibrary = library;
    next.updatedAt = now;
    return {
      state: next, undoId: operation.id, action: operation.action, count: operation.count,
      affectedSiteIds: operation.changes.map((change) => change.id),
      restoredSiteIds: restoredSites.map((site) => site.id), restoredSites,
      // Browser tabs, session identities, cookie stores and credentials are never
      // part of the patch. A restored site is opened only on a new user action.
    };
  }
  function commitUndo(undoId, ownerId) {
    validateOwner(ownerId);
    // Allow a durable commit to finish across the deadline; expiry is checked by
    // prepareUndo, before the serialized persistence transaction starts.
    if (!entry || entry.id !== undoId || entry.ownerId !== ownerId) {
      failure("SITE_UNDO_UNAVAILABLE", "撤销操作已变化，请刷新站点列表");
    }
    entry = null;
  }
  return { record, prepareUndo, commitUndo, peek, getUndoMetadata: peek, clear: () => { entry = null; } };
}

module.exports = { MAX_BULK_SITES, UNDO_TTL_MS, applySiteBulkEdit, createSiteLibraryEditHistory };
