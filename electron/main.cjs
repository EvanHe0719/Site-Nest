require("./stdio-guard.cjs").installStdioGuards();

const {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  Menu,
  Notification,
  Tray,
  WebContentsView,
  ipcMain,
  net,
  safeStorage,
  session,
  shell,
  powerMonitor,
  screen,
  webContents,
  protocol,
} = require("electron");
const { createHash, randomUUID } = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createQuickTools } = require('./quick-tools.cjs');
let quickTools;
let mailCodeService;
const { backgroundPalette } = require("../renderer/background-palette.js");
const { ElectronChromeExtensions } = require("electron-chrome-extensions");
const { attachExtensionDevTools } = require("./browser/extension-devtools.cjs");
const { attachExtensionPopupSizing, installExtensionPopoutWindows } = require("./browser/extension-popup-compatibility.cjs");
const { CHECKIN_DEFINITIONS, DailyCheckinScheduler } = require("./automations/checkins.cjs");
const { ExecutionLogCleanup } = require("./automations/execution-log-cleanup.cjs");
const executionLogCleanup = new ExecutionLogCleanup({ automationIds: CHECKIN_DEFINITIONS.map(item => item.id) });
const { runNodeSeekCheckin } = require("./automations/nodeseek.cjs");
const { submitNaixiInPage } = require("./automations/naixi-request.cjs");
const { isPageSummaryRequest, summarizeCompanionPage } = require("./companion/page-summary-service.cjs");
const { editMemoryFact } = require("./companion/memory-model.cjs");
const { ConversationService } = require("./companion/conversation-service.cjs");
const { ConversationDraftStore } = require("./companion/conversation-draft-store.cjs");
const { conversationMessages, listConversations, workspaceId: conversationWorkspaceId } = require("./companion/conversation-model.cjs");
const { localDay, queryBrowsingHistory } = require("./browser/history-service.cjs");
const { LibraryStore } = require("./media/library-store.cjs");
const { MediaLibraryService } = require("./media/library-service.cjs");
const { createMediaDraftShutdownGuard } = require("./media/draft-shutdown.cjs");
const { VideoResolver } = require("./media/video-resolver.cjs");
const { localMediaResponse } = require("./media/offline-pages.cjs");
protocol.registerSchemesAsPrivileged([{ scheme: "qiye-media", privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }]);
let mediaLibraryStore;
let mediaLibraryService;
const mediaOwners = new WeakSet();
const { CompanionSummaryDrafts } = require("./companion/summary-drafts.cjs");
const companionSummaryDrafts = new CompanionSummaryDrafts();
const { planSiteGroupOpen, requireSiteLibraryMainFrame } = require("./sites/group-open.cjs");
const { createSiteLibraryEditService } = require("./sites/library-edit-service.cjs");
const { parseCustomerUrl, customerShortcuts, customerSiteInput, requireCustomerShortcut, buildCustomerMenu } = require("./sites/customer-shortcuts.cjs");
const { createCustomerReturnService } = require("./sites/customer-return.cjs");
const { createCustomerContextService, bounded: boundedCustomerWork } = require("./sites/customer-context-service.cjs");
const { listCustomerCredentials, readCustomerCredentialSecret } = require("./sites/customer-credentials.cjs");
const { createCustomerSecretClipboard } = require("./sites/customer-secret-clipboard.cjs");
const { createCustomerPageLease } = require("./sites/customer-page-lease.cjs");
const { registerBookmarkSyncIpc } = require("./bookmarks/ipc.cjs");
const { DEFAULT_CUSTOMER_BASE_URL, parseCustomerBaseUrl, customerDeepLink, searchCustomerDirectory } = require("./sites/customer-directory.cjs");
const { splitRatio, splitLayout, splitMembers } = require("./browser/split-layout.cjs");
const customerReturnService = createCustomerReturnService({
  findTab: id => findRuntimeTab(id)?.tab,
  currentUrl: tab => runtimeTabURL(tab),
});
const { InteractionStore } = require("./sites/interaction-store.cjs");
const { EnglishLearningStore } = require("./english/learning-store.cjs");
const { validateExercise: englishExercise } = require("./english/catalog.cjs");
const { EnglishReviewService } = require("./english/review-service.cjs");
const { createEnglishWindowController } = require("./english/window-controller.cjs");
const { createEnglishImportService } = require("./english/import-service.cjs");
const { registerEnglishIpc } = require("./english/ipc.cjs");
let englishLearningStore;
let englishReviewService;
let englishWindowController;
let englishImportService;
const {
  DEFAULT_BROWSER_PROFILE_ID,
  CURRENT_SCHEMA_VERSION,
  MAX_RECENTLY_CLOSED_TABS,
  SAP_BROWSER_PROFILE_ID,
  addSiteToState,
  clearWorkspaceBrowserStateInState,
  getWorkspaceBrowserState,
  setActiveWorkspaceInState,
  setWorkspaceBrowserStateInState,
  setWorkspaceBrowserTabsInState,
  updateUiSettingsInState,
  upsertConnectorConnectionInState,
  appendConnectorExecutionInState,
  updateSiteInState,
  migrateState,
} = require("./state-model.cjs");
const { atomicWriteJson, createStateStore } = require("./state-store.cjs");
const { registerDataSafetyIpc } = require("./data-safety-ipc.cjs");
const { registerRuntimeLocationIpc } = require("./runtime-location.cjs");
const { registerReleaseCleanupIpc } = require("./release-cleanup.cjs");
const { digest: backupStateDigest } = require("./data-safety.cjs");
const { RuntimeDiagnostics } = require("./runtime-diagnostics.cjs");
const { createCheckinTrace } = require("./checkin-trace.cjs");
let checkinTrace;
function traceCheckin(stage, details) {
  try {
    if (!checkinTrace) checkinTrace = createCheckinTrace(path.join(app.getPath("userData"), "checkin-stage.log"), { version: app.getVersion() });
    checkinTrace(stage, details);
  } catch { /* Diagnostics must not affect application behavior. */ }
}
const { GoogleDriveSyncService } = require("./google-drive-sync.cjs");
const {
  IncrementalSyncEngine,
  RecordSyncStore,
  deriveDataHealthStatus,
} = require("./sync/index.cjs");
const {
  AssistantExecutionService,
  AssistantMatcher,
  AssistantPermissionGuard,
  PageContextAdapter,
  createBuiltinAssistantRegistry,
} = require("./assistants/index.cjs");
const {
  ConnectorCache,
  ConnectorConnectionService,
  ConnectorExecutionService,
  ConnectorRegistry,
  ConnectorSecretStore,
  ZohoConnectorService,
  publicConnectorError,
} = require("./connectors/index.cjs");
const { extractZohoDeskTicketId } = require("./assistants/builtins/zoho-desk.cjs");
const {
  DownloadManager,
  ExternalProtocolService,
  ManagedPopupService,
  normalizeNavigationReferrer,
  NavigationPerformanceTracer,
  PageCapabilityOrchestrator,
  PageResourceService,
  SessionRuntimeState,
  WebViewLifecycleManager,
  WebContextMenuService,
  BrowserMediaCapabilityService,
  WindowOpenPolicyService,
  bilibiliMediaBridgeScript,
  isSafeEmbeddedMediaPermission,
  isOfficialBilibiliHost,
  readWebContentsAudioState,
  standardChromiumUserAgent,
  securityStateForUrl,
  normalizeBrowserMemorySettings,
  clearSapAuthenticationState,
  hasSapLoginRejection,
  isSapSearchTarget,
  isSapSessionUrl,
  isNodeSeekUrl,
  isAuthenticationUrl,
  durableBrowserUrl,
  isZohoDeskUrl,
  isZohoDeskTicketListUrl,
  refreshZohoDeskTicketList,
  zohoDeskAuthReturnUrl,
  sapRetryUrl,
  NODESEEK_BROWSER_PROFILE_ID,
  NODESEEK_SITE_PARTITION,
  NODESEEK_ACCEPT_LANGUAGES,
  nodeSeekPageIssue,
  tabCloseDecision,
} = require("./browser/index.cjs");
const { BrowserExtensionManager } = require("./browser/extension-manager.cjs");
const {
  GlobalSearchService,
  normalizeSearchHistory,
  normalizeSearchSettings,
  recordSearchHistory,
} = require("./browser/search-service.cjs");
const {
  SiteFamilyRegistry,
  activeGroupsForWorkspace,
  assignTabsToGroup,
  createTabGroup,
  detectDuplicateTabs,
  mergeTabGroups,
  normalizeComparableTabUrl,
  reorderGroups,
  reorderTabs,
  undoTabGroupMerge,
  updateTabGroup,
} = require("./browser/tab-organization.cjs");
const {
  OpenAICompatibleTranslationProvider,
  PageTextExtractor,
  PageTranslationController,
  PageTranslationRenderer,
  SelectionActionService,
  TranslationProviderRegistry,
  TranslationService,
  isSensitiveTranslationUrl,
  normalizeTranslationSettings,
  siteRuleForUrl,
} = require("./translation/index.cjs");
const {
  AppBackgroundService,
  DesktopNotificationService,
  TaskReminderScheduler,
  TrayService,
  addTaskToState,
  buildTaskReminders,
  deleteTaskFromState,
  isTaskReminderExpired,
  nextDoNotDisturbEnd,
  updateReminderInState,
  updateTaskInState,
  setTaskOccurrenceInState,
  updateTaskSettingsInState,
} = require("./tasks/index.cjs");
const {
  TimelineSearchIndex,
  addTimelineEventToState,
  buildAnnualReview,
  buildTimelineJsonExport,
  buildTimelineMarkdown,
  buildTimelineSvgExport,
  deleteTimelineEventFromState,
  sanitizeTimelineSourceUrl,
  timelineEventsForYear,
  updateTimelineEventInState,
  updateTimelineUiSettingsInState,
} = require("./timeline/index.cjs");
const {
  addHabitDefinitionToState,
  buildHabitReminders,
  buildHabitHeatmap,
  computeHabitStats,
  deleteHabitCheckInFromState,
  deleteHabitDefinitionFromState,
  habitStarCount,
  isHabitScheduledOnDate,
  localDateFromInstant,
  totalHabitStarCount,
  updateHabitDefinitionInState,
  updateHabitReminderInState,
  upsertHabitCheckInInState,
} = require("./habits/index.cjs");
const { UsageTracker } = require("./usage/index.cjs");
const {
  contentTagSnapshot,
  deleteContentTagAliasInState,
  deleteContentTagGroupInState,
  deleteContentTagInState,
  mergeContentTags,
  previewContentTagMerge,
  saveContentTagAliasInState,
  saveContentTagGroupInState,
  saveContentTagInState,
  setContentObjectTagsInState,
  undoLastContentTagMerge,
} = require("./content-tags/index.cjs");
const {
  UserScriptEngine,
  UserScriptSourceService,
  USER_SCRIPT_WORLD_ID,
  appendUserScriptExecution,
  isSensitiveUserScriptUrl,
  removeUserScript,
  resolveUserScriptUpdateUrl,
  restoreUserScript,
  rollbackUserScriptVersion,
  updateBuiltInSiteApproval,
  updateLocalhostConnectApproval,
  updateSensitiveSiteApproval,
  updateUserScriptEnabled,
  upsertUserScript,
  userScriptReviewBase,
} = require("./userscripts/index.cjs");
const { UserScriptDraftStore } = require("./userscripts/draft-store.cjs");
const { createUserScriptEditorService } = require("./userscripts/editor-service.cjs");
const { registerUserScriptManagementIpc, assertReviewCurrent } = require("./userscripts/management-ipc.cjs");
const { createUserScriptScopeService } = require("./userscripts/scope-service.cjs");
const {
  UIActionAuditService,
  UI_ACTION_IDS,
  createUIActionRegistry,
} = require("./ui-actions/index.cjs");
const { ShortcutDispatcher, ShortcutRegistry, electronInputAccelerator } = require("./shortcuts/index.cjs");
const {
  CompanionAIService,
  CompanionPageSummaryExtractor,
  CompanionRuntimeService,
  COMPANION_WIDGET_WORLD_ID,
  WeatherService,
  companionWidgetInstallScript,
  companionWidgetUpdateScript,
  extractExplicitMemory,
  isPotentialAutoMemory,
  isSensitiveMemoryText,
  normalizeConversationMemory,
  normalizeMemoryFacts,
  normalizeCompanionRuntimeState,
  normalizeCompanionSettings,
  normalizeCompanionWidgetSnapshot,
  selectMemoryFactsForQuestion,
} = require("./companion/index.cjs");

const APP_ID = app.isPackaged ? "local.qiye.sitehub" : "local.qiye.sitehub.development";
const SITE_PARTITION = "persist:qiye-sites";
const SAP_SITE_PARTITION = "persist:qiye-sap-support";
const BROWSER_EXTENSION_PROFILES = Object.freeze([
  { id: DEFAULT_BROWSER_PROFILE_ID, name: "普通网页", partition: SITE_PARTITION },
  { id: NODESEEK_BROWSER_PROFILE_ID, name: "NodeSeek", partition: NODESEEK_SITE_PARTITION },
  { id: SAP_BROWSER_PROFILE_ID, name: "SAP", partition: SAP_SITE_PARTITION, sensitive: true },
]);
const DETACHED_HEADER_HEIGHT = 56;
const MAIN_TITLE_TAB_ROW_HEIGHT = 38;
const PROJECT_ROOT = path.resolve(__dirname, "..");
// Windows Shell needs a real ICO path outside ASAR for taskbar relaunch metadata.
const APP_ICON = process.platform === "win32"
  ? app.isPackaged ? path.join(process.resourcesPath, "app-icon.ico") : path.join(PROJECT_ROOT, "assets", "app-icon.ico")
  : path.join(PROJECT_ROOT, "assets", "app-icon.png");
const CAPTURE_PATH = process.env.QIYE_CAPTURE_PATH;
const CAPTURE_ROUTE = process.env.QIYE_CAPTURE_ROUTE || "home";
const TAB_PROBE_BASE_URL = process.env.QIYE_TAB_PROBE_BASE_URL || "";
const EXTENSION_PROBE_PATH = process.env.QIYE_EXTENSION_PROBE_PATH || "";
const uiActionRegistry = createUIActionRegistry();
const shortcutRegistry = new ShortcutRegistry(uiActionRegistry, { platform: process.platform });
const shortcutDispatcher = new ShortcutDispatcher(shortcutRegistry, uiActionRegistry);

async function createUIActionAuditReport() {
  const audit = new UIActionAuditService({
    registry: uiActionRegistry,
    testedActionIds: UI_ACTION_IDS,
    criticalControlScope: {
      includeMarked: true,
      ids: [],
      ignoreNativeCloseControls: true,
      ignoreNativeFormControls: true,
    },
  });
  return audit.auditProject({
    projectRoot: PROJECT_ROOT,
    htmlFiles: ["renderer/index.html", "renderer/detached.html", "renderer/quick-tools.html"],
    jsFiles: ["renderer/app.js", "renderer/error-feedback.js", "renderer/form-actions.js", "renderer/customer-shortcuts.js", "renderer/customer-context.js", "renderer/chrome-bookmarks-sync.js", "renderer/chrome-bookmarks-sites.js", "renderer/english-learning.js", "renderer/toast-feedback.js", "renderer/detached.js", "renderer/data-safety.js", "renderer/conversation-library.js", "renderer/media-library.js", "renderer/runtime-location.js", "renderer/customer-return.js", "renderer/browser-split.js", "renderer/release-cleanup.js", "renderer/site-session-status.js", "renderer/site-library-interactions.js", "renderer/site-library-selection.js", "renderer/recently-closed.js", "renderer/userscript-editor.js", "renderer/userscript-diagnostics.js", "renderer/userscript-library.js", "renderer/userscript-settings.js", "renderer/quick-tools-entry.js", "renderer/quick-tools.js"],
    preloadFiles: [
      "electron/preload.cjs",
      "electron/detached-preload.cjs",
      "electron/user-script-preload.cjs",
      "electron/english/window-preload.cjs",
      "electron/quick-tools-preload.cjs",
    ],
    mainFiles: ["electron/main.cjs", "electron/quick-tools.cjs", "electron/data-safety-ipc.cjs", "electron/runtime-location.cjs", "electron/bookmarks/ipc.cjs", "electron/release-cleanup.cjs", "electron/userscripts/management-ipc.cjs", "electron/english/ipc.cjs"],
    testedActionIds: UI_ACTION_IDS,
    boundActionIds: UI_ACTION_IDS,
  });
}
const TEST_USER_DATA = process.env.QIYE_TEST_USER_DATA;
const CAPTURE_WIDTH = Math.max(
  1060,
  Number.parseInt(process.env.QIYE_CAPTURE_WIDTH || "1480", 10) || 1480,
);
const CAPTURE_HEIGHT = Math.max(
  700,
  Number.parseInt(process.env.QIYE_CAPTURE_HEIGHT || "920", 10) || 920,
);
const CHROME_BOOKMARK_STORES = [
  { fileName: "Bookmarks", key: "local", label: "本机书签" },
  { fileName: "AccountBookmarks", key: "account", label: "Google 账号书签" },
];

if (TEST_USER_DATA) {
  app.setPath("userData", path.resolve(TEST_USER_DATA));
}

app.enableSandbox();
// Service Worker fetches can use the application fallback instead of the session UA.
// Set it before any sessions/views exist so navigation and background requests agree.
app.userAgentFallback = standardChromiumUserAgent(app.userAgentFallback);

const DEFAULT_SITES = [
  {
    id: "nodeseek-info",
    name: "NodeSeek 情报",
    shortName: "NS",
    url: "https://www.nodeseek.com/categories/info",
    color: "#5b7cfa",
    source: "built-in",
    description: "情报版块",
  },
  {
    id: "linux-do",
    name: "LINUX DO",
    shortName: "LD",
    url: "https://linux.do/?tl=en",
    color: "#16a085",
    source: "built-in",
    description: "最新话题",
  },
  {
    id: "naixi-forum",
    name: "奶昔论坛",
    shortName: "奶",
    url: "https://forum.naixi.net/",
    color: "#ec7a5c",
    source: "built-in",
    description: "导读与最新回复",
  },
];

let mainWindow;
let mainWindowFullscreen = false;
let sidebarResizeView;
let siteView;
let persistentSiteSession;
const browserSessions = new Map();
let browserExtensionManager;
const browserExtensionTabRemovalNotifications = new WeakSet();
const browserExtensionTabSelectionNotifications = new WeakSet();
let siteViewAttached = false;
let siteViewBounds = { x: 288, y: 112, width: 1000, height: 700 };
let currentHomeUrl = "";
let currentSiteId = null;
let browserState;
let activeBrowserWorkspaceId = null;
let workspaceBrowserActivationSequence = 0;
const workspaceBrowserContexts = new Map();
let cachedState;
let lastTabGroupMergeUndo = null;
let stateLoadPromise;
let stateStore;
let recordSyncStore;
let bookmarkSyncController;
let conversationDraftStore;
let interactionStore;
let dataSafetyService;
let writeQueue = Promise.resolve();
let siteLibraryEditService;
let assistantRegistry;
let assistantExecutionService;
let checkinScheduler;
let nodeSeekCheckinWindow;
let automationWindow;
let googleDriveSyncService;
let googleSyncMeta;
let googleSyncQueue = Promise.resolve();
let googleTombstoneQueue = Promise.resolve();
let incrementalSyncEngine;
let incrementalSyncTimer;
let incrementalSyncDebounceTimer;
let connectorRegistry;
let connectorConnectionService;
let zohoConnectorService;
let zohoDashboardAbortController;
let zohoDashboardRefreshPromise;
let externalProtocolService;
let downloadManager;
let managedPopupService;
let webContextMenuService;
let browserMediaCapabilityService;
let windowOpenPolicyService;
let connectorSecretStore;
let translationProviderRegistry;
let translationService;
let companionRuntimeService;
let weatherService;
let companionAIService;
let runtimeDiagnostics;
const diagnosticCheckinRuns = new Map();
function getRuntimeDiagnostics() {
  if (!runtimeDiagnostics) runtimeDiagnostics = new RuntimeDiagnostics(path.join(app.getPath("userData"), "runtime-diagnostics.json"));
  return runtimeDiagnostics;
}
let companionPageSummaryExtractor;
const companionSensitiveSiteApprovals = new Set();
let companionSystemLocked = false;
let companionSystemSleeping = false;
let lastCompanionNotificationKey = "";
let companionWidgetAlertTimer;
let companionWidgetAlertMessage = "";
let companionRuntimeWriteQueue = Promise.resolve();
let companionMemoryWriteQueue = Promise.resolve();
let companionMemoryEpoch = 0;
let conversationService;
let selectionActionService;
let pageTranslationController;
const translationSessionAllowedHosts = new Set();
let taskReminderScheduler;
let desktopNotificationService;
let trayService;
let appBackgroundService;
let isQuitting = false;
let quitSyncAttempted = false;
let quitPreparation;
let quitDraftsApproved = false;
const mediaDraftShutdownGuard = createMediaDraftShutdownGuard({
  onFailure: async (window, reason) => {
    if (window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
    await dialog.showMessageBox(window, {
      type: "warning",
      title: "草稿尚未保存",
      message: "本次退出已取消，尚未保存的输入仍然保留。",
      detail: reason === "timeout"
        ? "等待本机草稿保存超过 3 秒。请检查下载与资料或英语学习中的草稿提示，重试保存后再退出。"
        : "本机草稿未能保存。请检查下载与资料或英语学习中的草稿提示，重试保存后再退出。",
      buttons: ["返回栖页"],
      defaultId: 0,
      cancelId: 0,
    });
  },
});
let userScriptEngine;
let userScriptSourceService;
let userScriptEditorService;
let userScriptScopeService;
let userScriptDraftStore;
let userScriptMetricsFlushTimer;
let userScriptMetricsDirty = false;
let pageResourceService;
let webViewLifecycleManager;
let lifecycleEnforcementTimer;
const globalSearchService = new GlobalSearchService();
const timelineSearchIndex = new TimelineSearchIndex();
let timelineSearchIndexReady = false;
let usageTracker;
let usageTrackerTimer;
let habitMutationQueue = Promise.resolve();
let contentTagMutationQueue = Promise.resolve();
const navigationPerformanceTracer = new NavigationPerformanceTracer();
const pageCapabilityOrchestrator = new PageCapabilityOrchestrator({
  idleDelayMs: 350,
  onError: ({ capabilityId, error }) => {
    console.warn(`Deferred page capability failed (${capabilityId}):`, error?.message || error);
  },
});

const IMMEDIATE_CAPABILITY_IDS = Object.freeze([
  "navigation-state",
  "popup-policy",
  "permission-bridge",
  "context-menu",
  "error-recovery",
]);

function dataFilePath() {
  return path.join(app.getPath("userData"), "site-nest-data.json");
}

function syncDatabasePath() {
  return path.join(app.getPath("userData"), "site-nest.db");
}

function googleOAuthConfigPath() {
  return process.env.QIYE_GOOGLE_OAUTH_CONFIG
    ? path.resolve(process.env.QIYE_GOOGLE_OAUTH_CONFIG)
    : path.join(app.getPath("userData"), "google-oauth-client.json");
}

function googleTokenPath() {
  return path.join(app.getPath("userData"), "google-oauth-token.json");
}

function googleClientSecretPath() {
  return path.join(app.getPath("userData"), "google-oauth-client.secure.json");
}

function googleSyncMetaPath() {
  return path.join(app.getPath("userData"), "google-sync-meta.json");
}

function googleSyncBackupPath() {
  return path.join(app.getPath("userData"), "site-nest-data.before-google-sync.json");
}

function connectorSecretPath() {
  return path.join(app.getPath("userData"), "connector-secrets.json");
}

function connectorCachePath() {
  return path.join(app.getPath("userData"), "connector-cache.json");
}

function getConnectorSecretStore() {
  if (!connectorSecretStore) {
    connectorSecretStore = new ConnectorSecretStore({
      filePath: connectorSecretPath(),
      safeStorage,
    });
  }
  return connectorSecretStore;
}

function zohoOAuthConfigPath() {
  return process.env.QIYE_ZOHO_OAUTH_CONFIG
    ? path.resolve(process.env.QIYE_ZOHO_OAUTH_CONFIG)
    : path.join(app.getPath("userData"), "zoho-oauth-client.json");
}

function browserPartitionForProfile(profileId = DEFAULT_BROWSER_PROFILE_ID) {
  if (profileId === DEFAULT_BROWSER_PROFILE_ID) return SITE_PARTITION;
  if (profileId === SAP_BROWSER_PROFILE_ID) return SAP_SITE_PARTITION;
  if (profileId === NODESEEK_BROWSER_PROFILE_ID) return NODESEEK_SITE_PARTITION;
  throw new Error("当前版本尚未启用这个浏览身份");
}

function browserProfileIdForUrl(rawUrl, fallback = DEFAULT_BROWSER_PROFILE_ID) {
  if (isSapSessionUrl(rawUrl)) return SAP_BROWSER_PROFILE_ID;
  if (isNodeSeekUrl(rawUrl)) return NODESEEK_BROWSER_PROFILE_ID;
  return fallback;
}

function tabGroupsForWorkspace(workspaceId, options = {}) {
  const groups = Array.isArray(cachedState?.tabGroups) ? cachedState.tabGroups : [];
  return groups
    .filter((group) =>
      group.workspaceId === String(workspaceId || "") &&
      (options.includeDeleted === true || !group.deletedAt),
    )
    .sort((left, right) => left.sortOrder - right.sortOrder || left.createdAt.localeCompare(right.createdAt));
}

function emptyBrowserState(workspaceId, snapshot = {}) {
  const persistedTabs = Array.isArray(snapshot.tabs)
    ? snapshot.tabs
        .filter((tab) => isSafeWebUrl(tab?.url || tab?.currentURL))
        .map((tab) => ({
          tabId: String(tab.tabId || ""),
          siteId: tab.siteId ? String(tab.siteId) : null,
          browserProfileId: String(tab.browserProfileId || DEFAULT_BROWSER_PROFILE_ID),
          title: String(tab.title || ""),
          url: String(tab.url || tab.currentURL),
          loading: false,
          detached: false,
          active: false,
          tabGroupId: tab.tabGroupId ? String(tab.tabGroupId) : null,
          groupSortOrder: Number.isFinite(Number(tab.groupSortOrder)) ? Number(tab.groupSortOrder) : 0,
        }))
    : isSafeWebUrl(snapshot.currentURL)
      ? [
          {
            tabId: String(snapshot.activeTabId || `legacy-${workspaceId}`),
            siteId: snapshot.activeSiteId ? String(snapshot.activeSiteId) : null,
            title: String(snapshot.title || ""),
            url: snapshot.currentURL,
            loading: false,
            detached: false,
            active: true,
          },
        ]
      : [];
  const activeTabId =
    persistedTabs.find((tab) => tab.tabId === String(snapshot.activeTabId || ""))
      ?.tabId ||
    persistedTabs[0]?.tabId ||
    null;
  persistedTabs.forEach((tab) => {
    tab.active = tab.tabId === activeTabId;
  });
  const activeTab = persistedTabs.find((tab) => tab.active) || null;
  const currentURL = activeTab?.url || null;
  const activeSiteId = activeTab?.siteId || null;
  const homeURL = isSafeWebUrl(snapshot.homeURL) ? snapshot.homeURL : currentURL;
  return {
    workspaceId,
    activeTabId,
    tabs: persistedTabs,
    tabGroups: tabGroupsForWorkspace(workspaceId),
    siteId: activeSiteId,
    activeSiteId,
    hasOpenPage: Boolean(currentURL),
    title: "",
    url: currentURL || "",
    currentURL,
    homeURL,
    loading: false,
    canGoBack: false,
    canGoForward: false,
    zoomFactor: 1,
    securityState: securityStateForUrl(currentURL),
    error: "",
    siteIssue: "",
  };
}

browserState = emptyBrowserState(null);

function createRuntimeTab(workspaceId, persisted = {}) {
  const requestedUrl = persisted.url || persisted.currentURL;
  const restoredUrl = durableBrowserUrl(requestedUrl);
  const url = isSafeWebUrl(restoredUrl)
    ? String(restoredUrl)
    : "";
  const homeURL =
    (isSafeWebUrl(persisted.homeURL) && String(persisted.homeURL)) || url;
  const tabId = String(persisted.tabId || randomUUID());
  const siteId = persisted.siteId ? String(persisted.siteId) : null;
  const browserProfileId = browserProfileIdForUrl(
    url || homeURL,
    String(persisted.browserProfileId || DEFAULT_BROWSER_PROFILE_ID),
  );
  browserPartitionForProfile(browserProfileId);
  const sapUrls = [homeURL, url].filter((candidate) => isSapSessionUrl(candidate));
  const lastSapNavigationUrl =
    sapUrls.find((candidate) => isSapSearchTarget(candidate)) || "";
  const sapSessionOrigins = new Set();
  for (const candidate of sapUrls) {
    try {
      sapSessionOrigins.add(new URL(candidate).origin);
    } catch {
      // Invalid URLs are already excluded above.
    }
  }
  return {
    workspaceId,
    tabId,
    view: null,
    attached: false,
    viewOwner: "none",
    attachRequested: false,
    detached: false,
    detachedWindow: null,
    detachedCloseMode: "",
    allowDuplicate: persisted.allowDuplicate === true,
    tabGroupId: persisted.tabGroupId ? String(persisted.tabGroupId) : null,
    groupSortOrder: Number.isFinite(Number(persisted.groupSortOrder))
      ? Number(persisted.groupSortOrder)
      : 0,
    keepRunning: persisted.keepRunning === true,
    runtimeState: new SessionRuntimeState("suspended"),
    suspensionReason: "",
    lastSuspendedAt: null,
    favicon: isSafeWebUrl(persisted.favicon) ? String(persisted.favicon) : null,
    createdAt: typeof persisted.createdAt === "string"
      ? persisted.createdAt
      : new Date().toISOString(),
    lastActiveAt: typeof persisted.lastActiveAt === "string"
      ? persisted.lastActiveAt
      : new Date().toISOString(),
    reliableContext:
      persisted.reliableContext && typeof persisted.reliableContext === "object"
        ? { ...persisted.reliableContext }
        : null,
    pendingHttpReferrer: normalizeNavigationReferrer(url, persisted.httpReferrer),
    currentHomeUrl: homeURL,
    currentSiteId: siteId,
    browserProfileId,
    browserState: {
      tabId,
      workspaceId,
      siteId,
      activeSiteId: siteId,
      hasOpenPage: Boolean(url),
      title: String(persisted.title || ""),
      url,
      currentURL: url || null,
      homeURL:
        homeURL || null,
      loading: false,
      canGoBack: false,
      canGoForward: false,
      zoomFactor: 1,
      securityState: securityStateForUrl(url),
      error: "",
      siteIssue: "",
    },
    nodeSeekAutoRetryUsed: false,
    lastSapNavigationUrl,
    sapSessionOrigins,
    navigationTraceId: null,
    navigationDidStopTraceId: null,
    lastNavigationTrace: null,
  };
}

function ensureWorkspaceBrowserContext(workspaceId, snapshot = {}) {
  const id = String(workspaceId || "");
  let workspace = workspaceBrowserContexts.get(id);
  if (!workspace) {
    workspace = {
      workspaceId: id,
      tabs: new Map(),
      activeTabId: null,
      browserState: emptyBrowserState(id, snapshot),
    };
    workspaceBrowserContexts.set(id, workspace);
  }
  if (workspace.tabs.size === 0) {
    const sourceTabs = Array.isArray(snapshot.tabs)
      ? snapshot.tabs
      : isSafeWebUrl(snapshot.currentURL)
        ? [
            {
              tabId: snapshot.activeTabId || `legacy-${id}`,
              siteId: snapshot.activeSiteId || null,
              title: snapshot.title || "",
              url: snapshot.currentURL,
              homeURL: snapshot.homeURL,
            },
          ]
        : [];
    for (const persisted of sourceTabs) {
      const tab = createRuntimeTab(id, persisted);
      if (!tab.browserState.currentURL || workspace.tabs.has(tab.tabId)) continue;
      workspace.tabs.set(tab.tabId, tab);
    }
    const requested = String(snapshot.activeTabId || "");
    workspace.activeTabId = workspace.tabs.has(requested)
      ? requested
      : workspace.tabs.keys().next().value || null;
  }
  workspace.browserState = browserStateForWorkspace(workspace);
  return workspace;
}

function activeWorkspaceBrowserContext() {
  return activeBrowserWorkspaceId
    ? workspaceBrowserContexts.get(activeBrowserWorkspaceId) || null
    : null;
}

function activeBrowserContext(workspace = activeWorkspaceBrowserContext()) {
  return workspace?.activeTabId
    ? workspace.tabs.get(workspace.activeTabId) || null
    : null;
}

function findRuntimeTab(tabId) {
  const id = String(tabId || "");
  for (const workspace of workspaceBrowserContexts.values()) {
    const tab = workspace.tabs.get(id);
    if (tab) return { workspace, tab };
  }
  return null;
}

const { liveViewContents } = require("./browser/view-lifetime.cjs");

function tabSummary(tab, activeTabId) {
  const contents = liveViewContents(tab.view);
  const audioState = readWebContentsAudioState(contents);
  const liveURL = contents?.getURL() || "";
  const loading = Boolean(contents?.isLoading());
  return {
    tabId: tab.tabId,
    sessionId: tab.tabId,
    workspaceId: tab.workspaceId,
    siteId: tab.currentSiteId || null,
    browserProfileId: tab.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
    partition: browserPartitionForProfile(tab.browserProfileId || DEFAULT_BROWSER_PROFILE_ID),
    webContentsId: contents?.id ?? null,
    title: contents?.getTitle() || tab.browserState.title || "",
    url: (isSafeWebUrl(liveURL) && liveURL) || tab.browserState.currentURL || "",
    normalizedUrl: (isSafeWebUrl(liveURL) && normalizeUrl(liveURL)) ||
      (isSafeWebUrl(tab.browserState.currentURL) && normalizeUrl(tab.browserState.currentURL)) || "",
    favicon: tab.favicon || null,
    createdAt: tab.createdAt,
    lastActiveAt: tab.lastActiveAt,
    loadingState: loading ? "loading" : "idle",
    errorState: tab.browserState.error || null,
    reliableContext: tab.reliableContext || null,
    loading,
    detached: Boolean(tab.detached),
    allowDuplicate: Boolean(tab.allowDuplicate),
    tabGroupId: tab.tabGroupId || null,
    groupSortOrder: Number(tab.groupSortOrder) || 0,
    keepRunning: Boolean(tab.keepRunning),
    lifecycleState: tab.runtimeState?.state || (tab.view ? "warm" : "suspended"),
    audible: audioState.audible,
    muted: audioState.muted,
    active: tab.tabId === activeTabId,
  };
}

function browserStateForWorkspace(workspace) {
  if (!workspace) return emptyBrowserState(activeBrowserWorkspaceId);
  const tabs = Array.from(workspace.tabs.values()).map((tab) =>
    tabSummary(tab, workspace.activeTabId),
  );
  const activeTab = activeBrowserContext(workspace);
  const embeddedState = activeTab && !activeTab.detached
    ? activeTab.browserState
    : null;
  return {
    ...(embeddedState || emptyBrowserState(workspace.workspaceId)),
    workspaceId: workspace.workspaceId,
    activeTabId: workspace.activeTabId,
    tabs,
    tabGroups: tabGroupsForWorkspace(workspace.workspaceId),
    siteId: embeddedState?.siteId || null,
    activeSiteId: embeddedState?.activeSiteId || null,
    hasOpenPage: Boolean(embeddedState?.currentURL),
    title: embeddedState?.title || "",
    url: embeddedState?.currentURL || "",
    currentURL: embeddedState?.currentURL || null,
    homeURL: embeddedState?.homeURL || null,
    customerReturn: customerReturnService.snapshot(activeTab),
    split: splitMembers(workspace).length ? { ...workspace.split } : null,
  };
}

function syncActiveBrowserAliases(context = activeBrowserContext()) {
  const workspace = activeWorkspaceBrowserContext();
  const requestedContextIsActive = Boolean(
    context?.tabId &&
      workspace &&
      context.workspaceId === workspace.workspaceId &&
      workspace.activeTabId === context.tabId &&
      workspace.tabs.get(context.tabId) === context,
  );
  const activeTab = requestedContextIsActive
    ? context
    : activeBrowserContext(workspace);
  siteView = activeTab?.view || null;
  siteViewAttached = Boolean(activeTab?.attached);
  currentHomeUrl = activeTab?.currentHomeUrl || "";
  currentSiteId = activeTab?.currentSiteId || null;
  if (workspace) workspace.browserState = browserStateForWorkspace(workspace);
  browserState = workspace?.browserState || emptyBrowserState(activeBrowserWorkspaceId);
}

function normalizeUrl(rawUrl) {
  const value = String(rawUrl || "").trim();
  const withProtocol = /^[a-z][a-z\d+.-]*:/i.test(value)
    ? value
    : `https://${value}`;
  const parsed = new URL(withProtocol);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error("仅支持 HTTP 或 HTTPS 网站");
  }
  return parsed.toString();
}

function isSafeWebUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function hasExpectedHost(rawUrl, expectedHost) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === expectedHost || host.endsWith(`.${expectedHost}`);
  } catch {
    return false;
  }
}

function rememberSapNavigation(context, rawUrl) {
  if (!context || !isSapSessionUrl(rawUrl)) return;
  if (isSapSearchTarget(rawUrl)) context.lastSapNavigationUrl = String(rawUrl || "").trim();
  try {
    context.sapSessionOrigins ||= new Set();
    const origin = new URL(rawUrl).origin;
    if (!context.sapSessionOrigins.has(origin) && context.sapSessionOrigins.size >= 20) {
      context.sapSessionOrigins.delete(context.sapSessionOrigins.values().next().value);
    }
    context.sapSessionOrigins.add(origin);
  } catch {
    // Invalid URLs never enter the SAP recovery set.
  }
}

function getStateStore() {
  if (!stateStore) {
    stateStore = createStateStore(dataFilePath(), {
      defaultSites: DEFAULT_SITES,
      persistMissing: true,
    });
  }
  return stateStore;
}

function getRecordSyncStore() {
  if (!recordSyncStore) {
    recordSyncStore = new RecordSyncStore(syncDatabasePath(), {
      deviceName: os.hostname(),
      platform: process.platform,
      appVersion: app.getVersion(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
  }
  return recordSyncStore;
}

function getMediaLibraryStore() {
  if (!mediaLibraryStore) {
    const primary = getRecordSyncStore();
    mediaLibraryStore = new LibraryStore({ db: primary.open(), databasePath: primary.filePath });
  }
  return mediaLibraryStore;
}

function getConversationDraftStore() {
  if (!conversationDraftStore) {
    const primary = getRecordSyncStore();
    conversationDraftStore = new ConversationDraftStore({ db: primary.open(), databasePath: primary.filePath });
  }
  return conversationDraftStore;
}

function getInteractionStore() {
  if (!interactionStore) {
    const primary = getRecordSyncStore();
    interactionStore = new InteractionStore({ db: primary.open(), databasePath: primary.filePath, safeStorage });
  }
  return interactionStore;
}

function getEnglishLearningStore() {
  if (!englishLearningStore) {
    const primary = getRecordSyncStore();
    englishLearningStore = new EnglishLearningStore({ db: primary.open(), databasePath: primary.filePath, safeStorage });
  }
  return englishLearningStore;
}

function getEnglishWindows() {
  if (!englishWindowController) englishWindowController = createEnglishWindowController({
    BrowserWindow, screen, app, iconPath: APP_ICON,
    onClosed: ownerId => { englishReviewService?.cancelOwner(ownerId); englishImportService?.clearOwner(ownerId); },
    onCloseBlocked: ({ window, reason }) => dialog.showMessageBox(window, {
      type: "warning", title: "英语草稿尚未保存", message: reason,
      detail: "若其他窗口也在编辑同一道题，请先在练习页选择保留哪个版本，再关闭窗口。", buttons: ["返回练习"],
    }),
  });
  return englishWindowController;
}

function getEnglishImports() {
  if (!englishImportService) englishImportService = createEnglishImportService({
    dialog, shell, getStore: getEnglishLearningStore,
    ownerWindow: id => BrowserWindow.getAllWindows().find(window => !window.isDestroyed() && window.webContents.id === id),
  });
  return englishImportService;
}

function notifyEnglishChanged(value) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("english:changed", value);
  englishWindowController?.broadcast("english:changed", value);
}

function getEnglishReviewService() {
  if (!englishReviewService) englishReviewService = new EnglishReviewService({
    getExercise: englishExercise,
    generate: async (requestId, question, options) => {
      const { ai } = getCompanionAIServices();
      const cancel = () => ai.cancel(requestId);
      options.signal?.addEventListener("abort", cancel, { once: true });
      try {
        options.signal?.throwIfAborted();
        return await ai.run(requestId, "ask", {
          question, history: [], memoryFacts: [], memoryEnabled: false, memorySyncEnabled: false,
        }, options);
      } finally { options.signal?.removeEventListener("abort", cancel); }
    },
  });
  return englishReviewService;
}

function notifyMediaLibraryChanged(value = {}) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("media:changed", { id: value.id || null });
  quickTools?.publishDownloads();
}

function getMailCodeService() {
  if (!mailCodeService) {
    const { MailAccountStore } = require('./mail/store.cjs');
    const { MailCodeService } = require('./mail/service.cjs');
    mailCodeService = new MailCodeService({
      store: new MailAccountStore(getRecordSyncStore().open(), getRecordSyncStore().filePath),
      secrets: new ConnectorSecretStore({ filePath: path.join(app.getPath('userData'), 'mail-secrets.json'), safeStorage }),
      openExternal: url => shell.openExternal(url), onChanged: () => quickTools?.publishMail(),
    });
  }
  return mailCodeService;
}

function getMediaLibraryService() {
  if (!mediaLibraryService) mediaLibraryService = new MediaLibraryService({
    app, dialog, shell, getWindow: () => mainWindow, getStore: getMediaLibraryStore,
    getDownloads: () => getBrowserServices().downloads, getSession: () => getBrowserSession(),
    resolver: new VideoResolver({ getSession: () => getBrowserSession() }),
    getAI: () => getCompanionAIServices().ai, onChanged: notifyMediaLibraryChanged,
    openSource: async (url, workspaceId) => {
      if (!isSafeWebUrl(url)) throw new Error("来源链接不可用");
      return openTransientBrowserTab(["personal", "work", "research"].includes(workspaceId) ? workspaceId : "personal", url);
    },
  });
  return mediaLibraryService;
}

async function mirrorCompatibilityState(state) {
  try {
    return await getStateStore().save(state);
  } catch (error) {
    console.error("Unable to update JSON compatibility mirror:", error?.message || error);
    return state;
  }
}

async function commitPrimaryState(state, options = {}) {
  const normalized = migrateState(state, { defaultSites: DEFAULT_SITES }).state;
  getRecordSyncStore().commitState(normalized, {
    emitOutbox: options.emitOutbox !== false,
    beforeCommit: options.beforeCommit,
  });
  await mirrorCompatibilityState(normalized);
  applyNativeBackground(normalized);
  if (options.scheduleSync !== false) scheduleIncrementalGoogleSync();
  return normalized;
}

async function getState() {
  if (cachedState) return cachedState;
  if (!stateLoadPromise) {
    stateLoadPromise = getStateStore()
      .load()
      .then(async (loaded) => {
        const primary = getRecordSyncStore().initialize(loaded.state);
        const migration = migrateState(primary.state, { defaultSites: DEFAULT_SITES });
        cachedState = migration.state;
        applyNativeBackground(cachedState);
        if (migration.changed) {
          if (migration.migrated) getRecordSyncStore().backupBeforeStateMigration(CURRENT_SCHEMA_VERSION);
          getRecordSyncStore().commitState(cachedState, { emitOutbox: false });
        }
        if (!primary.migrated || migration.changed) {
          await mirrorCompatibilityState(cachedState);
        }
        if (loaded.migrated) {
          console.info(
            `State migrated safely from v${loaded.fromVersion} to v${loaded.toVersion}`,
          );
        }
        return cachedState;
      })
      .finally(() => {
        stateLoadPromise = undefined;
      });
  }
  return stateLoadPromise;
}

function persistState() {
  cachedState.updatedAt = new Date().toISOString();
  const snapshot = JSON.stringify(cachedState, null, 2);
  writeQueue = writeQueue
    .catch(() => undefined)
    .then(async () => {
      await commitPrimaryState(JSON.parse(snapshot));
    });
  return writeQueue;
}

async function commitSiteLibraryMutation(build) {
  // Drain old snapshots before deriving the candidate. Building, committing and
  // publishing the cache are synchronous, so another domain cannot slip an edit
  // between our read and write while a slow JSON mirror is being awaited.
  for (;;) {
    const pending = writeQueue;
    await pending.catch(() => undefined);
    if (pending === writeQueue) break;
  }
  const candidate = build(cachedState);
  if (candidate.changed === false) {
    candidate.committed(cachedState);
    return;
  }
  const normalized = migrateState(candidate.state, { defaultSites: DEFAULT_SITES }).state;
  getRecordSyncStore().commitState(normalized);
  cachedState = normalized;
  candidate.committed(normalized);
  const snapshot = structuredClone(cachedState);
  const mirror = writeQueue.catch(() => undefined).then(() => mirrorCompatibilityState(snapshot));
  writeQueue = mirror;
  scheduleIncrementalGoogleSync();
  await mirror;
}

async function prepareSiteLibraryRemoval(sites) {
  const ids = new Set(sites.map((site) => site.id));
  const selectedTabs = () => allRuntimeTabs().filter((tab) => ids.has(tab.currentSiteId));
  const captured = selectedTabs().map((tab) => ({
    tab, workspace: workspaceBrowserContexts.get(tab.workspaceId), view: tab.view,
    url: runtimeTabURL(tab), siteId: tab.currentSiteId,
  }));
  const deadline = Date.now() + 8000;
  const timedOut = () => new Error("关联网页没有及时响应。请先处理或关闭无响应网页后重试；本次未作更改");
  for (const { tab } of captured) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw timedOut();
    let timer;
    let protection;
    try {
      // All pages share one deadline. A renderer whose script never returns
      // must release the edit queue without authorizing any partial deletion.
      protection = await Promise.race([
        runtimeTabProtection(tab),
        new Promise((_, reject) => { timer = setTimeout(() => reject(timedOut()), remaining); }),
      ]);
    } finally { clearTimeout(timer); }
    if (Date.now() >= deadline) throw timedOut();
    if (protection.protected) {
      throw new Error(`关联网页暂不能关闭：${protection.reason}。请先保存并关闭相关网页后重试；本次未作更改`);
    }
  }
  return {
    assertCurrent() {
      const current = selectedTabs();
      if (current.length !== captured.length || captured.some(({ tab, workspace, view, url, siteId }) => {
        if (!current.includes(tab) || workspaceBrowserContexts.get(tab.workspaceId) !== workspace
          || workspace?.tabs.get(tab.tabId) !== tab || tab.view !== view || tab.currentSiteId !== siteId
          || runtimeTabURL(tab) !== url) return true;
        const contents = liveViewContents(view);
        return Boolean(contents && (tab.keepRunning || tab.detached || tab.viewOwner === "detached"
          || contents.isLoading() || !tab.formGuardReady || tab.formDirty
          || isAuthenticationUrl(contents.getURL()) || contents.isCurrentlyAudible?.()
          || downloadManager?.hasActiveDownload(contents.id)));
      })) throw new Error("检查期间关联网页已变化，本次未作更改，请先关闭相关网页后重试");
    },
    remove() {
      const touched = new Set();
      for (const { tab, workspace } of captured) {
        // Preconditions were checked immediately before the SQLite commit, with
        // no await before here. Never prompt after partially deleting a batch.
        workspace.tabs.delete(tab.tabId);
        touched.add(workspace);
      }
      for (const workspace of touched) {
        const saved = cachedState.workspaceBrowserStates?.[workspace.workspaceId];
        workspace.activeTabId = workspace.tabs.has(saved?.activeTabId) ? saved.activeTabId
          : workspace.tabs.keys().next().value || null;
      }
      // Remove the complete batch from runtime maps before closing any contents;
      // synchronous close listeners can no longer persist another removed tab.
      for (const { tab } of captured) {
        try { closeDetachedWindow(tab, "close"); destroySiteView(tab); }
        catch { console.warn("A removed site view could not finish closing"); }
      }
      for (const workspace of touched) emitWorkspaceBrowserState(workspace);
      if (captured.length) scheduleLifecycleEnforcement("sites-removed");
    },
  };
}

function getSiteLibraryEditService() {
  if (!siteLibraryEditService) siteLibraryEditService = createSiteLibraryEditService({
    defaultSites: DEFAULT_SITES, getState, getCurrentState: () => cachedState,
    commitLatest: commitSiteLibraryMutation, prepareRemoval: prepareSiteLibraryRemoval,
    updateRuntimeSite(previous, site) {
      if (previous.workspaceId !== site.workspaceId || previous.url === site.url) return;
      const context = workspaceBrowserContexts.get(previous.workspaceId);
      for (const tab of context?.tabs.values() || []) {
        if (tab.currentSiteId !== site.id) continue;
        tab.currentHomeUrl = site.url;
        compactBrowserState({ homeURL: site.url }, tab);
      }
      if (context) emitWorkspaceBrowserState(context);
    },
    updateLegacyTombstones: async ({ deletedIds, restoredIds }) => {
      if (deletedIds.length) await appendGoogleTombstones("sites", deletedIds);
      if (restoredIds.length) {
        const restored = new Set(restoredIds);
        await mutateGoogleTombstones((items) => items.filter((item) => item.module !== "sites" || !restored.has(item.id)));
      }
    },
  });
  return siteLibraryEditService;
}

function scheduleUserScriptMetricsPersist() {
  userScriptMetricsDirty = true;
  if (userScriptMetricsFlushTimer) return;
  userScriptMetricsFlushTimer = setTimeout(() => {
    userScriptMetricsFlushTimer = undefined;
    if (!userScriptMetricsDirty) return;
    userScriptMetricsDirty = false;
    void persistState().catch((error) => {
      userScriptMetricsDirty = true;
      console.error("Unable to persist batched user-script metrics:", error?.message || error);
    });
  }, 2_000);
  userScriptMetricsFlushTimer.unref?.();
}

async function commitStateCandidate(candidate, options = {}) {
  const snapshot = JSON.parse(JSON.stringify({
    ...(candidate && typeof candidate === "object" ? candidate : {}),
    updatedAt: new Date().toISOString(),
  }));
  let saved;
  writeQueue = writeQueue
    .catch(() => undefined)
    .then(async () => {
      saved = await commitPrimaryState(snapshot, options);
      return saved;
    });
  await writeQueue;
  cachedState = saved;
  return saved;
}

function browserOwnerWindow(context) {
  if (context?.detachedWindow && !context.detachedWindow.isDestroyed()) {
    return context.detachedWindow;
  }
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
}

function findRuntimeTabByWebContents(targetContents) {
  if (!targetContents) return null;
  for (const workspace of workspaceBrowserContexts.values()) {
    for (const tab of workspace.tabs.values()) {
      if (tab.view?.webContents === targetContents) return { workspace, tab };
    }
  }
  return null;
}

function getBrowserExtensionManager() {
  if (!browserExtensionManager) {
    browserExtensionManager = new BrowserExtensionManager({
      rootDirectory: path.join(app.getPath("userData"), "browser-extensions"),
      allowedProfileIds: BROWSER_EXTENSION_PROFILES.map((profile) => profile.id),
    });
  }
  return browserExtensionManager;
}

function createBrowserExtensionCompatibilityLayer(profileId, targetSession) {
  require("./browser/extension-storage-events.cjs").installExtensionStorageEvents(targetSession);
  const layer = new ElectronChromeExtensions({
    license: "GPL-3.0",
    session: targetSession,
    async createTab(details = {}) {
      const rawUrl = Array.isArray(details.url) ? details.url[0] : details.url;
      if (!isSafeWebUrl(rawUrl)) throw new Error("扩展只能在栖页中创建 HTTP 或 HTTPS 标签");
      const state = await getState();
      const workspaceId = activeBrowserWorkspaceId || state.activeWorkspaceId;
      const snapshot = getWorkspaceBrowserState(state, workspaceId, { defaultSites: DEFAULT_SITES });
      const workspace = ensureWorkspaceBrowserContext(workspaceId, snapshot);
      const tab = await createRuntimeBrowserTab(workspace, {
        url: rawUrl,
        homeURL: rawUrl,
        browserProfileId: profileId,
        allowDuplicate: true,
        activate: details.active !== false,
      });
      await ensureRuntimeTabView(tab, { url: rawUrl, forceURL: true });
      if (details.active !== false && workspaceId === activeBrowserWorkspaceId) {
        await selectBrowserTab({ tabId: tab.tabId, bounds: siteViewBounds });
      }
      return [tab.view.webContents, browserOwnerWindow(tab)];
    },
    selectTab(targetContents) {
      if (browserExtensionTabSelectionNotifications.has(targetContents)) return;
      const found = findRuntimeTabByWebContents(targetContents);
      if (found) void selectBrowserTab({ tabId: found.tab.tabId, bounds: siteViewBounds });
    },
    removeTab(targetContents) {
      if (browserExtensionTabRemovalNotifications.has(targetContents)) return;
      const found = findRuntimeTabByWebContents(targetContents);
      if (found) void closeBrowserTab({ tabId: found.tab.tabId, userInitiated: false });
    },
    assignTabDetails(details, targetContents) {
      const found = findRuntimeTabByWebContents(targetContents);
      if (!found) return;
      details.active = found.workspace.activeTabId === found.tab.tabId;
      details.discarded = !found.tab.view;
      details.groupId = -1;
    },
    async requestPermissions(extension, permissions = {}) {
      const requested = [
        ...(Array.isArray(permissions.permissions) ? permissions.permissions : []),
        ...(Array.isArray(permissions.origins) ? permissions.origins : []),
      ];
      const owner = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
      const options = {
        type: "warning",
        title: "扩展申请新权限",
        message: `${extension?.name || "这个扩展"} 申请新的页面权限`,
        detail: requested.length ? requested.slice(0, 30).join("\n") : "扩展没有提供可显示的权限明细。",
        buttons: ["允许", "拒绝"],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      };
      const result = owner
        ? await dialog.showMessageBox(owner, options)
        : await dialog.showMessageBox(options);
      return result.response === 0;
    },
  });
  layer.on("browser-action-popup-created", attachExtensionDevTools);
  layer.on("browser-action-popup-created", popup => attachExtensionPopupSizing(popup, bounds => screen.getDisplayMatching(bounds).workArea));
  installExtensionPopoutWindows(layer, {
    BrowserWindow,
    getWorkArea: bounds => screen.getDisplayMatching(bounds).workArea,
    getParent: () => mainWindow,
    attachDevTools: attachExtensionDevTools,
  });
  return layer;
}

function ensureBrowserExtensionSession(profileId, targetSession) {
  const manager = getBrowserExtensionManager();
  const existing = ElectronChromeExtensions.fromSession(targetSession);
  const layer = existing || createBrowserExtensionCompatibilityLayer(profileId, targetSession);
  return manager.attachSession(profileId, targetSession, layer);
}

function browserExtensionProfile(profileId) {
  const id = String(profileId || DEFAULT_BROWSER_PROFILE_ID);
  const profile = BROWSER_EXTENSION_PROFILES.find((item) => item.id === id);
  if (!profile) throw new Error("当前浏览身份不支持扩展");
  return profile;
}

function browserExtensionProfileForPartition(partition) {
  const value = String(partition || "");
  const profile = BROWSER_EXTENSION_PROFILES.find((item) => item.partition === value);
  if (!profile) throw new Error("当前浏览身份不支持扩展");
  return profile;
}

async function browserExtensionActionApi(partition) {
  const profile = browserExtensionProfileForPartition(partition);
  const targetSession = getBrowserSession(profile.id);
  await targetSession.readyPromise;
  const layer = ElectronChromeExtensions.fromSession(targetSession);
  const api = layer?.api?.browserAction;
  if (!api) throw new Error("扩展工具栏尚未初始化");
  return { api, profile, layer };
}

async function browserExtensionSnapshot(profileId) {
  const profile = browserExtensionProfile(profileId);
  const targetSession = getBrowserSession(profile.id);
  await targetSession.readyPromise;
  return {
    profiles: BROWSER_EXTENSION_PROFILES,
    profile: { ...profile },
    ...(await getBrowserExtensionManager().snapshot(profile.id)),
  };
}

async function importBrowserExtension(profileId) {
  const profile = browserExtensionProfile(profileId);
  const targetSession = getBrowserSession(profile.id);
  await targetSession.readyPromise;
  const chromeExtensionsPath = path.join(
    process.env.LOCALAPPDATA || app.getPath("home"),
    "Google", "Chrome", "User Data", "Default", "Extensions",
  );
  const result = await dialog.showOpenDialog(mainWindow, {
    title: `为“${profile.name}”导入解压的 Chrome 扩展`,
    defaultPath: fs.existsSync(chromeExtensionsPath) ? chromeExtensionsPath : app.getPath("home"),
    properties: ["openDirectory"],
    buttonLabel: "检查此扩展",
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true, ...(await browserExtensionSnapshot(profile.id)) };
  const review = await getBrowserExtensionManager().inspect(result.filePaths[0]);
  const permissionText = review.permissions.length
    ? review.permissions.slice(0, 40).join("\n")
    : "该清单未声明额外权限。";
  const sensitiveWarning = profile.sensitive
    ? "\n\n这是 SAP 敏感身份；启用后扩展可能读取该身份可访问的网页数据。"
    : "";
  const confirmation = await dialog.showMessageBox(mainWindow, {
    type: "warning",
    title: "确认导入浏览器扩展",
    message: `${review.name} ${review.version}`,
    detail: `将安装到“${profile.name}”浏览身份。加载成功不代表所有 Chrome API 都兼容。\n\n声明的权限：\n${permissionText}${sensitiveWarning}`,
    buttons: ["导入并启用", "取消"],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  if (confirmation.response !== 0) return { canceled: true, ...(await browserExtensionSnapshot(profile.id)) };
  const snapshot = await getBrowserExtensionManager().importDirectory(profile.id, review.sourceRealPath);
  emitBrowserNotice(`${review.name} 已导入“${profile.name}”身份；建议重新载入相关网页`, "info");
  return { canceled: false, profiles: BROWSER_EXTENSION_PROFILES, profile: { ...profile }, ...snapshot };
}

function emitBrowserNotice(message, tone = "info") {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("browser:notice", {
    message: String(message || "").slice(0, 240),
    tone: tone === "error" ? "error" : "info",
  });
}

async function addCurrentPageToSites(context, expectedUrl) {
  if (!context?.view || context.view.webContents.isDestroyed()) throw new Error("原网页已关闭，请重新打开后保存");
  const url = context.view.webContents.getURL();
  if (expectedUrl && url !== expectedUrl) throw new Error("网页地址已变化，请重新右键保存");
  if (!isSafeWebUrl(url)) throw new Error("当前页面不是可保存的网站");
  const title = String(context.view.webContents.getTitle() || new URL(url).hostname)
    .trim()
    .slice(0, 80);
  const result = await getSiteLibraryEditService().handle(mainWindow.webContents.id, "add", {
    name: title || new URL(url).hostname,
    url,
    workspaceId: context.workspaceId,
    browserProfileId: context.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
    pinned: false,
  });
  mainWindow.webContents.send("sites:changed", { sites: cachedState.sites });
  emitBrowserNotice(result.existed ? "当前页面已在我的站点中" : "已添加到我的站点");
  return result;
}

async function openCustomerShortcut(input, source = null) {
  const origin = source ? customerReturnService.capture(source)
    : input?.sourceToken ? customerReturnService.resolve(input.sourceToken) : null;
  const target = requireCustomerShortcut(await getState(), input);
  return openCustomerTarget(target, origin, true);
}

async function openCustomerTarget(target, origin, remember = false) {
  const workspaceId = origin?.tab.workspaceId || cachedState.activeWorkspaceId;
  const profileId = target.browserProfileId || DEFAULT_BROWSER_PROFILE_ID;
  const workspace = workspaceBrowserContexts.get(workspaceId);
  // A tab's home URL may still point at customer A after navigating to customer B.
  // Reuse only its current URL; never mistake the old home URL for the requested record.
  const existing = [...(workspace?.tabs.values() || [])].find(tab =>
    runtimeTabURL(tab) === target.url && tab.browserProfileId === profileId);
  let snapshot = existing
    ? await selectBrowserTab({ tabId: existing.tabId })
    : await openTransientBrowserTab(workspaceId, target.url, {
      title: target.name, browserProfileId: profileId, allowDuplicate: true,
    });
  if (snapshot.workspaceId !== activeBrowserWorkspaceId) snapshot = await selectBrowserTab({ tabId: snapshot.activeTabId });
  const targetTab = findRuntimeTab(snapshot.activeTabId)?.tab;
  customerReturnService.link(targetTab, origin);
  snapshot = emitWorkspaceBrowserState(workspaceBrowserContexts.get(snapshot.workspaceId));
  if (targetTab) sendDetachedTabState(targetTab);
  const result = { state: cachedState, browserState: snapshot };
  if (remember) getInteractionStore().updateCustomer(target, { opened: true });
  mainWindow?.webContents.send("customer-shortcuts:opened", result);
  return result;
}

let customerContextService;
const customerDirectoryLoads = new Map();
const customerSecretClipboard = createCustomerSecretClipboard(clipboard);
const customerPageLease = createCustomerPageLease();
async function resolveCustomerPage(source, options = {}) {
  const base = parseCustomerBaseUrl(DEFAULT_CUSTOMER_BASE_URL);
  const state = await getState();
  const isCustomerOrigin = url => { try { return new URL(url).origin === base.origin; } catch { return false; } };
  const openTabs = [...(workspaceBrowserContexts.get(source.workspaceId)?.tabs.values() || [])].filter(tab => isCustomerOrigin(runtimeTabURL(tab)));
  const saved = state.sites.find(site => site.workspaceId === source.workspaceId && isCustomerOrigin(site.url));
  const browserProfileId = options.browserProfileId || openTabs.find(tab => tab.browserProfileId === saved?.browserProfileId)?.browserProfileId || openTabs[0]?.browserProfileId || saved?.browserProfileId || DEFAULT_BROWSER_PROFILE_ID;
  const key = `${source.workspaceId}:${browserProfileId}`;
  const locate = () => [...(workspaceBrowserContexts.get(source.workspaceId)?.tabs.values() || [])]
    .filter(tab => isCustomerOrigin(runtimeTabURL(tab)) && tab.browserProfileId === browserProfileId)
    .sort((a, b) => Number(Boolean(b.view && !b.view.webContents.isDestroyed())) - Number(Boolean(a.view && !a.view.webContents.isDestroyed()))
      || Date.parse(b.lastActiveAt || 0) - Date.parse(a.lastActiveAt || 0))[0];
  const metadata = { baseUrl: base.url, browserProfileId };
  if (!locate() && !options.connect) return { ...metadata, status: 'not-open', items: [], message: '已识别公司。连接 Customer 后自动查找，沿用栖页中该系统的登录。' };
  if (!customerDirectoryLoads.has(key)) {
    const loading = (async () => {
      let target = locate();
      if (!target) {
        await openTransientBrowserTab(source.workspaceId, base.url, { title: 'Customer 客户资料', browserProfileId, background: true });
        target = locate();
      }
      if (target) {
        ensureRuntimeTabView(target);
        const view = target.view;
        // ensureRuntimeTabView schedules session preparation before loadURL starts.
        // isLoadingMainFrame can still be false here; await that actual navigation.
        if (target.pendingNavigation) await boundedCustomerWork(target.pendingNavigation, 6000);
        if (target.view !== view || !view || view.webContents.isDestroyed()) throw new Error('Customer 页面已变化');
      }
      return target;
    })();
    customerDirectoryLoads.set(key, loading);
    void loading.finally(() => { if (customerDirectoryLoads.get(key) === loading) customerDirectoryLoads.delete(key); }).catch(() => {});
  }
  try {
    const target = await boundedCustomerWork(customerDirectoryLoads.get(key), 6500);
    const contents = target?.view?.webContents;
    if (!contents || contents.isDestroyed()) throw new Error('Customer 尚未就绪');
    if (contents.isLoadingMainFrame()) await new Promise(resolve => {
      const done = () => { clearTimeout(timer); contents.removeListener('did-stop-loading', done); contents.removeListener('destroyed', done); resolve(); };
      const timer = setTimeout(done, 4000);
      contents.once('did-stop-loading', done); contents.once('destroyed', done);
    });
    if (target.view?.webContents !== contents || contents.isDestroyed() || !isCustomerOrigin(contents.getURL())) {
      return { ...metadata, status: 'stale-page', items: [], message: 'Customer 页面已变化，请重新识别。' };
    }
    return { ...metadata, contents, tab: target };
  } catch {
    return { ...metadata, status: 'offline', items: [], message: '无法连接 Customer，请确认 127.0.0.1:4174 已启动，然后重试。' };
  }
}
async function withCustomerPage(source, options, operation) {
  const { contents, tab, ...metadata } = await resolveCustomerPage(source, options);
  if (!contents) return metadata;
  // A background fetch is not a page load. Keep its view alive until the
  // bounded operation finishes, including concurrent directory/secret reads.
  return customerPageLease.run(tab, () => operation(contents, metadata));
}
function getCustomerContextService() {
  if (customerContextService) return customerContextService;
  customerContextService = createCustomerContextService({
    activeTab: () => activeBrowserContext(), findTab: id => findRuntimeTab(id)?.tab, currentUrl: runtimeTabURL,
    directory: (source, query, options = {}) => withCustomerPage(source, options, async (contents, metadata) =>
      ({ ...metadata, ...(await searchCustomerDirectory(contents, { baseUrl: metadata.baseUrl, query, timeoutMs: 4000 })) })),
    listCredentials: (source, value, target) => withCustomerPage(source, { browserProfileId: value.browserProfileId }, contents =>
      listCustomerCredentials(contents, { baseUrl: value.baseUrl, customerId: target.id })),
    readSecret: (source, value, target, operation) => withCustomerPage(source, { browserProfileId: value.browserProfileId }, contents =>
      readCustomerCredentialSecret(contents, { baseUrl: value.baseUrl, customerId: target.id, ...operation })),
    copySecret: secret => customerSecretClipboard.copy(secret),
    invalidate: payload => mainWindow?.webContents.send('customer-context:invalidate', payload),
    openTarget: async (source, value, item) => {
      const origin = customerReturnService.capture(source);
      const url = item ? customerDeepLink(value.baseUrl, item.id) : parseCustomerBaseUrl(value.baseUrl)?.url;
      if (!url) throw new Error('Customer 入口不可用，请重新识别');
      return openCustomerTarget({ url, name: item?.name || 'Customer 客户资料', browserProfileId: value.browserProfileId }, origin);
    },
  });
  return customerContextService;
}

function requestCustomerShortcuts(input = {}, context) {
  mainWindow?.show();
  mainWindow?.focus();
  mainWindow?.webContents.send("customer-shortcuts:show", {
    query: String(input.query || "").slice(0, 120), name: String(input.name || "").slice(0, 80),
    workspaceId: context?.workspaceId || cachedState?.activeWorkspaceId || "work", add: input.add === true,
    sourceToken: customerReturnService.issue(context),
  });
}

async function currentTranslationSettings() {
  const state = await getState();
  return normalizeTranslationSettings(state.uiSettings?.translation);
}

async function saveTranslationSettings(settings) {
  const state = await getState();
  const result = updateUiSettingsInState(state, {
    translation: normalizeTranslationSettings(settings),
  }, { defaultSites: DEFAULT_SITES });
  cachedState = result.state;
  await persistState();
  const enabled = result.uiSettings.translation.selectionButtonEnabled !== false;
  if (selectionActionService) {
    for (const workspace of workspaceBrowserContexts.values()) {
      for (const context of workspace.tabs.values()) {
        if (context.view && !context.view.webContents.isDestroyed()) {
          void selectionActionService.installTrigger(context.view.webContents, enabled);
        }
      }
    }
  }
  return result.uiSettings.translation;
}

async function setTranslationSiteRule(rawUrl, patch = {}) {
  const settings = await currentTranslationSettings();
  const parsed = new URL(String(rawUrl || ""));
  const hostnamePattern = parsed.hostname.toLowerCase();
  const current = settings.siteRules.find((rule) => rule.hostnamePattern === hostnamePattern) || {
    hostnamePattern,
    mode: "manual",
    privacyAllowed: false,
  };
  settings.siteRules = [
    ...settings.siteRules.filter((rule) => rule.hostnamePattern !== hostnamePattern),
    { ...current, ...patch, hostnamePattern },
  ];
  await saveTranslationSettings(settings);
  return settings.siteRules.find((rule) => rule.hostnamePattern === hostnamePattern);
}

async function confirmSensitiveTranslation(rawUrl) {
  if (!isSensitiveTranslationUrl(rawUrl)) return true;
  let hostname = "";
  try {
    hostname = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return false;
  }
  const settings = await currentTranslationSettings();
  const rule = siteRuleForUrl(settings, rawUrl);
  if (rule?.privacyAllowed || translationSessionAllowedHosts.has(hostname)) return true;
  const result = await dialog.showMessageBox(browserOwnerWindow(activeBrowserContext()), {
    type: "warning",
    title: "确认发送页面文字",
    message: "本次操作会将页面中的可见文字发送到当前 DeepSeek 或兼容 AI 服务。",
    detail: `${hostname}\n整页翻译不读取密码、Cookie、输入框值、隐藏表单和授权信息；划词翻译与查询只使用你主动选择的文字。`,
    buttons: ["取消", "仅本次允许", "始终允许此网站"],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  if (result.response === 1) {
    translationSessionAllowedHosts.add(hostname);
    return true;
  }
  if (result.response === 2) {
    await setTranslationSiteRule(rawUrl, { privacyAllowed: true });
    return true;
  }
  return false;
}

function getTranslationServices() {
  if (translationService && selectionActionService && pageTranslationController) {
    return { registry: translationProviderRegistry, service: translationService, selection: selectionActionService, page: pageTranslationController };
  }
  translationProviderRegistry = new TranslationProviderRegistry();
  translationProviderRegistry.register(new OpenAICompatibleTranslationProvider({
    fetchFn: (...args) => net.fetch(...args),
  }));
  translationService = new TranslationService({
    registry: translationProviderRegistry,
    secretStore: getConnectorSecretStore(),
    getSettings: currentTranslationSettings,
    saveSettings: saveTranslationSettings,
  });
  selectionActionService = new SelectionActionService({
    translationService,
    onNotice: emitBrowserNotice,
    openExternal: (url) => shell.openExternal(url),
    confirmSensitive: confirmSensitiveTranslation,
  });
  pageTranslationController = new PageTranslationController({
    translationService,
    extractor: new PageTextExtractor(),
    renderer: new PageTranslationRenderer(),
    getSettings: currentTranslationSettings,
    confirmSensitive: confirmSensitiveTranslation,
    onNotice: emitBrowserNotice,
  });
  return { registry: translationProviderRegistry, service: translationService, selection: selectionActionService, page: pageTranslationController };
}

async function handleTranslationInternalAction(details, context, contents) {
  let action = "";
  try {
    action = new URL(details.url).hostname;
  } catch {
    return false;
  }
  const translation = getTranslationServices();
  if (action === "translation-selection-button") return translation.selection.translateCurrentSelection(contents, context);
  if (action === "translation-retry") return translation.selection.retry(contents, context);
  if (action === "selection-insight-retry") return translation.selection.retryInsight(contents, context);
  if (action === "translation-open-external") return translation.selection.openInTranslationWebsite(contents);
  if (action === "translation-close") return translation.selection.clear(contents);
  if (action === "translation-dynamic") return translation.page.translateDynamic(context);
  return false;
}

async function updateTranslationLanguage(key, value) {
  const settings = await currentTranslationSettings();
  settings[key] = value;
  await saveTranslationSettings(settings);
}

async function showTranslationPageMenu(context = activeBrowserContext()) {
  const contents = context?.view?.webContents;
  if (!contents || contents.isDestroyed()) return false;
  const translation = getTranslationServices();
  const [status, settings] = await Promise.all([
    translation.service.status(),
    currentTranslationSettings(),
  ]);
  const pageState = translation.page.state(context);
  const currentRule = siteRuleForUrl(settings, contents.getURL());
  const languages = [
    ["auto", "自动检测"], ["zh-CN", "简体中文"], ["en", "英语"],
    ["ja", "日语"], ["ko", "韩语"], ["de", "德语"], ["fr", "法语"], ["es", "西班牙语"],
  ];
  const template = [
    {
      label: status.configured ? "翻译本页" : "翻译本页（Provider 未配置）",
      enabled: status.configured,
      click: () => void translation.page.translate(context, { mode: settings.defaultMode, explicit: true }),
    },
    { type: "separator" },
    {
      label: "双语对照",
      type: "radio",
      checked: pageState.mode === "bilingual" || (!pageState.active && settings.defaultMode === "bilingual"),
      enabled: status.configured,
      click: () => void translation.page.setMode(context, "bilingual"),
    },
    {
      label: "仅显示译文",
      type: "radio",
      checked: pageState.mode === "translated" || (!pageState.active && settings.defaultMode === "translated"),
      enabled: status.configured,
      click: () => void translation.page.setMode(context, "translated"),
    },
    { label: "恢复原文", enabled: pageState.active, click: () => void translation.page.restore(context) },
    { type: "separator" },
    {
      label: `源语言：${languages.find(([id]) => id === settings.sourceLanguage)?.[1] || settings.sourceLanguage}`,
      submenu: languages.map(([id, label]) => ({
        label,
        type: "radio",
        checked: settings.sourceLanguage === id,
        click: () => void updateTranslationLanguage("sourceLanguage", id),
      })),
    },
    {
      label: `目标语言：${languages.find(([id]) => id === settings.targetLanguage)?.[1] || settings.targetLanguage}`,
      submenu: languages.filter(([id]) => id !== "auto").map(([id, label]) => ({
        label,
        type: "radio",
        checked: settings.targetLanguage === id,
        click: () => void updateTranslationLanguage("targetLanguage", id),
      })),
    },
    {
      label: `翻译 Provider：${status.configured ? status.providerName : "未配置"}`,
      click: () => mainWindow?.webContents.send("translation:open-settings"),
    },
    { type: "separator" },
    {
      label: "总是翻译此网站",
      type: "checkbox",
      checked: currentRule?.mode === "always",
      enabled: status.configured,
      click: (item) => void setTranslationSiteRule(contents.getURL(), { mode: item.checked ? "always" : "manual" }),
    },
    {
      label: "不翻译此网站",
      type: "checkbox",
      checked: currentRule?.mode === "never",
      click: (item) => void setTranslationSiteRule(contents.getURL(), { mode: item.checked ? "never" : "manual" }),
    },
  ];
  Menu.buildFromTemplate(template).popup({ window: browserOwnerWindow(context) });
  return true;
}

async function maybeAutoTranslate(context) {
  if (!context?.view || context.view.webContents.isDestroyed()) return;
  const settings = await currentTranslationSettings();
  const url = context.view.webContents.getURL();
  const rule = siteRuleForUrl(settings, url);
  if (rule?.mode !== "always") return;
  if (isSensitiveTranslationUrl(url) && !rule.privacyAllowed) return;
  const status = await getTranslationServices().service.status();
  if (!status.configured) return;
  await getTranslationServices().page.translate(context, { mode: settings.defaultMode, explicit: false });
}

function runtimeTabForWebContentsId(webContentsId) {
  for (const tab of allRuntimeTabs()) {
    if (tab.view?.webContents.id === Number(webContentsId)) return tab;
  }
  return null;
}

function getPageResourceService() {
  if (pageResourceService) return pageResourceService;
  pageResourceService = new PageResourceService({
    onChanged: (snapshot) => {
      const tab = runtimeTabForWebContentsId(snapshot.webContentsId);
      if (tab && tab === activeBrowserContext()) {
        mainWindow?.webContents.send("resources:changed", snapshot);
      }
    },
  });
  return pageResourceService;
}

async function inspectCurrentPageResources(seed = []) {
  const context = activeBrowserContext();
  if (!context?.view || context.view.webContents.isDestroyed()) throw new Error("当前没有可扫描的网页");
  const result = await getPageResourceService().inspect(context.view.webContents, seed);
  mainWindow?.webContents.send("assistants:open-panel");
  return result;
}

function getBrowserServices() {
  if (managedPopupService && webContextMenuService && browserMediaCapabilityService && downloadManager) {
    return {
      downloads: downloadManager,
      externalProtocol: externalProtocolService,
      managedPopups: managedPopupService,
      contextMenus: webContextMenuService,
      media: browserMediaCapabilityService,
      windowPolicy: windowOpenPolicyService,
    };
  }
  externalProtocolService = new ExternalProtocolService({ shell, dialog });
  downloadManager = new DownloadManager({
    app,
    dialog,
    getOwnerWindow: () => browserOwnerWindow(activeBrowserContext()),
    getStore: getMediaLibraryStore,
    getWorkspace: () => activeBrowserContext()?.workspaceId || "personal",
    onChanged: notifyMediaLibraryChanged,
    onStatus: ({ status, filename }) => {
      if (status === "completed") emitBrowserNotice(`下载完成：${filename}`);
      if (status === "failed") emitBrowserNotice(`下载失败：${filename}`, "error");
    },
  });
  windowOpenPolicyService = new WindowOpenPolicyService({
    getPolicies: () => cachedState?.uiSettings?.sitePopupPolicies || [],
  });
  managedPopupService = new ManagedPopupService({
    BrowserWindow,
    icon: APP_ICON,
    Menu,
    policyService: windowOpenPolicyService,
    externalProtocolService,
    browserPartitionForProfile,
    openTab: (url, options = {}) => {
      const context = options.context || activeBrowserContext();
      if (!context) throw new Error("当前没有可接收新页签的空间");
      return openTransientBrowserTab(context.workspaceId, url, {
        background: options.background === true,
        browserProfileId: context.browserProfileId,
        referrer: options.referrer,
      });
    },
    openExternal: async (url) => {
      if (isSafeWebUrl(url)) await shell.openExternal(url);
    },
    askToOpen: async (details, context, ownerWindow) => {
      const result = await dialog.showMessageBox(ownerWindow || browserOwnerWindow(context), {
        type: "question",
        title: "网页请求打开新窗口",
        message: "是否在栖页新页签中打开？",
        detail: new URL(details.url).hostname,
        buttons: ["阻止", "在新页签打开"],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      if (result.response === 1) {
        await openTransientBrowserTab(context.workspaceId, details.url, {
          browserProfileId: context.browserProfileId,
          referrer: details.referrer?.url || context.view?.webContents?.getURL?.(),
        });
      }
    },
    onBlocked: (decision) => {
      emitBrowserNotice(
        decision.reason === "suspected-ad-popup"
          ? "已阻止疑似广告弹窗"
          : "已按浏览安全策略阻止新窗口",
        "error",
      );
    },
    handleInternalAction: handleTranslationInternalAction,
  });
  webContextMenuService = new WebContextMenuService({
    Menu,
    clipboard,
    actions: {
      openTab: (url, options = {}) => {
        const context = options.context || activeBrowserContext();
        return context
          ? openTransientBrowserTab(context.workspaceId, url, {
              background: options.background === true,
            })
          : null;
      },
      navigateCurrent: (url, context) => browserActionForContext(context, "navigate", url),
      openExternal: (url) => isSafeWebUrl(url) ? shell.openExternal(url) : null,
      browserAction: (action, context) => browserActionForContext(context, action),
      translateSelection: (input) => getTranslationServices().selection.translate(input),
      querySelection: (input) => getTranslationServices().selection.query(input),
      togglePictureInPicture: ({ webContents, x, y }) =>
        browserMediaCapabilityService.togglePictureInPicture(webContents, { x, y }),
      toggleVideoFullscreen: ({ webContents, x, y }) =>
        browserMediaCapabilityService.toggleVideoFullscreen(webContents, { x, y }),
      translatePage: ({ context }) => showTranslationPageMenu(context),
      addCurrentPage: ({ context, pageUrl }) => addCurrentPageToSites(context, pageUrl)
        .catch(() => emitBrowserNotice("添加站点失败，网页可能已关闭或地址变化，请重新右键保存", "error")),
      customerMenu: ({ text, context }) => buildCustomerMenu(cachedState, text, {
        open: item => openCustomerShortcut({ id: item.id, expectedUrl: item.url }, context)
          .catch(() => emitBrowserNotice("客户入口无法打开，请在客户入口管理中核对链接后重试", "error")),
        manage: query => requestCustomerShortcuts({ query }, context),
        add: name => requestCustomerShortcuts({ add: true, name }, context),
      }, getInteractionStore().preferences()),
      openPageActions: () => mainWindow?.webContents.send("assistants:open-panel"),
      inspectResource: (resource) => void inspectCurrentPageResources([{
        url: resource?.url,
        sourceElement: resource?.mediaType || "a",
        declaredDownload: true,
      }]).catch((error) => emitBrowserNotice(error?.message || "资源扫描失败", "error")),
    },
  });
  browserMediaCapabilityService = new BrowserMediaCapabilityService({
    onNotice: emitBrowserNotice,
  });
  return {
    downloads: downloadManager,
    externalProtocol: externalProtocolService,
    managedPopups: managedPopupService,
    contextMenus: webContextMenuService,
    media: browserMediaCapabilityService,
    windowPolicy: windowOpenPolicyService,
  };
}

function getConnectorServices() {
  if (connectorConnectionService && zohoConnectorService) {
    return {
      registry: connectorRegistry,
      connections: connectorConnectionService,
      zoho: zohoConnectorService,
    };
  }
  connectorRegistry = new ConnectorRegistry();
  const secretStore = getConnectorSecretStore();
  const cache = new ConnectorCache({
    filePath: connectorCachePath(),
    defaultTtlMs: 5 * 60 * 1000,
  });
  const executionService = new ConnectorExecutionService({
    maxRetries: 1,
    onExecution: async (execution) => {
      const state = await getState();
      const result = appendConnectorExecutionInState(state, execution, {
        defaultSites: DEFAULT_SITES,
      });
      cachedState = result.state;
      await persistState();
    },
  });
  zohoConnectorService = new ZohoConnectorService({
    getState,
    saveConnection: async (connection) => {
      const state = await getState();
      const result = upsertConnectorConnectionInState(state, connection, {
        defaultSites: DEFAULT_SITES,
      });
      cachedState = result.state;
      await persistState();
      return result.connection;
    },
    secretStore,
    cache,
    executionService,
    oauthConfigPath: zohoOAuthConfigPath(),
    openExternal: (url) => shell.openExternal(url),
    fetchFn: (...args) => net.fetch(...args),
  });
  connectorConnectionService = new ConnectorConnectionService({
    registry: connectorRegistry,
  });
  connectorConnectionService.register("zoho-desk", zohoConnectorService);
  return {
    registry: connectorRegistry,
    connections: connectorConnectionService,
    zoho: zohoConnectorService,
  };
}

function getGoogleDriveSyncService() {
  if (!googleDriveSyncService) {
    googleDriveSyncService = new GoogleDriveSyncService({
      configPath: googleOAuthConfigPath(),
      bundledConfigPath: app.isPackaged
        ? path.join(process.resourcesPath, "google-oauth-client.json")
        : path.join(__dirname, "..", "build-config", "google-oauth-client.json"),
      tokenPath: googleTokenPath(),
      configSecretPath: googleClientSecretPath(),
      redactConfigAfterImport: true,
      openExternal: (url) => shell.openExternal(url),
      // Use Chromium's network stack so OAuth and Drive follow the same
      // Windows proxy configuration as the user's browser.
      fetchFn: (...args) => net.fetch(...args),
      safeStorage,
      logger: {
        warn: (message) => console.warn("Google sync:", String(message || "")),
      },
    });
  }
  return googleDriveSyncService;
}

function getIncrementalSyncEngine() {
  if (!incrementalSyncEngine) {
    incrementalSyncEngine = new IncrementalSyncEngine({
      store: getRecordSyncStore(),
      appVersion: app.getVersion(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      applyLocal: (apply) => applyQueuedSyncMutation(apply),
    });
  }
  return incrementalSyncEngine;
}

function incrementalSyncRuntime() {
  try {
    return getRecordSyncStore().runtimeSummary();
  } catch (error) {
    return {
      databaseHealthy: false,
      status: "failed",
      pendingUploadCount: 0,
      pendingApplyCount: 0,
      conflictCount: 0,
      lastErrorCode: String(error?.code || "LOCAL_DATABASE_ERROR"),
    };
  }
}

async function loadGoogleSyncMeta() {
  if (googleSyncMeta) return googleSyncMeta;
  try {
    const parsed = JSON.parse(await fsp.readFile(googleSyncMetaPath(), "utf8"));
    googleSyncMeta = {
      lastSyncAt:
        typeof parsed?.lastSyncAt === "string" ? parsed.lastSyncAt : null,
      lastDirection:
        typeof parsed?.lastDirection === "string" ? parsed.lastDirection : null,
      lastMessage:
        typeof parsed?.lastMessage === "string"
          ? parsed.lastMessage.slice(0, 300)
          : null,
      lastRestoreAt: typeof parsed?.lastRestoreAt === "string" ? parsed.lastRestoreAt : null,
      lastSyncRevision: typeof parsed?.lastSyncRevision === "string" ? parsed.lastSyncRevision : null,
      remoteRevision: typeof parsed?.remoteRevision === "string" ? parsed.remoteRevision : null,
      localRevision: typeof parsed?.localRevision === "string" ? parsed.localRevision : null,
      deviceId: typeof parsed?.deviceId === "string" ? parsed.deviceId : randomUUID(),
      deviceName: typeof parsed?.deviceName === "string" ? parsed.deviceName : os.hostname(),
      tombstones: Array.isArray(parsed?.tombstones) ? parsed.tombstones.slice(0, 5000) : [],
      conflict: parsed?.conflict && typeof parsed.conflict === "object" ? parsed.conflict : null,
      lastErrorCode: typeof parsed?.lastErrorCode === "string" ? parsed.lastErrorCode : null,
      lastErrorMessage: typeof parsed?.lastErrorMessage === "string" ? parsed.lastErrorMessage.slice(0, 500) : null,
      errorStatus: typeof parsed?.errorStatus === "string" ? parsed.errorStatus : null,
    };
  } catch (error) {
    if (error?.code !== "ENOENT") {
      console.warn("Google sync metadata could not be read");
    }
    googleSyncMeta = {
      lastSyncAt: null,
      lastDirection: null,
      lastMessage: null,
      lastRestoreAt: null,
      lastSyncRevision: null,
      remoteRevision: null,
      localRevision: null,
      deviceId: randomUUID(),
      deviceName: os.hostname(),
      tombstones: [],
      conflict: null,
      lastErrorCode: null,
      lastErrorMessage: null,
      errorStatus: null,
    };
  }
  return googleSyncMeta;
}

async function saveGoogleSyncMeta(patch) {
  const current = await loadGoogleSyncMeta();
  googleSyncMeta = { ...current, ...patch };
  await atomicWriteJson(googleSyncMetaPath(), googleSyncMeta);
  return googleSyncMeta;
}

function googleSyncUiStatus(serviceStatus, meta = {}) {
  const incremental = incrementalSyncRuntime();
  const statusError = serviceStatus?.error;
  const configured = Boolean(serviceStatus?.configured);
  const identity = serviceStatus?.identity || {
    status: serviceStatus?.signedIn ? "signedIn" : "signedOut",
    email: serviceStatus?.email || null,
  };
  const drive = serviceStatus?.drive || {
    status: !configured ? "notConfigured" : serviceStatus?.signedIn ? "ready" : "authorizationRequired",
    grantedScopes: [],
    requiredScopes: [],
  };
  const driveStatus = meta.conflict || incremental.conflictCount > 0
    ? "conflict"
    : incremental.status === "syncing"
      ? "syncing"
      : meta.errorStatus || (statusError ? "error" : drive.status);
  const sanitizedError = meta.lastErrorMessage || statusError?.message || drive.sanitizedErrorMessage || "";
  const grantedScopeList = Array.isArray(drive.grantedScopes) ? drive.grantedScopes : [];
  const publicGrantedScopes = {
    identity: ["openid", "email", "profile"].every((scope) => grantedScopeList.includes(scope)),
    driveAppData: grantedScopeList.includes("https://www.googleapis.com/auth/drive.appdata"),
  };
  const health = deriveDataHealthStatus({
    configured,
    signedIn: identity.status === "signedIn",
    driveStatus,
    errorCode: meta.lastErrorCode || statusError?.code || drive.lastErrorCode || null,
    online: net.isOnline(),
    incremental,
  });
  return {
    configured,
    identity: { ...identity, status: identity.status || "signedOut" },
    drive: {
      status: driveStatus,
      grantedScopes: publicGrantedScopes,
      requiredScopesSatisfied: publicGrantedScopes.identity && publicGrantedScopes.driveAppData,
      lastSyncAt: meta.lastSyncAt || null,
      lastRestoreAt: meta.lastRestoreAt || null,
      remoteRevision: meta.remoteRevision || null,
      localRevision: meta.localRevision || null,
      lastErrorCode: meta.lastErrorCode || statusError?.code || drive.lastErrorCode || null,
      sanitizedErrorMessage: sanitizedError,
      pendingUploadCount: incremental.pendingUploadCount,
      pendingApplyCount: incremental.pendingApplyCount,
      conflictCount: incremental.conflictCount,
      databaseHealthy: incremental.databaseHealthy,
      deviceId: incremental.deviceId || null,
    },
    signedIn: identity.status === "signedIn",
    email: identity.email || null,
    lastSyncAt: meta.lastSyncAt || null,
    lastRestoreAt: meta.lastRestoreAt || null,
    remoteRevision: meta.remoteRevision || null,
    localRevision: meta.localRevision || null,
    deviceName: meta.deviceName || os.hostname(),
    oauthConfigPath: googleOAuthConfigPath(),
    conflict: meta.conflict || null,
    lastDirection: meta.lastDirection || null,
    status: driveStatus,
    error: sanitizedError,
    errorCode: meta.lastErrorCode || statusError?.code || drive.lastErrorCode || null,
    incremental,
    ...health,
  };
}

function driveStatusForError(code) {
  return {
    GOOGLE_CLIENT_CONFIG_MISSING: "notConfigured",
    GOOGLE_CONFIG_NOT_FOUND: "notConfigured",
    DRIVE_SCOPE_MISSING: "authorizationRequired",
    GOOGLE_NOT_SIGNED_IN: "authorizationRequired",
    GOOGLE_AUTH_EXPIRED: "tokenExpired",
    GOOGLE_TOKEN_REFRESH_FAILED: "tokenExpired",
    GOOGLE_PERMISSION_DENIED: "permissionDenied",
    DRIVE_API_DISABLED: "apiDisabled",
    GOOGLE_TEST_USER_REQUIRED: "testUserRequired",
    GOOGLE_NETWORK_ERROR: "networkError",
    GOOGLE_REQUEST_TIMEOUT: "networkError",
    GOOGLE_NETWORK_FAILED: "networkError",
    GOOGLE_RATE_LIMITED: "error",
    GOOGLE_SYNC_CONFLICT: "conflict",
  }[String(code || "")] || "error";
}

async function rememberGoogleFailure(error) {
  const friendly = friendlyGoogleSyncError(error);
  const meta = await saveGoogleSyncMeta({
    lastErrorCode: friendly.code,
    lastErrorMessage: friendly.message,
    errorStatus: driveStatusForError(friendly.code),
  });
  return googleSyncUiStatus(await getGoogleDriveSyncService().status(), meta);
}

async function clearGoogleFailure(patch = {}) {
  return saveGoogleSyncMeta({
    lastErrorCode: null,
    lastErrorMessage: null,
    errorStatus: null,
    ...patch,
  });
}

function mutateGoogleTombstones(change) {
  const pending = googleTombstoneQueue.catch(() => undefined).then(async () => {
    await loadGoogleSyncMeta();
    return saveGoogleSyncMeta({ tombstones: change(googleSyncMeta.tombstones || []) });
  });
  googleTombstoneQueue = pending.catch(() => undefined);
  return pending;
}

async function appendGoogleTombstones(moduleName, ids) {
  const now = new Date().toISOString();
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const additions = (Array.isArray(ids) ? ids : [ids])
    .map((id) => String(id || "").trim())
    .filter(Boolean)
    .map((id) => ({ id, module: String(moduleName || "unknown").slice(0, 80), deletedAt: now }));
  await mutateGoogleTombstones((items) => {
    const keyed = new Map();
    for (const item of [...items, ...additions]) {
      if (Date.parse(item.deletedAt || "") < cutoff) continue;
      keyed.set(`${item.module}:${item.id}`, item);
    }
    return Array.from(keyed.values()).slice(-5000);
  });
}

function friendlyGoogleSyncError(error) {
  const wrapped = new Error(String(error?.message || "Google 同步失败"));
  wrapped.code = String(error?.code || "GOOGLE_SYNC_FAILED");
  return wrapped;
}

async function googleSyncStatus() {
  const [serviceStatus, meta] = await Promise.all([
    getGoogleDriveSyncService().status(),
    loadGoogleSyncMeta(),
  ]);
  return googleSyncUiStatus(serviceStatus, meta);
}

function compactStatusTime(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return "尚无记录";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

async function showDataStatusMenu() {
  const status = await googleSyncStatus();
  const runtime = status.incremental || {};
  const syncLabels = {
    notConfigured: "Google Drive 未配置",
    idle: "同步正常",
    syncing: "正在同步",
    offline: "离线，等待同步",
    authRequired: "需要重新授权",
    conflict: "存在记录冲突",
    failed: "同步失败",
  };
  const title = status.topTone === "error" ? "数据需要处理" : status.topTone === "neutral" ? "本地数据正常" : "数据正常";
  const template = [
    { label: title, enabled: false },
    { type: "separator" },
    { label: `本地数据库：${status.dataHealth === "healthy" ? "正常" : "失败"}`, enabled: false },
    { label: `最后本地保存：${compactStatusTime(runtime.lastLocalSaveAt)}`, enabled: false },
    { type: "separator" },
    { label: `Google Drive：${syncLabels[status.syncRuntime] || "状态未知"}`, enabled: false },
    { label: `账号：${status.email || "未连接"}`, enabled: false },
    { label: `最后成功：${compactStatusTime(runtime.lastSuccessfulSyncAt || status.lastSyncAt)}`, enabled: false },
    { label: `待上传 ${runtime.pendingUploadCount || 0} · 待应用 ${runtime.pendingApplyCount || 0} · 冲突 ${runtime.conflictCount || 0}`, enabled: false },
    { type: "separator" },
    {
      label: "立即同步",
      enabled: status.signedIn && ["idle", "offline", "failed"].includes(status.syncRuntime),
      click: () => {
        void syncGoogleNow().then((result) => {
          mainWindow?.webContents.send("data-status:updated", result);
        });
      },
    },
    {
      label: "查看同步冲突",
      enabled: (runtime.conflictCount || 0) > 0,
      click: () => mainWindow?.webContents.send("data-status:action", "conflicts"),
    },
    {
      label: "打开同步设置",
      click: () => mainWindow?.webContents.send("data-status:action", "settings"),
    },
  ];
  if (status.error) {
    template.push({
      label: "查看错误详情",
      click: () => void dialog.showMessageBox(mainWindow, {
        type: "error",
        title: "数据与同步状态",
        message: status.errorCode || "同步失败",
        detail: String(status.error).slice(0, 800),
      }),
    });
  }
  Menu.buildFromTemplate(template).popup({ window: mainWindow });
  return status;
}

function runGoogleSyncOperation(task) {
  const operation = googleSyncQueue.catch(() => undefined).then(task);
  googleSyncQueue = operation.catch(() => undefined);
  return operation;
}

async function backupStateBeforeGoogleRestore(state) {
  await atomicWriteJson(googleSyncBackupPath(), state);
}

async function signInGoogle() {
  return runGoogleSyncOperation(async () => {
    try {
      const service = getGoogleDriveSyncService();
      const before = await service.status();
      const serviceStatus = await service.signIn({
        expectedEmail: before.identity?.email || before.email || "",
        confirmAccountSwitch: async ({ expectedEmail, authorizedEmail }) => {
          const result = await dialog.showMessageBox(mainWindow, {
            type: "question",
            buttons: ["切换同步账号", "取消"],
            defaultId: 1,
            cancelId: 1,
            title: "确认 Google 同步账号",
            message: "当前授权账号与已登录账号不同，是否切换同步账号？",
            detail: `当前账号：${expectedEmail}\n授权账号：${authorizedEmail}`,
          });
          return result.response === 0;
        },
      });
      await service.healthCheck();
      const meta = await clearGoogleFailure({ conflict: null });
      getRecordSyncStore().setRuntimeState({ status: "idle" });
      scheduleIncrementalGoogleSync(1_500);
      return googleSyncUiStatus(serviceStatus, meta);
    } catch (error) {
      return rememberGoogleFailure(error);
    }
  });
}

async function importGoogleOAuthClient() {
  const selected = await dialog.showOpenDialog(mainWindow, {
    title: "选择 Google Desktop OAuth 客户端 JSON",
    buttonLabel: "安全导入",
    properties: ["openFile"],
    filters: [
      { name: "Google OAuth JSON", extensions: ["json"] },
    ],
  });
  if (selected.canceled || !selected.filePaths?.[0]) {
    return { ...(await googleSyncStatus()), cancelled: true };
  }

  return runGoogleSyncOperation(async () => {
    try {
      const sourcePath = selected.filePaths[0];
      const stats = await fsp.stat(sourcePath);
      if (!stats.isFile() || stats.size > 1024 * 1024) {
        throw Object.assign(new Error("OAuth 配置必须是小于 1 MB 的 JSON 文件"), {
          code: "GOOGLE_CONFIG_TOO_LARGE",
        });
      }
      let value;
      try {
        value = JSON.parse(await fsp.readFile(sourcePath, "utf8"));
      } catch (error) {
        throw Object.assign(new Error("所选 Google OAuth 配置不是有效 JSON"), {
          code: "GOOGLE_CONFIG_INVALID_JSON",
          cause: error,
        });
      }
      const serviceStatus = await getGoogleDriveSyncService().importClientConfig(value);
      const meta = await clearGoogleFailure({ conflict: null });
      getRecordSyncStore().setRuntimeState({ status: "notConfigured", accountId: null });
      return { ...googleSyncUiStatus(serviceStatus, meta), cancelled: false };
    } catch (error) {
      return { ...(await rememberGoogleFailure(error)), cancelled: false };
    }
  });
}

async function signOutGoogle() {
  return runGoogleSyncOperation(async () => {
    try {
      const serviceStatus = await getGoogleDriveSyncService().signOut();
      const meta = await clearGoogleFailure({ conflict: null });
      getRecordSyncStore().setRuntimeState({ status: "notConfigured", accountId: null });
      return googleSyncUiStatus(serviceStatus, meta);
    } catch (error) {
      return rememberGoogleFailure(error);
    }
  });
}

async function testGoogleDriveConnection() {
  return runGoogleSyncOperation(async () => {
    try {
      const service = getGoogleDriveSyncService();
      const health = await service.healthCheck({ writeTest: true });
      const meta = await clearGoogleFailure({ conflict: null });
      return { ...googleSyncUiStatus(await service.status(), meta), health };
    } catch (error) {
      return rememberGoogleFailure(error);
    }
  });
}

async function applyQueuedSyncMutation(apply, options = {}) {
  if (options.backup !== false && cachedState) {
    await backupStateBeforeGoogleRestore(cachedState);
  }
  // Wait until the queue is stable rather than append behind a slow JSON mirror:
  // local edits queued during that wait must commit before the remote merge.
  for (;;) {
    const pending = writeQueue;
    await pending;
    if (pending === writeQueue) break;
  }
  const result = apply();
  if (result?.state) {
    const migration = migrateState(result.state, { defaultSites: DEFAULT_SITES });
    cachedState = migration.state;
    if (migration.changed) getRecordSyncStore().commitState(cachedState, { emitOutbox: false });
    result.state = cachedState;
    // Publish the merged cache synchronously before yielding. New UI writes now
    // start from that merged state, never from the pre-download snapshot.
    mainWindow?.webContents.send("state:changed", cachedState);
    const snapshot = structuredClone(cachedState);
    writeQueue = writeQueue.then(() => mirrorCompatibilityState(snapshot));
    await writeQueue;
  }
  return result;
}

async function applyIncrementalSyncResult(result, options = {}) {
  if (!result?.state) return cachedState || getState();
  await applyQueuedSyncMutation(() => ({ state: getRecordSyncStore().readState() }), { backup: false, ...options });
  await activateWorkspaceBrowserContext(cachedState.activeWorkspaceId, { preserveVisibility: true, restore: false });
  if (taskReminderScheduler) await taskReminderScheduler.reschedule();
  return cachedState;
}

async function syncGoogleNow(options = {}) {
  return runGoogleSyncOperation(async () => {
    try {
      const service = getGoogleDriveSyncService();
      const currentStatus = await service.status();
      if (!currentStatus.signedIn) {
        throw Object.assign(new Error("请先连接 Google 账号"), {
          code: "GOOGLE_NOT_SIGNED_IN",
        });
      }
      if (currentStatus.drive?.status !== "ready") {
        throw Object.assign(new Error("需要重新授权 Drive 数据同步"), {
          code: currentStatus.drive?.lastErrorCode || "DRIVE_SCOPE_MISSING",
        });
      }
      await getState();
      const result = await getIncrementalSyncEngine().sync(service, {
        fullScan: options.fullScan === true,
      });
      const state = await applyIncrementalSyncResult(result);
      const now = new Date().toISOString();
      const runtime = getRecordSyncStore().runtimeSummary();
      const message = result.conflictCount
        ? `同步完成，发现 ${result.conflictCount} 条需要处理的记录冲突`
        : result.uploadedCount || result.appliedCount
          ? `增量同步完成：上传 ${result.uploadedCount} 条，应用 ${result.appliedCount} 条`
          : "本机与 Google Drive 数据已经一致";
      const meta = await clearGoogleFailure({
        lastSyncAt: now,
        lastDirection: result.uploadedCount && result.appliedCount
          ? "bidirectional"
          : result.uploadedCount ? "upload" : result.appliedCount ? "download" : "noop",
        lastMessage: message,
        lastSyncRevision: String(runtime.localRevision),
        localRevision: String(runtime.localRevision),
        remoteRevision: String(runtime.lastDownloadedRevision),
        conflict: result.conflictCount ? {
          detectedAt: now,
          count: result.conflictCount,
          message: "部分记录在不同设备被同时修改，需要逐条处理。",
        } : null,
      });
      return {
        ...googleSyncUiStatus(await service.status(), meta),
        state,
        syncResult: {
          action: options.automatic ? "background-sync" : "incremental-sync",
          direction: meta.lastDirection,
          reason: options.fullScan ? "manual-full-scan" : "changes-feed",
          message,
          uploadedCount: result.uploadedCount,
          appliedCount: result.appliedCount,
          conflictCount: result.conflictCount,
        },
      };
    } catch (error) {
      return rememberGoogleFailure(error);
    }
  });
}

async function restoreGoogleCloudData() {
  const result = await syncGoogleNow({ fullScan: true });
  if (result?.syncResult && !result.error) {
    const now = new Date().toISOString();
    const meta = await clearGoogleFailure({
      lastRestoreAt: now,
      lastMessage: "已扫描全部栖页增量记录并完成安全恢复",
    });
    return {
      ...result,
      ...googleSyncUiStatus(await getGoogleDriveSyncService().status(), meta),
      syncResult: {
        ...result.syncResult,
        action: "incremental-restore",
        reason: "manual-full-scan",
        message: "已扫描全部栖页增量记录并完成安全恢复",
      },
    };
  }
  return result;
}

async function resolveGoogleSyncConflict(strategy) {
  const request = strategy && typeof strategy === "object" ? strategy : { strategy: String(strategy || "details") };
  const requested = String(request.strategy || "details");
  const service = getGoogleDriveSyncService();
  if (["details", "cancel"].includes(requested)) {
    const meta = await loadGoogleSyncMeta();
    const conflicts = getRecordSyncStore().listConflicts();
    return {
      ...googleSyncUiStatus(await service.status(), meta),
      conflicts,
      diff: { records: conflicts },
    };
  }
  return runGoogleSyncOperation(async () => {
    await getState();
    const resolved = await applyQueuedSyncMutation(() => getRecordSyncStore().resolveConflict(request));
    const state = await applyIncrementalSyncResult(resolved);
    const count = resolved.conflicts.length;
    const message = `已解决 1 条记录冲突，${resolved.queuedCount} 条变更待上传${count ? `；仍有 ${count} 条待处理` : ""}`;
    const meta = await clearGoogleFailure({
      conflict: count ? { count, detectedAt: new Date().toISOString(), message: "请继续逐条核对记录差异。" } : null,
      lastMessage: message,
    });
    scheduleIncrementalGoogleSync(1_000);
    const result = { ...googleSyncUiStatus(await service.status(), meta), state, conflicts: resolved.conflicts,
      resolvedId: resolved.resolvedId, queuedCount: resolved.queuedCount, message };
    mainWindow?.webContents.send("data-status:updated", result);
    return result;
  });
}

async function runAutomaticIncrementalSync() {
  if (isQuitting || !net.isOnline()) return;
  try {
    const status = await getGoogleDriveSyncService().status();
    if (!status.signedIn || status.drive?.status !== "ready") return;
    const result = await syncGoogleNow({ automatic: true });
    mainWindow?.webContents.send("data-status:updated", result);
  } catch (error) {
    console.warn("Background Google incremental sync skipped:", error?.message || error);
  }
}

function scheduleIncrementalGoogleSync(delayMs = 20_000) {
  if (isQuitting || !app.isReady()) return;
  if (incrementalSyncDebounceTimer) clearTimeout(incrementalSyncDebounceTimer);
  incrementalSyncDebounceTimer = setTimeout(() => {
    incrementalSyncDebounceTimer = undefined;
    void runAutomaticIncrementalSync();
  }, Math.max(1_000, Number(delayMs) || 20_000));
  incrementalSyncDebounceTimer.unref?.();
}

function startIncrementalGoogleSyncSchedule() {
  if (incrementalSyncTimer) return;
  scheduleIncrementalGoogleSync(12_000);
  incrementalSyncTimer = setInterval(() => {
    void runAutomaticIncrementalSync();
  }, 4 * 60 * 1000);
  incrementalSyncTimer.unref?.();
  powerMonitor.on("resume", () => scheduleIncrementalGoogleSync(3_000));
}

function bookmarkId(url) {
  return createHash("sha1").update(url).digest("hex").slice(0, 20);
}

function chromeUserDataPath() {
  const localAppData = process.env.LOCALAPPDATA;
  return localAppData
    ? path.join(localAppData, "Google", "Chrome", "User Data")
    : "";
}

async function readChromeProfileNames(userDataPath) {
  try {
    const localState = JSON.parse(
      await fsp.readFile(path.join(userDataPath, "Local State"), "utf8"),
    );
    return localState?.profile?.info_cache || {};
  } catch {
    return {};
  }
}

function collectBookmarkUrls(node, output) {
  if (!node || typeof node !== "object") return;
  if (typeof node.url === "string" && isSafeWebUrl(node.url)) {
    output.add(normalizeUrl(node.url));
    return;
  }
  if (!Array.isArray(node.children)) return;
  for (const child of node.children) collectBookmarkUrls(child, output);
}

async function readChromeBookmarkStores(root, profileId) {
  const stores = [];
  for (const store of CHROME_BOOKMARK_STORES) {
    const filePath = path.join(root, profileId, store.fileName);
    try {
      const parsed = JSON.parse(await fsp.readFile(filePath, "utf8"));
      if (!parsed?.roots || typeof parsed.roots !== "object") continue;
      stores.push({ ...store, parsed });
    } catch {
      // A Chrome profile may use only one of the local/account bookmark stores.
    }
  }
  return stores;
}

async function listChromeProfiles() {
  const root = chromeUserDataPath();
  if (!root || !fs.existsSync(root)) return [];
  const [entries, names] = await Promise.all([
    fsp.readdir(root, { withFileTypes: true }),
    readChromeProfileNames(root),
  ]);
  const profiles = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name !== "Default" && !/^Profile \d+$/.test(entry.name)) continue;
    const stores = await readChromeBookmarkStores(root, entry.name);
    const hasEncryptedAccountStore = fs.existsSync(
      path.join(root, entry.name, "EncryptedAccountBookmarks"),
    );
    if (!stores.length && !hasEncryptedAccountStore) continue;
    const allUrls = new Set();
    const counts = {};
    for (const store of stores) {
      const storeUrls = new Set();
      for (const node of Object.values(store.parsed.roots || {})) {
        collectBookmarkUrls(node, storeUrls);
        collectBookmarkUrls(node, allUrls);
      }
      counts[store.key] = storeUrls.size;
    }
    profiles.push({
      id: entry.name,
      name: names[entry.name]?.name || (entry.name === "Default" ? "默认配置" : entry.name),
      bookmarkCount: allUrls.size,
      localBookmarkCount: counts.local || 0,
      accountBookmarkCount: counts.account || 0,
      sources: stores.map((store) => store.key),
      encryptedOnly:
        hasEncryptedAccountStore && !(counts.account || 0) && !allUrls.size,
    });
  }
  return profiles.sort((a, b) => a.id.localeCompare(b.id, "zh-CN"));
}

function chromeTimeToIso(value) {
  const micros = Number(value);
  if (!Number.isFinite(micros) || micros <= 0) return null;
  const unixMilliseconds = micros / 1000 - 11644473600000;
  const date = new Date(unixMilliseconds);
  return Number.isNaN(date.valueOf()) ? null : date.toISOString();
}

function flattenChromeBookmarks(node, folders, output, profileName) {
  if (!node || typeof node !== "object") return;
  if (typeof node.url === "string" && isSafeWebUrl(node.url)) {
    const normalized = normalizeUrl(node.url);
    output.push({
      id: bookmarkId(normalized),
      name: String(node.name || new URL(normalized).hostname),
      url: normalized,
      folder: folders.filter(Boolean).join(" / ") || "未分类",
      addedAt: chromeTimeToIso(node.date_added),
      sourceProfile: profileName,
    });
    return;
  }
  if (!Array.isArray(node.children)) return;
  const nextFolders = node.name ? [...folders, String(node.name)] : folders;
  for (const child of node.children) {
    flattenChromeBookmarks(child, nextFolders, output, profileName);
  }
}

async function importChromeBookmarks(profileId) {
  const profiles = await listChromeProfiles();
  const profile = profiles.find((item) => item.id === profileId);
  if (!profile) throw new Error("找不到这个 Chrome 配置，可能已被移动或删除");
  if (!profile.bookmarkCount) {
    throw new Error("这个 Chrome 配置当前没有可导入的本机或 Google 账号书签");
  }
  const stores = await readChromeBookmarkStores(chromeUserDataPath(), profile.id);
  const rootLabels = {
    bookmark_bar: "书签栏",
    other: "其他书签",
    synced: "移动设备书签",
  };
  const importedByUrl = new Map();
  for (const store of stores) {
    const storeItems = [];
    for (const [rootName, rootNode] of Object.entries(store.parsed.roots || {})) {
      flattenChromeBookmarks(
        rootNode,
        [store.label, rootLabels[rootName] || rootNode?.name || "Chrome"],
        storeItems,
        profile.name,
      );
    }
    for (const item of storeItems) importedByUrl.set(item.url, item);
  }
  const imported = Array.from(importedByUrl.values());
  const state = await getState();
  const merged = new Map(state.bookmarks.map((item) => [item.url, item]));
  let added = 0;
  for (const item of imported) {
    if (!merged.has(item.url)) added += 1;
    merged.set(item.url, { ...merged.get(item.url), ...item });
  }
  state.bookmarks = Array.from(merged.values()).sort((a, b) => {
    const folderOrder = a.folder.localeCompare(b.folder, "zh-CN");
    return folderOrder || a.name.localeCompare(b.name, "zh-CN");
  });
  state.importMeta = {
    profileId: profile.id,
    profileName: profile.name,
    scanned: imported.length,
    added,
    total: state.bookmarks.length,
    localScanned: profile.localBookmarkCount,
    accountScanned: profile.accountBookmarkCount,
    importedAt: new Date().toISOString(),
  };
  await persistState();
  return { state, stats: state.importMeta };
}

async function clearImportedChromeBookmarks() {
  const state = await getState();
  state.bookmarks = [];
  state.importMeta = null;
  await persistState();
  return { state };
}

function compactBrowserState(patch = {}, context = activeBrowserContext()) {
  if (!context) {
    browserState = emptyBrowserState(activeBrowserWorkspaceId);
    mainWindow?.webContents.send("browser:state", browserState);
    return browserState;
  }
  const contents = liveViewContents(context.view);
  const navigation = contents?.navigationHistory;
  const liveURL = contents?.getURL() || "";
  const currentURL = isSafeWebUrl(patch.url)
    ? patch.url
    : isSafeWebUrl(liveURL)
      ? liveURL
      : context.browserState.currentURL;
  const activeSiteId = context.currentSiteId || null;
  const loadState = patch.loading === true && !context.browserState.loading
    ? { loadStartedAt: Date.now(), loadPhase: "connecting", navigationStopped: false }
    : patch.loading === false ? { loadPhase: "" } : {};
  context.browserState = {
    ...context.browserState,
    ...loadState,
    ...patch,
    tabId: context.tabId,
    workspaceId: context.workspaceId,
    siteId: activeSiteId,
    activeSiteId,
    hasOpenPage: Boolean(currentURL),
    url: currentURL || "",
    currentURL: currentURL || null,
    homeURL: context.currentHomeUrl || currentURL || null,
    canGoBack: Boolean(navigation?.canGoBack()),
    canGoForward: Boolean(navigation?.canGoForward()),
    zoomFactor:
      contents?.getZoomFactor() || context.browserState.zoomFactor || 1,
    securityState: securityStateForUrl(currentURL),
  };
  const workspace = workspaceBrowserContexts.get(context.workspaceId);
  if (workspace) workspace.browserState = browserStateForWorkspace(workspace);
  if (context.workspaceId === activeBrowserWorkspaceId) {
    syncActiveBrowserAliases(activeBrowserContext(workspace));
    mainWindow?.webContents.send("browser:state", workspace.browserState);
  }
  sendDetachedTabState(context);
  return context.browserState;
}

function runtimeTabURL(tab) {
  const liveURL = liveViewContents(tab.view)?.getURL() || "";
  return (isSafeWebUrl(liveURL) && liveURL) || tab.browserState.currentURL || "";
}

function reconcileRuntimeDuplicateTabs(workspace) {
  if (!workspace || workspace.tabs.size < 2) return [];
  const activeTab = activeBrowserContext(workspace);
  const ordered = [
    ...(activeTab ? [activeTab] : []),
    ...Array.from(workspace.tabs.values()).filter((tab) => tab !== activeTab),
  ];
  const seen = new Set();
  const marked = [];
  for (const tab of ordered) {
    if (tab.allowDuplicate) continue;
    const url = runtimeTabURL(tab);
    if (!isSafeWebUrl(url)) continue;
    const key = tab.currentSiteId ? `site:${tab.currentSiteId}` : `url:${url}`;
    if (!seen.has(key)) {
      seen.add(key);
      continue;
    }
    tab.allowDuplicate = true;
    marked.push(tab.tabId);
  }
  return marked;
}

function persistWorkspaceBrowserContext(context, patch = {}) {
  if (!context || !cachedState) return;
  const observedURL = isSafeWebUrl(patch.currentURL)
    ? patch.currentURL
    : isSafeWebUrl(context.view?.webContents.getURL())
      ? context.view.webContents.getURL()
      : context.browserState.currentURL;
  if (observedURL) {
    context.browserState.currentURL = observedURL;
    context.browserState.url = observedURL;
  }
  const workspace = workspaceBrowserContexts.get(context.workspaceId);
  if (!workspace) return;
  const markedDuplicateTabs = reconcileRuntimeDuplicateTabs(workspace);
  const now = new Date().toISOString();
  const tabs = Array.from(workspace.tabs.values())
    .map((tab) => {
      const liveURL =
        tab.view && !tab.view.webContents.isDestroyed()
          ? tab.view.webContents.getURL()
          : "";
      const observedTabUrl =
        (isSafeWebUrl(liveURL) && liveURL) || tab.browserState.currentURL;
      const url = durableBrowserUrl(observedTabUrl);
      if (!isSafeWebUrl(url)) return null;
      const storedSite = cachedState.sites.find(
        (site) =>
          site.id === tab.currentSiteId && site.workspaceId === tab.workspaceId,
      );
      return {
        tabId: tab.tabId,
        siteId: storedSite?.id || null,
        browserProfileId: tab.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
        title:
          (tab.view && !tab.view.webContents.isDestroyed()
            ? tab.view.webContents.getTitle()
            : "") || tab.browserState.title || storedSite?.name || "",
        url,
        normalizedUrl: normalizeUrl(url),
        homeURL:
          (isSafeWebUrl(tab.currentHomeUrl) && tab.currentHomeUrl) ||
          storedSite?.url ||
          url,
        favicon: tab.favicon || null,
        createdAt: tab.createdAt || now,
        lastActiveAt: tab.lastActiveAt || now,
        loadingState: tab.browserState.loading ? "loading" : "idle",
        errorState: tab.browserState.error || null,
        reliableContext: tab.reliableContext || null,
        keepRunning: tab.keepRunning === true,
        tabGroupId: tab.tabGroupId || null,
        groupSortOrder: Number(tab.groupSortOrder) || 0,
        ...(tab.allowDuplicate ? { allowDuplicate: true } : {}),
        updatedAt: now,
      };
    })
    .filter(Boolean);
  let result;
  try {
    result = setWorkspaceBrowserTabsInState(
      cachedState,
      context.workspaceId,
      {
        activeTabId: workspace.activeTabId,
        tabs,
      },
      { defaultSites: DEFAULT_SITES },
    );
  } catch (error) {
    console.error("Unable to normalize workspace tabs:", error?.message || error);
    return;
  }
  cachedState = result.state;
  if (markedDuplicateTabs.length) emitWorkspaceBrowserState(workspace);
  void persistState().catch((error) => {
    console.error("Unable to persist workspace browser state:", error?.message || error);
  });
}

function sanitizeBounds(value, contentBounds = null) {
  const x = Math.max(0, Math.round(Number(value?.x) || 0));
  const y = Math.max(0, Math.round(Number(value?.y) || 0));
  const width = Math.max(
    120,
    Math.min(Math.round(Number(value?.width) || 120), contentBounds ? contentBounds.width - x : Infinity),
  );
  const height = Math.max(
    120,
    Math.min(Math.round(Number(value?.height) || 120), contentBounds ? contentBounds.height - y : Infinity),
  );
  return { x, y, width, height };
}

function hideMainBrowserViews() {
  endSidebarResize();
  for (const tab of allRuntimeTabs()) if (tab.viewOwner === "main") detachSiteView(tab);
}

function clearBrowserSplit(workspace, keepTab = activeBrowserContext(workspace)) {
  const members = splitMembers(workspace);
  if (!workspace?.split) return;
  workspace.split = null;
  for (const tab of members) if (tab !== keepTab && tab.viewOwner === "main") detachSiteView(tab);
  if (keepTab?.viewOwner === "main") applySiteViewBounds(siteViewBounds, keepTab);
}

function removeTabFromBrowserSplit(tab) {
  const workspace = workspaceBrowserContexts.get(tab?.workspaceId);
  const members = splitMembers(workspace);
  if (!members.includes(tab)) return;
  const survivor = members.find(member => member !== tab);
  workspace.split = null;
  // Retain the other page in place, including its form and navigation state.
  if (workspace.activeTabId === tab.tabId && survivor) workspace.activeTabId = survivor.tabId;
  if (survivor?.viewOwner === "main") applySiteViewBounds(siteViewBounds, survivor);
}

function startBrowserSplit(leftId, rightId) {
  const left = findRuntimeTab(leftId), right = findRuntimeTab(rightId);
  if (!left || !right || left.tab === right.tab || left.workspace !== right.workspace ||
      left.workspace.workspaceId !== activeBrowserWorkspaceId) throw new Error("请选择当前空间中两个不同的网页标签");
  if (left.tab.detached || right.tab.detached) throw new Error("请先将独立窗口合回，再并排查看");
  const workspace = left.workspace;
  clearBrowserSplit(workspace);
  workspace.split = { leftTabId: left.tab.tabId, rightTabId: right.tab.tabId, ratio: 0.5 };
  workspace.activeTabId = right.tab.tabId;
  for (const tab of [left.tab, right.tab]) {
    if (tab.htmlFullscreenActive) leaveHtmlFullscreen(tab);
    ensureRuntimeTabView(tab);
    attachSiteView(tab);
  }
  workspace.activeTabId = right.tab.tabId;
  liveViewContents(right.tab.view)?.focus();
  getBrowserExtensionManager().selectTab(right.tab.browserProfileId, right.tab.view.webContents);
  applySiteViewBounds(siteViewBounds);
  persistWorkspaceBrowserWorkspace(workspace);
  return emitWorkspaceBrowserState(workspace);
}

function browserSplitAction(input = {}) {
  const workspace = activeWorkspaceBrowserContext();
  const active = activeBrowserContext(workspace);
  if (!workspace || !active) throw new Error("请先打开网页");
  if (input.action === "start") return startBrowserSplit(input.leftTabId, input.rightTabId);
  if (input.action === "customer") {
    const source = customerReturnService.sourceForReturn(active);
    return startBrowserSplit(source.tabId, active.tabId);
  }
  const members = splitMembers(workspace);
  if (input.action === "choose") {
    const candidates = Array.from(workspace.tabs.values()).filter(tab => tab !== active && !tab.detached);
    if (!candidates.length) throw new Error("请再打开一个网页，然后选择分屏");
    const sourceId = active.tabId;
    Menu.buildFromTemplate(candidates.map(tab => ({
      label: String(tab.browserState.title || "未命名网页").replace(/&/g, "&&").slice(0, 100),
      click: () => {
        try { startBrowserSplit(sourceId, tab.tabId); }
        catch (error) { emitBrowserNotice(error.message); }
      },
    }))).popup({ window: mainWindow });
    return emitWorkspaceBrowserState(workspace);
  }
  if (!members.length) throw new Error("当前没有分屏网页");
  if (input.action === "exit") {
    clearBrowserSplit(workspace);
  } else if (input.action === "swap") {
    [workspace.split.leftTabId, workspace.split.rightTabId] = [workspace.split.rightTabId, workspace.split.leftTabId];
  } else if (input.action === "resize") {
    if (typeof input.ratio !== "number" || !Number.isFinite(input.ratio)) throw new Error("分屏比例无效");
    workspace.split.ratio = splitRatio(input.ratio);
  } else if (input.action === "focus") {
    const tab = members.find(member => member.tabId === input.tabId);
    if (!tab) throw new Error("该网页不在当前分屏中");
    workspace.activeTabId = tab.tabId;
    tab.lastActiveAt = new Date().toISOString();
    getBrowserExtensionManager().selectTab(tab.browserProfileId, tab.view.webContents);
    liveViewContents(tab.view)?.focus();
  } else throw new Error("不支持的分屏操作");
  applySiteViewBounds(siteViewBounds);
  return emitWorkspaceBrowserState(workspace);
}

function applySiteViewBounds(value, context = activeBrowserContext()) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const ownerBounds = mainWindow.getContentBounds();
  // Windows can report a zero client area before the minimize event. Never
  // persist that temporary clipping as the renderer's desired layout.
  if (mainWindow.isMinimized() || ownerBounds.width < 120 || ownerBounds.height < 120) return;
  const requested = value || siteViewBounds;
  if (![requested.x, requested.y, requested.width, requested.height].every(Number.isFinite) ||
      requested.width <= 0 || requested.height <= 0) return;
  siteViewBounds = sanitizeBounds(value || siteViewBounds);
  const splitTabs = typeof activeWorkspaceBrowserContext === "function" ? splitMembers(activeWorkspaceBrowserContext()) : [];
  if (splitTabs.length && splitTabs.some(tab => tab.viewOwner === "main") && !splitTabs.some(tab => tab.htmlFullscreenActive)) {
    const geometry = splitLayout(sanitizeBounds(siteViewBounds, ownerBounds), activeWorkspaceBrowserContext().split.ratio);
    splitTabs.forEach((tab, index) => {
      if (tab.viewOwner === "main" && liveViewContents(tab.view)) tab.view.setBounds(index === 0 ? geometry.left : geometry.right);
    });
    return;
  }
  if (
    !liveViewContents(context?.view) ||
    context.detached ||
    context.viewOwner === "detached"
  ) return;
  if (context.htmlFullscreenActive) {
    context.view.setBounds({
      x: 0,
      y: 0,
      width: Math.max(120, ownerBounds.width),
      height: Math.max(120, ownerBounds.height),
    });
    return;
  }
  context.view.setBounds(sanitizeBounds(siteViewBounds, ownerBounds));
}

function endSidebarResize() {
  const view = sidebarResizeView;
  sidebarResizeView = undefined;
  for (const item of Array.isArray(view) ? view : [view]) if (liveViewContents(item)) item.setVisible(true);
}

function setSidebarResizing(active) {
  endSidebarResize();
  if (!active) return;
  const context = activeBrowserContext();
  if (context?.viewOwner !== "main" || context.detached || context.htmlFullscreenActive || !liveViewContents(context.view)) return;
  sidebarResizeView = allRuntimeTabs().filter(tab => tab.viewOwner === "main" && liveViewContents(tab.view)).map(tab => tab.view);
  // Keep the active page attached and protected from background suspension.
  // Only its native hit-test surface is hidden while the renderer owns the drag.
  for (const view of sidebarResizeView) view.setVisible(false);
}

function enterHtmlFullscreen(context) {
  if (!context?.view || context.view.webContents.isDestroyed()) return;
  const owner = browserOwnerWindow(context);
  if (!owner || owner.isDestroyed()) return;
  const workspace = workspaceBrowserContexts.get(context.workspaceId);
  if (splitMembers(workspace).includes(context)) {
    workspace.activeTabId = context.tabId;
    clearBrowserSplit(workspace, context);
    emitWorkspaceBrowserState(workspace);
  }
  context.htmlFullscreenActive = true;
  context.htmlFullscreenOwner = owner;
  context.htmlFullscreenForcedOwner = !owner.isFullScreen();
  companionRuntimeService?.tick();
  if (context.htmlFullscreenForcedOwner) owner.setFullScreen(true);
  if (context.viewOwner === "detached") applyDetachedViewBounds(context);
  else applySiteViewBounds(siteViewBounds, context);
  const timer = setTimeout(() => {
    if (!context.htmlFullscreenActive || context.htmlFullscreenOwner !== owner) return;
    if (context.viewOwner === "detached") applyDetachedViewBounds(context);
    else applySiteViewBounds(siteViewBounds, context);
  }, 80);
  timer.unref?.();
}

function leaveHtmlFullscreen(context) {
  if (!context?.htmlFullscreenActive && !context?.htmlFullscreenOwner) return;
  const owner = context.htmlFullscreenOwner;
  const forcedOwner = context.htmlFullscreenForcedOwner === true;
  context.htmlFullscreenActive = false;
  context.htmlFullscreenForcedOwner = false;
  context.htmlFullscreenOwner = null;
  if (forcedOwner && owner && !owner.isDestroyed() && owner.isFullScreen()) {
    owner.setFullScreen(false);
  }
  companionRuntimeService?.tick();
  if (!liveViewContents(context.view)) return;
  if (context.viewOwner === "detached") applyDetachedViewBounds(context);
  else if (context.viewOwner === "main") applySiteViewBounds(siteViewBounds, context);
}

function attachSiteView(context = activeBrowserContext()) {
  if (context) context.attachRequested = true;
  if (
    !context?.view ||
    context.detached ||
    !mainWindow ||
    mainWindow.isDestroyed() ||
    context.viewOwner === "main"
  ) return;
  if (context.viewOwner !== "none") detachSiteViewFromOwner(context);
  const splitTabs = splitMembers(workspaceBrowserContexts.get(context.workspaceId));
  const paired = splitTabs.includes(context) ? splitTabs : [];
  for (const workspace of workspaceBrowserContexts.values()) {
    for (const other of workspace.tabs.values()) {
      if (other !== context && !paired.includes(other) && other.viewOwner === "main") detachSiteView(other);
    }
  }
  mainWindow.contentView.addChildView(context.view);
  context.attached = true;
  context.viewOwner = "main";
  if (activeBrowserContext() === context) getBrowserExtensionManager().selectTab(context.browserProfileId, context.view.webContents);
  context.runtimeState?.transition("active", "selected");
  if (context.navigationTraceId) {
    navigationPerformanceTracer.update(context.navigationTraceId, {
      workspaceId: context.workspaceId,
      tabId: context.tabId,
      webContentsId: context.view.webContents.id,
      partition: browserPartitionForProfile(context.browserProfileId),
      activeCapabilityIds: IMMEDIATE_CAPABILITY_IDS,
    });
    navigationPerformanceTracer.mark(context.navigationTraceId, "viewAttachedAt");
    navigationPerformanceTracer.mark(context.navigationTraceId, "overlayHiddenAt");
    if (context.navigationDidStopTraceId === context.navigationTraceId) {
      completeNavigationPerformanceTrace(context);
    }
  }
  if (context.workspaceId === activeBrowserWorkspaceId) syncActiveBrowserAliases(context);
  applySiteViewBounds(siteViewBounds, context);
  void installCompanionPageWidget(context);
  for (const partner of paired) {
    if (partner !== context && partner.viewOwner !== "main") {
      ensureRuntimeTabView(partner);
      attachSiteView(partner);
    }
  }
}

function completeNavigationPerformanceTrace(context) {
  const traceId = context?.navigationTraceId;
  if (!traceId) return null;
  const result = navigationPerformanceTracer.finish(traceId, null);
  context.lastNavigationTrace = result;
  context.navigationTraceId = null;
  context.navigationDidStopTraceId = null;
  return result;
}

function detachSiteView(context = activeBrowserContext()) {
  if (!context) return;
  context.attachRequested = false;
  if (!context.view || context.viewOwner !== "main") return;
  leaveHtmlFullscreen(context);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.contentView.removeChildView(context.view);
  }
  context.attached = false;
  context.viewOwner = "none";
  if (context.view && !context.detached) context.runtimeState?.transition("warm", "background");
  if (context.workspaceId === activeBrowserWorkspaceId) syncActiveBrowserAliases(context);
}

function detachSiteViewFromOwner(context) {
  if (!context?.view || context.viewOwner === "none") return;
  leaveHtmlFullscreen(context);
  if (
    context.viewOwner === "main" &&
    mainWindow &&
    !mainWindow.isDestroyed()
  ) {
    mainWindow.contentView.removeChildView(context.view);
  } else if (
    context.viewOwner === "detached" &&
    context.detachedWindow &&
    !context.detachedWindow.isDestroyed()
  ) {
    context.detachedWindow.contentView.removeChildView(context.view);
  }
  context.attached = false;
  context.viewOwner = "none";
}

function destroySiteView(context = activeBrowserContext(), options = {}) {
  removeTabFromBrowserSplit(context);
  if (!context?.view) return;
  const contents = liveViewContents(context.view);
  pageCapabilityOrchestrator.cancel(context.tabId);
  if (contents) {
    browserExtensionTabRemovalNotifications.add(contents);
    try { getBrowserExtensionManager().removeTab(context.browserProfileId, contents); }
    finally { browserExtensionTabRemovalNotifications.delete(contents); }
    userScriptEngine?.cleanup(contents);
    if (pageTranslationController) pageTranslationController.clear(context);
    if (selectionActionService) selectionActionService.clear(contents);
    pageResourceService?.clear(contents);
  }
  if (options.preserveAttachRequested !== true) context.attachRequested = false;
  detachSiteViewFromOwner(context);
  context.view = null;
  context.navigationRequestId = (context.navigationRequestId || 0) + 1;
  context.pendingNavigation = null;
  context.pendingNavigationRequest = null;
  if (contents && !contents.isDestroyed()) contents.close();
  context.browserState.loading = false;
  context.runtimeState?.transition(options.runtimeState || "suspended", options.reason || "web-contents-destroyed");
  if (context.workspaceId === activeBrowserWorkspaceId) syncActiveBrowserAliases(context);
}

function allRuntimeTabs() {
  return Array.from(workspaceBrowserContexts.values()).flatMap((workspace) => Array.from(workspace.tabs.values()));
}

function visibleRuntimeTabIds() {
  const ids = new Set();
  for (const tab of allRuntimeTabs()) if (tab.detached || tab.viewOwner === "main") ids.add(tab.tabId);
  return ids;
}

const tabCloseProtection = require("./browser/tab-close-protection.cjs").createTabCloseProtection();

async function runtimeTabProtection(tab) {
  const contents = liveViewContents(tab?.view);
  if (!contents) return { protected: false };
  if (customerPageLease.has(tab)) return { protected: true, reason: "客户资料正在读取" };
  if (tab.keepRunning) return { protected: true, reason: "用户标记保持运行" };
  if (tab.detached || tab.viewOwner === "detached") return { protected: true, reason: "独立窗口正在显示" };
  if (contents.isLoading()) return { protected: true, reason: "页面正在加载" };
  if (!tab.formGuardReady) return { protected: true, reason: "表单保护尚未就绪" };
  if (tab.formDirty) return { protected: true, reason: "页面有用户输入，可能尚未提交" };
  if (isAuthenticationUrl(contents.getURL())) return { protected: true, reason: "登录流程正在进行" };
  if (contents.isCurrentlyAudible?.()) return { protected: true, reason: "页面正在播放媒体" };
  if (downloadManager?.hasActiveDownload(contents.id)) return { protected: true, reason: "页面正在下载" };
  try {
    const probe = await tabCloseProtection.probe(contents, () => contents.executeJavaScript(`(() => {
      // Chromium exposes BeforeUnloadEvent but does not allow page code to
      // construct it. A cancelable Event still exercises both onbeforeunload
      // and addEventListener handlers without navigating the page.
      const beforeUnloadEvent = new Event('beforeunload', { cancelable: true });
      const initialReturnValue = beforeUnloadEvent.returnValue;
      const dispatched = window.dispatchEvent(beforeUnloadEvent);
      return {
        hasEmbeddedPage: Array.from(document.querySelectorAll('iframe, frame')).some(frame => frame.getBoundingClientRect().width > 0 && frame.getBoundingClientRect().height > 0),
        hasSelectedUpload: Array.from(document.querySelectorAll('input[type="file"]')).some((input) => input.files?.length),
        hasBeforeUnload: typeof window.onbeforeunload === 'function' || !dispatched || beforeUnloadEvent.defaultPrevented || beforeUnloadEvent.returnValue !== initialReturnValue,
        hasZohoDraft: /(^|\\.)desk\\.zoho|(^|\\.)desk\\.zohocloud/i.test(location.hostname) &&
          Array.from(document.querySelectorAll('textarea, [contenteditable="true"]')).some(field => field.offsetParent !== null)
      };
    })()`, true));
    if (probe.status === "timeout") return { protected: true, timedOut: true, reason: "网页响应超时，无法确认未保存内容" };
    if (probe.status === "error") throw new Error("Page protection probe failed");
    const activity = probe.value;
    if (activity?.hasSelectedUpload) return { protected: true, reason: "页面存在待上传文件" };
    if (activity?.hasEmbeddedPage) return { protected: true, reason: "嵌入页面无法可靠确认草稿状态" };
    if (activity?.hasBeforeUnload) return { protected: true, reason: "页面注册了离开确认" };
    if (activity?.hasZohoDraft) return { protected: true, reason: "Zoho 回复草稿尚未发送" };
  } catch {
    if (contents.isDestroyed()) return { protected: false };
    return { protected: true, reason: "无法可靠确认页面可休眠" };
  }
  return { protected: false };
}

async function suspendRuntimeTab(tab, reason = "pool-limit") {
  if (!tab?.view || tab.view.webContents.isDestroyed()) return false;
  if (customerPageLease.has(tab)) return false;
  if (tab.detached || tab.keepRunning || visibleRuntimeTabIds().has(tab.tabId)) return false;
  if (tab.formDirty || !tab.formGuardReady) return false;
  const url = tab.view.webContents.getURL();
  if (isSafeWebUrl(url)) compactBrowserState({ url, loading: false }, tab);
  persistWorkspaceBrowserContext(tab, { currentURL: url });
  tab.suspensionReason = reason;
  tab.lastSuspendedAt = new Date().toISOString();
  destroySiteView(tab, { runtimeState: "suspended", reason });
  const workspace = workspaceBrowserContexts.get(tab.workspaceId);
  if (workspace) emitWorkspaceBrowserState(workspace);
  return true;
}

function lifecycleSnapshot() {
  return getWebViewLifecycleManager().snapshot();
}

function browserResourceSnapshot() {
  const lifecycle = lifecycleSnapshot();
  const visible = visibleRuntimeTabIds();
  const finiteMemory = value => Number.isFinite(value) && value >= 0 ? value : null;
  const processes = app.getAppMetrics().map(item => ({
    pid: item.pid, type: item.type,
    privateKiB: finiteMemory(item.memory?.privateBytes),
    workingSetKiB: finiteMemory(item.memory?.workingSetSize),
  }));
  const tabs = allRuntimeTabs().map(tab => {
    const contents = tab.view?.webContents;
    const live = contents && !contents.isDestroyed();
    let host = "";
    try { host = new URL(live ? contents.getURL() : tab.browserState?.url || "").hostname; } catch { /* no URL details in diagnostics */ }
    const state = lifecycle.sessions.find(item => item.tabId === tab.tabId);
    const reason = !live ? "已释放网页实例，登录状态保留"
      : visible.has(tab.tabId) ? "当前正在显示"
      : tab.keepRunning ? "已设置保持运行"
      : tab.formDirty ? "页面有用户输入，可能尚未提交"
      : !tab.formGuardReady ? "表单保护尚未就绪"
      : contents.isLoading() ? "页面正在加载"
      : contents.isCurrentlyAudible() ? "页面正在播放媒体"
      : downloadManager?.hasActiveDownload(contents.id) ? "页面正在下载"
      : state?.reason || "等待后台休眠检查";
    return {
      tabId: tab.tabId, title: String(live ? contents.getTitle() : tab.browserState?.title || "网页标签").slice(0, 100),
      host, pid: live ? contents.getOSProcessId() : null,
      state: visible.has(tab.tabId) ? "active" : state?.state || "suspended",
      keepRunning: tab.keepRunning === true, hasWebContents: Boolean(live), reason,
      canSuspend: Boolean(live && !visible.has(tab.tabId) && !tab.keepRunning && !tab.formDirty),
    };
  });
  return { sampledAt: new Date().toISOString(), counts: lifecycle.counts, processes, tabs,
    privateKiB: processes.every(item => item.privateKiB !== null) ? processes.reduce((sum, item) => sum + item.privateKiB, 0) : null };
}

function getWebViewLifecycleManager() {
  if (webViewLifecycleManager) return webViewLifecycleManager;
  webViewLifecycleManager = new WebViewLifecycleManager({
    getTabs: allRuntimeTabs,
    getActiveTabIds: () => Array.from(visibleRuntimeTabIds()),
    isProtected: runtimeTabProtection,
    suspend: suspendRuntimeTab,
    settings: normalizeBrowserMemorySettings(cachedState?.uiSettings?.browserMemory),
    onState: (snapshot) => mainWindow?.webContents.send("browser:lifecycle", snapshot),
  });
  webViewLifecycleManager.start();
  return webViewLifecycleManager;
}

function scheduleLifecycleEnforcement(reason = "pool-limit") {
  if (lifecycleEnforcementTimer) return;
  lifecycleEnforcementTimer = setTimeout(() => {
    lifecycleEnforcementTimer = undefined;
    void getWebViewLifecycleManager().enforce(reason);
  }, 50);
  lifecycleEnforcementTimer.unref?.();
}

function safeMediaPermissionUrl(...values) {
  return values.find((value) => isSafeWebUrl(value)) || "";
}

function getBrowserSession(profileId = DEFAULT_BROWSER_PROFILE_ID) {
  if (browserSessions.has(profileId)) return browserSessions.get(profileId);
  const targetSession = session.fromPartition(
    browserPartitionForProfile(profileId),
    { cache: true },
  );
  targetSession.setPermissionRequestHandler(
    (contents, permission, callback, details = {}) => callback(
      isSafeEmbeddedMediaPermission(
        permission,
        safeMediaPermissionUrl(
          details.requestingUrl,
          details.embeddingOrigin,
          contents?.getURL?.(),
        ),
      ),
    ),
  );
  targetSession.setPermissionCheckHandler((contents, permission, requestingOrigin, details = {}) =>
    isSafeEmbeddedMediaPermission(
      permission,
      safeMediaPermissionUrl(
        requestingOrigin,
        details.requestingUrl,
        details.embeddingOrigin,
        contents?.getURL?.(),
      ),
    ));
  const browserUserAgent = standardChromiumUserAgent(targetSession.getUserAgent());
  if (profileId === NODESEEK_BROWSER_PROFILE_ID) {
    targetSession.setUserAgent(browserUserAgent, NODESEEK_ACCEPT_LANGUAGES);
  } else {
    targetSession.setUserAgent(browserUserAgent);
  }
  getBrowserServices().downloads.attach(targetSession);
  const proxyReady = targetSession
    .setProxy({ mode: "system" })
    .catch((error) => console.warn("Unable to apply system proxy:", error.message));
  const extensionsReady = ensureBrowserExtensionSession(profileId, targetSession)
    .catch((error) => console.warn(`Unable to restore browser extensions (${profileId}):`, error.message));
  targetSession.readyPromise = Promise.all([proxyReady, extensionsReady]).then(() => {
    targetSession.qiyeReadyAt = performance.now();
  });
  browserSessions.set(profileId, targetSession);
  if (profileId === DEFAULT_BROWSER_PROFILE_ID) persistentSiteSession = targetSession;
  return targetSession;
}

function getPersistentSiteSession() {
  return getBrowserSession(DEFAULT_BROWSER_PROFILE_ID);
}

async function waitForBrowserSession(profileId = DEFAULT_BROWSER_PROFILE_ID) {
  const siteSession = getBrowserSession(profileId);
  await siteSession.readyPromise;
  return siteSession;
}

async function waitForPersistentSiteSession() {
  return waitForBrowserSession(DEFAULT_BROWSER_PROFILE_ID);
}

async function inspectKnownSiteIssue(context = activeBrowserContext()) {
  if (!context?.view || context.view.webContents.isDestroyed()) return;
  const contents = context.view.webContents;
  const documentId = context.navigationDocumentId || 0;
  const currentUrl = contents.getURL();
  const isNodeSeek = hasExpectedHost(currentUrl, "nodeseek.com");
  const isSapSession = isSapSessionUrl(currentUrl);
  if (!isNodeSeek && !isSapSession) {
    compactBrowserState({ siteIssue: "" }, context);
    return;
  }
  const title = contents.getTitle();
  const body = await contents
    .executeJavaScript("document.body?.innerText?.slice(0, 1400) || ''")
    .catch(() => "");
  if (contents.isDestroyed() || context.view?.webContents !== contents
    || (context.navigationDocumentId || 0) !== documentId || contents.getURL() !== currentUrl) return;
  if (isSapSession) {
    const hasRejectedAuthState = hasSapLoginRejection(title, body);
    compactBrowserState({
      siteIssue: hasRejectedAuthState ? "sap-auth-state" : "",
      error: hasRejectedAuthState
        ? "SAP 登录会话状态异常；请点击“修复 SAP 登录”后重新进入原搜索结果"
        : "",
    }, context);
    return;
  }
  const issue = nodeSeekPageIssue({
    url: currentUrl, title, body,
    statusCode: context.mainFrameResponse?.url === currentUrl ? context.mainFrameResponse.statusCode : 0,
  });
  if (!issue) {
    context.nodeSeekAutoRetryUsed = false;
    compactBrowserState({
      siteIssue: "",
      ...(context.browserState.siteIssue?.startsWith("nodeseek-") ? { error: "" } : {}),
    }, context);
    return;
  }
  compactBrowserState(issue, context);
  if (issue.siteIssue !== "nodeseek-network") return;
  if (!context.nodeSeekAutoRetryUsed) {
    context.nodeSeekAutoRetryUsed = true;
    setTimeout(() => {
      if (!contents.isDestroyed() && context.view?.webContents === contents
        && (context.navigationDocumentId || 0) === documentId
        && context.browserState.siteIssue === "nodeseek-network") {
        contents.reloadIgnoringCache();
      }
    }, 900);
  }
}

async function repairCurrentSiteNetwork(context = activeBrowserContext()) {
  if (!context?.view || context.view.webContents.isDestroyed()) {
    return context?.browserState || null;
  }
  const contents = context.view.webContents;
  const currentUrl = contents.getURL();
  if (!hasExpectedHost(currentUrl, "nodeseek.com")) {
    throw new Error("当前页面不是 NodeSeek，未执行网络修复");
  }
  const siteSession = await waitForBrowserSession(context.browserProfileId);
  let origin;
  try {
    origin = new URL(currentUrl).origin;
  } catch {
    origin = undefined;
  }
  compactBrowserState({
    loading: true,
    error: "",
    siteIssue: "",
  }, context);
  context.nodeSeekAutoRetryUsed = false;
  await siteSession.setProxy({ mode: "system" });
  await siteSession.closeAllConnections();
  await Promise.all([
    siteSession.clearHostResolverCache(),
    origin
      ? siteSession.clearStorageData({
          origin,
          storages: ["serviceworkers", "cachestorage"],
        })
      : Promise.resolve(),
  ]);
  contents.reloadIgnoringCache();
  return context.browserState;
}

async function loadUrlAllowingRedirectAbort(contents, url, options = {}) {
  try {
    await contents.loadURL(url, options.httpReferrer ? { httpReferrer: options.httpReferrer } : undefined);
  } catch (error) {
    const aborted =
      error?.code === "ERR_ABORTED" ||
      error?.errno === -3 ||
      /\(-3\)\s+loading/.test(String(error?.message || ""));
    if (!aborted) throw error;
  }
}

async function resetNodeSeekSession(context = activeBrowserContext()) {
  if (!context?.view || context.view.webContents.isDestroyed()) {
    return context?.browserState || null;
  }
  const contents = context.view.webContents;
  const currentUrl = contents.getURL();
  if (!hasExpectedHost(currentUrl, "nodeseek.com")) {
    throw new Error("当前页面不是 NodeSeek，未重置登录环境");
  }
  const siteSession = await waitForBrowserSession(context.browserProfileId);
  const origin = new URL(currentUrl).origin;
  const retryUrl = isNodeSeekUrl(currentUrl)
    ? currentUrl
    : "https://www.nodeseek.com/categories/info";
  compactBrowserState({ loading: true, error: "", siteIssue: "" }, context);
  context.nodeSeekAutoRetryUsed = false;
  const cookies = await siteSession.cookies.get({ url: `${origin}/` });
  const cloudflareCookies = cookies.filter((cookie) =>
    /^(?:cf_clearance|__cf_bm|cf_|__cf)/i.test(cookie.name),
  );
  await Promise.all(
    cloudflareCookies.map((cookie) => {
      const cookieHost = String(cookie.domain || new URL(origin).hostname).replace(/^\./, "");
      const cookiePath = cookie.path || "/";
      const protocol = cookie.secure ? "https" : "http";
      return siteSession.cookies.remove(
        `${protocol}://${cookieHost}${cookiePath}`,
        cookie.name,
      );
    }),
  );
  await siteSession.setProxy({ mode: "system" });
  siteSession.setUserAgent(
    standardChromiumUserAgent(siteSession.getUserAgent()),
    NODESEEK_ACCEPT_LANGUAGES,
  );
  contents.setUserAgent(siteSession.getUserAgent());
  await siteSession.closeAllConnections();
  await Promise.all([
    siteSession.clearHostResolverCache(),
    siteSession.clearStorageData({
      origin,
      storages: [
        "serviceworkers",
        "cachestorage",
      ],
    }),
  ]);
  context.currentHomeUrl = retryUrl;
  syncActiveBrowserAliases(context);
  persistWorkspaceBrowserContext(context, {
    currentURL: context.currentHomeUrl,
  });
  await loadUrlAllowingRedirectAbort(contents, context.currentHomeUrl, {
    httpReferrer: `${origin}/`,
  });
  return context.browserState;
}

async function repairSapSession(context = activeBrowserContext()) {
  if (!context?.view || context.view.webContents.isDestroyed()) {
    return context?.browserState || null;
  }
  const currentUrl = context.view.webContents.getURL();
  if (
    !isSapSessionUrl(currentUrl) &&
    !isSapSessionUrl(context.lastSapNavigationUrl)
  ) {
    throw new Error("当前页面不是 SAP，未清理会话");
  }
  context.browserProfileId = SAP_BROWSER_PROFILE_ID;
  const siteSession = await waitForBrowserSession(context.browserProfileId);
  const retryUrl = sapRetryUrl(
    context.lastSapNavigationUrl,
    context.currentHomeUrl,
  );
  const sapTabs = allRuntimeTabs().filter(
    (tab) => tab.browserProfileId === SAP_BROWSER_PROFILE_ID,
  );
  const visitedOrigins = new Set();
  for (const tab of sapTabs) {
    for (const candidate of [
      tab.currentHomeUrl,
      tab.browserState?.currentURL,
      tab.browserState?.homeURL,
      tab.view && !tab.view.webContents.isDestroyed()
        ? tab.view.webContents.getURL()
        : "",
      ...Array.from(tab.sapSessionOrigins || []),
    ]) {
      try {
        const parsed = new URL(String(candidate || ""));
        if (parsed.protocol === "https:" && isSapSessionUrl(parsed.toString())) {
          visitedOrigins.add(parsed.origin);
        }
      } catch {
        // Invalid and non-SAP URLs are intentionally excluded from this reset.
      }
    }
  }

  compactBrowserState({ loading: true, error: "", siteIssue: "" }, context);
  managedPopupService?.closeForBrowserProfile(SAP_BROWSER_PROFILE_ID);
  for (const tab of sapTabs) {
    if (tab.detachedWindow) closeDetachedWindow(tab, "sap-session-reset");
    destroySiteView(tab, {
      runtimeState: "suspended",
      reason: "sap-session-reset",
    });
    tab.sapSessionOrigins?.clear();
    tab.browserState.loading = false;
    tab.browserState.error = "";
    tab.browserState.siteIssue = "";
  }
  const cleared = await clearSapAuthenticationState(siteSession, {
    currentUrl,
    visitedOrigins: Array.from(visitedOrigins),
    clearEntirePartition: true,
  });
  if (cleared.remainingCookieCount !== 0) {
    throw new Error("SAP 专用登录身份未能完全清理，请关闭 SAP 页面后重试");
  }
  ensureSiteView(context);
  if (context.detached && context.detachedWindow) {
    attachSiteViewToDetached(context);
  } else {
    attachSiteView(context);
    applySiteViewBounds(siteViewBounds, context);
  }
  context.currentHomeUrl = retryUrl;
  syncActiveBrowserAliases(context);
  persistWorkspaceBrowserContext(context, { currentURL: retryUrl });
  await loadUrlAllowingRedirectAbort(context.view.webContents, retryUrl);
  return context.browserState;
}

function ensureSiteView(context = activeBrowserContext()) {
  if (!context) throw new Error("当前空间尚未初始化浏览现场");
  if (liveViewContents(context.view)) return context.view;
  if (context.view) destroySiteView(context);
  getBrowserSession(context.browserProfileId);
  context.runtimeState ||= new SessionRuntimeState("suspended");
  context.runtimeState.transition("restoring", "create-web-contents");

  const view = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, "user-script-preload.cjs"),
      partition: browserPartitionForProfile(context.browserProfileId),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
      safeDialogs: true,
    },
  });
  context.view = view;
  const contents = view.webContents;
  contents.on("focus", () => {
    const workspace = workspaceBrowserContexts.get(context.workspaceId);
    if (context.viewOwner !== "main" || context.workspaceId !== activeBrowserWorkspaceId ||
        !splitMembers(workspace).includes(context) || workspace.activeTabId === context.tabId) return;
    workspace.activeTabId = context.tabId;
    context.lastActiveAt = new Date().toISOString();
    getBrowserExtensionManager().selectTab(context.browserProfileId, contents);
    emitWorkspaceBrowserState(workspace);
  });
  // Install before extension and navigation listeners: their callbacks can emit
  // workspace snapshots while this native object is being destroyed.
  contents.once("destroyed", () => {
    if (context.view === view) {
      removeTabFromBrowserSplit(context);
      pageCapabilityOrchestrator.cancel(context.tabId);
      pageTranslationController?.clear(context);
      detachSiteViewFromOwner(context);
      context.view = null;
      context.formGuardReady = false;
      context.formDirty = false;
      context.navigationRequestId = (context.navigationRequestId || 0) + 1;
      context.pendingNavigation = null;
      context.pendingNavigationRequest = null;
      context.browserState = { ...context.browserState, loading: false,
        error: "页面已关闭，可重新打开或关闭页签", audible: false };
      context.runtimeState?.transition("crashed", "web-contents-destroyed");
      const workspace = workspaceBrowserContexts.get(context.workspaceId);
      if (workspace?.tabs.get(context.tabId) === context) emitWorkspaceBrowserState(workspace);
    }
    userScriptEngine?.cleanup(contents);
    pageResourceService?.clear(contents);
    selectionActionService?.clear(contents);
  });
  context.formGuardReady = false;
  context.formDirty = false;
  view.setBackgroundColor("#ffffff");
  if (context.navigationTraceId) {
    navigationPerformanceTracer.update(context.navigationTraceId, {
      workspaceId: context.workspaceId,
      tabId: context.tabId,
      webContentsId: view.webContents.id,
      partition: browserPartitionForProfile(context.browserProfileId),
      activeCapabilityIds: IMMEDIATE_CAPABILITY_IDS,
    });
    navigationPerformanceTracer.mark(context.navigationTraceId, "viewCreatedAt");
  }
  if (context.workspaceId === activeBrowserWorkspaceId) syncActiveBrowserAliases(context);

  const browserServices = getBrowserServices();
  browserServices.managedPopups.attachToWebContents(
    view.webContents,
    context,
    browserOwnerWindow(context),
  );
  view.webContents.on("context-menu", (_event, params) => {
    browserServices.contextMenus.popup(
      view.webContents,
      params,
      context,
      browserOwnerWindow(context),
    );
  });
  view.webContents.on("before-input-event", (event, input) => {
    const accelerator = electronInputAccelerator(input, process.platform);
    if (!accelerator) return;
    const binding = shortcutRegistry.bindings(cachedState || {}, process.platform)
      .find((item) => item.enabled && item.accelerator === accelerator && item.scope !== "modal");
    if (!binding) return;
    event.preventDefault();
    if (input.isAutoRepeat || !mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send("shortcuts:trigger", {
      actionId: binding.actionId,
      accelerator,
      tabId: context.tabId,
      workspaceId: context.workspaceId,
    });
  });
  view.webContents.on("will-navigate", (event, url) => {
    rememberSapNavigation(context, url);
    if (isSafeWebUrl(url)) {
      void maybeOfferUserScriptInstall(context, url);
      return;
    }
    event.preventDefault();
    void browserServices.externalProtocol.open(url, browserOwnerWindow(context));
  });
  browserExtensionTabSelectionNotifications.add(contents);
  getBrowserExtensionManager().addTab(context.browserProfileId, contents, browserOwnerWindow(context));
  browserExtensionTabSelectionNotifications.delete(contents);
  const emitAudioState = () => compactBrowserState(
    readWebContentsAudioState(contents),
    context,
  );
  contents.on("media-started-playing", emitAudioState);
  contents.on("media-paused", emitAudioState);
  contents.on("audio-state-changed", emitAudioState);
  contents.on("enter-html-full-screen", () => enterHtmlFullscreen(context));
  contents.on("leave-html-full-screen", () => leaveHtmlFullscreen(context));
  contents.on("dom-ready", () => {
    if (context.browserState.loading) compactBrowserState({ loadPhase: "rendering" }, context);
    try {
      const hostname = new URL(contents.getURL()).hostname;
      if (isOfficialBilibiliHost(hostname)) {
        void contents.executeJavaScript(bilibiliMediaBridgeScript()).catch(() => undefined);
      }
    } catch {
      // A navigation may be replaced while dom-ready is being delivered.
    }
    void installCompanionPageWidget(context);
    if (context.navigationTraceId) {
      navigationPerformanceTracer.mark(context.navigationTraceId, "domReadyAt");
      navigationPerformanceTracer.update(context.navigationTraceId, {
        activeCapabilityIds: [
          ...IMMEDIATE_CAPABILITY_IDS,
          "site-identification",
          "selection-translation-trigger",
          "document-start-userscripts",
        ],
      });
    }
    pageCapabilityOrchestrator.run(context.tabId, "dom-ready", [
      {
        id: "selection-translation-trigger",
        run: async () => {
          const settings = await currentTranslationSettings();
          return getTranslationServices().selection.installTrigger(
            view.webContents,
            settings.selectionButtonEnabled !== false,
          );
        },
      },
      {
        id: "document-start-userscripts",
        run: () => runUserScriptsForContext(context, "document-start"),
      },
    ]);
  });
  view.webContents.on("did-stop-loading", () => {
    if (context.navigationTraceId) {
      navigationPerformanceTracer.mark(context.navigationTraceId, "didStopLoadingAt");
      context.navigationDidStopTraceId = context.navigationTraceId;
      if (context.viewOwner !== "none") completeNavigationPerformanceTrace(context);
    }
    compactBrowserState({
      loading: false,
      title: view.webContents.getTitle(),
      url: context.browserState.navigationStopped ? context.browserState.url : view.webContents.getURL(),
      securityState: securityStateForUrl(view.webContents.getURL()),
    }, context);
    persistWorkspaceBrowserContext(context, {
      currentURL: context.browserState.navigationStopped ? context.browserState.url : view.webContents.getURL(),
    });
    void rememberBrowsingVisit(
      context,
      view.webContents.getURL(),
      view.webContents.getTitle(),
    );
    setTimeout(() => void inspectKnownSiteIssue(context), 350);
  });
  view.webContents.on("did-finish-load", () => {
    if (context.navigationTraceId) {
      navigationPerformanceTracer.mark(context.navigationTraceId, "didFinishLoadAt");
    }
    context.runtimeState?.transition(context.viewOwner === "none" ? "warm" : "active", "page-loaded");
    pageCapabilityOrchestrator.run(context.tabId, "dom-ready", [
      {
        id: "document-end-userscripts",
        run: () => runUserScriptsForContext(context, "document-end"),
      },
    ]);
    pageCapabilityOrchestrator.run(context.tabId, "idle", [
      {
        id: "configured-auto-translation",
        run: () => maybeAutoTranslate(context),
      },
      {
        id: "document-idle-userscripts",
        run: () => {
          if (context.view === view && !view.webContents.isDestroyed()) {
            return runUserScriptsForContext(context, "document-idle");
          }
          return null;
        },
      },
    ]);
  });
  view.webContents.on("did-navigate", (_event, url, statusCode) => {
    context.mainFrameResponse = { url, statusCode };
    rememberSapNavigation(context, url);
    compactBrowserState({
      url, securityState: securityStateForUrl(url), error: "",
      ...(nodeSeekPageIssue({ url, statusCode }) || {}),
    }, context);
    persistWorkspaceBrowserContext(context, { currentURL: url });
    void maybeOfferUserScriptInstall(context, url);
  });
  view.webContents.on("did-start-navigation", (_event, _url, isInPlace, isMainFrame) => {
    if (!isMainFrame || isInPlace) return;
    context.navigationDocumentId = (context.navigationDocumentId || 0) + 1;
    context.mainFrameResponse = null;
    pageCapabilityOrchestrator.cancel(context.tabId);
    userScriptEngine?.cleanup(view.webContents);
    pageResourceService?.clear(view.webContents);
    if (pageTranslationController) pageTranslationController.clear(context);
    if (selectionActionService) selectionActionService.clear(view.webContents);
    compactBrowserState(
      { loading: true, error: "", siteIssue: "", url: _url, loadPhase: "connecting", navigationStopped: false },
      context,
    );
    if (context.navigationTraceId) navigationPerformanceTracer.mark(context.navigationTraceId, "didStartNavigationAt");
  });
  view.webContents.on("did-redirect-navigation", (_event, url, isInPlace, isMainFrame) => {
    if (isMainFrame && !isInPlace) {
      rememberSapNavigation(context, url);
      if (context.navigationTraceId) navigationPerformanceTracer.redirect(context.navigationTraceId);
    }
  });
  view.webContents.on(
    "did-navigate-in-page",
    (_event, url, isMainFrame) => {
      if (isMainFrame) {
        rememberSapNavigation(context, url);
        if (pageTranslationController) void pageTranslationController.restore(context);
        if (selectionActionService) selectionActionService.clear(view.webContents);
        compactBrowserState({ url, securityState: securityStateForUrl(url), error: "" }, context);
        persistWorkspaceBrowserContext(context, { currentURL: url });
        pageCapabilityOrchestrator.run(context.tabId, "idle", [{
          id: "configured-auto-translation",
          run: () => maybeAutoTranslate(context),
        }]);
      }
    },
  );
  view.webContents.on("page-title-updated", (_event, title) =>
    compactBrowserState({ title }, context),
  );
  view.webContents.on("page-favicon-updated", (_event, favicons) => {
    const favicon = Array.isArray(favicons)
      ? favicons.find((value) => isSafeWebUrl(value))
      : null;
    context.favicon = favicon || context.favicon || null;
    const workspace = workspaceBrowserContexts.get(context.workspaceId);
    if (workspace) emitWorkspaceBrowserState(workspace);
  });
  view.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return;
      compactBrowserState({
        loading: false,
        url: validatedURL,
        error: `${errorDescription} (${errorCode})`,
      }, context);
      if (context.navigationTraceId) completeNavigationPerformanceTrace(context);
    },
  );
  view.webContents.on("render-process-gone", () => {
    userScriptEngine?.cleanup(view.webContents);
    if (pageTranslationController) pageTranslationController.clear(context);
    if (selectionActionService) selectionActionService.clear(view.webContents);
    compactBrowserState({
      loading: false,
      error: "页面进程已停止，请点击刷新重试",
    }, context);
    context.runtimeState?.transition("crashed", "render-process-gone");
  });
  return view;
}

async function activateWorkspaceBrowserContext(workspaceId, options = {}) {
  const activationSequence = ++workspaceBrowserActivationSequence;
  const state = await getState();
  // Sync reconciles stored tabs, but must not turn a hidden page into a visible
  // native overlay. Read visibility after awaiting state so a late sync cannot
  // undo the user's navigation to a local page while that read was pending.
  const shouldAttach = options.attach !== false && (!options.preserveVisibility || activeBrowserContext()?.viewOwner === "main");
  const id = String(workspaceId || state.activeWorkspaceId || "");
  const snapshot = getWorkspaceBrowserState(state, id, {
    defaultSites: DEFAULT_SITES,
  });
  if (activationSequence !== workspaceBrowserActivationSequence) {
    return ensureWorkspaceBrowserContext(id, snapshot).browserState;
  }
  const previous = activeBrowserContext();

  if (previous && previous.workspaceId !== id) {
    persistWorkspaceBrowserContext(previous);
    hideMainBrowserViews();
  }

  activeBrowserWorkspaceId = id;
  scheduleLifecycleEnforcement("workspace-switched");
  const workspace = ensureWorkspaceBrowserContext(id, snapshot);
  const context = activeBrowserContext(workspace);
  if (!context) {
    workspace.browserState = emptyBrowserState(id);
    syncActiveBrowserAliases(null);
    if (options.emitEmptyState !== false) mainWindow?.webContents.send("browser:state", workspace.browserState);
    return workspace.browserState;
  }
  context.attachRequested = shouldAttach;
  syncActiveBrowserAliases(context);

  if (context.detached) {
    emitWorkspaceBrowserState(workspace);
    return workspace.browserState;
  }

  if (options.restore === false && !context.view) {
    emitWorkspaceBrowserState(workspace);
    return workspace.browserState;
  }

  if (!context.view) {
    context.navigationTraceId = navigationPerformanceTracer.start({
      workspaceId: context.workspaceId,
      tabId: context.tabId,
      restoredFromSuspended: true,
      partition: browserPartitionForProfile(context.browserProfileId),
      activeCapabilityIds: IMMEDIATE_CAPABILITY_IDS,
    });
    navigationPerformanceTracer.mark(context.navigationTraceId, "sessionResolvedAt");
    ensureSiteView(context);
    compactBrowserState(
      {
        loading: true,
        error: "",
        siteIssue: "",
        url: context.browserState.currentURL,
      },
      context,
    );
  }

  if (shouldAttach && context.attachRequested) {
    if (
      activationSequence !== workspaceBrowserActivationSequence ||
      activeBrowserWorkspaceId !== id
    ) {
      return workspace.browserState;
    }
    attachSiteView(context);
    applySiteViewBounds(options.bounds || siteViewBounds, context);
  }

  const liveURL = context.view.webContents.getURL();
  if (!liveURL && options.restore !== false) {
    ensureRuntimeTabView(context, { url: context.browserState.currentURL });
  } else {
    compactBrowserState(
      {
        title: context.view.webContents.getTitle(),
        url: liveURL || context.browserState.currentURL,
        loading: context.view.webContents.isLoading(),
      },
      context,
    );
    if (context.navigationTraceId && !context.view.webContents.isLoading()) {
      completeNavigationPerformanceTrace(context);
    }
  }
  emitWorkspaceBrowserState(workspace);
  return workspace.browserState;
}

function clearWorkspaceBrowserRuntime(workspaceId) {
  const id = String(workspaceId || "");
  const workspace = workspaceBrowserContexts.get(id);
  if (!workspace) {
    if (id === activeBrowserWorkspaceId) {
      browserState = emptyBrowserState(id);
      mainWindow?.webContents.send("browser:state", browserState);
    }
    return emptyBrowserState(id);
  }
  for (const tab of workspace.tabs.values()) {
    closeDetachedWindow(tab, "close");
    destroySiteView(tab);
  }
  workspace.tabs.clear();
  workspace.activeTabId = null;
  workspace.browserState = emptyBrowserState(id);
  if (id === activeBrowserWorkspaceId) {
    syncActiveBrowserAliases(null);
    mainWindow?.webContents.send("browser:state", workspace.browserState);
  }
  return workspace.browserState;
}

function destroyAllWorkspaceBrowserViews() {
  for (const workspace of workspaceBrowserContexts.values()) {
    persistWorkspaceBrowserWorkspace(workspace);
    for (const tab of workspace.tabs.values()) {
      closeDetachedWindow(tab, "close");
      destroySiteView(tab);
    }
  }
  workspaceBrowserContexts.clear();
  workspaceBrowserActivationSequence += 1;
  activeBrowserWorkspaceId = null;
  syncActiveBrowserAliases(null);
}

function ensureRuntimeTabView(tab, options = {}) {
  const view = ensureSiteView(tab);
  const targetURL = normalizeUrl(options.url || tab.browserState.currentURL);
  const httpReferrer = normalizeNavigationReferrer(targetURL, options.httpReferrer || tab.pendingHttpReferrer);
  tab.pendingHttpReferrer = "";
  const liveURL = view.webContents.getURL();
  const pendingRequest = tab.pendingNavigationRequest;
  // getURL can remain empty after loadURL starts. Selecting this same page
  // during that interval must reuse the navigation instead of aborting it.
  if (!options.forceURL && pendingRequest?.view === view && pendingRequest.targetURL === targetURL
    && pendingRequest.requestId === tab.navigationRequestId && pendingRequest.promise === tab.pendingNavigation
    && !tab.browserState.navigationStopped && !view.webContents.isDestroyed()) return tab;
  if (!liveURL || options.forceURL) {
    const requestId = (tab.navigationRequestId || 0) + 1;
    tab.navigationRequestId = requestId;
    compactBrowserState(
      { loading: true, error: "", siteIssue: "", url: targetURL, loadStartedAt: Date.now(), loadPhase: "preparing", navigationStopped: false },
      tab,
    );
    const navigationView = view;
    const request = { view: navigationView, targetURL, requestId, promise: null };
    const navigationPromise = waitForBrowserSession(tab.browserProfileId)
      .then(() => {
        if (tab.navigationRequestId !== requestId || tab.view !== navigationView || navigationView.webContents.isDestroyed()) return null;
        compactBrowserState({ loadPhase: "connecting" }, tab);
        if (tab.navigationTraceId) {
          navigationPerformanceTracer.mark(tab.navigationTraceId, "sessionReadyAt");
          navigationPerformanceTracer.mark(tab.navigationTraceId, "loadUrlCalledAt");
        }
        return loadUrlAllowingRedirectAbort(navigationView.webContents, targetURL, { httpReferrer });
      })
      .catch((error) => {
        if (tab.navigationRequestId !== requestId || tab.view !== navigationView || navigationView.webContents.isDestroyed()) return;
        compactBrowserState(
          {
            loading: false,
            error: error?.message || "页面加载失败",
            url: targetURL,
          },
          tab,
        );
        if (tab.navigationTraceId) completeNavigationPerformanceTrace(tab);
      })
      .finally(() => {
        if (tab.pendingNavigation === navigationPromise) tab.pendingNavigation = null;
        if (tab.pendingNavigationRequest === request) tab.pendingNavigationRequest = null;
      });
    request.promise = navigationPromise;
    tab.pendingNavigation = navigationPromise;
    tab.pendingNavigationRequest = request;
  } else {
    compactBrowserState(
      {
        title: tab.view.webContents.getTitle(),
        url: liveURL,
        loading: tab.view.webContents.isLoading(),
      },
      tab,
    );
  }
  return tab;
}

async function waitForRuntimeTabNavigation(tab, timeoutMs = 10_000) {
  if (!tab?.view || tab.view.webContents.isDestroyed()) return;
  const pending = tab.pendingNavigation;
  if (!pending) return;
  let timer;
  await Promise.race([
    pending,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("等待测试页加载超时")), Math.max(100, timeoutMs));
    }),
  ]).finally(() => clearTimeout(timer));
}

async function switchStoredActiveWorkspace(workspaceId, options = {}) {
  const state = await getState();
  if (state.activeWorkspaceId === workspaceId) return state;
  const switched = setActiveWorkspaceInState(state, workspaceId, {
    defaultSites: DEFAULT_SITES,
  });
  cachedState = switched.state;
  if (options.deferPersist === true) {
    void persistState().catch((error) => console.error("Unable to persist active workspace:", error?.message || error));
  } else {
    await persistState();
  }
  return cachedState;
}

async function selectBrowserTab(payload) {
  const found = findRuntimeTab(payload?.tabId || payload);
  if (!found) throw new Error("找不到要选择的网页标签");
  const { workspace, tab } = found;
  const hadView = Boolean(tab.view && !tab.view.webContents.isDestroyed());
  const traceId = payload?.performanceTraceId || navigationPerformanceTracer.start({
    workspaceId: workspace.workspaceId,
    tabId: tab.tabId,
    viewReused: hadView,
    restoredFromSuspended: !hadView && tab.runtimeState?.state === "suspended",
    partition: browserPartitionForProfile(tab.browserProfileId),
    activeCapabilityIds: IMMEDIATE_CAPABILITY_IDS,
  });
  tab.navigationTraceId = traceId;
  tab.navigationDidStopTraceId = null;
  navigationPerformanceTracer.update(traceId, {
    workspaceId: workspace.workspaceId,
    tabId: tab.tabId,
    viewReused: hadView,
    restoredFromSuspended: !hadView && tab.runtimeState?.state === "suspended",
    partition: browserPartitionForProfile(tab.browserProfileId),
  });
  navigationPerformanceTracer.mark(traceId, "sessionResolvedAt");
  await switchStoredActiveWorkspace(workspace.workspaceId, { deferPersist: true });
  if (activeBrowserWorkspaceId !== workspace.workspaceId) {
    await activateWorkspaceBrowserContext(workspace.workspaceId, {
      attach: false,
      restore: false,
    });
  }
  const previous = activeBrowserContext(workspace);
  const members = splitMembers(workspace);
  if (members.length && !members.includes(tab)) clearBrowserSplit(workspace);
  if (previous && previous !== tab && !members.includes(tab)) detachSiteView(previous);
  workspace.activeTabId = tab.tabId;
  tab.lastActiveAt = new Date().toISOString();
  if (tab.tabGroupId) {
    try {
      cachedState.tabGroups = updateTabGroup(cachedState.tabGroups, tab.tabGroupId, {
        lastActiveSessionId: tab.tabId,
      });
    } catch {
      tab.tabGroupId = null;
    }
  }
  if (tab.detached) {
    tab.detachedWindow?.show();
    tab.detachedWindow?.focus();
    persistWorkspaceBrowserWorkspace(workspace);
    return emitWorkspaceBrowserState(workspace);
  }
  tab.attachRequested = true;
  ensureSiteView(tab);
  if (
    activeBrowserWorkspaceId === workspace.workspaceId &&
    workspace.activeTabId === tab.tabId &&
    tab.attachRequested
  ) {
    attachSiteView(tab);
    if (payload?.bounds) applySiteViewBounds(payload.bounds, tab);
  }
  ensureRuntimeTabView(tab);
  if (members.includes(tab) && tab.viewOwner === "main") {
    getBrowserExtensionManager().selectTab(tab.browserProfileId, tab.view.webContents);
    liveViewContents(tab.view)?.focus();
  }
  if (hadView && !tab.view.webContents.isLoading()) completeNavigationPerformanceTrace(tab);
  persistWorkspaceBrowserWorkspace(workspace);
  scheduleLifecycleEnforcement("tab-selected");
  return emitWorkspaceBrowserState(workspace);
}

function findDuplicateRuntimeTab(workspace, siteId, url) {
  if (siteId) {
    return (
      Array.from(workspace.tabs.values()).find(
        (tab) => tab.currentSiteId === siteId,
      ) || null
    );
  }
  const normalizedURL = normalizeUrl(url);
  return (
    Array.from(workspace.tabs.values()).find(
      (tab) =>
        !tab.currentSiteId &&
        (tab.browserState.currentURL === normalizedURL ||
          tab.currentHomeUrl === normalizedURL),
    ) || null
  );
}

function findRuntimeTabByReliableContext(workspace, reliableContext) {
  const system = String(reliableContext?.system || "");
  const objectType = String(reliableContext?.objectType || "");
  const objectId = String(reliableContext?.objectId || "");
  if (!system || !objectType || !objectId) return null;
  return Array.from(workspace.tabs.values()).find((tab) =>
    tab.reliableContext?.system === system &&
    tab.reliableContext?.objectType === objectType &&
    String(tab.reliableContext?.objectId || "") === objectId
  ) || null;
}

async function createRuntimeBrowserTab(workspace, input = {}) {
  const url = normalizeUrl(input.url);
  const tab = createRuntimeTab(workspace.workspaceId, {
    tabId: input.tabId || randomUUID(),
    siteId: input.siteId || null,
    browserProfileId: input.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
    title: input.title || "",
    url,
    homeURL: input.homeURL || url,
    allowDuplicate: input.allowDuplicate === true,
    tabGroupId: input.tabGroupId || null,
    groupSortOrder: input.groupSortOrder,
    reliableContext: input.reliableContext || null,
    createdAt: input.createdAt,
    lastActiveAt: input.lastActiveAt,
    favicon: input.favicon,
    httpReferrer: input.httpReferrer,
  });
  rememberSapNavigation(tab, url);
  if (input.insertAfterTabId && workspace.tabs.has(String(input.insertAfterTabId))) {
    const reordered = new Map();
    for (const [tabId, existing] of workspace.tabs) {
      reordered.set(tabId, existing);
      if (tabId === String(input.insertAfterTabId)) reordered.set(tab.tabId, tab);
    }
    workspace.tabs = reordered;
  } else {
    workspace.tabs.set(tab.tabId, tab);
  }
  if (input.activate !== false || !workspace.activeTabId) {
    workspace.activeTabId = tab.tabId;
  }
  if (input.persist !== false) persistWorkspaceBrowserWorkspace(workspace);
  return tab;
}

async function openTransientBrowserTab(workspaceId, rawUrl, options = {}) {
  const state = await getState();
  const snapshot = getWorkspaceBrowserState(state, workspaceId, {
    defaultSites: DEFAULT_SITES,
  });
  const workspace = ensureWorkspaceBrowserContext(workspaceId, snapshot);
  const url = normalizeUrl(rawUrl);
  const httpReferrer = normalizeNavigationReferrer(url, options.referrer);
  const existing = options.allowDuplicate === true
    ? null
    : findRuntimeTabByReliableContext(workspace, options.reliableContext) ||
      findDuplicateRuntimeTab(workspace, null, url);
  if (existing) {
    if (options.background === true) return emitWorkspaceBrowserState(workspace);
    if (workspaceId === activeBrowserWorkspaceId) {
      return selectBrowserTab({ tabId: existing.tabId, bounds: options.bounds });
    }
    workspace.activeTabId = existing.tabId;
    if (existing.detached) {
      existing.detachedWindow?.show();
      existing.detachedWindow?.focus();
    }
    persistWorkspaceBrowserWorkspace(workspace);
    return emitWorkspaceBrowserState(workspace);
  }
  const tab = await createRuntimeBrowserTab(workspace, {
    url,
    homeURL: url,
    title: options.title || "",
    reliableContext: options.reliableContext || null,
    browserProfileId: options.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
    allowDuplicate: options.allowDuplicate === true,
    activate: options.background !== true,
    httpReferrer,
  });
  if (options.background === true) {
    await ensureRuntimeTabView(tab, { url, forceURL: true });
    persistWorkspaceBrowserWorkspace(workspace);
    scheduleLifecycleEnforcement("background-tab-opened");
    return emitWorkspaceBrowserState(workspace);
  }
  if (workspaceId === activeBrowserWorkspaceId) {
    return selectBrowserTab({ tabId: tab.tabId, bounds: options.bounds });
  }
  await ensureRuntimeTabView(tab, { url, forceURL: true });
  persistWorkspaceBrowserWorkspace(workspace);
  scheduleLifecycleEnforcement("background-tab-opened");
  return emitWorkspaceBrowserState(workspace);
}

function currentSearchSettings(state = cachedState) {
  return normalizeSearchSettings(state?.uiSettings?.search, globalSearchService.registry);
}

function resolveSearchInput(rawInput, engineId, state = cachedState) {
  const settings = currentSearchSettings(state);
  return globalSearchService.resolve(rawInput, {
    engineId: engineId || settings.defaultSearchEngineId,
  });
}

async function rememberSearchTarget(target) {
  const state = await getState();
  const settings = currentSearchSettings(state);
  state.searchHistory = recordSearchHistory(state.searchHistory, target, settings);
  state.updatedAt = new Date().toISOString();
  cachedState = state;
  void persistState().catch((error) => console.error("Unable to persist search history:", error?.message || error));
  return state.searchHistory;
}

function sanitizeBrowsingHistoryUrl(rawUrl) {
  let parsed;
  try { parsed = new URL(String(rawUrl || "")); } catch { return null; }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) return null;
  const sensitive = /^(?:access_token|refresh_token|id_token|token|oauth_token|authorization|auth|code|client_secret|state|session|session_id|sid|password|passwd|api_key|apikey)$/i;
  for (const key of Array.from(parsed.searchParams.keys())) {
    if (sensitive.test(key)) parsed.searchParams.delete(key);
  }
  if (/(?:^|[?&#])(?:access_token|refresh_token|token|code|state|session|password)=/i.test(parsed.hash.slice(1))) parsed.hash = "";
  return parsed.toString();
}

async function rememberBrowsingVisit(context, rawUrl, title) {
  const url = sanitizeBrowsingHistoryUrl(rawUrl);
  if (!url) return;
  const state = await getState();
  const now = new Date().toISOString();
  const scope = context?.workspaceId || state.activeWorkspaceId;
  const history = Array.isArray(state.browsingHistory) ? state.browsingHistory : [];
  const existing = history.find(item => item.url === url && item.workspaceId === scope && localDay(item.lastVisitedAt) === localDay(now));
  const id = existing?.id || `visit-${createHash("sha256").update(`${scope}\n${localDay(now)}\n${url}`).digest("hex").slice(0, 32)}`;
  const next = {
    id,
    type: "page",
    url,
    title: String(title || "").slice(0, 500),
    workspaceId: scope,
    lastVisitedAt: now,
    updatedAt: now,
    useCount: Math.max(1, Number(existing?.useCount || 0) + 1),
  };
  state.browsingHistory = [next, ...history.filter((item) => item.id !== id)].slice(0, 2000);
  cachedState = state;
  await persistState();
}

async function navigateBrowserContextToTarget(context, target) {
  context.currentSiteId = null;
  context.currentHomeUrl = target.url;
  syncActiveBrowserAliases(context);
  persistWorkspaceBrowserContext(context, { currentURL: context.currentHomeUrl });
  compactBrowserState(
    { loading: true, error: "", siteIssue: "", url: context.currentHomeUrl },
    context,
  );
  context.navigationTraceId = navigationPerformanceTracer.start({
    workspaceId: context.workspaceId,
    tabId: context.tabId,
    webContentsId: context.view.webContents.id,
    partition: browserPartitionForProfile(context.browserProfileId),
    viewReused: true,
    activeCapabilityIds: IMMEDIATE_CAPABILITY_IDS,
  });
  context.navigationDidStopTraceId = null;
  navigationPerformanceTracer.mark(context.navigationTraceId, "sessionResolvedAt");
  navigationPerformanceTracer.mark(context.navigationTraceId, "viewAttachedAt");
  navigationPerformanceTracer.mark(context.navigationTraceId, "overlayHiddenAt");
  ensureRuntimeTabView(context, { url: context.currentHomeUrl, forceURL: true });
  void rememberSearchTarget(target);
  return context.browserState;
}

async function openSearchInput(payload = {}) {
  const state = await getState();
  const workspaceId = String(payload.workspaceId || state.activeWorkspaceId);
  const target = payload.forceSearch === true
    ? globalSearchService.search(payload.input, {
        engineId: payload.engineId || currentSearchSettings(state).defaultSearchEngineId,
      })
    : resolveSearchInput(payload.input, payload.engineId, state);
  if (target.kind === "external") {
    const externalResult = await getBrowserServices().externalProtocol.open(
      target.url,
      mainWindow,
    );
    return {
      state,
      browserState: null,
      target,
      externalResult,
    };
  }
  // An explicit address/history open is a foreground action. On a cold start
  // the stored space exists but no browser space has been activated yet;
  // otherwise openTransientBrowserTab would create a hidden background page
  // whose load updates are never sent to the shell.
  if (workspaceId !== activeBrowserWorkspaceId) {
    // The next operation immediately selects a page. An intermediate empty
    // event would ask the renderer to hide a view that is about to be attached.
    await activateWorkspaceBrowserContext(workspaceId, { attach: false, restore: false, emitEmptyState: false });
  }
  const activeWorkspace = workspaceBrowserContexts.get(workspaceId) || null;
  const activeTab = activeBrowserContext(activeWorkspace);
  const disposition = payload.disposition === "current" ? "current" : "new";
  let nextBrowserState;
  if (
    disposition === "current" &&
    !activeTab?.detached &&
    activeTab?.view &&
    !activeTab.view.webContents.isDestroyed()
  ) {
    nextBrowserState = await navigateBrowserContextToTarget(activeTab, target);
    nextBrowserState = emitWorkspaceBrowserState(activeWorkspace);
  } else {
    nextBrowserState = await openTransientBrowserTab(workspaceId, target.url, {
      title: target.kind === "search" ? `${target.engineName} 搜索` : "",
      browserProfileId: payload.browserProfileId || activeTab?.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
      allowDuplicate: disposition === "new",
      bounds: payload.bounds,
    });
    void rememberSearchTarget(target);
  }
  return { state: cachedState, browserState: nextBrowserState, target };
}

function safeZohoTicketNavigationUrl(rawUrl, configuredWebBase, ticketId) {
  const fallback = `${String(configuredWebBase || "").replace(/\/$/, "")}/agent/tickets/details/${encodeURIComponent(ticketId)}`;
  if (!rawUrl) return fallback;
  try {
    const candidate = new URL(String(rawUrl));
    const configured = new URL(String(configuredWebBase));
    const standardZohoHost = candidate.hostname === "desk.zohocloud.ca" ||
      /(^|\.)desk\.zoho\.(com|eu|in|com\.au|jp|com\.cn|sa|uk)$/i.test(candidate.hostname);
    const configuredHost = candidate.hostname.toLowerCase() === configured.hostname.toLowerCase();
    if (candidate.protocol === "https:" && (standardZohoHost || configuredHost)) {
      candidate.username = "";
      candidate.password = "";
      return candidate.toString();
    }
  } catch {
    // Fall back to the validated configured Desk entry below.
  }
  return fallback;
}

async function refreshZohoDashboard() {
  if (zohoDashboardRefreshPromise) return zohoDashboardRefreshPromise;
  const controller = new AbortController();
  zohoDashboardAbortController = controller;
  const promise = getConnectorServices().zoho.refreshDashboard({ signal: controller.signal });
  zohoDashboardRefreshPromise = promise;
  try {
    return await promise;
  } finally {
    if (zohoDashboardRefreshPromise === promise) {
      zohoDashboardRefreshPromise = undefined;
      zohoDashboardAbortController = undefined;
    }
  }
}

async function showBrowser(payload) {
  const performanceTraceId = navigationPerformanceTracer.start({
    clickAt: performance.now(),
    activeCapabilityIds: IMMEDIATE_CAPABILITY_IDS,
  });
  const state = await getState();
  const requestedSiteId = String(payload?.siteId || "");
  const storedSite = state.sites.find((site) => site.id === requestedSiteId) || null;
  const workspaceId = String(
    storedSite?.workspaceId || payload?.workspaceId || state.activeWorkspaceId,
  );
  navigationPerformanceTracer.update(performanceTraceId, { workspaceId });
  const url = normalizeUrl(
    payload?.url || storedSite?.url || activeBrowserContext()?.currentHomeUrl,
  );

  if (state.activeWorkspaceId !== workspaceId) {
    const switched = setActiveWorkspaceInState(state, workspaceId, {
      defaultSites: DEFAULT_SITES,
    });
    cachedState = switched.state;
    void persistState().catch((error) => console.error("Unable to persist workspace switch:", error?.message || error));
  }
  if (activeBrowserWorkspaceId !== workspaceId) {
    await activateWorkspaceBrowserContext(workspaceId, {
      attach: false,
      restore: false,
      // A site click immediately selects its page. An intermediate empty
      // snapshot would hide the renderer route before the native page arrives.
      emitEmptyState: false,
    });
  }
  const snapshot = getWorkspaceBrowserState(cachedState, workspaceId, {
    defaultSites: DEFAULT_SITES,
  });
  const workspace = ensureWorkspaceBrowserContext(workspaceId, snapshot);
  const siteId = storedSite?.workspaceId === workspaceId ? storedSite.id : null;
  const customerTarget = parseCustomerUrl(url);
  let tab = customerTarget
    ? [...workspace.tabs.values()].find(candidate => runtimeTabURL(candidate) === url
      && candidate.browserProfileId === (storedSite?.browserProfileId || DEFAULT_BROWSER_PROFILE_ID))
    : findDuplicateRuntimeTab(workspace, siteId, url);
  if (!tab) {
    tab = await createRuntimeBrowserTab(workspace, {
      siteId,
      browserProfileId: storedSite?.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
      title: storedSite?.name || "",
      url,
      homeURL: url,
      allowDuplicate: Boolean(customerTarget),
    });
  }
  if (tab.detached) {
    return selectBrowserTab({ tabId: tab.tabId, bounds: payload?.bounds, performanceTraceId });
  }
  return selectBrowserTab({ tabId: tab.tabId, bounds: payload?.bounds, performanceTraceId });
}

async function workspaceForExplicitDuplicate(workspaceId) {
  const id = String(workspaceId || "");
  await switchStoredActiveWorkspace(id);
  if (activeBrowserWorkspaceId !== id) {
    await activateWorkspaceBrowserContext(id, {
      attach: false,
      restore: false,
    });
  }
  const snapshot = getWorkspaceBrowserState(cachedState, id, {
    defaultSites: DEFAULT_SITES,
  });
  return ensureWorkspaceBrowserContext(id, snapshot);
}

async function duplicateBrowserTab(payload) {
  const found = findRuntimeTab(payload?.tabId || payload);
  if (!found) throw new Error("找不到要复制的网页标签");
  const source = found.tab;
  const url = normalizeUrl(runtimeTabURL(source));
  const workspace = await workspaceForExplicitDuplicate(source.workspaceId);
  const liveTitle =
    source.view && !source.view.webContents.isDestroyed()
      ? source.view.webContents.getTitle()
      : "";
  const tab = await createRuntimeBrowserTab(workspace, {
    siteId: source.currentSiteId,
    browserProfileId: source.browserProfileId,
    title: liveTitle || source.browserState.title || "",
    url,
    homeURL: source.currentHomeUrl || url,
    allowDuplicate: true,
    tabGroupId: source.tabGroupId || null,
    groupSortOrder: (Number(source.groupSortOrder) || 0) + 0.5,
    insertAfterTabId: source.tabId,
  });
  return selectBrowserTab({ tabId: tab.tabId, bounds: payload?.bounds });
}

function sessionUrlForTab(tabId) {
  const found = findRuntimeTab(tabId);
  if (!found) throw new Error("找不到网页标签");
  return normalizeUrl(runtimeTabURL(found.tab));
}

function copyBrowserTabUrl(payload) {
  const url = sessionUrlForTab(payload?.tabId || payload);
  clipboard.writeText(url);
  return { ok: true, url };
}

async function openBrowserTabExternal(payload) {
  const url = sessionUrlForTab(payload?.tabId || payload);
  await shell.openExternal(url);
  return { ok: true, url };
}

async function runtimeWorkspaceForOrganization(workspaceId) {
  const state = await getState();
  const id = String(workspaceId || state.activeWorkspaceId || "");
  if (!state.workspaces.some((workspace) => workspace.id === id)) {
    throw new Error("找不到工作空间");
  }
  return ensureWorkspaceBrowserContext(
    id,
    getWorkspaceBrowserState(state, id, { defaultSites: DEFAULT_SITES }),
  );
}

function organizationTabRecords(workspace) {
  return Array.from(workspace.tabs.values()).map((tab) => ({
    ...tabSummary(tab, workspace.activeTabId),
    groupSortOrder: Number(tab.groupSortOrder) || 0,
  }));
}

function applyOrganizationTabRecords(workspace, records) {
  const byId = new Map((records || []).map((record) => [String(record.tabId), record]));
  const ordered = new Map();
  for (const record of records || []) {
    const runtime = workspace.tabs.get(String(record.tabId));
    if (!runtime) continue;
    runtime.tabGroupId = record.tabGroupId || null;
    runtime.groupSortOrder = Number(record.groupSortOrder) || 0;
    ordered.set(runtime.tabId, runtime);
  }
  for (const [tabId, runtime] of workspace.tabs) {
    if (!byId.has(tabId)) ordered.set(tabId, runtime);
  }
  workspace.tabs = ordered;
}

async function persistTabOrganization(workspace) {
  if (workspace.tabs.size) persistWorkspaceBrowserWorkspace(workspace);
  else await persistState();
  return emitWorkspaceBrowserState(workspace);
}

async function createTabGroupOperation(payload) {
  const workspace = await runtimeWorkspaceForOrganization(payload?.workspaceId);
  const tabIds = (Array.isArray(payload?.tabIds) ? payload.tabIds : [])
    .map(String)
    .filter((tabId) => workspace.tabs.has(tabId));
  const group = createTabGroup(cachedState.tabGroups, {
    workspaceId: workspace.workspaceId,
    name: payload?.name,
    colorKey: payload?.colorKey,
    iconKey: payload?.iconKey,
    lastActiveSessionId: tabIds.includes(workspace.activeTabId)
      ? workspace.activeTabId
      : tabIds[0] || null,
  });
  cachedState.tabGroups = [...cachedState.tabGroups, group];
  if (tabIds.length) {
    applyOrganizationTabRecords(
      workspace,
      assignTabsToGroup(organizationTabRecords(workspace), tabIds, group.id),
    );
  }
  const browserState = await persistTabOrganization(workspace);
  return { group, browserState };
}

async function updateTabGroupOperation(payload) {
  await getState();
  const groupId = String(payload?.groupId || "");
  const group = cachedState?.tabGroups?.find((candidate) => candidate.id === groupId && !candidate.deletedAt);
  if (!group) throw new Error("找不到页签组");
  const workspace = await runtimeWorkspaceForOrganization(group.workspaceId);
  cachedState.tabGroups = updateTabGroup(cachedState.tabGroups, groupId, payload?.patch || {});
  const browserState = await persistTabOrganization(workspace);
  return {
    group: cachedState.tabGroups.find((candidate) => candidate.id === groupId),
    browserState,
  };
}

async function assignTabsToGroupOperation(payload) {
  const workspace = await runtimeWorkspaceForOrganization(payload?.workspaceId);
  const tabIds = (Array.isArray(payload?.tabIds) ? payload.tabIds : [payload?.tabId])
    .filter(Boolean)
    .map(String);
  if (!tabIds.length || tabIds.some((tabId) => !workspace.tabs.has(tabId))) {
    throw new Error("找不到要分组的页签");
  }
  const groupId = payload?.groupId ? String(payload.groupId) : null;
  if (groupId && !tabGroupsForWorkspace(workspace.workspaceId).some((group) => group.id === groupId)) {
    throw new Error("目标分组不属于当前空间");
  }
  applyOrganizationTabRecords(
    workspace,
    assignTabsToGroup(organizationTabRecords(workspace), tabIds, groupId),
  );
  if (groupId) {
    cachedState.tabGroups = updateTabGroup(cachedState.tabGroups, groupId, {
      lastActiveSessionId: tabIds.includes(workspace.activeTabId)
        ? workspace.activeTabId
        : tabIds[0],
    });
  }
  return persistTabOrganization(workspace);
}

async function reorderBrowserTabsOperation(payload) {
  const workspace = await runtimeWorkspaceForOrganization(payload?.workspaceId);
  const requestedIds = Array.isArray(payload?.tabIds) ? payload.tabIds.map(String) : [];
  if (requestedIds.length !== workspace.tabs.size || requestedIds.some((id) => !workspace.tabs.has(id))) {
    throw new Error("页签排序数据不完整");
  }
  applyOrganizationTabRecords(
    workspace,
    reorderTabs(organizationTabRecords(workspace), requestedIds),
  );
  return persistTabOrganization(workspace);
}

async function reorderTabGroupsOperation(payload) {
  const workspace = await runtimeWorkspaceForOrganization(payload?.workspaceId);
  const currentIds = tabGroupsForWorkspace(workspace.workspaceId).map((group) => group.id);
  const requestedIds = Array.isArray(payload?.groupIds) ? payload.groupIds.map(String) : [];
  if (requestedIds.length !== currentIds.length || currentIds.some((id) => !requestedIds.includes(id))) {
    throw new Error("分组排序数据不完整");
  }
  cachedState.tabGroups = reorderGroups(
    cachedState.tabGroups,
    workspace.workspaceId,
    requestedIds,
  );
  return persistTabOrganization(workspace);
}

async function mergeTabGroupsOperation(payload) {
  await getState();
  const sourceGroupId = String(payload?.sourceGroupId || "");
  const targetGroupId = String(payload?.targetGroupId || "");
  const source = cachedState?.tabGroups?.find((group) => group.id === sourceGroupId && !group.deletedAt);
  const target = cachedState?.tabGroups?.find((group) => group.id === targetGroupId && !group.deletedAt);
  if (!source || !target) throw new Error("找不到要合并的分组");
  if (source.workspaceId !== target.workspaceId) {
    throw new Error("不同工作空间的分组不能直接合并；请先明确移动页签的目标空间");
  }
  const workspace = await runtimeWorkspaceForOrganization(source.workspaceId);
  const result = mergeTabGroups(
    cachedState.tabGroups,
    organizationTabRecords(workspace),
    sourceGroupId,
    targetGroupId,
  );
  cachedState.tabGroups = result.groups;
  applyOrganizationTabRecords(workspace, result.tabs);
  lastTabGroupMergeUndo = result.undo;
  return { browserState: await persistTabOrganization(workspace), canUndo: true };
}

async function undoTabGroupMergeOperation() {
  await getState();
  if (!lastTabGroupMergeUndo) throw new Error("没有可撤销的分组合并");
  const workspace = await runtimeWorkspaceForOrganization(lastTabGroupMergeUndo.workspaceId);
  const result = undoTabGroupMerge(
    cachedState.tabGroups,
    organizationTabRecords(workspace),
    lastTabGroupMergeUndo,
  );
  cachedState.tabGroups = result.groups;
  applyOrganizationTabRecords(workspace, result.tabs);
  lastTabGroupMergeUndo = null;
  return persistTabOrganization(workspace);
}

async function deleteEmptyTabGroupOperation(payload) {
  await getState();
  const groupId = String(payload?.groupId || payload || "");
  const group = cachedState?.tabGroups?.find((candidate) => candidate.id === groupId && !candidate.deletedAt);
  if (!group) throw new Error("找不到页签组");
  const workspace = await runtimeWorkspaceForOrganization(group.workspaceId);
  if (Array.from(workspace.tabs.values()).some((tab) => tab.tabGroupId === groupId)) {
    throw new Error("只能删除空分组；请先移出或关闭其中页签");
  }
  const now = new Date().toISOString();
  cachedState.tabGroups = cachedState.tabGroups.map((candidate) => candidate.id === groupId
    ? { ...candidate, deletedAt: now, updatedAt: now }
    : candidate);
  return persistTabOrganization(workspace);
}

async function ungroupTabGroupOperation(payload) {
  await getState();
  const groupId = String(payload?.groupId || payload || "");
  const group = cachedState?.tabGroups?.find((candidate) => candidate.id === groupId && !candidate.deletedAt);
  if (!group) throw new Error("找不到页签组");
  const workspace = await runtimeWorkspaceForOrganization(group.workspaceId);
  const tabIds = Array.from(workspace.tabs.values())
    .filter((tab) => tab.tabGroupId === groupId)
    .map((tab) => tab.tabId);
  applyOrganizationTabRecords(
    workspace,
    assignTabsToGroup(organizationTabRecords(workspace), tabIds, null),
  );
  return persistTabOrganization(workspace);
}

async function closeTabGroupOperation(payload) {
  await getState();
  const groupId = String(payload?.groupId || payload || "");
  const group = cachedState?.tabGroups?.find((candidate) => candidate.id === groupId && !candidate.deletedAt);
  if (!group) throw new Error("找不到页签组");
  const workspace = await runtimeWorkspaceForOrganization(group.workspaceId);
  const candidates = Array.from(workspace.tabs.values()).filter((tab) => tab.tabGroupId === groupId);
  const closedTabIds = [];
  for (const tab of candidates) {
    const protection = await runtimeTabProtection(tab);
    if (protection.protected) {
      return {
        ok: false,
        closedTabIds,
        blocked: { tabId: tab.tabId, reason: protection.reason },
        browserState: emitWorkspaceBrowserState(workspace),
      };
    }
    await closeBrowserTab({ tabId: tab.tabId, force: true });
    closedTabIds.push(tab.tabId);
  }
  const now = new Date().toISOString();
  cachedState.tabGroups = cachedState.tabGroups.map((candidate) => candidate.id === groupId
    ? { ...candidate, deletedAt: now, updatedAt: now }
    : candidate);
  await persistState();
  return { ok: true, closedTabIds, browserState: emitWorkspaceBrowserState(workspace) };
}

async function suggestSiteTabGroupsOperation(payload) {
  const workspace = await runtimeWorkspaceForOrganization(payload?.workspaceId || payload);
  return {
    workspaceId: workspace.workspaceId,
    suggestions: new SiteFamilyRegistry().suggestions(organizationTabRecords(workspace)),
  };
}

async function duplicateTabReport(payload) {
  const workspace = await runtimeWorkspaceForOrganization(payload?.workspaceId || payload);
  const groupsById = new Map(tabGroupsForWorkspace(workspace.workspaceId).map((group) => [group.id, group]));
  const detected = detectDuplicateTabs(organizationTabRecords(workspace), {
    activeTabId: workspace.activeTabId,
  });
  for (const exact of detected.exact) {
    exact.tabs = await Promise.all(exact.tabs.map(async (item) => {
      const runtime = workspace.tabs.get(item.tabId);
      const protection = await runtimeTabProtection(runtime);
      return {
        ...item,
        groupName: groupsById.get(item.tabGroupId)?.name || "未分组",
        audible: Boolean(runtime?.view?.webContents?.isCurrentlyAudible?.()),
        downloading: Boolean(runtime?.view && downloadManager?.hasActiveDownload(runtime.view.webContents.id)),
        unsavedRisk: Boolean(protection.protected),
        protectionReason: protection.reason || "",
      };
    }));
  }
  return { workspaceId: workspace.workspaceId, ...detected };
}

async function resolveDuplicateTabsOperation(payload) {
  const keeper = findRuntimeTab(payload?.keeperTabId);
  if (!keeper) throw new Error("找不到要保留的页签");
  const keeperUrl = normalizeComparableTabUrl(runtimeTabURL(keeper.tab));
  const closeTabIds = (Array.isArray(payload?.closeTabIds) ? payload.closeTabIds : []).map(String);
  const closedTabIds = [];
  for (const tabId of closeTabIds) {
    const found = findRuntimeTab(tabId);
    if (!found || found.workspace !== keeper.workspace) throw new Error("重复页签必须属于同一工作空间");
    if (!keeperUrl || normalizeComparableTabUrl(runtimeTabURL(found.tab)) !== keeperUrl) {
      throw new Error("所选页签不是完全重复 URL");
    }
    const protection = await runtimeTabProtection(found.tab);
    if (protection.protected) {
      return {
        ok: false,
        closedTabIds,
        blocked: { tabId, reason: protection.reason },
        browserState: emitWorkspaceBrowserState(keeper.workspace),
      };
    }
    await closeBrowserTab({ tabId, force: true });
    closedTabIds.push(tabId);
  }
  return {
    ok: true,
    closedTabIds,
    browserState: emitWorkspaceBrowserState(keeper.workspace),
  };
}

function showBrowserTabContextMenu(event, payload) {
  const found = findRuntimeTab(payload?.tabId || payload);
  if (!found) throw new Error("找不到网页标签");
  const owner = BrowserWindow.fromWebContents(event.sender);
  if (!owner || owner.isDestroyed()) return Promise.resolve({ action: null });

  const source = found.tab;
  const liveTitle = source.view && !source.view.webContents.isDestroyed()
    ? source.view.webContents.getTitle()
    : "";
  const title = String(liveTitle || source.browserState.title || "当前页签")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 72);
  const groups = tabGroupsForWorkspace(source.workspaceId);
  const currentGroup = groups.find((group) => group.id === source.tabGroupId) || null;

  return new Promise((resolve) => {
    let selectedAction = null;
    const select = (action) => {
      selectedAction = action;
    };
    const menu = Menu.buildFromTemplate([
      { label: title || "当前页签", enabled: false },
      { type: "separator" },
      { label: "复制页签", click: () => select("duplicate") },
      { label: "复制页面链接", click: () => select("copy-url") },
      { label: "在外部浏览器打开", click: () => select("open-external") },
      {
        label: source.detached ? "合回空间" : "在独立窗口打开",
        click: () => select(source.detached ? "reattach" : "detach"),
      },
      {
        label: source.view?.webContents?.isAudioMuted?.() ? "取消静音" : "静音页签",
        enabled: Boolean(source.view && !source.view.webContents.isDestroyed()),
        click: () => select("toggle-mute"),
      },
      { type: "separator" },
      {
        label: "开启或退出画中画",
        enabled: Boolean(source.view && !source.view.webContents.isDestroyed()),
        click: () => {
          select("toggle-picture-in-picture");
          void browserMediaCapabilityService.togglePictureInPicture(
            source.view.webContents,
            { x: 0, y: 0 },
          );
        },
      },
      {
        label: "视频全屏",
        enabled: Boolean(source.view && !source.view.webContents.isDestroyed()),
        click: () => {
          select("toggle-video-fullscreen");
          void browserMediaCapabilityService.toggleVideoFullscreen(
            source.view.webContents,
            { x: 0, y: 0 },
          );
        },
      },
      { type: "separator" },
      {
        label: "添加到分组",
        submenu: [
          { label: "新建分组…", click: () => select("new-group") },
          ...(groups.length ? [{ type: "separator" }] : []),
          ...groups.map((group) => ({
            label: `${group.name}${group.id === currentGroup?.id ? " ✓" : ""}`,
            enabled: group.id !== currentGroup?.id,
            click: () => select(`assign-group:${group.id}`),
          })),
        ],
      },
      { label: "从分组移除", enabled: Boolean(currentGroup), click: () => select("remove-group") },
      { label: "将相同站点页签分组…", click: () => select("suggest-site-group") },
      { label: "整理重复页签…", click: () => select("organize-duplicates") },
      { type: "separator" },
      { label: source.keepRunning ? "取消保持运行" : "保持运行", click: () => select(source.keepRunning ? "allow-sleep" : "keep-running") },
      { label: "立即休眠", enabled: source !== activeBrowserContext() && !source.detached && Boolean(source.view), click: () => select("suspend") },
      { type: "separator" },
      {
        label: "恢复最近关闭的页签",
        accelerator: "CommandOrControl+Shift+T",
        enabled: Boolean(cachedState?.recentlyClosedTabs?.length),
        click: () => select("restore-recently-closed"),
      },
      { label: "关闭页签", click: () => select("close") },
    ]);
    menu.popup({
      window: owner,
      callback: () => resolve({ action: selectedAction, tabId: source.tabId }),
    });
  });
}

function showBrowserTabGroupContextMenu(event, payload) {
  const groupId = String(payload?.groupId || payload || "");
  const group = cachedState?.tabGroups?.find((candidate) => candidate.id === groupId && !candidate.deletedAt);
  if (!group) throw new Error("找不到页签组");
  const owner = BrowserWindow.fromWebContents(event.sender);
  if (!owner || owner.isDestroyed()) return Promise.resolve({ action: null });
  const groups = tabGroupsForWorkspace(group.workspaceId);
  const workspace = workspaceBrowserContexts.get(group.workspaceId);
  const tabCount = workspace
    ? Array.from(workspace.tabs.values()).filter((tab) => tab.tabGroupId === group.id).length
    : 0;
  return new Promise((resolve) => {
    let selectedAction = null;
    const select = (action) => {
      selectedAction = action;
    };
    const menu = Menu.buildFromTemplate([
      { label: `${group.name} · ${tabCount} 个页签`, enabled: false },
      { type: "separator" },
      { label: "重命名与修改标识…", click: () => select("edit") },
      { label: group.collapsed ? "展开分组" : "折叠分组", click: () => select("toggle") },
      { label: "将全部页签移出分组", enabled: tabCount > 0, click: () => select("ungroup") },
      {
        label: "合并到其他分组",
        enabled: groups.length > 1,
        submenu: groups
          .filter((candidate) => candidate.id !== group.id)
          .map((candidate) => ({
            label: candidate.name,
            click: () => select(`merge-group:${candidate.id}`),
          })),
      },
      { label: "撤销上次分组合并", click: () => select("undo-merge") },
      { type: "separator" },
      { label: "关闭分组中的页签", enabled: tabCount > 0, click: () => select("close-group") },
      { label: "删除空分组", enabled: tabCount === 0, click: () => select("delete-empty") },
    ]);
    menu.popup({
      window: owner,
      callback: () => resolve({ action: selectedAction, groupId: group.id }),
    });
  });
}

function showAddressContextMenu(event) {
  const owner = BrowserWindow.fromWebContents(event.sender);
  if (!owner || owner.isDestroyed()) return Promise.resolve({ action: null });
  const context = activeBrowserContext();
  return new Promise((resolve) => {
    let selectedAction = null;
    const menu = Menu.buildFromTemplate([
      { label: "撤销", role: "undo" },
      { type: "separator" },
      { label: "剪切", role: "cut" },
      { label: "复制", role: "copy" },
      { label: "粘贴", role: "paste" },
      {
        label: "粘贴并转到",
        enabled: Boolean(context && clipboard.readText().trim()),
        click: () => {
          selectedAction = "paste-and-go";
          const pasted = clipboard.readText();
          void browserActionForContext(context, "navigate", pasted).catch((error) => {
            emitBrowserNotice(error?.message || "无法打开剪贴板内容", "error");
          });
        },
      },
      { type: "separator" },
      { label: "全选", role: "selectAll" },
    ]);
    menu.popup({
      window: owner,
      callback: () => resolve({ action: selectedAction }),
    });
  });
}

async function duplicateSiteTab(payload) {
  const state = await getState();
  const site = state.sites.find(
    (candidate) => candidate.id === String(payload?.siteId || payload || ""),
  );
  if (!site) throw new Error("找不到要复制的站点");
  const workspace = await workspaceForExplicitDuplicate(site.workspaceId);
  const tab = await createRuntimeBrowserTab(workspace, {
    siteId: site.id,
    browserProfileId: site.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
    title: site.name,
    url: site.url,
    homeURL: site.url,
    allowDuplicate: true,
  });
  await markSiteOpened(site.id);
  return selectBrowserTab({ tabId: tab.tabId, bounds: payload?.bounds });
}

async function openSiteById(siteId, bounds) {
  let state = await getState();
  let site = state.sites.find((item) => item.id === String(siteId || ""));
  if (!site) throw new Error("找不到要打开的站点");
  if (state.activeWorkspaceId !== site.workspaceId) {
    const switched = setActiveWorkspaceInState(state, site.workspaceId, {
      defaultSites: DEFAULT_SITES,
    });
    cachedState = switched.state;
    void persistState().catch((error) => console.error("Unable to persist workspace switch:", error?.message || error));
    if (site.openMode === "external") {
      await activateWorkspaceBrowserContext(site.workspaceId, { bounds });
    }
    state = cachedState;
    site = state.sites.find((item) => item.id === String(siteId || ""));
  }
  site.lastOpenedAt = new Date().toISOString();
  void persistState().catch((error) => console.error("Unable to persist site activity:", error?.message || error));
  if (site.openMode === "external") {
    await shell.openExternal(site.url);
    return {
      state: cachedState,
      site,
      mode: "external",
      browserState:
        activeWorkspaceBrowserContext()?.browserState ||
        emptyBrowserState(site.workspaceId),
    };
  }
  const nextBrowserState = await showBrowser({
    siteId: site.id,
    url: site.url,
    bounds,
  });
  return {
    state: cachedState,
    site,
    mode: "internal",
    browserState: nextBrowserState,
  };
}

async function openSiteGroup(payload = {}) {
  const plan = planSiteGroupOpen(await getState(), payload);
  const result = {
    workspaceId: plan.workspaceId,
    groupId: plan.groupId,
    opened: 0,
    reused: 0,
    deferred: 0,
    skipped: plan.skipped,
    errors: [],
    tabIds: [],
  };
  if (!plan.sites.length) return {
    ...result,
    state: cachedState,
    browserState: activeWorkspaceBrowserContext()?.browserState || emptyBrowserState(cachedState.activeWorkspaceId),
  };
  await switchStoredActiveWorkspace(plan.workspaceId, { deferPersist: true });
  if (activeBrowserWorkspaceId !== plan.workspaceId) {
    await activateWorkspaceBrowserContext(plan.workspaceId, {
      attach: false, restore: false, emitEmptyState: false,
    });
  }
  const workspace = ensureWorkspaceBrowserContext(plan.workspaceId,
    getWorkspaceBrowserState(cachedState, plan.workspaceId, { defaultSites: DEFAULT_SITES }));
  for (const site of plan.sites) {
    try {
      let tab = findDuplicateRuntimeTab(workspace, site.id, site.url);
      if (tab) result.reused += 1;
      else {
        // Register the remaining pages without creating Chromium views. They
        // load only when selected, and the whole batch is persisted once.
        tab = await createRuntimeBrowserTab(workspace, {
          siteId: site.id,
          browserProfileId: site.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
          title: site.name,
          url: site.url,
          homeURL: site.url,
          activate: false,
          persist: false,
        });
        result.opened += 1;
      }
      result.tabIds.push(tab.tabId);
      const storedSite = cachedState.sites.find((item) => item.id === site.id);
      if (storedSite) storedSite.lastOpenedAt = new Date().toISOString();
    } catch {
      result.errors.push({ siteId: site.id, name: site.name, message: "无法加入这个站点，请检查网址后重试" });
    }
  }
  let nextBrowserState = browserStateForWorkspace(workspace);
  if (result.tabIds.length) {
    nextBrowserState = await selectBrowserTab({ tabId: result.tabIds[0], bounds: payload.bounds });
    result.deferred = result.tabIds.filter((id) => !liveViewContents(workspace.tabs.get(id)?.view)).length;
  } else persistWorkspaceBrowserWorkspace(workspace);
  await persistState();
  return { ...result, state: cachedState, browserState: nextBrowserState };
}

async function browserActionForContext(context, action, value) {
  if (!context?.view || context.view.webContents.isDestroyed()) {
    if (context && isSafeWebUrl(context.browserState.url)) {
      if (action === "reload") {
        ensureRuntimeTabView(context, { url: context.browserState.url, forceURL: true });
        if (context.detached && context.detachedWindow) attachSiteViewToDetached(context);
        else attachSiteView(context);
      } else if (action === "external") {
        await shell.openExternal(context.browserState.url);
      }
    }
    return context?.browserState || null;
  }
  const contents = context.view.webContents;
  const navigation = contents.navigationHistory;
  switch (action) {
    case "back":
      if (navigation.canGoBack()) navigation.goBack();
      break;
    case "forward":
      if (navigation.canGoForward()) navigation.goForward();
      break;
    case "reload":
      {
        const currentUrl = contents.getURL();
        if ((context.browserState.navigationStopped || !isSafeWebUrl(currentUrl) || (context.browserState.error && currentUrl !== context.browserState.url)) && isSafeWebUrl(context.browserState.url)) {
          ensureRuntimeTabView(context, { url: context.browserState.url, forceURL: true });
          break;
        }
        const returnUrl = zohoDeskAuthReturnUrl(currentUrl);
        if (isZohoDeskTicketListUrl(currentUrl)) {
          const handled = await refreshZohoDeskTicketList(contents);
          if (!handled) {
            compactBrowserState({
              loading: false,
              error: "未找到 Zoho 页面内刷新按钮，请稍后重试",
            }, context);
          }
        } else if (returnUrl || isZohoDeskUrl(currentUrl)) {
          compactBrowserState({ loading: true, error: "" }, context);
          await loadUrlAllowingRedirectAbort(contents, returnUrl || currentUrl);
        } else {
          contents.reload();
        }
      }
      break;
    case "stop":
      context.navigationRequestId = (context.navigationRequestId || 0) + 1;
      context.pendingNavigation = null;
      context.pendingNavigationRequest = null;
      compactBrowserState({ loading: false, navigationStopped: true }, context);
      contents.stop();
      if (context.navigationTraceId) completeNavigationPerformanceTrace(context);
      break;
    case "home":
      if (isSafeWebUrl(context.currentHomeUrl)) {
        compactBrowserState({ loading: true, error: "" }, context);
        await loadUrlAllowingRedirectAbort(contents, context.currentHomeUrl);
      }
      break;
    case "navigate":
      {
      const target = resolveSearchInput(value);
      if (target.kind === "external") {
        await getBrowserServices().externalProtocol.open(
          target.url,
          browserOwnerWindow(context),
        );
        break;
      }
      await navigateBrowserContextToTarget(context, target);
      break;
      }
    case "zoom-in":
      contents.setZoomFactor(Math.min(1.5, contents.getZoomFactor() + 0.1));
      break;
    case "zoom-out":
      contents.setZoomFactor(Math.max(0.7, contents.getZoomFactor() - 0.1));
      break;
    case "zoom-reset":
      contents.setZoomFactor(1);
      break;
    case "external":
      {
        const targetUrl = context.browserState.loading || context.browserState.error || context.browserState.navigationStopped
          ? context.browserState.url : contents.getURL();
        if (isSafeWebUrl(targetUrl)) await shell.openExternal(targetUrl);
      }
      break;
    case "toggle-mute":
      contents.setAudioMuted(!contents.isAudioMuted());
      compactBrowserState({
        muted: contents.isAudioMuted(),
        audible: contents.isCurrentlyAudible?.() || false,
      }, context);
      break;
    case "site-login": {
      const host = new URL(contents.getURL()).hostname;
      if (host === "nodeseek.com" || host.endsWith(".nodeseek.com")) {
        await loadUrlAllowingRedirectAbort(
          contents,
          "https://www.nodeseek.com/signIn.html",
        );
      } else if (host === "forum.naixi.net") {
        await loadUrlAllowingRedirectAbort(
          contents,
          "https://forum.naixi.net/member.php?mod=logging&action=login",
        );
      }
      break;
    }
    case "repair-network":
      return repairCurrentSiteNetwork(context);
    case "reset-site-session":
      return resetNodeSeekSession(context);
    case "repair-sap-session":
      return repairSapSession(context);
    default:
      break;
  }
  compactBrowserState({}, context);
  return context.browserState;
}

async function browserAction(action, value) {
  const workspace = activeWorkspaceBrowserContext();
  const context = activeBrowserContext(workspace);
  await browserActionForContext(context, action, value);
  return workspace ? emitWorkspaceBrowserState(workspace) : emptyBrowserState(activeBrowserWorkspaceId);
}

function toggleBrowserTabMute(payload) {
  const found = findRuntimeTab(payload?.tabId || payload);
  const contents = found?.tab?.view?.webContents;
  if (!contents || contents.isDestroyed()) throw new Error("当前页签尚未载入，无法切换静音");
  contents.setAudioMuted(!contents.isAudioMuted());
  compactBrowserState({
    muted: contents.isAudioMuted(),
    audible: contents.isCurrentlyAudible?.() || false,
  }, found.tab);
  return {
    tabId: found.tab.tabId,
    muted: contents.isAudioMuted(),
    browserState: emitWorkspaceBrowserState(found.workspace),
  };
}

function applyDetachedViewBounds(tab) {
  const win = tab?.detachedWindow;
  if (!tab?.view || !win || win.isDestroyed()) return;
  const bounds = win.getContentBounds();
  if (tab.htmlFullscreenActive) {
    tab.view.setBounds({
      x: 0,
      y: 0,
      width: Math.max(120, bounds.width),
      height: Math.max(120, bounds.height),
    });
    return;
  }
  tab.view.setBounds({
    x: 0,
    y: DETACHED_HEADER_HEIGHT,
    width: Math.max(120, bounds.width),
    height: Math.max(120, bounds.height - DETACHED_HEADER_HEIGHT),
  });
}

function attachSiteViewToDetached(tab) {
  const win = tab?.detachedWindow;
  if (!tab?.view || !win || win.isDestroyed()) return;
  if (tab.viewOwner !== "none") detachSiteViewFromOwner(tab);
  win.contentView.addChildView(tab.view);
  tab.viewOwner = "detached";
  tab.attached = true;
  tab.detached = true;
  getBrowserExtensionManager().selectTab(tab.browserProfileId, tab.view.webContents);
  tab.runtimeState?.transition("active", "detached-window");
  applyDetachedViewBounds(tab);
  void installCompanionPageWidget(tab);
}

function closeDetachedWindow(tab, mode = "close") {
  const win = tab?.detachedWindow;
  if (!win) {
    if (tab) tab.detached = false;
    return;
  }
  tab.detachedCloseMode = mode;
  detachSiteViewFromOwner(tab);
  tab.detachedWindow = null;
  tab.detached = false;
  if (!win.isDestroyed()) win.destroy();
  tab.detachedCloseMode = "";
}

function detachedWindowOptions(value = {}) {
  const width = Math.max(720, Math.round(Number(value.width) || 1120));
  const height = Math.max(520, Math.round(Number(value.height) || 760));
  const options = { width, height };
  if (Number.isFinite(Number(value.x))) options.x = Math.round(Number(value.x));
  if (Number.isFinite(Number(value.y))) options.y = Math.round(Number(value.y));
  return options;
}

async function detachBrowserTab(payload) {
  const found = findRuntimeTab(payload?.tabId || payload);
  if (!found) throw new Error("找不到要拆出的网页标签");
  const { workspace, tab } = found;
  if (tab.detached && tab.detachedWindow && !tab.detachedWindow.isDestroyed()) {
    tab.detachedWindow.show();
    tab.detachedWindow.focus();
    return {
      ...emitWorkspaceBrowserState(workspace),
      tabId: tab.tabId,
      webContentsId: tab.view?.webContents.id || null,
      detachedWindowId: tab.detachedWindow.id,
    };
  }
  await ensureRuntimeTabView(tab);
  removeTabFromBrowserSplit(tab);
  const previous = activeBrowserContext(workspace);
  if (previous && previous !== tab) detachSiteView(previous);
  workspace.activeTabId = tab.tabId;
  detachSiteViewFromOwner(tab);
  tab.attachRequested = false;
  tab.detached = true;

  const win = new BrowserWindow({
    ...detachedWindowOptions(payload?.windowBounds),
    icon: APP_ICON,
    minWidth: 720,
    minHeight: 520,
    show: false,
    autoHideMenuBar: true,
    title: `${tab.browserState.title || "独立页面"} · 栖页`,
    backgroundColor: "#f8f7f4",
    webPreferences: {
      preload: path.join(__dirname, "detached-preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  tab.detachedWindow = win;
  tab.detachedCloseMode = "";
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
  });
  win.on("resize", () => applyDetachedViewBounds(tab));
  win.on("enter-full-screen", () => { applyDetachedViewBounds(tab); companionRuntimeService?.tick(); });
  win.on("leave-full-screen", () => { applyDetachedViewBounds(tab); companionRuntimeService?.tick(); });
  win.on("close", (event) => {
    if (tab.detachedCloseMode) return;
    event.preventDefault();
    void closeBrowserTab({ tabId: tab.tabId });
  });
  win.on("closed", () => {
    if (tab.detachedWindow === win) tab.detachedWindow = null;
  });

  await win.loadFile(path.join(PROJECT_ROOT, "renderer", "detached.html"));
  if (tab.detachedWindow !== win || win.isDestroyed() || !tab.detached) {
    return emitWorkspaceBrowserState(workspace);
  }
  attachSiteViewToDetached(tab);
  win.show();
  win.focus();
  persistWorkspaceBrowserWorkspace(workspace);
  const nextState = emitWorkspaceBrowserState(workspace);
  sendDetachedTabState(tab);
  return {
    ...nextState,
    tabId: tab.tabId,
    webContentsId: tab.view.webContents.id,
    detachedWindowId: win.id,
  };
}

async function reattachBrowserTab(payload) {
  const found = findRuntimeTab(payload?.tabId || payload);
  if (!found) throw new Error("找不到要合回的网页标签");
  const { workspace, tab } = found;
  const webContentsId = tab.view?.webContents.id || null;
  if (tab.detached) closeDetachedWindow(tab, "reattach");
  await switchStoredActiveWorkspace(workspace.workspaceId);
  if (activeBrowserWorkspaceId !== workspace.workspaceId) {
    await activateWorkspaceBrowserContext(workspace.workspaceId, {
      attach: false,
      restore: false,
    });
  }
  const previous = activeBrowserContext(workspace);
  if (previous && previous !== tab) detachSiteView(previous);
  workspace.activeTabId = tab.tabId;
  tab.detached = false;
  tab.attachRequested = true;
  await ensureRuntimeTabView(tab);
  if (activeBrowserWorkspaceId === workspace.workspaceId) {
    attachSiteView(tab);
    if (payload?.bounds) applySiteViewBounds(payload.bounds, tab);
  }
  persistWorkspaceBrowserWorkspace(workspace);
  return {
    ...emitWorkspaceBrowserState(workspace),
    tabId: tab.tabId,
    webContentsId,
    detachedWindowId: null,
  };
}

function focusDetachedBrowserTab(payload) {
  const found = findRuntimeTab(payload?.tabId || payload);
  if (!found) throw new Error("找不到已拆出的网页标签");
  const { workspace, tab } = found;
  if (!tab.detached || !tab.detachedWindow || tab.detachedWindow.isDestroyed()) {
    throw new Error("这个标签当前没有独立窗口");
  }
  if (workspace.workspaceId === activeBrowserWorkspaceId) {
    const previous = activeBrowserContext(workspace);
    if (previous && previous !== tab) detachSiteView(previous);
  }
  workspace.activeTabId = tab.tabId;
  tab.detachedWindow.show();
  tab.detachedWindow.focus();
  persistWorkspaceBrowserWorkspace(workspace);
  return emitWorkspaceBrowserState(workspace);
}

async function closeBrowserTab(payload) {
  const found = findRuntimeTab(payload?.tabId || payload);
  if (!found) throw new Error("找不到要关闭的网页标签");
  const { workspace, tab } = found;
  return tabCloseProtection.close(tab, async () => {
  if (payload?.force !== true) {
    let protection = await runtimeTabProtection(tab);
    while (protection.timedOut === true && payload?.userInitiated === true) {
      if (workspaceBrowserContexts.get(workspace.workspaceId) !== workspace || workspace.tabs.get(tab.tabId) !== tab) {
        throw new Error("这个网页标签已关闭或所属空间已更新");
      }
      const owner = mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
      const options = {
        type: "warning",
        title: "网页暂未响应",
        message: "关闭检查已等待 3 秒，这个网页仍未响应",
        detail: "可以继续等待网页恢复，或仅强制关闭这个页签。强制关闭会丢失此页未保存的内容；已保存的登录状态会保留。关闭后可在“最近关闭”中重新打开。",
        buttons: ["继续等待", "强制关闭此页签", "取消"],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
      };
      const confirmation = owner
        ? await dialog.showMessageBox(owner, options)
        : await dialog.showMessageBox(options);
      if (workspaceBrowserContexts.get(workspace.workspaceId) !== workspace || workspace.tabs.get(tab.tabId) !== tab) {
        throw new Error("这个网页标签已关闭或所属空间已更新");
      }
      if (confirmation.response === 1) { protection = { protected: false }; break; }
      if (confirmation.response !== 0) {
        return { ...emitWorkspaceBrowserState(workspace), closeCancelled: true, closeBlockedReason: protection.reason };
      }
      protection = await runtimeTabProtection(tab);
    }
    let decision = tabCloseDecision({
      protection,
      userInitiated: payload?.userInitiated === true,
    });
    if (decision.action === "block") {
      throw new Error(`页面暂不能关闭：${decision.reason}`);
    }
    if (decision.action === "confirm") {
      const owner = mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
      const options = {
        type: "warning",
        title: "关闭页签",
        message: "这个页签可能有尚未完成的操作",
        detail: `原因：${decision.reason}。关闭后可能中断下载或丢失未保存内容。`,
        buttons: ["仍要关闭", "取消"],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      };
      const confirmation = owner
        ? await dialog.showMessageBox(owner, options)
        : await dialog.showMessageBox(options);
      decision = tabCloseDecision({
        protection,
        userInitiated: true,
        confirmed: confirmation.response === 0,
      });
      if (decision.action !== "close") {
        return {
          ...emitWorkspaceBrowserState(workspace),
          closeCancelled: true,
          closeBlockedReason: decision.reason,
        };
      }
    }
  }
  if (workspaceBrowserContexts.get(workspace.workspaceId) !== workspace || workspace.tabs.get(tab.tabId) !== tab) {
    throw new Error("这个网页标签已关闭或所属空间已更新");
  }
  // Protection and confirmation can await user input. Read the latest display
  // intent here: closing a hidden/background tab must not reveal a native view.
  // attachRequested also preserves the browser route after its view crashes.
  const revealFallback = workspace.workspaceId === activeBrowserWorkspaceId &&
    workspace.activeTabId === tab.tabId && !tab.detached &&
    (tab.viewOwner === "main" || tab.attachRequested === true);
  const orderedTabs = Array.from(workspace.tabs.values());
  const closedIndex = orderedTabs.findIndex((item) => item === tab);
  const recentlyClosed = rememberRecentlyClosedBrowserTab(workspace, tab, closedIndex);
  closeDetachedWindow(tab, "close");
  destroySiteView(tab);
  workspace.tabs.delete(tab.tabId);
  if (workspace.activeTabId === tab.tabId) {
    const remaining = Array.from(workspace.tabs.values());
    workspace.activeTabId =
      remaining[Math.min(closedIndex, remaining.length - 1)]?.tabId || null;
  }
  persistWorkspaceBrowserWorkspace(workspace);
  scheduleLifecycleEnforcement("tab-closed");
  const fallback = activeBrowserContext(workspace);
  if (
    revealFallback &&
    workspace.workspaceId === activeBrowserWorkspaceId &&
    fallback &&
    !fallback.detached
  ) {
    fallback.attachRequested = true;
    ensureRuntimeTabView(fallback);
    if (workspaceBrowserContexts.get(workspace.workspaceId) === workspace &&
        workspace.workspaceId === activeBrowserWorkspaceId &&
        activeBrowserContext(workspace) === fallback &&
        fallback.attachRequested && !fallback.detached) {
      attachSiteView(fallback);
      if (payload?.bounds) applySiteViewBounds(payload.bounds, fallback);
    }
  }
  return {
    ...emitWorkspaceBrowserState(workspace),
    recentlyClosedId: recentlyClosed?.id || null,
  };
  });
}

function rememberRecentlyClosedBrowserTab(workspace, tab, closedIndex) {
  if (!cachedState || !workspace || !tab) return null;
  const url = runtimeTabURL(tab);
  if (!isSafeWebUrl(url)) return null;
  const now = new Date().toISOString();
  const storedSite = cachedState.sites.find(
    (site) => site.id === tab.currentSiteId && site.workspaceId === workspace.workspaceId,
  );
  const liveTitle = liveViewContents(tab.view)?.getTitle() || "";
  const activeGroup = cachedState.tabGroups?.find(
    (group) =>
      group.id === tab.tabGroupId &&
      group.workspaceId === workspace.workspaceId &&
      !group.deletedAt,
  );
  const record = {
    id: `closed-${randomUUID()}`,
    workspaceId: workspace.workspaceId,
    tabId: tab.tabId,
    siteId: storedSite?.id || null,
    browserProfileId: tab.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
    title: liveTitle || tab.browserState.title || storedSite?.name || "",
    url,
    normalizedUrl: normalizeUrl(url),
    homeURL:
      (isSafeWebUrl(tab.currentHomeUrl) && tab.currentHomeUrl) ||
      storedSite?.url ||
      url,
    favicon: tab.favicon || null,
    createdAt: tab.createdAt || now,
    lastActiveAt: tab.lastActiveAt || now,
    reliableContext: tab.reliableContext || null,
    keepRunning: tab.keepRunning === true,
    tabGroupId: activeGroup?.id || null,
    groupSortOrder: Number(tab.groupSortOrder) || 0,
    closedIndex: Math.max(0, Number(closedIndex) || 0),
    allowDuplicate: tab.allowDuplicate === true,
    closedAt: now,
  };
  cachedState.recentlyClosedTabs = [
    record,
    ...(Array.isArray(cachedState.recentlyClosedTabs) ? cachedState.recentlyClosedTabs : []),
  ].slice(0, MAX_RECENTLY_CLOSED_TABS);
  return record;
}

async function restoreRecentlyClosedBrowserTab(payload = {}) {
  const state = await getState();
  const records = Array.isArray(state.recentlyClosedTabs) ? state.recentlyClosedTabs : [];
  const requestedId = String(payload?.closedId || "").trim();
  const record = requestedId
    ? records.find((candidate) => candidate.id === requestedId)
    : records[0];
  if (!record) throw new Error("没有可恢复的最近关闭页签");
  const workspace = await workspaceForExplicitDuplicate(record.workspaceId);
  const site = cachedState.sites.find(
    (candidate) => candidate.id === record.siteId && candidate.workspaceId === record.workspaceId,
  );
  const group = cachedState.tabGroups?.find(
    (candidate) =>
      candidate.id === record.tabGroupId &&
      candidate.workspaceId === record.workspaceId &&
      !candidate.deletedAt,
  );
  const restoredTabId = findRuntimeTab(record.tabId) ? randomUUID() : record.tabId;
  const tab = await createRuntimeBrowserTab(workspace, {
    tabId: restoredTabId,
    siteId: site?.id || null,
    browserProfileId: record.browserProfileId || site?.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
    title: record.title,
    url: record.url,
    homeURL: record.homeURL || record.url,
    allowDuplicate: true,
    tabGroupId: group?.id || null,
    groupSortOrder: Number(record.groupSortOrder) || 0,
    reliableContext: record.reliableContext || null,
    createdAt: record.createdAt,
    lastActiveAt: record.lastActiveAt,
    favicon: record.favicon,
  });
  tab.keepRunning = record.keepRunning === true;
  cachedState.recentlyClosedTabs = records.filter((candidate) => candidate.id !== record.id);
  persistWorkspaceBrowserWorkspace(workspace);
  const restored = await selectBrowserTab({ tabId: tab.tabId, bounds: payload?.bounds });
  return {
    ...restored,
    state: cachedState,
    restoredClosedId: record.id,
    restoredToOriginalGroup: Boolean(group),
  };
}

function detachedTabForSender(sender) {
  if (!sender) return null;
  for (const workspace of workspaceBrowserContexts.values()) {
    for (const tab of workspace.tabs.values()) {
      if (tab.detachedWindow?.webContents === sender) return { workspace, tab };
    }
  }
  return null;
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCheckinScheduler() {
  if (!checkinScheduler) checkinScheduler = new DailyCheckinScheduler({
    runners: {
      naixi: performNaixiCheckin,
      nodeseek: async ({ signal }) => runNodeSeekCheckin({
        BrowserWindow,
        signal,
        siteSession: await waitForBrowserSession(NODESEEK_BROWSER_PROFILE_ID),
        onWindow: (win, previous) => { if (win || nodeSeekCheckinWindow === previous) nodeSeekCheckinWindow = win; },
      }),
    },
    getState,
    save: persistState,
    publish: (id, config) => {
      if (id === "naixi") traceCheckin("scheduler-published", { status: config.status });
      mainWindow?.webContents.send("automation:status", { [id]: config });
      const run = config.runs?.at(-1);
      const key = run && `${run.timestamp}:${run.status}:${run.errorCode || ""}`;
      if (run?.errorCode && diagnosticCheckinRuns.get(id) !== key) {
        diagnosticCheckinRuns.set(id, key);
        void getRuntimeDiagnostics().record({ type: "checkin", source: id, code: run.errorCode });
      }
    },
    onActive: (active) => usageTracker?.setBackgroundAutomation(active),
  });
  return checkinScheduler;
}

async function inspectNaixiPage(contents) {
  return contents.executeJavaScript(`(() => {
    const text = document.body?.innerText || "";
    const button = document.querySelector("#JD_sign") ||
      Array.from(document.querySelectorAll("a, button")).find((element) =>
        /^签到(?:$|\\s)/.test((element.textContent || "").trim())
      );
    const loginLink = Array.from(document.querySelectorAll("a")).some((link) => {
      const label = (link.textContent || "").trim();
      return label === "登录" && /logging|login|signin/i.test(link.href || "");
    });
    const signed = Boolean(document.querySelector(".btnvisted, .signvisted")) ||
      /您今天已经签到|您今日已经签到|您今日已经签过到|今日已签到|签到成功/.test(text);
    const unsigned = /您今天还没有签到|今日尚未签到|还没有签到/.test(text);
    const captcha = /验证码|请输入.*验证|seccode/i.test(text);
    let buttonUrl;
    try {
      buttonUrl = button?.href ? new URL(button.href, location.href) : undefined;
    } catch {
      buttonUrl = undefined;
    }
    const safeButtonUrl = Boolean(
      buttonUrl &&
      buttonUrl.origin === location.origin &&
      buttonUrl.pathname === "/plugin.php" &&
      buttonUrl.searchParams.get("id") === "k_misign:sign" &&
      buttonUrl.searchParams.get("operation") === "qiandao"
    );
    const formhash = document.querySelector('input[name="formhash"]')?.value ||
      (safeButtonUrl ? buttonUrl.searchParams.get("formhash") : "") || "";
    const needsLogin = /请先登录|登录后才能签到|您需要先登录/.test(text) ||
      (loginLink && !signed && (!button || !formhash));
    return {
      signed,
      unsigned,
      captcha,
      needsLogin,
      hasButton: Boolean(button),
      hasSafeButtonUrl: safeButtonUrl,
      formhash
    };
  })()`);
}

async function performNaixiCheckin({ manual = false, source = "manual", signal } = {}) {
  traceCheckin("runner-start");
  // The scheduler is the only writer of final status, including cancelled runs.
  const updateNaixiStatus = (patch) => { signal?.throwIfAborted(); traceCheckin("result-selected", { status: patch.status }); return patch; };
  const state = await getState();
  const config = state.automations.naixi;
  const today = localDateKey();
  if (!manual && !config.enabled) return config;
  if (!manual && config.lastSuccessDate === today) {
    return updateNaixiStatus({
      status: "success",
      message: "今天已经签到，无需重复操作",
    });
  }

  const startedAt = new Date().toISOString();
  await updateNaixiStatus({
    status: "running",
    message: source === "startup" ? "启动后正在检查今日签到" : "正在检查签到状态",
    lastRunAt: startedAt,
  });

  traceCheckin("session-wait");
  await waitForPersistentSiteSession();
  traceCheckin("session-ready");
  signal?.throwIfAborted();
  traceCheckin("window-create-begin");
  automationWindow = new BrowserWindow({
    width: 1100,
    height: 760,
    show: false,
    skipTaskbar: true,
    webPreferences: {
      partition: browserPartitionForProfile(DEFAULT_BROWSER_PROFILE_ID),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  const win = automationWindow;
  traceCheckin("window-created");
  win.once("closed", () => traceCheckin("window-closed"));
  win.webContents.once("destroyed", () => traceCheckin("contents-destroyed"));
  win.webContents.on("render-process-gone", (_event, details) => traceCheckin("renderer-gone", { exitCode: details.exitCode }));
  const abort = () => {
    traceCheckin("abort-requested");
    if (!win.isDestroyed()) {
      traceCheckin("window-destroy-begin");
      win.destroy();
      traceCheckin("window-destroy-return");
    }
  };
  signal?.addEventListener("abort", abort, { once: true });
  let loadTimer;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (!hasExpectedHost(url, "forum.naixi.net")) event.preventDefault();
  });

  try {
    traceCheckin("load-begin");
    await Promise.race([
      win.loadURL("https://forum.naixi.net/k_misign-sign.html"),
      new Promise((_, reject) =>
        { loadTimer = setTimeout(() => reject(new Error("签到页面加载超时")), 30000); },
      ),
    ]);
    traceCheckin("load-complete");
    await new Promise((resolve) => setTimeout(resolve, 1800));
    traceCheckin("settle-complete");
    signal?.throwIfAborted();
    if (!hasExpectedHost(win.webContents.getURL(), "forum.naixi.net")) {
      throw new Error("签到页面跳转到了非奶昔论坛地址，已停止操作");
    }
    traceCheckin("inspect-begin");
    let pageState = await inspectNaixiPage(win.webContents);
    traceCheckin("inspect-complete", pageState);

    if (pageState.signed) {
      return updateNaixiStatus({
        status: "success",
        message: "今天已经签到，无需重复操作",
        lastSuccessAt: new Date().toISOString(),
        lastSuccessDate: today,
      });
    }
    if (pageState.needsLogin) {
      return updateNaixiStatus({
        status: "needs-login",
        message: "登录状态已失效，请先在奶昔论坛重新登录",
      });
    }
    if (pageState.captcha) {
      return updateNaixiStatus({
        status: "needs-action",
        message: "签到出现验证码，已暂停自动操作",
      });
    }
    if (
      !pageState.hasButton ||
      !pageState.hasSafeButtonUrl ||
      !/^[A-Za-z0-9_-]{4,64}$/.test(pageState.formhash)
    ) {
      return updateNaixiStatus({
        status: "error",
        message: "签到页面结构已变化，未找到安全的签到入口",
      });
    }

    traceCheckin("submit-begin");
    const response = await submitNaixiInPage(win.webContents, pageState.formhash, signal);
    traceCheckin("submit-page-response", { httpStatus: response.status });
    const responseText = response.text;
    traceCheckin("submit-body");
    if (/验证码|seccode/i.test(responseText)) {
      return updateNaixiStatus({
        status: "needs-action",
        message: "签到接口要求验证码，已暂停自动操作",
      });
    }
    if (/请先登录|登录后/i.test(responseText)) {
      return updateNaixiStatus({
        status: "needs-login",
        message: "登录状态已失效，请先在奶昔论坛重新登录",
      });
    }
    if (!response.ok) {
      throw new Error(`签到接口返回 HTTP ${response.status}`);
    }

    signal?.throwIfAborted();
    traceCheckin("verify-load-begin");
    await win.loadURL("https://forum.naixi.net/k_misign-sign.html");
    traceCheckin("verify-load-complete");
    await new Promise((resolve) => setTimeout(resolve, 1500));
    signal?.throwIfAborted();
    traceCheckin("verify-inspect-begin");
    pageState = await inspectNaixiPage(win.webContents);
    traceCheckin("verify-inspect-complete", pageState);
    const responseConfirmed = /签到成功|已经签到|今日已签/.test(responseText);
    if (pageState.signed || responseConfirmed) {
      return updateNaixiStatus({
        status: "success",
        message: "自动签到成功",
        lastSuccessAt: new Date().toISOString(),
        lastSuccessDate: today,
      });
    }
    return updateNaixiStatus({
      status: "error",
      message: "签到请求已发送，但页面没有返回可确认的成功状态",
    });
  } catch (error) {
    traceCheckin("runner-error", { aborted: signal?.aborted === true });
    return updateNaixiStatus({
      status: "error",
      message: String(error?.message || "自动签到失败").slice(0, 300),
    });
  } finally {
    traceCheckin("cleanup-begin");
    clearTimeout(loadTimer);
    signal?.removeEventListener("abort", abort);
    if (!win.isDestroyed()) {
      traceCheckin("window-destroy-begin");
      win.destroy();
      traceCheckin("window-destroy-return");
    }
    if (automationWindow === win) automationWindow = undefined;
    traceCheckin("cleanup-complete");
  }
}

function runNaixiCheckin(options) {
  return getCheckinScheduler().run("naixi", options);
}

async function scheduleCheckinAutomations() {
  getCheckinScheduler().start();
}

async function updateNaixiAutomationSettings(input) {
  return getCheckinScheduler().update("naixi", input);
}

async function markSiteOpened(siteId) {
  const state = await getState();
  const site = state.sites.find((item) => item.id === String(siteId || ""));
  if (!site) return;
  site.lastOpenedAt = new Date().toISOString();
  void persistState().catch((error) => console.error("Unable to persist site activity:", error?.message || error));
}

function currentStoredSite(state) {
  if (!currentSiteId) return null;
  const site = state.sites.find((item) => item.id === currentSiteId);
  if (!site || !siteView || siteView.webContents.isDestroyed()) return null;
  try {
    const currentHost = new URL(siteView.webContents.getURL()).hostname.toLowerCase();
    const storedHost = new URL(site.url).hostname.toLowerCase();
    return currentHost === storedHost ? site : null;
  } catch {
    return null;
  }
}

async function savePageAsSite(input) {
  const state = await getState();
  let result = addSiteToState(state, input, { defaultSites: DEFAULT_SITES });
  if (result.existed) {
    const assistantIds = Array.from(
      new Set([...(result.site.assistantIds || []), ...(input.assistantIds || [])]),
    );
    result = updateSiteInState(
      result.state,
      {
        id: result.site.id,
        pinned: input.pinned ? true : result.site.pinned,
        assistantIds,
      },
      { defaultSites: DEFAULT_SITES },
    );
  }
  cachedState = result.state;
  await persistState();
  return result.site;
}

async function appendAssistantExecutionLog(record) {
  const state = await getState();
  const existing = Array.isArray(state.assistantExecutionLogs)
    ? state.assistantExecutionLogs
    : [];
  state.assistantExecutionLogs = [record, ...existing].slice(0, 200);
  await persistState();
}

async function updateAssistantRuntimeState(assistantId, patch) {
  const state = await getState();
  const current = state.assistantSettings?.[assistantId] || {};
  state.assistantSettings = {
    ...(state.assistantSettings || {}),
    [assistantId]: { ...current, ...patch },
  };
  await persistState();
}

async function ensureAssistantRuntime() {
  const state = await getState();
  if (!assistantRegistry) {
    assistantRegistry = createBuiltinAssistantRegistry(state.assistantSettings || {});
  }
  if (!assistantExecutionService) {
    const pageContextAdapter = new PageContextAdapter({
      getWebContents: () =>
        siteView && !siteView.webContents.isDestroyed()
          ? siteView.webContents
          : null,
    });
    assistantExecutionService = new AssistantExecutionService({
      registry: assistantRegistry,
      matcher: new AssistantMatcher(assistantRegistry),
      permissionGuard: new AssistantPermissionGuard(),
      pageContextAdapter,
      getCurrentSite: async () => currentStoredSite(await getState()),
      getCurrentWorkspaceId: async () => (await getState()).activeWorkspaceId,
      clipboard: (text) => clipboard.writeText(text),
      openExternal: (url) => shell.openExternal(url),
      saveSite: savePageAsSite,
      appendExecutionLog: appendAssistantExecutionLog,
      updateAssistantRuntime: updateAssistantRuntimeState,
    });
  }
  return { registry: assistantRegistry, service: assistantExecutionService };
}

async function listAssistants() {
  const { registry } = await ensureAssistantRuntime();
  return {
    assistants: registry.list().map((assistant) => ({
      ...assistant,
      enabled: assistant.runtimeEnabled,
      canDisable: assistant.id !== "generic-page-actions",
    })),
  };
}

async function setAssistantEnabled(assistantId, enabled) {
  const { registry } = await ensureAssistantRuntime();
  const id = String(assistantId || "");
  if (typeof enabled !== "boolean") throw new Error("助手启用状态无效");
  if (id === "generic-page-actions" && enabled === false) {
    throw new Error("通用页面动作是内置浏览器的基础能力，不能停用");
  }
  registry.setEnabled(id, enabled);
  const state = await getState();
  state.assistantSettings = registry.getEnabledState();
  await persistState();
  return listAssistants();
}

function taskSnapshot(state = cachedState) {
  return {
    tasks: Array.isArray(state?.localTasks) ? state.localTasks : [],
    reminders: Array.isArray(state?.taskReminders) ? state.taskReminders : [],
    settings: state?.taskSettings || {},
    timeZone: state?.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  };
}

function usageSummary(days, year, today = localDateFromInstant(new Date())) {
  const activeDates = new Set((Array.isArray(days) ? days : [])
    .filter((day) => Number(day.foregroundActiveSeconds) > 0 || Number(day.meaningfulActionCount) > 0)
    .map((day) => day.localDate));
  let currentStreakDays = 0;
  const cursor = new Date(`${today}T12:00:00`);
  while (!Number.isNaN(cursor.valueOf())) {
    const key = localDateFromInstant(cursor);
    if (!activeDates.has(key)) break;
    currentStreakDays += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  const yearPrefix = `${year}-`;
  const monthPrefix = String(today).slice(0, 7);
  return {
    yearActiveDays: Array.from(activeDates).filter((date) => date.startsWith(yearPrefix)).length,
    monthActiveDays: Array.from(activeDates).filter((date) => date.startsWith(monthPrefix)).length,
    currentStreakDays,
    foregroundActiveSeconds: (Array.isArray(days) ? days : [])
      .reduce((sum, day) => sum + Math.max(0, Number(day.foregroundActiveSeconds) || 0), 0),
  };
}

function habitSnapshot(state = cachedState, requestedYear = null) {
  const parsedYear = Number(requestedYear);
  const year = Number.isInteger(parsedYear) && parsedYear >= 1 && parsedYear <= 9999
    ? parsedYear
    : new Date().getFullYear();
  const today = localDateFromInstant(new Date());
  usageTracker?.tick();
  const usageDays = (usageTracker?.snapshot() || state?.usageDayAggregates || [])
    .filter((day) => String(day.localDate || "").startsWith(`${year}-`));
  const checkIns = Array.isArray(state?.habitCheckIns) ? state.habitCheckIns : [];
  const ledger = Array.isArray(state?.rewardLedger) ? state.rewardLedger : [];
  const habits = (Array.isArray(state?.habits) ? state.habits : [])
    .filter((habit) => !habit.deletedAt)
    .map((habit) => {
      const heatmap = buildHabitHeatmap(habit, checkIns, year, {
        dailyTargetValue: habit.targetType === "totalCheckIns" ? habit.targetValue : null,
      });
      const todayCheckIn = checkIns.find((item) => (
        item.habitId === habit.id && item.localDate === today && !item.deletedAt
      )) || null;
      return {
        ...habit,
        stats: computeHabitStats(habit, checkIns, { asOfLocalDate: today }),
        heatmap,
        todayCheckIn: todayCheckIn
          ? { id: todayCheckIn.id, state: todayCheckIn.state, value: todayCheckIn.value }
          : null,
        starCount: habitStarCount(ledger, habit.id),
      };
    });
  const todayPendingCount = habits.filter((habit) => (
    habit.status === "active" &&
    isHabitScheduledOnDate(habit, today) &&
    !habit.todayCheckIn
  )).length;
  return {
    year,
    today,
    habits,
    todayPendingCount,
    totalStars: totalHabitStarCount(ledger),
    usage: {
      year,
      enabled: state?.uiSettings?.usageTrackingEnabled !== false,
      days: usageDays,
      summary: usageSummary(usageDays, year, today),
    },
  };
}

function emitHabitsChanged(focusHabitId = null) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("habits:changed", {
    ...habitSnapshot(cachedState),
    focusHabitId,
  });
}

function mutateHabitState(mutator, requestedYear = null) {
  const operation = habitMutationQueue
    .catch(() => undefined)
    .then(async () => {
      const state = await getState();
      const result = mutator(state);
      await commitStateCandidate(result.state);
      emitHabitsChanged(result.habit?.id || result.checkIn?.habitId || null);
      if (taskReminderScheduler) await taskReminderScheduler.reschedule();
      return { ...result, ...habitSnapshot(cachedState, requestedYear) };
    });
  habitMutationQueue = operation.catch(() => undefined);
  return operation;
}

async function persistUsageAggregates(aggregates) {
  const operation = habitMutationQueue
    .catch(() => undefined)
    .then(async () => {
      const state = await getState();
      const candidate = {
        ...state,
        usageDayAggregates: Array.isArray(aggregates) ? aggregates : [],
      };
      await commitStateCandidate(candidate);
      emitHabitsChanged();
      return cachedState;
    });
  habitMutationQueue = operation.catch(() => undefined);
  return operation;
}

function updateUsageEligibility() {
  if (!usageTracker) return;
  const foreground = Boolean(
    mainWindow &&
    !mainWindow.isDestroyed() &&
    mainWindow.isVisible() &&
    !mainWindow.isMinimized() &&
    mainWindow.isFocused(),
  );
  usageTracker.setIdle(powerMonitor.getSystemIdleTime() >= 120);
  usageTracker.setForeground(foreground);
}

async function initializeUsageRuntime() {
  if (usageTracker) return usageTracker;
  const state = await getState();
  usageTracker = new UsageTracker({
    aggregates: state.usageDayAggregates,
    enabled: state.uiSettings?.usageTrackingEnabled !== false,
    foreground: false,
    flushIntervalMs: 60_000,
    maxAccrualGapMs: 60_000,
    onFlush: persistUsageAggregates,
  });
  updateUsageEligibility();
  usageTrackerTimer = setInterval(() => {
    updateUsageEligibility();
    void usageTracker?.flushIfDue().catch((error) => {
      console.error("Unable to persist local usage aggregate:", error?.message || error);
    });
  }, 15_000);
  usageTrackerTimer.unref?.();
  return usageTracker;
}

async function setUsageTrackingEnabled(enabled) {
  const state = await getState();
  const result = updateUiSettingsInState(state, {
    usageTrackingEnabled: enabled === true,
  }, { defaultSites: DEFAULT_SITES });
  await commitStateCandidate(result.state);
  const tracker = await initializeUsageRuntime();
  tracker.setEnabled(enabled === true);
  if (!enabled) await tracker.flush();
  emitHabitsChanged();
  return habitSnapshot(cachedState);
}

function companionRuntimeContext() {
  const context = activeBrowserContext();
  let hostname = "";
  try { hostname = new URL(context?.view?.webContents?.getURL?.() || "").hostname; } catch {}
  return {
    foreground: Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && mainWindow.isFocused()),
    minimized: Boolean(mainWindow?.isMinimized?.()),
    locked: companionSystemLocked,
    sleeping: companionSystemSleeping,
    fullscreen: Boolean(mainWindowFullscreen || context?.htmlFullscreenActive),
    screenSharing: Boolean(context?.screenSharingActive),
    backgroundAutomation: Boolean(checkinScheduler?.active.size || googleSyncMeta?.status === "syncing"),
    hostname,
  };
}

function companionPageWidgetInput(runtime = companionRuntimeService?.snapshot(), options = {}) {
  return {
    runtime: runtime || {},
    settings: cachedState?.uiSettings?.companion || {},
    weather: options.weather || weatherService?.status?.() || {},
    ai: options.ai,
    memory: options.memory,
    alertMessage: options.alertMessage || companionWidgetAlertMessage,
  };
}

function companionPageWidgetSnapshot(runtime = companionRuntimeService?.snapshot(), options = {}) {
  return normalizeCompanionWidgetSnapshot(companionPageWidgetInput(runtime, options));
}

async function commitConversationState(mutator) {
  await getState();
  for (;;) {
    const pending = writeQueue;
    await pending.catch(() => undefined);
    if (pending === writeQueue) break;
  }
  // Validate the reviewed conversation against the latest state at the actual
  // commit point. No await may separate this read, SQLite write and cache update.
  const candidate = mutator(cachedState);
  if (!candidate || typeof candidate.then === "function") throw new Error("对话状态修改必须同步完成");
  const normalized = migrateState({ ...candidate, updatedAt: new Date().toISOString() }, { defaultSites: DEFAULT_SITES }).state;
  getRecordSyncStore().commitState(normalized);
  cachedState = normalized;
  const snapshot = structuredClone(normalized);
  const mirror = writeQueue.catch(() => undefined).then(() => mirrorCompatibilityState(snapshot));
  writeQueue = mirror;
  scheduleIncrementalGoogleSync();
  await mirror;
  return cachedState;
}

function getConversationService() {
  if (!conversationService) conversationService = new ConversationService({
    getState,
    getDraftStore: getConversationDraftStore,
    queueDraft: (operation) => {
      companionMemoryWriteQueue = companionMemoryWriteQueue.catch(() => undefined).then(operation);
      return companionMemoryWriteQueue;
    },
    mutate: (mutator) => {
      companionMemoryWriteQueue = companionMemoryWriteQueue.catch(() => undefined).then(() => commitConversationState(mutator));
      return companionMemoryWriteQueue;
    },
    generate: (id, question, context, options) => options.action === "summarize"
      ? runCompanionPageSummary(id, context, options) : runCompanionAsk(id, question, context, options),
    publicError: publicCompanionAIError,
    notify: (thread) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("companion:conversations-changed", { workspaceId: thread.workspaceId, conversationId: thread.id });
      broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { conversationChanged: thread.workspaceId });
    },
  });
  return conversationService;
}

async function handleConversationRequest(event, payload = {}, context = activeBrowserContext()) {
  const service = getConversationService();
  const sender = event.sender;
  const remote = sender !== mainWindow?.webContents;
  const scope = remote ? context?.workspaceId : conversationWorkspaceId(payload.workspaceId || cachedState.activeWorkspaceId);
  const originalUrl = sender.getURL();
  const stop = () => service.cancelOwner(sender.id);
  const navigate = (_event, _url, inPlace, mainFrame) => { if (mainFrame && !inPlace) stop(); };
  sender.once("destroyed", stop);
  sender.on("did-start-navigation", navigate);
  try {
    const result = await service.run({ id: sender.id, send: value => {
      if (sender.isDestroyed() || remote && sender.getURL() !== originalUrl) { stop(); return; }
      sender.send("companion:chat-progress", value);
    } }, { ...payload, workspaceId: scope }, context);
    return { ...result, value: { ...result.value, memory: companionMemorySnapshot(await getState(), scope, result.value?.thread?.id) } };
  } finally {
    if (!sender.isDestroyed()) { sender.removeListener("destroyed", stop); sender.removeListener("did-start-navigation", navigate); }
  }
}

function companionMemorySnapshot(state = cachedState, scope = null, conversationId = null) {
  const settings = normalizeCompanionSettings(state?.uiSettings?.companion);
  const thread = scope ? getConversationService().current(state, scope, conversationId) : null;
  const messages = settings.memory.enabled
    ? scope ? (thread ? conversationMessages(state, thread.id) : []) : normalizeConversationMemory(state?.companionConversationEntries, { maxTurns: settings.memory.maxTurns })
    : [];
  const facts = settings.memory.enabled && (!scope || scope === "personal") ? normalizeMemoryFacts(state?.companionMemoryFacts) : [];
  return {
    conversation: thread,
    workspaceId: scope,
    enabled: settings.memory.enabled,
    syncEnabled: settings.memory.syncEnabled,
    autoCapture: settings.memory.autoCapture,
    maxTurns: settings.memory.maxTurns,
    count: messages.length,
    factCount: facts.length,
    localDraftCount: getConversationDraftStore().countNonEmpty(scope),
    revision: createHash("sha256").update(JSON.stringify({ thread, enabled: settings.memory.enabled, messages, facts })).digest("hex").slice(0, 32),
    messages: messages.slice(-400),
    facts,
  };
}

async function persistCompanionRuntimePatch(patch = {}) {
  companionRuntimeWriteQueue = companionRuntimeWriteQueue
    .catch(() => undefined)
    .then(async () => {
      const state = await getState();
      const companionRuntimeState = normalizeCompanionRuntimeState({
        ...(state.companionRuntimeState || {}),
        ...(patch && typeof patch === "object" ? patch : {}),
      });
      return commitStateCandidate({ ...state, companionRuntimeState });
    });
  return companionRuntimeWriteQueue;
}

async function appendCompanionConversation(question, answer) {
  companionMemoryWriteQueue = companionMemoryWriteQueue.catch(() => undefined).then(async () => {
    const state = await getState();
    const settings = normalizeCompanionSettings(state.uiSettings?.companion);
    if (!settings.memory.enabled) return state;
    const now = new Date().toISOString();
    const companionConversationEntries = normalizeConversationMemory([
      ...(state.companionConversationEntries || []),
      { id: randomUUID(), workspaceId: "personal", role: "user", content: String(question || "").trim(), createdAt: now, updatedAt: now },
      { id: randomUUID(), workspaceId: "personal", role: "assistant", content: String(answer || "").trim(), createdAt: now, updatedAt: now },
    ], { maxTurns: settings.memory.maxTurns });
    return commitStateCandidate({ ...state, companionConversationEntries });
  });
  return companionMemorySnapshot(await companionMemoryWriteQueue);
}

async function upsertCompanionMemoryFact(content, source = "explicit") {
  const normalizedContent = String(content || "").trim().slice(0, 1_000);
  if (!normalizedContent) return companionMemorySnapshot(await getState());
  companionMemoryWriteQueue = companionMemoryWriteQueue.catch(() => undefined).then(async () => {
    const state = await getState();
    const settings = normalizeCompanionSettings(state.uiSettings?.companion);
    if (!settings.memory.enabled) return state;
    const now = new Date().toISOString();
    const key = normalizedContent.replace(/\s+/g, " ").toLocaleLowerCase("zh-CN");
    const previous = normalizeMemoryFacts(state.companionMemoryFacts);
    const existing = previous.find((fact) => fact.content.replace(/\s+/g, " ").toLocaleLowerCase("zh-CN") === key);
    const fact = {
      id: existing?.id || randomUUID(),
      workspaceId: "personal",
      content: normalizedContent,
      source: source === "automatic" ? "automatic" : "explicit",
      sensitive: source !== "automatic" && isSensitiveMemoryText(normalizedContent),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    const companionMemoryFacts = normalizeMemoryFacts([...previous.filter((item) => item.id !== fact.id), fact]);
    return commitStateCandidate({ ...state, companionMemoryFacts });
  });
  return companionMemorySnapshot(await companionMemoryWriteQueue);
}

async function captureAutomaticCompanionMemory(requestId, question, answer) {
  const state = await getState();
  const settings = normalizeCompanionSettings(state.uiSettings?.companion);
  if (!settings.memory.enabled || !settings.memory.autoCapture || !isPotentialAutoMemory(question)) return;
  const epoch = companionMemoryEpoch;
  try {
    const result = await getCompanionAIServices().ai.run(`${String(requestId || "ask").slice(0, 90)}-memory`, "memory", { question, answer });
    if (epoch !== companionMemoryEpoch) return;
    const fact = String(result?.memory || "").trim();
    if (!fact || isSensitiveMemoryText(fact)) return;
    const memory = await upsertCompanionMemoryFact(fact, "automatic");
    broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { memory });
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("companion:memory-updated", memory);
  } catch (error) {
    console.warn("Companion automatic memory capture skipped:", error?.message || error);
  }
}

async function runCompanionPageSummary(requestId, context = activeBrowserContext(), options = {}) {
  const value = await summarizeCompanionPage({ contents: context?.view?.webContents, requestId, ...getCompanionAIServices(), confirm: confirmCompanionSensitivePage, signal: options.signal, onDelta: options.onDelta });
  const summaryId = companionSummaryDrafts.remember(context.view.webContents.id, value);
  if (options.persist === false) return { ...value, summaryId };
  const memory = await appendCompanionConversation("总结当前网页", value.answer);
  broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { memory });
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("companion:memory-updated", memory);
  return { ...value, summaryId, memory };
}

function openCompanionSummaryDraft(summaryId, kind, contentsId = null) {
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error("主窗口不可用，请重新打开栖页");
  const draft = companionSummaryDrafts.draft(summaryId, kind, contentsId);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.webContents.send("companion:open-draft", { kind, draft });
  mainWindow.focus();
  return { opened: true, requiresConfirmation: true };
}

async function runCompanionAsk(requestId, question, context = activeBrowserContext(), options = {}) {
  if (options.allowPageSummary !== false && isPageSummaryRequest(question)) {
    return runCompanionPageSummary(requestId, context, options);
  }
  let state = await getState();
  let settings = normalizeCompanionSettings(state.uiSettings?.companion);
  const personal = !options.workspaceId || options.workspaceId === "personal";
  options.signal?.throwIfAborted();
  const explicitMemory = settings.memory.enabled && personal ? extractExplicitMemory(question) : "";
  if (explicitMemory) {
    await upsertCompanionMemoryFact(explicitMemory, "explicit");
    state = await getState();
    settings = normalizeCompanionSettings(state.uiSettings?.companion);
  }
  const memoryEnabled = settings.memory.enabled;
  const history = memoryEnabled ? options.history || state.companionConversationEntries : [];
  const memoryFacts = memoryEnabled && personal ? selectMemoryFactsForQuestion(state.companionMemoryFacts, question) : [];
  const weatherService = await initializeWeatherService();
  const weatherQuestion = /天气|气温|温度|下雨|降雨|明天|后天|预报|风力|湿度/u.test(String(question || ""));
  if (weatherQuestion && weatherService.status().configured) {
    await weatherService.refresh().catch(() => undefined);
  }
  const weather = weatherService.status();
  const weatherContext = weather.configured && weather.snapshot
    ? {
        available: true,
        queriedAt: new Date().toISOString(),
        source: "Open-Meteo",
        city: weather.snapshot.city,
        timezone: weather.snapshot.timezone,
        fetchedAt: weather.snapshot.fetchedAt,
        error: weather.error,
        observedAt: weather.snapshot.observedAt,
        current: { temperature: weather.snapshot.temperature, condition: weather.snapshot.condition },
        today: { date: weather.snapshot.todayDate, high: weather.snapshot.todayHigh, low: weather.snapshot.todayLow, condition: weather.snapshot.todayCondition, rainProbability: weather.snapshot.todayRainProbability },
        tomorrow: { date: weather.snapshot.tomorrowDate, high: weather.snapshot.tomorrowHigh, low: weather.snapshot.tomorrowLow, condition: weather.snapshot.tomorrowCondition, rainProbability: weather.snapshot.tomorrowRainProbability },
        stale: weather.snapshot.stale === true,
      }
    : { available: false, configured: weather.configured, error: weather.error || { message: weather.configured ? "天气服务尚未返回数据，请稍后重试" : "请先在设置与数据中开启天气并填写城市" } };
  const value = await getCompanionAIServices().ai.run(requestId, "ask", {
    question,
    history,
    memoryFacts,
    memoryEnabled,
    memorySyncEnabled: settings.memory.syncEnabled,
    maxTurns: settings.memory.maxTurns,
    weatherContext,
  }, { signal: options.signal, onDelta: options.onDelta });
  options.signal?.throwIfAborted();
  if (options.persist === false) {
    if (personal && !explicitMemory && settings.memory.autoCapture && isPotentialAutoMemory(question)) void captureAutomaticCompanionMemory(requestId, question, value.answer);
    return value;
  }
  const memory = await appendCompanionConversation(question, value.answer);
  broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { memory });
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("companion:memory-updated", memory);
  if (!explicitMemory && settings.memory.autoCapture && isPotentialAutoMemory(question)) {
    void captureAutomaticCompanionMemory(requestId, question, value.answer);
  }
  return { ...value, memory };
}

async function installCompanionPageWidget(context, options = {}) {
  const contents = context?.view?.webContents;
  if (!contents || contents.isDestroyed() || !isSafeWebUrl(contents.getURL())) return false;
  const scope = context.workspaceId || "personal";
  if (options.memory || options.conversationChanged === scope) options = { ...options, memory: companionMemorySnapshot(cachedState, scope) };
  try {
    return await contents.executeJavaScriptInIsolatedWorld(
      COMPANION_WIDGET_WORLD_ID,
      [{ code: companionWidgetInstallScript(companionPageWidgetInput(options.runtime, options)), url: "qiye-companion://page-widget" }],
      true,
    );
  } catch {
    return false;
  }
}

async function updateCompanionPageWidget(context, runtime, options = {}) {
  const contents = context?.view?.webContents;
  if (!contents || contents.isDestroyed() || !isSafeWebUrl(contents.getURL())) return false;
  const scope = context.workspaceId || "personal";
  const snapshot = companionPageWidgetInput(runtime, {
    ...options,
    ...(options.memory || options.conversationChanged === scope ? { memory: companionMemorySnapshot(cachedState, scope) } : {}),
  });
  try {
    const updated = await contents.executeJavaScriptInIsolatedWorld(
      COMPANION_WIDGET_WORLD_ID,
      [{ code: companionWidgetUpdateScript(snapshot), url: "qiye-companion://page-widget-update" }],
      true,
    );
    return updated || installCompanionPageWidget(context, { ...options, runtime });
  } catch {
    return false;
  }
}

function broadcastCompanionPageWidget(runtime = companionRuntimeService?.snapshot(), options = {}) {
  for (const tab of allRuntimeTabs()) {
    if (tab.viewOwner === "none") continue;
    void updateCompanionPageWidget(tab, runtime, options);
  }
}

function emitCompanionRuntime(snapshot = companionRuntimeService?.snapshot()) {
  if (!snapshot || !mainWindow || mainWindow.isDestroyed()) return snapshot;
  mainWindow.webContents.send("companion:runtime", snapshot);
  broadcastCompanionPageWidget(snapshot);
  const reminderKey = snapshot.reminder ? `${snapshot.reminder.kind}:${snapshot.reminder.dueAt}` : "";
  if (reminderKey && reminderKey !== lastCompanionNotificationKey && desktopNotificationService) {
    lastCompanionNotificationKey = reminderKey;
    desktopNotificationService.showCompanion(snapshot.reminder, { sound: cachedState?.taskSettings?.notificationSound !== false });
  }
  return snapshot;
}

async function initializeCompanionRuntime() {
  if (companionRuntimeService) return companionRuntimeService;
  const state = await getState();
  companionRuntimeService = new CompanionRuntimeService({
    settings: state.uiSettings?.companion,
    runtime: state.companionRuntimeState,
    getIdleSeconds: () => powerMonitor.getSystemIdleTime(),
    getContext: companionRuntimeContext,
    onSnapshot: (snapshot) => emitCompanionRuntime(snapshot),
  });
  for (const hostname of state.companionRuntimeState?.aiAllowedHosts || []) companionSensitiveSiteApprovals.add(hostname);
  companionRuntimeService.start();
  powerMonitor.on("lock-screen", () => {
    companionSystemLocked = true;
    companionRuntimeService?.tick();
  });
  powerMonitor.on("unlock-screen", () => {
    companionSystemLocked = false;
    companionRuntimeService?.tick();
  });
  powerMonitor.on("suspend", () => {
    companionSystemSleeping = true;
    companionRuntimeService?.tick();
    weatherService?.setSleeping(true);
  });
  powerMonitor.on("resume", () => {
    companionSystemSleeping = false;
    companionRuntimeService?.tick();
    weatherService?.setSleeping(false);
  });
  return companionRuntimeService;
}

async function persistCompanionRuntimeState() {
  if (!companionRuntimeService) return;
  await persistCompanionRuntimePatch({
    ...companionRuntimeService.runtimeState(),
    aiAllowedHosts: Array.from(companionSensitiveSiteApprovals),
  });
}

async function performCompanionRuntimeAction(action, input = {}) {
  if (action === "toggle") {
    const state = await getState();
    const companion = normalizeCompanionSettings({
      ...(state.uiSettings?.companion || {}),
      enabled: state.uiSettings?.companion?.enabled !== true,
    });
    const result = updateUiSettingsInState(state, { companion }, { defaultSites: DEFAULT_SITES });
    await commitStateCandidate(result.state);
    const service = await initializeCompanionRuntime();
    const snapshot = service.updateSettings(companion);
    return emitCompanionRuntime(snapshot);
  }
  const service = await initializeCompanionRuntime();
  const snapshot = service.action(action, input);
  if (["pause", "resume", "dismiss-today", "snooze", "ack-water", "acknowledge"].includes(action)) {
    await persistCompanionRuntimeState();
  }
  return emitCompanionRuntime(snapshot);
}

function emitWeatherStatus(status = weatherService?.status()) {
  if (status && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("companion:weather", status);
  if (status) broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { weather: status });
  return status;
}

async function initializeWeatherService() {
  if (weatherService) return weatherService;
  const state = await getState();
  weatherService = new WeatherService({
    fetchFn: (...args) => net.fetch(...args),
    settings: state.uiSettings?.companion?.weather,
    initialCache: state.companionRuntimeState?.weatherCache,
    onCacheChange: (weatherCache) => persistCompanionRuntimePatch({ weatherCache }),
    onUpdate: emitWeatherStatus,
    onAlert: (event) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      mainWindow.webContents.send("companion:weather-alert", event);
      clearTimeout(companionWidgetAlertTimer);
      companionWidgetAlertMessage = event?.message || "天气发生变化";
      broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { alertMessage: companionWidgetAlertMessage });
      companionWidgetAlertTimer = setTimeout(() => {
        companionWidgetAlertTimer = null;
        companionWidgetAlertMessage = "";
        broadcastCompanionPageWidget(companionRuntimeService?.snapshot());
      }, 12_000);
      companionWidgetAlertTimer.unref?.();
    },
  });
  weatherService.schedule();
  const initialWeatherStatus = weatherService.status();
  if (initialWeatherStatus.configured) {
    void weatherService.refresh().catch(() => undefined);
    emitWeatherStatus(weatherService.status());
  }
  return weatherService;
}

function getCompanionAIServices() {
  if (!companionAIService) companionAIService = new CompanionAIService({
    translationService: getTranslationServices().service,
    onActivity: (busy) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("companion:ai-activity", { busy });
    },
  });
  if (!companionPageSummaryExtractor) companionPageSummaryExtractor = new CompanionPageSummaryExtractor();
  return { ai: companionAIService, extractor: companionPageSummaryExtractor };
}

async function confirmCompanionSensitivePage(classification) {
  if (!classification.sensitive || companionSensitiveSiteApprovals.has(classification.hostname)) return true;
  const result = await dialog.showMessageBox(mainWindow, {
    type: "warning",
    title: "确认发送当前页可见文字",
    message: `当前页面属于敏感站点：${classification.hostname}`,
    detail: "只有你主动点击总结后，栖页才会提取当前页有限的可见文字并发送到已配置的 DeepSeek。输入框、密码、隐藏内容、Cookie 和 Token 不会读取。",
    buttons: ["仅本次允许", "始终允许此站点", "取消"],
    defaultId: 2,
    cancelId: 2,
    noLink: true,
  });
  if (result.response === 1) {
    companionSensitiveSiteApprovals.add(classification.hostname);
    void persistCompanionRuntimeState().catch(() => undefined);
  }
  return result.response === 0 || result.response === 1;
}

function publicCompanionAIError(error) {
  const conversationMessages = {
    CONVERSATION_DELETED: "这段对话已在回收站，请先恢复后再继续提问",
    CONVERSATION_ARCHIVED: "请先恢复归档对话，再继续提问",
    CONVERSATION_NOT_FOUND: "当前空间中没有这段对话，请刷新列表",
    CONVERSATION_LIMIT: "正常与归档对话已达 200 个，请先将不需要的对话移入回收站",
    CONVERSATION_CONFLICT: "对话已变化，请重新打开后重试",
    CONVERSATION_BUSY: "这段对话正在生成回答，请先停止再操作",
  };
  if (Object.hasOwn(conversationMessages, error?.code || "")) return { code: error.code, message: conversationMessages[error.code] };
  const code = {
    NOT_CONFIGURED: "AI_NOT_CONFIGURED",
    AUTH_REQUIRED: "AI_AUTH_FAILED",
    NETWORK_ERROR: "AI_NETWORK_ERROR",
    REQUEST_TIMEOUT: "AI_TIMEOUT",
    RATE_LIMITED: "AI_RATE_LIMITED",
    INVALID_RESPONSE: "AI_INVALID_RESPONSE",
    CANCELLED: "CANCELLED",
  }[error?.code] || "AI_INVALID_RESPONSE";
  return { code, message: String(error?.message || "小序请求失败").replace(/(?:Bearer|Basic)\s+\S+/gi, "$1 [REDACTED]").slice(0, 300) };
}

async function clearUsageTracking() {
  const tracker = await initializeUsageRuntime();
  tracker.clear();
  await tracker.flush();
  return habitSnapshot(cachedState);
}

function emitContentTagsChanged() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("content-tags:changed", contentTagSnapshot(cachedState));
}

function mutateContentTagState(mutator) {
  const operation = contentTagMutationQueue
    .catch(() => undefined)
    .then(async () => {
      const state = await getState();
      const result = mutator(state);
      await commitStateCandidate(result.state);
      emitContentTagsChanged();
      const { state: _privateState, record, ...details } = result;
      const publicRecord = record ? {
        id: record.id,
        sourceTagIds: record.sourceTagIds,
        targetTagId: record.targetTagId,
        affectedReferenceCount: record.affectedReferenceCount,
        affectedObjectCount: record.affectedObjectCount,
        affectedByType: record.affectedByType,
        createdAt: record.createdAt,
        undoneAt: record.undoneAt,
      } : null;
      return {
        ...details,
        ...(publicRecord ? { record: publicRecord } : {}),
        ...contentTagSnapshot(cachedState),
      };
    });
  contentTagMutationQueue = operation.catch(() => undefined);
  return operation;
}

function mergeContentTagsOperation(payload) {
  return mutateContentTagState((state) => mergeContentTags(state, payload));
}

function undoLastContentTagMergeOperation() {
  return mutateContentTagState((state) => undoLastContentTagMerge(state));
}

function emitTasksChanged(focusTaskId = null) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send("tasks:changed", {
    ...taskSnapshot(),
    focusTaskId,
  });
}

async function mutateTaskState(mutator) {
  const state = await getState();
  const result = mutator(state);
  cachedState = result.state;
  await persistState();
  emitTasksChanged(result.task?.id || null);
  if (taskReminderScheduler) await taskReminderScheduler.reschedule();
  return { ...result, ...taskSnapshot(cachedState) };
}

async function markTaskCompleted(taskId, occurrenceAt) {
  const state = await getState();
  const task = state.localTasks.find((item) => item.id === String(taskId || ""));
  if (!task) return null;
  if (task.recurrence?.frequency && task.recurrence.frequency !== "none") {
    return mutateTaskState(current => setTaskOccurrenceInState(current, { taskId: task.id, occurrenceAt: occurrenceAt || task.startAt || task.dueAt, completed: true }));
  }
  return mutateTaskState((current) => updateTaskInState(current, { id: task.id, status: "done" }));
}

function timelineReviewSnapshot(review) {
  return {
    year: review.year,
    stats: review.stats,
    text: review.text,
    months: review.months.map((month) => ({
      month: month.month,
      count: month.events.length,
      titles: month.events.map((event) => event.title),
    })),
  };
}

function timelineSnapshot(state = cachedState, requestedYear = null, requestedTrackId = null) {
  const settings = state?.timelineUiSettings || {};
  const trackId = ["work", "personal"].includes(requestedTrackId)
    ? requestedTrackId
    : ["work", "personal"].includes(settings.selectedTrackId)
      ? settings.selectedTrackId
      : settings.lastTrackId === "work" ? "work" : "personal";
  const trackView = settings.trackViews?.[trackId] || {};
  const parsedYear = Number(requestedYear);
  const year = Number.isInteger(parsedYear) && parsedYear >= 1 && parsedYear <= 9999
    ? parsedYear
    : Number(trackView.selectedYear || settings.selectedYear) || new Date().getFullYear();
  const tracks = Array.isArray(state?.timelineTracks) ? state.timelineTracks : [];
  const events = timelineEventsForYear(state?.timelineEvents, year, { trackIds: [trackId] });
  return {
    year,
    trackId,
    tracks,
    events,
    settings,
    review: timelineReviewSnapshot(buildAnnualReview(year, tracks, events)),
  };
}

function emitTimelineChanged(focusEventId = null) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const event = cachedState?.timelineEvents?.find((item) => item.id === focusEventId);
  const year = event ? Number(String(event.startDate).slice(0, 4)) : null;
  mainWindow.webContents.send("timeline:changed", {
    ...timelineSnapshot(cachedState, year, event?.trackId),
    focusEventId,
  });
}

async function mutateTimelineState(mutator) {
  const state = await getState();
  const result = mutator(state);
  cachedState = result.state;
  await persistState();
  if (result.event) timelineSearchIndex.upsert(result.event);
  emitTimelineChanged(result.event?.deletedAt ? null : result.event?.id || null);
  const year = result.event ? Number(String(result.event.startDate).slice(0, 4)) : null;
  return { event: result.event, ...timelineSnapshot(cachedState, year, result.event?.trackId) };
}

async function ensureTimelineSearchIndex() {
  if (!timelineSearchIndexReady) {
    const state = await getState();
    timelineSearchIndex.replace(state.timelineEvents);
    timelineSearchIndexReady = true;
  }
  return timelineSearchIndex;
}

function localDateValue(date = new Date()) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function extractSapNoteId(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ""));
    const hostname = parsed.hostname.toLowerCase();
    if (![
      "support.sap.com",
      "me.sap.com",
      "launchpad.support.sap.com",
    ].includes(hostname)) return null;
    const candidates = [
      parsed.searchParams.get("note"),
      parsed.searchParams.get("noteId"),
      parsed.pathname.match(/(?:^|\/)notes?\/(\d{6,10})(?=\/|$)/i)?.[1],
      parsed.hash.match(/(?:^|[#/])notes?\/(\d{6,10})(?=\/|$)/i)?.[1],
    ];
    return candidates.map((value) => String(value || "").trim()).find((value) => /^\d{6,10}$/.test(value)) || null;
  } catch {
    return null;
  }
}

async function currentPageTimelineDraft() {
  const context = activeBrowserContext();
  if (!context?.view || context.view.webContents.isDestroyed()) {
    throw new Error("当前没有可记录的网页");
  }
  const adapter = new PageContextAdapter({
    getWebContents: () => context.view?.webContents,
  });
  const page = await adapter.getCurrentContext({ includeSelection: true });
  const state = await getState();
  const workspaceId = context.workspaceId || state.activeWorkspaceId;
  const trackId = workspaceId === "work"
    ? "work"
    : workspaceId === "personal"
      ? "personal"
      : state.timelineUiSettings?.lastTrackId || "personal";
  const reliable = context.reliableContext && typeof context.reliableContext === "object"
    ? context.reliableContext
    : null;
  const zohoTicketId = reliable?.system === "zoho-desk" && reliable?.objectType === "ticket"
    ? String(reliable.objectId || "")
    : extractZohoDeskTicketId(page.url);
  const sapNoteId = extractSapNoteId(page.url);
  const sourceId = /^\d{6,30}$/.test(zohoTicketId || "")
    ? `zoho-ticket:${zohoTicketId}`
    : sapNoteId
      ? `sap-note:${sapNoteId}`
      : null;
  return {
    trackId,
    workspaceId,
    type: "other",
    title: page.title || page.hostname || "网页记录",
    summary: String(page.selectedText || "").slice(0, 1000),
    evidence: sourceId ? `可靠页面标识：${sourceId}` : "",
    startDate: localDateValue(),
    endDate: null,
    datePrecision: "day",
    ongoing: false,
    importance: "normal",
    tags: [],
    relatedTaskIds: [],
    sourceType: "webpage",
    sourceId,
    sourceTitle: page.title || null,
    sourceUrl: sanitizeTimelineSourceUrl(page.url),
    sourceHostname: page.hostname,
    iconKey: "globe",
    accentKey: trackId,
  };
}

async function exportTimelineYear(payload = {}) {
  const state = await getState();
  const trackId = payload.trackId === "work" ? "work" : "personal";
  const trackView = state.timelineUiSettings.trackViews?.[trackId] || {};
  const year = Number(payload.year) || trackView.selectedYear || state.timelineUiSettings.selectedYear || new Date().getFullYear();
  const format = ["json", "markdown", "svg"].includes(payload.format) ? payload.format : "markdown";
  const tracks = state.timelineTracks;
  const events = timelineEventsForYear(state.timelineEvents, year, { trackIds: [trackId] });
  const exportedAt = new Date().toISOString();
  const options = {
    tracks,
    events,
    year,
    trackId,
    month: Number(payload.month) || null,
    scope: payload.scope === "month" ? "month" : "year",
    exportedAt,
    appVersion: app.getVersion(),
    schemaVersion: state.version,
  };
  const content = format === "json"
    ? `${JSON.stringify(buildTimelineJsonExport({
      ...options,
    }), null, 2)}\n`
    : format === "svg"
      ? buildTimelineSvgExport(options)
      : buildTimelineMarkdown(options);
  const extension = format === "json" ? "json" : format === "svg" ? "svg" : "md";
  const trackName = trackId === "work" ? "工作" : "个人";
  const result = await dialog.showSaveDialog(mainWindow, {
    title: `导出 ${year} 年${trackName}时间轴`,
    defaultPath: path.join(app.getPath("documents"), `栖页-${year}-${trackName}时间轴.${extension}`),
    filters: format === "json"
      ? [{ name: "JSON", extensions: ["json"] }]
      : format === "svg"
        ? [{ name: "SVG", extensions: ["svg"] }]
        : [{ name: "Markdown", extensions: ["md"] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true, format, year };
  await fsp.writeFile(result.filePath, content, "utf8");
  return { canceled: false, format, year, filePath: result.filePath };
}

async function snoozeTaskReminder(reminderId, minutes) {
  const duration = Math.max(5, Math.min(1440, Number(minutes) || 10));
  const result = await mutateTaskState((state) => updateReminderInState(state, reminderId, {
    state: "snoozed",
    snoozedUntil: new Date(Date.now() + duration * 60_000).toISOString(),
    firedAt: null,
  }));
  return result.reminder;
}

async function openMainWindowForTask(taskId = null, view = "week") {
  if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  mainWindow.webContents.send("tasks:open", { taskId, view });
}

async function openMainWindowForHabit(habitId, localDate = localDateFromInstant(new Date())) {
  if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  mainWindow.webContents.send("habits:open", { habitId, localDate });
}

async function snoozeHabitReminder(reminderId, minutes = 10) {
  const duration = Math.max(5, Math.min(1440, Number(minutes) || 10));
  const operation = habitMutationQueue.catch(() => undefined).then(async () => {
    const state = await getState();
    const result = updateHabitReminderInState(state, reminderId, {
      state: "snoozed",
      snoozedUntil: new Date(Date.now() + duration * 60_000).toISOString(),
      firedAt: null,
    });
    await commitStateCandidate(result.state);
    return result.reminder;
  });
  habitMutationQueue = operation.catch(() => undefined);
  return operation;
}

function checkInHabitFromNotification(habitId, localDate, state) {
  return mutateHabitState((current) => upsertHabitCheckInInState(current, {
    habitId,
    localDate,
    state,
    note: state === "skipped" ? "通过本地提醒标记今日跳过" : "通过本地提醒完成",
  }));
}

async function fireHabitReminder(reminderId) {
  const state = await getState();
  const prepared = buildHabitReminders(
    state.habits,
    state.habitCheckIns,
    state.habitReminders,
  );
  let reminder = prepared.find((item) => item.id === String(reminderId || ""));
  if (!reminder || !["pending", "snoozed"].includes(reminder.state)) return false;
  const habit = state.habits.find((item) => item.id === reminder.habitId && !item.deletedAt);
  if (!habit || habit.status !== "active" || !state.taskSettings.remindersEnabled) return false;
  const now = new Date();
  const pausedUntil = Date.parse(state.taskSettings.pausedUntil || 0);
  const dndUntil = nextDoNotDisturbEnd(state.taskSettings, now);
  const deferUntil = Number.isFinite(pausedUntil) && pausedUntil > now.valueOf()
    ? new Date(pausedUntil).toISOString()
    : dndUntil;
  const candidate = { ...state, habitReminders: prepared };
  const changed = updateHabitReminderInState(candidate, reminder.id, deferUntil
    ? { state: "snoozed", snoozedUntil: deferUntil }
    : { state: "fired", firedAt: now.toISOString(), snoozedUntil: null });
  await commitStateCandidate(changed.state);
  reminder = changed.reminder;
  if (deferUntil) return false;
  const result = desktopNotificationService?.showHabit(habit, reminder, {
    sound: state.taskSettings.notificationSound,
  });
  if (!result?.supported) emitHabitsChanged(habit.id);
  return true;
}

async function pendingReminders() {
  const state = await getState();
  if (!state.taskSettings.remindersEnabled) return [];
  const openTasks = new Map(state.localTasks
    .filter((task) => !["done", "cancelled"].includes(task.status))
    .map((task) => [task.id, task]));
  const now = new Date().toISOString();
  let candidate = state;
  const rebuilt = state.localTasks.flatMap((task) => buildTaskReminders(task, state.taskReminders.filter((item) => item.taskId === task.id), { now }));
  const taskReminders = rebuilt.map((reminder) => {
    const task = openTasks.get(reminder.taskId);
    if (!["pending", "snoozed"].includes(reminder.state) || !task || !isTaskReminderExpired(task, reminder, now)) {
      return reminder;
    }
    return { ...reminder, state: "dismissed", snoozedUntil: null };
  });
  if (JSON.stringify(taskReminders) !== JSON.stringify(state.taskReminders || [])) {
    candidate = { ...candidate, taskReminders, updatedAt: now };
  }
  const habitReminders = buildHabitReminders(
    candidate.habits,
    candidate.habitCheckIns,
    candidate.habitReminders,
  );
  if (JSON.stringify(habitReminders) !== JSON.stringify(candidate.habitReminders || [])) {
    candidate = { ...candidate, habitReminders };
  }
  if (candidate !== state) {
    await commitStateCandidate(candidate);
  }
  return [
    ...taskReminders
      .filter((reminder) => ["pending", "snoozed"].includes(reminder.state) && openTasks.has(reminder.taskId))
      .map((reminder) => ({ ...reminder, kind: "task" })),
    ...habitReminders.filter((reminder) => ["pending", "snoozed"].includes(reminder.state)),
  ];
}

function fireScheduledReminder(reminderId) {
  return String(reminderId || "").startsWith("habit-reminder:")
    ? fireHabitReminder(reminderId)
    : fireTaskReminder(reminderId);
}

async function fireTaskReminder(reminderId) {
  const state = await getState();
  const reminder = state.taskReminders.find((item) => item.id === String(reminderId || ""));
  if (!reminder || !["pending", "snoozed"].includes(reminder.state)) return false;
  const task = state.localTasks.find((item) => item.id === reminder.taskId);
  if (!task || ["done", "cancelled"].includes(task.status)) return false;
  const settings = state.taskSettings;
  if (!settings.remindersEnabled) return false;
  const now = new Date();
  if (Date.parse(reminder.snoozedUntil || reminder.remindAt) > now.valueOf()) return false;
  if (isTaskReminderExpired(task, reminder, now.valueOf())) {
    cachedState = updateReminderInState(state, reminder.id, {
      state: "dismissed",
      snoozedUntil: null,
    }, { now: now.toISOString() }).state;
    await persistState();
    return false;
  }
  const pausedUntil = Date.parse(settings.pausedUntil || 0);
  const dndUntil = nextDoNotDisturbEnd(settings, now);
  const deferUntil = Number.isFinite(pausedUntil) && pausedUntil > now.valueOf()
    ? new Date(pausedUntil).toISOString()
    : dndUntil;
  if (deferUntil) {
    cachedState = updateReminderInState(state, reminder.id, {
      state: "snoozed",
      snoozedUntil: deferUntil,
    }).state;
    await persistState();
    return false;
  }
  cachedState = updateReminderInState(state, reminder.id, {
    state: "fired",
    firedAt: now.toISOString(),
    snoozedUntil: null,
  }).state;
  await persistState();
  const latestReminder = cachedState.taskReminders.find((item) => item.id === reminder.id);
  const result = desktopNotificationService?.show(task, latestReminder, {
    sound: settings.notificationSound,
  });
  if (!result?.supported) emitTasksChanged(task.id);
  return true;
}

function taskRuntime() {
  if (taskReminderScheduler) return { scheduler: taskReminderScheduler, notifications: desktopNotificationService, tray: trayService };
  appBackgroundService = new AppBackgroundService({ app });
  desktopNotificationService = new DesktopNotificationService({
    Notification,
    icon: APP_ICON,
    onOpenTask: (taskId) => void openMainWindowForTask(taskId),
    onComplete: (taskId, occurrenceAt) => void markTaskCompleted(taskId, occurrenceAt).catch(() => undefined),
    onSnooze: (reminderId, minutes) => void snoozeTaskReminder(reminderId, minutes),
    onOpenHabit: (habitId, localDate) => void openMainWindowForHabit(habitId, localDate),
    onCompleteHabit: (habitId, localDate) => void checkInHabitFromNotification(habitId, localDate, "completed"),
    onSnoozeHabit: (reminderId, minutes) => void snoozeHabitReminder(reminderId, minutes),
    onSkipHabit: (habitId, localDate) => void checkInHabitFromNotification(habitId, localDate, "skipped"),
    onCompanionOpen: () => {
      void openMainWindowForTask();
      mainWindow?.webContents.send("app:command", { action: "companion.open" });
    },
    onCompanionAcknowledge: (kind) => void performCompanionRuntimeAction(kind === "water" ? "ack-water" : "acknowledge"),
    onCompanionSnooze: (_kind, minutes) => void performCompanionRuntimeAction("snooze", { minutes }),
    onCompanionDismissToday: () => void performCompanionRuntimeAction("dismiss-today"),
  });
  trayService = new TrayService({
    Tray,
    Menu,
    icon: APP_ICON,
    onOpen: () => void openMainWindowForTask(),
    onToday: () => void openMainWindowForTask(null, "week"),
    onAdd: () => void openMainWindowForTask("new", "week"),
    onPause: async (pause) => {
      const state = await getState();
      const result = updateTaskSettingsInState(state, {
        pausedUntil: pause ? new Date(Date.now() + 60 * 60_000).toISOString() : null,
      });
      cachedState = result.state;
      await persistState();
      await refreshTaskRuntimeSettings();
      emitTasksChanged();
    },
    onQuit: () => {
      isQuitting = true;
      app.quit();
    },
  });
  taskReminderScheduler = new TaskReminderScheduler({
    listPending: pendingReminders,
    fireReminder: fireScheduledReminder,
  });
  return { scheduler: taskReminderScheduler, notifications: desktopNotificationService, tray: trayService };
}

async function refreshTaskRuntimeSettings() {
  const state = await getState();
  const settings = state.taskSettings;
  const runtime = taskRuntime();
  appBackgroundService.applyLoginSettings(settings);
  if (settings.trayOnClose || settings.startMinimized) {
    const paused = Date.parse(settings.pausedUntil || 0) > Date.now();
    runtime.tray.ensure({ paused });
  } else {
    runtime.tray.destroy();
  }
  if (settings.remindersEnabled) await runtime.scheduler.start();
  else runtime.scheduler.stop();
  return taskSnapshot(state);
}

async function initializeTaskRuntime() {
  taskRuntime();
  await refreshTaskRuntimeSettings();
  powerMonitor.on("resume", () => void taskReminderScheduler?.reschedule());
}

function publicUserScript(script, state = cachedState) {
  return {
    id: script.id,
    name: script.name,
    namespace: script.namespace,
    version: script.version,
    description: script.description,
    author: script.author,
    sourceType: script.sourceType,
    sourceUrl: script.sourceUrl,
    updateUrl: script.updateUrl,
    downloadUrl: script.downloadUrl,
    sourceHash: script.sourceHash,
    sourceBytes: Buffer.byteLength(script.sourceCode || "", "utf8"),
    enabled: script.enabled,
    autoUpdate: false,
    matches: script.matches,
    includes: script.includes,
    excludes: script.excludes,
    runAt: script.runAt,
    grants: script.grants,
    connects: script.connects,
    workspaceIds: script.workspaceIds,
    browserProfileIds: script.browserProfileIds,
    tagIds: Array.isArray(script.tagIds) ? script.tagIds : [],
    createdAt: script.createdAt,
    updatedAt: script.updatedAt,
    lastCheckedAt: script.lastCheckedAt,
    lastRunAt: script.lastRunAt,
    errorCount: script.errorCount,
    disabledReason: script.disabledReason,
    deletedAt: script.deletedAt,
    runtimeStats: script.runtimeStats,
    compatibility: script.compatibility,
    approvedSites: (state?.userScriptPermissions || [])
      .filter((item) => item.scriptId === script.id && item.permission === "site")
      .map((item) => item.value),
    blockedHosts: (state?.userScriptPermissions || [])
      .filter((item) => item.scriptId === script.id && item.permission === "site-block")
      .map((item) => item.value),
    sensitiveApprovedSites: (state?.userScriptPermissions || [])
      .filter((item) => item.scriptId === script.id && item.permission === "sensitive-site")
      .map((item) => item.value),
    localhostApprovedHosts: (state?.userScriptPermissions || [])
      .filter((item) => item.scriptId === script.id && item.permission === "localhost-connect")
      .map((item) => item.value),
  };
}

function getUserScriptEditorService() {
  if (!userScriptEditorService) userScriptEditorService = createUserScriptEditorService({
    getState, sources: getUserScriptServices().sources,
    getDraftStore: () => {
      if (!userScriptDraftStore) userScriptDraftStore = new UserScriptDraftStore({ filePath: path.join(app.getPath("userData"), "user-script-drafts.db") });
      return userScriptDraftStore;
    },
  });
  return userScriptEditorService;
}

function getUserScriptScopeService() {
  if (!userScriptScopeService) userScriptScopeService = createUserScriptScopeService({
    getState, commitLatest: commitUserScriptState, stopInstances: stopUserScriptInstances,
  });
  return userScriptScopeService;
}

function currentUserScriptHostname() {
  try {
    const url = new URL(activeUserScriptContext()?.view.webContents.getURL() || "");
    return ["http:", "https:"].includes(url.protocol) ? url.hostname.toLowerCase() : "";
  } catch { return ""; }
}

async function readUserScriptSettings(input) {
  const settings = await getUserScriptScopeService().read(input);
  return { ...settings, currentHostname: currentUserScriptHostname() };
}

async function changeUserScriptSettings(action, input) {
  const result = await getUserScriptScopeService()[action](input);
  return { ...result, settings: { ...result.settings, currentHostname: currentUserScriptHostname() }, snapshot: userScriptSnapshot() };
}

function userScriptSnapshot(state = cachedState) {
  const scripts = Array.isArray(state?.userScripts) ? state.userScripts : [];
  return {
    scripts: scripts.map((script) => publicUserScript(script, state)),
    executions: (state?.userScriptExecutions || []).slice(-1000).reverse(),
    versions: (state?.userScriptVersions || []).map((item) => ({
      scriptId: item.scriptId,
      version: item.version,
      sourceHash: item.sourceHash,
      createdAt: item.createdAt,
    })),
  };
}

async function commitUserScriptState(mutator, afterCommit = () => undefined) {
  await getState();
  for (;;) {
    const pending = writeQueue;
    await pending.catch(() => undefined);
    if (pending === writeQueue) break;
  }
  // The candidate is derived and committed without yielding. Slow mirror I/O
  // must never publish a snapshot over another domain's newer changes.
  const next = mutator(cachedState);
  if (!next || typeof next.then === "function") throw new Error("脚本状态修改必须同步完成");
  const normalized = migrateState(next, { defaultSites: DEFAULT_SITES }).state;
  getRecordSyncStore().commitState(normalized);
  cachedState = normalized;
  afterCommit();
  const mirrorSnapshot = structuredClone(cachedState);
  const mirror = writeQueue.catch(() => undefined).then(() => mirrorCompatibilityState(mirrorSnapshot));
  writeQueue = mirror;
  scheduleIncrementalGoogleSync();
  await mirror;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("userscripts:changed", userScriptSnapshot(cachedState));
  }
  return { ok: true };
}

async function stopUserScriptInstances(scriptId, reason = "disabled") {
  const stops = allRuntimeTabs().map(tab => {
    const contents = liveViewContents(tab.view);
    return contents && userScriptEngine ? userScriptEngine.stopScript(contents, scriptId, { reason }) : null;
  }).filter(Boolean);
  const results = await Promise.allSettled(stops);
  return { requiresReload: results.some(result => result.status === "rejected" || result.value?.requiresReload),
    cleanupFailed: results.some(result => result.status === "rejected" || (result.value?.stopped && result.value?.cleaned === false)) };
}

function userScriptPageContext(context) {
  return { tabId: context.tabId, workspaceId: context.workspaceId, browserProfileId: context.browserProfileId,
    persistentPartition: browserPartitionForProfile(context.browserProfileId) };
}

async function getUserScriptPageStatus() {
  const state = await getState();
  const context = activeUserScriptContext();
  if (!context) return { hasPage: false, scripts: [] };
  return getUserScriptServices().engine.getPageSnapshot(context.view.webContents, userScriptPageContext(context), state);
}

async function controlUserScriptPage(payload) {
  const context = activeUserScriptContext();
  if (!context || context.tabId !== payload?.tabId || context.view.webContents.id !== payload?.contentsId) throw new Error("当前网页已变化，请刷新脚本状态后重试");
  const contents = context.view.webContents;
  const engine = getUserScriptServices().engine;
  const state = await getState();
  const script = state.userScripts.find(item => item.id === payload.scriptId && !item.deletedAt);
  if (!script) throw new Error("脚本已不存在，请刷新列表");
  if (context !== activeUserScriptContext() || context.view?.webContents !== contents) throw new Error("当前网页已变化，请刷新脚本状态后重试");
  if (payload.action === "stop") {
    const result = await engine.stopScript(contents, script.id, { reason: "user-stopped", documentId: payload.documentId });
    return { ...result, message: result.cleaned
      ? "已停止可管理的脚本资源。原有网页修改可能仍保留，需要时可停用并刷新。"
      : result.reason || "权限与请求已撤销，页面资源清理未确认，请保存工作后刷新网页。" };
  }
  if (payload.action !== "disable-reload") throw new Error("不支持的脚本操作");
  let timer;
  try {
    const protection = await Promise.race([runtimeTabProtection(context), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("网页没有及时响应；请先保存工作并处理该网页，再重试。脚本未停用，页面未刷新。")), 8000);
    })]);
    if (protection.protected) throw new Error(`暂不能刷新：${protection.reason}。请先保存或关闭相关内容。`);
  } finally { clearTimeout(timer); }
  const current = await engine.getPageSnapshot(contents, userScriptPageContext(context));
  if (context !== activeUserScriptContext() || context.view?.webContents !== contents || current.documentId !== payload.documentId) throw new Error("当前网页已变化，本次未作更改");
  let stopped;
  await commitUserScriptState(latest => {
    if (context !== activeUserScriptContext() || context.view?.webContents !== contents || context.formDirty || engine.getDocumentId(contents) !== payload.documentId) throw new Error("页面或输入已变化，本次未刷新，请重新核对");
    return updateUserScriptEnabled(latest, script.id, false).state;
  }, () => { stopped = stopUserScriptInstances(script.id, "disabled"); });
  await stopped;
  if (context !== activeUserScriptContext() || context.view?.webContents !== contents || contents.isDestroyed() || engine.getDocumentId(contents) !== payload.documentId || context.formDirty || contents.isLoading()) {
    return { snapshot: userScriptSnapshot(), reloaded: false, message: "脚本已停用。页面或输入已变化，未自动刷新，请保存工作后手动刷新。" };
  }
  contents.reload();
  return { snapshot: userScriptSnapshot(), reloaded: true, message: "脚本已停用，当前网页正在刷新。" };
}

function getUserScriptServices() {
  if (userScriptEngine && userScriptSourceService) {
    return { engine: userScriptEngine, sources: userScriptSourceService };
  }
  userScriptSourceService = new UserScriptSourceService({ fetchFn: (...args) => net.fetch(...args) });
  userScriptEngine = new UserScriptEngine({
    getState,
    updateState: commitUserScriptState,
    recordExecution: async (execution) => {
      await getState();
      const result = appendUserScriptExecution(cachedState, execution);
      cachedState = result.state;
      scheduleUserScriptMetricsPersist();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("userscripts:execution", execution);
        mainWindow.webContents.send("userscripts:changed", userScriptSnapshot(cachedState));
        if (result.autoDisabled) {
          mainWindow.webContents.send("userscripts:auto-disabled", {
            scriptId: result.script.id,
            name: result.script.name,
            message: result.script.disabledReason,
          });
        }
      }
      if (result.autoDisabled && Notification.isSupported()) {
        const notification = new Notification({
          title: "网页脚本已自动暂停",
          body: `${result.script.name}：${result.script.disabledReason}`.slice(0, 500),
          icon: APP_ICON,
        });
        notification.on("click", () => void openMainWindowForTask());
        notification.show();
      }
      if (result.autoDisabled) void stopUserScriptInstances(result.script.id, "auto-disabled").catch(() => undefined);
    },
    openTab: async (runtime, payload) => {
      if (!isSafeWebUrl(payload?.url)) throw new Error("脚本请求打开的网址无效");
      await openTransientBrowserTab(runtime.workspaceId, payload.url, {
        background: payload.active === false,
        browserProfileId: runtime.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
      });
      return {
        opened: true,
        workspaceId: runtime.workspaceId,
        browserProfileId: runtime.browserProfileId || DEFAULT_BROWSER_PROFILE_ID,
        partition: browserPartitionForProfile(runtime.browserProfileId || DEFAULT_BROWSER_PROFILE_ID),
      };
    },
    showNotification: async (runtime, payload) => {
      const title = String(payload?.title || runtime.scriptName || "网页脚本").slice(0, 120);
      const body = String(payload?.text || "").slice(0, 500);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("userscripts:notification", {
          scriptId: runtime.scriptId,
          title,
          body,
        });
      }
      if (!Notification.isSupported()) return { supported: false, deliveredInApp: true };
      const notification = new Notification({
        title,
        body,
        icon: APP_ICON,
      });
      notification.on("click", () => void openMainWindowForTask());
      notification.show();
      return { supported: true, deliveredInApp: true };
    },
    setClipboard: async (_runtime, payload) => {
      const text = String(payload?.text || "").slice(0, 1_048_576);
      const type = String(payload?.type || "text/plain").toLowerCase();
      if (type === "html" || type === "text/html") clipboard.write({ html: text, text });
      else clipboard.writeText(text);
      return { ok: true, type };
    },
    fetchFn: (...args) => net.fetch(...args),
    onCommandsChanged: () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send("userscripts:commands-changed");
      }
    },
  });
  return { engine: userScriptEngine, sources: userScriptSourceService };
}

function activeUserScriptContext() {
  const context = activeBrowserContext();
  if (!context?.view || context.view.webContents.isDestroyed()) return null;
  return context;
}

async function runUserScriptsForContext(context, runAt) {
  if (!context?.view || context.view.webContents.isDestroyed()) return [];
  return getUserScriptServices().engine.runAt(context.view.webContents, {
    tabId: context.tabId,
    workspaceId: context.workspaceId,
    browserProfileId: context.browserProfileId,
    persistentPartition: browserPartitionForProfile(context.browserProfileId),
  }, runAt);
}

async function maybeOfferUserScriptInstall(context, rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { return; }
  if (url.protocol !== "https:" || !/\.user\.js$/i.test(url.pathname)) return;
  if (context.lastOfferedUserScriptUrl === url.toString()) return;
  context.lastOfferedUserScriptUrl = url.toString();
  const owner = mainWindow?.webContents;
  if (!owner || owner.isDestroyed()) return;
  try {
    const state = await getState();
    const existing = state.userScripts.find((script) =>
      !script.deletedAt && [script.sourceUrl, script.updateUrl, script.downloadUrl].includes(url.toString()));
    const review = await getUserScriptServices().sources.review({
      sourceType: "remoteUrl",
      sourceUrl: url.toString(),
      workspaceIds: [context.workspaceId],
      browserProfileIds: [context.browserProfileId],
    }, {
      updateOf: existing?.id || null,
      previousHash: existing?.sourceHash || null,
      previousSourceCode: existing?.sourceCode,
      previousScript: existing,
      owner: owner.id,
    });
    if (mainWindow?.webContents === owner && !owner.isDestroyed()) {
      owner.send("userscripts:review-ready", review);
    }
  } catch (error) {
    if (error?.code === "USERSCRIPT_SOURCE_CANCELLED") return;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("browser:notice", {
        title: "无法检查用户脚本",
        message: String(error?.message || "远程脚本读取失败").slice(0, 300),
        tone: "error",
      });
    }
  }
}

function registerIpc() {
  quickTools = createQuickTools({ electron: require('electron'), root: PROJECT_ROOT, icon: APP_ICON,
    getMainWindow: () => mainWindow,
    getTarget: () => {
      const focused = BrowserWindow.getFocusedWindow();
      for (const workspace of workspaceBrowserContexts.values()) for (const tab of workspace.tabs.values()) {
        if (tab.detachedWindow === focused && tab.view && !tab.view.webContents.isDestroyed()) return tab.view.webContents;
      }
      const current = activeBrowserContext();
      return current?.attached && current.viewOwner === 'main' ? current.view?.webContents || null : null;
    },
    getTargetOwner: contents => {
      for (const workspace of workspaceBrowserContexts.values()) for (const tab of workspace.tabs.values()) {
        if (tab.view?.webContents === contents) return browserOwnerWindow(tab);
      }
      return mainWindow;
    },
    getMail: getMailCodeService, getDownloads: () => getBrowserServices().downloads,
  });
  function requireMainFrame(event) {
    requireSiteLibraryMainFrame(event, mainWindow);
  }
  bookmarkSyncController = registerBookmarkSyncIpc({ ipcMain, app, shell, safeStorage, getMainWindow: () => mainWindow });
  function customerReturnTabForSender(event) {
    if (event.sender === mainWindow?.webContents) { requireMainFrame(event); return activeBrowserContext(); }
    const found = detachedTabForSender(event.sender);
    if (!found || event.senderFrame !== event.sender.mainFrame) throw new Error("只有栖页界面可以返回来源页面");
    return found.tab;
  }
  ipcMain.handle("customer-return:get", event => customerReturnService.snapshot(customerReturnTabForSender(event)));
  ipcMain.handle("customer-return:open", async (event, input) => {
    const target = customerReturnTabForSender(event);
    if (!target || target.tabId !== input?.targetTabId) return { ok: false, message: "当前标签已变化，请在客户资料页重新操作。" };
    let source;
    try { source = customerReturnService.sourceForReturn(target); }
    catch (error) { return { ok: false, message: error.message }; }
    const snapshot = await selectBrowserTab({ tabId: source.tabId });
    if (!source.detached) { mainWindow?.show(); mainWindow?.focus(); }
    mainWindow?.webContents.send("customer-shortcuts:opened", { state: cachedState, browserState: snapshot });
    return { ok: true };
  });
  registerRuntimeLocationIpc({ ipcMain, app, shell, getMainWindow: () => mainWindow });
  registerReleaseCleanupIpc({ ipcMain, app, shell, getMainWindow: () => mainWindow });
  ipcMain.handle("media:library", async (event, input) => {
    if (event.sender !== mainWindow?.webContents || (event.senderFrame && event.senderFrame !== event.sender.mainFrame)) throw new Error("只有栖页主界面可以操作下载与资料");
    const context = activeBrowserContext();
    const captured = { contents: context?.view?.webContents, workspaceId: context?.workspaceId || "personal" };
    await getState();
    const service = getMediaLibraryService();
    if (!mediaOwners.has(event.sender)) {
      mediaOwners.add(event.sender);
      event.sender.once("destroyed", () => service.cancelOwner(event.sender.id));
      event.sender.on("did-start-navigation", (_event, _url, inPlace, mainFrame) => { if (mainFrame && !inPlace) service.cancelOwner(event.sender.id); });
    }
    return service.handle({ id: event.sender.id, send: value => { if (!event.sender.isDestroyed()) event.sender.send("media:summary-progress", value); } }, input, captured);
  });
  dataSafetyService = registerDataSafetyIpc({
    ipcMain, dialog, app, getMainWindow: () => mainWindow, getState,
    stateErrorLogPath: () => `${dataFilePath()}.errors.log`,
    getRuntimeDiagnostics: () => getRuntimeDiagnostics().snapshot(),
    commitState: (next, { expectedDigest }) => runGoogleSyncOperation(async () => {
      if (checkinScheduler?.active.size) throw new Error("请先停止正在运行的签到检查，再重新预览恢复");
      for (;;) {
        const pending = writeQueue;
        await pending;
        if (pending === writeQueue) break;
      }
      {
        if (backupStateDigest(cachedState) !== expectedDigest) throw new Error("预览后数据已变化，请重新选择备份并预览");
        if (checkinScheduler?.active.size) throw new Error("请先停止正在运行的签到检查，再重新预览恢复");
        const normalized = migrateState(next, { defaultSites: DEFAULT_SITES }).state;
        getRecordSyncStore().commitState(normalized);
        cachedState = normalized;
        conversationService?.cancelAll();
        companionAIService?.cancelAll();
        desktopNotificationService?.closeAll();
        managedPopupService?.closeAll();
        for (const tab of allRuntimeTabs()) {
          closeDetachedWindow(tab, "close");
          destroySiteView(tab);
        }
        workspaceBrowserContexts.clear();
        workspaceBrowserActivationSequence += 1;
        activeBrowserWorkspaceId = null;
        syncActiveBrowserAliases(null);
        writeQueue = writeQueue.then(() => mirrorCompatibilityState(normalized));
        scheduleIncrementalGoogleSync();
      }
      await writeQueue;
      await activateWorkspaceBrowserContext(cachedState.activeWorkspaceId);
      companionRuntimeService?.updateSettings(cachedState.uiSettings?.companion || {});
      weatherService?.updateSettings(cachedState.uiSettings?.companion?.weather || {});
      await refreshTaskRuntimeSettings();
      mainWindow?.webContents.send("state:changed", cachedState);
      mainWindow?.webContents.send("companion:memory-updated", companionMemorySnapshot(cachedState));
      return cachedState;
    }),
  });
  ipcMain.handle("ui-actions:list", async () => uiActionRegistry.snapshot({}));
  ipcMain.handle("ui-actions:audit", async () => createUIActionAuditReport());
  ipcMain.handle("shortcuts:get", async (_event, platform) =>
    shortcutRegistry.snapshot(await getState(), platform));
  ipcMain.handle("shortcuts:update", async (_event, input) => {
    const result = shortcutRegistry.updateState(await getState(), input);
    if (result.requiresResolution) {
      return {
        ...shortcutRegistry.snapshot(result.state, input?.platform),
        requiresResolution: true,
        pendingBinding: result.binding,
        conflictBindings: result.conflicts,
      };
    }
    await commitStateCandidate(result.state);
    return shortcutRegistry.snapshot(cachedState, input?.platform);
  });
  ipcMain.handle("shortcuts:reset", async (_event, options) => {
    const state = shortcutRegistry.resetState(await getState(), options);
    await commitStateCandidate(state);
    return shortcutRegistry.snapshot(cachedState, options?.platform);
  });
  ipcMain.handle("shortcuts:dispatch", async (_event, request) =>
    shortcutDispatcher.authorize(await getState(), request));
  ipcMain.handle("companion:get-runtime", async () => (await initializeCompanionRuntime()).snapshot());
  ipcMain.handle("companion:toggle-page-panel", async (event) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false };
    const context = activeBrowserContext();
    const contents = context?.view?.webContents;
    if (!contents || contents.isDestroyed() || !isSafeWebUrl(contents.getURL())) return { ok: false, reason: "no-page" };
    if (!(await installCompanionPageWidget(context))) return { ok: false, reason: "unavailable" };
    const result = await contents.executeJavaScriptInIsolatedWorld(COMPANION_WIDGET_WORLD_ID, [{code: "globalThis.__qiyeXiaoxuWidget?.togglePanel()"}], true);
    return { ok: true, open: result === true };
  });
  ipcMain.handle("companion:action", async (_event, payload) => {
    return performCompanionRuntimeAction(String(payload?.action || ""), payload || {});
  });
  ipcMain.on("companion:meaningful-action", () => companionRuntimeService?.recordMeaningfulAction());
  ipcMain.handle("companion:get-weather", async () => (await initializeWeatherService()).status());
  ipcMain.handle("companion:refresh-weather", async () => {
    const service = await initializeWeatherService();
    try {
      const result = await service.refresh({ force: true });
      return { ok: true, ...result, status: service.status() };
    } catch (error) {
      return { ok: false, error: { code: String(error?.code || "WEATHER_ERROR"), message: String(error?.message || "无法刷新天气").slice(0, 300) }, status: service.status() };
    }
  });
  ipcMain.handle("companion:cancel-weather", async () => { weatherService?.cancel(); return { ok: true }; });
  ipcMain.handle("companion:ai-status", async () => getCompanionAIServices().ai.status());
  ipcMain.handle("companion:conversations", async (event, input = {}) => {
    requireMainFrame(event);
    const service = getConversationService();
    if (["draft-get", "draft-set", "draft-move"].includes(input.action)) return service.draft(input.action, input);
    if (input.action === "list") return service.list(input);
    if (input.action === "detail") return service.detail(await getState(), conversationWorkspaceId(input.workspaceId), input.id);
    if (!["create", "update", "select", "delete", "restore"].includes(input.action)) throw new Error("无效的对话操作");
    return service.manage(input.action, input);
  });
  const exportConversation = require("./companion/conversation-export.cjs").createConversationExporter({
    getState, isBusy: id => getConversationService().busy.has(id),
    selectFile: ({ fileName, format }) => dialog.showSaveDialog(mainWindow, {
      title: "导出当前对话", defaultPath: path.join(app.getPath("documents"), fileName),
      filters: [{ name: format === "markdown" ? "Markdown 文档" : "TXT 文本", extensions: [format === "markdown" ? "md" : "txt"] }],
      properties: ["createDirectory", "showOverwriteConfirmation"],
    }),
  });
  ipcMain.handle("companion:export-conversation", async (event, input) => {
    requireMainFrame(event);
    return exportConversation(input);
  });
  ipcMain.handle("history:query", async (event, input = {}) => {
    if (event.sender !== mainWindow?.webContents) throw new Error("只能从栖页查看历史");
    return queryBrowsingHistory((await getState()).browsingHistory, input);
  });
  ipcMain.handle("search:library", async (event, input = {}) => {
    if (event.sender !== mainWindow?.webContents) throw new Error("只能从栖页搜索");
    const state = await getState();
    const query = String(input.query || "").trim().slice(0, 200);
    if (!query) return { history: [], conversations: [], media: [] };
    const mediaStore = getMediaLibraryStore();
    const media = ["video", "offline"].flatMap(kind => mediaStore.listItems({ query, kind, status: "completed", limit: 5 }).items)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)).slice(0, 5);
    return { history: queryBrowsingHistory(state.browsingHistory, { query, limit: 5 }).items,
      conversations: state.uiSettings.companion.memory.enabled ? listConversations(state, { query, archived: "all", limit: 5 }).items : [],
      media };
  });
  ipcMain.handle("companion:page-widget-action", async (event, request) => {
    const context = runtimeTabForWebContentsId(event.sender.id);
    if (
      !context
      || context.view?.webContents !== event.sender
      || !isSafeWebUrl(event.sender.getURL())
      || (event.senderFrame && event.senderFrame !== event.sender.mainFrame)
    ) {
      return { ok: false, error: { code: "WIDGET_CONTEXT_INVALID", message: "小序悬浮组件上下文无效" } };
    }
    const action = String(request?.action || "");
    try {
      if (action === "cancel") return { ok: true, cancelled: getConversationService().cancel(event.sender.id, request?.payload?.requestId) };
      if (action === "conversation.new") {
        await getConversationService().manage("create", { workspaceId: context.workspaceId });
        return { ok: true, value: { memory: companionMemorySnapshot(await getState(), context.workspaceId) } };
      }
      if (action === "conversation.open") {
        mainWindow?.show();
        mainWindow?.webContents.send("companion:open-conversations", { workspaceId: context.workspaceId });
        return { ok: true };
      }
      const runtimeService = await initializeCompanionRuntime();
      if (action === "status") {
        const weather = (await initializeWeatherService()).status();
        const ai = await getCompanionAIServices().ai.status();
        // Fullscreen may change while weather or AI configuration is loading.
        // Sample at reply time so a late status cannot undo the newer broadcast.
        return { ok: true, value: companionPageWidgetSnapshot(runtimeService.snapshot(), { weather, ai, memory: companionMemorySnapshot(cachedState, context.workspaceId) }) };
      }
      if (action === "weather.refresh") {
        const service = await initializeWeatherService();
        await service.refresh({ force: true });
        const ai = await getCompanionAIServices().ai.status();
        return { ok: true, value: companionPageWidgetSnapshot(runtimeService.snapshot(), { weather: service.status(), ai }) };
      }
      if (action === "ask") {
        const question = String(request?.payload?.question || "").trim().slice(0, 4_000);
        if (!question) return { ok: false, error: { code: "INVALID_INPUT", message: "请输入想问小序的问题" } };
        return handleConversationRequest(event, { ...request.payload, question, action: isPageSummaryRequest(question) ? "summarize" : "ask" }, context);
      }
      if (action === "summarize") {
        return handleConversationRequest(event, { ...request.payload, question: "总结当前网页", action: "summarize" }, context);
      }
      if (action === "summary.draft") {
        return { ok: true, value: openCompanionSummaryDraft(request?.payload?.summaryId, request?.payload?.kind, event.sender.id) };
      }
      return { ok: false, error: { code: "WIDGET_ACTION_UNSUPPORTED", message: "当前小序操作尚未开放" } };
    } catch (error) {
      if (action === "weather.refresh") {
        return { ok: false, error: { code: String(error?.code || "WEATHER_ERROR"), message: String(error?.message || "天气刷新失败").slice(0, 300) } };
      }
      return { ok: false, error: publicCompanionAIError(error) };
    }
  });
  ipcMain.handle("companion:ask", async (event, payload) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false, error: { code: "INVALID_SENDER", message: "操作窗口无效" } };
    return handleConversationRequest(event, payload, null);
  });
  ipcMain.handle("companion:get-memory", async () => companionMemorySnapshot(await getState()));
  ipcMain.handle("companion:edit-memory-fact", async (event, input) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false, error: { code: "INVALID_SENDER", message: "只能在设置中编辑记忆" } };
    try {
      companionMemoryEpoch += 1;
      companionMemoryWriteQueue = companionMemoryWriteQueue.catch(() => undefined).then(async () => {
        const current = await getState();
        const companionMemoryFacts = editMemoryFact(current.companionMemoryFacts, input);
        return commitStateCandidate({ ...current, companionMemoryFacts });
      });
      const state = await companionMemoryWriteQueue;
      const memory = companionMemorySnapshot(state);
      broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { memory });
      mainWindow.webContents.send("companion:memory-updated", memory);
      return { ok: true, state, memory };
    } catch (error) {
      return { ok: false, error: { code: error?.code || "MEMORY_EDIT_FAILED", message: error?.message || "记忆修改失败" } };
    }
  });
  ipcMain.handle("companion:summary-draft", async (event, input) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false, error: { message: "操作窗口无效" } };
    try { return { ok: true, value: openCompanionSummaryDraft(input?.summaryId, input?.kind) }; }
    catch (error) { return { ok: false, error: { message: error?.message || "无法创建草稿" } }; }
  });
  ipcMain.handle("companion:clear-memory", async () => {
    conversationService?.cancelAll();
    companionAIService?.cancelAll();
    companionMemoryEpoch += 1;
    let threadIds;
    let conversationIds;
    let factIds;
    companionMemoryWriteQueue = companionMemoryWriteQueue.catch(() => undefined).then(async () => {
      const current = await getState();
      threadIds = (current.companionConversations || []).map(item => item.id);
      conversationIds = (current.companionConversationEntries || []).map(item => item.id).filter(Boolean);
      factIds = (current.companionMemoryFacts || []).map(item => item.id).filter(Boolean);
      const drafts = getConversationDraftStore();
      return commitStateCandidate({ ...current, companionConversations: [], companionConversationEntries: [], companionMemoryFacts: [] }, { beforeCommit: () => drafts.clearAll() });
    });
    const state = await companionMemoryWriteQueue;
    // These updates share one metadata file and must merge in sequence.
    await appendGoogleTombstones("companionConversations", threadIds);
    await appendGoogleTombstones("companionConversationEntries", conversationIds);
    await appendGoogleTombstones("companionMemoryFacts", factIds);
    const memory = { ...companionMemorySnapshot(state), draftsCleared: true };
    broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { memory });
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("companion:memory-updated", memory);
    return { ok: true, state, memory };
  });
  ipcMain.handle("companion:delete-memory-fact", async (_event, memoryId) => {
    const id = String(memoryId || "").trim().slice(0, 120);
    if (!id) return { ok: false, error: { code: "INVALID_INPUT", message: "记忆编号无效" } };
    companionMemoryWriteQueue = companionMemoryWriteQueue.catch(() => undefined).then(async () => {
      const current = await getState();
      const companionMemoryFacts = normalizeMemoryFacts(current.companionMemoryFacts).filter((fact) => fact.id !== id);
      return commitStateCandidate({ ...current, companionMemoryFacts });
    });
    const state = await companionMemoryWriteQueue;
    await appendGoogleTombstones("companionMemoryFacts", id);
    const memory = companionMemorySnapshot(state);
    broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { memory });
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("companion:memory-updated", memory);
    return { ok: true, state, memory };
  });
  ipcMain.handle("companion:summarize-page", async (event, payload) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false, error: { code: "INVALID_SENDER", message: "操作窗口无效" } };
    return handleConversationRequest(event, { ...payload, question: "总结当前网页", action: "summarize" });
  });
  ipcMain.handle("companion:explain-selection", async () => {
    const context = activeBrowserContext();
    if (!context?.view || context.view.webContents.isDestroyed()) return { ok: false, error: { code: "DATA_UNAVAILABLE", message: "当前没有可解释的网页选区" } };
    const shown = await getTranslationServices().selection.queryCurrentSelection(context.view.webContents, context);
    return shown ? { ok: true } : { ok: false, error: { code: "SELECTION_UNAVAILABLE", message: "请先在网页中选择文字" } };
  });
  ipcMain.handle("companion:cancel-ai", async (event, requestId) => ({ ok: true, cancelled: getConversationService().cancel(event.sender.id, requestId) }));
  ipcMain.handle("customer-shortcuts:list", async (event, query) => {
    requireMainFrame(event);
    return customerShortcuts(await getState(), query, getInteractionStore().preferences());
  });
  ipcMain.handle("customer-context:scan", async (event, input) => {
    requireMainFrame(event);
    return getCustomerContextService().scan(input);
  });
  ipcMain.handle("customer-context:open", async (event, input) => {
    requireMainFrame(event);
    return getCustomerContextService().open(input);
  });
  ipcMain.handle("customer-context:credentials", async (event, input) => {
    requireMainFrame(event);
    return getCustomerContextService().credentials(input);
  });
  ipcMain.handle("customer-context:reveal", async (event, input) => {
    requireMainFrame(event);
    return getCustomerContextService().secret({ ...input, action: 'reveal' });
  });
  ipcMain.handle("customer-context:copy", async (event, input) => {
    requireMainFrame(event);
    return getCustomerContextService().secret({ ...input, action: 'copy' });
  });
  ipcMain.handle("customer-shortcuts:pin", async (event, input) => {
    requireMainFrame(event);
    if (typeof input?.pinned !== "boolean") throw new Error("置顶选项无效");
    const target = requireCustomerShortcut(await getState(), input);
    getInteractionStore().updateCustomer(target, { pinned: input.pinned });
    return { ok: true };
  });
  ipcMain.handle("customer-shortcuts:update-aliases", async (event, input) => {
    requireMainFrame(event);
    const target = requireCustomerShortcut(await getState(), input);
    return { ok: true, ...getInteractionStore().updateCustomer(target, { aliases: input.aliases }) };
  });
  ipcMain.handle("form-draft:get", (event, key) => { requireMainFrame(event); return getInteractionStore().getDraft(key); });
  ipcMain.handle("form-draft:save", (event, input) => { requireMainFrame(event); return getInteractionStore().saveDraft(input); });
  registerEnglishIpc({
    ipcMain,
    requireTrusted: event => { if (!englishWindowController?.isTrusted(event)) requireMainFrame(event); },
    getStore: getEnglishLearningStore, getReview: getEnglishReviewService,
    getAIStatus: () => getCompanionAIServices().ai.status(), getWindows: getEnglishWindows,
    imports: getEnglishImports(), notifyChanged: notifyEnglishChanged,
    openMainSettings: async () => {
      if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
      const target = mainWindow;
      if (target.isMinimized()) target.restore();
      target.show(); target.focus();
      if (target.webContents.isLoadingMainFrame()) await new Promise((resolve, reject) => {
        const cleanup = () => { clearTimeout(timer); target.webContents.removeListener("did-finish-load", finish); target.removeListener("closed", fail); };
        const finish = () => { cleanup(); resolve(); };
        const fail = () => { cleanup(); reject(new Error("主窗口尚未准备好，请稍后再试。")); };
        const timer = setTimeout(fail, 20_000);
        target.webContents.once("did-finish-load", finish); target.once("closed", fail);
      });
      const opened = await target.webContents.executeJavaScript("Promise.resolve(appInitialization).then(() => navigateTo('settings?section=translation&panel=translation'))");
      return { opened: opened !== false };
    },
  });
  ipcMain.handle("customer-shortcuts:save", async (event, input) => {
    requireMainFrame(event);
    const result = await getSiteLibraryEditService().handle(event.sender.id, "add", customerSiteInput(input));
    mainWindow.webContents.send("sites:changed", { sites: cachedState.sites });
    return { existed: result.existed, site: result.site };
  });
  ipcMain.handle("customer-shortcuts:open", async (event, input) => {
    requireMainFrame(event);
    return openCustomerShortcut(input);
  });
  ipcMain.handle("state:get", async () => {
    const state = await getState();
    return {
      ...state,
      companionConversationCount: state.companionConversationEntries?.length || 0,
      companionConversationEntries: [],
      timelineEvents: [],
      habits: [],
      habitCheckIns: [],
      habitReminders: [],
      rewardLedger: [],
      usageDayAggregates: [],
      contentTagMergeRecords: [],
    };
  });
  ipcMain.handle("settings:update-ui", async (_event, patch) => {
    const state = await getState();
    const result = updateUiSettingsInState(state, patch, {
      defaultSites: DEFAULT_SITES,
    });
    cachedState = result.state;
    const companionSettings = Object.hasOwn(patch || {}, "companion")
      ? normalizeCompanionSettings(result.uiSettings.companion)
      : null;
    if (companionSettings) {
      if (!companionSettings.memory.enabled) conversationService?.cancelAll();
      cachedState.companionConversationEntries = normalizeConversationMemory(
        cachedState.companionConversationEntries,
        { maxTurns: companionSettings.memory.maxTurns },
      );
    }
    await persistState();
    if (Object.hasOwn(patch || {}, "browserMemory")) {
      await getWebViewLifecycleManager().updateSettings(result.uiSettings.browserMemory);
    }
    if (companionSettings) {
      companionRuntimeService?.updateSettings(companionSettings);
      weatherService?.updateSettings(companionSettings.weather);
      const memory = companionMemorySnapshot(cachedState);
      broadcastCompanionPageWidget(companionRuntimeService?.snapshot(), { memory });
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("companion:memory-updated", memory);
    }
    return { state: cachedState, uiSettings: result.uiSettings };
  });
  ipcMain.handle("sites:organize", (event, input) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "organize", input);
  });
  ipcMain.handle("search:get-state", async () => {
    const state = await getState();
    return globalSearchService.snapshot(state.uiSettings?.search, state.searchHistory);
  });
  ipcMain.handle("search:resolve-input", async (_event, payload) => {
    const state = await getState();
    return resolveSearchInput(payload?.input, payload?.engineId, state);
  });
  ipcMain.handle("search:update-settings", async (_event, patch) => {
    const state = await getState();
    const search = normalizeSearchSettings({
      ...state.uiSettings?.search,
      ...(patch && typeof patch === "object" ? patch : {}),
    }, globalSearchService.registry);
    const result = updateUiSettingsInState(state, { search }, {
      defaultSites: DEFAULT_SITES,
    });
    result.state.searchHistory = normalizeSearchHistory(result.state.searchHistory, search);
    cachedState = result.state;
    await persistState();
    return globalSearchService.snapshot(search, cachedState.searchHistory);
  });
  ipcMain.handle("search:remove-history", async (_event, historyId) => {
    const state = await getState();
    const settings = currentSearchSettings(state);
    state.searchHistory = normalizeSearchHistory(state.searchHistory, settings)
      .filter((item) => item.id !== String(historyId || ""));
    state.updatedAt = new Date().toISOString();
    cachedState = state;
    await persistState();
    await appendGoogleTombstones("searchHistory", historyId);
    return globalSearchService.snapshot(settings, state.searchHistory);
  });
  ipcMain.handle("search:clear-history", async () => {
    const state = await getState();
    const removedIds = state.searchHistory.map((item) => item.id);
    state.searchHistory = [];
    state.updatedAt = new Date().toISOString();
    cachedState = state;
    await persistState();
    await appendGoogleTombstones("searchHistory", removedIds);
    return globalSearchService.snapshot(currentSearchSettings(state), []);
  });
  ipcMain.handle("workspace:set-active", async (_event, workspaceId) => {
    const state = await getState();
    const result = setActiveWorkspaceInState(state, String(workspaceId || ""), {
      defaultSites: DEFAULT_SITES,
    });
    cachedState = result.state;
    await persistState();
    const browserState = await activateWorkspaceBrowserContext(
      result.workspace.id,
    );
    return { state: cachedState, workspace: result.workspace, browserState };
  });
  ipcMain.handle("sites:add", (event, input) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "add", input);
  });
  ipcMain.handle("sites:update", (event, input) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "update", input);
  });
  ipcMain.handle("sites:delete", (event, siteId) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "delete", siteId);
  });
  ipcMain.handle("sites:reorder", (event, input) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "reorder", input);
  });
  ipcMain.handle("sites:move", (event, input) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "move", input);
  });
  ipcMain.handle("sites:toggle-pin", (event, siteId) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "pin", siteId);
  });
  ipcMain.handle("sites:batch-edit", (event, input) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "batch", input);
  });
  ipcMain.handle("sites:undo-edit", (event, undoId) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "undo", undoId);
  });
  ipcMain.handle("sites:get-edit-undo", (event) => {
    requireMainFrame(event);
    return getSiteLibraryEditService().handle(event.sender.id, "get-undo");
  });
  ipcMain.handle("sites:open", (_event, payload) =>
    openSiteById(payload?.siteId || payload, payload?.bounds),
  );
  ipcMain.handle("sites:open-group", (event, payload) => {
    requireMainFrame(event);
    return openSiteGroup(payload);
  });
  ipcMain.handle("chrome:profiles", () => listChromeProfiles());
  ipcMain.handle("chrome:import", (_event, profileId) =>
    importChromeBookmarks(String(profileId || "")),
  );
  ipcMain.handle("chrome:clear-import", () => clearImportedChromeBookmarks());
  ipcMain.handle("google:sync-status", () => googleSyncStatus());
  ipcMain.handle("data-status:show-menu", () => showDataStatusMenu());
  ipcMain.handle("google:import-oauth-client", () => importGoogleOAuthClient());
  ipcMain.handle("google:sign-in", () => signInGoogle());
  ipcMain.handle("google:sign-out", () => signOutGoogle());
  ipcMain.handle("google:sync-now", () => syncGoogleNow());
  ipcMain.handle("google:restore", () => restoreGoogleCloudData());
  ipcMain.handle("google:test-connection", () => testGoogleDriveConnection());
  ipcMain.handle("google:resolve-conflict", (_event, strategy) =>
    resolveGoogleSyncConflict(strategy));
  ipcMain.handle("connectors:list", async () => {
    const services = getConnectorServices();
    const definitions = services.registry.list();
    const statuses = await Promise.all(
      definitions.map(async (definition) => {
        try {
          return await services.connections.getStatus(definition.id);
        } catch (error) {
          return {
            connectorType: definition.id,
            status: "error",
            configured: false,
            error: publicConnectorError(error),
          };
        }
      }),
    );
    return definitions.map((definition) => ({
      ...definition,
      status: statuses.find((item) => item.connectorType === definition.id) || null,
    }));
  });
  ipcMain.handle("connectors:get-status", async (_event, connectorType) => {
    try {
      return { ok: true, value: await getConnectorServices().connections.getStatus(connectorType) };
    } catch (error) {
      return { ok: false, error: publicConnectorError(error) };
    }
  });
  ipcMain.handle("connectors:configure", async (_event, payload) => {
    try {
      const value = await getConnectorServices().connections.configure(
        payload?.connectorType,
        payload?.publicConfig,
      );
      return { ok: true, value, state: await getState() };
    } catch (error) {
      return { ok: false, error: publicConnectorError(error) };
    }
  });
  ipcMain.handle("connectors:connect", async (_event, connectorType) => {
    try {
      return { ok: true, value: await getConnectorServices().connections.connect(connectorType) };
    } catch (error) {
      return { ok: false, error: publicConnectorError(error) };
    }
  });
  ipcMain.handle("connectors:disconnect", async (_event, connectorType) => {
    try {
      return { ok: true, value: await getConnectorServices().connections.disconnect(connectorType) };
    } catch (error) {
      return { ok: false, error: publicConnectorError(error) };
    }
  });
  ipcMain.handle("connectors:get-dashboard", async () => {
    try {
      return { ok: true, value: await getConnectorServices().zoho.getDashboard() };
    } catch (error) {
      return { ok: false, error: publicConnectorError(error) };
    }
  });
  ipcMain.handle("connectors:refresh-dashboard", async () => {
    try {
      return { ok: true, value: await refreshZohoDashboard() };
    } catch (error) {
      return { ok: false, error: publicConnectorError(error) };
    }
  });
  ipcMain.handle("connectors:cancel-dashboard", async () => {
    const active = Boolean(zohoDashboardAbortController && !zohoDashboardAbortController.signal.aborted);
    if (active) zohoDashboardAbortController.abort();
    return { ok: true, value: { cancelled: active } };
  });
  ipcMain.handle("connectors:get-ticket-context", async (_event, ticketId) => {
    try {
      return {
        ok: true,
        value: await getConnectorServices().zoho.getTicketContext(ticketId),
      };
    } catch (error) {
      return { ok: false, error: publicConnectorError(error) };
    }
  });
  ipcMain.handle("browser:open-zoho-ticket", async (_event, payload) => {
    try {
      const ticketId = String(payload?.ticketId || "");
      if (!/^\d{6,30}$/.test(ticketId)) throw new Error("无法可靠识别 Zoho 工单编号");
      const status = await getConnectorServices().zoho.getStatus();
      const base = String(status.publicConfig?.webBaseUrl || "").replace(/\/$/, "");
      if (!base) throw new Error("Zoho Desk 网页入口尚未配置");
      const url = safeZohoTicketNavigationUrl(payload?.webUrl, base, ticketId);
      await switchStoredActiveWorkspace("work");
      if (activeBrowserWorkspaceId !== "work") {
        await activateWorkspaceBrowserContext("work", { attach: false, restore: false });
      }
      const browser = await openTransientBrowserTab("work", url, {
        title: payload?.title || `Zoho #${ticketId}`,
        bounds: payload?.bounds,
        reliableContext: {
          system: "zoho-desk",
          objectType: "ticket",
          objectId: ticketId,
        },
      });
      return { ok: true, value: browser, state: await getState() };
    } catch (error) {
      return { ok: false, error: publicConnectorError(error) };
    }
  });
  ipcMain.handle("system:info", async () => ({
    dataDirectory: app.getPath("userData"),
    dataFile: dataFilePath(),
    chromeDetected: Boolean(chromeUserDataPath() && fs.existsSync(chromeUserDataPath())),
    platform: process.platform,
    version: app.getVersion(),
    development: !app.isPackaged,
    prodLocal: process.argv.includes("--prod-local"),
  }));
  ipcMain.handle("system:open-data-folder", async () => {
    await fsp.mkdir(app.getPath("userData"), { recursive: true });
    const result = await shell.openPath(app.getPath("userData"));
    return { ok: !result, error: result || "" };
  });
  ipcMain.handle("system:open-external", async (_event, rawUrl) => {
    const url = normalizeUrl(rawUrl);
    await shell.openExternal(url);
    return true;
  });
  ipcMain.handle("browser-extensions:list", (_event, profileId) =>
    browserExtensionSnapshot(profileId),
  );
  ipcMain.handle("browser-extensions:import", (_event, profileId) =>
    importBrowserExtension(profileId),
  );
  ipcMain.handle("browser-extensions:set-enabled", async (_event, payload) => {
    const profile = browserExtensionProfile(payload?.profileId);
    const targetSession = getBrowserSession(profile.id);
    await targetSession.readyPromise;
    const snapshot = await getBrowserExtensionManager().setEnabled(
      profile.id,
      payload?.extensionId,
      payload?.enabled === true,
    );
    return { profiles: BROWSER_EXTENSION_PROFILES, profile: { ...profile }, ...snapshot };
  });
  ipcMain.handle("browser-extensions:remove", async (_event, payload) => {
    const profile = browserExtensionProfile(payload?.profileId);
    const current = await browserExtensionSnapshot(profile.id);
    const extension = current.extensions.find((item) => item.id === String(payload?.extensionId || ""));
    if (!extension) throw new Error("找不到这个扩展");
    const confirmation = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      title: "卸载浏览器扩展",
      message: `确定从“${profile.name}”身份卸载 ${extension.name}？`,
      detail: "扩展复制到栖页的数据目录会被删除；Chrome 中原有的扩展不会受影响。",
      buttons: ["卸载", "取消"],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    if (confirmation.response !== 0) return { canceled: true, ...current };
    const snapshot = await getBrowserExtensionManager().remove(profile.id, extension.id);
    return { canceled: false, profiles: BROWSER_EXTENSION_PROFILES, profile: { ...profile }, ...snapshot };
  });
  ipcMain.handle("browser-extensions:open-folder", async () => {
    const extensionRoot = path.join(app.getPath("userData"), "browser-extensions");
    await fsp.mkdir(extensionRoot, { recursive: true });
    const error = await shell.openPath(extensionRoot);
    if (error) throw new Error(error);
    return { ok: true };
  });
  ipcMain.handle("browser-extensions:actions-state", async (_event, partition) => {
    const { api } = await browserExtensionActionApi(partition);
    return api.getState();
  });
  ipcMain.handle("browser-extensions:observe-actions", async (event, partition) => {
    const { api } = await browserExtensionActionApi(partition);
    api.observers.add(event.sender);
    event.sender.once("destroyed", () => api.observers.delete(event.sender));
    return { ok: true };
  });
  ipcMain.handle("browser-extensions:activate-action", async (event, payload = {}) => {
    const extensionId = String(payload.extensionId || "");
    if (!/^[a-p]{32}$/.test(extensionId)) throw new Error("扩展 ID 无效");
    const { api, profile } = await browserExtensionActionApi(payload.partition);
    const targetSession = getBrowserSession(profile.id);
    if (!targetSession.extensions.getExtension(extensionId)) throw new Error("扩展未在当前浏览身份中加载");
    const tabId = Number(payload.tabId);
    const rect = payload.anchorRect || {};
    api.activate(
      { type: "frame", sender: event.sender },
      {
        eventType: payload.eventType === "contextmenu" ? "contextmenu" : "click",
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
    return { ok: true };
  });
  ipcMain.handle("browser:show", async (_event, payload) => {
    if (payload?.siteId) await markSiteOpened(payload.siteId);
    return showBrowser(payload);
  });
  ipcMain.handle("browser:open-input", (_event, payload) => openSearchInput(payload));
  ipcMain.on("browser:hide", () => {
    hideMainBrowserViews();
    scheduleLifecycleEnforcement("browser-hidden");
  });
  ipcMain.on("browser:bounds", (_event, bounds) => applySiteViewBounds(bounds));
  ipcMain.handle("browser:split", (event, input) => {
    requireMainFrame(event);
    return browserSplitAction(input);
  });
  ipcMain.on("browser:resize-active", (event, active) => {
    if (event.sender !== mainWindow?.webContents || typeof active !== "boolean") return;
    setSidebarResizing(active);
  });
  ipcMain.handle("browser:action", (_event, payload) =>
    browserAction(payload?.action, payload?.value),
  );
  ipcMain.handle("browser:select-tab", (_event, payload) =>
    selectBrowserTab(payload),
  );
  ipcMain.handle("browser:duplicate-tab", (_event, payload) =>
    duplicateBrowserTab(payload),
  );
  ipcMain.handle("browser:copy-tab-url", (_event, payload) =>
    copyBrowserTabUrl(payload),
  );
  ipcMain.handle("browser:open-tab-external", (_event, payload) =>
    openBrowserTabExternal(payload),
  );
  ipcMain.handle("browser:toggle-tab-mute", (_event, payload) =>
    toggleBrowserTabMute(payload),
  );
  ipcMain.handle("browser:show-tab-context-menu", (event, payload) =>
    showBrowserTabContextMenu(event, payload),
  );
  ipcMain.handle("browser:show-tab-group-context-menu", (event, payload) =>
    showBrowserTabGroupContextMenu(event, payload),
  );
  ipcMain.handle("tab-groups:create", (_event, payload) =>
    createTabGroupOperation(payload),
  );
  ipcMain.handle("tab-groups:update", (_event, payload) =>
    updateTabGroupOperation(payload),
  );
  ipcMain.handle("tab-groups:assign-tabs", (_event, payload) =>
    assignTabsToGroupOperation(payload),
  );
  ipcMain.handle("tab-groups:reorder-tabs", (_event, payload) =>
    reorderBrowserTabsOperation(payload),
  );
  ipcMain.handle("tab-groups:reorder-groups", (_event, payload) =>
    reorderTabGroupsOperation(payload),
  );
  ipcMain.handle("tab-groups:merge", (_event, payload) =>
    mergeTabGroupsOperation(payload),
  );
  ipcMain.handle("tab-groups:undo-merge", () => undoTabGroupMergeOperation());
  ipcMain.handle("tab-groups:ungroup", (_event, payload) =>
    ungroupTabGroupOperation(payload),
  );
  ipcMain.handle("tab-groups:delete-empty", (_event, payload) =>
    deleteEmptyTabGroupOperation(payload),
  );
  ipcMain.handle("tab-groups:close", (_event, payload) =>
    closeTabGroupOperation(payload),
  );
  ipcMain.handle("tab-groups:suggest-sites", (_event, payload) =>
    suggestSiteTabGroupsOperation(payload),
  );
  ipcMain.handle("tab-groups:detect-duplicates", (_event, payload) =>
    duplicateTabReport(payload),
  );
  ipcMain.handle("tab-groups:resolve-duplicates", (_event, payload) =>
    resolveDuplicateTabsOperation(payload),
  );
  ipcMain.handle("browser:show-address-context-menu", (event) =>
    showAddressContextMenu(event),
  );
  ipcMain.handle("sites:duplicate-tab", (_event, payload) =>
    duplicateSiteTab(payload),
  );
  ipcMain.handle("browser:close-tab", (_event, payload) =>
    closeBrowserTab(payload),
  );
  ipcMain.handle("browser:restore-closed-tab", (event, payload) => {
    requireMainFrame(event);
    return restoreRecentlyClosedBrowserTab(payload);
  });
  ipcMain.handle("browser:detach-tab", (_event, payload) =>
    detachBrowserTab(payload),
  );
  ipcMain.handle("browser:reattach-tab", (_event, payload) =>
    reattachBrowserTab(payload),
  );
  ipcMain.handle("browser:focus-detached-tab", (_event, payload) =>
    focusDetachedBrowserTab(payload),
  );
  ipcMain.on("browser:form-guard", (event, payload) => {
    if (event.senderFrame !== event.sender.mainFrame || typeof payload?.dirty !== "boolean") return;
    const tab = allRuntimeTabs().find(item => item.view?.webContents === event.sender);
    if (!tab) return;
    tab.formGuardReady = true;
    tab.formDirty = payload.dirty;
  });
  ipcMain.handle("browser:get-lifecycle", () => lifecycleSnapshot());
  ipcMain.handle("browser:get-resources", () => browserResourceSnapshot());
  ipcMain.handle("browser:get-navigation-performance", () => navigationPerformanceTracer.snapshot());
  ipcMain.handle("browser:set-keep-running", async (_event, payload) => {
    const found = findRuntimeTab(payload?.tabId);
    if (!found) throw new Error("找不到网页标签");
    found.tab.keepRunning = payload?.keepRunning === true;
    persistWorkspaceBrowserWorkspace(found.workspace);
    await getWebViewLifecycleManager().enforce("keep-running-changed");
    emitWorkspaceBrowserState(found.workspace);
    return lifecycleSnapshot();
  });
  ipcMain.handle("browser:suspend-tab", async (_event, payload) => {
    const found = findRuntimeTab(payload?.tabId);
    if (!found) throw new Error("找不到网页标签");
    if (visibleRuntimeTabIds().has(found.tab.tabId)) throw new Error("当前显示的页面不能休眠");
    const checkedView = found.tab.view;
    if (!checkedView) return lifecycleSnapshot();
    const protection = await getWebViewLifecycleManager().checkProtection(found.tab, checkedView);
    if (protection.protected) throw new Error(`页面暂不能休眠：${protection.reason}`);
    if (found.tab.view !== checkedView) throw new Error("页面状态已改变，请重试");
    await suspendRuntimeTab(found.tab, "manual");
    emitWorkspaceBrowserState(found.workspace);
    return lifecycleSnapshot();
  });
  ipcMain.handle("resources:list", () => {
    const context = activeBrowserContext();
    return context?.view ? getPageResourceService().list(context.view.webContents) : { items: [], detecting: false };
  });
  ipcMain.handle("resources:scan", () => inspectCurrentPageResources());
  ipcMain.handle("resources:start-network", () => {
    const context = activeBrowserContext();
    if (!context?.view || context.view.webContents.isDestroyed()) throw new Error("当前没有可检测的网页");
    return getPageResourceService().startNetworkDetection(
      session.fromPartition(browserPartitionForProfile(context.browserProfileId), { cache: true }),
      context.view.webContents,
    );
  });
  ipcMain.handle("resources:stop-network", () => getPageResourceService().stopNetworkDetection("user"));
  ipcMain.handle("resources:download", (_event, resourceId) => {
    const context = activeBrowserContext();
    if (!context?.view) throw new Error("当前网页已经关闭");
    return getPageResourceService().download(context.view.webContents, resourceId);
  });
  ipcMain.handle("detached:get-state", (event) => {
    const found = detachedTabForSender(event.sender);
    if (!found) throw new Error("独立页面已经失效");
    return detachedStateForTab(found.tab);
  });
  ipcMain.handle("detached:action", async (event, payload) => {
    const found = detachedTabForSender(event.sender);
    if (!found) throw new Error("独立页面已经失效");
    await browserActionForContext(found.tab, payload?.action, payload?.value);
    return detachedStateForTab(found.tab);
  });
  ipcMain.handle("detached:reattach", (event) => {
    const found = detachedTabForSender(event.sender);
    if (!found) throw new Error("独立页面已经失效");
    return reattachBrowserTab({ tabId: found.tab.tabId });
  });
  ipcMain.handle("detached:close-tab", (event) => {
    const found = detachedTabForSender(event.sender);
    if (!found) throw new Error("独立页面已经失效");
    return closeBrowserTab({ tabId: found.tab.tabId });
  });
  ipcMain.handle("translation:status", () => getTranslationServices().service.status());
  ipcMain.handle("translation:configure", async (_event, payload) => {
    return getTranslationServices().service.configure({
      publicConfig: {
        baseUrl: payload?.baseUrl,
        model: payload?.model,
      },
      apiKey: payload?.apiKey,
      clearApiKey: payload?.clearApiKey === true,
      sourceLanguage: payload?.sourceLanguage,
      targetLanguage: payload?.targetLanguage,
      defaultMode: payload?.defaultMode,
      selectionButtonEnabled: payload?.selectionButtonEnabled,
      shortSelectionPronunciationMode: payload?.shortSelectionPronunciationMode,
      shortSelectionMaxCharacters: payload?.shortSelectionMaxCharacters,
    });
  });
  ipcMain.handle("translation:test", (_event, payload) =>
    getTranslationServices().service.testConnection({
      publicConfig: {
        baseUrl: payload?.baseUrl,
        model: payload?.model,
      },
      apiKey: payload?.apiKey,
    }),
  );
  ipcMain.handle("translation:show-page-menu", () => showTranslationPageMenu());
  ipcMain.handle("tasks:get", async () => taskSnapshot(await getState()));
  ipcMain.handle("tasks:add", (_event, payload) =>
    mutateTaskState((state) => addTaskToState(state, payload)),
  );
  ipcMain.handle("tasks:update", (_event, payload) =>
    mutateTaskState((state) => updateTaskInState(state, payload)),
  );
  ipcMain.handle("tasks:delete", async (_event, taskId) => {
    const result = await mutateTaskState((state) => deleteTaskFromState(state, taskId));
    await appendGoogleTombstones("plans", taskId);
    return result;
  });
  ipcMain.handle("tasks:set-status", (_event, payload) =>
    mutateTaskState((state) => updateTaskInState(state, {
      id: payload?.taskId,
      status: payload?.status,
    })),
  );
  ipcMain.handle("tasks:set-occurrence", (_event, payload) =>
    mutateTaskState((state) => setTaskOccurrenceInState(state, payload)),
  );
  ipcMain.handle("tasks:snooze", (_event, payload) =>
    snoozeTaskReminder(payload?.reminderId, payload?.minutes),
  );
  ipcMain.handle("tasks:dismiss-reminder", (_event, reminderId) =>
    mutateTaskState((state) => updateReminderInState(state, reminderId, {
      state: "dismissed",
      snoozedUntil: null,
    })),
  );
  ipcMain.handle("tasks:update-settings", async (_event, patch) => {
    const state = await getState();
    const result = updateTaskSettingsInState(state, patch);
    cachedState = result.state;
    await persistState();
    await refreshTaskRuntimeSettings();
    emitTasksChanged();
    return taskSnapshot(cachedState);
  });
  ipcMain.handle("habits:get", async (_event, payload) =>
    habitSnapshot(await getState(), payload?.year),
  );
  ipcMain.handle("habits:add", (_event, payload) =>
    mutateHabitState((state) => addHabitDefinitionToState(state, payload)),
  );
  ipcMain.handle("habits:update", (_event, payload) =>
    mutateHabitState((state) => updateHabitDefinitionInState(state, payload)),
  );
  ipcMain.handle("habits:delete", (_event, habitId) =>
    mutateHabitState((state) => deleteHabitDefinitionFromState(state, habitId)),
  );
  ipcMain.handle("habits:get-check-in", async (_event, payload) => {
    const state = await getState();
    return state.habitCheckIns.find((item) => (
      item.habitId === String(payload?.habitId || "") &&
      item.localDate === String(payload?.localDate || "") &&
      !item.deletedAt
    )) || null;
  });
  ipcMain.handle("habits:upsert-check-in", (_event, payload) =>
    mutateHabitState((state) => upsertHabitCheckInInState(state, payload)),
  );
  ipcMain.handle("habits:delete-check-in", (_event, checkInId) =>
    mutateHabitState((state) => deleteHabitCheckInFromState(state, checkInId)),
  );
  ipcMain.handle("usage:update-settings", (_event, patch) =>
    setUsageTrackingEnabled(patch?.enabled === true),
  );
  ipcMain.handle("usage:clear", () => clearUsageTracking());
  ipcMain.on("usage:meaningful-action", () => {
    if (!usageTracker) return;
    updateUsageEligibility();
    usageTracker.recordMeaningfulAction();
  });
  ipcMain.handle("content-tags:get", async () => contentTagSnapshot(await getState()));
  ipcMain.handle("content-tags:save-group", (_event, payload) =>
    mutateContentTagState((state) => saveContentTagGroupInState(state, payload)));
  ipcMain.handle("content-tags:delete-group", (_event, groupId) =>
    mutateContentTagState((state) => deleteContentTagGroupInState(state, groupId)));
  ipcMain.handle("content-tags:save-tag", (_event, payload) =>
    mutateContentTagState((state) => saveContentTagInState(state, payload)));
  ipcMain.handle("content-tags:delete-tag", (_event, tagId) =>
    mutateContentTagState((state) => deleteContentTagInState(state, tagId)));
  ipcMain.handle("content-tags:save-alias", (_event, payload) =>
    mutateContentTagState((state) => saveContentTagAliasInState(state, payload)));
  ipcMain.handle("content-tags:delete-alias", (_event, aliasId) =>
    mutateContentTagState((state) => deleteContentTagAliasInState(state, aliasId)));
  ipcMain.handle("content-tags:preview-merge", async (_event, payload) =>
    previewContentTagMerge(await getState(), payload));
  ipcMain.handle("content-tags:merge", (_event, payload) => mergeContentTagsOperation(payload));
  ipcMain.handle("content-tags:undo-merge", () => undoLastContentTagMergeOperation());
  ipcMain.handle("content-tags:set-object-tags", (_event, payload) =>
    mutateContentTagState((state) => setContentObjectTagsInState(state, payload)));
  ipcMain.handle("timeline:get", async (_event, payload) =>
    timelineSnapshot(await getState(), payload?.year, payload?.trackId),
  );
  ipcMain.handle("timeline:add", (_event, payload) =>
    mutateTimelineState((state) => addTimelineEventToState(state, payload)),
  );
  ipcMain.handle("timeline:update", (_event, payload) =>
    mutateTimelineState((state) => updateTimelineEventInState(state, payload)),
  );
  ipcMain.handle("timeline:delete", (_event, eventId) =>
    mutateTimelineState((state) => deleteTimelineEventFromState(state, eventId)),
  );
  ipcMain.handle("timeline:update-settings", async (_event, patch) => {
    const state = await getState();
    const result = updateTimelineUiSettingsInState(state, patch);
    cachedState = result.state;
    await persistState();
    emitTimelineChanged();
    return timelineSnapshot(cachedState, result.timelineUiSettings.selectedYear);
  });
  ipcMain.handle("timeline:search", async (_event, payload) => {
    const index = await ensureTimelineSearchIndex();
    return { events: index.search(payload?.query, payload?.limit) };
  });
  ipcMain.handle("timeline:page-draft", () => currentPageTimelineDraft());
  ipcMain.handle("timeline:export", (_event, payload) => exportTimelineYear(payload));
  registerUserScriptManagementIpc({ ipcMain, requireMainFrame, editor: getUserScriptEditorService,
    sources: () => getUserScriptServices().sources, pageStatus: getUserScriptPageStatus, controlPage: controlUserScriptPage,
    settings: { read: readUserScriptSettings, save: input => changeUserScriptSettings("save", input), revoke: input => changeUserScriptSettings("revoke", input) } });
  const scriptReview = (event, input, options = {}) => {
    requireMainFrame(event);
    return getUserScriptServices().sources.review(input, { ...options, owner: event.sender.id });
  };
  ipcMain.handle("userscripts:list", async (event) => { requireMainFrame(event); return userScriptSnapshot(await getState()); });
  ipcMain.handle("userscripts:review-pasted", (event, payload) =>
    scriptReview(event, {
      sourceType: "pasted",
      sourceCode: payload?.sourceCode,
      workspaceIds: payload?.workspaceIds,
      browserProfileIds: payload?.browserProfileIds,
    }),
  );
  ipcMain.handle("userscripts:review-created", (event, payload) =>
    scriptReview(event, {
      sourceType: "createdInApp",
      sourceCode: payload?.sourceCode,
      name: payload?.name,
      workspaceIds: payload?.workspaceIds,
      browserProfileIds: payload?.browserProfileIds,
    }),
  );
  ipcMain.handle("userscripts:review-remote", (event, payload) =>
    scriptReview(event, {
      sourceType: "remoteUrl",
      sourceUrl: payload?.sourceUrl,
      workspaceIds: payload?.workspaceIds,
      browserProfileIds: payload?.browserProfileIds,
    }, { requestId: payload?.requestId }),
  );
  ipcMain.handle("userscripts:review-local-file", async (event) => {
    requireMainFrame(event);
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "选择本地 UserScript",
      properties: ["openFile"],
      filters: [
        { name: "UserScript", extensions: ["user.js", "js"] },
        { name: "JavaScript", extensions: ["js"] },
      ],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    if (!/\.user\.js$|\.js$/i.test(filePath)) throw new Error("请选择 .user.js 或 .js 文件");
    const stat = await fsp.stat(filePath);
    if (stat.size > 1_048_576) throw new Error("本地用户脚本不能超过 1 MB");
    return scriptReview(event, {
      sourceType: "localFile",
      sourceUrl: filePath,
      sourceCode: await fsp.readFile(filePath, "utf8"),
    });
  });
  ipcMain.handle("userscripts:confirm-install", async (event, reviewToken) => {
    requireMainFrame(event);
    const review = getUserScriptServices().sources.consume(reviewToken, { owner: event.sender.id });
    if (!review.script.compatibility?.compatible) throw new Error("脚本存在不兼容能力，不能安装");
    let result, stopping;
    await commitUserScriptState(state => {
      assertReviewCurrent(review, state);
      const existing = review.updateOf ? state.userScripts.find(script => script.id === review.updateOf) : null;
      result = upsertUserScript(state, { ...existing, ...review.script,
        id: review.updateOf || review.script.id, sourceType: existing?.sourceType || review.script.sourceType,
        sourceUrl: existing?.sourceUrl || review.script.sourceUrl, enabled: existing?.enabled === true,
        createdAt: existing?.createdAt || review.script.createdAt, tagIds: existing?.tagIds || [], deletedAt: null,
        ...(existing ? { runtimeStats: existing.runtimeStats, lastRunAt: existing.lastRunAt,
          errorCount: existing.errorCount, lastError: existing.lastError, disabledReason: existing.disabledReason } : {}) });
      return result.state;
    }, () => { if (review.updateOf) stopping = stopUserScriptInstances(review.updateOf, "updated"); });
    await stopping;
    let draft, warning;
    if (review.edited) {
      try { draft = await getUserScriptEditorService().clearCommittedDraft({ id: review.updateOf, baseHash: review.baseHash,
        sourceHash: review.script.sourceHash, expectedRevision: review.editorDraftRevision }); }
      catch { warning = "新版本已保存，本机草稿未清理；下次编辑时请核对。"; }
    }
    return { ...userScriptSnapshot(cachedState), installed: publicUserScript(result.script, cachedState), draft, warning };
  });
  ipcMain.handle("userscripts:set-enabled", async (event, payload) => {
    requireMainFrame(event);
    let result, stopping;
    await commitUserScriptState(state => { result = updateUserScriptEnabled(state, payload?.scriptId, payload?.enabled); return result.state; },
      () => { if (!result.script.enabled) stopping = stopUserScriptInstances(result.script.id); });
    const stopped = await stopping;
    return { ...userScriptSnapshot(cachedState), script: publicUserScript(result.script, cachedState), requiresReload: stopped?.requiresReload, cleanupFailed: stopped?.cleanupFailed };
  });
  ipcMain.handle("userscripts:set-site-approved", async (event, payload) => {
    requireMainFrame(event);
    const context = activeUserScriptContext();
    if (!context) throw new Error("当前没有可授权的网站页面");
    const sensitive = isSensitiveUserScriptUrl(context.view.webContents.getURL());
    if (sensitive.blocked) throw new Error(`敏感页面不允许启用脚本：${sensitive.reason}`);
    const hostname = new URL(context.view.webContents.getURL()).hostname;
    let result, stopping;
    await commitUserScriptState(state => { result = updateBuiltInSiteApproval(state, payload?.scriptId, hostname, payload?.approved); return result.state; },
      () => { if (!payload?.approved) stopping = stopUserScriptInstances(result.script.id); });
    await stopping;
    return { ...userScriptSnapshot(cachedState), script: publicUserScript(result.script, cachedState), hostname };
  });
  ipcMain.handle("userscripts:set-sensitive-site-approved", async (event, payload) => {
    requireMainFrame(event);
    const context = activeUserScriptContext();
    if (!context) throw new Error("当前没有可授权的网站页面");
    const contents = context.view.webContents;
    const url = contents.getURL();
    const sensitive = isSensitiveUserScriptUrl(url);
    if (sensitive.sensitiveType !== "login") throw new Error("当前页面不是可高级授权的普通登录页");
    const hostname = new URL(url).hostname.toLowerCase();
    const state = await getState();
    const script = state.userScripts.find((item) => item.id === String(payload?.scriptId || ""));
    if (!script || script.sourceType === "builtIn") throw new Error("仅第三方用户脚本支持登录页高级授权");
    const baseScript = userScriptReviewBase(script);
    const engine = getUserScriptServices().engine;
    const documentId = (await engine.getPageSnapshot(contents, userScriptPageContext(context), state)).documentId;
    if (payload?.approved === true) {
      const confirmation = await dialog.showMessageBox(browserOwnerWindow(context), {
        type: "warning",
        title: "登录页用户脚本高级授权",
        message: `允许“${script.name}”在 ${hostname} 的普通登录页运行？`,
        detail: "第三方脚本可能读取登录页上除密码框以外的页面内容。栖页仍会隔离 Cookie、密码、Node、Electron 和未批准的跨域请求；OAuth/SAML 回调、支付和密码管理页面始终禁止。",
        buttons: ["取消", "授予当前域名"],
        defaultId: 0,
        cancelId: 0,
        checkboxLabel: "我理解第三方脚本可能读取此登录页面内容",
        checkboxChecked: false,
      });
      if (confirmation.response !== 1 || confirmation.checkboxChecked !== true) throw new Error("未完成登录页高级授权确认");
    }
    let result, stopping;
    await commitUserScriptState(latest => {
      if (payload?.approved === true) {
        assertReviewCurrent({ updateOf: script.id, baseScript }, latest);
        if (context !== activeUserScriptContext() || context.view?.webContents !== contents || contents.isDestroyed() || engine.getDocumentId(contents) !== documentId || contents.getURL() !== url) throw new Error("确认期间登录页面已变化，请重新核对后授权");
      }
      result = updateSensitiveSiteApproval(latest, script.id, hostname, payload?.approved); return result.state;
    },
      () => { if (!payload?.approved) stopping = stopUserScriptInstances(script.id); });
    await stopping;
    return { ...userScriptSnapshot(cachedState), script: publicUserScript(result.script, cachedState), hostname };
  });
  ipcMain.handle("userscripts:remove", async (event, scriptId) => {
    requireMainFrame(event);
    let stopping;
    await commitUserScriptState(state => removeUserScript(state, scriptId).state,
      () => { stopping = stopUserScriptInstances(scriptId, "deleted"); });
    await stopping;
    return userScriptSnapshot(cachedState);
  });
  ipcMain.handle("userscripts:restore", async (event, scriptId) => {
    requireMainFrame(event);
    await commitUserScriptState(state => restoreUserScript(state, scriptId).state);
    return userScriptSnapshot(cachedState);
  });
  ipcMain.handle("userscripts:rollback", async (event, payload) => {
    requireMainFrame(event);
    const state = await getState();
    const script = state.userScripts.find((item) => item.id === String(payload?.scriptId || ""));
    const version = (state.userScriptVersions || []).find((item) =>
      item.scriptId === script?.id && item.sourceHash === String(payload?.sourceHash || ""));
    if (!script || !version) throw new Error("找不到可回滚的脚本版本");
    const confirmation = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      title: "回滚网页脚本",
      message: `将“${script.name}”回滚到 v${version.version}？`,
      detail: "当前源码会保留在版本历史中；回滚后脚本保持当前启用状态。",
      buttons: ["取消", "确认回滚"],
      defaultId: 0,
      cancelId: 0,
    });
    if (confirmation.response !== 1) throw new Error("已取消脚本回滚");
    let stopping;
    await commitUserScriptState(latest => {
      if (latest.userScripts.find(item => item.id === script.id)?.sourceHash !== script.sourceHash) throw new Error("确认期间脚本已变化，请重新核对后回滚");
      return rollbackUserScriptVersion(latest, script.id, version.sourceHash).state;
    }, () => { stopping = stopUserScriptInstances(script.id, "updated"); });
    await stopping;
    return userScriptSnapshot(cachedState);
  });
  ipcMain.handle("userscripts:set-localhost-approved", async (event, payload) => {
    requireMainFrame(event);
    const state = await getState();
    const script = state.userScripts.find((item) => item.id === String(payload?.scriptId || ""));
    const hostname = String(payload?.hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
    if (!script) throw new Error("找不到用户脚本");
    const baseScript = userScriptReviewBase(script);
    if (!script.connects.some((value) => value === hostname || value === `[${hostname}]`)) {
      throw new Error("脚本未声明这个本机 @connect 范围");
    }
    if (payload?.approved === true) {
      const confirmation = await dialog.showMessageBox(mainWindow, {
        type: "warning",
        title: "允许访问本机服务",
        message: `允许“${script.name}”访问 ${hostname}？`,
        detail: "本机服务可能包含开发接口或管理面板。只有脚本明确声明的地址会被放行，跳转后的每个目标仍会重新检查。",
        buttons: ["取消", "授予本机访问"],
        defaultId: 0,
        cancelId: 0,
        checkboxLabel: "我理解该脚本将能够访问本机服务",
        checkboxChecked: false,
      });
      if (confirmation.response !== 1 || confirmation.checkboxChecked !== true) throw new Error("未完成本机访问高级授权确认");
    }
    let stopping;
    await commitUserScriptState(latest => {
      if (payload?.approved === true) {
        assertReviewCurrent({ updateOf: script.id, baseScript }, latest);
        if (!latest.userScripts.find(item => item.id === script.id).connects.some(value => value === hostname || value === `[${hostname}]`)) throw new Error("脚本的本机访问范围已变化，请重新核对");
      }
      return updateLocalhostConnectApproval(latest, script.id, hostname, payload?.approved).state;
    },
      () => { if (!payload?.approved) stopping = stopUserScriptInstances(script.id); });
    await stopping;
    return userScriptSnapshot(cachedState);
  });
  ipcMain.handle("userscripts:check-update", async (event, payload) => {
    requireMainFrame(event);
    const scriptId = typeof payload === "string" ? payload : payload?.scriptId;
    const state = await getState();
    const script = state.userScripts.find((item) => item.id === String(scriptId || ""));
    const updateUrl = resolveUserScriptUpdateUrl(script);
    if (!script || !updateUrl) throw new Error("这个脚本没有可检查的 HTTPS 更新地址");
    return scriptReview(event, {
      sourceType: "remoteUrl",
      sourceUrl: updateUrl,
      workspaceIds: script.workspaceIds,
      browserProfileIds: script.browserProfileIds,
    }, {
      updateOf: script.id,
      previousHash: script.sourceHash,
      previousSourceCode: script.sourceCode,
      previousScript: script,
      requestId: payload?.requestId,
    });
  });
  ipcMain.handle("userscripts:commands", (event) => {
    requireMainFrame(event);
    const context = activeUserScriptContext();
    return context ? getUserScriptServices().engine.commandsFor(context.view.webContents.id) : [];
  });
  ipcMain.handle("userscripts:execute-command", (event, payload) => {
    requireMainFrame(event);
    const context = activeUserScriptContext();
    if (!context) throw new Error("当前没有可执行脚本命令的页面");
    return getUserScriptServices().engine.executeCommand(
      context.view.webContents,
      payload?.scriptId,
      payload?.commandId,
    );
  });
  ipcMain.handle("userscripts:run-restore-copy", async (event) => {
    requireMainFrame(event);
    const state = await getState();
    const script = state.userScripts.find((item) => item.id === "builtin-restore-copy");
    const context = activeUserScriptContext();
    if (!script || !context) throw new Error("当前页面无法运行恢复复制脚本");
    return getUserScriptServices().engine.runTemporary(context.view.webContents, {
      tabId: context.tabId,
      workspaceId: context.workspaceId,
      browserProfileId: context.browserProfileId,
    }, script);
  });
  ipcMain.handle("userscripts:runtime", (event, request) =>
    getUserScriptServices().engine.handleRuntimeRequest(event.sender, request),
  );
  ipcMain.handle("assistants:list", () => listAssistants());
  ipcMain.handle("assistants:set-enabled", (_event, payload) =>
    setAssistantEnabled(payload?.assistantId, payload?.enabled),
  );
  ipcMain.handle("assistants:page-actions", async () => {
    const { service } = await ensureAssistantRuntime();
    return service.getPanelContext();
  });
  ipcMain.handle("assistants:execute", async (_event, payload) => {
    const { service } = await ensureAssistantRuntime();
    const result = await service.execute({
      assistantId: payload?.assistantId,
      actionId: payload?.actionId,
    });
    return { ...result, state: await getState() };
  });
  ipcMain.handle("assistants:logs-delete-preview", async (_event, request) =>
    executionLogCleanup.preview(await getState(), request),
  );
  ipcMain.handle("assistants:logs-delete-confirm", async (_event, token) => {
    await getState();
    for (;;) {
      const pending = writeQueue;
      await pending;
      if (pending === writeQueue) break;
    }
    // Commit the latest cache without normalizing away running tasks.
    // Fingerprints exclude records created or changed after the preview.
    const result = executionLogCleanup.remove(cachedState, token);
    getRecordSyncStore().commitState(result.state);
    cachedState = result.state;
    const snapshot = structuredClone(cachedState);
    let mirrorWarning = false;
    writeQueue = writeQueue.then(() => mirrorCompatibilityState(snapshot)).catch(() => { mirrorWarning = true; });
    await writeQueue;
    mainWindow?.webContents.send("state:changed", cachedState);
    return { deleted: result.deleted, mirrorWarning };
  });
  ipcMain.handle("assistants:logs", async () => {
    const state = await getState();
    const scripts = new Map((state.userScripts || []).map((script) => [script.id, script.name]));
    const userScriptLogs = (state.userScriptExecutions || []).map((execution) => ({
      id: execution.id,
      timestamp: execution.finishedAt || execution.startedAt,
      assistantName: "网页脚本",
      actionName: scripts.get(execution.scriptId) || "已卸载脚本",
      hostname: execution.hostname,
      status: execution.status,
      message: execution.sanitizedMessage,
      durationMs: execution.durationMs,
      source: "userscript",
    }));
    const assistantLogs = Array.isArray(state.assistantExecutionLogs)
      ? state.assistantExecutionLogs
      : [];
    return {
      logs: [...assistantLogs, ...userScriptLogs, ...CHECKIN_DEFINITIONS.flatMap(({ id }) => state.automations[id]?.runs || [])]
        .sort((left, right) => Date.parse(right.timestamp || right.createdAt || 0) - Date.parse(left.timestamp || left.createdAt || 0))
        .slice(0, 500),
    };
  });
  ipcMain.handle("automation:get", async () => {
    const state = await getState();
    return { ...Object.fromEntries(CHECKIN_DEFINITIONS.map(({ id }) => [id, state.automations[id]])), definitions: CHECKIN_DEFINITIONS };
  });
  ipcMain.handle("automation:run-naixi", () =>
    runNaixiCheckin({ manual: true, source: "manual" }),
  );
  ipcMain.handle("automation:update-naixi", (_event, settings) =>
    updateNaixiAutomationSettings(settings),
  );
  ipcMain.handle("automation:run-checkin", (_event, id) => getCheckinScheduler().run(id, { manual: true }));
  ipcMain.handle("automation:cancel-checkin", (_event, id) => ({ cancelled: getCheckinScheduler().cancel(id) }));
  ipcMain.handle("automation:update-checkin", (_event, id, settings) => getCheckinScheduler().update(id, settings));
}

const nativeBackgroundCache = new WeakMap();
function applyNativeBackground(state = cachedState) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const palette = backgroundPalette(state?.uiSettings?.backgroundColor);
  const key = `${palette.canvas}:${palette.overlay}`;
  if (nativeBackgroundCache.get(mainWindow) === key) return;
  mainWindow.setBackgroundColor(palette.canvas);
  if (process.platform === "win32" || process.platform === "linux") {
    mainWindow.setTitleBarOverlay({ color: palette.overlay, symbolColor: "#56605d" });
  }
  nativeBackgroundCache.set(mainWindow, key);
}

function createMainWindow() {
  mainWindowFullscreen = false;
  const palette = backgroundPalette(cachedState?.uiSettings?.backgroundColor);
  mainWindow = new BrowserWindow({
    icon: APP_ICON,
    width: CAPTURE_WIDTH,
    height: CAPTURE_HEIGHT,
    minWidth: 1060,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    title: "栖页",
    backgroundColor: palette.canvas,
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: palette.overlay,
      symbolColor: "#56605d",
      height: MAIN_TITLE_TAB_ROW_HEIGHT,
    },
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeWebUrl(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("did-start-loading", endSidebarResize);
  mainWindow.webContents.on("render-process-gone", endSidebarResize);
  const englishOwnerId = mainWindow.webContents.id;
  mainWindow.webContents.on("render-process-gone", () => { englishReviewService?.cancelOwner(englishOwnerId); englishImportService?.clearOwner(englishOwnerId); });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (url !== mainWindow.webContents.getURL()) event.preventDefault();
  });
  mainWindow.webContents.once("did-finish-load", () => {
    // Prepare the default identity after the shell loads. Navigation still waits
    // for proxy and extension setup, so first-page content scripts are preserved.
    setImmediate(() => {
      if (!mainWindow || mainWindow.isDestroyed() || isQuitting) return;
      void waitForPersistentSiteSession().catch((error) => {
        console.warn("Unable to warm browser session:", error?.message || error);
      });
    });
  });
  mainWindow.on("resize", () => applySiteViewBounds(siteViewBounds));
  // On Windows these events can precede isFullScreen() reflecting the change.
  // The event direction is authoritative for visibility during that transition.
  mainWindow.on("enter-full-screen", () => { mainWindowFullscreen = true; applySiteViewBounds(siteViewBounds); companionRuntimeService?.tick(); });
  mainWindow.on("leave-full-screen", () => { mainWindowFullscreen = false; applySiteViewBounds(siteViewBounds); companionRuntimeService?.tick(); });
  mainWindow.on("focus", () => { updateUsageEligibility(); companionRuntimeService?.tick(); });
  mainWindow.on("blur", () => {
    endSidebarResize();
    updateUsageEligibility();
    companionRuntimeService?.tick();
    void usageTracker?.flush().catch(() => undefined);
  });
  mainWindow.on("minimize", () => { updateUsageEligibility(); companionRuntimeService?.tick(); });
  mainWindow.on("restore", () => { applySiteViewBounds(siteViewBounds); updateUsageEligibility(); companionRuntimeService?.tick(); });
  mainWindow.on("show", () => { applySiteViewBounds(siteViewBounds); updateUsageEligibility(); companionRuntimeService?.tick(); });
  mainWindow.on("hide", () => {
    endSidebarResize();
    updateUsageEligibility();
    void usageTracker?.flush().catch(() => undefined);
    scheduleIncrementalGoogleSync(1_500);
  });
  let closeDraftPreparation;
  let closeDraftApproved = false;
  const draftCloseWindow = mainWindow;
  mainWindow.on("close", (event) => {
    const approvedClose = closeDraftApproved;
    closeDraftApproved = false;
    if (appBackgroundService?.shouldHideOnClose(cachedState?.taskSettings, isQuitting)) {
      event.preventDefault();
      void mediaDraftShutdownGuard.flush(mainWindow);
      managedPopupService?.closeAll();
      destroyAllWorkspaceBrowserViews();
      mainWindow.hide();
      const paused = Date.parse(cachedState?.taskSettings?.pausedUntil || 0) > Date.now();
      trayService?.ensure({ paused });
      return;
    }
    if (!quitDraftsApproved && !approvedClose) {
      // Closing the main window must not quit other independent windows.
      // Retain this exact window and its views until its drafts are durable.
      event.preventDefault();
      if (!closeDraftPreparation) {
        closeDraftPreparation = Promise.resolve().then(() => mediaDraftShutdownGuard.flush(draftCloseWindow)).then(saved => {
          if (!saved || draftCloseWindow.isDestroyed()) return;
          closeDraftApproved = true;
          draftCloseWindow.close();
        }).catch(() => undefined).finally(() => { closeDraftPreparation = undefined; });
      }
      return;
    }
    managedPopupService?.closeAll();
    destroyAllWorkspaceBrowserViews();
  });
  mainWindow.on("closed", () => {
    endSidebarResize();
    englishReviewService?.cancelOwner(englishOwnerId);
    englishImportService?.clearOwner(englishOwnerId);
    traceCheckin("main-window-closed");
    destroyAllWorkspaceBrowserViews();
    mainWindowFullscreen = false;
    mainWindow = undefined;
  });
  const scriptOwnerId = mainWindow.webContents.id;
  mainWindow.webContents.on("destroyed", () => userScriptSourceService?.cancelOwner(scriptOwnerId));
  mainWindow.webContents.on("did-start-navigation", (_event, _url, isInPlace, isMainFrame) => {
    if (isMainFrame && !isInPlace) userScriptSourceService?.cancelOwner(scriptOwnerId);
  });
  mainWindow.once("ready-to-show", async () => {
    const state = await getState();
    const hiddenLaunch = process.argv.includes("--hidden") || state.taskSettings.startMinimized;
    if (CAPTURE_PATH || !hiddenLaunch) mainWindow?.show();
    else trayService?.ensure({ paused: Date.parse(state.taskSettings.pausedUntil || 0) > Date.now() });
    if (!CAPTURE_PATH) return;
    setTimeout(async () => {
      try {
        if (CAPTURE_ROUTE === "minimize-bounds-probe" && TEST_USER_DATA) {
          const assert = require("node:assert/strict");
          await mainWindow.webContents.executeJavaScript("appInitialization");
          await showBrowser({url: TAB_PROBE_BASE_URL, workspaceId:"personal", bounds:siteViewBounds});
          const tab = activeBrowserContext();
          await waitForRuntimeTabNavigation(tab);
          await mainWindow.webContents.executeJavaScript(`showSession(${JSON.stringify(tabSummary(tab, tab.tabId))})`);
          const pause = () => new Promise(resolve => setTimeout(resolve, 350));
          const waitForLayout = async (maximized, label) => {
            let last;
            let previous;
            const sameBounds = (left, right) => ["x", "y", "width", "height"].every(key => left[key] === right[key]);
            for (let attempt = 0; attempt < 100; attempt++) {
              const renderer = await mainWindow.webContents.executeJavaScript("({visibility:document.visibilityState,width:innerWidth,height:innerHeight,bounds:browserBounds()})");
              last = { maximized: mainWindow.isMaximized(), minimized: mainWindow.isMinimized(),
                content: mainWindow.getContentBounds(), view: tab.view.getBounds(), cached: { ...siteViewBounds }, renderer };
              // Native maximize and the renderer's resize/IPC run separately.
              // Observe their agreement instead of recording a pre-resize view
              // as the baseline; never force a measurement back through IPC.
              const ready = last.maximized === maximized && !last.minimized && renderer.visibility === "visible"
                && renderer.width === last.content.width && renderer.height === last.content.height
                && sameBounds(last.view, renderer.bounds) && sameBounds(last.cached, renderer.bounds);
              const signature = ready ? JSON.stringify(last) : null;
              if (signature && signature === previous) return last.view;
              previous = signature;
              await new Promise(resolve => setTimeout(resolve, 30));
            }
            assert.fail(`${label}: window and renderer layout did not settle: ${JSON.stringify(last)}`);
          };
          await waitForLayout(false, "initial window");
          const contents = liveViewContents(tab.view);
          const id = contents.id;
          await contents.executeJavaScript("document.querySelector('input').value = 'unsaved fixture'; window.fixtureIdentity = 'same-document'");
          const initial = tab.view.getBounds();
          const cycles = [];
          for (let index = 0; index < 3; index++) {
            mainWindow.minimize();
            await pause();
            const minimized = {content:mainWindow.getContentBounds(),view:tab.view.getBounds(),cached:{...siteViewBounds}};
            mainWindow.restore();
            await waitForLayout(false, `normal restore ${index + 1}`);
            cycles.push({minimized,restored:tab.view.getBounds()});
          }
          console.log(JSON.stringify({minimizeBoundsProbe:{initial,cycles}}));
          for (const cycle of cycles) assert.deepEqual(cycle.restored, initial);
          // Deterministically exercise a transient native resize before Windows
          // reports minimized=true; ordinary minimize timing varies by desktop.
          const getContentBounds = mainWindow.getContentBounds;
          try {
            mainWindow.getContentBounds = () => ({x:0,y:0,width:0,height:0});
            mainWindow.emit("resize");
          } finally {
            mainWindow.getContentBounds = getContentBounds;
          }
          mainWindow.emit("restore");
          await waitForLayout(false, "transient native resize");
          assert.deepEqual(tab.view.getBounds(), initial, "transient native dimensions must not replace the renderer layout");
          mainWindow.maximize();
          const maximized = await waitForLayout(true, "maximized baseline");
          assert.ok(maximized.width >= initial.width);
          for (let index = 0; index < 3; index++) {
            mainWindow.minimize();
            await pause();
            mainWindow.restore();
            await waitForLayout(true, `maximized restore ${index + 1}`);
            assert.deepEqual(tab.view.getBounds(), maximized, "maximized window restores its full viewport");
          }
          mainWindow.unmaximize();
          await waitForLayout(false, "unmaximized window");
          assert.deepEqual(tab.view.getBounds(), initial);
          assert.equal(liveViewContents(tab.view).id, id);
          assert.deepEqual(await contents.executeJavaScript("[document.querySelector('input').value,window.fixtureIdentity]"), ["unsaved fixture","same-document"]);
          console.log(JSON.stringify({ minimizeBoundsProbeVerified: { initial, maximized, normalCycles: 3, maximizedCycles: 3, documentPreserved: true } }));
        } else if (CAPTURE_ROUTE === "tab-destroyed-close-probe" && TEST_USER_DATA) {
          const assert = require("node:assert/strict");
          assert.ok(isSafeWebUrl(TAB_PROBE_BASE_URL));
          const closed = [];
          for (const mode of ["active", "background", "detached"]) {
            await showBrowser({ url: `${TAB_PROBE_BASE_URL}/${mode}`, workspaceId: "personal", bounds: siteViewBounds });
            const workspace = activeWorkspaceBrowserContext();
            const tab = activeBrowserContext(workspace);
            await waitForRuntimeTabNavigation(tab);
            if (mode === "background") {
              await showBrowser({ url: `${TAB_PROBE_BASE_URL}/neighbor`, workspaceId: "personal", bounds: siteViewBounds });
              await waitForRuntimeTabNavigation(activeBrowserContext(workspace));
            }
            if (mode === "detached") await detachBrowserTab({ tabId: tab.tabId });
            const contents = tab.view.webContents;
            await new Promise(resolve => { contents.once("destroyed", resolve); contents.close(); });
            // Electron may retain the View while its webContents getter is empty.
            const snapshot = browserStateForWorkspace(workspace);
            assert.equal(snapshot.tabs.find(item => item.tabId === tab.tabId).webContentsId, null);
            assert.equal(snapshot.tabs.find(item => item.tabId === tab.tabId).loading, false);
            detachSiteView();
            const result = await mainWindow.webContents.executeJavaScript(
              `window.siteNest.closeBrowserTab(${JSON.stringify(tab.tabId)})`,
            );
            assert.ok(!result.tabs.some(item => item.tabId === tab.tabId));
            assert.ok(!workspace.tabs.has(tab.tabId));
            closed.push(mode);
          }
          const survivor = activeBrowserContext();
          if (survivor) {
            detachSiteView(survivor);
            survivor.formGuardReady = true;
            survivor.formDirty = false;
            assert.equal(await suspendRuntimeTab(survivor, "close-regression"), true);
            await ensureRuntimeTabView(survivor);
            await waitForRuntimeTabNavigation(survivor);
            attachSiteView(survivor);
            assert.ok(tabSummary(survivor, survivor.tabId).webContentsId);
            await closeBrowserTab({ tabId: survivor.tabId, force: true });
          }
          await writeQueue;
          assert.equal(activeWorkspaceBrowserContext().tabs.size, 0);
          console.log(JSON.stringify({ destroyedTabCloseProbe: { closed, restored: true, empty: true } }));
        } else if (CAPTURE_ROUTE === "site") {
          await mainWindow.webContents.executeJavaScript(
            "showSite(appState.sites[0])",
          );
          await new Promise((resolve) => setTimeout(resolve, 4500));
        } else if (["nodeseek-refresh-probe", "nodeseek-forbidden-probe"].includes(CAPTURE_ROUTE)) {
          if (!TEST_USER_DATA) throw new Error("NodeSeek 刷新回归必须使用隔离测试数据");
          await mainWindow.webContents.executeJavaScript("appInitialization");
          await mainWindow.webContents.executeJavaScript("window.siteNest.setActiveWorkspace(activeWorkspaceId())");
          const fixture = CAPTURE_ROUTE === "nodeseek-forbidden-probe";
          const probe = { version: app.getVersion(), packaged: app.isPackaged, fixture, requests: [], navigations: [], phases: [] };
          let phase = "initial";
          const probeSession = await waitForBrowserSession(NODESEEK_BROWSER_PROFILE_ID);
          if (fixture) {
            probeSession.protocol.handle("https", (request) => {
              if (!isNodeSeekUrl(request.url)) return new Response("Not found", { status: 404 });
              const allowed = phase === "toolbar-refresh-again";
              return new Response(allowed ? "<!doctype html><title>NodeSeek fixture</title><p>Ready</p>" : "403", {
                status: allowed ? 200 : 403,
                headers: { "Content-Type": "text/html", "Cache-Control": "no-store" },
              });
            });
          }
          probeSession.webRequest.onBeforeSendHeaders((details, callback) => {
            if (isNodeSeekUrl(details.url) && (details.resourceType === "mainFrame" || new URL(details.url).pathname === "/")) {
              const header = (name) => Object.entries(details.requestHeaders)
                .find(([key]) => key.toLowerCase() === name)?.[1] || "";
              probe.requests.push({
                phase, resourceType: details.resourceType,
                url: new URL(details.url).origin + new URL(details.url).pathname,
                userAgent: header("user-agent"),
                acceptLanguage: header("accept-language"),
                cacheControl: header("cache-control"),
              });
            }
            callback({ requestHeaders: details.requestHeaders });
          });
          const observe = (_event, contents) => {
            contents.on("did-navigate", (_navigationEvent, url, statusCode) => {
              if (isNodeSeekUrl(url)) probe.navigations.push({ phase, url: new URL(url).origin + new URL(url).pathname, statusCode });
            });
          };
          app.on("web-contents-created", observe);
          const capturePhase = async () => {
            if (fixture) console.log(JSON.stringify({ nodeSeekCaptureStage: `start-${phase}` }));
            const contents = activeBrowserContext()?.view?.webContents;
            if (!contents) throw new Error("没有建立 NodeSeek 测试页签");
            await new Promise((resolve) => {
              const done = () => {
                clearTimeout(timeout);
                contents.removeListener("did-stop-loading", done);
                resolve();
              };
              const timeout = setTimeout(done, 20000);
              contents.once("did-stop-loading", done);
              if (!contents.isLoading()) done();
            });
            await new Promise((resolve) => setTimeout(resolve, 1500));
            const page = await contents.executeJavaScript(`({
              title: document.title,
              navigationType: performance.getEntriesByType("navigation")[0]?.type,
              postCount: document.querySelectorAll('a[href*="/post-"]').length,
              serviceWorker: navigator.serviceWorker?.controller?.scriptURL || "",
              shortErrorBody: document.body?.innerText?.length < 100 ? document.body.innerText : ""
            })`);
            const context = activeBrowserContext();
            const notice = await mainWindow.webContents.executeJavaScript(`(() => {
              const notice = dom.browserSiteNotice;
              return {
                hidden: notice.hidden, text: notice.textContent,
                pageClass: dom.browserPage.className, route: currentRoute,
                display: getComputedStyle(dom.browserPage).display,
                bottom: notice.getBoundingClientRect().bottom,
                frameTop: dom.webviewFrame.getBoundingClientRect().top
              };
            })()`);
            probe.phases.push({
              phase, page, notice, nativeTop: context.view.getBounds().y, browserProfileId: context.browserProfileId,
              webContentsId: contents.id, statusCode: context.mainFrameResponse?.statusCode,
              siteIssue: context.browserState.siteIssue,
              error: context.browserState.error,
            });
            if (fixture && phase === "initial") {
              console.log(JSON.stringify({ nodeSeekCaptureStage: "warning-screenshot-start" }));
              await fsp.mkdir(path.dirname(path.resolve(CAPTURE_PATH)), { recursive: true });
              const toolbar = await mainWindow.webContents.capturePage({ x: 0, y: 0, width: mainWindow.getContentBounds().width, height: Math.ceil(notice.bottom) });
              await fsp.writeFile(`${path.resolve(CAPTURE_PATH)}.warning.png`, toolbar.toPNG());
              console.log(JSON.stringify({ nodeSeekCaptureStage: "warning-screenshot-end" }));
            }
          };
          try {
            await mainWindow.webContents.executeJavaScript("showSite({ ...appState.sites[0], url: 'https://www.nodeseek.com/' })");
            if (fixture) console.log(JSON.stringify({ nodeSeekCaptureStage: "page-opened" }));
            await capturePhase();
            for (const nextPhase of ["toolbar-refresh", "toolbar-refresh-again"]) {
              phase = nextPhase;
              await mainWindow.webContents.executeJavaScript("dom.browserReload.click()");
              await new Promise((resolve) => setTimeout(resolve, 300));
              await capturePhase();
              if (!fixture && activeBrowserContext()?.browserState.siteIssue) break;
            }
          } finally {
            app.removeListener("web-contents-created", observe);
            probeSession.webRequest.onBeforeSendHeaders(null);
            if (fixture) probeSession.protocol.unhandle("https");
            await fsp.mkdir(path.dirname(path.resolve(CAPTURE_PATH)), { recursive: true });
            await fsp.writeFile(`${path.resolve(CAPTURE_PATH)}.json`, JSON.stringify(probe, null, 2));
            console.log(JSON.stringify({ nodeSeekRefreshProbe: probe }));
          }
          if (fixture) {
            // Only toolbar pixels are needed by this regression. On Windows /
            // Electron 44, capturing the resized native child can reject with
            // UnknownVizError and then terminate in Viz (0xC0000005). Keep the
            // real toolbar image and all three live child-DOM/identity samples;
            // do not request a native-child screenshot in this isolated probe.
            const context = activeBrowserContext();
            const bounds = context.view.getBounds();
            console.log(JSON.stringify({ nodeSeekCaptureStage: "toolbar-screenshot-start" }));
            const toolbar = await mainWindow.webContents.capturePage({ x: 0, y: 0, width: mainWindow.getContentBounds().width, height: bounds.y });
            await fsp.writeFile(path.resolve(CAPTURE_PATH), toolbar.toPNG());
            console.log(JSON.stringify({ nodeSeekCaptureStage: "screenshots-complete" }));
            return;
          }
        } else if (
          CAPTURE_ROUTE === "nodeseek-login" ||
          CAPTURE_ROUTE === "nodeseek-reset"
        ) {
          await mainWindow.webContents.executeJavaScript("showSite(appState.sites[0])");
          await new Promise((resolve) => setTimeout(resolve, 3500));
          await browserAction("site-login");
          await new Promise((resolve) => setTimeout(resolve, 3500));
          if (CAPTURE_ROUTE === "nodeseek-reset") {
            await browserAction("reset-site-session");
            await new Promise((resolve) => setTimeout(resolve, 3500));
          }
        } else if (CAPTURE_ROUTE === "media-library" && TEST_USER_DATA) {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            await appInitialization;
            document.querySelector('[data-route="media"]').click();
            await window.siteNestMediaLibrary.activate('media');
            const result = await window.siteNest.mediaLibrary({ action: 'list', kind: 'download', limit: 5 });
            return { route: currentRoute, total: result.total, available: typeof window.siteNestMediaLibrary?.openItem === 'function',
              visiblePages: [...document.querySelectorAll('.local-page.is-visible')].map(page => page.dataset.page),
              mediaVisible: document.getElementById('mediaPage').getBoundingClientRect().height > 0 };
          })()`);
          if (result.route !== "media" || result.available !== true || result.mediaVisible !== true || result.visiblePages.length !== 1 || result.visiblePages[0] !== "media") throw new Error("Media library packaged smoke failed");
          console.log(`QIYE_MEDIA_LIBRARY_SMOKE=${JSON.stringify(result)}`);
          await new Promise(resolve => setTimeout(resolve, 300));
        } else if (CAPTURE_ROUTE === "bookmarks") {
          await mainWindow.webContents.executeJavaScript(
            "navigateTo('bookmarks')",
          );
          await new Promise((resolve) => setTimeout(resolve, 500));
        } else if (CAPTURE_ROUTE === "bookmarks-import") {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const profiles = await window.siteNest.getChromeProfiles();
            const profile = profiles.find((item) => item.bookmarkCount > 0);
            if (!profile) return { profiles: profiles.length, imported: 0 };
            const imported = await window.siteNest.importChromeBookmarks(profile.id);
            appState = imported.state;
            renderAll();
            navigateTo('bookmarks');
            return {
              profiles: profiles.length,
              selectedProfile: profile.id,
              profileCount: profile.bookmarkCount,
              localCount: profile.localBookmarkCount,
              accountCount: profile.accountBookmarkCount,
              imported: imported.stats.scanned
            };
          })()`);
          console.log(JSON.stringify({ chromeImport: result }));
          await new Promise((resolve) => setTimeout(resolve, 700));
        } else if (CAPTURE_ROUTE === "import-modal") {
          await mainWindow.webContents.executeJavaScript("openImportModal()");
          await new Promise((resolve) => setTimeout(resolve, 700));
        } else if (
          CAPTURE_ROUTE === "google-live-status" ||
          CAPTURE_ROUTE === "google-live-sign-in" ||
          CAPTURE_ROUTE === "google-live-sync"
        ) {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            setGoogleSyncPopoverOpen(true);
            let status = await window.siteNest.googleSyncStatus();
            if (${JSON.stringify(CAPTURE_ROUTE)} !== 'google-live-status' && !status.signedIn) status = await window.siteNest.googleSignIn();
            mergeGoogleSyncState(status);
            renderGoogleSync();
            if (${JSON.stringify(CAPTURE_ROUTE)} === 'google-live-sync') {
              const synced = await window.siteNest.googleSyncNow();
              mergeGoogleSyncState(synced);
              if (synced.state) {
                applyReturnedState(synced);
                renderAll();
              }
              return {
                configured: Boolean(synced.configured),
                signedIn: Boolean(synced.signedIn),
                action: synced.syncResult?.action || null,
                direction: synced.syncResult?.direction || null,
              };
            }
            return {
              configured: Boolean(status.configured),
              signedIn: Boolean(status.signedIn),
              identityStatus: status.identity?.status || null,
              driveStatus: status.drive?.status || null,
              driveScopeGranted: Boolean(status.drive?.grantedScopes?.driveAppData),
              errorCode: status.errorCode || null,
            };
          })()`);
          console.log(JSON.stringify({ googleLiveProbe: result }));
          await new Promise((resolve) => setTimeout(resolve, 500));
        } else if (CAPTURE_ROUTE === "companion-performance") {
          const service = await initializeCompanionRuntime();
          service.updateSettings({ ...(cachedState.uiSettings?.companion || {}), enabled: true });
          const handleSnapshot = () => ({
            heapUsedMiB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024 * 100) / 100,
            webContents: webContents.getAllWebContents().map((item) => item.getType()).sort(),
            powerListeners: ["lock-screen", "unlock-screen", "suspend", "resume"].reduce((total, eventName) => total + powerMonitor.listenerCount(eventName), 0),
            schedulerCount: service.timer ? 1 : 0,
          });
          const before = handleSnapshot();
          const cpuBefore = process.cpuUsage();
          for (let index = 0; index < 100; index += 1) {
            service.action("expand", { panel: index % 2 ? "weather" : "assistant" });
            service.action("collapse");
          }
          for (let index = 0; index < 100; index += 1) {
            service.machine.transition(index % 2 ? "focus" : "rest", { reason: "performance-probe" });
          }
          const after = handleSnapshot();
          const cpu = process.cpuUsage(cpuBefore);
          const sameInstance = service === await initializeCompanionRuntime();
          console.log(JSON.stringify({ companionPerformanceProbe: {
            before,
            after,
            sameInstance,
            finalState: service.snapshot().state,
            heapDeltaMiB: Math.round((after.heapUsedMiB - before.heapUsedMiB) * 100) / 100,
            cpuUserMs: Math.round(cpu.user / 1000 * 100) / 100,
            cpuSystemMs: Math.round(cpu.system / 1000 * 100) / 100,
          }}));
        } else if (CAPTURE_ROUTE === "companion-workflow-probe" && process.env.QIYE_TEST_USER_DATA) {
          await upsertCompanionMemoryFact("我住在上海", "explicit");
          await upsertCompanionMemoryFact("我喜欢阅读", "explicit");
          const summaryId = companionSummaryDrafts.remember(-1, { answer: "文章总结内容", source: { title: "测试文章", url: "https://example.com/article" } });
          const probe = await mainWindow.webContents.executeJavaScript(`(async () => {
            appState = await window.siteNest.getState();
            companionMemoryView = await window.siteNest.getCompanionMemory();
            renderAll();
            showSettingsSection('notifications', 'companion');
            const original = companionMemoryView.facts.find(fact => fact.content === '我住在上海');
            dom.companionMemorySearch.value = '上海';
            dom.companionMemorySearch.dispatchEvent(new Event('input', { bubbles: true }));
            const filtered = dom.companionMemoryFacts.querySelectorAll('article').length;
            dom.companionMemoryFacts.querySelector('.companion-memory-fact-actions button').click();
            dom.companionMemoryFacts.querySelector('textarea').value = '我现在住在杭州';
            const originalConfirm = window.confirm;
            window.confirm = () => true;
            dom.companionMemoryFacts.querySelector('.companion-memory-editor .primary-button').click();
            for (let index = 0; index < 40; index += 1) {
              await new Promise(resolve => setTimeout(resolve, 50));
              if (!dom.companionMemoryFacts.querySelector('textarea')) break;
            }
            window.confirm = originalConfirm;
            const memory = await window.siteNest.getCompanionMemory();
            const corrected = memory.facts.find(fact => fact.id === original.id);
            const stale = await window.siteNest.editCompanionMemoryFact({ ...original, content: '不应覆盖', expectedUpdatedAt: original.updatedAt, expectedContent: original.content, confirmReplace: true });
            const before = await window.siteNest.getState();
            const recordsBefore = (await window.siteNest.getTimeline({ year: new Date().getFullYear(), trackId: 'personal' })).events.length;
            closeAllModals(false);
            await window.siteNest.openCompanionSummaryDraft(${JSON.stringify(summaryId)}, 'timeline');
            await new Promise(resolve => setTimeout(resolve, 100));
            const recordDraft = { title: dom.timelineEventTitle.value, workspace: dom.timelineEventWorkspace.value, url: dom.timelineSourceUrl.value, summary: dom.timelineSummary.value };
            closeModal(dom.timelineEventModal, false);
            await window.siteNest.openCompanionSummaryDraft(${JSON.stringify(summaryId)}, 'task');
            await new Promise(resolve => setTimeout(resolve, 100));
            const taskDraft = { title: dom.taskTitle.value, workspace: dom.taskWorkspace.value, notes: dom.taskNotes.value, newId: dom.taskId.value, reminders: taskFormPayload().reminderOffsets.length };
            const after = await window.siteNest.getState();
            const recordsAfter = (await window.siteNest.getTimeline({ year: new Date().getFullYear(), trackId: 'personal' })).events.length;
            await new Promise(resolve => setTimeout(resolve, 400));
            return { filtered, corrected: corrected.content, sameId: corrected.id === original.id, updated: corrected.updatedAt !== original.updatedAt, facts: memory.facts.length, staleRejected: stale.error?.code === 'MEMORY_CONFLICT', recordDraft, taskDraft, noAutoSave: before.localTasks.length === after.localTasks.length && recordsBefore === recordsAfter };
          })()`);
          console.log(JSON.stringify({ companionWorkflowProbe: probe }));
        } else if (["settings", "settings-popup", "settings-translation", "settings-tasks", "settings-memory", "settings-diagnostics", "settings-companion"].includes(CAPTURE_ROUTE)) {
          await mainWindow.webContents.executeJavaScript("navigateTo('settings')");
          await new Promise((resolve) => setTimeout(resolve, 700));
          if (CAPTURE_ROUTE === "settings-popup") {
            await mainWindow.webContents.executeJavaScript(
              "document.getElementById('popupPolicySettings')?.scrollIntoView({ block: 'center' })",
            );
            await new Promise((resolve) => setTimeout(resolve, 350));
          } else if (CAPTURE_ROUTE === "settings-translation") {
            await mainWindow.webContents.executeJavaScript(
              "document.getElementById('translationSettings')?.scrollIntoView({ block: 'center' })",
            );
            await new Promise((resolve) => setTimeout(resolve, 350));
          } else if (CAPTURE_ROUTE === "settings-tasks") {
            await mainWindow.webContents.executeJavaScript(
              "document.getElementById('taskNotificationSettings')?.scrollIntoView({ block: 'center' })",
            );
            await new Promise((resolve) => setTimeout(resolve, 350));
          } else if (CAPTURE_ROUTE === "settings-memory") {
            await mainWindow.webContents.executeJavaScript(
              "document.getElementById('browserMemorySettings')?.scrollIntoView({ block: 'center' })",
            );
            await new Promise((resolve) => setTimeout(resolve, 350));
          } else if (CAPTURE_ROUTE === "settings-diagnostics") {
            const auditResult = await mainWindow.webContents.executeJavaScript(`(async () => {
              showSettingsSection('diagnostics', 'ui-actions');
              const report = await window.siteNest.auditUIActions();
              await loadUIActionAudit();
              return {
                totalActions: report.summary.totalActions,
                registeredActions: report.summary.registeredActions,
                missingHandlers: report.summary.missingHandlers,
                invalidIpcChannels: report.summary.invalidIpcChannels,
                missingTests: report.summary.missingTests,
                keyboardInaccessible: report.summary.keyboardInaccessible,
                errorCount: report.summary.errorCount,
                externalWebContentsScanned: report.scope.externalWebContentsScanned,
              };
            })()`);
            console.log(JSON.stringify({ uiActionAuditProbe: auditResult }));
            await new Promise((resolve) => setTimeout(resolve, 350));
          } else if (CAPTURE_ROUTE === "settings-companion") {
            const companionResult = await mainWindow.webContents.executeJavaScript(`(async () => {
              const current = (await window.siteNest.getState()).uiSettings.companion || {};
              const updated = await window.siteNest.updateUiSettings({ companion: {
                ...current,
                enabled: true,
                onboardingSeen: true,
                focusDockSeconds: 35,
                memory: { enabled: true, syncEnabled: true, maxTurns: 100, autoCapture: true },
                weather: { ...(current.weather || {}), enabled: false, city: '上海', locationMode: 'manual', pollMinutes: 45 },
                quietHours: { enabled: true, start: '22:30', end: '07:15' }
              }});
              appState = updated.state;
              renderAll();
              showSettingsSection('notifications', 'companion');
              const paused = await window.siteNest.companionAction('pause', { minutes: 5 });
              showToast('小序设置已保存', '第一次保存');
              showToast('小序设置已保存', '第二次保存');
              invokeConfiguredShortcut('companion.expand', 'Mod+Alt+Shift+X');
              await new Promise((resolve) => setTimeout(resolve, 50));
              const toasts = Array.from(document.querySelectorAll('#toastStack .toast'));
              return {
                enabled: appState.uiSettings.companion.enabled,
                city: appState.uiSettings.companion.weather.city,
                focusDockSeconds: appState.uiSettings.companion.focusDockSeconds,
                memoryEnabled: document.getElementById('companionMemoryEnabled')?.checked === true,
                memorySyncEnabled: document.getElementById('companionMemorySyncEnabled')?.checked === true,
                memoryAutoCapture: document.getElementById('companionMemoryAutoCapture')?.checked === true,
                memoryMaxTurns: Number(document.getElementById('companionMemoryMaxTurns')?.value || 0),
                memoryStatus: document.getElementById('companionMemoryStatus')?.textContent || '',
                clearMemoryDisabled: document.getElementById('clearCompanionMemory')?.disabled === true,
                stateLabel: document.getElementById('companionSettingsStatus')?.textContent,
                pauseReason: paused.quietReason,
                settingsVisible: !document.getElementById('companionSettingsCard')?.hidden,
                saveToastCount: toasts.filter((item) => item.querySelector('strong')?.textContent === '小序设置已保存').length,
                saveToastDetail: toasts.find((item) => item.querySelector('strong')?.textContent === '小序设置已保存')?.querySelector('small')?.textContent || '',
                shortcutErrorCount: toasts.filter((item) => item.querySelector('strong')?.textContent === '快捷键执行失败').length
              };
            })()`);
            console.log(JSON.stringify({ companionSettingsProbe: companionResult }));
            await new Promise((resolve) => setTimeout(resolve, 350));
          }
        } else if (CAPTURE_ROUTE === "habits") {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const today = localDateKey(new Date());
            const added = await window.siteNest.addHabit({
              name: '阅读',
              description: 'Electron 集成测试目标',
              workspaceId: 'personal',
              frequencyType: 'daily',
              startDate: today,
              reminderTime: '20:30',
              targetType: 'totalCheckIns',
              targetValue: 100
            });
            await window.siteNest.upsertHabitCheckIn({
              habitId: added.habit.id,
              localDate: today,
              state: 'completed',
              note: '测试打卡'
            });
            await loadHabits();
            currentTaskView = 'habits';
            navigateTo('plan');
            renderPlan();
            return { habitId: added.habit.id, stars: habitState.totalStars, view: currentTaskView };
          })()`);
          console.log(JSON.stringify({ habitProbe: result }));
          await new Promise((resolve) => setTimeout(resolve, 900));
        } else if (CAPTURE_ROUTE === "content-tags") {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const groupResult = await window.siteNest.saveContentTagGroup({ name: '客户工作' });
            const sourceResult = await window.siteNest.saveContentTag({
              canonicalName: ' SAP   Support ',
              groupId: groupResult.group.id,
              accentKey: 'blue'
            });
            const targetResult = await window.siteNest.saveContentTag({
              canonicalName: '企业服务',
              groupId: groupResult.group.id,
              accentKey: 'pine'
            });
            const taskResult = await window.siteNest.addTask({
              title: '内容标签 IPC 回归',
              workspaceId: 'work'
            });
            await window.siteNest.setContentObjectTags({
              objectType: 'task',
              objectId: taskResult.task.id,
              tagIds: [sourceResult.tag.id]
            });
            const preview = await window.siteNest.previewContentTagMerge({
              sourceTagIds: [sourceResult.tag.id],
              targetTagId: targetResult.tag.id
            });
            const merged = await window.siteNest.mergeContentTags({
              sourceTagIds: [sourceResult.tag.id],
              targetTagId: targetResult.tag.id
            });
            const mergedAlias = merged.contentTagAliases.find((item) => (
              item.tagId === targetResult.tag.id && item.alias === 'SAP Support'
            ));
            const undone = await window.siteNest.undoLastContentTagMerge();
            navigateTo('settings');
            if (typeof openContentTagSettings === 'function') await openContentTagSettings();
            return {
              groupId: groupResult.group.id,
              sourceTagId: sourceResult.tag.id,
              targetTagId: targetResult.tag.id,
              affectedTasks: preview.affectedByType.task,
              affectedReferences: preview.affectedReferenceCount,
              aliasCreated: Boolean(mergedAlias),
              mergedSourceHidden: !merged.contentTags.some((item) => item.id === sourceResult.tag.id),
              undoRecordMarked: Boolean(undone.record?.undoneAt),
              sourceRestored: undone.contentTags.some((item) => item.id === sourceResult.tag.id)
            };
          })()`);
          console.log(JSON.stringify({ contentTagProbe: result }));
          await new Promise((resolve) => setTimeout(resolve, 900));
        } else if (["plan-week", "plan-month", "task-modal", "task-detail"].includes(CAPTURE_ROUTE)) {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const now = new Date();
            const at = (days, hour, minute = 0) => {
              const value = new Date(now);
              value.setDate(value.getDate() + days);
              value.setHours(hour, minute, 0, 0);
              return value.toISOString();
            };
            const fixtures = [
              { title: '客户交付窗口', notes: '核对交付范围并执行验收清单。', workspaceId: 'work', priority: 'urgent', color: '#ef6461', startAt: at(-1, 9), dueAt: at(8, 18), allDay: true, reminderOffsets: [1440] },
              { title: '内部学习会议', notes: '准备议题、加入会议并记录结论。', workspaceId: 'work', priority: 'normal', color: '#23a783', startAt: at(0, 15, 30), dueAt: at(0, 16, 30), reminderOffsets: [15] },
              { title: '整理 Emma 知识检索结果', workspaceId: 'research', priority: 'high', status: 'doing', color: '#8b5cf6', startAt: at(1, 15), dueAt: at(1, 16), reminderOffsets: [30] },
              { title: '周五复盘', workspaceId: 'personal', priority: 'low', color: '#3b82f6', startAt: at(2, 17), dueAt: at(2, 17, 45), recurrence: { frequency: 'weekly', weekdays: [5] }, reminderOffsets: [] },
            ];
            for (const fixture of fixtures) await window.siteNest.addTask(fixture);
            await loadTasks();
            currentTaskView = ${JSON.stringify(CAPTURE_ROUTE === "plan-month" ? "month" : "week")};
            navigateTo('plan');
            const rangeTask = taskState.tasks.find((task) => task.title === '客户交付窗口') || taskState.tasks[0];
            if (${JSON.stringify(CAPTURE_ROUTE)} === 'task-modal') openTaskModal(null, now);
            let detailPopover = null;
            if (${JSON.stringify(CAPTURE_ROUTE)} === 'task-detail') {
              const detailAnchor = document.querySelector('.task-agenda-item[data-task-id="' + CSS.escape(rangeTask.id) + '"]') || document.querySelector('.task-agenda-item');
              openTaskDetail(rangeTask, detailAnchor);
              await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
              const anchorRect = detailAnchor?.getBoundingClientRect();
              const cardRect = document.getElementById('taskDetailCard').getBoundingClientRect();
              const actionsRect = document.querySelector('.task-detail-actions').getBoundingClientRect();
              const headingRect = document.querySelector('.task-detail-heading').getBoundingClientRect();
              detailPopover = {
                anchored: Boolean(anchorRect && anchorRect.width > 0 && anchorRect.height > 0),
                width: Math.round(cardRect.width),
                height: Math.round(cardRect.height),
                viewportHeight: window.innerHeight,
                insideViewport: cardRect.left >= 0 && cardRect.top >= 0 && cardRect.right <= window.innerWidth && cardRect.bottom <= window.innerHeight,
                toolbarAboveTitle: actionsRect.bottom <= headingRect.top,
                actionsVisible: actionsRect.width > 0 && actionsRect.height > 0
              };
            }
            let previewDateChange = null;
            let previewBehavior = null;
            if (${JSON.stringify(CAPTURE_ROUTE)} === 'task-modal') {
              await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
              const previewScroll = document.getElementById('taskPreviewScroll');
              const startInput = document.getElementById('taskStartTime');
              const endInput = document.getElementById('taskEndTime');
              const originalStartTime = startInput.value;
              const originalEndTime = endInput.value;
              const initialCurrentLine = document.querySelector('.schedule-preview-now-line');
              const initialScrollTop = previewScroll.scrollTop;
              const initialCurrentLineTop = initialCurrentLine ? Number.parseFloat(initialCurrentLine.style.top) : -1;
              startInput.value = '18:30';
              endInput.value = '19:30';
              startInput.dispatchEvent(new Event('input', { bubbles: true }));
              endInput.dispatchEvent(new Event('input', { bubbles: true }));
              await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
              const draft = document.querySelector('.schedule-preview-event.is-draft');
              const draftStyle = draft ? getComputedStyle(draft) : null;
              const draftTop = draft ? Number.parseFloat(draft.style.top) : -1;
              const autoScrollTop = previewScroll.scrollTop;
              const expectedLead = Math.min(2 * 46, Math.max(46, previewScroll.clientHeight * .22));
              const expectedAutoScrollTop = Math.max(0, Math.min(previewScroll.scrollHeight - previewScroll.clientHeight, draftTop - expectedLead));
              const manualScrollTop = Math.min(previewScroll.scrollHeight - previewScroll.clientHeight, autoScrollTop + 46);
              previewScroll.scrollTop = manualScrollTop;
              previewBehavior = {
                scrollable: previewScroll.scrollHeight > previewScroll.clientHeight,
                overflowY: getComputedStyle(previewScroll).overflowY,
                initialScrollTop,
                autoScrollTop,
                autoScrollTargetsDraft: Math.abs(autoScrollTop - expectedAutoScrollTop) < 2,
                manualScrollApplied: Math.abs(previewScroll.scrollTop - manualScrollTop) < 2,
                draftVisibleInViewport: draftTop >= autoScrollTop && draftTop <= autoScrollTop + previewScroll.clientHeight,
                draftGhost: Boolean(draftStyle && draftStyle.borderTopStyle === 'dashed' && Number(draftStyle.opacity) < 1),
                currentLineVisible: Boolean(initialCurrentLine),
                currentLineInViewport: initialCurrentLineTop >= initialScrollTop && initialCurrentLineTop <= initialScrollTop + previewScroll.clientHeight,
                currentLineLabel: initialCurrentLine?.getAttribute('aria-label') || '',
                oldTagBlockExists: Boolean(document.getElementById('taskTags'))
              };
              const originalStart = taskStartDate.value;
              const originalEnd = taskEndDate.value;
              const beforeTitle = taskPreviewDateTitle.textContent;
              taskStartDate.value = '2031-09-10';
              taskEndDate.value = '2031-09-10';
              taskStartDate.dispatchEvent(new Event('change', { bubbles: true }));
              const afterTitle = taskPreviewDateTitle.textContent;
              previewDateChange = { beforeTitle, afterTitle, draftVisible: Boolean(document.querySelector('.schedule-preview-event.is-draft, #taskPreviewAllDay:not([hidden])')) };
              taskStartDate.value = originalStart;
              taskEndDate.value = originalEnd;
              startInput.value = originalStartTime;
              endInput.value = originalEndTime;
              taskStartDate.dispatchEvent(new Event('change', { bubbles: true }));
              taskEndDate.dispatchEvent(new Event('change', { bubbles: true }));
              startInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
            return {
              taskCount: taskState.tasks.length,
              view: currentTaskView,
              weekEntries: document.querySelectorAll('.task-agenda-item').length,
              monthBars: document.querySelectorAll('.task-month-event').length,
              selectedDaySidebarExists: Boolean(document.querySelector('.task-selected-day')),
              modalOpen: document.getElementById('taskModal').classList.contains('is-open'),
              previewHours: document.querySelectorAll('.schedule-preview-hour').length,
              detailOpen: document.getElementById('taskDetailLayer').classList.contains('is-open'),
              previewDateChange,
              previewBehavior,
              detailPopover
            };
          })()`);
          console.log(JSON.stringify({ scheduleCapture: result }));
          await new Promise((resolve) => setTimeout(resolve, 900));
        } else if (CAPTURE_ROUTE === "sites") {
          await mainWindow.webContents.executeJavaScript("navigateTo('sites')");
          await new Promise((resolve) => setTimeout(resolve, 700));
        } else if (CAPTURE_ROUTE === "companion-discoverability") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error("QIYE_TAB_PROBE_BASE_URL is required for companion-discoverability");
          }
          const companionURL = new URL("/companion", TAB_PROBE_BASE_URL).toString();
          await mainWindow.webContents.executeJavaScript(`(async () => {
            const added = await window.siteNest.addSite({
              name: '小序可发现性验证',
              url: ${JSON.stringify(companionURL)},
              workspaceId: 'personal'
            });
            appState = added.state;
            await showSite(added.site);
          })()`);
          await new Promise((resolve) => setTimeout(resolve, 900));
          await mainWindow.webContents.executeJavaScript(`showSite(appState.sites.find((site) => site.name === '小序可发现性验证'))`);
          await new Promise((resolve) => setTimeout(resolve, 500));
          const context = activeBrowserContext();
          await installCompanionPageWidget(context);
          const inspectWidget = () => context.view.webContents.executeJavaScriptInIsolatedWorld(
            COMPANION_WIDGET_WORLD_ID,
            [{ code: "globalThis.__qiyeXiaoxuWidget?.inspect?.() || null", url: "qiye-companion://probe" }],
            true,
          );
          const shell = await mainWindow.webContents.executeJavaScript(`(() => {
            const browserContent = document.getElementById('browserContent');
            return {
              enabled: appState.uiSettings.companion.enabled,
              shellRailExists: Boolean(document.getElementById('companionEdgeRail')),
              shellDockExists: Boolean(document.getElementById('companionDock')),
              shellPanelExists: Boolean(document.getElementById('companionPanel')),
              titlebarDisabled: document.getElementById('globalCompanionTrigger')?.getAttribute('aria-disabled'),
              browserColumns: getComputedStyle(browserContent).gridTemplateColumns,
              browserWidth: browserContent.getBoundingClientRect().width,
              frameWidth: document.getElementById('webviewFrame').getBoundingClientRect().width,
            };
          })()`);
          const before = await inspectWidget();
          const clickHeader = () => mainWindow.webContents.executeJavaScript(`(async () => {
            const trigger = document.getElementById('globalCompanionTrigger'); trigger.click();
            for(let i=0;i<100 && trigger.disabled;i++) await new Promise(resolve=>setTimeout(resolve,20));
            if(trigger.disabled) throw new Error('Header toggle timeout');
          })()`);
          await clickHeader();
          const headerOpened = (await inspectWidget()).panelOpen;
          await clickHeader();
          const headerClosed = !(await inspectWidget()).panelOpen;
          const weatherFixture = {configured:true,status:'ready',snapshot:{city:'上海',temperature:26}};
          await updateCompanionPageWidget(context, {state:'idle'}, {weather:weatherFixture});
          const weatherBeforeMemory = (await inspectWidget()).weatherText;
          await updateCompanionPageWidget(context, {state:'idle'}, {weather:weatherFixture,memory:{enabled:true,messages:[],revision:'after-dialog'}});
          const weatherAfterMemory = (await inspectWidget()).weatherText;
          const probeWidget = async (action, payload = {}) => {
            const value = await context.view.webContents.executeJavaScriptInIsolatedWorld(
              COMPANION_WIDGET_WORLD_ID,
              [{ code: `Boolean(globalThis.__qiyeXiaoxuWidget?.probe?.(${JSON.stringify(action)}, ${JSON.stringify(payload)}))`, url: "qiye-companion://probe-action" }],
              true,
            );
            await new Promise((resolve) => setTimeout(resolve, 260));
            return value;
          };
          await probeWidget("open");
          const opened = await inspectWidget();
          const settings = { enabled: true, memory: { enabled: true }, wellness: { enabled: true, kinds: { "eye-rest": true, water: true, movement: true } } };
          const readState = async (runtime, options = {}) => {
            await context.view.webContents.executeJavaScriptInIsolatedWorld(
              COMPANION_WIDGET_WORLD_ID,
              [{ code: companionWidgetUpdateScript({ runtime, settings, ...options }), url: "qiye-companion://probe-update" }],
              true,
            );
            return inspectWidget();
          };
          const idle = await readState({ state: "idle" });
          const breathing = await readState({ state: "resting" });
          const focused = await readState({ state: "focusedDocked" });
          const fullscreen = await readState({ state: "silentHidden", quietReason: "fullscreen" });
          const happy = await readState({ state: "bubbleTip", reminder: { kind: "water", message: "休息一下，记得喝水" } });
          await probeWidget("open");
          const finalOpen = await readState({ state: "bubbleTip", reminder: { kind: "water", message: "休息一下，记得喝水" } });
          const remembered = await readState(
            { state: "idle" },
            { memory: { enabled: true, revision: "2:remembered-answer", messages: [
              { id: "remembered-question", role: "user", content: "你记得我的偏好吗" },
              { id: "remembered-answer", role: "assistant", content: "记得，你喜欢简短回答。" }
            ] } }
          );
          const longPreviewAnswer = Array.from(
            { length: 80 },
            (_value, index) => `第 ${index + 1} 行用于验证整段对话只使用一个主滚动区。`,
          ).join("\n");
          await probeWidget("preview-reply", { question: "静夜思", answer: longPreviewAnswer });
          const conversationPreview = await inspectWidget();
          await probeWidget("focus-ask");
          const askLayout = await inspectWidget();
          const askPoint = {
            x: Math.round(askLayout.askInputRect.x + askLayout.askInputRect.width / 2),
            y: Math.round(askLayout.askInputRect.y + askLayout.askInputRect.height / 2),
          };
          context.view.webContents.focus();
          context.view.webContents.sendInputEvent({ type: "mouseMove", ...askPoint });
          context.view.webContents.sendInputEvent({ type: "mouseDown", ...askPoint, button: "left", clickCount: 1 });
          context.view.webContents.sendInputEvent({ type: "mouseUp", ...askPoint, button: "left", clickCount: 1 });
          await new Promise((resolve) => setTimeout(resolve, 120));
          const askPane = await inspectWidget();
          await context.view.webContents.insertText("x9");
          await new Promise((resolve) => setTimeout(resolve, 160));
          await probeWidget("click-isolation");
          const typed = await inspectWidget();
          const hitPoints = {
            orb: { x: before.orbRect.x + before.orbRect.width / 2, y: before.orbRect.y + before.orbRect.height / 2 },
            ask: { x: askPane.askInputRect.x + askPane.askInputRect.width / 2, y: askPane.askInputRect.y + askPane.askInputRect.height / 2 },
          };
          const hitTargets = await context.view.webContents.executeJavaScript(`(() => {
            const points = ${JSON.stringify(hitPoints)};
            return Object.fromEntries(Object.entries(points).map(([key, point]) => [key, document.elementFromPoint(point.x, point.y)?.id || '']));
          })()`, true);
          const pageEvents = await context.view.webContents.executeJavaScript(`({
            ...globalThis.__qiyeLeakProbe,
            pageSearchValue: document.getElementById('pageSearch')?.value || '',
            activeElementId: document.activeElement?.id || ''
          })`, true);
          const companionResult = { shell, before, headerOpened, headerClosed, weatherBeforeMemory, weatherAfterMemory, opened, idle, breathing, focused, fullscreen, happy, finalOpen, remembered, conversationPreview, askPane, typed, hitTargets, pageEvents };
          console.log(JSON.stringify({ companionDiscoverabilityProbe: companionResult }));
          await new Promise((resolve) => setTimeout(resolve, 100));
        } else if (CAPTURE_ROUTE === "browser-toolbar") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error("QIYE_TAB_PROBE_BASE_URL is required for browser-toolbar");
          }
          await new Promise((resolve) => setTimeout(resolve, 900));
          const toolbarURL = new URL("/toolbar", TAB_PROBE_BASE_URL).toString();
          await mainWindow.webContents.executeJavaScript(`openSite({
            id: 'nodeseek-info',
            name: '栖页工具栏测试',
            shortName: '测',
            url: ${JSON.stringify(toolbarURL)},
            color: '#25846e',
            openMode: 'internal',
            workspaceId: 'personal'
          })`);
          await new Promise((resolve) => setTimeout(resolve, 900));
        } else if (CAPTURE_ROUTE === "browser-load-feedback-probe") {
          const assert = require("node:assert/strict");
          if (!TEST_USER_DATA || !isSafeWebUrl(TAB_PROBE_BASE_URL)) throw new Error("Isolated user data and fixture URL required");
          await mainWindow.webContents.executeJavaScript("appInitialization");
          mainWindow.webContents.setBackgroundThrottling(false);
          const waitUntil = async (predicate, description) => {
            const deadline = Date.now() + 7000;
            while (!(await predicate())) {
              if (Date.now() > deadline) throw new Error(`Loading feedback timeout: ${description}`);
              await new Promise(resolve => setTimeout(resolve, 30));
            }
          };
          const readNotice = () => mainWindow.webContents.executeJavaScript(`(() => {
            const element = dom.browserSiteNotice;
            return { hidden: element.hidden, text: element.textContent, route: currentRoute, browserClass: dom.browserPage.className,
              bottom: element.getBoundingClientRect().bottom,
              frameTop: dom.webviewFrame.getBoundingClientRect().top,
              width: element.getBoundingClientRect().width,
              actions: [...element.querySelectorAll('button')].map(button => button.dataset.browserRecovery) };
          })()`);
          const browserSession = await waitForBrowserSession(DEFAULT_BROWSER_PROFILE_ID);
          const previousReady = browserSession.readyPromise;
          let releaseSession;
          browserSession.readyPromise = new Promise(resolve => { releaseSession = resolve; });
          const pendingUrl = new URL("/recover?private_parameter=fixture-secret", TAB_PROBE_BASE_URL).toString();
          const openedExternally = [];
          const originalOpenExternal = shell.openExternal;
          shell.openExternal = async value => { openedExternally.push(value); };
          try {
            await mainWindow.webContents.executeJavaScript(`showSite(${JSON.stringify({ id: "loading-fixture", url: pendingUrl, name: "加载测试", workspaceId: "personal" })})`);
            const tab = activeBrowserContext();
            assert.equal(tab.browserState.loadPhase, "preparing");
            // Exercise the real one-shot timer without waiting eight seconds in
            // every integration run. The clock threshold is unit-tested too.
            compactBrowserState({ loadStartedAt: Date.now() - 7200 }, tab);
            assert.equal((await readNotice()).hidden, true);
            await waitUntil(async () => !(await readNotice()).hidden, "slow notice timer");
            const slow = await readNotice();
            assert.match(slow.text, /浏览身份/);
            assert.match(slow.browserClass, /is-visible/);
            assert.ok(slow.width >= 500 && slow.bottom > 80, JSON.stringify(slow));
            assert.deepEqual(slow.actions, ["stop", "external"]);
            await waitUntil(() => tab.view.getBounds().y >= slow.bottom - 1, "native view shifted beneath notice");
            await mainWindow.webContents.executeJavaScript("document.querySelector('[data-browser-recovery=external]').click()");
            await waitUntil(() => openedExternally.length === 1, "external recovery");
            assert.equal(openedExternally[0], pendingUrl);
            await mainWindow.webContents.executeJavaScript("document.querySelector('[data-browser-recovery=stop]').click()");
            await waitUntil(() => tab.browserState.navigationStopped, "stop before session ready");
            releaseSession();
            await new Promise(resolve => setTimeout(resolve, 200));
            assert.equal(tab.view.webContents.getURL(), "", "A cancelled setup must not later start a network navigation");
            assert.equal(tab.browserState.loading, false);
            assert.match((await readNotice()).text, /已停止加载/);
            await mainWindow.webContents.executeJavaScript("document.querySelector('[data-browser-recovery=reload]').click()");
            await waitUntil(() => tab.view.webContents.getURL() === pendingUrl && !tab.browserState.loading, "retry reaches intended page");
            await waitUntil(async () => (await readNotice()).hidden, "success clears feedback");
            assert.match(await tab.view.webContents.executeJavaScript("document.body.innerText"), /Recovered page/);
            const failedUrl = new URL("/fail?private_parameter=do-not-show", TAB_PROBE_BASE_URL).toString();
            await navigateBrowserContextToTarget(tab, { url: failedUrl, kind: "url" });
            await waitUntil(() => Boolean(tab.browserState.error), "network failure");
            await waitUntil(async () => (await readNotice()).text.includes("网页加载失败"), "visible failure");
            const failure = await readNotice();
            assert.doesNotMatch(failure.text, /private_parameter|do-not-show/);
            assert.deepEqual(failure.actions, ["reload", "external"]);
            await waitUntil(() => tab.view.getBounds().y >= failure.bottom - 1, "failure native geometry");
            mainWindow.setSize(1060, 700);
            await mainWindow.webContents.executeJavaScript("document.getElementById('sidebarResizeHandle').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))");
            await new Promise(resolve => setTimeout(resolve, 300));
            const narrow = await readNotice();
            assert.ok(narrow.bottom <= tab.view.getBounds().y + 1, JSON.stringify({ narrow, native: tab.view.getBounds() }));
            assert.equal(narrow.hidden, false, JSON.stringify({ failure, narrow, loading: tab.browserState.loading, errorCode: String(tab.browserState.error || "").match(/ERR_[A-Z_]+/)?.[0] || "none" }));
            assert.ok(narrow.width >= 500, JSON.stringify({ narrow, native: tab.view.getBounds(), window: mainWindow.getContentBounds() }));
            console.log(`QIYE_BROWSER_LOAD_FEEDBACK=${JSON.stringify({ sessionStopCancelled: true, retryRecovered: true, slow, failure, narrow, nativeTop: tab.view.getBounds().y, externalTargetMatched: true })}`);
          } finally {
            releaseSession();
            browserSession.readyPromise = previousReady;
            shell.openExternal = originalOpenExternal;
          }
        } else if (CAPTURE_ROUTE === "navigation-performance-probe") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error("QIYE_TAB_PROBE_BASE_URL is required for navigation-performance-probe");
          }
          await mainWindow.webContents.executeJavaScript("appInitialization");
          // Keep the measurement surface drawing when the desktop app covers
          // this test window. Production background throttling is unchanged.
          mainWindow.webContents.setBackgroundThrottling(false);
          const sessionPrewarmed = Boolean(browserSessions.get(DEFAULT_BROWSER_PROFILE_ID)?.qiyeReadyAt);
          await activateWorkspaceBrowserContext("personal", { attach: false, restore: false });
          const samples = [];
          for (let index = 0; index < 5; index += 1) {
            const url = new URL(`/navigation-performance?run=${index}`, TAB_PROBE_BASE_URL).toString();
            const startedAt = performance.now();
            // Exercise the renderer's real opening path so the native view is
            // visible. Selecting only in main leaves the shell on its home page.
            await mainWindow.webContents.executeJavaScript(`showSite(${JSON.stringify({
              id: `navigation-fixture-${index}`, url, name: `导航性能 ${index + 1}`, workspaceId: "personal",
            })})`);
            const returnedAt = performance.now();
            const tab = activeBrowserContext();
            tab.view.webContents.setBackgroundThrottling(false);
            const traceDeadline = Date.now() + 5_000;
            while (!tab.lastNavigationTrace && Date.now() < traceDeadline) {
              await new Promise((resolve) => setTimeout(resolve, 20));
            }
            // Chromium publishes paint entries asynchronously after load events.
            const pageTiming = await tab.view.webContents.executeJavaScript(`new Promise(resolve => {
              const deadline = performance.now() + 2000;
              const sample = () => {
                const paint = performance.getEntriesByName('first-contentful-paint')[0];
                if (!paint && performance.now() < deadline) { setTimeout(sample, 20); return; }
                const navigation = performance.getEntriesByType('navigation')[0];
                resolve({
                  firstContentfulPaintMs: paint?.startTime ?? null,
                  visibility: document.visibilityState,
                  viewportWidth: innerWidth,
                  viewportHeight: innerHeight,
                  dnsMs: navigation ? navigation.domainLookupEnd - navigation.domainLookupStart : null,
                  connectMs: navigation ? navigation.connectEnd - navigation.connectStart : null,
                  responseWaitMs: navigation ? navigation.responseStart - navigation.requestStart : null,
                });
              };
              sample();
            })`);
            samples.push({
              selectReturnMs: Math.max(0, returnedAt - startedAt),
              trace: tab.lastNavigationTrace,
              pageTiming,
              viewOwner: tab.viewOwner,
              viewBounds: tab.view.getBounds(),
              frameCount: tab.view.webContents.mainFrame.framesInSubtree.length,
            });
            // First paint is measured above, but cleanup must honor the normal loading close guard.
            const measuredContents = tab.view?.webContents;
            if (measuredContents && !measuredContents.isDestroyed() && measuredContents.isLoading()) {
              await new Promise((resolve, reject) => {
                const stopped = () => { clearTimeout(timer); resolve(); };
                const timer = setTimeout(() => {
                  measuredContents.removeListener("did-stop-loading", stopped);
                  reject(new Error("导航性能测试页面尚未停止加载，无法安全清理"));
                }, 5000);
                measuredContents.once("did-stop-loading", stopped);
              });
            }
            await closeBrowserTab({ tabId: tab.tabId, bounds: siteViewBounds });
          }
          console.log(`QIYE_NAVIGATION_PERFORMANCE=${JSON.stringify({ sessionPrewarmed, samples, summary: navigationPerformanceTracer.summary() })}`);
        } else if (CAPTURE_ROUTE === "execution-log-cleanup-probe") {
          const assert = require("node:assert/strict");
          const at = value => new Date(value).toISOString();
          getCheckinScheduler().stop();
          const state = await getState();
          for (const config of Object.values(state.automations)) config.enabled = false;
          state.assistantExecutionLogs = [
            { id: "remove-a", timestamp: at("2026-09-01T00:00:00"), assistantName: "隔离助手", actionName: "本地测试", status: "success", summary: "可删除的测试记录" },
            { id: "keep-a", timestamp: at("2026-08-31T23:59:59"), status: "success" },
          ];
          state.userScriptExecutions = [
            { id: "remove-s", scriptId: state.userScripts[0].id, startedAt: at("2026-09-02T10:00:00"), finishedAt: at("2026-09-02T23:59:59.999"), status: "success" },
            { id: "keep-running", scriptId: state.userScripts[0].id, startedAt: at("2026-09-01T10:00:00"), status: "running" },
          ];
          state.automations.naixi.lastSuccessDate = "2026-09-02";
          state.automations.naixi.lastAttemptDate = "2026-09-02";
          state.automations.naixi.runs = [{ timestamp: at("2026-09-01T12:00:00"), status: "success" }];
          state.automations.nodeseek.runs = [];
          cachedState = migrateState(state, { defaultSites: DEFAULT_SITES }).state;
          await persistState();
          const beforeLength = (await fsp.readFile(dataFilePath(), "utf8")).length;
          const ui = await mainWindow.webContents.executeJavaScript(`(async () => {
            navigateTo('automations:logs'); await loadExecutionLogs();
            dom.executionLogStartDate.value = '2026-09-01';
            dom.executionLogEndDate.value = '2026-09-02';
            dom.executionLogStartDate.dispatchEvent(new Event('change'));
            dom.executionLogEndDate.dispatchEvent(new Event('change'));
            const original = window.confirm;
            const confirmations = [];
            try {
              window.confirm = message => { confirmations.push(message); return false; };
              await deleteExecutionLogRange();
              const canceled = (await window.siteNest.getExecutionLogs()).logs.length;
              window.confirm = message => { confirmations.push(message); return true; };
              dom.deleteExecutionLogRange.click();
              for (let i = 0; i < 60 && dom.deleteExecutionLogRange.disabled; i++) await new Promise(r => setTimeout(r, 50));
              return { canceled, remaining: (await window.siteNest.getExecutionLogs()).logs.length, confirmations, page: executionLogPage };
            } finally { window.confirm = original; }
          })()`);
          assert.equal(ui.canceled, 5); assert.equal(ui.remaining, 2); assert.equal(ui.page, 1);
          assert.equal(ui.confirmations.length, 2); assert.match(ui.confirmations[1], /3 条执行记录/);
          const disk = getRecordSyncStore().readState();
          assert.deepEqual(disk.assistantExecutionLogs.map(item => item.id), ["keep-a"]);
          assert.deepEqual(disk.userScriptExecutions.map(item => item.id), ["keep-running"]);
          assert.equal(disk.automations.naixi.runs.length, 0);
          assert.equal(disk.automations.naixi.lastSuccessDate, "2026-09-02");
          assert.equal(disk.automations.naixi.lastAttemptDate, "2026-09-02");
          const mirrorText = await fsp.readFile(dataFilePath(), "utf8");
          assert.ok(mirrorText.length < beforeLength);
          const mirror = JSON.parse(mirrorText);
          assert.deepEqual(mirror.assistantExecutionLogs, disk.assistantExecutionLogs);
          assert.deepEqual(mirror.userScriptExecutions, disk.userScriptExecutions);
          console.log(JSON.stringify({ executionLogCleanupProbe: { deleted: 3, canceled: ui.canceled, remaining: ui.remaining, diskVerified: true, mirrorVerified: true } }));
        } else if (CAPTURE_ROUTE === "execution-log-cleanup-reopen") {
          const assert = require("node:assert/strict");
          const state = await getState();
          assert.deepEqual(state.assistantExecutionLogs.map(item => item.id), ["keep-a"]);
          assert.deepEqual(state.userScriptExecutions.map(item => item.id), ["keep-running"]);
          assert.equal(state.automations.naixi.runs.length, 0);
          assert.equal(state.automations.naixi.lastSuccessDate, "2026-09-02");
          console.log(JSON.stringify({ executionLogCleanupReopened: true }));
        } else if (CAPTURE_ROUTE === "daily-essentials-probe") {
          const assert = require("node:assert/strict");
          const ui = await mainWindow.webContents.executeJavaScript(`(async () => {
            const start = new Date(); start.setHours(14, 0, 0, 0);
            const added = await window.siteNest.addTask({ title: '每日复盘 · 单次完成验证', startAt: start.toISOString(), dueAt: start.toISOString(), recurrence: { frequency: 'daily' }, reminderOffsets: [0] });
            applyTaskSnapshot(added); navigateTo('plan');
            openTaskDetail(added.task, null, start.toISOString());
            const before = dom.taskDetailStatusAction.textContent;
            dom.taskDetailStatusAction.click();
            for (let i = 0; i < 60 && !taskForId(added.task.id)?.completedOccurrences?.[start.toISOString()]; i++) await new Promise(r => setTimeout(r, 50));
            const done = await window.siteNest.getTasks();
            const task = done.tasks.find(item => item.id === added.task.id);
            return { id: task.id, at: start.toISOString(), before, after: dom.taskDetailStatusAction.textContent, status: task.status, completed: Boolean(task.completedOccurrences?.[start.toISOString()]), laterReminder: done.reminders.some(item => item.taskId === task.id && item.occurrenceAt > start.toISOString()) };
          })()`);
          assert.equal(ui.before, "完成本次"); assert.equal(ui.after, "撤销本次完成", JSON.stringify(ui));
          assert.equal(ui.status, "todo"); assert.equal(ui.completed, true); assert.equal(ui.laterReminder, true);
          assert.ok(getRecordSyncStore().readState().localTasks.find(item => item.id === ui.id).completedOccurrences[ui.at]);
          const artifactDir = process.env.QIYE_TEST_ARTIFACT_DIR ? path.resolve(process.env.QIYE_TEST_ARTIFACT_DIR) : null;
          if (artifactDir) {
            await fsp.mkdir(artifactDir, { recursive: true });
            await new Promise(resolve => setTimeout(resolve, 350));
            await fsp.writeFile(path.join(artifactDir, "single-occurrence.png"), (await mainWindow.webContents.capturePage()).toPNG());
          }
          const url = new URL("/resources", TAB_PROBE_BASE_URL).toString();
          await mainWindow.webContents.executeJavaScript(`(async () => {
            closeTaskDetail();
            const added = await window.siteNest.addSite({ name: '未提交表单 · 隔离验证', url: ${JSON.stringify(url)}, workspaceId: 'personal' });
            appState = added.state; await showSite(added.site);
          })()`);
          const tab = activeBrowserContext();
          await waitForRuntimeTabNavigation(tab);
          const contents = tab.view.webContents;
          await contents.executeJavaScript("document.body.innerHTML = '<form onsubmit=\"event.preventDefault()\"><textarea id=\"draft\"></textarea><button>提交</button></form>'; document.querySelector('textarea').focus()");
          await contents.insertText("local-test-only");
          for (let i = 0; i < 40 && !tab.formDirty; i++) await new Promise(resolve => setTimeout(resolve, 50));
          assert.equal(tab.formDirty, true);
          await contents.executeJavaScript("document.querySelector('form').requestSubmit()");
          assert.equal(tab.formDirty, true, "a prevented/failed submit must not clear the guard");
          const backgroundUrl = new URL("/background-guard", TAB_PROBE_BASE_URL).toString();
          const other = await createRuntimeBrowserTab(activeWorkspaceBrowserContext(), { url: backgroundUrl, title: "可回收的测试网页", activate: false });
          await ensureRuntimeTabView(other, { url: backgroundUrl, forceURL: true });
          await waitForRuntimeTabNavigation(other);
          await selectBrowserTab({ tabId: other.tabId, bounds: siteViewBounds });
          await getWebViewLifecycleManager().updateSettings({ mode: "saver", inactiveMinutes: 0 });
          assert.ok(tab.view && !contents.isDestroyed());
          const protectedState = browserResourceSnapshot().tabs.find(item => item.tabId === tab.tabId);
          assert.match(protectedState.reason, /用户输入/); assert.equal(protectedState.canSuspend, false);
          const resourcesUI = await mainWindow.webContents.executeJavaScript(`(async () => {
            navigateTo('settings?section=browsing&panel=memory');
            await refreshBrowserResources();
            // Entering the panel already starts an async refresh. Wait for that
            // sample rather than assuming it completes within a fixed 250 ms.
            for (let i = 0; i < 100 && !document.getElementById('browserResourceTotal').textContent.includes('MiB'); i++) await new Promise(r => setTimeout(r, 50));
            const total = document.getElementById('browserResourceTotal').textContent;
            const rows = document.querySelectorAll('.browser-resource-row').length;
            const armed = Boolean(browserResourceTimer);
            document.querySelector('.titlebar-companion-trigger').dataset.state = 'idle';
            const color = getComputedStyle(document.querySelector('.titlebar-companion-trigger .companion-orb')).backgroundImage;
            return { total, rows, armed, color };
          })()`);
          assert.match(resourcesUI.total, /MiB/); assert.ok(resourcesUI.rows >= 2); assert.equal(resourcesUI.armed, true);
          assert.match(resourcesUI.color, /companion-emerald\.png/);
          if (artifactDir) {
            await new Promise(resolve => setTimeout(resolve, 350));
            await fsp.writeFile(path.join(artifactDir, "resource-panel.png"), (await mainWindow.webContents.capturePage()).toPNG());
            const headerBounds = await mainWindow.webContents.executeJavaScript(`(() => {
              const rect = document.querySelector('.titlebar-center').getBoundingClientRect();
              return {x:Math.floor(rect.x),y:0,width:Math.ceil(rect.width),height:38};
            })()`);
            await fsp.writeFile(path.join(artifactDir, "companion-header.png"), (await mainWindow.webContents.capturePage(headerBounds)).toPNG());
          }
          const stopped = await mainWindow.webContents.executeJavaScript("setSettingsCardExpanded(document.getElementById('browserMemorySettings'), false); new Promise(r => queueMicrotask(() => r(!browserResourceTimer)))");
          assert.equal(stopped, true);
          await contents.loadURL(url);
          await new Promise(resolve => setTimeout(resolve, 250));
          assert.equal(tab.formDirty, false);
          await contents.executeJavaScript("document.body.innerHTML = '<input id=\"synthetic\">'; document.querySelector('input').dispatchEvent(new Event('input', { bubbles: true }))");
          assert.equal(tab.formDirty, false);
          const metrics = browserResourceSnapshot();
          assert.ok(metrics.privateKiB > 0);
          assert.ok(!JSON.stringify(metrics).includes("local-test-only"));
          console.log(JSON.stringify({ dailyEssentialsProbe: { occurrence: ui.completed, laterReminder: ui.laterReminder, dirtyProtected: true, resetOnNavigation: true, pollingStops: stopped, resourceRows: resourcesUI.rows } }));
        } else if (CAPTURE_ROUTE === "resource-lifecycle-probe") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error("QIYE_TAB_PROBE_BASE_URL is required for resource-lifecycle-probe");
          }
          const resourceUrl = new URL("/resources", TAB_PROBE_BASE_URL).toString();
          await mainWindow.webContents.executeJavaScript(`(async () => {
            const added = await window.siteNest.addSite({ name: '资源与内存回归页', url: ${JSON.stringify(resourceUrl)}, workspaceId: 'personal' });
            appState = added.state;
            await showSite(added.site);
          })()`);
          await new Promise((resolve) => setTimeout(resolve, 600));
          const original = activeBrowserContext();
          const originalContents = original.view.webContents;
          const resources = await inspectCurrentPageResources();
          const builtIn = (await getState()).userScripts.find((script) => script.id === "builtin-restore-copy");
          await getUserScriptServices().engine.runTemporary(originalContents, {
            tabId: original.tabId,
            workspaceId: original.workspaceId,
            browserProfileId: original.browserProfileId,
          }, builtIn);
          const runtimeBeforeSuspend = getUserScriptServices().engine.runtimes.has(originalContents.id);
          const workspace = activeWorkspaceBrowserContext();
          const extraTabs = [];
          for (let index = 0; index < 5; index += 1) {
            const url = new URL(`/background-${index}`, TAB_PROBE_BASE_URL).toString();
            const tab = await createRuntimeBrowserTab(workspace, { url, homeURL: url, title: `后台 ${index}`, activate: false });
            await ensureRuntimeTabView(tab, { url, forceURL: true });
            extraTabs.push(tab);
          }
          await Promise.all(extraTabs.map((tab) => waitForRuntimeTabNavigation(tab)));
          const liveBefore = allRuntimeTabs().filter((tab) => tab.view && !tab.view.webContents.isDestroyed()).length;
          const memoryBefore = app.getAppMetrics().reduce((sum, metric) => sum + Number(metric.memory?.privateBytes || 0), 0);
          await selectBrowserTab({ tabId: extraTabs.at(-1).tabId, bounds: siteViewBounds });
          let lifecycle = await getWebViewLifecycleManager().updateSettings({ mode: "saver", inactiveMinutes: 0 });
          let liveAfter = allRuntimeTabs().filter((tab) => tab.view && !tab.view.webContents.isDestroyed()).length;
          for (let attempt = 0; liveAfter > 1 && attempt < 5; attempt += 1) {
            // A page that is still reporting loading is intentionally protected.
            // Re-run the policy after it settles instead of making the probe race
            // concurrent Electron integration files.
            await new Promise((resolve) => setTimeout(resolve, 250));
            lifecycle = await getWebViewLifecycleManager().enforce("probe-settled");
            liveAfter = allRuntimeTabs().filter((tab) => tab.view && !tab.view.webContents.isDestroyed()).length;
          }
          const memoryAfter = app.getAppMetrics().reduce((sum, metric) => sum + Number(metric.memory?.privateBytes || 0), 0);
          const runtimeAfterSuspend = getUserScriptServices().engine.runtimes.has(originalContents.id);
          const resourceCacheAfterSuspend = getPageResourceService().resources.has(originalContents.id);
          const cookieBeforeRestore = await getPersistentSiteSession().cookies.get({ url: new URL(TAB_PROBE_BASE_URL).origin });
          await selectBrowserTab({ tabId: original.tabId, bounds: siteViewBounds });
          await new Promise((resolve) => setTimeout(resolve, 500));
          const restored = activeBrowserContext();
          const restoredUrl = restored.view.webContents.getURL();
          const cookieAfterRestore = await getPersistentSiteSession().cookies.get({ url: new URL(TAB_PROBE_BASE_URL).origin });
          const networkService = getPageResourceService();
          networkService.startNetworkDetection(getPersistentSiteSession(), restored.view.webContents, 1_000);
          await restored.view.webContents.executeJavaScript(`fetch(${JSON.stringify(new URL("/network-file.pdf", TAB_PROBE_BASE_URL).toString())}).then((response) => response.arrayBuffer())`);
          await new Promise((resolve) => setTimeout(resolve, 200));
          const networkItems = networkService.list(restored.view.webContents).items.filter((item) => item.detectedBy === "network");
          networkService.stopNetworkDetection("probe-complete");
          const finalResources = await inspectCurrentPageResources();
          console.log(JSON.stringify({ resourceLifecycleProbe: {
            domResourceCount: resources.items.length,
            domResourceTypes: resources.items.map((item) => item.type).sort(),
            blockedPlaylist: resources.items.some((item) => item.url.includes('.m3u8')),
            networkResourceCount: networkItems.length,
            networkHasBodyOrHeaders: networkItems.some((item) => Object.hasOwn(item, 'headers') || Object.hasOwn(item, 'body')),
            liveBefore,
            liveAfter,
            memoryBefore,
            memoryAfter,
            lifecycleCounts: lifecycle.counts,
            originalDestroyed: originalContents.isDestroyed(),
            runtimeBeforeSuspend,
            runtimeAfterSuspend,
            resourceCacheAfterSuspend,
            cookieBeforeRestore: cookieBeforeRestore.length,
            cookieAfterRestore: cookieAfterRestore.length,
            restoredUrl,
            partition: browserPartitionForProfile(restored.browserProfileId),
            finalResourceCount: finalResources.items.length,
          } }));
          const restoredSession = tabSummary(restored, restored.tabId);
          await mainWindow.webContents.executeJavaScript(`(async () => {
            await showSession(${JSON.stringify(restoredSession)});
            setPageActionPanelOpen(true);
            await loadPageResources();
          })()`);
          await new Promise((resolve) => setTimeout(resolve, 350));
        } else if (CAPTURE_ROUTE === "userscript-probe") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error("QIYE_TAB_PROBE_BASE_URL is required for userscript-probe");
          }
          const origin = new URL(TAB_PROBE_BASE_URL).origin;
          const scriptSource = `// ==UserScript==
// @name Electron userscript fixture
// @namespace test.qiye
// @version 1.0.0
// @match ${origin}/*
// @run-at document-end
// @grant GM_addStyle
// @grant GM_getValue
// @grant GM_setValue
// @grant GM_registerMenuCommand
// ==/UserScript==
const runs = (await GM_getValue('runs', 0)) + 1;
await GM_setValue('runs', runs);
GM_addStyle('#userscript-target { color: rgb(12, 120, 88) !important; }');
document.documentElement.dataset.qiyeUserscript = String(runs);
document.body.dataset.cookieSeen = document.cookie || 'blocked';
document.body.dataset.passwordSeen = document.querySelector('input[type="password"]')?.value || 'blocked';
GM_registerMenuCommand('标记页面', () => { document.body.dataset.menuCommand = 'done'; });`;
          const installed = await mainWindow.webContents.executeJavaScript(`(async () => {
            const review = await window.siteNest.reviewPastedUserScript(${JSON.stringify(scriptSource)});
            const confirmed = await window.siteNest.confirmUserScriptInstall(review.reviewToken);
            const script = confirmed.installed;
            await window.siteNest.setUserScriptEnabled(script.id, true);
            const added = await window.siteNest.addSite({ name: '用户脚本回归页', url: ${JSON.stringify(new URL("/article", TAB_PROBE_BASE_URL).toString())}, workspaceId: 'personal' });
            appState = added.state;
            await showSite(added.site);
            return { scriptId: script.id, hash: script.sourceHash };
          })()`);
          await waitForRuntimeTabNavigation(activeBrowserContext(), 15_000);
          for (let attempt = 0; attempt < 120; attempt += 1) {
            const scriptReady = await siteView.webContents.executeJavaScript(
              "Boolean(document.documentElement.dataset.qiyeUserscript)",
            ).catch(() => false);
            if (scriptReady) break;
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
          const pageResult = await siteView.webContents.executeJavaScript(`(() => ({
            ran: document.documentElement.dataset.qiyeUserscript,
            cookieSeen: document.body.dataset.cookieSeen,
            passwordSeen: document.body.dataset.passwordSeen,
            passwordPreserved: document.querySelector('input[type="password"]')?.value === 'fixture-password',
            color: getComputedStyle(document.getElementById('userscript-target')).color,
            pageHostType: typeof globalThis.qiyeUserScriptHost,
            nodeRequireType: typeof globalThis.require
          }))()`);
          const publicScripts = await mainWindow.webContents.executeJavaScript("window.siteNest.getUserScripts()");
          const browserCookies = await getPersistentSiteSession().cookies.get({ url: origin });
          const commands = await mainWindow.webContents.executeJavaScript("window.siteNest.getUserScriptCommands()");
          if (commands[0]) {
            await mainWindow.webContents.executeJavaScript(`window.siteNest.executeUserScriptCommand(${JSON.stringify(installed.scriptId)}, ${JSON.stringify(commands[0]?.commandId)})`);
          }
          const commandResult = await siteView.webContents.executeJavaScript("document.body.dataset.menuCommand || ''");
          const storedState = await getState();
          await loadUrlAllowingRedirectAbort(siteView.webContents, new URL("/login", TAB_PROBE_BASE_URL).toString());
          await new Promise((resolve) => setTimeout(resolve, 700));
          const sensitiveRan = await siteView.webContents.executeJavaScript("document.documentElement.dataset.qiyeUserscript || ''");
          await mainWindow.webContents.executeJavaScript(`window.siteNest.setUserScriptEnabled(${JSON.stringify(installed.scriptId)}, false)`);
          await loadUrlAllowingRedirectAbort(siteView.webContents, new URL("/disabled", TAB_PROBE_BASE_URL).toString());
          await new Promise((resolve) => setTimeout(resolve, 700));
          const disabledRan = await siteView.webContents.executeJavaScript("document.documentElement.dataset.qiyeUserscript || ''");
          console.log(JSON.stringify({ userscriptProbe: {
            ...pageResult,
            commandCount: commands.length,
            commandResult,
            storedRuns: storedState.userScriptValues?.[installed.scriptId]?.runs,
            browserCookieCount: browserCookies.length,
            sensitiveRan,
            disabledRan,
            runtimeCount: userScriptEngine?.commandsFor(siteView.webContents.id).length || 0,
            sourceExposed: publicScripts.scripts.some((script) => Object.hasOwn(script, 'sourceCode')),
            recentExecutions: storedState.userScriptExecutions?.filter((execution) => execution.scriptId === installed.scriptId).slice(-5),
          } }));
        } else if (CAPTURE_ROUTE === "workspace-tabs-probe") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error("QIYE_TAB_PROBE_BASE_URL is required for workspace-tabs-probe");
          }
          const originURL = new URL("/origin", TAB_PROBE_BASE_URL).toString();
          const childURL = new URL("/child", TAB_PROBE_BASE_URL).toString();
          await showBrowser({
            url: originURL,
            workspaceId: "personal",
            bounds: siteViewBounds,
          });
          const workspace = activeWorkspaceBrowserContext();
          const originalTab = activeBrowserContext(workspace);
          await waitForRuntimeTabNavigation(originalTab);
          // This capture route drives the browser below the renderer, so there is no visible
          // tab id for the pool to protect while the detach/reattach identity is inspected.
          originalTab.keepRunning = true;
          const original = {
            tabId: originalTab.tabId,
            url: originalTab.view.webContents.getURL(),
            webContentsId: originalTab.view.webContents.id,
            owner: originalTab.viewOwner,
          };
          await originalTab.view.webContents.executeJavaScript(
            `window.open(${JSON.stringify(childURL)}, '_blank')`,
          );
          for (let attempt = 0; attempt < 80 && workspace.tabs.size < 2; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (workspace.tabs.size < 2) throw new Error("window.open did not create a tab");
          const popupTab = activeBrowserContext(workspace);
          for (
            let attempt = 0;
            attempt < 80 && popupTab.view.webContents.getURL() !== childURL;
            attempt += 1
          ) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (popupTab.view.webContents.getURL() !== childURL) {
            throw new Error("window.open tab did not finish navigating to the child URL");
          }
          const popup = {
            tabId: popupTab.tabId,
            url: popupTab.view.webContents.getURL(),
            webContentsId: popupTab.view.webContents.id,
            owner: popupTab.viewOwner,
            workspaceId: popupTab.workspaceId,
          };
          const detachedState = await detachBrowserTab({
            tabId: popupTab.tabId,
            windowBounds: { width: 900, height: 640 },
          });
          const detached = {
            tabId: popupTab.tabId,
            webContentsId: popupTab.view.webContents.id,
            owner: popupTab.viewOwner,
            windowId: popupTab.detachedWindow?.id || null,
            stateWebContentsId: detachedState.webContentsId,
          };
          const reattachedState = await reattachBrowserTab({
            tabId: popupTab.tabId,
            bounds: siteViewBounds,
          });
          const reattached = {
            tabId: popupTab.tabId,
            webContentsId: popupTab.view.webContents.id,
            owner: popupTab.viewOwner,
            stateWebContentsId: reattachedState.webContentsId,
          };
          if (!originalTab.view || originalTab.view.webContents.isDestroyed()) {
            throw new Error(`opener tab was suspended unexpectedly: ${JSON.stringify(lifecycleSnapshot())}; lastActiveAt=${originalTab.lastActiveAt}`);
          }
          console.log(
            JSON.stringify({
              workspaceTabsProbe: {
                original,
                popup,
                detached,
                reattached,
                originalAfter: {
                  url: originalTab.view.webContents.getURL(),
                  webContentsId: originalTab.view.webContents.id,
                  owner: originalTab.viewOwner,
                },
                activeTabId: workspace.activeTabId,
                tabCount: workspace.tabs.size,
              },
            }),
          );
        } else if (CAPTURE_ROUTE === "browser-popup-probe") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error("QIYE_TAB_PROBE_BASE_URL is required for browser-popup-probe");
          }
          const originURL = new URL("/popup-origin", TAB_PROBE_BASE_URL).toString();
          await showBrowser({
            url: originURL,
            workspaceId: "work",
            bounds: siteViewBounds,
          });
          const workspace = activeWorkspaceBrowserContext();
          const openerTab = activeBrowserContext(workspace);
          await waitForRuntimeTabNavigation(openerTab);
          const contents = openerTab.view.webContents;
          await contents.executeJavaScript(`(() => {
            document.cookie = 'shared_session=qiye; path=/; SameSite=Lax';
            window.__qiyePopupMessages = [];
            window.addEventListener('message', (event) => {
              if (event.origin === location.origin && event.data?.kind) {
                window.__qiyePopupMessages.push(event.data);
              }
            });
          })()`);
          const waitForPopupMessages = async (count) => {
            for (let attempt = 0; attempt < 160; attempt += 1) {
              const messages = await contents.executeJavaScript(
                "window.__qiyePopupMessages || []",
              );
              if (messages.length >= count) return messages;
              await new Promise((resolve) => setTimeout(resolve, 25));
            }
            throw new Error(`managed popup did not return ${count} opener messages`);
          };
          await contents.executeJavaScript(
            `(() => { window.open(${JSON.stringify(new URL("/popup-login", TAB_PROBE_BASE_URL).toString())}, 'loginPopup', 'popup,width=620,height=680'); return true; })()`,
          );
          await waitForPopupMessages(1);
          await contents.executeJavaScript(`(() => {
            const form = document.createElement('form');
            form.method = 'POST';
            form.action = ${JSON.stringify(new URL("/popup-post", TAB_PROBE_BASE_URL).toString())};
            form.target = 'postLoginPopup';
            const input = document.createElement('input');
            input.name = 'assertion';
            input.value = 'fixture-value';
            form.appendChild(input);
            document.body.appendChild(form);
            form.submit();
            form.remove();
          })()`);
          await waitForPopupMessages(2);
          await contents.executeJavaScript(
            `(() => { window.open(${JSON.stringify(new URL("/popup-oauth?code=fixture-secret&state=fixture-state", TAB_PROBE_BASE_URL).toString())}, 'oauthPopup', 'popup,width=620,height=680'); return true; })()`,
          );
          const messages = await waitForPopupMessages(3);
          for (let attempt = 0; attempt < 80 && managedPopupService?.windows.size; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          let popupDownloadTriggered = false;
          const preventFixtureDownload = (event) => {
            popupDownloadTriggered = true;
            event.preventDefault();
          };
          persistentSiteSession.prependOnceListener("will-download", preventFixtureDownload);
          await contents.executeJavaScript(
            `(() => { window.open(${JSON.stringify(new URL("/popup-download-page", TAB_PROBE_BASE_URL).toString())}, 'downloadPopup', 'popup,width=620,height=680'); return true; })()`,
          );
          let downloadPopup = null;
          for (let attempt = 0; attempt < 80; attempt += 1) {
            downloadPopup = Array.from(managedPopupService?.windows.values() || []).at(-1)?.window || null;
            let popupPath = "";
            try { popupPath = new URL(downloadPopup?.webContents.getURL() || "").pathname; } catch {}
            if (downloadPopup && !downloadPopup.isDestroyed() && popupPath === "/popup-download-page") break;
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (!downloadPopup || downloadPopup.isDestroyed()) throw new Error("download popup did not open");
          await downloadPopup.webContents.executeJavaScript("document.getElementById('popup-download-link').click()");
          for (let attempt = 0; attempt < 80 && !popupDownloadTriggered; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          persistentSiteSession.removeListener("will-download", preventFixtureDownload);
          if (!popupDownloadTriggered) throw new Error("managed popup did not trigger its download");
          downloadPopup.close();
          for (let attempt = 0; attempt < 80 && managedPopupService?.windows.size; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          const cookies = await persistentSiteSession.cookies.get({
            url: originURL,
            name: "shared_session",
          });
          const tabTargetURL = new URL("/popup-tab-target", TAB_PROBE_BASE_URL).toString();
          openerTab.keepRunning = true;
          await contents.executeJavaScript(`(() => {
            const link = document.createElement('a');
            link.href = ${JSON.stringify(new URL("/popup-tab-target", TAB_PROBE_BASE_URL).toString())};
            link.target = '_blank';
            link.textContent = 'Open article';
            document.body.appendChild(link);
            link.click();
            return true;
          })()`);
          let targetTab = null;
          for (let attempt = 0; attempt < 160; attempt += 1) {
            targetTab = Array.from(workspace.tabs.values()).find((tab) => tab.tabId !== openerTab.tabId && tab.browserState.currentURL === tabTargetURL) || null;
            if (targetTab?.view) {
              await waitForRuntimeTabNavigation(targetTab);
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (!targetTab?.view) throw new Error("target=_blank link did not become a managed tab");
          console.log(JSON.stringify({
            browserPopupProbe: {
              messages,
              sharedCookie: cookies[0]?.value || null,
              partition: browserPartitionForProfile(openerTab.browserProfileId),
              popupDownloadTriggered,
              navigationAudits: managedPopupService?.recentNavigationAudits() || [],
              remainingManagedWindows: managedPopupService?.windows.size || 0,
              openerUrl: contents.getURL(),
              tabCount: workspace.tabs.size,
              targetBlankTab: {
                url: targetTab.view.webContents.getURL(),
                partition: browserPartitionForProfile(targetTab.browserProfileId),
              },
            },
          }));
        } else if (CAPTURE_ROUTE === "workspace-tabs-duplicate-probe") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error(
              "QIYE_TAB_PROBE_BASE_URL is required for workspace-tabs-duplicate-probe",
            );
          }
          const originURL = new URL("/duplicate-origin", TAB_PROBE_BASE_URL).toString();
          const siteURL = new URL("/duplicate-site", TAB_PROBE_BASE_URL).toString();
          await showBrowser({
            url: originURL,
            workspaceId: "personal",
            bounds: siteViewBounds,
          });
          const workspace = activeWorkspaceBrowserContext();
          const originalTab = activeBrowserContext(workspace);
          await waitForRuntimeTabNavigation(originalTab);
          originalTab.keepRunning = true;
          const original = {
            tabId: originalTab.tabId,
            webContentsId: originalTab.view.webContents.id,
            url: originalTab.view.webContents.getURL(),
          };
          await mainWindow.webContents.executeJavaScript(
            `window.siteNest.duplicateBrowserTab(${JSON.stringify(originalTab.tabId)}, ${JSON.stringify(siteViewBounds)})`,
          );
          const browserCopy = activeBrowserContext(workspace);
          browserCopy.keepRunning = true;
          for (
            let attempt = 0;
            attempt < 80 && browserCopy.view.webContents.getURL() !== originURL;
            attempt += 1
          ) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          const browserCopyResult = {
            tabId: browserCopy.tabId,
            webContentsId: browserCopy.view.webContents.id,
            url: browserCopy.view.webContents.getURL(),
            allowDuplicate: browserCopy.allowDuplicate,
            sameSession:
              browserCopy.view.webContents.session === originalTab.view.webContents.session,
          };
          const countAfterBrowserCopy = workspace.tabs.size;
          await showBrowser({
            url: originURL,
            workspaceId: "personal",
            bounds: siteViewBounds,
          });
          const browserOrdinaryOpen = {
            tabCount: workspace.tabs.size,
            activeTabId: workspace.activeTabId,
          };

          const added = addSiteToState(
            await getState(),
            {
              name: "Duplicate probe site",
              url: siteURL,
              workspaceId: "personal",
            },
            {
              defaultSites: DEFAULT_SITES,
              idFactory: () => "workspace-tabs-duplicate-probe-site",
            },
          );
          cachedState = added.state;
          await persistState();
          await showBrowser({
            siteId: added.site.id,
            url: added.site.url,
            bounds: siteViewBounds,
          });
          const siteOriginalTab = activeBrowserContext(workspace);
          siteOriginalTab.keepRunning = true;
          await mainWindow.webContents.executeJavaScript(
            `window.siteNest.duplicateSiteTab(${JSON.stringify(added.site.id)}, ${JSON.stringify(siteViewBounds)})`,
          );
          const siteCopy = activeBrowserContext(workspace);
          siteCopy.keepRunning = true;
          for (
            let attempt = 0;
            attempt < 80 && siteCopy.view.webContents.getURL() !== siteURL;
            attempt += 1
          ) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          const siteCopyResult = {
            originalTabId: siteOriginalTab.tabId,
            originalWebContentsId: siteOriginalTab.view.webContents.id,
            tabId: siteCopy.tabId,
            webContentsId: siteCopy.view.webContents.id,
            url: siteCopy.view.webContents.getURL(),
            siteId: siteCopy.currentSiteId,
            allowDuplicate: siteCopy.allowDuplicate,
            sameSession:
              siteCopy.view.webContents.session === siteOriginalTab.view.webContents.session,
          };
          const countAfterSiteCopy = workspace.tabs.size;
          await showBrowser({
            siteId: added.site.id,
            url: added.site.url,
            bounds: siteViewBounds,
          });
          // This probe exits directly after capture. Finish navigation and its
          // queued JSON mirror writes before the parent verifies saved tabs.
          await waitForRuntimeTabNavigation(siteCopy);
          for (;;) {
            const pending = writeQueue;
            await pending;
            if (pending === writeQueue) break;
          }
          console.log(
            JSON.stringify({
              workspaceTabsDuplicateProbe: {
                original,
                browserCopy: browserCopyResult,
                countAfterBrowserCopy,
                browserOrdinaryOpen,
                siteCopy: siteCopyResult,
                countAfterSiteCopy,
                siteOrdinaryOpen: {
                  tabCount: workspace.tabs.size,
                  activeTabId: workspace.activeTabId,
                },
              },
            }),
          );
        } else if (CAPTURE_ROUTE === "tab-organization-probe") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error("QIYE_TAB_PROBE_BASE_URL is required for tab-organization-probe");
          }
          const originURL = new URL("/grouped", TAB_PROBE_BASE_URL).toString();
          await showBrowser({
            url: originURL,
            workspaceId: "personal",
            bounds: siteViewBounds,
          });
          const workspace = activeWorkspaceBrowserContext();
          const original = activeBrowserContext(workspace);
          original.keepRunning = true;
          await waitForRuntimeTabNavigation(original);
          const duplicateResult = await duplicateBrowserTab({ tabId: original.tabId, bounds: siteViewBounds });
          let duplicate = findRuntimeTab(duplicateResult.activeTabId).tab;
          duplicate.keepRunning = true;
          await waitForRuntimeTabNavigation(duplicate);
          const before = [original, duplicate].map((tab) => ({
            tabId: tab.tabId,
            webContentsId: tab.view.webContents.id,
            browserProfileId: tab.browserProfileId,
            partition: browserPartitionForProfile(tab.browserProfileId),
            url: tab.view.webContents.getURL(),
          }));
          const firstGroup = await createTabGroupOperation({
            workspaceId: "personal",
            name: "SAP Support",
            tabIds: [original.tabId],
          });
          const secondGroup = await createTabGroupOperation({
            workspaceId: "personal",
            name: "SAP 登录",
            colorKey: "blue",
            tabIds: [duplicate.tabId],
          });
          await updateTabGroupOperation({
            groupId: firstGroup.group.id,
            patch: { collapsed: true },
          });
          const collapsedIdentity = {
            original: original.view.webContents.id,
            duplicate: duplicate.view.webContents.id,
          };
          await mergeTabGroupsOperation({
            sourceGroupId: secondGroup.group.id,
            targetGroupId: firstGroup.group.id,
          });
          const mergedIdentity = {
            original: original.view.webContents.id,
            duplicate: duplicate.view.webContents.id,
          };
          const closedIdentity = {
            tabId: duplicate.tabId,
            browserProfileId: duplicate.browserProfileId,
            partition: browserPartitionForProfile(duplicate.browserProfileId),
            tabGroupId: duplicate.tabGroupId,
          };
          const closeResult = await closeBrowserTab({ tabId: duplicate.tabId, force: true });
          const closedRecord = cachedState.recentlyClosedTabs.find(
            (candidate) => candidate.id === closeResult.recentlyClosedId,
          );
          const restoredState = await restoreRecentlyClosedBrowserTab({
            closedId: closeResult.recentlyClosedId,
            bounds: siteViewBounds,
          });
          duplicate = findRuntimeTab(restoredState.activeTabId).tab;
          await waitForRuntimeTabNavigation(duplicate);
          const restoredIdentity = {
            tabId: duplicate.tabId,
            browserProfileId: duplicate.browserProfileId,
            partition: browserPartitionForProfile(duplicate.browserProfileId),
            tabGroupId: duplicate.tabGroupId,
            restoredToOriginalGroup: restoredState.restoredToOriginalGroup,
            historyConsumed: !cachedState.recentlyClosedTabs.some(
              (candidate) => candidate.id === closeResult.recentlyClosedId,
            ),
          };
          original.keepRunning = false;
          duplicate.keepRunning = false;
          await original.view.webContents.executeJavaScript(`window.addEventListener('beforeunload', (event) => { event.preventDefault(); event.returnValue = ''; }); true`);
          const duplicateReport = await duplicateTabReport({ workspaceId: "personal" });
          const guardedResolution = await resolveDuplicateTabsOperation({
            keeperTabId: duplicate.tabId,
            closeTabIds: [original.tabId],
          });
          await writeQueue;
          console.log(JSON.stringify({ tabOrganizationProbe: {
            before,
            collapsedIdentity,
            mergedIdentity,
            closedIdentity,
            closedRecord,
            restoredIdentity,
            tabCount: workspace.tabs.size,
            tabIds: Array.from(workspace.tabs.keys()),
            targetGroupId: firstGroup.group.id,
            sourceGroupId: secondGroup.group.id,
            targetGroup: cachedState.tabGroups.find((group) => group.id === firstGroup.group.id),
            sourceGroup: cachedState.tabGroups.find((group) => group.id === secondGroup.group.id),
            mergedTabGroups: organizationTabRecords(workspace).map((tab) => ({ tabId: tab.tabId, tabGroupId: tab.tabGroupId })),
            exactDuplicateGroups: duplicateReport.exact.length,
            guardedResolution,
          } }));
        } else if (CAPTURE_ROUTE === "workspace-tabs-convergence-probe") {
          if (!isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            throw new Error(
              "QIYE_TAB_PROBE_BASE_URL is required for workspace-tabs-convergence-probe",
            );
          }
          const originURL = new URL("/origin", TAB_PROBE_BASE_URL).toString();
          const childURL = new URL("/child", TAB_PROBE_BASE_URL).toString();
          await showBrowser({
            url: originURL,
            workspaceId: "personal",
            bounds: siteViewBounds,
          });
          const workspace = activeWorkspaceBrowserContext();
          const originalTab = activeBrowserContext(workspace);
          await originalTab.view.webContents.executeJavaScript(
            `window.open(${JSON.stringify(childURL)}, '_blank')`,
          );
          for (let attempt = 0; attempt < 80 && workspace.tabs.size < 2; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (workspace.tabs.size < 2) throw new Error("window.open did not create a tab");
          const popupTab = activeBrowserContext(workspace);
          for (
            let attempt = 0;
            attempt < 80 && popupTab.view.webContents.getURL() !== childURL;
            attempt += 1
          ) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (popupTab.view.webContents.getURL() !== childURL) {
            throw new Error("window.open tab did not finish navigating to the child URL");
          }
          const before = {
            tabCount: workspace.tabs.size,
            originalTabId: originalTab.tabId,
            popupTabId: popupTab.tabId,
          };
          await loadUrlAllowingRedirectAbort(popupTab.view.webContents, originURL);
          for (
            let attempt = 0;
            attempt < 80 &&
            popupTab.view.webContents.getURL() !== originURL;
            attempt += 1
          ) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          if (workspace.tabs.size !== 2 || popupTab.view.webContents.getURL() !== originURL) {
            throw new Error("converged anonymous tabs were closed or failed to navigate");
          }
          await writeQueue;
          const candidates = detectDuplicateTabs(organizationTabRecords(workspace), {
            activeTabId: workspace.activeTabId,
          });
          console.log(
            JSON.stringify({
              workspaceTabsConvergenceProbe: {
                before,
                converged: {
                  tabCount: workspace.tabs.size,
                  activeTabId: workspace.activeTabId,
                  activeWebContentsId: popupTab.view.webContents.id,
                  url: popupTab.view.webContents.getURL(),
                  exactDuplicateGroups: candidates.exact.length,
                  exactDuplicateTabIds: candidates.exact[0]?.tabs.map((tab) => tab.tabId) || [],
                },
              },
            }),
          );
        } else if (CAPTURE_ROUTE === "timeline-presentation-probe" && TEST_USER_DATA) {
          await require("../test/fixtures/timeline-presentation-probe.cjs")(mainWindow, process.env.QIYE_TEST_ARTIFACT_DIR);
        } else if (CAPTURE_ROUTE === "timeline-navigation-probe" && TEST_USER_DATA && isSafeWebUrl(TAB_PROBE_BASE_URL)) {
          getCheckinScheduler().stop();
          await activateWorkspaceBrowserContext("personal", { attach: false, restore: false });
          await openTransientBrowserTab("personal", new URL("/background", TAB_PROBE_BASE_URL).toString(), { background: false });
          const context = activeBrowserContext();
          await mainWindow.webContents.executeJavaScript(`(async () => {
            navigateTo('plan');
            currentTaskView = 'timeline';
            renderPlan();
            applyTimelineSnapshot(await window.siteNest.updateTimelineSettings({
              selectedTrackId: 'personal', selectedYear: 2026, viewMode: 'timeline',
              trackViews: { personal: { selectedYear: 2026, selectedMonth: 9, scope: 'year', zoom: 1 } }
            }));
          })()`);
          const clickMonth = async (month, drag = false) => {
            const point = await mainWindow.webContents.executeJavaScript(`(() => {
              const button = document.querySelector('[data-timeline-month="${month}"]');
              button.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
              const rect = button.getBoundingClientRect();
              return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
            })()`);
            mainWindow.webContents.sendInputEvent({ type: "mouseMove", ...point });
            mainWindow.webContents.sendInputEvent({ type: "mouseDown", button: "left", clickCount: 1, ...point });
            await new Promise((resolve) => setTimeout(resolve, 25));
            if (drag) mainWindow.webContents.sendInputEvent({ type: "mouseMove", x: point.x - 90, y: point.y, modifiers: ["leftButtonDown"] });
            mainWindow.webContents.sendInputEvent({ type: "mouseUp", button: "left", clickCount: 1, x: point.x - (drag ? 90 : 0), y: point.y });
            await new Promise((resolve) => setTimeout(resolve, 140));
            return mainWindow.webContents.executeJavaScript(`({
              month: timelineTrackView().selectedMonth, scope: timelineTrackView().scope,
              active: Number(dom.timelineMonthNav.querySelector('.is-active')?.dataset.timelineMonth),
              days: document.querySelectorAll('.timeline-waveform-label--day').length,
              dragging: dom.timelineMonthNav.classList.contains('is-dragging')
            })`);
          };
          const months = [];
          for (const month of [8, 9, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12, 9]) months.push(await clickMonth(month));
          await mainWindow.webContents.executeJavaScript("dom.timelineMonthNav.style.maxWidth = '380px'; dom.timelineMonthNav.scrollLeft = 0");
          const afterDrag = await clickMonth(8, true);
          const scrolledAfterDrag = await mainWindow.webContents.executeJavaScript("dom.timelineMonthNav.scrollLeft > 0");
          const afterDragClick = await clickMonth(10);
          await mainWindow.webContents.executeJavaScript(`document.querySelector('[data-timeline-month="2"]').focus()`);
          mainWindow.webContents.focus();
          mainWindow.webContents.sendInputEvent({ type: "keyDown", keyCode: "Return" });
          mainWindow.webContents.sendInputEvent({ type: "char", keyCode: "\r" });
          mainWindow.webContents.sendInputEvent({ type: "keyUp", keyCode: "Return" });
          await new Promise((resolve) => setTimeout(resolve, 140));
          const keyboardMonth = await mainWindow.webContents.executeJavaScript("timelineTrackView().selectedMonth");
          const timelineEditing = await mainWindow.webContents.executeJavaScript(`(async () => {
            const zoomMonths = [];
            await setTimelineTrackView({ selectedMonth: 9, scope: 'year' });
            for (const fraction of [.1, .5, .9]) {
              for (const deltaY of [-120, 120]) {
                const scroller = document.querySelector('.timeline-waveform-scroll');
                const rect = scroller.getBoundingClientRect();
                scroller.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY, clientX: rect.left + rect.width * fraction }));
                const expected = deltaY < 0 ? 'month' : 'year';
                for (let i = 0; i < 50 && (timelineTrackView().scope !== expected || timelineScaleChangePending); i += 1) await new Promise(r => setTimeout(r, 20));
                zoomMonths.push({ month: timelineTrackView().selectedMonth, scope: timelineTrackView().scope });
              }
            }
            openTimelineEventModal(null, { startDate: '2026-09-10' });
            dom.timelineEventTitle.value = 'Local date validation';
            const initial = { startType: dom.timelineStartDate.type, endType: dom.timelineEndDate.type, end: timelineEventFormPayload().endDate, valid: dom.timelineEventForm.checkValidity() };
            dom.timelineEndDate.value = '2026-09-09';
            dom.timelineEndDate.dispatchEvent(new Event('input', { bubbles: true }));
            const rejectsEarlierEnd = !dom.timelineEndDate.checkValidity();
            dom.timelineEndDate.value = '2026-09-11';
            dom.timelineEndDate.dispatchEvent(new Event('input', { bubbles: true }));
            const acceptsLaterEnd = dom.timelineEndDate.checkValidity();
            const dateTypes = [];
            for (const precision of ['month', 'year', 'day']) {
              dom.timelineDatePrecision.value = precision;
              dom.timelineDatePrecision.dispatchEvent(new Event('change', { bubbles: true }));
              dateTypes.push([dom.timelineStartDate.type, dom.timelineEndDate.type]);
            }
            dom.timelineOngoing.click();
            const ongoing = { disabled: dom.timelineEndDate.disabled, end: timelineEventFormPayload().endDate };
            dom.timelineOngoing.click();
            const reenabled = !dom.timelineEndDate.disabled && dom.timelineEndDate.type === 'date';
            dom.timelineDatePrecision.value = 'year';
            dom.timelineDatePrecision.dispatchEvent(new Event('change', { bubbles: true }));
            dom.timelineStartDate.value = '2';
            dom.timelineEndDate.value = '10';
            dom.timelineStartDate.dispatchEvent(new Event('input', { bubbles: true }));
            const numericYearOrder = dom.timelineEndDate.checkValidity();
            closeModal(dom.timelineEventModal);
            return { zoomMonths, initial, rejectsEarlierEnd, acceptsLaterEnd, dateTypes, ongoing, reenabled, numericYearOrder };
          })()`);
          await writeQueue;
          const hiddenBeforeSync = context.viewOwner === "none";
          // Exercise the real local apply path, without contacting Drive or using real accounts.
          await applyIncrementalSyncResult({ state: cachedState });
          const hiddenAfterSync = context.viewOwner === "none";
          const routeAfterSync = await mainWindow.webContents.executeJavaScript("currentRoute");
          if (process.env.QIYE_TEST_ARTIFACT_DIR) {
            await mainWindow.webContents.executeJavaScript(`(async () => {
              dom.timelineMonthNav.style.maxWidth = '';
              for (const [date, title, direction, level] of [
                ['2026-09-02', '记录一件日常小事', 'neutral', 1],
                ['2026-09-10', '完成阶段目标', 'positive', 4],
                ['2026-09-18', '遇到需要处理的问题', 'negative', 2],
                ['2026-09-25', '记录新的进展', 'neutral', 3]
              ]) await window.siteNest.addTimelineEvent({ title, startDate: date, trackId: 'personal', workspaceId: 'personal', impactDirection: direction, impactLevel: level });
              await setTimelineTrackView({ selectedMonth: 9, scope: 'month' });
              dom.timelineMonthNav.scrollIntoView({ block: 'center', behavior: 'instant' });
              if (timelineState.events.length !== 4 || timelineTrackView().scope !== 'month') throw new Error('Trend preview did not settle');
              await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            })()`);
            const artifactDir = path.resolve(process.env.QIYE_TEST_ARTIFACT_DIR);
            await fsp.mkdir(artifactDir, { recursive: true });
            await fsp.writeFile(path.join(artifactDir, "timeline-trend.png"), (await mainWindow.webContents.capturePage()).toPNG());
            await mainWindow.webContents.executeJavaScript("openTimelineEventModal(null, { startDate: '2026-09-10' })");
            await new Promise(resolve => setTimeout(resolve, 350));
            await fsp.writeFile(path.join(artifactDir, "timeline-form.png"), (await mainWindow.webContents.capturePage()).toPNG());
            await mainWindow.webContents.executeJavaScript("closeModal(dom.timelineEventModal)");
          }
          await selectBrowserTab({ tabId: context.tabId });
          await writeQueue;
          await applyIncrementalSyncResult({ state: cachedState });
          const visibleAfterSync = context.viewOwner === "main";
          console.log(JSON.stringify({ timelineNavigationProbe: { months, afterDrag, afterDragClick, scrolledAfterDrag, keyboardMonth, timelineEditing, hiddenBeforeSync, hiddenAfterSync, routeAfterSync, visibleAfterSync } }));
        } else if (CAPTURE_ROUTE === "timeline-probe") {
          let pageDraft = null;
          if (isSafeWebUrl(TAB_PROBE_BASE_URL)) {
            const pageUrl = new URL("/timeline-source?id=42&token=secret&code=oauth#auth=bad", TAB_PROBE_BASE_URL).toString();
            await activateWorkspaceBrowserContext("personal", { restore: false });
            await openTransientBrowserTab("personal", pageUrl, { background: false });
            const context = activeBrowserContext();
            for (let attempt = 0; attempt < 30; attempt += 1) {
              try {
                const ready = await context.view.webContents.executeJavaScript("document.readyState !== 'loading'");
                if (ready) break;
              } catch {
                // The WebContents may still be committing its first document.
              }
              await new Promise((resolve) => setTimeout(resolve, 50));
            }
            await context.view.webContents.executeJavaScript(`(() => {
              const node = document.getElementById('timeline-selection');
              const range = document.createRange();
              range.selectNodeContents(node);
              const selection = window.getSelection();
              selection.removeAllRanges();
              selection.addRange(range);
            })()`);
            pageDraft = await currentPageTimelineDraft();
          }
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const before = await window.siteNest.getTimeline({ year: 2026, trackId: 'work' });
            const day = await window.siteNest.addTimelineEvent({
              trackId: 'work', workspaceId: 'work', type: 'achievement', title: 'IPC 工作成就',
              startDate: '2026-08-30', datePrecision: 'day', importance: 'major', impactDirection: 'positive', impactLevel: 5, tags: ['SAP']
            });
            await window.siteNest.addTimelineEvent({
              trackId: 'personal', workspaceId: 'personal', type: 'growth', title: 'IPC 个人成长',
              startDate: '2026-08', datePrecision: 'month', importance: 'important', impactDirection: 'negative', impactLevel: 3
            });
            await window.siteNest.addTimelineEvent({
              trackId: 'work', workspaceId: 'work', type: 'responsibility', title: 'IPC 持续职责',
              startDate: '2026', datePrecision: 'year', ongoing: true, impactDirection: 'negative', impactLevel: 2
            });
            const configured = await window.siteNest.updateTimelineSettings({ selectedYear: 2026, selectedTrackId: 'work', lastTrackId: 'work', viewMode: 'timeline' });
            applyTimelineSnapshot(configured);
            currentTaskView = 'timeline';
            navigateTo('plan');
            await loadTimelineYear(2026, { force: true });
            const workEventCount = timelineState.events.length;
            const reviewTotal = timelineState.review.stats.total;
            const workNodeCount = document.querySelectorAll('.timeline-waveform-node[data-timeline-event-id]').length;
            const workOnly = timelineState.events.every((item) => item.trackId === 'work');
            const workPath = document.querySelector('.timeline-waveform-path')?.getAttribute('d') || '';
            const listSnapshot = await window.siteNest.updateTimelineSettings({ viewMode: 'list' });
            applyTimelineSnapshot(listSnapshot);
            renderTimeline();
            const listRowCount = document.querySelectorAll('.timeline-list-row').length;
            const personalSnapshot = await window.siteNest.updateTimelineSettings({ selectedTrackId: 'personal', lastTrackId: 'personal', viewMode: 'timeline' });
            applyTimelineSnapshot(personalSnapshot);
            renderTimeline();
            const personalNodeCount = document.querySelectorAll('.timeline-waveform-node[data-timeline-event-id]').length;
            const personalOnly = timelineState.events.every((item) => item.trackId === 'personal');
            const personalNode = document.querySelector('.timeline-waveform-node[data-timeline-event-id]');
            personalNode?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            const personalDetail = {
              open: document.getElementById('timelineDetailLayer').classList.contains('is-open'),
              eyebrow: document.getElementById('timelineDetailEyebrow').textContent,
              title: document.getElementById('timelineDetailTitle').textContent,
              rows: document.querySelectorAll('#timelineDetailContent .task-detail-row').length
            };
            closeTimelineDetail();
            const waitForTimelineScope = async (expected) => {
              for (let attempt = 0; attempt < 30; attempt += 1) {
                if (timelineTrackView().scope === expected) return true;
                await new Promise((resolve) => setTimeout(resolve, 30));
              }
              return false;
            };
            await setTimelineTrackView({ selectedMonth: 8, scope: 'year' });
            const monthScroller = document.querySelector('.timeline-waveform-scroll');
            const monthRect = monthScroller.getBoundingClientRect();
            monthScroller.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -120, clientX: monthRect.left + monthRect.width * .65 }));
            await waitForTimelineScope('month');
            const dayScope = timelineTrackView().scope;
            const selectedMonth = timelineTrackView().selectedMonth;
            const dayLabels = Array.from(document.querySelectorAll('.timeline-waveform-label--day')).map((item) => item.textContent);
            const dayScaleActive = document.querySelector('[data-timeline-scale="day"]')?.classList.contains('is-active');
            const dayScroller = document.querySelector('.timeline-waveform-scroll');
            dayScroller.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 120, clientX: monthRect.left + monthRect.width * .65 }));
            await waitForTimelineScope('year');
            const returnedToMonthScale = timelineTrackView().scope === 'year' && document.querySelector('[data-timeline-scale="month"]')?.classList.contains('is-active');
            const restored = await window.siteNest.updateTimelineSettings({ selectedTrackId: 'work', lastTrackId: 'work', viewMode: 'timeline' });
            applyTimelineSnapshot(restored);
            const taskResult = await window.siteNest.addTask({ title: '转为时间轴草稿', workspaceId: 'work', status: 'done', notes: '任务备注' });
            applyTaskSnapshot(taskResult);
            const completedTask = taskState.tasks.find((item) => item.title === '转为时间轴草稿');
            const countBeforeDraft = timelineState.events.length;
            openTaskAsTimelineDraft(completedTask);
            const draft = {
              title: document.getElementById('timelineEventTitle').value,
              summary: document.getElementById('timelineSummary').value,
              relatedTaskIds: JSON.parse(document.getElementById('timelineRelatedTaskIds').value || '[]')
            };
            closeModal(document.getElementById('timelineEventModal'));
            const countAfterDraft = (await window.siteNest.getTimeline({ year: 2026, trackId: 'work' })).events.length;
            const search = await window.siteNest.searchTimeline('工作成就', 5);
            const emptyYear = await window.siteNest.getTimeline({ year: 2027, trackId: 'work' });
            const capturePersonal = await window.siteNest.updateTimelineSettings({ selectedTrackId: 'personal', lastTrackId: 'personal', viewMode: 'timeline' });
            applyTimelineSnapshot(capturePersonal);
            await setTimelineTrackView({ selectedMonth: 8, scope: 'month' });
            const captureNode = document.querySelector('.timeline-waveform-node[data-timeline-event-id]');
            if (captureNode) openTimelineEventDetail(timelineEventForId(captureNode.dataset.timelineEventId), captureNode);
            return {
              beforeTracks: before.tracks.map((item) => item.id),
              workEventCount,
              workNodeCount,
              personalNodeCount,
              workOnly,
              personalOnly,
              personalDetail,
              dayScope,
              selectedMonth,
              dayLabels,
              dayScaleActive,
              returnedToMonthScale,
              workPath,
              listRowCount,
              draft,
              countBeforeDraft,
              countAfterDraft,
              searchId: search.events[0]?.id || null,
              addedId: day.event.id,
              emptyYearCount: emptyYear.events.length,
              reviewTotal,
              route: currentRoute,
              view: currentTaskView
            };
          })()`);
          console.log(JSON.stringify({ timelineProbe: { ...result, pageDraft } }));
          await new Promise((resolve) => setTimeout(resolve, 700));
        } else if (CAPTURE_ROUTE === "site-library-probe" && process.env.QIYE_TEST_USER_DATA) {
          getCheckinScheduler().stop();
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            navigateTo('sites');
            const originalSites = JSON.stringify(appState.sites.map(({ id, url, browserProfileId }) => ({ id, url, browserProfileId })));
            const wait = async (condition) => { for (let i = 0; i < 100; i += 1) { if (condition()) return; await new Promise(r => setTimeout(r, 25)); } throw new Error('站点分组界面等待超时'); };
            document.getElementById('createSiteLibraryGroup').click();
            document.getElementById('siteLibraryGroupName').value = '社区交流';
            document.getElementById('siteLibraryGroupForm').requestSubmit();
            await wait(() => siteLibrarySettings().groups.length > 0);
            const groupId = siteLibrarySettings().groups[0].id;
            const first = appState.sites[0];
            const select = document.querySelector('[data-library-site-id="' + first.id + '"] .site-library-move');
            select.value = groupId;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            await wait(() => siteLibrarySettings().assignments[first.id] === groupId);
            document.querySelector('[data-site-library-group="' + groupId + '"]').click();
            const filteredCount = document.querySelectorAll('.site-library-card').length;
            document.querySelector('[data-site-library-view="list"]').click();
            await wait(() => siteLibrarySettings().view === 'list');
            const listMode = dom.siteLibraryGrid.classList.contains('is-list');
            await organizeSiteLibrary({ action: 'rename', groupId, name: '常用社区' });
            const renamed = document.getElementById('siteLibrarySelection').textContent;
            await organizeSiteLibrary({ action: 'delete', groupId });
            const ungroupedAfterDelete = !siteLibrarySettings().assignments[first.id];
            const unchanged = JSON.stringify(appState.sites.map(({ id, url, browserProfileId }) => ({ id, url, browserProfileId }))) === originalSites;
            await organizeSiteLibrary({ action: 'create', name: '社区交流' });
            await organizeSiteLibrary({ action: 'create', name: '工作工具' });
            await organizeSiteLibrary({ action: 'create', name: '学习资料' });
            const demoGroup = siteLibrarySettings().groups[0].id;
            await organizeSiteLibrary({ action: 'assign', siteId: first.id, groupId: demoGroup });
            await organizeSiteLibrary({ action: 'view', view: 'grid' });
            selectedSiteLibraryGroup = siteLibrarySettings().groups[2].id;
            renderSiteLibrary();
            if (!document.querySelector('.site-library-empty')?.textContent.includes('这个分组还没有站点')) throw new Error('空分组说明未显示');
            selectedSiteLibraryGroup = 'all';
            renderSiteLibrary();
            await organizeSiteLibrary({ action: 'collapse', groupId: demoGroup });
            dom.siteSearch.value = first.name;
            dom.siteSearch.dispatchEvent(new Event('input', { bubbles: true }));
            if (document.querySelectorAll('.site-library-card').length !== 1 || document.querySelector('.site-library-group-grid').hidden) throw new Error('搜索应展开匹配分组');
            dom.siteSearch.value = '';
            await organizeSiteLibrary({ action: 'collapse', groupId: demoGroup });
            await new Promise(resolve => setTimeout(resolve, 700));
            const overflow = document.getElementById('sitesPage').scrollWidth > document.getElementById('sitesPage').clientWidth;
            return { filteredCount, listMode, renamed, ungroupedAfterDelete, unchanged, groups: siteLibrarySettings().groups.length, overflow };
          })()`);
          console.log(JSON.stringify({ siteLibraryProbe: result }));
        } else if (CAPTURE_ROUTE === "checkin-settings-probe" && process.env.QIYE_TEST_USER_DATA) {
          const scheduler = getCheckinScheduler();
          scheduler.stop();
          scheduler.stopped = false;
          scheduler.runners.nodeseek = async () => ({ status: "success", message: "本地回归：已确认签到" });
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            await window.siteNest.updateCheckin('naixi', { enabled: false });
            await window.siteNest.updateCheckin('nodeseek', { enabled: false });
            navigateTo('automations');
            renderCheckinAutomations(await window.siteNest.getAutomationStatus());
            const card = document.querySelector('[data-checkin-id="nodeseek"]');
            const time = card.querySelector('[data-checkin-setting="time"]');
            time.value = '09:45';
            time.dispatchEvent(new Event('change', { bubbles: true }));
            const wait = async (condition) => {
              for (let i = 0; i < 100; i += 1) { if (condition()) return; await new Promise(resolve => setTimeout(resolve, 30)); }
              throw new Error('签到控件状态等待超时');
            };
            await wait(() => !time.disabled && appState.automations.nodeseek.time === '09:45');
            const enabled = card.querySelector('[data-checkin-setting="enabled"]');
            enabled.checked = true;
            enabled.dispatchEvent(new Event('change', { bubbles: true }));
            await wait(() => !enabled.disabled && appState.automations.nodeseek.enabled);
            card.querySelector('[data-checkin-run]').click();
            await wait(() => appState.automations.nodeseek.status === 'success');
            const snapshot = await window.siteNest.getAutomationStatus();
            return { time: snapshot.nodeseek.time, enabled: snapshot.nodeseek.enabled, success: snapshot.nodeseek.status, runCount: snapshot.nodeseek.runs.length, naixiEnabled: snapshot.naixi.enabled, rate: dom.automationTodayRate.textContent, runLabel: card.querySelector('[data-checkin-run]').textContent };
          })()`);
          console.log(JSON.stringify({ checkinSettingsProbe: result }));
        } else if (CAPTURE_ROUTE === "browser-extension-probe") {
          console.log("Extension probe: starting isolated toolbar checks");
          if (!EXTENSION_PROBE_PATH || !TAB_PROBE_BASE_URL) {
            throw new Error("Browser extension probe requires fixture path and URL");
          }
          const targetSession = getBrowserSession(DEFAULT_BROWSER_PROFILE_ID);
          await targetSession.readyPromise;
          const layer = ElectronChromeExtensions.fromSession(targetSession);
          let popupCreated = false;
          let diagnosticPopup;
          layer?.once("browser-action-popup-created", (popup) => { popupCreated = true; diagnosticPopup = popup; });
          const imported = await getBrowserExtensionManager().importDirectory(
            DEFAULT_BROWSER_PROFILE_ID,
            EXTENSION_PROBE_PATH,
          );
          console.log("Extension probe: fixture imported");
          await mainWindow.webContents.executeJavaScript(`showSite({
            id: 'browser-extension-fixture',
            name: 'Extension fixture',
            shortName: 'EX',
            workspaceId: 'personal',
            browserProfileId: 'default',
            url: ${JSON.stringify(TAB_PROBE_BASE_URL)},
            color: '#5b7cfa'
          })`);
          await new Promise((resolve) => setTimeout(resolve, 1500));
          const context = activeBrowserContext();
          const pageMarker = await context.view.webContents.executeJavaScript(
            "document.documentElement.dataset.qiyeExtensionFixture || ''",
          );
          const toolbar = await mainWindow.webContents.executeJavaScript(`(async () => {
            await refreshBrowserExtensionActions();
            const button = document.querySelector('#browserExtensionActions button');
            if (button) button.click();
            return {
              actionCount: document.querySelectorAll('#browserExtensionActions button').length,
              toolbarHidden: document.getElementById('browserExtensionActions').hidden
            };
          })()`);
          await new Promise((resolve) => setTimeout(resolve, 500));
          const popupContents = diagnosticPopup?.browserWindow?.webContents;
          console.log("Extension probe: toolbar popup created");
          if (!popupContents || popupContents.isDestroyed()) throw new Error("Extension test popup unavailable");
          await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error("Extension F12 did not open DevTools")), 5000);
            popupContents.once("devtools-opened", () => { clearTimeout(timer); resolve(); });
            popupContents.emit("before-input-event", { preventDefault() {} }, { type: "keyDown", key: "F12" });
          });
          const devToolsOpened = popupContents.isDevToolsOpened();
          console.log("Extension probe: DevTools opened");
          // Dispose through the popup's guarded lifecycle rather than separately
          // closing the inspector and its native owner.
          diagnosticPopup.destroy();
          console.log("Extension probe: popup teardown completed");
          // An occluded shell otherwise suspends the two animation frames used
          // by openGeneralInput. This setting belongs only to the capture probe.
          mainWindow.webContents.setBackgroundThrottling(false);
          mainWindow.show();
          await mainWindow.webContents.executeJavaScript(`openGeneralInput(${JSON.stringify(TAB_PROBE_BASE_URL)})`);
          console.log("Extension probe: checking shell appearance");
          const overlayColors = [];
          const setOverlay = mainWindow.setTitleBarOverlay.bind(mainWindow);
          mainWindow.setTitleBarOverlay = (options) => { overlayColors.push(options.color); return setOverlay(options); };
          const appearanceProbe = await mainWindow.webContents.executeJavaScript(`(async () => {
            const card = settingsPanelCard('appearance');
            const preset = card.querySelector('#backgroundPreset');
            const waitSaved = async (color) => {
              for (let i=0; i<100; i++) {
                if (!preset.disabled && appState.uiSettings.backgroundColor === color) return;
                await new Promise(resolve => setTimeout(resolve,30));
              }
              throw new Error('Background setting was not saved');
            };
            preset.value = '#e7edf6';
            preset.dispatchEvent(new Event('change', {bubbles:true}));
            await waitSaved('#e7edf6');
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            const applied = document.documentElement.style.getPropertyValue('--canvas');
            const surfaces = Object.fromEntries(['.titlebar', '.sidebar', '.browser-toolbar', '.address-field', '.browser-page'].map(selector =>
              [selector, getComputedStyle(document.querySelector(selector)).backgroundColor]));
            return {applied, surfaces};
          })()`);
          const appearanceImage = await mainWindow.webContents.capturePage();
          await fsp.writeFile(`${path.resolve(CAPTURE_PATH)}.appearance.png`, appearanceImage.toPNG());
          appearanceProbe.reset = await mainWindow.webContents.executeJavaScript(`(async () => {
            const card = settingsPanelCard('appearance');
            card.querySelector('#resetBackground').click();
            for (let i=0; i<100; i++) {
              if (!card.querySelector('#backgroundPreset').disabled && appState.uiSettings.backgroundColor === '') {
                return !document.documentElement.style.getPropertyValue('--canvas') && getComputedStyle(document.querySelector('.browser-toolbar')).backgroundColor === 'rgb(250, 249, 247)';
              }
              await new Promise(resolve => setTimeout(resolve,30));
            }
            return false;
          })()`);
          mainWindow.setTitleBarOverlay = setOverlay;
          appearanceProbe.overlayColors = overlayColors;
          console.log(JSON.stringify({ browserExtensionProbe: {
            imported: imported.extensions.length,
            status: imported.extensions[0]?.status,
            pageMarker,
            popupCreated,
            devToolsOpened,
            appearanceProbe,
            ...toolbar,
          } }));
        } else if (CAPTURE_ROUTE === "data-safety-main-probe") {
          if (!process.env.QIYE_TEST_USER_DATA) throw new Error("Data safety probe requires isolated test data");
          const probeStep = (step) => console.log(JSON.stringify({ dataSafetyProbeStep: step }));
          probeStep("start");
          await mainWindow.webContents.executeJavaScript("appInitialization");
          probeStep("renderer-ready");
          checkinScheduler?.stop();
          const backupFile = path.join(app.getPath("userData"), "main-probe.qiyebackup");
          const password = "isolated-main-probe-password";
          await mainWindow.webContents.executeJavaScript(`window.siteNest.addTask({ title: '主进程恢复测试', notes: '备份中的原文', reminderOffsets: [] })`);
          const targetId = cachedState.localTasks.find((item) => item.title === "主进程恢复测试").id;
          cachedState.automations.naixi.enabled = true;
          await persistState();
          await dataSafetyService.exportFile(backupFile, password);
          probeStep("exported");
          const server = require("node:http").createServer((_request, response) => {
            response.writeHead(200, { "Content-Type": "text/html" });
            response.end("<title>Restore lifecycle probe</title><input value='unsaved-form'><p id='counter'>0</p><script>setInterval(()=>document.getElementById('counter').textContent=String(Number(document.getElementById('counter').textContent)+1),50)</script>");
          });
          await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
          try {
            const url = `http://127.0.0.1:${server.address().port}/restore`;
            await mainWindow.webContents.executeJavaScript(`openGeneralInput(${JSON.stringify(url)})`);
            probeStep("old-page-opened");
            const oldContents = allRuntimeTabs().find((tab) => tab.view)?.view.webContents;
            if (!oldContents) throw new Error("Restore probe did not create its old webpage");
            await oldContents.session.cookies.set({ url, name: "restore-preserved", value: "fixture-cookie" });
            await mainWindow.webContents.executeJavaScript(`window.siteNest.updateTask({ id: ${JSON.stringify(targetId)}, notes: '恢复前的修改' })`);
            await new Promise((resolve) => setTimeout(resolve, 300));
            const buttons = await mainWindow.webContents.executeJavaScript(`(() => {
              navigateTo('settings', { section: 'data', panel: 'local-data' });
              return ['exportEncryptedBackupButton', 'previewEncryptedBackupButton', 'exportSafeDiagnosticsButton'].map(id => {
                const element = document.getElementById(id); return { id, visible: Boolean(element && element.getBoundingClientRect().width && element.getBoundingClientRect().height) };
              });
            })()`);
            await writeQueue;
            probeStep("settings-mounted");
            const preview = await dataSafetyService.previewFile(backupFile, password);
            probeStep("previewed");
            const oldSession = oldContents.session;
            const restored = await mainWindow.webContents.executeJavaScript(`window.siteNest.restoreEncryptedBackup({ previewId: ${JSON.stringify(preview.previewId)}, password: ${JSON.stringify(password)} })`);
            probeStep("restored");
            const cookies = await oldSession.cookies.get({ name: "restore-preserved" });
            const primary = getRecordSyncStore().readState();
            console.log(JSON.stringify({ dataSafetyMainProbe: { buttons, restored: restored.restored,
              notes: primary.localTasks.find((item) => item.id === targetId)?.notes,
              paused: Object.values(primary.automations).every((config) => config.enabled === false),
              scriptsPaused: primary.userScripts.every((script) => script.enabled === false),
              oldPageDestroyed: oldContents.isDestroyed(), cookiePreserved: cookies.some((cookie) => cookie.value === "fixture-cookie"),
              recoveryExists: Boolean(await fsp.stat(restored.recoveryPath).catch(() => null)), cacheMatchesDatabase: backupStateDigest(cachedState) === backupStateDigest(primary) } }));
          } finally {
            // On a failed assertion/restore the old Chromium page may still hold a
            // keep-alive connection. End fixture sockets so the real error can surface.
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
            probeStep("fixture-server-closed");
          }
        } else if (CAPTURE_ROUTE === "sync-race-probe") {
          if (!process.env.QIYE_TEST_USER_DATA) throw new Error("Sync race probe requires isolated test data");
          await mainWindow.webContents.executeJavaScript("appInitialization");
          await mainWindow.webContents.executeJavaScript(`(async () => {
            await window.siteNest.addTask({ title: '远端并发任务', notes: '初始备注', reminderOffsets: [] });
            await window.siteNest.addTask({ title: '本机并发任务', notes: '初始备注', reminderOffsets: [] });
          })()`);
          const remoteId = cachedState.localTasks.find((item) => item.title === "远端并发任务").id;
          const localId = cachedState.localTasks.find((item) => item.title === "本机并发任务").id;
          const peer = new RecordSyncStore(path.join(app.getPath("userData"), "race-peer.db"), { deviceName: "Race peer" });
          try {
            peer.initialize(structuredClone(cachedState));
            peer.applySnapshot({ ...getRecordSyncStore().createSnapshot(), id: "shared-baseline" });
            const changed = peer.readState();
            changed.localTasks.find((item) => item.id === remoteId).notes = "远端合并内容";
            peer.commitState(changed);
            const batch = new IncrementalSyncEngine({ store: peer })._operationBatch(peer.pendingOperations());
            let releaseManifest;
            let enteredManifest;
            const gate = new Promise((resolve) => { releaseManifest = resolve; });
            const entered = new Promise((resolve) => { enteredManifest = resolve; });
            const drive = {
              status: async () => ({ signedIn: true, email: "isolated-test@example.test", drive: { status: "ready" } }),
              healthCheck: async () => ({ ok: true }), getStartPageToken: async () => "fixture-token",
              listAppDataFiles: async () => [{ id: "remote-batch", name: "qiye-operations-fixture.json" }],
              readAppDataJson: async () => batch,
              writeAppDataJson: async (name) => {
                if (name === "qiye-sync-manifest-v1.json") { enteredManifest(); await gate; }
                return { fileId: name };
              },
            };
            const syncing = runGoogleSyncOperation(() => getIncrementalSyncEngine().sync(drive, { fullScan: true }));
            await entered;
            const cacheBeforeEdit = cachedState.localTasks.find((item) => item.id === remoteId).notes;
            const queuedBackup = path.join(app.getPath("userData"), "queued-restore.qiyebackup");
            await dataSafetyService.exportFile(queuedBackup, "queued-restore-test-password");
            const preview = await dataSafetyService.previewFile(queuedBackup, "queued-restore-test-password");
            let restoreSettled = false;
            const restoring = dataSafetyService.restore(preview.previewId, "queued-restore-test-password")
              .then(() => { restoreSettled = true; return "unexpected-success"; }, (error) => { restoreSettled = true; return error.message; });
            await new Promise((resolve) => setTimeout(resolve, 250));
            const restoreWaitedForSync = !restoreSettled;
            try {
              await mainWindow.webContents.executeJavaScript(`window.siteNest.updateTask({ id: ${JSON.stringify(localId)}, notes: '网络等待期间本机编辑' })`);
            } finally { releaseManifest(); }
            const synced = await syncing;
            const staleRestoreMessage = await restoring;
            await applyIncrementalSyncResult(synced);
            const final = getRecordSyncStore().readState();
            console.log(JSON.stringify({ syncRaceProbe: { cacheBeforeEdit, restoreWaitedForSync, staleRestoreMessage,
              remoteNotes: final.localTasks.find((item) => item.id === remoteId).notes,
              localNotes: final.localTasks.find((item) => item.id === localId).notes,
              returnedLocalNotes: synced.state.localTasks.find((item) => item.id === localId).notes,
              cacheMatchesDatabase: backupStateDigest(cachedState) === backupStateDigest(final) } }));
          } finally { peer.close(); }
        } else if (CAPTURE_ROUTE === "sync-conflict-probe") {
          if (!process.env.QIYE_TEST_USER_DATA) throw new Error("Conflict probe requires isolated test data");
          await mainWindow.webContents.executeJavaScript("appInitialization");
          await mainWindow.webContents.executeJavaScript(`window.siteNest.addTask({ title: '冲突测试日程', notes: '共同版本', workspaceId: 'personal', reminderOffsets: [] })`);
          const target = cachedState.localTasks.find((item) => item.title === "冲突测试日程");
          const peer = new RecordSyncStore(path.join(app.getPath("userData"), "conflict-peer.db"), { deviceName: "另一台测试电脑" });
          try {
            peer.initialize(structuredClone(cachedState));
            const remoteState = structuredClone(cachedState);
            remoteState.localTasks.find((item) => item.id === target.id).notes = "另一设备更新的备注";
            peer.commitState(remoteState);
            target.notes = "本机更新的备注";
            await persistState();
            await applyIncrementalSyncResult(getRecordSyncStore().applyRemoteOperations(peer.pendingOperations()));
            const before = await mainWindow.webContents.executeJavaScript(`(async () => {
              await resolveGoogleConflict('details');
              const modal = document.getElementById('googleConflictReviewModal');
              const diff = modal.querySelector('table').textContent;
              const actions = [...modal.querySelectorAll('.sync-conflict-review-actions button')].map(button => button.textContent);
              [...modal.querySelectorAll('.sync-conflict-review-actions button')].find(button => button.textContent === '保留另一设备').click();
              for (let n = 0; n < 100 && !modal.textContent.includes('没有待处理冲突'); n++) await new Promise(resolve => setTimeout(resolve, 50));
              return { diff, actions, completed: modal.textContent.includes('没有待处理冲突') };
            })()`);
            const result = { ...before, notes: cachedState.localTasks.find((item) => item.id === target.id).notes,
              conflicts: getRecordSyncStore().listConflicts().length,
              pending: getRecordSyncStore().pendingOperations().filter((item) => item.entityId === target.id).length };
            // Leave a readable unresolved example for screenshot review, after testing real resolution IPC.
            const latest = structuredClone(cachedState);
            peer.applyRemoteOperations(getRecordSyncStore().pendingOperations());
            latest.localTasks.find((item) => item.id === target.id).notes = "另一电脑：明天下午两点会面，携带项目资料。";
            peer.commitState(latest);
            cachedState.localTasks.find((item) => item.id === target.id).notes = "本机：改为明天上午十点，先确认客户时间。";
            await persistState();
            await applyIncrementalSyncResult(getRecordSyncStore().applyRemoteOperations(peer.pendingOperations()));
            await mainWindow.webContents.executeJavaScript("resolveGoogleConflict('details')");
            await new Promise((resolve) => setTimeout(resolve, 250));
            console.log(JSON.stringify({ syncConflictProbe: result }));
          } finally { peer.close(); }
        } else if (CAPTURE_ROUTE === "state-probe") {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const state = await window.siteNest.getState();
            return {
              version: state.version,
              activeWorkspaceId: state.activeWorkspaceId,
              workspaces: state.workspaces.map((item) => item.id),
              sites: state.sites.length,
              bookmarks: state.bookmarks.length
            };
          })()`);
          console.log(JSON.stringify({ stateProbe: result }));
        } else if (CAPTURE_ROUTE === "task-probe") {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const added = await window.siteNest.addTask({
              title: 'IPC 本地任务',
              workspaceId: 'work',
              priority: 'high',
              dueAt: '2030-08-30T04:00:00.000Z',
              reminderOffsets: [10]
            });
            const first = added.tasks.find((item) => item.title === 'IPC 本地任务');
            const disposable = await window.siteNest.addTask({ title: '待删除任务', workspaceId: 'personal' });
            const deletedId = disposable.tasks.find((item) => item.title === '待删除任务').id;
            await window.siteNest.deleteTask(deletedId);
            const updated = await window.siteNest.updateTask({ id: first.id, title: 'IPC 本地任务已更新', status: 'doing' });
            const reminder = updated.reminders.find((item) => item.taskId === first.id);
            const snoozed = await window.siteNest.snoozeTaskReminder(reminder.id, 5);
            const settings = await window.siteNest.updateTaskSettings({
              remindersEnabled: true,
              doNotDisturb: { enabled: true, start: '22:30', end: '07:30' }
            });
            await loadTasks();
            navigateTo('plan');
            return {
              taskCount: settings.tasks.length,
              title: settings.tasks[0].title,
              status: settings.tasks[0].status,
              reminderState: snoozed.state,
              dnd: settings.settings.doNotDisturb,
              route: currentRoute
            };
          })()`);
          console.log(JSON.stringify({ taskProbe: result }));
          await new Promise((resolve) => setTimeout(resolve, 500));
        } else if (CAPTURE_ROUTE === "workspace-persist") {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const changed = await window.siteNest.setActiveWorkspace('work');
            appState = changed.state;
            renderAll();
            navigateTo('home');
            return {
              activeWorkspaceId: appState.activeWorkspaceId,
              workspaces: appState.workspaces.map((item) => item.id)
            };
          })()`);
          console.log(JSON.stringify({ workspacePersist: result }));
          await new Promise((resolve) => setTimeout(resolve, 500));
        } else if (CAPTURE_ROUTE === "workspace-research") {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const changed = await window.siteNest.setActiveWorkspace('research');
            appState = changed.state;
            renderAll();
            navigateTo('home');
            return { activeWorkspaceId: appState.activeWorkspaceId };
          })()`);
          console.log(JSON.stringify({ workspaceResearch: result }));
          await new Promise((resolve) => setTimeout(resolve, 500));
        } else if (CAPTURE_ROUTE === "sites-crud") {
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const before = appState.sites.length;
            const added = await window.siteNest.addSite({
              name: '测试站点',
              url: 'https://example.com/',
              description: '仅用于自动化回归测试',
              color: '#9b6bdc'
            });
            const updated = await window.siteNest.updateSite({
              id: added.site.id,
              name: '测试站点已更新',
              url: 'https://example.com/docs',
              description: '更新成功',
              color: '#3e7e91'
            });
            const pinned = await window.siteNest.toggleSitePin(updated.site.id);
            await window.siteNest.reorderSite({ id: updated.site.id, direction: -1 });
            const deleted = await window.siteNest.deleteSite(updated.site.id);
            appState = deleted.state;
            renderAll();
            navigateTo('sites');
            return {
              before,
              added: added.state.sites.length,
              updatedName: updated.site.name,
              pinnedAfterToggle: pinned.site.pinned,
              afterDelete: deleted.state.sites.length
            };
          })()`);
          console.log(JSON.stringify({ sitesCrud: result }));
          await new Promise((resolve) => setTimeout(resolve, 500));
        } else if (CAPTURE_ROUTE === "assistant-generic") {
          const added = await mainWindow.webContents.executeJavaScript(`(async () => {
            const result = await window.siteNest.addSite({
              name: '助手回归页',
              url: 'https://example.com/',
              workspaceId: 'personal',
              siteKind: 'normal',
              openMode: 'internal',
              pinned: false
            });
            appState = result.state;
            await showSite(result.site);
            return result.site.id;
          })()`);
          await new Promise((resolve) => setTimeout(resolve, 1800));
          const result = await mainWindow.webContents.executeJavaScript(`(async () => {
            const panel = await window.siteNest.getPageActions();
            const generic = panel.assistants.find((item) => item.id === 'generic-page-actions');
            const execution = await window.siteNest.executePageAction(
              'generic-page-actions',
              'save-current-page'
            );
            return {
              siteId: ${JSON.stringify(added)},
              genericMatched: Boolean(generic),
              actionStatus: execution.status,
              logPersisted: execution.logPersisted
            };
          })()`);
          console.log(JSON.stringify({ assistantGeneric: result }));
          await mainWindow.webContents.executeJavaScript(
            "setPageActionPanelOpen(true)",
          );
          await new Promise((resolve) => setTimeout(resolve, 400));
        } else if (CAPTURE_ROUTE === "automations") {
          await mainWindow.webContents.executeJavaScript(
            "navigateTo('automations')",
          );
          await new Promise((resolve) => setTimeout(resolve, 700));
        } else if (CAPTURE_ROUTE === "userscript-review-ui") {
          const reviewSource = `// ==UserScript==
// @name 安装审查示例
// @namespace local.qiye.visual
// @version 1.2.0
// @description 仅用于验证安装前的域名、权限与代码摘要界面。
// @author 栖页测试
// @match https://docs.example.com/*
// @run-at document-end
// @grant GM_addStyle
// @grant GM_getValue
// ==/UserScript==
GM_addStyle('article { line-height: 1.7; }');`;
          await mainWindow.webContents.executeJavaScript(`(async () => {
            navigateTo('automations:scripts');
            const review = await window.siteNest.reviewPastedUserScript(${JSON.stringify(reviewSource)});
            renderUserScriptReview(review);
          })()`);
          await new Promise((resolve) => setTimeout(resolve, 600));
        } else if (CAPTURE_ROUTE.startsWith("automations-")) {
          const tab = CAPTURE_ROUTE.slice("automations-".length);
          if (!["scripts", "extensions", "assistants", "schedules", "workflows", "logs", "extension"].includes(tab)) {
            throw new Error(`Unknown automation capture tab: ${tab}`);
          }
          await mainWindow.webContents.executeJavaScript(
            `navigateTo(${JSON.stringify(`automations:${tab}`)})`,
          );
          await new Promise((resolve) => setTimeout(resolve, 900));
        } else if (CAPTURE_ROUTE === "legacy-automation-route") {
          const result = await mainWindow.webContents.executeJavaScript(`(() => {
            navigateTo('signin');
            return { route: currentRoute, tab: currentAutomationTab };
          })()`);
          console.log(JSON.stringify({ legacyAutomationRoute: result }));
          await new Promise((resolve) => setTimeout(resolve, 500));
        } else if (CAPTURE_ROUTE === "automation-run") {
          if (TEST_USER_DATA && EXTENSION_PROBE_PATH) {
            const targetSession = await waitForPersistentSiteSession();
            await getBrowserExtensionManager().importDirectory(DEFAULT_BROWSER_PROFILE_ID, EXTENSION_PROBE_PATH);
            console.log(JSON.stringify({ naixiProbe: "extension-loaded" }));
            if (process.env.QIYE_NAIXI_FIXTURE === "true") {
              console.log(JSON.stringify({ naixiProbe: "fixture-enabled" }));
              // Prove the adapter does not return to the failing main-process path.
              targetSession.fetch = () => { throw new Error("Main session.fetch must not submit Naixi check-in"); };
              let signed = false;
              targetSession.protocol.handle("https", (request) => {
                const url = new URL(request.url);
                if (url.hostname !== "forum.naixi.net") return new Response("", { status: 404 });
                console.log(JSON.stringify({ naixiProbe: url.pathname === "/plugin.php" ? "fixture-submit" : "fixture-page" }));
                if (url.pathname === "/plugin.php") {
                  // Cookie transport is tested against an actual loopback HTTP server;
                  // this custom-protocol fixture verifies the runner's state flow.
                  if (request.method !== "GET" || url.searchParams.get("id") !== "k_misign:sign" || url.searchParams.get("operation") !== "qiandao" || url.searchParams.get("formhash") !== "fixture1" || request.headers.get("x-requested-with") !== "XMLHttpRequest") {
                    return new Response("Fixture request identity mismatch", { status: 403 });
                  }
                  signed = true;
                  return new Response("签到成功");
                }
                const body = signed ? '<div class="btnvisted">您今天已经签到</div>'
                  : '<p>您今天还没有签到</p><a id="JD_sign" href="/plugin.php?id=k_misign:sign&operation=qiandao&formhash=fixture1">签到</a>';
                return new Response(`<!doctype html><meta charset="utf-8">${body}<script>window.fetch = () => { throw new Error('Page fetch was replaced'); };</script>`, { headers: { "content-type": "text/html; charset=utf-8" } });
              });
            }
            app.on("browser-window-created", (_event, win) => {
              console.log(JSON.stringify({ naixiProbe: "window-created", sameSession: win.webContents.session === targetSession }));
              win.webContents.on("did-finish-load", () => console.log(JSON.stringify({ naixiProbe: "page-loaded" })));
              win.webContents.on("destroyed", () => console.log(JSON.stringify({ naixiProbe: "contents-destroyed" })));
              win.on("closed", () => console.log(JSON.stringify({ naixiProbe: "window-closed" })));
            });
            if (!targetSession) throw new Error("Missing isolated session");
          }
          await mainWindow.webContents.executeJavaScript(
            "navigateTo('automations')",
          );
          const result = await mainWindow.webContents.executeJavaScript(
            "window.siteNest.runNaixiCheckin()",
          );
          console.log(
            JSON.stringify({
              automationStatus: result?.status,
              automationMessage: result?.message,
            }),
          );
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
        if (CAPTURE_ROUTE !== "companion-discoverability") {
          const image = await mainWindow.webContents.capturePage();
          await fsp.mkdir(path.dirname(path.resolve(CAPTURE_PATH)), { recursive: true });
          await fsp.writeFile(path.resolve(CAPTURE_PATH), image.toPNG());
          if (["site", "nodeseek-login", "nodeseek-reset", "nodeseek-refresh-probe", "nodeseek-forbidden-probe"].includes(CAPTURE_ROUTE) && siteView) {
            const siteCapture = await siteView.webContents.capturePage();
            const parsed = path.parse(path.resolve(CAPTURE_PATH));
            await fsp.writeFile(
              path.join(parsed.dir, `${parsed.name}-site${parsed.ext || ".png"}`),
              siteCapture.toPNG(),
            );
            console.log(
              JSON.stringify({
                title: siteView.webContents.getTitle(),
                url: siteView.webContents.getURL(),
                loading: siteView.webContents.isLoading(),
              }),
            );
          }
        }
      } catch (error) {
        console.error(`Capture route failed (${CAPTURE_ROUTE || "default"}):`, error?.stack || error?.message || error);
        process.exitCode = 1;
      } finally {
        app.exit(process.exitCode || 0);
      }
    }, 1800);
  });
  mainWindow.loadFile(path.join(PROJECT_ROOT, "renderer", "index.html"));
}

const allowTestConcurrentInstance = Boolean(TEST_USER_DATA)
  && process.env.QIYE_ALLOW_TEST_CONCURRENT_INSTANCE === "true";
const hasSingleInstanceLock = allowTestConcurrentInstance || app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    traceCheckin("process-start");
    app.setAppUserModelId(APP_ID);
    if (process.platform === "win32") {
      app.on("browser-window-created", (_event, window) => {
        window.setIcon(APP_ICON);
        window.setAppDetails({
          appId: APP_ID,
          appIconPath: APP_ICON,
          appIconIndex: 0,
          relaunchCommand: app.isPackaged ? `"${process.execPath}"` : `"${process.execPath}" "${PROJECT_ROOT}"`,
          relaunchDisplayName: "栖页",
        });
      });
    }
    ElectronChromeExtensions.handleCRXProtocol(session.defaultSession);
    protocol.handle("qiye-media", request => localMediaResponse(request, id => getMediaLibraryStore().getItem(id)));
    registerIpc();
    createMainWindow();
    quickTools.start();
    void bookmarkSyncController.start().catch(() => {});
    void getState().then((state) => {
      getMailCodeService().start();
      startIncrementalGoogleSyncSchedule();
      const lifecycle = getWebViewLifecycleManager();
      return lifecycle.updateSettings(state.uiSettings?.browserMemory);
    }).catch((error) => {
      console.error("Unable to initialize web view lifecycle:", error?.message || error);
    });
    void initializeTaskRuntime().catch((error) => {
      console.error("Unable to initialize local task reminders:", error?.message || error);
    });
    void initializeUsageRuntime().catch((error) => {
      console.error("Unable to initialize local usage tracking:", error?.message || error);
    });
    void initializeCompanionRuntime().catch((error) => {
      console.error("Unable to initialize companion runtime:", error?.message || error);
    });
    void initializeWeatherService().catch((error) => {
      console.error("Unable to initialize weather service:", error?.message || error);
    });
    void scheduleCheckinAutomations().catch((error) => {
      console.error("Unable to schedule automation:", error?.message || error);
    });
  });
}

function detachedStateForTab(tab) {
  return {
    ...tab.browserState,
    customerReturn: customerReturnService.snapshot(tab),
    tabId: tab.tabId,
    workspaceId: tab.workspaceId,
    detached: Boolean(tab.detached),
    webContentsId:
      tab.view && !tab.view.webContents.isDestroyed()
        ? tab.view.webContents.id
        : null,
  };
}

function sendDetachedTabState(tab) {
  const shellContents = tab?.detachedWindow?.webContents;
  if (!shellContents || shellContents.isDestroyed()) return;
  shellContents.send("detached:state", detachedStateForTab(tab));
}

function emitWorkspaceBrowserState(workspace) {
  if (!workspace) return emptyBrowserState(activeBrowserWorkspaceId);
  workspace.browserState = browserStateForWorkspace(workspace);
  if (workspace.workspaceId === activeBrowserWorkspaceId) {
    syncActiveBrowserAliases(activeBrowserContext(workspace));
    mainWindow?.webContents.send("browser:state", workspace.browserState);
  }
  return workspace.browserState;
}

function persistWorkspaceBrowserWorkspace(workspace) {
  if (!workspace || !cachedState) return;
  const firstTab = workspace.tabs.values().next().value;
  if (firstTab) {
    persistWorkspaceBrowserContext(firstTab);
    return;
  }
  const result = setWorkspaceBrowserTabsInState(
    cachedState,
    workspace.workspaceId,
    { tabs: [], activeTabId: null },
    { defaultSites: DEFAULT_SITES },
  );
  cachedState = result.state;
  void persistState().catch((error) => {
    console.error("Unable to persist empty workspace tabs:", error?.message || error);
  });
}

app.on("web-contents-created", (_event, contents) => {
  contents.on("render-process-gone", (_gone, details) => {
    const source = contents === mainWindow?.webContents ? "shell"
      : contents === automationWindow?.webContents || contents === nodeSeekCheckinWindow?.webContents ? "automation" : "browser";
    void getRuntimeDiagnostics().record({ type: "renderer-gone", source, processType: "Renderer", reason: details.reason, exitCode: details.exitCode });
  });
});
app.on("child-process-gone", (_event, details) => {
  void getRuntimeDiagnostics().record({ type: "child-process-gone", processType: details.type, reason: details.reason, exitCode: details.exitCode });
});

app.on("activate", () => {
  if (!mainWindow) createMainWindow();
  else {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("will-quit", () => { quickTools?.dispose(); mailCodeService?.dispose(); customerSecretClipboard.clear(); userScriptDraftStore?.close(); void bookmarkSyncController?.close(); traceCheckin("will-quit"); });

app.on("before-quit", (event) => {
  traceCheckin("before-quit");
  if (!quitDraftsApproved) {
    event.preventDefault();
    if (quitPreparation) return;
    quitPreparation = Promise.resolve().then(async () => {
      const pendingUploadCount = recordSyncStore?.runtimeSummary().pendingUploadCount || 0;
      if (!quitSyncAttempted && pendingUploadCount > 0 && net.isOnline()) {
        quitSyncAttempted = true;
        try {
          await Promise.race([
            runAutomaticIncrementalSync(),
            new Promise((resolve) => setTimeout(resolve, 1_500)),
          ]);
        } catch { /* Final cloud sync is best effort; local drafts still gate exit. */ }
      }
      if (englishWindowController && !await englishWindowController.flushAll()) {
        isQuitting = false;
        quitSyncAttempted = false;
        return;
      }
      if (!await mediaDraftShutdownGuard.flush(mainWindow)) {
        isQuitting = false;
        quitSyncAttempted = false;
        return;
      }
      quitDraftsApproved = true;
      // Closing approved practice windows avoids a second asynchronous close guard
      // cancelling Electron's final quit pass.
      if (englishWindowController && !await englishWindowController.closeAll()) {
        quitDraftsApproved = false; isQuitting = false; quitSyncAttempted = false;
        return;
      }
      app.quit();
    }).catch(() => {
      isQuitting = false;
      quitSyncAttempted = false;
    }).finally(() => { quitPreparation = undefined; });
    return;
  }
  isQuitting = true;
  if (incrementalSyncDebounceTimer) clearTimeout(incrementalSyncDebounceTimer);
  incrementalSyncDebounceTimer = undefined;
  if (incrementalSyncTimer) clearInterval(incrementalSyncTimer);
  incrementalSyncTimer = undefined;
  zohoDashboardAbortController?.abort();
  taskReminderScheduler?.stop();
  if (usageTrackerTimer) clearInterval(usageTrackerTimer);
  usageTrackerTimer = undefined;
  usageTracker?.setForeground(false);
  void usageTracker?.flush().catch(() => undefined);
  if (userScriptMetricsFlushTimer) clearTimeout(userScriptMetricsFlushTimer);
  userScriptMetricsFlushTimer = undefined;
  if (userScriptMetricsDirty) {
    userScriptMetricsDirty = false;
    void persistState().catch(() => undefined);
  }
  desktopNotificationService?.closeAll();
  companionRuntimeService?.stop();
  weatherService?.stop();
  conversationService?.cancelAll();
  englishReviewService?.cancelAll();
  companionAIService?.cancelAll();
  mediaLibraryService?.stop();
  downloadManager?.dispose();
  if (companionWidgetAlertTimer) clearTimeout(companionWidgetAlertTimer);
  companionWidgetAlertTimer = undefined;
  companionWidgetAlertMessage = "";
  trayService?.destroy();
  webViewLifecycleManager?.stop();
  if (lifecycleEnforcementTimer) clearTimeout(lifecycleEnforcementTimer);
  lifecycleEnforcementTimer = undefined;
  pageResourceService?.stopNetworkDetection("app-quit");
  checkinScheduler?.stop();
  if (nodeSeekCheckinWindow && !nodeSeekCheckinWindow.isDestroyed()) nodeSeekCheckinWindow.destroy();
  if (automationWindow && !automationWindow.isDestroyed()) {
    automationWindow.destroy();
  }
});
