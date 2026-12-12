const { normalizeSiteLibrary } = require("../site-library.cjs");

function requireSiteLibraryMainFrame(event, mainWindow) {
  if (!mainWindow || mainWindow.isDestroyed() || event?.sender !== mainWindow.webContents
    || !event.senderFrame || event.senderFrame !== event.sender.mainFrame) {
    throw new Error("只有栖页主界面可以操作站点和最近关闭网页");
  }
}

function planSiteGroupOpen(state, input) {
  const workspaceId = String(input?.workspaceId || "").trim();
  if (!state.workspaces?.some((workspace) => workspace.id === workspaceId)) {
    throw new Error("找不到要打开的空间");
  }
  const library = normalizeSiteLibrary(state.uiSettings?.siteLibrary);
  const groupId = input?.groupId === null || input?.groupId === "ungrouped"
    ? "ungrouped" : String(input?.groupId || "");
  if (groupId !== "ungrouped" && !library.groups.some((group) => group.id === groupId)) {
    throw new Error("目标分组已不存在，请刷新后重试");
  }
  const groupSites = state.sites.filter((site) => site.workspaceId === workspaceId
    && (library.assignments[site.id] || "ungrouped") === groupId)
    .sort((left, right) => Number(right.pinned !== false) - Number(left.pinned !== false)
      || left.order - right.order);
  return {
    workspaceId,
    groupId,
    sites: groupSites.filter((site) => site.openMode !== "external"),
    skipped: groupSites.filter((site) => site.openMode === "external")
      .map((site) => ({ siteId: site.id, name: site.name, reason: "external" })),
  };
}

module.exports = { planSiteGroupOpen, requireSiteLibraryMainFrame };
