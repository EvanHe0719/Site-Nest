const { contextBridge, ipcRenderer } = require("electron");

const BROWSER_EXTENSION_PARTITIONS = new Set([
  "persist:qiye-sites",
  "persist:qiye-nodeseek",
  "persist:qiye-sap-support",
]);

function checkedExtensionPartition(value) {
  const partition = String(value || "");
  if (!BROWSER_EXTENSION_PARTITIONS.has(partition)) throw new Error("不支持的浏览身份");
  return partition;
}

contextBridge.exposeInMainWorld("siteNest", {
  quickTools: input => ipcRenderer.invoke('quick-tools:action', input),
  onQuickDownloads: callback => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on('quick-tools:downloads', listener);
    return () => ipcRenderer.removeListener('quick-tools:downloads', listener);
  },
  getState: () => ipcRenderer.invoke("state:get"),
  chromeBookmarkSync: (input) => ipcRenderer.invoke("chrome-bookmarks:sync", input),
  onChromeBookmarkSyncChanged: (callback) => {
    const listener = (_event, input) => callback(input);
    ipcRenderer.on("chrome-bookmarks:changed", listener);
    return () => ipcRenderer.removeListener("chrome-bookmarks:changed", listener);
  },
  getEnglishLearning: () => ipcRenderer.invoke("english:snapshot"),
  submitEnglishPractice: (input) => ipcRenderer.invoke("english:practice", input),
  saveEnglishDraft: (input) => ipcRenderer.invoke("english:draft", input),
  getEnglishDraft: key => ipcRenderer.invoke("english:draft-get", key),
  chooseEnglishImport: () => ipcRenderer.invoke("english:import-choose"),
  confirmEnglishImport: input => ipcRenderer.invoke("english:import-confirm", input),
  saveEnglishImportTemplate: () => ipcRenderer.invoke("english:import-template"),
  getEnglishImportSources: () => ipcRenderer.invoke("english:import-sources"),
  openEnglishImportSource: id => ipcRenderer.invoke("english:open-source", id),
  openEnglishWindow: input => ipcRenderer.invoke("english:window-open", input),
  getEnglishWindowContext: () => ipcRenderer.invoke("english:window-context"),
  openEnglishMainSettings: () => ipcRenderer.invoke("english:main-settings"),
  onEnglishChanged: callback => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("english:changed", listener);
    return () => ipcRenderer.removeListener("english:changed", listener);
  },
  getEnglishAIStatus: () => ipcRenderer.invoke("english:ai-status"),
  reviewEnglishPractice: (input) => ipcRenderer.invoke("english:review", input),
  cancelEnglishReview: (requestId) => ipcRenderer.invoke("english:cancel", requestId),
  onEnglishReviewProgress: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("english:review-progress", listener);
    return () => ipcRenderer.removeListener("english:review-progress", listener);
  },
  listCustomerShortcuts: (query) => ipcRenderer.invoke("customer-shortcuts:list", query),
  pinCustomerShortcut: (input) => ipcRenderer.invoke("customer-shortcuts:pin", input),
  updateCustomerShortcutAliases: (input) => ipcRenderer.invoke("customer-shortcuts:update-aliases", input),
  getFormDraft: (key) => ipcRenderer.invoke("form-draft:get", key),
  saveFormDraft: (input) => ipcRenderer.invoke("form-draft:save", input),
  saveCustomerShortcut: (input) => ipcRenderer.invoke("customer-shortcuts:save", input),
  openCustomerShortcut: (input) => ipcRenderer.invoke("customer-shortcuts:open", input),
  scanCustomerContext: (input) => ipcRenderer.invoke("customer-context:scan", input),
  openCustomerContext: (input) => ipcRenderer.invoke("customer-context:open", input),
  getCustomerContextCredentials: (input) => ipcRenderer.invoke("customer-context:credentials", input),
  revealCustomerContextCredential: (input) => ipcRenderer.invoke("customer-context:reveal", input),
  copyCustomerContextCredential: (input) => ipcRenderer.invoke("customer-context:copy", input),
  onCustomerContextInvalidated: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("customer-context:invalidate", listener);
    return () => ipcRenderer.removeListener("customer-context:invalidate", listener);
  },
  getCustomerReturn: () => ipcRenderer.invoke("customer-return:get"),
  returnToCustomerSource: (input) => ipcRenderer.invoke("customer-return:open", input),
  onShowCustomerShortcuts: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("customer-shortcuts:show", listener);
    return () => ipcRenderer.removeListener("customer-shortcuts:show", listener);
  },
  onCustomerShortcutOpened: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("customer-shortcuts:opened", listener);
    return () => ipcRenderer.removeListener("customer-shortcuts:opened", listener);
  },
  getUIActions: () => ipcRenderer.invoke("ui-actions:list"),
  auditUIActions: () => ipcRenderer.invoke("ui-actions:audit"),
  getShortcuts: (platform) => ipcRenderer.invoke("shortcuts:get", platform),
  updateShortcut: (input) => ipcRenderer.invoke("shortcuts:update", input),
  resetShortcuts: (options) => ipcRenderer.invoke("shortcuts:reset", options),
  dispatchShortcut: (request) => ipcRenderer.invoke("shortcuts:dispatch", request),
  getCompanionRuntime: () => ipcRenderer.invoke("companion:get-runtime"),
  toggleCompanionPagePanel: () => ipcRenderer.invoke("companion:toggle-page-panel"),
  onCompanionAIActivity: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("companion:ai-activity", listener);
    return () => ipcRenderer.removeListener("companion:ai-activity", listener);
  },
  companionAction: (action, input = {}) => ipcRenderer.invoke("companion:action", { action, ...input }),
  recordCompanionMeaningfulAction: () => ipcRenderer.send("companion:meaningful-action"),
  getCompanionWeather: () => ipcRenderer.invoke("companion:get-weather"),
  refreshCompanionWeather: () => ipcRenderer.invoke("companion:refresh-weather"),
  cancelCompanionWeather: () => ipcRenderer.invoke("companion:cancel-weather"),
  getCompanionAIStatus: () => ipcRenderer.invoke("companion:ai-status"),
  askCompanion: (requestId, question, options = {}) => ipcRenderer.invoke("companion:ask", { ...options, requestId, question }),
  conversations: (input) => ipcRenderer.invoke("companion:conversations", input),
  exportConversation: (input) => ipcRenderer.invoke("companion:export-conversation", input),
  queryBrowsingHistory: (input) => ipcRenderer.invoke("history:query", input),
  searchLibrary: (query) => ipcRenderer.invoke("search:library", { query }),
  mediaLibrary: (input) => ipcRenderer.invoke("media:library", input),
  onMediaLibraryChanged: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("media:changed", listener);
    return () => ipcRenderer.removeListener("media:changed", listener);
  },
  onMediaSummaryProgress: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("media:summary-progress", listener);
    return () => ipcRenderer.removeListener("media:summary-progress", listener);
  },
  onCompanionChatProgress: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("companion:chat-progress", listener);
    return () => ipcRenderer.removeListener("companion:chat-progress", listener);
  },
  onConversationsChanged: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("companion:conversations-changed", listener);
    return () => ipcRenderer.removeListener("companion:conversations-changed", listener);
  },
  onOpenConversations: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("companion:open-conversations", listener);
    return () => ipcRenderer.removeListener("companion:open-conversations", listener);
  },
  getCompanionMemory: () => ipcRenderer.invoke("companion:get-memory"),
  clearCompanionMemory: () => ipcRenderer.invoke("companion:clear-memory"),
  deleteCompanionMemoryFact: (memoryId) => ipcRenderer.invoke("companion:delete-memory-fact", memoryId),
  editCompanionMemoryFact: (input) => ipcRenderer.invoke("companion:edit-memory-fact", input),
  openCompanionSummaryDraft: (summaryId, kind) => ipcRenderer.invoke("companion:summary-draft", { summaryId, kind }),
  onCompanionDraft: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("companion:open-draft", listener);
    return () => ipcRenderer.removeListener("companion:open-draft", listener);
  },
  onCompanionMemoryUpdated: (callback) => {
    const listener = (_event, memory) => callback(memory);
    ipcRenderer.on("companion:memory-updated", listener);
    return () => ipcRenderer.removeListener("companion:memory-updated", listener);
  },
  summarizeCompanionPage: (requestId) => ipcRenderer.invoke("companion:summarize-page", { requestId }),
  explainCompanionSelection: () => ipcRenderer.invoke("companion:explain-selection"),
  cancelCompanionAI: (requestId) => ipcRenderer.invoke("companion:cancel-ai", requestId),
  setActiveWorkspace: (workspaceId) =>
    ipcRenderer.invoke("workspace:set-active", workspaceId),
  updateUiSettings: (patch) => ipcRenderer.invoke("settings:update-ui", patch),
  organizeSites: (input) => ipcRenderer.invoke("sites:organize", input),
  getSearchState: () => ipcRenderer.invoke("search:get-state"),
  resolveSearchInput: (input, engineId) =>
    ipcRenderer.invoke("search:resolve-input", { input, engineId }),
  updateSearchSettings: (patch) => ipcRenderer.invoke("search:update-settings", patch),
  removeSearchHistory: (historyId) => ipcRenderer.invoke("search:remove-history", historyId),
  clearSearchHistory: () => ipcRenderer.invoke("search:clear-history"),
  addSite: (site) => ipcRenderer.invoke("sites:add", site),
  updateSite: (site) => ipcRenderer.invoke("sites:update", site),
  deleteSite: (siteId, confirmedSite) => ipcRenderer.invoke("sites:delete", confirmedSite
    ? { siteId, confirmedSites: [confirmedSite] } : siteId),
  reorderSite: (input) => ipcRenderer.invoke("sites:reorder", input),
  moveSite: (input) => ipcRenderer.invoke("sites:move", input),
  batchEditSites: (input) => ipcRenderer.invoke("sites:batch-edit", input),
  undoSiteEdit: (undoId) => ipcRenderer.invoke("sites:undo-edit", undoId),
  getSiteEditUndo: () => ipcRenderer.invoke("sites:get-edit-undo"),
  toggleSitePin: (siteId) => ipcRenderer.invoke("sites:toggle-pin", siteId),
  openSite: (siteId, bounds) =>
    ipcRenderer.invoke("sites:open", { siteId, bounds }),
  openSiteGroup: (input) => ipcRenderer.invoke("sites:open-group", input),
  getChromeProfiles: () => ipcRenderer.invoke("chrome:profiles"),
  importChromeBookmarks: (profileId) =>
    ipcRenderer.invoke("chrome:import", profileId),
  clearChromeBookmarks: () => ipcRenderer.invoke("chrome:clear-import"),
  googleSyncStatus: () => ipcRenderer.invoke("google:sync-status"),
  showDataStatusMenu: () => ipcRenderer.invoke("data-status:show-menu"),
  googleImportOAuthClient: () => ipcRenderer.invoke("google:import-oauth-client"),
  googleSignIn: () => ipcRenderer.invoke("google:sign-in"),
  googleSignOut: () => ipcRenderer.invoke("google:sign-out"),
  googleSyncNow: () => ipcRenderer.invoke("google:sync-now"),
  googleRestoreFromCloud: () => ipcRenderer.invoke("google:restore"),
  googleTestConnection: () => ipcRenderer.invoke("google:test-connection"),
  googleResolveConflict: (strategy) =>
    ipcRenderer.invoke("google:resolve-conflict", strategy),
  listConnectors: () => ipcRenderer.invoke("connectors:list"),
  getConnectorStatus: (connectorType) =>
    ipcRenderer.invoke("connectors:get-status", connectorType),
  configureConnector: (connectorType, publicConfig) =>
    ipcRenderer.invoke("connectors:configure", { connectorType, publicConfig }),
  connectConnector: (connectorType) =>
    ipcRenderer.invoke("connectors:connect", connectorType),
  disconnectConnector: (connectorType) =>
    ipcRenderer.invoke("connectors:disconnect", connectorType),
  getZohoDashboard: () => ipcRenderer.invoke("connectors:get-dashboard"),
  refreshZohoDashboard: () => ipcRenderer.invoke("connectors:refresh-dashboard"),
  cancelZohoDashboardRefresh: () => ipcRenderer.invoke("connectors:cancel-dashboard"),
  getZohoTicketContext: (ticketId) =>
    ipcRenderer.invoke("connectors:get-ticket-context", ticketId),
  openZohoTicket: (ticketId, title, webUrl, bounds) =>
    ipcRenderer.invoke("browser:open-zoho-ticket", { ticketId, title, webUrl, bounds }),
  getSystemInfo: () => ipcRenderer.invoke("system:info"),
  openDataFolder: () => ipcRenderer.invoke("system:open-data-folder"),
  getRuntimeLocation: () => ipcRenderer.invoke("system:runtime-location"),
  openRuntimeDirectory: () => ipcRenderer.invoke("system:open-runtime-directory"),
  scanOldFiles: () => ipcRenderer.invoke("system:scan-old-files"),
  previewOldFiles: (input) => ipcRenderer.invoke("system:preview-old-files", input),
  cleanupOldFiles: (input) => ipcRenderer.invoke("system:cleanup-old-files", input),
  exportEncryptedBackup: (input) => ipcRenderer.invoke("data-safety:export", input),
  previewEncryptedBackup: (input) => ipcRenderer.invoke("data-safety:preview", input),
  restoreEncryptedBackup: (input) => ipcRenderer.invoke("data-safety:restore", input),
  exportSafeDiagnostics: () => ipcRenderer.invoke("data-safety:diagnostics"),
  openExternal: (url) => ipcRenderer.invoke("system:open-external", url),
  listBrowserExtensions: (profileId) => ipcRenderer.invoke("browser-extensions:list", profileId),
  importBrowserExtension: (profileId) => ipcRenderer.invoke("browser-extensions:import", profileId),
  setBrowserExtensionEnabled: (profileId, extensionId, enabled) =>
    ipcRenderer.invoke("browser-extensions:set-enabled", { profileId, extensionId, enabled }),
  removeBrowserExtension: (profileId, extensionId) =>
    ipcRenderer.invoke("browser-extensions:remove", { profileId, extensionId }),
  openBrowserExtensionsFolder: () => ipcRenderer.invoke("browser-extensions:open-folder"),
  getBrowserExtensionActions: (partition) =>
    ipcRenderer.invoke("browser-extensions:actions-state", checkedExtensionPartition(partition)),
  observeBrowserExtensionActions: (partition) =>
    ipcRenderer.invoke("browser-extensions:observe-actions", checkedExtensionPartition(partition)),
  activateBrowserExtensionAction: (partition, details = {}) => {
    const extensionId = String(details.extensionId || "");
    if (!/^[a-p]{32}$/.test(extensionId)) throw new Error("扩展 ID 无效");
    const tabId = Number(details.tabId);
    const rect = details.anchorRect || {};
    return ipcRenderer.invoke(
      "browser-extensions:activate-action",
      {
        partition: checkedExtensionPartition(partition),
        eventType: details.eventType === "contextmenu" ? "contextmenu" : "click",
        extensionId,
        tabId: Number.isInteger(tabId) ? tabId : -1,
        alignment: "bottom right",
        anchorRect: {
          x: Math.max(0, Number(rect.x) || 0),
          y: Math.max(0, Number(rect.y) || 0),
          width: Math.max(1, Math.min(100, Number(rect.width) || 32)),
          height: Math.max(1, Math.min(100, Number(rect.height) || 32)),
        },
      },
    );
  },
  showBrowser: (payload) => ipcRenderer.invoke("browser:show", payload),
  openSearchInput: (payload) => ipcRenderer.invoke("browser:open-input", payload),
  hideBrowser: () => ipcRenderer.send("browser:hide"),
  setBrowserBounds: (bounds) => ipcRenderer.send("browser:bounds", bounds),
  setBrowserResizing: (active) => ipcRenderer.send("browser:resize-active", active),
  browserSplit: (payload) => ipcRenderer.invoke("browser:split", payload),
  browserAction: (action, value) =>
    ipcRenderer.invoke("browser:action", { action, value }),
  selectBrowserTab: (tabId, bounds) =>
    ipcRenderer.invoke("browser:select-tab", { tabId, bounds }),
  duplicateBrowserTab: (tabId, bounds) =>
    ipcRenderer.invoke("browser:duplicate-tab", { tabId, bounds }),
  copyBrowserTabUrl: (tabId) =>
    ipcRenderer.invoke("browser:copy-tab-url", { tabId }),
  openBrowserTabExternal: (tabId) =>
    ipcRenderer.invoke("browser:open-tab-external", { tabId }),
  toggleBrowserTabMute: (tabId) =>
    ipcRenderer.invoke("browser:toggle-tab-mute", { tabId }),
  showBrowserTabContextMenu: (tabId) =>
    ipcRenderer.invoke("browser:show-tab-context-menu", { tabId }),
  showBrowserTabGroupContextMenu: (groupId) =>
    ipcRenderer.invoke("browser:show-tab-group-context-menu", { groupId }),
  createTabGroup: (input) => ipcRenderer.invoke("tab-groups:create", input),
  updateTabGroup: (groupId, patch) => ipcRenderer.invoke("tab-groups:update", { groupId, patch }),
  assignTabsToGroup: (workspaceId, tabIds, groupId) =>
    ipcRenderer.invoke("tab-groups:assign-tabs", { workspaceId, tabIds, groupId }),
  reorderBrowserTabs: (workspaceId, tabIds) =>
    ipcRenderer.invoke("tab-groups:reorder-tabs", { workspaceId, tabIds }),
  reorderTabGroups: (workspaceId, groupIds) =>
    ipcRenderer.invoke("tab-groups:reorder-groups", { workspaceId, groupIds }),
  mergeTabGroups: (sourceGroupId, targetGroupId) =>
    ipcRenderer.invoke("tab-groups:merge", { sourceGroupId, targetGroupId }),
  undoTabGroupMerge: () => ipcRenderer.invoke("tab-groups:undo-merge"),
  ungroupTabGroup: (groupId) => ipcRenderer.invoke("tab-groups:ungroup", { groupId }),
  deleteEmptyTabGroup: (groupId) => ipcRenderer.invoke("tab-groups:delete-empty", { groupId }),
  closeTabGroup: (groupId) => ipcRenderer.invoke("tab-groups:close", { groupId }),
  suggestSiteTabGroups: (workspaceId) =>
    ipcRenderer.invoke("tab-groups:suggest-sites", { workspaceId }),
  detectDuplicateTabs: (workspaceId) =>
    ipcRenderer.invoke("tab-groups:detect-duplicates", { workspaceId }),
  resolveDuplicateTabs: (keeperTabId, closeTabIds) =>
    ipcRenderer.invoke("tab-groups:resolve-duplicates", { keeperTabId, closeTabIds }),
  showAddressContextMenu: () =>
    ipcRenderer.invoke("browser:show-address-context-menu"),
  getTranslationStatus: () => ipcRenderer.invoke("translation:status"),
  configureTranslation: (payload) => ipcRenderer.invoke("translation:configure", payload),
  testTranslation: (payload) => ipcRenderer.invoke("translation:test", payload),
  showTranslationPageMenu: () => ipcRenderer.invoke("translation:show-page-menu"),
  getTasks: () => ipcRenderer.invoke("tasks:get"),
  addTask: (task) => ipcRenderer.invoke("tasks:add", task),
  updateTask: (task) => ipcRenderer.invoke("tasks:update", task),
  deleteTask: (taskId) => ipcRenderer.invoke("tasks:delete", taskId),
  setTaskStatus: (taskId, status) => ipcRenderer.invoke("tasks:set-status", { taskId, status }),
  setTaskOccurrence: (taskId, occurrenceAt, completed) => ipcRenderer.invoke("tasks:set-occurrence", { taskId, occurrenceAt, completed }),
  snoozeTaskReminder: (reminderId, minutes) => ipcRenderer.invoke("tasks:snooze", { reminderId, minutes }),
  dismissTaskReminder: (reminderId) => ipcRenderer.invoke("tasks:dismiss-reminder", reminderId),
  updateTaskSettings: (patch) => ipcRenderer.invoke("tasks:update-settings", patch),
  getHabits: (year) => ipcRenderer.invoke("habits:get", { year }),
  addHabit: (habit) => ipcRenderer.invoke("habits:add", habit),
  updateHabit: (habit) => ipcRenderer.invoke("habits:update", habit),
  deleteHabit: (habitId) => ipcRenderer.invoke("habits:delete", habitId),
  getHabitCheckIn: (habitId, localDate) =>
    ipcRenderer.invoke("habits:get-check-in", { habitId, localDate }),
  upsertHabitCheckIn: (checkIn) => ipcRenderer.invoke("habits:upsert-check-in", checkIn),
  deleteHabitCheckIn: (checkInId) => ipcRenderer.invoke("habits:delete-check-in", checkInId),
  updateUsageSettings: (patch) => ipcRenderer.invoke("usage:update-settings", patch),
  clearUsageStats: () => ipcRenderer.invoke("usage:clear"),
  recordMeaningfulUsageAction: () => ipcRenderer.send("usage:meaningful-action"),
  getContentTags: () => ipcRenderer.invoke("content-tags:get"),
  saveContentTagGroup: (input) => ipcRenderer.invoke("content-tags:save-group", input),
  deleteContentTagGroup: (groupId) => ipcRenderer.invoke("content-tags:delete-group", groupId),
  saveContentTag: (input) => ipcRenderer.invoke("content-tags:save-tag", input),
  deleteContentTag: (tagId) => ipcRenderer.invoke("content-tags:delete-tag", tagId),
  saveContentTagAlias: (input) => ipcRenderer.invoke("content-tags:save-alias", input),
  deleteContentTagAlias: (aliasId) => ipcRenderer.invoke("content-tags:delete-alias", aliasId),
  previewContentTagMerge: (input) => ipcRenderer.invoke("content-tags:preview-merge", input),
  mergeContentTags: (input) => ipcRenderer.invoke("content-tags:merge", input),
  undoLastContentTagMerge: () => ipcRenderer.invoke("content-tags:undo-merge"),
  setContentObjectTags: (input) => ipcRenderer.invoke("content-tags:set-object-tags", input),
  getTimeline: (options) => ipcRenderer.invoke("timeline:get", typeof options === "object" ? options : { year: options }),
  addTimelineEvent: (event) => ipcRenderer.invoke("timeline:add", event),
  updateTimelineEvent: (event) => ipcRenderer.invoke("timeline:update", event),
  deleteTimelineEvent: (eventId) => ipcRenderer.invoke("timeline:delete", eventId),
  updateTimelineSettings: (patch) => ipcRenderer.invoke("timeline:update-settings", patch),
  searchTimeline: (query, limit = 20) => ipcRenderer.invoke("timeline:search", { query, limit }),
  getTimelinePageDraft: () => ipcRenderer.invoke("timeline:page-draft"),
  exportTimeline: (options, format) => ipcRenderer.invoke("timeline:export", typeof options === "object" ? options : { year: options, format }),
  getUserScripts: () => ipcRenderer.invoke("userscripts:list"),
  getUserScriptSettings: (scriptId) => ipcRenderer.invoke("userscripts:settings-read", { scriptId }),
  saveUserScriptSettings: (input) => ipcRenderer.invoke("userscripts:settings-save", input),
  revokeUserScriptAuthorization: (input) => ipcRenderer.invoke("userscripts:revoke-authorization", input),
  getUserScriptEditor: (scriptId) => ipcRenderer.invoke("userscripts:editor-read", { id: scriptId }),
  saveUserScriptDraft: (input) => ipcRenderer.invoke("userscripts:editor-save-draft", input),
  discardUserScriptDraft: (input) => ipcRenderer.invoke("userscripts:editor-discard-draft", input),
  reviewEditedUserScript: (input) => ipcRenderer.invoke("userscripts:editor-review", input),
  cancelUserScriptReview: (requestId) => ipcRenderer.invoke("userscripts:cancel-review", requestId),
  getUserScriptPageStatus: () => ipcRenderer.invoke("userscripts:page-status"),
  controlUserScriptPage: (input) => ipcRenderer.invoke("userscripts:page-control", input),
  reviewPastedUserScript: (sourceCode, options = {}) => ipcRenderer.invoke("userscripts:review-pasted", { sourceCode, ...options }),
  reviewCreatedUserScript: (sourceCode, options = {}) => ipcRenderer.invoke("userscripts:review-created", { sourceCode, ...options }),
  reviewRemoteUserScript: (sourceUrl, options = {}) => ipcRenderer.invoke("userscripts:review-remote", { sourceUrl, ...options }),
  reviewLocalUserScriptFile: () => ipcRenderer.invoke("userscripts:review-local-file"),
  confirmUserScriptInstall: (reviewToken) => ipcRenderer.invoke("userscripts:confirm-install", reviewToken),
  setUserScriptEnabled: (scriptId, enabled) => ipcRenderer.invoke("userscripts:set-enabled", { scriptId, enabled }),
  setUserScriptSiteApproved: (scriptId, approved) => ipcRenderer.invoke("userscripts:set-site-approved", { scriptId, approved }),
  setUserScriptSensitiveSiteApproved: (scriptId, approved) => ipcRenderer.invoke("userscripts:set-sensitive-site-approved", { scriptId, approved }),
  removeUserScript: (scriptId) => ipcRenderer.invoke("userscripts:remove", scriptId),
  restoreUserScript: (scriptId) => ipcRenderer.invoke("userscripts:restore", scriptId),
  rollbackUserScriptVersion: (scriptId, sourceHash) => ipcRenderer.invoke("userscripts:rollback", { scriptId, sourceHash }),
  setUserScriptLocalhostApproved: (scriptId, hostname, approved) => ipcRenderer.invoke("userscripts:set-localhost-approved", { scriptId, hostname, approved }),
  checkUserScriptUpdate: (scriptId, options = {}) => ipcRenderer.invoke("userscripts:check-update", { scriptId, ...options }),
  getUserScriptCommands: () => ipcRenderer.invoke("userscripts:commands"),
  executeUserScriptCommand: (scriptId, commandId) => ipcRenderer.invoke("userscripts:execute-command", { scriptId, commandId }),
  runRestoreCopyScript: () => ipcRenderer.invoke("userscripts:run-restore-copy"),
  duplicateSiteTab: (siteId, bounds) =>
    ipcRenderer.invoke("sites:duplicate-tab", { siteId, bounds }),
  closeBrowserTab: (tabId, bounds) =>
    ipcRenderer.invoke("browser:close-tab", { tabId, bounds, userInitiated: true }),
  restoreRecentlyClosedBrowserTab: (closedId, bounds) =>
    ipcRenderer.invoke("browser:restore-closed-tab", { closedId, bounds }),
  detachBrowserTab: (tabId, windowBounds) =>
    ipcRenderer.invoke("browser:detach-tab", { tabId, windowBounds }),
  reattachBrowserTab: (tabId, bounds) =>
    ipcRenderer.invoke("browser:reattach-tab", { tabId, bounds }),
  focusDetachedBrowserTab: (tabId) =>
    ipcRenderer.invoke("browser:focus-detached-tab", { tabId }),
  getBrowserLifecycle: () => ipcRenderer.invoke("browser:get-lifecycle"),
  getBrowserResources: () => ipcRenderer.invoke("browser:get-resources"),
  getNavigationPerformance: () => ipcRenderer.invoke("browser:get-navigation-performance"),
  setBrowserTabKeepRunning: (tabId, keepRunning) =>
    ipcRenderer.invoke("browser:set-keep-running", { tabId, keepRunning }),
  suspendBrowserTab: (tabId) => ipcRenderer.invoke("browser:suspend-tab", { tabId }),
  getPageResources: () => ipcRenderer.invoke("resources:list"),
  scanPageResources: () => ipcRenderer.invoke("resources:scan"),
  startPageResourceNetworkDetection: () => ipcRenderer.invoke("resources:start-network"),
  stopPageResourceNetworkDetection: () => ipcRenderer.invoke("resources:stop-network"),
  downloadPageResource: (resourceId) => ipcRenderer.invoke("resources:download", resourceId),
  getAssistants: () => ipcRenderer.invoke("assistants:list"),
  setAssistantEnabled: (assistantId, enabled) =>
    ipcRenderer.invoke("assistants:set-enabled", { assistantId, enabled }),
  getPageActions: () => ipcRenderer.invoke("assistants:page-actions"),
  executePageAction: (assistantId, actionId) =>
    ipcRenderer.invoke("assistants:execute", { assistantId, actionId }),
  getExecutionLogs: () => ipcRenderer.invoke("assistants:logs"),
  previewExecutionLogDeletion: (startDate, endDate) => ipcRenderer.invoke("assistants:logs-delete-preview", { startDate, endDate }),
  confirmExecutionLogDeletion: token => ipcRenderer.invoke("assistants:logs-delete-confirm", token),
  getAutomationStatus: () => ipcRenderer.invoke("automation:get"),
  runNaixiCheckin: () => ipcRenderer.invoke("automation:run-naixi"),
  runCheckin: (id) => ipcRenderer.invoke("automation:run-checkin", id),
  cancelCheckin: (id) => ipcRenderer.invoke("automation:cancel-checkin", id),
  updateCheckin: (id, settings) => ipcRenderer.invoke("automation:update-checkin", id, settings),
  updateNaixiAutomation: (settings) =>
    ipcRenderer.invoke("automation:update-naixi", settings),
  onBrowserState: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("browser:state", listener);
    return () => ipcRenderer.removeListener("browser:state", listener);
  },
  onDataStatusUpdated: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("data-status:updated", listener);
    return () => ipcRenderer.removeListener("data-status:updated", listener);
  },
  onDataStatusAction: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("data-status:action", listener);
    return () => ipcRenderer.removeListener("data-status:action", listener);
  },
  onBrowserNotice: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("browser:notice", listener);
    return () => ipcRenderer.removeListener("browser:notice", listener);
  },
  onSitesChanged: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("sites:changed", listener);
    return () => ipcRenderer.removeListener("sites:changed", listener);
  },
  onBrowserExtensionActionsUpdated: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("browserAction.update", listener);
    return () => ipcRenderer.removeListener("browserAction.update", listener);
  },
  onBrowserLifecycle: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("browser:lifecycle", listener);
    return () => ipcRenderer.removeListener("browser:lifecycle", listener);
  },
  onPageResourcesChanged: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("resources:changed", listener);
    return () => ipcRenderer.removeListener("resources:changed", listener);
  },
  onOpenPageActions: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("assistants:open-panel", listener);
    return () => ipcRenderer.removeListener("assistants:open-panel", listener);
  },
  onOpenTranslationSettings: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("translation:open-settings", listener);
    return () => ipcRenderer.removeListener("translation:open-settings", listener);
  },
  onTasksChanged: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("tasks:changed", listener);
    return () => ipcRenderer.removeListener("tasks:changed", listener);
  },
  onHabitsChanged: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("habits:changed", listener);
    return () => ipcRenderer.removeListener("habits:changed", listener);
  },
  onContentTagsChanged: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("content-tags:changed", listener);
    return () => ipcRenderer.removeListener("content-tags:changed", listener);
  },
  onOpenHabit: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("habits:open", listener);
    return () => ipcRenderer.removeListener("habits:open", listener);
  },
  onTimelineChanged: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("timeline:changed", listener);
    return () => ipcRenderer.removeListener("timeline:changed", listener);
  },
  onOpenTask: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("tasks:open", listener);
    return () => ipcRenderer.removeListener("tasks:open", listener);
  },
  onUserScriptsChanged: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("userscripts:changed", listener);
    return () => ipcRenderer.removeListener("userscripts:changed", listener);
  },
  onUserScriptExecution: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("userscripts:execution", listener);
    return () => ipcRenderer.removeListener("userscripts:execution", listener);
  },
  onUserScriptCommandsChanged: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("userscripts:commands-changed", listener);
    return () => ipcRenderer.removeListener("userscripts:commands-changed", listener);
  },
  onUserScriptAutoDisabled: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("userscripts:auto-disabled", listener);
    return () => ipcRenderer.removeListener("userscripts:auto-disabled", listener);
  },
  onUserScriptNotification: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("userscripts:notification", listener);
    return () => ipcRenderer.removeListener("userscripts:notification", listener);
  },
  onUserScriptReviewReady: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("userscripts:review-ready", listener);
    return () => ipcRenderer.removeListener("userscripts:review-ready", listener);
  },
  onAppCommand: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("app:command", listener);
    return () => ipcRenderer.removeListener("app:command", listener);
  },
  onShortcutTrigger: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("shortcuts:trigger", listener);
    return () => ipcRenderer.removeListener("shortcuts:trigger", listener);
  },
  onCompanionRuntime: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("companion:runtime", listener);
    return () => ipcRenderer.removeListener("companion:runtime", listener);
  },
  onCompanionWeather: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("companion:weather", listener);
    return () => ipcRenderer.removeListener("companion:weather", listener);
  },
  onCompanionWeatherAlert: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("companion:weather-alert", listener);
    return () => ipcRenderer.removeListener("companion:weather-alert", listener);
  },
  onAutomationStatus: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("automation:status", listener);
    return () => ipcRenderer.removeListener("automation:status", listener);
  },
});
