const { changeSiteLibrary } = require("../site-library.cjs");
const {
  addSiteToState, updateSiteInState, updateUiSettingsInState,
  moveSiteInState, moveSiteToPositionInState, setSitePinnedInState,
} = require("../state-model.cjs");
const { applySiteBulkEdit, createSiteLibraryEditHistory } = require("./library-edit-history.cjs");

function createSiteLibraryEditService(deps) {
  const history = createSiteLibraryEditHistory(deps.historyOptions);
  let queue = Promise.resolve();
  const modelOptions = () => ({ defaultSites: deps.defaultSites });
  const byId = (state, id) => {
    const site = state.sites.find((candidate) => candidate.id === String(id || ""));
    if (!site) throw new Error("找不到要整理的站点，请刷新后重试");
    return site;
  };
  function assertSitesUnchanged(state, expected) {
    for (const site of expected) {
      if (JSON.stringify(byId(state, site.id)) !== JSON.stringify(site)) {
        throw new Error("检查期间站点已变化，本次未作更改，请刷新后重试");
      }
    }
  }
  function assertConfirmedSites(state, siteIds, confirmedSites) {
    if (confirmedSites === undefined) return; // Compatibility for older local callers.
    const selected = new Set(siteIds);
    const fields = ["id", "name", "url", "workspaceId", "updatedAt"];
    const valid = Array.isArray(confirmedSites) && confirmedSites.length === selected.size
      && new Set(confirmedSites.map((site) => site?.id)).size === selected.size
      && confirmedSites.every((snapshot) => {
        if (!snapshot || !selected.has(snapshot.id) || fields.some((field) => !Object.hasOwn(snapshot, field))) return false;
        const current = state.sites.find((site) => site.id === snapshot.id);
        return current && fields.every((field) => current[field] === snapshot[field]);
      });
    if (!valid) throw new Error("确认后站点名称或网址等信息已变化，本次未作更改，请刷新并重新确认");
  }
  async function execute(ownerId, action, input) {
    await deps.getState();
    history.peek(ownerId); // Validate the main-process owner before any write.
    if (action === "get-undo") return { undo: history.peek(ownerId) };
    let deletionGuard = null;
    let expectedSites = null;
    let preparedInput = input;
    if (action === "delete") {
      const site = byId(deps.getCurrentState(), typeof input === "string" ? input : input?.siteId);
      preparedInput = {
        action: "delete", workspaceId: site.workspaceId, siteIds: [site.id],
        confirmedSites: typeof input === "string" ? undefined : input?.confirmedSites,
      };
    }
    if (action === "delete" || (action === "batch" && input?.action === "delete")) {
      assertConfirmedSites(deps.getCurrentState(), preparedInput.siteIds, preparedInput.confirmedSites);
      const preview = applySiteBulkEdit(deps.getCurrentState(), preparedInput, modelOptions());
      expectedSites = preview.deletedSites;
      deletionGuard = await deps.prepareRemoval(preview.deletedSites);
    } else if (action === "update") {
      const site = byId(deps.getCurrentState(), input?.id);
      const preview = updateSiteInState(deps.getCurrentState(), input, modelOptions());
      if (site.workspaceId !== preview.site.workspaceId) {
        expectedSites = [structuredClone(site)];
        deletionGuard = await deps.prepareRemoval(expectedSites);
      }
    }
    let result;
    await deps.commitLatest((state) => {
      if (expectedSites) assertSitesUnchanged(state, expectedSites);
      if (action === "delete" || (action === "batch" && preparedInput?.action === "delete")) {
        assertConfirmedSites(state, preparedInput.siteIds, preparedInput.confirmedSites);
      }
      deletionGuard?.assertCurrent();
      let details = null;
      let previous = null;
      if (action === "undo") {
        result = history.prepareUndo(state, { ownerId, undoId: input });
      } else if (action === "batch" || action === "delete") {
        result = applySiteBulkEdit(state, preparedInput, modelOptions());
        details = { action: result.action, siteIds: result.siteIds,
          label: result.action === "delete" ? "删除站点" : result.action === "pin" ? (preparedInput.pinned ? "置顶站点" : "取消置顶") : "移动站点" };
      } else if (action === "organize") {
        const siteLibrary = changeSiteLibrary(state, input);
        result = { ...updateUiSettingsInState(state, { siteLibrary }, modelOptions()), siteLibrary };
        if (input?.action === "assign") details = { action: "move", siteIds: [input.siteId], label: "移动站点" };
      } else if (action === "add") {
        result = addSiteToState(state, input, modelOptions());
        result.changed = !result.existed;
      } else if (action === "update") {
        previous = structuredClone(byId(state, input?.id));
        result = updateSiteInState(state, input, modelOptions());
      } else if (action === "reorder") {
        result = moveSiteInState(state, input, modelOptions());
        result.changed = result.moved;
        details = { action: "reorder", siteIds: [input?.id], label: "调整站点顺序" };
      } else if (action === "move") {
        result = moveSiteToPositionInState(state, input, modelOptions());
        result.changed = result.moved;
        details = { action: "move", siteIds: [input?.siteId], label: "移动站点" };
      } else if (action === "pin") {
        result = setSitePinnedInState(state, input, undefined, modelOptions());
        details = { action: "pin", siteIds: [result.site.id], label: result.site.pinned ? "置顶站点" : "取消置顶" };
      } else throw new Error("不支持这个站点操作");
      return {
        state: result.state, changed: result.changed !== false,
        // This callback must run synchronously immediately after durable SQLite
        // commit + cache publication, before any mirror I/O yields execution.
        committed: (saved) => {
          if (action === "undo") history.commitUndo(result.undoId, ownerId);
          else if (details && result.changed !== false) history.record(state, saved, { ...details, ownerId });
          deletionGuard?.remove();
          if (previous) deps.updateRuntimeSite?.(previous, result.site);
          result.undo = history.peek(ownerId);
        },
      };
    });
    const deletedIds = result.deletedSites?.map((site) => site.id) || [];
    const restoredIds = result.restoredSiteIds || [];
    if (deletedIds.length || restoredIds.length) {
      let timeout;
      try {
        // Sidecar writes remain queued in order after timeout, but a slow local
        // disk must not hold the UI indefinitely after a durable primary edit.
        await Promise.race([
          deps.updateLegacyTombstones({ deletedIds, restoredIds }),
          new Promise((_, reject) => {
            timeout = setTimeout(() => reject(new Error("legacy metadata timeout")), deps.legacyWriteTimeoutMs || 3000);
            timeout.unref?.();
          }),
        ]);
      } catch {
        // The primary transaction already succeeded. Surface a specific sync
        // warning instead of presenting a successful deletion as a failed edit.
        result.syncWarning = "站点已保存；旧版同步删除记录更新失败，请稍后重新同步";
      } finally { clearTimeout(timeout); }
    }
    return { ...result, state: deps.getCurrentState(), undo: history.peek(ownerId) };
  }
  function handle(ownerId, action, input) {
    // Snapshot caller data before queueing so later object mutations cannot
    // change a queued selection or a deferred deletion confirmation.
    const captured = input === undefined ? undefined : structuredClone(input);
    const next = queue.catch(() => undefined).then(() => execute(ownerId, action, captured));
    queue = next.catch(() => undefined);
    return next;
  }
  return { handle, clearUndo: () => history.clear() };
}

module.exports = { createSiteLibraryEditService };
