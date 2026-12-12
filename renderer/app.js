const ICONS = {
  'nav-english': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v15M12 5C9 3 5 3 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Z"/><path d="M6 8h3M6 12h3M15 8h3M15 12h3"/></svg>',
  // Sidebar icons: Lucide 1.48.0, ISC. Sources and license: assets/third-party/lucide-icons.md.
  'nav-overview': '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>',
  'nav-sites': '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>',
  'nav-calendar': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M8 13h.01"/><path d="M12 13h.01"/><path d="M16 13h.01"/><path d="M8 17h.01"/><path d="M12 17h.01"/><path d="M16 17h.01"/></svg>',
  'nav-chat': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/><path d="M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1"/></svg>',
  'nav-history': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>',
  'nav-downloads': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/><path d="M12 10v6"/><path d="m15 13-3 3-3-3"/></svg>',
  'nav-automation': '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="8" height="8" x="3" y="3" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect width="8" height="8" x="13" y="13" rx="2"/></svg>',
  'nav-settings': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 17H5"/><path d="M19 7h-9"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/></svg>',
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.7 12 3.8l8.5 6.9v8.1a1.7 1.7 0 0 1-1.7 1.7H5.2a1.7 1.7 0 0 1-1.7-1.7z"/><path d="M9 20.5v-6h6v6"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.4c0-1 .8-1.8 1.8-1.8h7.4c1 0 1.8.8 1.8 1.8v16.2L12 17l-5.5 3.6z"/></svg>',
  spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 1.5 5.2L18 10l-4.5 2.8L12 18l-1.5-5.2L6 10l4.5-2.8z"/><path d="m19 15 .7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
  chrome: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.2"/><path d="M4.2 8h10.6M9.5 20.4l5.3-9.2M19.8 8l-5.1 8.8"/></svg>',
  'chevron-right': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
  'chevron-down': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/></svg>',
  compass: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.1 4.9-4.9 2.1 2.1-4.9z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 19 6v5.1c0 4.6-2.9 8.6-7 10.1-4.1-1.5-7-5.5-7-10.1V6z"/><path d="m8.8 12 2 2 4.4-4.5"/></svg>',
  'arrow-right': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M14 7l5 5-5 5"/></svg>',
  'arrow-left': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M10 7l-5 5 5 5"/></svg>',
  download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.7" cy="10.7" r="6.7"/><path d="m16 16 4.2 4.2"/></svg>',
  folder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5h7l2 2h9v9.2c0 1-.8 1.8-1.8 1.8H4.8c-1 0-1.8-.8-1.8-1.8z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 10.5v6M12 7.5h.01"/></svg>',
  database: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6M4 11.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/></svg>',
  cookie: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 12.3A4.6 4.6 0 0 1 15 6.4a4.3 4.3 0 0 1-3.8-3.6A9.2 9.2 0 1 0 21 12z"/><circle cx="8.5" cy="10" r="1"/><circle cx="11.5" cy="16" r="1"/><circle cx="6.8" cy="15.2" r=".7"/></svg>',
  route: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18h2.2a3 3 0 0 0 3-3v-6a3 3 0 0 1 3-3h-.6"/></svg>',
  workflow: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="6" height="5" rx="1.2"/><rect x="15" y="15" width="6" height="5" rx="1.2"/><path d="M9 6.5h3a3 3 0 0 1 3 3V15M12 12l3 3 3-3"/></svg>',
  external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5h6v6M19 5l-8 8"/><path d="M11 7H5.5A1.5 1.5 0 0 0 4 8.5v10A1.5 1.5 0 0 0 5.5 20h10a1.5 1.5 0 0 0 1.5-1.5V13"/></svg>',
  reload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 8.3A7.5 7.5 0 0 1 19 12M5 12a7.5 7.5 0 0 0 12.9 3.7"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7"/></svg>',
  alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 4.2 2.6 18a2 2 0 0 0 1.8 3h15.2a2 2 0 0 0 1.8-3L13.7 4.2a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></svg>',
  globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 6 0 .8 5 2.7 2.7v1.8H5.5v-1.8L8.2 9zM12 13.5V21"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 4.2-1 10.6-10.6a2 2 0 0 0-2.8-2.8L5.4 16.2z"/><path d="m14.8 6.8 2.8 2.8"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/></svg>',
  'arrow-up': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 6-6 6 6"/></svg>',
  'arrow-down': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 10 6 6 6-6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.4 14.6 5.2-5.2"/><path d="M7.8 17.8 5.5 20a3.5 3.5 0 0 1-5-5l3.3-3.3a3.5 3.5 0 0 1 4.9 0"/><path d="m16.2 6.2 2.3-2.2a3.5 3.5 0 1 1 5 5l-3.3 3.3a3.5 3.5 0 0 1-4.9 0"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 18.5h10.4a4.1 4.1 0 0 0 .5-8.2A6.4 6.4 0 0 0 5.8 9a4.8 4.8 0 0 0 1.4 9.5Z"/></svg>',
  language: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/><path d="m15.5 16.5 2 2 3.5-4"/></svg>',
  volume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 10 5 5M22 10l-5 5"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2.8v4.4M17 2.8v4.4M3 9h18M7 13h.01M12 13h.01M17 13h.01M7 17h.01M12 17h.01"/></svg>',
  code: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5M14 4l-4 16"/></svg>',
  tag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5.5v5.2L13 20.2a1.8 1.8 0 0 0 2.5 0l4.7-4.7a1.8 1.8 0 0 0 0-2.5L10.7 3.5H5.5a2 2 0 0 0-2 2Z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>',
};

const FALLBACK_WORKSPACES = [
  { id: "personal", name: "个人", type: "personal", icon: "home", sortOrder: 0, isSystem: true },
  { id: "work", name: "工作", type: "work", icon: "grid", sortOrder: 1, isSystem: true },
  { id: "research", name: "研究", type: "research", icon: "search", sortOrder: 2, isSystem: true },
];

function iconMarkup(name) {
  const raw = ICONS[name] || ICONS.globe;
  return raw.replace(
    "<svg ",
    '<svg fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ',
  );
}

function mountIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((element) => {
    const name = element.dataset.icon;
    if (name && !element.dataset.iconMounted) {
      element.innerHTML = iconMarkup(name);
      element.dataset.iconMounted = "true";
    }
  });
}

const dom = {
  brandVersion: document.getElementById("brandVersion"),
  appShell: document.querySelector(".app-shell"),
  appWorkspace: document.getElementById("appWorkspace"),
  appSidebar: document.getElementById("appSidebar"),
  sidebarToggle: document.getElementById("sidebarToggle"),
  sidebarToggleLabel: document.getElementById("sidebarToggleLabel"),
  homePage: document.getElementById("homePage"),
  workHomePage: document.getElementById("workHomePage"),
  researchHomePage: document.getElementById("researchHomePage"),
  workspaceBrowserEmptyPage: document.getElementById("workspaceBrowserEmptyPage"),
  browserEmptyWorkspaceName: document.getElementById("browserEmptyWorkspaceName"),
  browserEmptyOpenSites: document.getElementById("browserEmptyOpenSites"),
  browserEmptyAddSite: document.getElementById("browserEmptyAddSite"),
  browserEmptySearchForm: document.getElementById("browserEmptySearchForm"),
  browserEmptySearchInput: document.getElementById("browserEmptySearchInput"),
  browserEmptyEngineIcon: document.getElementById("browserEmptyEngineIcon"),
  browserEmptyRecent: document.getElementById("browserEmptyRecent"),
  workspaceSwitcher: document.getElementById("workspaceSwitcher"),
  activeWorkspaceName: document.getElementById("activeWorkspaceName"),
  currentSessionList: document.getElementById("currentSessionList"),
  currentSessionCount: document.getElementById("currentSessionCount"),
  sessionScopeToggle: document.getElementById("sessionScopeToggle"),
  quickSiteGrid: document.getElementById("quickSiteGrid"),
  sidebarSiteCount: document.getElementById("sidebarSiteCount"),
  sidebarToolsToggle: document.getElementById("sidebarToolsToggle"),
  sidebarToolsList: document.getElementById("sidebarToolsList"),
  sidebarPinnedTools: document.getElementById("sidebarPinnedTools"),
  sidebarToolsStatus: document.getElementById("sidebarToolsStatus"),
  siteRecentSection: document.getElementById("siteRecentSection"),
  siteRecentPages: document.getElementById("siteRecentPages"),
  siteTodayTasks: document.getElementById("siteTodayTasks"),
  siteSearch: document.getElementById("siteSearch"),
  siteFilter: document.getElementById("siteFilter"),
  siteWorkspaceFilter: document.getElementById("siteWorkspaceFilter"),
  siteLibraryTotal: document.getElementById("siteLibraryTotal"),
  siteLibraryGrid: document.getElementById("siteLibraryGrid"),
  workHomeGreeting: document.getElementById("workHomeGreeting"),
  workGlobalSearch: document.getElementById("workGlobalSearch"),
  workSearchResults: document.getElementById("workSearchResults"),
  workAppTotal: document.getElementById("workAppTotal"),
  workAppGrid: document.getElementById("workAppGrid"),
  workRecentList: document.getElementById("workRecentList"),
  workRefreshTickets: document.getElementById("workRefreshTickets"),
  workConnectorSettings: document.getElementById("workConnectorSettings"),
  zohoStatusBar: document.getElementById("zohoStatusBar"),
  zohoStatusTitle: document.getElementById("zohoStatusTitle"),
  zohoStatusDetail: document.getElementById("zohoStatusDetail"),
  zohoLastSync: document.getElementById("zohoLastSync"),
  metricNeedsReply: document.getElementById("metricNeedsReply"),
  metricAddedToday: document.getElementById("metricAddedToday"),
  metricWaiting24h: document.getElementById("metricWaiting24h"),
  metricSlaDueSoon: document.getElementById("metricSlaDueSoon"),
  metricSlaOverdue: document.getElementById("metricSlaOverdue"),
  metricSlaHint: document.getElementById("metricSlaHint"),
  priorityTicketList: document.getElementById("priorityTicketList"),
  recentTicketList: document.getElementById("recentTicketList"),
  dueSoonTicketList: document.getElementById("dueSoonTicketList"),
  researchSiteGrid: document.getElementById("researchSiteGrid"),
  globalSearchTrigger: document.getElementById("globalSearchTrigger"),
  globalCompanionTrigger: document.getElementById("globalCompanionTrigger"),
  globalSearchPalette: document.getElementById("globalSearchPalette"),
  globalSearchInput: document.getElementById("globalSearchInput"),
  globalSearchEngine: document.getElementById("globalSearchEngine"),
  globalSearchResults: document.getElementById("globalSearchResults"),
  closeGlobalSearch: document.getElementById("closeGlobalSearch"),
  googleSyncArea: document.getElementById("googleSyncArea"),
  googleSyncCard: document.getElementById("googleSyncCard"),
  googleSyncCardTitle: document.getElementById("googleSyncCardTitle"),
  googleSyncCardSubtitle: document.getElementById("googleSyncCardSubtitle"),
  googleSyncStateDot: document.getElementById("googleSyncStateDot"),
  googleSyncPopover: document.getElementById("googleSyncPopover"),
  closeGoogleSyncPopover: document.getElementById("closeGoogleSyncPopover"),
  googleSyncAccount: document.getElementById("googleSyncAccount"),
  googleIdentityStatus: document.getElementById("googleIdentityStatus"),
  googleDriveStatus: document.getElementById("googleDriveStatus"),
  googleSyncLastSync: document.getElementById("googleSyncLastSync"),
  googleSyncErrorTitle: document.getElementById("googleSyncErrorTitle"),
  googleSyncError: document.getElementById("googleSyncError"),
  googleSignInButton: document.getElementById("googleSignInButton"),
  googleSignInButtonLabel: document.getElementById("googleSignInButtonLabel"),
  googleSyncNowButton: document.getElementById("googleSyncNowButton"),
  googleRestoreButton: document.getElementById("googleRestoreButton"),
  googleTestConnectionButton: document.getElementById("googleTestConnectionButton"),
  googleSignOutButton: document.getElementById("googleSignOutButton"),
  googleSyncConflict: document.getElementById("googleSyncConflict"),
  googleSyncModuleSettings: document.getElementById("googleSyncModuleSettings"),
  bookmarkFeatureCopy: document.getElementById("bookmarkFeatureCopy"),
  bookmarkSearch: document.getElementById("bookmarkSearch"),
  bookmarkFolder: document.getElementById("bookmarkFolder"),
  bookmarkTotal: document.getElementById("bookmarkTotal"),
  bookmarkList: document.getElementById("bookmarkList"),
  loadMoreBookmarks: document.getElementById("loadMoreBookmarks"),
  chromeBookmarksSettingsSection: document.getElementById("chromeBookmarksSettingsSection"),
  chromeBookmarkStatus: document.getElementById("chromeBookmarkStatus"),
  chromeBookmarkProfile: document.getElementById("chromeBookmarkProfile"),
  chromeBookmarkCount: document.getElementById("chromeBookmarkCount"),
  chromeBookmarkUpdatedAt: document.getElementById("chromeBookmarkUpdatedAt"),
  chromeBookmarkError: document.getElementById("chromeBookmarkError"),
  clearImportedBookmarks: document.getElementById("clearImportedBookmarks"),
  browserPage: document.getElementById("browserPage"),
  browserTabBar: document.getElementById("browserTabBar"),
  browserTabList: document.getElementById("browserTabList"),
  newBrowserTabButton: document.getElementById("newBrowserTabButton"),
  dataStatusButton: document.getElementById("dataStatusButton"),
  webviewFrame: document.getElementById("webviewFrame"),
  webviewPlaceholder: document.getElementById("webviewPlaceholder"),
  webviewPlaceholderSpinner: document.getElementById("webviewPlaceholderSpinner"),
  webviewPlaceholderIcon: document.getElementById("webviewPlaceholderIcon"),
  webviewPlaceholderTitle: document.getElementById("webviewPlaceholderTitle"),
  webviewPlaceholderDetail: document.getElementById("webviewPlaceholderDetail"),
  browserSiteLogo: document.getElementById("browserSiteLogo"),
  browserSiteName: document.getElementById("browserSiteName"),
  browserSiteStatus: document.getElementById("browserSiteStatus"),
  browserSiteNotice: document.getElementById("browserSiteNotice"),
  siteLoginButton: document.getElementById("siteLoginButton"),
  repairNetworkButton: document.getElementById("repairNetworkButton"),
  resetNodeSeekSession: document.getElementById("resetNodeSeekSession"),
  repairSapSession: document.getElementById("repairSapSession"),
  browserBack: document.getElementById("browserBack"),
  browserForward: document.getElementById("browserForward"),
  browserReload: document.getElementById("browserReload"),
  browserSecurityNote: document.getElementById("browserSecurityNote"),
  browserSecurityLabel: document.getElementById("browserSecurityLabel"),
  browserExtensionActions: document.getElementById("browserExtensionActions"),
  translatePageButton: document.getElementById("translatePageButton"),
  addressField: document.getElementById("addressField"),
  addressInput: document.getElementById("addressInput"),
  zoomLabel: document.getElementById("zoomReset"),
  addSiteModal: document.getElementById("addSiteModal"),
  importModal: document.getElementById("importModal"),
  addSiteForm: document.getElementById("addSiteForm"),
  siteModalKicker: document.getElementById("siteModalKicker"),
  addSiteTitle: document.getElementById("addSiteTitle"),
  siteFormSubmitButton: document.getElementById("siteFormSubmitButton"),
  siteFormSubmitText: document.getElementById("siteFormSubmitText"),
  siteDescriptionInput: document.getElementById("siteDescriptionInput"),
  siteWorkspaceInput: document.getElementById("siteWorkspaceInput"),
  siteKindInput: document.getElementById("siteKindInput"),
  siteOpenModeInput: document.getElementById("siteOpenModeInput"),
  sitePinnedInput: document.getElementById("sitePinnedInput"),
  siteTagIds: document.getElementById("siteTagIds"),
  siteAssistantOptions: document.getElementById("siteAssistantOptions"),
  chromeProfileList: document.getElementById("chromeProfileList"),
  confirmImportButton: document.getElementById("confirmImportButton"),
  importProfileHint: document.getElementById("importProfileHint"),
  pageImportButton: document.getElementById("pageImportButton"),
  settingsImportButton: document.getElementById("settingsImportButton"),
  dataPathDisplay: document.getElementById("dataPathDisplay"),
  openDataFolderButton: document.getElementById("openDataFolderButton"),
  settingsNavigation: document.getElementById("settingsNavigation"),
  settingsSectionSelect: document.getElementById("settingsSectionSelect"),
  settingsPanelHost: document.getElementById("settingsPanelHost"),
  settingsSectionKicker: document.getElementById("settingsSectionKicker"),
  settingsSectionTitle: document.getElementById("settingsSectionTitle"),
  settingsSectionDescription: document.getElementById("settingsSectionDescription"),
  settingsSearchInput: document.getElementById("settingsSearchInput"),
  settingsSearchResults: document.getElementById("settingsSearchResults"),
  shortcutSearchInput: document.getElementById("shortcutSearchInput"),
  shortcutCategoryFilter: document.getElementById("shortcutCategoryFilter"),
  shortcutModifiedOnly: document.getElementById("shortcutModifiedOnly"),
  shortcutPlatformStatus: document.getElementById("shortcutPlatformStatus"),
  shortcutSummary: document.getElementById("shortcutSummary"),
  shortcutGroupList: document.getElementById("shortcutGroupList"),
  checkShortcutConflicts: document.getElementById("checkShortcutConflicts"),
  resetShortcutCategory: document.getElementById("resetShortcutCategory"),
  resetAllShortcuts: document.getElementById("resetAllShortcuts"),
  contentTagsSettingsCard: document.getElementById("contentTagsSettingsCard"),
  contentTagTotal: document.getElementById("contentTagTotal"),
  contentTagsStatus: document.getElementById("contentTagsStatus"),
  contentTagGroupList: document.getElementById("contentTagGroupList"),
  uiActionAuditStatus: document.getElementById("uiActionAuditStatus"),
  uiActionAuditMetrics: document.getElementById("uiActionAuditMetrics"),
  uiActionAuditScope: document.getElementById("uiActionAuditScope"),
  uiActionAuditFindings: document.getElementById("uiActionAuditFindings"),
  refreshUIActionAudit: document.getElementById("refreshUIActionAudit"),
  addContentTagButton: document.getElementById("addContentTagButton"),
  addContentTagGroupButton: document.getElementById("addContentTagGroupButton"),
  mergeContentTagsButton: document.getElementById("mergeContentTagsButton"),
  undoContentTagMergeButton: document.getElementById("undoContentTagMergeButton"),
  defaultSearchEngineSelect: document.getElementById("defaultSearchEngineSelect"),
  defaultSearchEngineStatus: document.getElementById("defaultSearchEngineStatus"),
  saveSearchHistorySetting: document.getElementById("saveSearchHistorySetting"),
  clearSearchHistoryButton: document.getElementById("clearSearchHistoryButton"),
  searchHistoryList: document.getElementById("searchHistoryList"),
  googleSettingsStatus: document.getElementById("googleSettingsStatus"),
  openGoogleSyncSettings: document.getElementById("openGoogleSyncSettings"),
  sessionVisibilitySetting: document.getElementById("sessionVisibilitySetting"),
  popupPolicyCount: document.getElementById("popupPolicyCount"),
  popupPolicyForm: document.getElementById("popupPolicyForm"),
  popupPolicyHost: document.getElementById("popupPolicyHost"),
  popupPolicyMode: document.getElementById("popupPolicyMode"),
  popupPolicyPreserveOpener: document.getElementById("popupPolicyPreserveOpener"),
  popupPolicyAllowPost: document.getElementById("popupPolicyAllowPost"),
  popupPolicyList: document.getElementById("popupPolicyList"),
  sidebarTaskCount: document.getElementById("sidebarTaskCount"),
  planAddTaskButton: document.getElementById("planAddTaskButton"),
  planViewTabs: document.getElementById("planViewTabs"),
  taskWeekTitle: document.getElementById("taskWeekTitle"),
  taskWeekRange: document.getElementById("taskWeekRange"),
  taskWeekGrid: document.getElementById("taskWeekGrid"),
  taskMonthTitle: document.getElementById("taskMonthTitle"),
  taskMonthCalendar: document.getElementById("taskMonthCalendar"),
  taskAllList: document.getElementById("taskAllList"),
  taskCompletedList: document.getElementById("taskCompletedList"),
  usageHomeCard: document.getElementById("usageHomeCard"),
  usageHomeStats: document.getElementById("usageHomeStats"),
  usageHomeHeatmap: document.getElementById("usageHomeHeatmap"),
  openUsageDetails: document.getElementById("openUsageDetails"),
  habitPanel: document.getElementById("habitPanel"),
  habitTodaySummary: document.getElementById("habitTodaySummary"),
  habitAddButton: document.getElementById("habitAddButton"),
  openUsageTrackButton: document.getElementById("openUsageTrackButton"),
  usageDetailCard: document.getElementById("usageDetailCard"),
  usageTrackingToggle: document.getElementById("usageTrackingToggle"),
  clearUsageStats: document.getElementById("clearUsageStats"),
  usageDetailStats: document.getElementById("usageDetailStats"),
  usageDetailHeatmap: document.getElementById("usageDetailHeatmap"),
  habitGrid: document.getElementById("habitGrid"),
  timelinePanel: document.getElementById("timelinePanel"),
  timelineYearInput: document.getElementById("timelineYearInput"),
  timelineTrackSwitch: document.getElementById("timelineTrackSwitch"),
  timelineTypeFilter: document.getElementById("timelineTypeFilter"),
  timelineSearchInput: document.getElementById("timelineSearchInput"),
  timelineViewSwitch: document.getElementById("timelineViewSwitch"),
  timelineScaleSwitch: document.getElementById("timelineScaleSwitch"),
  timelineZoomHint: document.getElementById("timelineZoomHint"),
  timelineReviewButton: document.getElementById("timelineReviewButton"),
  timelineExportMarkdown: document.getElementById("timelineExportMarkdown"),
  timelineExportJson: document.getElementById("timelineExportJson"),
  timelineExportSvg: document.getElementById("timelineExportSvg"),
  timelineAddButton: document.getElementById("timelineAddButton"),
  timelineMonthNav: document.getElementById("timelineMonthNav"),
  timelineResultSummary: document.getElementById("timelineResultSummary"),
  timelineCanvas: document.getElementById("timelineCanvas"),
  timelineList: document.getElementById("timelineList"),
  timelineDetailLayer: document.getElementById("timelineDetailLayer"),
  timelineDetailScrim: document.getElementById("timelineDetailScrim"),
  timelineDetailCard: document.getElementById("timelineDetailCard"),
  timelineDetailEyebrow: document.getElementById("timelineDetailEyebrow"),
  timelineDetailColor: document.getElementById("timelineDetailColor"),
  timelineDetailTitle: document.getElementById("timelineDetailTitle"),
  timelineDetailWhen: document.getElementById("timelineDetailWhen"),
  timelineDetailContent: document.getElementById("timelineDetailContent"),
  timelineDetailEdit: document.getElementById("timelineDetailEdit"),
  timelineDetailDelete: document.getElementById("timelineDetailDelete"),
  timelineDetailClose: document.getElementById("timelineDetailClose"),
  timelineEventModal: document.getElementById("timelineEventModal"),
  timelineEventForm: document.getElementById("timelineEventForm"),
  timelineEventModalTitle: document.getElementById("timelineEventModalTitle"),
  timelineEventId: document.getElementById("timelineEventId"),
  timelineEventTitle: document.getElementById("timelineEventTitle"),
  timelineEventTrack: document.getElementById("timelineEventTrack"),
  timelineEventWorkspace: document.getElementById("timelineEventWorkspace"),
  timelineEventType: document.getElementById("timelineEventType"),
  timelineDatePrecision: document.getElementById("timelineDatePrecision"),
  timelineStartDate: document.getElementById("timelineStartDate"),
  timelineEndDate: document.getElementById("timelineEndDate"),
  timelineImportance: document.getElementById("timelineImportance"),
  timelineImpactDirection: document.getElementById("timelineImpactDirection"),
  timelineImpactLevel: document.getElementById("timelineImpactLevel"),
  timelineOngoing: document.getElementById("timelineOngoing"),
  timelineSummary: document.getElementById("timelineSummary"),
  timelineBackground: document.getElementById("timelineBackground"),
  timelineAction: document.getElementById("timelineAction"),
  timelineResult: document.getElementById("timelineResult"),
  timelineImpact: document.getElementById("timelineImpact"),
  timelineEvidence: document.getElementById("timelineEvidence"),
  timelineTags: document.getElementById("timelineTags"),
  timelineTagIds: document.getElementById("timelineTagIds"),
  timelineSourceType: document.getElementById("timelineSourceType"),
  timelineSourceId: document.getElementById("timelineSourceId"),
  timelineSourceTitle: document.getElementById("timelineSourceTitle"),
  timelineSourceUrl: document.getElementById("timelineSourceUrl"),
  timelineSourceHostname: document.getElementById("timelineSourceHostname"),
  timelineRelatedTaskIds: document.getElementById("timelineRelatedTaskIds"),
  timelineSourcePreview: document.getElementById("timelineSourcePreview"),
  deleteTimelineEventButton: document.getElementById("deleteTimelineEventButton"),
  timelineReviewModal: document.getElementById("timelineReviewModal"),
  timelineReviewTitle: document.getElementById("timelineReviewTitle"),
  timelineReviewStats: document.getElementById("timelineReviewStats"),
  timelineReviewText: document.getElementById("timelineReviewText"),
  timelineCopyReview: document.getElementById("timelineCopyReview"),
  timelineReviewExportMarkdown: document.getElementById("timelineReviewExportMarkdown"),
  timelineReviewExportJson: document.getElementById("timelineReviewExportJson"),
  taskModal: document.getElementById("taskModal"),
  tabGroupModal: document.getElementById("tabGroupModal"),
  tabGroupModalTitle: document.getElementById("tabGroupModalTitle"),
  tabGroupForm: document.getElementById("tabGroupForm"),
  tabGroupId: document.getElementById("tabGroupId"),
  tabGroupWorkspaceId: document.getElementById("tabGroupWorkspaceId"),
  tabGroupTabIds: document.getElementById("tabGroupTabIds"),
  tabGroupName: document.getElementById("tabGroupName"),
  tabGroupColor: document.getElementById("tabGroupColor"),
  tabGroupIcon: document.getElementById("tabGroupIcon"),
  duplicateTabsModal: document.getElementById("duplicateTabsModal"),
  duplicateTabsForm: document.getElementById("duplicateTabsForm"),
  duplicateTabsGroups: document.getElementById("duplicateTabsGroups"),
  duplicateTabsSimilar: document.getElementById("duplicateTabsSimilar"),
  resolveDuplicateTabsButton: document.getElementById("resolveDuplicateTabsButton"),
  taskForm: document.getElementById("taskForm"),
  taskModalTitle: document.getElementById("taskModalTitle"),
  taskId: document.getElementById("taskId"),
  taskTitle: document.getElementById("taskTitle"),
  taskNotes: document.getElementById("taskNotes"),
  taskWorkspace: document.getElementById("taskWorkspace"),
  taskPriority: document.getElementById("taskPriority"),
  taskStatus: document.getElementById("taskStatus"),
  taskStartDate: document.getElementById("taskStartDate"),
  taskStartTime: document.getElementById("taskStartTime"),
  taskEndTime: document.getElementById("taskEndTime"),
  taskEndDate: document.getElementById("taskEndDate"),
  taskAllDay: document.getElementById("taskAllDay"),
  taskRecurrence: document.getElementById("taskRecurrence"),
  taskRecurrenceUntil: document.getElementById("taskRecurrenceUntil"),
  taskRecurrenceCustom: document.getElementById("taskRecurrenceCustom"),
  taskRecurrenceInterval: document.getElementById("taskRecurrenceInterval"),
  taskRecurrenceUnit: document.getElementById("taskRecurrenceUnit"),
  taskColor: document.getElementById("taskColor"),
  taskCustomReminder: document.getElementById("taskCustomReminder"),
  taskTagIds: document.getElementById("taskTagIds"),
  deleteTaskButton: document.getElementById("deleteTaskButton"),
  taskPreviewDateTitle: document.getElementById("taskPreviewDateTitle"),
  taskPreviewDateSubtitle: document.getElementById("taskPreviewDateSubtitle"),
  taskPreviewAllDay: document.getElementById("taskPreviewAllDay"),
  taskPreviewScroll: document.getElementById("taskPreviewScroll"),
  taskPreviewGrid: document.getElementById("taskPreviewGrid"),
  taskDetailLayer: document.getElementById("taskDetailLayer"),
  taskDetailScrim: document.getElementById("taskDetailScrim"),
  taskDetailCard: document.getElementById("taskDetailCard"),
  taskDetailColor: document.getElementById("taskDetailColor"),
  taskDetailTitle: document.getElementById("taskDetailTitle"),
  taskDetailWhen: document.getElementById("taskDetailWhen"),
  taskDetailContent: document.getElementById("taskDetailContent"),
  taskDetailEdit: document.getElementById("taskDetailEdit"),
  taskDetailDelete: document.getElementById("taskDetailDelete"),
  taskDetailClose: document.getElementById("taskDetailClose"),
  taskDetailTimeline: document.getElementById("taskDetailTimeline"),
  taskDetailStatusAction: document.getElementById("taskDetailStatusAction"),
  habitModal: document.getElementById("habitModal"),
  habitModalTitle: document.getElementById("habitModalTitle"),
  habitForm: document.getElementById("habitForm"),
  habitId: document.getElementById("habitId"),
  habitName: document.getElementById("habitName"),
  habitDescription: document.getElementById("habitDescription"),
  habitWorkspace: document.getElementById("habitWorkspace"),
  habitStatus: document.getElementById("habitStatus"),
  habitFrequency: document.getElementById("habitFrequency"),
  habitWeeklyTargetField: document.getElementById("habitWeeklyTargetField"),
  habitWeeklyTarget: document.getElementById("habitWeeklyTarget"),
  habitWeekdays: document.getElementById("habitWeekdays"),
  habitStartDate: document.getElementById("habitStartDate"),
  habitEndDateField: document.getElementById("habitEndDateField"),
  habitEndDate: document.getElementById("habitEndDate"),
  habitReminderTime: document.getElementById("habitReminderTime"),
  habitTargetType: document.getElementById("habitTargetType"),
  habitTargetValueField: document.getElementById("habitTargetValueField"),
  habitTargetValue: document.getElementById("habitTargetValue"),
  habitPartialReward: document.getElementById("habitPartialReward"),
  habitTagIds: document.getElementById("habitTagIds"),
  deleteHabitButton: document.getElementById("deleteHabitButton"),
  habitCheckInModal: document.getElementById("habitCheckInModal"),
  habitCheckInTitle: document.getElementById("habitCheckInTitle"),
  habitCheckInForm: document.getElementById("habitCheckInForm"),
  habitCheckInHabitId: document.getElementById("habitCheckInHabitId"),
  habitCheckInDate: document.getElementById("habitCheckInDate"),
  habitCheckInState: document.getElementById("habitCheckInState"),
  habitCheckInNote: document.getElementById("habitCheckInNote"),
  deleteHabitCheckInButton: document.getElementById("deleteHabitCheckInButton"),
  companionSettingsStatus: document.getElementById("companionSettingsStatus"),
  companionEnabledSetting: document.getElementById("companionEnabledSetting"),
  companionFocusSeconds: document.getElementById("companionFocusSeconds"),
  companionMemoryEnabled: document.getElementById("companionMemoryEnabled"),
  companionMemoryMaxTurns: document.getElementById("companionMemoryMaxTurns"),
  companionMemorySyncEnabled: document.getElementById("companionMemorySyncEnabled"),
  companionMemoryAutoCapture: document.getElementById("companionMemoryAutoCapture"),
  companionMemoryStatus: document.getElementById("companionMemoryStatus"),
  companionMemoryFacts: document.getElementById("companionMemoryFacts"),
  companionMemorySearch: document.getElementById("companionMemorySearch"),
  clearCompanionMemory: document.getElementById("clearCompanionMemory"),
  companionWeatherEnabled: document.getElementById("companionWeatherEnabled"),
  companionWeatherCity: document.getElementById("companionWeatherCity"),
  companionWeatherPollMinutes: document.getElementById("companionWeatherPollMinutes"),
  companionEyeRestEnabled: document.getElementById("companionEyeRestEnabled"),
  companionEyeRestMinutes: document.getElementById("companionEyeRestMinutes"),
  companionWaterEnabled: document.getElementById("companionWaterEnabled"),
  companionWaterMinutes: document.getElementById("companionWaterMinutes"),
  companionMovementEnabled: document.getElementById("companionMovementEnabled"),
  companionMovementMinutes: document.getElementById("companionMovementMinutes"),
  companionQuietEnabled: document.getElementById("companionQuietEnabled"),
  companionQuietStart: document.getElementById("companionQuietStart"),
  companionQuietEnd: document.getElementById("companionQuietEnd"),
  saveCompanionSettings: document.getElementById("saveCompanionSettings"),
  taskReminderSettingsStatus: document.getElementById("taskReminderSettingsStatus"),
  taskRemindersEnabled: document.getElementById("taskRemindersEnabled"),
  taskTrayOnClose: document.getElementById("taskTrayOnClose"),
  taskAutoLaunch: document.getElementById("taskAutoLaunch"),
  taskStartMinimized: document.getElementById("taskStartMinimized"),
  taskNotificationSound: document.getElementById("taskNotificationSound"),
  taskDndEnabled: document.getElementById("taskDndEnabled"),
  taskDndStart: document.getElementById("taskDndStart"),
  taskDndEnd: document.getElementById("taskDndEnd"),
  taskPausedUntil: document.getElementById("taskPausedUntil"),
  saveTaskSettingsButton: document.getElementById("saveTaskSettingsButton"),
  browserMemoryStatus: document.getElementById("browserMemoryStatus"),
  browserMemoryMode: document.getElementById("browserMemoryMode"),
  browserMemoryInactiveMinutes: document.getElementById("browserMemoryInactiveMinutes"),
  browserMemoryRuntime: document.getElementById("browserMemoryRuntime"),
  refreshBrowserResources: document.getElementById("refreshBrowserResources"),
  saveBrowserMemorySettings: document.getElementById("saveBrowserMemorySettings"),
  translationSettings: document.getElementById("translationSettings"),
  translationSettingsStatus: document.getElementById("translationSettingsStatus"),
  translationConfigForm: document.getElementById("translationConfigForm"),
  translationApiBase: document.getElementById("translationApiBase"),
  translationModel: document.getElementById("translationModel"),
  translationApiKey: document.getElementById("translationApiKey"),
  translationSourceLanguage: document.getElementById("translationSourceLanguage"),
  translationTargetLanguage: document.getElementById("translationTargetLanguage"),
  translationDefaultMode: document.getElementById("translationDefaultMode"),
  translationSelectionButton: document.getElementById("translationSelectionButton"),
  translationShortPronunciation: document.getElementById("translationShortPronunciation"),
  translationShortPronunciationMax: document.getElementById("translationShortPronunciationMax"),
  testTranslationButton: document.getElementById("testTranslationButton"),
  clearTranslationKeyButton: document.getElementById("clearTranslationKeyButton"),
  zohoConfigForm: null,
  zohoDisplayName: null,
  zohoOrgId: null,
  zohoApiBase: null,
  zohoWebBase: null,
  zohoLookbackDays: null,
  zohoSlaWarningHours: null,
  zohoOAuthConfigState: null,
  zohoOAuthConfigPath: null,
  zohoSettingsStatus: document.getElementById("zohoSettingsStatus"),
  connectZohoButton: null,
  disconnectZohoButton: null,
  zohoConnectorCard: document.getElementById("zohoConnectorCard"),
  zohoConnectorSummary: document.getElementById("zohoConnectorSummary"),
  zohoConfigMount: document.getElementById("zohoConfigMount"),
  zohoConfigTemplate: document.getElementById("zohoConfigTemplate"),
  toggleZohoConfig: document.getElementById("toggleZohoConfig"),
  automationHeaderStatus: document.getElementById("automationHeaderStatus"),
  managedAutomationCount: document.getElementById("managedAutomationCount"),
  automationTodayRate: document.getElementById("automationTodayRate"),
  automationTodayRateText: document.getElementById("automationTodayRateText"),
  automationTodayRunCount: document.getElementById("automationTodayRunCount"),
  automationTodayRunSummary: document.getElementById("automationTodayRunSummary"),
  naixiAutomationBadge: document.getElementById("naixiAutomationBadge"),
  naixiAutomationMessage: document.getElementById("naixiAutomationMessage"),
  naixiScheduleTime: document.getElementById("naixiScheduleTime"),
  naixiAutoEnabled: document.getElementById("naixiAutoEnabled"),
  naixiLastRun: document.getElementById("naixiLastRun"),
  runNaixiAutomation: document.getElementById("runNaixiAutomation"),
  automationTabs: document.getElementById("automationTabs"),
  browserExtensionProfile: document.getElementById("browserExtensionProfile"),
  browserExtensionList: document.getElementById("browserExtensionList"),
  importBrowserExtension: document.getElementById("importBrowserExtension"),
  openBrowserExtensionsFolder: document.getElementById("openBrowserExtensionsFolder"),
  userScriptList: document.getElementById("userScriptList"),
  userScriptExecutionList: document.getElementById("userScriptExecutionList"),
  importUserScriptFile: document.getElementById("importUserScriptFile"),
  openCreatedUserScript: document.getElementById("openCreatedUserScript"),
  openRemoteUserScript: document.getElementById("openRemoteUserScript"),
  openPastedUserScript: document.getElementById("openPastedUserScript"),
  userScriptInstallModal: document.getElementById("userScriptInstallModal"),
  userScriptInstallForm: document.getElementById("userScriptInstallForm"),
  userScriptInstallTitle: document.getElementById("userScriptInstallTitle"),
  userScriptInstallType: document.getElementById("userScriptInstallType"),
  userScriptRemoteField: document.getElementById("userScriptRemoteField"),
  userScriptRemoteUrl: document.getElementById("userScriptRemoteUrl"),
  userScriptSourceField: document.getElementById("userScriptSourceField"),
  userScriptSourceCode: document.getElementById("userScriptSourceCode"),
  userScriptReviewModal: document.getElementById("userScriptReviewModal"),
  userScriptReviewTitle: document.getElementById("userScriptReviewTitle"),
  userScriptReviewSummary: document.getElementById("userScriptReviewSummary"),
  userScriptReviewMatches: document.getElementById("userScriptReviewMatches"),
  userScriptReviewPermissions: document.getElementById("userScriptReviewPermissions"),
  userScriptReviewChangesSection: document.getElementById("userScriptReviewChangesSection"),
  userScriptReviewChanges: document.getElementById("userScriptReviewChanges"),
  userScriptCompatibility: document.getElementById("userScriptCompatibility"),
  userScriptSourcePreview: document.getElementById("userScriptSourcePreview"),
  confirmUserScriptPermissions: document.getElementById("confirmUserScriptPermissions"),
  confirmUserScriptInstall: document.getElementById("confirmUserScriptInstall"),
  contentTagGroupModal: document.getElementById("contentTagGroupModal"),
  contentTagGroupModalTitle: document.getElementById("contentTagGroupModalTitle"),
  contentTagGroupForm: document.getElementById("contentTagGroupForm"),
  contentTagGroupId: document.getElementById("contentTagGroupId"),
  contentTagGroupName: document.getElementById("contentTagGroupName"),
  contentTagGroupIcon: document.getElementById("contentTagGroupIcon"),
  contentTagGroupSortOrder: document.getElementById("contentTagGroupSortOrder"),
  deleteContentTagGroupButton: document.getElementById("deleteContentTagGroupButton"),
  contentTagModal: document.getElementById("contentTagModal"),
  contentTagModalTitle: document.getElementById("contentTagModalTitle"),
  contentTagForm: document.getElementById("contentTagForm"),
  contentTagId: document.getElementById("contentTagId"),
  contentTagName: document.getElementById("contentTagName"),
  contentTagGroup: document.getElementById("contentTagGroup"),
  contentTagAccent: document.getElementById("contentTagAccent"),
  contentTagDescription: document.getElementById("contentTagDescription"),
  deleteContentTagButton: document.getElementById("deleteContentTagButton"),
  contentTagAliasModal: document.getElementById("contentTagAliasModal"),
  contentTagAliasModalTitle: document.getElementById("contentTagAliasModalTitle"),
  contentTagAliasForm: document.getElementById("contentTagAliasForm"),
  contentTagAliasId: document.getElementById("contentTagAliasId"),
  contentTagAliasTag: document.getElementById("contentTagAliasTag"),
  contentTagAliasName: document.getElementById("contentTagAliasName"),
  deleteContentTagAliasButton: document.getElementById("deleteContentTagAliasButton"),
  contentTagMergeModal: document.getElementById("contentTagMergeModal"),
  contentTagMergeForm: document.getElementById("contentTagMergeForm"),
  contentTagMergeTarget: document.getElementById("contentTagMergeTarget"),
  contentTagMergeSources: document.getElementById("contentTagMergeSources"),
  previewContentTagMergeButton: document.getElementById("previewContentTagMergeButton"),
  contentTagMergePreview: document.getElementById("contentTagMergePreview"),
  confirmContentTagMergeRow: document.getElementById("confirmContentTagMergeRow"),
  confirmContentTagMerge: document.getElementById("confirmContentTagMerge"),
  executeContentTagMergeButton: document.getElementById("executeContentTagMergeButton"),
  contentObjectTagsModal: document.getElementById("contentObjectTagsModal"),
  contentObjectTagsModalTitle: document.getElementById("contentObjectTagsModalTitle"),
  contentObjectTagsForm: document.getElementById("contentObjectTagsForm"),
  contentObjectTagType: document.getElementById("contentObjectTagType"),
  contentObjectTagId: document.getElementById("contentObjectTagId"),
  contentObjectTagIds: document.getElementById("contentObjectTagIds"),
  assistantCountBadge: document.getElementById("assistantCountBadge"),
  assistantList: document.getElementById("assistantList"),
  executionLogList: document.getElementById("executionLogList"),
  refreshExecutionLogs: document.getElementById("refreshExecutionLogs"),
  deleteExecutionLogRange: document.getElementById("deleteExecutionLogRange"),
  executionLogStartDate: document.getElementById("executionLogStartDate"),
  executionLogEndDate: document.getElementById("executionLogEndDate"),
  clearExecutionLogDateFilter: document.getElementById("clearExecutionLogDateFilter"),
  executionLogResultCount: document.getElementById("executionLogResultCount"),
  executionLogPreviousPage: document.getElementById("executionLogPreviousPage"),
  executionLogNextPage: document.getElementById("executionLogNextPage"),
  executionLogPageInfo: document.getElementById("executionLogPageInfo"),
  browserContent: document.getElementById("browserContent"),
  pageActionsButton: document.getElementById("pageActionsButton"),
  browserAudioButton: document.getElementById("browserAudioButton"),
  browserMoreMenu: document.getElementById("browserMoreMenu"),
  closePageActions: document.getElementById("closePageActions"),
  pageActionPanel: document.getElementById("pageActionPanel"),
  pageActionTitle: document.getElementById("pageActionTitle"),
  pageActionHost: document.getElementById("pageActionHost"),
  pageAssistantStatus: document.getElementById("pageAssistantStatus"),
  pageAssistantSummary: document.getElementById("pageAssistantSummary"),
  pageActionList: document.getElementById("pageActionList"),
  pageUserScriptStatus: document.getElementById("pageUserScriptStatus"),
  pageUserScriptCommands: document.getElementById("pageUserScriptCommands"),
  runRestoreCopyScript: document.getElementById("runRestoreCopyScript"),
  pageResourceStatus: document.getElementById("pageResourceStatus"),
  scanPageResources: document.getElementById("scanPageResources"),
  detectNetworkResources: document.getElementById("detectNetworkResources"),
  pageResourceList: document.getElementById("pageResourceList"),
  pageActionPermissions: document.getElementById("pageActionPermissions"),
  pageActionLastResult: document.getElementById("pageActionLastResult"),
  zohoContextAssistant: document.getElementById("zohoContextAssistant"),
  zohoContextStatus: document.getElementById("zohoContextStatus"),
  zohoTicketContext: document.getElementById("zohoTicketContext"),
  copyZohoTicketNumber: document.getElementById("copyZohoTicketNumber"),
  copyZohoTicketLink: document.getElementById("copyZohoTicketLink"),
  openZohoTicketExternal: document.getElementById("openZohoTicketExternal"),
  giteeAssociationState: document.getElementById("giteeAssociationState"),
  appContextMenu: document.getElementById("appContextMenu"),
  toastStack: document.getElementById("toastStack"),
};

const DEFAULT_DEEPSEEK_API_BASE = "https://api.deepseek.com";
const DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash";
const DEFAULT_SHORT_PRONUNCIATION_MAX = 8;

let appState = {
  workspaces: FALLBACK_WORKSPACES,
  activeWorkspaceId: "personal",
  sites: [],
  bookmarks: [],
  tabGroups: [],
  importMeta: null,
  automations: null,
  uiSettings: {
    sessionVisibility: "all",
    contextAssistantCollapsed: false,
    sitePopupPolicies: [],
    translation: {
      providerId: "openai-compatible",
      publicConfig: { baseUrl: DEFAULT_DEEPSEEK_API_BASE, model: DEFAULT_DEEPSEEK_MODEL },
      sourceLanguage: "auto",
      targetLanguage: "zh-CN",
      defaultMode: "bilingual",
      selectionButtonEnabled: true,
      shortSelectionPronunciationMode: "pronunciation-with-explanation",
      shortSelectionMaxCharacters: DEFAULT_SHORT_PRONUNCIATION_MAX,
      siteRules: [],
    },
    browserMemory: { mode: "standard", inactiveMinutes: 15 },
    search: {
      defaultSearchEngineId: "google",
      saveSearchHistory: true,
      searchHistoryLimit: 100,
      settingsLastSection: "general",
    },
  },
  searchHistory: [],
  connectorConnections: [],
  externalObjectLinks: [],
  localTasks: [],
  taskReminders: [],
  taskSettings: {},
  timelineTracks: [],
  timelineEvents: [],
  timelineUiSettings: {},
  userScripts: [],
  userScriptPermissions: [],
  userScriptExecutions: [],
  userScriptValues: {},
  contentTagGroups: [],
  contentTags: [],
  contentTagAliases: [],
  contentTagMergeRecords: [],
};
let currentRoute = "sites";
let currentSite = null;
let currentAutomationTab = "checkins";
let assistantCache = [];
let executionLogCache = [];
let executionLogStartDate = "";
let executionLogEndDate = "";
let executionLogPage = 1;
const EXECUTION_LOG_PAGE_SIZE = 10;
let pageActionSnapshot = null;
let pageActionPanelOpen = false;
let activeRightPanel = null;
let companionRuntime = { state: "silentHidden", reminder: null, quietReason: null };
let companionWeather = { configured: false, status: "not-configured", snapshot: null, error: null };
let companionAIRequestId = null;
let companionHeaderBusy = false;
let companionHeaderReminder = "";
let companionHeaderReminderKey = "";
let companionAIResult = "";
let companionSummaryId = null;
let pageActionRequestId = 0;
let pageActionRefreshTimer = 0;
let translationStatusCache = null;
let taskState = { tasks: [], reminders: [], settings: {}, timeZone: "UTC" };
let habitState = {
  year: new Date().getFullYear(),
  today: localDateKey(new Date()),
  habits: [],
  todayPendingCount: 0,
  totalStars: 0,
  usage: { enabled: true, days: [], summary: {} },
};
let usageDetailsVisible = false;
let lastMeaningfulUsageAt = 0;
let timelineState = {
  loadedYear: null,
  tracks: [],
  events: [],
  settings: {
    viewMode: "timeline",
    selectedYear: new Date().getFullYear(),
    selectedTrackId: "personal",
    trackViews: {
      work: { selectedYear: new Date().getFullYear(), selectedMonth: null, scope: "year", zoom: 1 },
      personal: { selectedYear: new Date().getFullYear(), selectedMonth: null, scope: "year", zoom: 1 },
    },
    typeFilter: "all",
    search: "",
    lastTrackId: "personal",
  },
  review: null,
  loading: false,
};
let timelineFocusEventId = null;
let timelineMonthNavDrag = null;
let timelineMonthNavSuppressClick = false;
let timelineSearchTimer = 0;
let activeTimelineDetailId = null;
let activeTimelineDetailAnchor = null;
let timelineScaleChangePending = false;
let userScriptState = { scripts: [], executions: [], versions: [] };
let userScriptDiagnostics = null;
let userScriptEditor = null;
let userScriptLibrary = null;
let userScriptSettings = null;
let userScriptLogLimit = 30;
let userScriptSourceRequest = null;
let userScriptInstallRequest = null;
let contentTagState = {
  groups: [],
  tags: [],
  aliases: [],
  mergeRecords: [],
  referenceCounts: { byTagId: {} },
  loading: false,
  error: "",
};
let pendingContentTagMergePreview = null;
let pageResourceState = { items: [], detecting: false, detectionEndsAt: null };
let browserLifecycleState = { settings: { mode: "standard", inactiveMinutes: 15 }, counts: { active: 0, warm: 0, suspended: 0 } };
let pendingUserScriptReview = null;
let pendingUserScriptReviewRetry = null;
let userScriptReviewConfirmBusy = false;
let userScriptReviewNeedsCheck = false;
let currentTaskView = "week";
let taskWeekAnchor = new Date();
let taskMonthAnchor = new Date();
let taskPreviewDate = new Date();
let activeTaskDetailId = null;
let activeTaskOccurrenceAt = null;
let browserResourceTimer = null;
let browserResourceLoading = false;
let activeTaskDetailAnchor = null;
let selectedChromeProfile = "";
let selectedChromeProfileBookmarkCount = 0;
let editingSiteId = null;
let bookmarkRenderLimit = 100;
let browserSnapshot = {
  workspaceId: "personal",
  siteId: null,
  activeTabId: null,
  tabs: [],
  tabGroups: [],
  hasOpenPage: false,
  title: "",
  url: "",
  currentURL: null,
  loading: false,
  canGoBack: false,
  canGoForward: false,
  zoomFactor: 1,
  securityState: "unknown",
  error: "",
};
let browserExtensionState = {
  profileId: "default",
  profiles: [],
  extensions: [],
  loading: false,
  error: "",
};
let browserExtensionActionSequence = 0;
const observedBrowserExtensionPartitions = new Set();
let workspaceSwitchSequence = 0;
let workspacePresentationSequence = 0;
let workspaceSwitchChain = Promise.resolve();
let workspaceSwitchInProgress = false;
let workspaceSwitchBrowserIntent = false;
let desiredWorkspaceId = "personal";
let browserTabDrag = null;
let duplicateTabsCurrentReport = null;
let siteContextMenuTarget = null;
let siteContextMenuOpener = null;
let chromeBookmarkReadState = "idle";
let chromeBookmarkReadError = "";
let googleSyncState = {
  configured: false,
  signedIn: false,
  email: "",
  identity: { status: "signedOut", email: "" },
  drive: { status: "notConfigured", grantedScopes: [], requiredScopes: [] },
  lastSyncAt: null,
  status: "unavailable",
  error: "",
};
let googleSyncBusyAction = "";
let googleSyncPopoverOpen = false;
let companionMemoryView = null;
let shortcutSnapshot = { platform: "windows", bindings: [], categories: [], conflicts: [] };
let shortcutCaptureActionId = "";
let zohoDashboard = null;
let zohoConnectorStatus = null;
let zohoDashboardLoading = false;
let zohoDashboardCancelRequested = false;
let zohoTicketContext = null;
let activeTicketFilter = "";
let searchState = {
  engines: [],
  settings: {
    defaultSearchEngineId: "google",
    saveSearchHistory: true,
    searchHistoryLimit: 100,
    settingsLastSection: "general",
  },
  history: [],
};
let globalSearchOpen = false;
let globalSearchItems = [];
let globalSearchSelectedIndex = 0;
let globalSearchDebounceTimer = 0;
let globalSearchPreviousFocus = null;
let globalSearchSequence = 0;
let globalSearchReadyKey = null;
let globalSearchComposing = false;
let settingsCardRegistry = new Map();
let activeSettingsSection = "general";
let expandedSettingsPanel = null;
let settingsViewHash = "";
let zohoFormEventsBound = false;
let browserBoundsFrame = 0;
let lastBrowserBoundsKey = "";
const dirtySettingsPanels = new Set();
const settingsFormActions = new Map();
let pendingShortcutChange = null;

const SIDEBAR_COLLAPSED_STORAGE_KEY = "site-nest.sidebar-collapsed";
let sidebarResizeController;
const SIDEBAR_TOOLS_STORAGE_KEY = "site-nest.sidebar-tools";
const SIDEBAR_TOOL_ROUTES = ["conversations", "media", "plan", "history", "automations", "home"];
let sidebarToolsPreference = { expanded: false, pinned: ["conversations", "media"] };
let sidebarMediaCounts = null;
let sidebarMediaRefreshTimer = 0;
let sidebarMediaRequest = 0;
let recentHistoryRequest = 0;
let recentPageHistory = [];
const TAB_DETACH_DRAG_THRESHOLD = 44;
const SETTINGS_SECTIONS = Object.freeze([
  { id: "general", title: "常规", kicker: "GENERAL", icon: "settings", description: "空间、会话和界面行为。" },
  { id: "search", title: "搜索与新标签页", kicker: "SEARCH", icon: "search", description: "默认搜索引擎、搜索历史和全局搜索入口。" },
  { id: "shortcuts", title: "快捷键", kicker: "SHORTCUTS", icon: "settings", description: "按功能分组管理当前平台的应用快捷键。" },
  { id: "browsing", title: "浏览与性能", kicker: "BROWSING", icon: "window", description: "网页内存、新窗口、登录弹窗与浏览身份。" },
  { id: "translation", title: "翻译与 DeepSeek", kicker: "TRANSLATION", icon: "language", description: "划词翻译、DeepSeek 查询、整页翻译与隐私边界。" },
  { id: "notifications", title: "日程与小序", kicker: "SCHEDULES & XIAOXU", icon: "calendar", description: "日程提醒、托盘和小序伴随助手。" },
  { id: "connections", title: "连接与集成", kicker: "CONNECTIONS", icon: "workflow", description: "Zoho Desk、Customer 客户快捷入口与其他连接器。" },
  { id: "accounts", title: "账号与同步", kicker: "ACCOUNTS", icon: "cloud", description: "Google 数据同步和 Chrome 本地书签。" },
  { id: "data", title: "数据与备份", kicker: "LOCAL DATA", icon: "database", description: "加密备份、恢复预览、脱敏诊断与本地数据。" },
  { id: "diagnostics", title: "开发与诊断", kicker: "DIAGNOSTICS", icon: "shield", description: "审计栖页自身界面动作、处理器和 IPC 绑定。" },
  { id: "about", title: "关于", kicker: "ABOUT", icon: "info", description: "当前版本、数据说明和后续方向。" },
]);

const SETTINGS_SEARCH_INDEX = Object.freeze([
  { section: "general", panel: "appearance", title: "界面背景色", description: "外观、预设颜色、自定义背景和恢复默认" },
  { section: "general", panel: "sessions", title: "当前会话", description: "切换空间和会话显示方式" },
  { section: "search", panel: "search-engine", title: "默认搜索引擎", description: "Google、Bing、百度、DuckDuckGo 与搜索历史" },
  { section: "shortcuts", panel: "shortcuts", title: "快捷键", description: "搜索、导航、页签、工作空间和日程快捷键" },
  { section: "browsing", panel: "memory", title: "网页视图内存", description: "内存模式、后台自动休眠和保持运行" },
  { section: "browsing", panel: "popup-policy", title: "新窗口与登录弹窗", description: "OAuth、SSO、POST 和站点弹窗策略" },
  { section: "translation", panel: "translation", title: "DeepSeek 翻译与划词查询", description: "DeepSeek API、目标语言与敏感网站确认" },
  { section: "notifications", panel: "companion", title: "小序伴随助手", description: "天气、专注贴边、护眼、喝水、活动和安静时间" },
  { section: "notifications", panel: "notifications", title: "通知与后台", description: "桌面提醒、托盘、系统启动和勿扰时间" },
  { section: "connections", panel: "zoho", title: "Zoho Desk", description: "只读工单、组织 ID、SLA 与 OAuth" },
  { section: "connections", panel: "connections", title: "Customer 客户资料、Emma、Gitee、B1 运维台", description: "客户快捷入口、名称查找、账号资料链接与连接器状态" },
  { section: "accounts", panel: "google", title: "Google 数据同步", description: "连接 Google、同步和云端恢复" },
  { section: "accounts", panel: "chrome-bookmarks", title: "Chrome 书签", description: "读取本机 Chrome Profile 和导入书签" },
  { section: "data", panel: "content-tags", title: "内容标签管理", description: "标签分组、明确别名、引用计数、合并预览和撤销" },
  { section: "data", panel: "local-data", title: "本地数据与备份", description: "加密备份、恢复、脱敏诊断、数据目录、SQLite 和 JSON 兼容镜像" },
  { section: "about", panel: "runtime-location", title: "当前运行版本与程序目录", description: "当前版本、EXE 位置、程序目录、启动栖页、升级与旧版" },
  { section: "data", panel: "browser-identity", title: "站点登录会话", description: "Cookie、BrowserProfile 和持久分区" },
  { section: "diagnostics", panel: "ui-actions", title: "界面动作审计", description: "注册动作、处理器、IPC、键盘访问和测试覆盖" },
  { section: "about", panel: "about", title: "关于栖页", description: "版本和更新信息" },
]);

function searchEngineById(engineId = searchState.settings.defaultSearchEngineId) {
  return searchState.engines.find((engine) => engine.id === engineId) || searchState.engines[0] || {
    id: "google",
    name: "Google",
    icon: "G",
  };
}

function applySearchSnapshot(snapshot = {}) {
  searchState = {
    engines: Array.isArray(snapshot.engines) ? snapshot.engines : searchState.engines,
    settings: { ...searchState.settings, ...(snapshot.settings || {}) },
    history: Array.isArray(snapshot.history) ? snapshot.history : searchState.history,
  };
  appState.uiSettings = appState.uiSettings || {};
  appState.uiSettings.search = { ...searchState.settings };
  appState.searchHistory = [...searchState.history];
  renderSearchEngineControls();
  renderSearchHistory();
  renderBrowserEmptyRecent();
}

async function loadSearchState() {
  if (typeof window.siteNest?.getSearchState !== "function") return;
  applySearchSnapshot(await window.siteNest.getSearchState());
}

function presentTransientBrowserResult(result) {
  applyReturnedState(result);
  const snapshot = browserStateFromResult(result);
  if (!snapshot) return null;
  currentSite = siteForWorkspaceBrowserState(snapshot);
  currentRoute = "browser-tabs";
  document.querySelectorAll(".local-page").forEach((page) => page.classList.remove("is-visible"));
  dom.browserPage.classList.add("is-visible");
  handleBrowserState(snapshot);
  updateActiveNavigation();
  requestAnimationFrame(() => requestAnimationFrame(syncBrowserBounds));
  return snapshot;
}

async function openGeneralInput(input, options = {}) {
  const value = String(input || "").trim();
  if (!value || typeof window.siteNest?.openSearchInput !== "function") return null;
  if (!canLeaveSettingsSection(null, { skipDirty: options.settingsLeaveApproved })) return null;
  const intent = ++workspacePresentationSequence;
  const previousRoute = currentRoute;
  const previousSite = currentSite;
  const previousBrowserVisible = dom.browserPage.classList.contains("is-visible");
  if (globalSearchOpen) closeGlobalSearchPalette({ resume: false });
  document.querySelectorAll(".local-page").forEach((page) => page.classList.remove("is-visible"));
  dom.browserPage.classList.add("is-visible");
  currentRoute = "browser-tabs";
  currentSite = {
    id: "transient-search",
    workspaceId: activeWorkspaceId(),
    name: "正在打开",
    shortName: "搜",
    url: "",
    color: "#267d67",
    transient: true,
  };
  // browserBounds() reads the updated layout synchronously. Start navigation
  // without waiting for paint callbacks, which can pause when the shell is covered.
  try {
    const result = await window.siteNest.openSearchInput({
      input: value,
      engineId: options.engineId || searchState.settings.defaultSearchEngineId,
      forceSearch: options.forceSearch === true,
      disposition: options.disposition || (previousRoute === "browser-empty" ? "current" : "new"),
      workspaceId: activeWorkspaceId(),
      browserProfileId: activeBrowserTab(browserSnapshot)?.browserProfileId,
      bounds: browserBounds(),
    });
    if (intent !== workspacePresentationSequence) {
      await reconcileSiteActionPresentation();
      return null;
    }
    applySearchSnapshot({
      engines: searchState.engines,
      settings: result?.state?.uiSettings?.search || searchState.settings,
      history: result?.state?.searchHistory || searchState.history,
    });
    if (result?.target?.kind === "external") {
      currentRoute = previousRoute;
      currentSite = previousSite;
      dom.browserPage.classList.toggle("is-visible", previousBrowserVisible);
      if (previousBrowserVisible) {
        void resumeBrowserAfterModal();
      } else {
        setVisibleLocalPage(previousRoute === "browser-empty" ? "browser-empty" : previousRoute);
      }
      showToast(
        result.externalResult?.opened ? "已打开外部应用" : "已取消外部打开",
        result.externalResult?.opened
          ? `${result.target.protocol} 已交给系统处理`
          : "标签和当前页面未发生变化",
      );
      return null;
    }
    return presentTransientBrowserResult(result);
  } catch (error) {
    if (intent !== workspacePresentationSequence) {
      await reconcileSiteActionPresentation();
      return null;
    }
    currentRoute = previousRoute;
    currentSite = previousSite;
    dom.browserPage.classList.toggle("is-visible", previousBrowserVisible);
    if (previousBrowserVisible) {
      void resumeBrowserAfterModal();
    } else {
      setVisibleLocalPage(previousRoute === "browser-empty" ? "browser-empty" : previousRoute);
    }
    showToast("无法打开", error?.message || "请检查网址或搜索内容", "error");
    return null;
  }
}

function renderSearchEngineControls() {
  const engine = searchEngineById();
  dom.browserEmptyEngineIcon.textContent = engine.icon || engine.name[0];
  for (const select of [dom.globalSearchEngine, dom.defaultSearchEngineSelect]) {
    if (!select) continue;
    const current = select === dom.globalSearchEngine
      ? select.value || engine.id
      : searchState.settings.defaultSearchEngineId;
    select.replaceChildren();
    searchState.engines.forEach((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.name;
      select.appendChild(option);
    });
    select.value = searchEngineById(current).id;
  }
  if (dom.defaultSearchEngineStatus) dom.defaultSearchEngineStatus.textContent = engine.name;
  if (dom.saveSearchHistorySetting) dom.saveSearchHistorySetting.checked = searchState.settings.saveSearchHistory !== false;
}

function renderSearchHistory() {
  if (!dom.searchHistoryList) return;
  dom.searchHistoryList.replaceChildren();
  const history = searchState.history.slice(0, 12);
  if (!history.length) {
    const empty = document.createElement("p");
    empty.className = "settings-inline-note";
    empty.textContent = "尚无本机搜索历史";
    dom.searchHistoryList.appendChild(empty);
  }
  history.forEach((item) => {
    const row = document.createElement("div");
    row.className = "search-history-row";
    const text = document.createElement("span");
    text.textContent = item.text;
    text.title = item.text;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "删除";
    remove.addEventListener("click", async () => {
      applySearchSnapshot(await window.siteNest.removeSearchHistory(item.id));
    });
    row.append(text, remove);
    dom.searchHistoryList.appendChild(row);
  });
}

function renderBrowserEmptyRecent() {
  if (!dom.browserEmptyRecent) return;
  dom.browserEmptyRecent.replaceChildren();
  const history = searchState.history.slice(0, 5);
  dom.browserEmptyRecent.hidden = history.length === 0;
  history.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.text;
    button.title = item.text;
    button.addEventListener("click", () => void openGeneralInput(item.text, {
      engineId: item.engineId,
      forceSearch: item.type === "webSearch",
      disposition: "current",
    }));
    dom.browserEmptyRecent.appendChild(button);
  });
}

function globalResult(group, id, title, detail, source, execute) {
  return { group, id, title, detail, source, execute };
}

function localSearchMatches(query) {
  const normalized = query.toLocaleLowerCase("zh-CN");
  const matches = [];
  allCurrentSessions()
    .filter((session) => `${sessionTitle(session)} ${session.url || ""} ${tabGroupById(session.tabGroupId)?.name || ""}`.toLocaleLowerCase("zh-CN").includes(normalized))
    .slice(0, 5)
    .forEach((session) => matches.push(globalResult("当前会话", `session:${session.tabId}`, sessionTitle(session), `${workspaceName(session.workspaceId)} · ${tabGroupById(session.tabGroupId)?.name || "未分组"} · ${hostFromUrl(session.url)}`, "会话", () => showSession(session))));
  (appState.tabGroups || [])
    .filter((group) => !group.deletedAt && group.name.toLocaleLowerCase("zh-CN").includes(normalized))
    .slice(0, 5)
    .forEach((group) => matches.push(globalResult(
      "页签分组",
      `tab-group:${group.id}`,
      group.name,
      `${workspaceName(group.workspaceId)} · ${tabCountForGroup(group.id, group.workspaceId)} 个页签`,
      "分组",
      () => showTabGroup(group),
    )));
  appState.sites
    .filter((site) => `${site.name} ${site.url} ${site.description || ""}`.toLocaleLowerCase("zh-CN").includes(normalized))
    .slice(0, 5)
    .forEach((site) => matches.push(globalResult("我的站点", `site:${site.id}`, site.name, `${workspaceName(siteWorkspaceId(site))} · ${hostFromUrl(site.url)}`, "站点", () => openSite(site))));
  for (const bookmark of window.QiyeChromeBookmarkSites?.search(query, 5) || []) {
    matches.push(globalResult("Chrome 同步书签", `chrome-bookmark:${bookmark.key}`, bookmark.title,
      `${bookmark.profileLabel} · ${bookmark.folder || "未分类"} · ${hostFromUrl(bookmark.url)}`, "书签", async () => {
        const intent = ++workspacePresentationSequence;
        const searchSequence = globalSearchSequence;
        const isCurrent = () => intent === workspacePresentationSequence && searchSequence === globalSearchSequence;
        const opened = await window.QiyeChromeBookmarkSites.openSearchResult(bookmark, { isCurrent });
        if (!opened && isCurrent()) await resumeBrowserAfterModal();
      }));
  }
  appState.bookmarks
    .filter((bookmark) => `${bookmark.name} ${bookmark.url} ${bookmark.folder || ""}`.toLocaleLowerCase("zh-CN").includes(normalized))
    .slice(0, 5)
    .forEach((bookmark) => matches.push(globalResult("历史导入书签", `bookmark:${bookmark.id}`, bookmark.name, `${bookmark.folder || "未分类"} · ${hostFromUrl(bookmark.url)}`, "导入", () => openGeneralInput(bookmark.url))));
  taskState.tasks
    .filter((task) => `${task.title} ${task.notes || ""} ${(task.tags || []).join(" ")}`.toLocaleLowerCase("zh-CN").includes(normalized))
    .slice(0, 5)
    .forEach((task) => matches.push(globalResult("日程", `task:${task.id}`, task.title, `${workspaceName(task.workspaceId)} · ${taskDueLabel(task)}`, "日程", () => {
      if (!navigateTo("plan")) return;
      currentTaskView = "all";
      renderPlan();
      openTaskModal(task);
    })));
  return matches;
}

async function buildGlobalSearchItems(query, engineId) {
  if (!query) {
    return searchState.history.slice(0, 8).map((item) => globalResult(
      "最近搜索",
      `history:${item.id}`,
      item.text,
      item.type === "webSearch" ? `${searchEngineById(item.engineId).name} 搜索` : "直接打开网址",
      "本机",
      () => openGeneralInput(item.text, { engineId: item.engineId, forceSearch: item.type === "webSearch" }),
    ));
  }
  const items = localSearchMatches(query);
  if (typeof window.siteNest?.searchLibrary === "function") {
    try {
      const library = await window.siteNest.searchLibrary(query);
      for (const item of library.history || []) items.push(globalResult("浏览历史", `visit:${item.id}`, item.title,
        `${workspaceName(item.workspaceId)} · ${item.host}`, "历史", async () => {
          if (!canLeaveSettingsSection(null)) return;
          if (!await prepareBrowserWorkspace(item.workspaceId)) return;
          await openGeneralInput(item.url, { settingsLeaveApproved: true });
        }));
      for (const item of library.conversations || []) items.push(globalResult("AI 对话", `conversation:${item.id}`, item.title,
        `${workspaceName(item.workspaceId)}${item.archived ? " · 已归档" : ""} · ${item.excerpt || "对话"}`, "小序", () => window.QiyeLibrary?.openConversation(item.id, item.workspaceId, { query, messageId: item.matchMessageId })));
      for (const item of (library.media || []).filter(value => ["video", "offline"].includes(value.kind)).slice(0, 5)) items.push(globalResult(
        item.kind === "video" ? "本地视频" : "离线网页", `media:${item.id}`, item.title,
        item.match?.excerpt || [item.author || hostFromUrl(item.sourceUrl), ...(item.tags || []).slice(0, 3).map(tag => `#${tag}`)].filter(Boolean).join(" · ") || "已保存在本机",
        item.kind === "video" ? "视频" : "网页", () => window.siteNestMediaLibrary?.openItem(item.id, item.kind, { query, match: item.match }),
      ));
    } catch {
      // A local index error must not block opening a URL or a web search.
    }
  }
  if (typeof window.siteNest?.searchTimeline === "function") {
    try {
      const timeline = await window.siteNest.searchTimeline(query, 5);
      (timeline?.events || []).forEach((event) => items.push(globalResult(
        "时间轴",
        `timeline:${event.id}`,
        event.title,
        `${String(event.startDate || "")} · ${event.trackId === "work" ? "工作线" : "个人线"}`,
        "时间轴",
        async () => {
          if (!navigateTo("plan")) return;
          const year = Number(String(event.startDate || "").slice(0, 4)) || new Date().getFullYear();
          timelineFocusEventId = event.id;
          currentTaskView = "timeline";
          if (timelineState.settings.selectedTrackId !== event.trackId) {
            await setTimelineSettings({ selectedTrackId: event.trackId, lastTrackId: event.trackId });
          }
          await setTimelineTrackView({ selectedYear: year, selectedMonth: null, scope: "year" });
          await setTimelineYear(year, { focusEventId: event.id });
        },
      )));
    } catch {
      // Local timeline search failures must not block normal web search.
    }
  }
  let target = null;
  try {
    target = await window.siteNest.resolveSearchInput(query, engineId);
  } catch {
    // The open action will surface the validated error when the user confirms it.
  }
  if (target?.kind === "url") {
    items.push(globalResult("直接打开网址", "direct-url", `打开 ${target.url}`, "临时网页，不会自动收藏", "网址", () => openGeneralInput(query, { disposition: "new" })));
  } else if (target?.kind === "external") {
    items.push(globalResult(
      "外部应用",
      "external-protocol",
      `请求打开 ${target.protocol} 外部应用`,
      "执行前将显示系统确认，不会创建页签",
      "确认",
      () => openGeneralInput(query, { disposition: "new" }),
    ));
  }
  const engine = searchEngineById(engineId);
  items.push(globalResult("互联网搜索", "internet-search", `使用 ${engine.name} 搜索：${query}`, "仅在点击或按 Enter 后联网", engine.name, () => openGeneralInput(query, { engineId: engine.id, forceSearch: true, disposition: "new" })));
  return items;
}

function renderGlobalSearchItems(items) {
  globalSearchItems = items;
  globalSearchSelectedIndex = Math.min(globalSearchSelectedIndex, Math.max(0, items.length - 1));
  dom.globalSearchResults.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "global-search-empty";
    empty.textContent = "输入关键词或网址开始搜索";
    dom.globalSearchResults.appendChild(empty);
    return;
  }
  let group = "";
  items.forEach((item, index) => {
    if (item.group !== group) {
      group = item.group;
      const heading = document.createElement("div");
      heading.className = "global-search-group-title";
      heading.textContent = group;
      dom.globalSearchResults.appendChild(heading);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = `global-search-result${index === globalSearchSelectedIndex ? " is-selected" : ""}`;
    button.dataset.searchResultIndex = String(index);
    button.id = `global-search-option-${index}`;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(index === globalSearchSelectedIndex));
    const icon = document.createElement("span");
    icon.className = "global-search-result-icon";
    icon.textContent = item.source.slice(0, 2);
    const copy = document.createElement("span");
    copy.className = "global-search-result-copy";
    const title = document.createElement("strong");
    title.textContent = item.title;
    const detail = document.createElement("small");
    detail.textContent = item.detail;
    copy.append(title, detail);
    const source = document.createElement("span");
    source.className = "global-search-result-source";
    source.textContent = item.source;
    button.append(icon, copy, source);
    button.addEventListener("mousemove", () => {
      if (globalSearchSelectedIndex !== index) {
        globalSearchSelectedIndex = index;
        updateGlobalSearchSelection();
      }
    });
    button.addEventListener("focus", () => {
      globalSearchSelectedIndex = index;
      updateGlobalSearchSelection();
    });
    button.addEventListener("click", () => void executeGlobalSearchItem(index));
    dom.globalSearchResults.appendChild(button);
  });
  updateGlobalSearchSelection();
}

function updateGlobalSearchSelection() {
  dom.globalSearchResults.querySelectorAll("[data-search-result-index]").forEach((button, index) => {
    button.classList.toggle("is-selected", index === globalSearchSelectedIndex);
    button.setAttribute("aria-selected", String(index === globalSearchSelectedIndex));
  });
  if (globalSearchItems.length) dom.globalSearchInput.setAttribute("aria-activedescendant", `global-search-option-${globalSearchSelectedIndex}`);
  else dom.globalSearchInput.removeAttribute("aria-activedescendant");
}

function globalSearchKey() {
  return JSON.stringify([dom.globalSearchInput.value.trim(), dom.globalSearchEngine.value]);
}

function invalidateGlobalSearch() {
  window.clearTimeout(globalSearchDebounceTimer);
  globalSearchSequence += 1;
  globalSearchReadyKey = null;
  globalSearchSelectedIndex = 0;
  renderGlobalSearchItems([]);
  dom.globalSearchInput.removeAttribute("aria-activedescendant");
  dom.globalSearchResults.setAttribute("aria-busy", "true");
  dom.globalSearchResults.firstElementChild.textContent = globalSearchComposing ? "输入完成后显示搜索结果" : "正在更新搜索结果…";
}

async function refreshGlobalSearch() {
  if (!globalSearchOpen || globalSearchComposing) return;
  invalidateGlobalSearch();
  const sequence = globalSearchSequence;
  const key = globalSearchKey();
  const items = await buildGlobalSearchItems(dom.globalSearchInput.value.trim(), dom.globalSearchEngine.value);
  if (globalSearchOpen && sequence === globalSearchSequence && key === globalSearchKey() && !globalSearchComposing) {
    globalSearchReadyKey = key;
    dom.globalSearchResults.removeAttribute("aria-busy");
    renderGlobalSearchItems(items);
  }
}

async function executeGlobalSearchItem(index = globalSearchSelectedIndex) {
  if (!globalSearchOpen || globalSearchComposing) return;
  if (globalSearchReadyKey !== globalSearchKey()) {
    const pending = dom.globalSearchResults.querySelector(".global-search-empty");
    if (pending) pending.textContent = "正在更新搜索结果，请稍候再按 Enter";
    return;
  }
  const item = globalSearchItems[index];
  if (!item) return;
  closeGlobalSearchPalette({ resume: false, restoreFocus: false });
  await item.execute();
}

function openGlobalSearchPalette(prefill = "") {
  if (globalSearchOpen) return;
  globalSearchOpen = true;
  globalSearchPreviousFocus = document.activeElement;
  window.siteNest?.hideBrowser();
  dom.globalSearchPalette.hidden = false;
  dom.globalSearchPalette.classList.add("is-open");
  window.QiyeModals?.opened(dom.globalSearchPalette);
  dom.globalSearchInput.setAttribute("aria-expanded", "true");
  dom.globalSearchInput.value = String(prefill || "");
  dom.globalSearchEngine.value = searchState.settings.defaultSearchEngineId;
  globalSearchSelectedIndex = 0;
  void refreshGlobalSearch();
  window.setTimeout(() => {
    if (!globalSearchOpen || window.QiyeModals?.top() !== dom.globalSearchPalette) return;
    dom.globalSearchInput.focus();
    dom.globalSearchInput.select();
  }, 20);
}

function closeGlobalSearchPalette(options = {}) {
  if (!globalSearchOpen) return;
  globalSearchOpen = false;
  globalSearchComposing = false;
  globalSearchReadyKey = null;
  globalSearchSequence += 1;
  window.clearTimeout(globalSearchDebounceTimer);
  dom.globalSearchPalette.hidden = true;
  dom.globalSearchPalette.classList.remove("is-open");
  window.QiyeModals?.closed(dom.globalSearchPalette, { restoreFocus: options.restoreFocus !== false });
  dom.globalSearchInput.setAttribute("aria-expanded", "false");
  dom.globalSearchInput.removeAttribute("aria-activedescendant");
  dom.globalSearchResults.removeAttribute("aria-busy");
  globalSearchItems = [];
  dom.globalSearchResults.replaceChildren();
  if (options.resume !== false) void resumeBrowserAfterModal();
  if (!window.QiyeModals && options.restoreFocus !== false) globalSearchPreviousFocus?.focus?.();
  globalSearchPreviousFocus = null;
}

function settingsSectionDefinition(sectionId) {
  return SETTINGS_SECTIONS.find((section) => section.id === sectionId) || SETTINGS_SECTIONS[0];
}

function settingsPanelCard(panelId) {
  for (const cards of settingsCardRegistry.values()) {
    const card = cards.find((item) => item.dataset.settingsPanel === panelId);
    if (card) return card;
  }
  return null;
}

function setSettingsCardExpanded(card, expanded) {
  if (!card) return;
  card.classList.toggle("is-collapsed", !expanded);
  if (card.id === "browserMemorySettings") queueMicrotask(syncBrowserResourcePolling);
  const toggle = card.querySelector(":scope > .settings-card-copy .settings-card-toggle");
  if (toggle) {
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.title = expanded ? "收起设置" : "展开设置";
  }
}

function expandSettingsPanel(panelId) {
  let card = settingsPanelCard(panelId);
  if (panelId === "zoho") card = settingsPanelCard("connections");
  if (!card) return;
  settingsCardRegistry.get(activeSettingsSection)?.forEach((item) => setSettingsCardExpanded(item, item === card));
  expandedSettingsPanel = panelId;
  if (panelId === "zoho") mountZohoConfigForm();
  requestAnimationFrame(() => card.scrollIntoView({ block: "nearest", behavior: "smooth" }));
}

function dirtyPanelsForSection(sectionId) {
  return SETTINGS_SEARCH_INDEX
    .filter((item) => item.section === sectionId && dirtySettingsPanels.has(item.panel))
    .map((item) => item.title);
}

function canLeaveSettingsSection(nextSection, options = {}) {
  if (currentRoute !== "settings" || nextSection === activeSettingsSection) return true;
  const busyPanel = SETTINGS_SEARCH_INDEX.find((item) =>
    item.section === activeSettingsSection && settingsFormActions.get(item.panel)?.isBusy);
  if (busyPanel) {
    expandSettingsPanel(busyPanel.panel);
    const feedback = settingsFormActions.get(busyPanel.panel);
    requestAnimationFrame(() => {
      feedback.actions.scrollIntoView({ block: "nearest", behavior: "instant" });
      feedback.status.tabIndex = -1;
      feedback.status.focus({ preventScroll: true });
    });
    showToast("正在处理设置，请稍候", `${busyPanel.title}完成后再离开，避免错过保存结果。`);
    return false;
  }
  if (options.skipDirty) return true;
  if (activeSettingsSection === "shortcuts" && shortcutCaptureActionId) {
    if (!window.confirm("快捷键正在等待新组合。\n\n离开将停止按键录入，已有快捷键配置保持不变。确定离开吗？")) return false;
    shortcutCaptureActionId = "";
    renderShortcuts();
    settingsFormActions.get("shortcuts")?.resetBaseline({ message: "已停止快捷键录入" });
    return true;
  }
  const dirty = dirtyPanelsForSection(activeSettingsSection);
  if (!dirty.length) return true;
  return window.confirm(`${dirty.join("、")}尚未保存。\n\n建议先保存；若继续离开，输入会暂留在本次运行中，退出栖页后不会保留。\n\n确定离开吗？`);
}

function restoreSettingsNavigation() {
  dom.settingsSectionSelect.value = activeSettingsSection;
  if (currentRoute !== "settings") return;
  const hash = settingsViewHash || settingsLocationHash(activeSettingsSection, expandedSettingsPanel || "");
  if (window.location.hash !== hash) {
    window.history.replaceState({ route: "settings", section: activeSettingsSection, panel: expandedSettingsPanel || "" }, "", hash);
  }
}

async function persistSettingsSection(sectionId) {
  if (searchState.settings.settingsLastSection === sectionId) return;
  try {
    applySearchSnapshot(await window.siteNest.updateSearchSettings({ settingsLastSection: sectionId }));
  } catch {
    // The visible section remains usable even if persistence temporarily fails.
  }
}

function settingsLocationHash(sectionId, panelId = "") {
  const params = new URLSearchParams({ section: sectionId });
  if (panelId) params.set("panel", panelId);
  return `#settings?${params.toString()}`;
}

function showSettingsSection(sectionId, panelId = "", options = {}) {
  const definition = settingsSectionDefinition(sectionId);
  if (!settingsCardRegistry.has(definition.id)) return false;
  if (!options.force && !canLeaveSettingsSection(definition.id)) {
    restoreSettingsNavigation();
    return false;
  }
  activeSettingsSection = definition.id;
  dom.settingsSectionKicker.textContent = definition.kicker;
  dom.settingsSectionTitle.textContent = definition.title;
  dom.settingsSectionDescription.textContent = definition.description;
  dom.settingsPanelHost.replaceChildren(...settingsCardRegistry.get(definition.id));
  dom.settingsNavigation.querySelectorAll("button[data-settings-section]").forEach((button) => {
    const active = button.dataset.settingsSection === definition.id;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });
  dom.settingsSectionSelect.value = definition.id;
  const requestedPanel = panelId || settingsCardRegistry.get(definition.id)[0]?.dataset.settingsPanel || "";
  settingsCardRegistry.get(definition.id).forEach((card) => setSettingsCardExpanded(card, false));
  if (requestedPanel) expandSettingsPanel(requestedPanel);
  if (options.persist !== false) void persistSettingsSection(definition.id);
  if (options.pushHistory !== false && window.location.hash !== settingsLocationHash(definition.id, panelId)) {
    window.history.pushState({ route: "settings", section: definition.id, panel: panelId }, "", settingsLocationHash(definition.id, panelId));
  }
  settingsViewHash = settingsLocationHash(definition.id, panelId);
  if (definition.id === "connections") void loadZohoConnectorStatus({ preserveForm: true });
  if (definition.id === "accounts") renderGoogleSettingsStatus();
  if (definition.id === "shortcuts") void loadShortcuts();
  if (definition.id === "data") void loadContentTags();
  if (definition.id === "diagnostics") void loadUIActionAudit();
  syncBrowserResourcePolling();
  return true;
}

const UI_ACTION_AUDIT_LABELS = Object.freeze([
  ["totalActions", "总动作数"],
  ["registeredActions", "已注册"],
  ["executableActions", "可执行"],
  ["requiresConfiguration", "需要配置"],
  ["unavailableActions", "不可用"],
  ["previewActions", "预览"],
  ["missingHandlers", "缺少处理器"],
  ["invalidIpcChannels", "无效 IPC"],
  ["missingTests", "缺少测试"],
  ["keyboardInaccessible", "键盘不可达"],
]);

function renderUIActionAudit(report) {
  if (!dom.uiActionAuditMetrics) return;
  const summary = report?.summary || {};
  dom.uiActionAuditMetrics.replaceChildren(...UI_ACTION_AUDIT_LABELS.map(([key, label]) => {
    const item = document.createElement("span");
    const value = document.createElement("strong");
    value.textContent = String(summary[key] ?? 0);
    const copy = document.createElement("small");
    copy.textContent = label;
    item.append(value, copy);
    return item;
  }));
  const errors = Number(summary.errorCount) || 0;
  const warnings = Number(summary.warningCount) || 0;
  dom.uiActionAuditStatus.textContent = errors ? `${errors} 个错误` : warnings ? `${warnings} 个提醒` : "审计通过";
  dom.uiActionAuditStatus.className = `status-pill${errors ? " status-pill--error" : " status-pill--ready"}`;
  dom.uiActionAuditScope.textContent = report?.scope?.externalWebContentsScanned
    ? "外部网页扫描：异常开启"
    : `外部网页扫描：否 · ${report?.scope?.scannedFiles?.length || 0} 个栖页源文件`;
  dom.uiActionAuditFindings.replaceChildren();
  const findings = Array.isArray(report?.findings) ? report.findings : [];
  if (!findings.length) {
    const empty = document.createElement("p");
    empty.className = "ui-action-audit-empty";
    empty.textContent = "没有发现假按钮、无效 IPC、缺失处理器或键盘访问问题。";
    dom.uiActionAuditFindings.appendChild(empty);
    return;
  }
  findings.slice(0, 80).forEach((finding) => {
    const row = document.createElement("div");
    row.className = `ui-action-audit-finding ui-action-audit-finding--${finding.severity || "warning"}`;
    const title = document.createElement("strong");
    title.textContent = `${finding.ruleId || "finding"} · ${finding.actionId || finding.controlId || "未命名控件"}`;
    const detail = document.createElement("small");
    detail.textContent = `${finding.file || "<registry>"}${finding.line ? `:${finding.line}` : ""} · ${finding.message || ""}`;
    row.append(title, detail);
    dom.uiActionAuditFindings.appendChild(row);
  });
}

async function loadUIActionAudit() {
  if (!dom.refreshUIActionAudit || typeof window.siteNest?.auditUIActions !== "function") return;
  if (dom.refreshUIActionAudit.disabled) return;
  dom.refreshUIActionAudit.disabled = true;
  dom.refreshUIActionAudit.setAttribute("aria-busy", "true");
  dom.uiActionAuditStatus.textContent = "审计中";
  dom.uiActionAuditStatus.className = "status-pill";
  try {
    renderUIActionAudit(await window.siteNest.auditUIActions());
  } catch (error) {
    dom.uiActionAuditStatus.textContent = "审计失败";
    dom.uiActionAuditStatus.className = "status-pill status-pill--error";
    dom.uiActionAuditFindings.textContent = window.QiyeErrorFeedback.describe(error, {
      fallback: "界面动作检查未完成", nextStep: "请点击“重新检查”重试",
    });
    dom.refreshUIActionAudit.textContent = "重新检查";
  } finally {
    dom.refreshUIActionAudit.disabled = false;
    dom.refreshUIActionAudit.removeAttribute("aria-busy");
  }
}

function initializeSettingsArchitecture() {
  const cards = Array.from(dom.settingsPanelHost.children).filter((element) => element.matches(".settings-card[data-settings-section]"));
  settingsCardRegistry = new Map();
  cards.forEach((card) => {
    const sectionId = card.dataset.settingsSection;
    if (!settingsCardRegistry.has(sectionId)) settingsCardRegistry.set(sectionId, []);
    settingsCardRegistry.get(sectionId).push(card);
    const titleRow = card.querySelector(":scope > .settings-card-copy > .settings-title-row");
    if (titleRow && !titleRow.querySelector(".settings-card-toggle")) {
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "settings-card-toggle";
      toggle.setAttribute("aria-expanded", "false");
      toggle.title = "展开设置";
      toggle.appendChild(createIconElement("chevron-down"));
      toggle.addEventListener("click", () => {
        const collapsed = card.classList.contains("is-collapsed");
        settingsCardRegistry.get(activeSettingsSection)?.forEach((item) => setSettingsCardExpanded(item, item === card && collapsed));
        expandedSettingsPanel = collapsed ? card.dataset.settingsPanel : null;
      });
      titleRow.appendChild(toggle);
    }
    setSettingsCardExpanded(card, false);
  });
  initializeSettingsFormActions();
  dom.settingsPanelHost.replaceChildren();
  SETTINGS_SECTIONS.filter((section) => settingsCardRegistry.has(section.id)).forEach((section) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.settingsSection = section.id;
    button.append(createIconElement(section.icon), document.createTextNode(section.title));
    button.addEventListener("click", () => showSettingsSection(section.id));
    dom.settingsNavigation.appendChild(button);
    const option = document.createElement("option");
    option.value = section.id;
    option.textContent = section.title;
    dom.settingsSectionSelect.appendChild(option);
  });
  showSettingsSection("general", "", { persist: false, pushHistory: false, force: true });
}

function initializeSettingsFormActions() {
  const definitions = [
    ['translation', dom.translationConfigForm, dom.translationConfigForm?.querySelector('button[type="submit"]'), () => { dom.translationApiKey.value = ''; renderTranslationSettings(true); }],
    ['companion', dom.companionEnabledSetting?.closest('.settings-card-copy'), dom.saveCompanionSettings, () => renderCompanionSettings(true)],
    ['notifications', dom.taskRemindersEnabled?.closest('.settings-card-copy'), dom.saveTaskSettingsButton, () => renderTaskSettings(true)],
    ['memory', dom.browserMemoryMode?.closest('.settings-card-copy'), dom.saveBrowserMemorySettings, () => renderBrowserMemorySettings(browserLifecycleState, true)],
  ];
  for (const [panel, container, saveButton, reset] of definitions) {
    const actions = saveButton?.closest('.translation-form-actions');
    if (!container || !actions) continue;
    // Long explanations belong above the pinned actions, so narrow windows keep
    // enough room for the fields and the save status.
    [...actions.querySelectorAll(':scope > .settings-inline-note')].forEach(note => actions.before(note));
    const controller = window.QiyeFormActions.bind(container, {
      actions, saveButton, reset,
      ignore: field => field.id === 'companionMemorySearch',
      onDirty: dirty => dirty ? dirtySettingsPanels.add(panel) : dirtySettingsPanels.delete(panel),
    });
    settingsFormActions.set(panel, controller);
  }
  const shortcutCard = settingsPanelCard('shortcuts');
  if (shortcutCard) {
    const actions = shortcutCard.querySelector('.shortcut-reset-actions');
    const retry = document.createElement('button');
    retry.type = 'button'; retry.className = 'primary-button compact-button'; retry.id = 'retryShortcutSave';
    retry.textContent = '重试修改'; retry.hidden = true;
    retry.addEventListener('click', () => { if (pendingShortcutChange) void saveShortcutChange(pendingShortcutChange); });
    actions.prepend(retry);
    settingsFormActions.set('shortcuts', window.QiyeFormActions.bind(shortcutCard.querySelector('.settings-card-copy'), {
      actions, ignore: () => true, read: () => pendingShortcutChange || shortcutCaptureActionId,
      reset: () => { pendingShortcutChange = null; shortcutCaptureActionId = ''; retry.hidden = true; renderShortcuts(); },
      onDirty: dirty => dirty ? dirtySettingsPanels.add('shortcuts') : dirtySettingsPanels.delete('shortcuts'),
    }));
  }
}

function renderSettingsSearchResults() {
  const query = dom.settingsSearchInput.value.trim().toLocaleLowerCase("zh-CN");
  dom.settingsSearchResults.replaceChildren();
  if (!query) {
    dom.settingsSearchResults.hidden = true;
    return;
  }
  const matches = SETTINGS_SEARCH_INDEX.filter((item) =>
    `${item.title} ${item.description}`.toLocaleLowerCase("zh-CN").includes(query) &&
    settingsCardRegistry.has(item.section));
  dom.settingsSearchResults.hidden = false;
  if (!matches.length) {
    const empty = document.createElement("div");
    empty.className = "global-search-empty";
    empty.textContent = "没有匹配的已实现设置";
    dom.settingsSearchResults.appendChild(empty);
    return;
  }
  matches.slice(0, 10).forEach((item) => {
    const section = settingsSectionDefinition(item.section);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "settings-search-result";
    const copy = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = item.title;
    const detail = document.createElement("small");
    detail.textContent = item.description;
    copy.append(title, detail);
    const path = document.createElement("span");
    path.textContent = `${section.title} →`;
    button.append(copy, path);
    button.addEventListener("click", () => {
      if (!showSettingsSection(item.section, item.panel)) return;
      dom.settingsSearchInput.value = "";
      dom.settingsSearchResults.hidden = true;
    });
    dom.settingsSearchResults.appendChild(button);
  });
}

function renderGoogleSettingsStatus() {
  if (!dom.googleSettingsStatus) return;
  const driveStatus = googleSyncState.drive?.status || googleSyncState.status;
  const ready = ["ready", "synced"].includes(driveStatus);
  const failed = ["permissionDenied", "apiDisabled", "testUserRequired", "networkError", "error"].includes(driveStatus);
  dom.googleSettingsStatus.textContent = ready ? "同步就绪" : googleSyncState.signedIn ? "仅账号已登录" : failed ? "同步失败" : "未连接";
  dom.googleSettingsStatus.className = `status-pill${ready ? " status-pill--ready" : failed ? " status-pill--error" : ""}`;
  dom.googleSyncModuleSettings?.querySelectorAll("[data-google-sync-module]").forEach((input) => {
    input.checked = appState.uiSettings?.googleSync?.[input.dataset.googleSyncModule] === true ||
      (input.dataset.googleSyncModule !== "notifications" && appState.uiSettings?.googleSync?.[input.dataset.googleSyncModule] !== false);
  });
}

function eventAccelerator(event) {
  if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return "";
  const modifiers = [];
  const modPressed = shortcutSnapshot.platform === "macos" ? event.metaKey : event.ctrlKey;
  if (modPressed) modifiers.push("Mod");
  if (event.ctrlKey && shortcutSnapshot.platform === "macos") modifiers.push("Ctrl");
  if (event.altKey) modifiers.push("Alt");
  if (event.shiftKey) modifiers.push("Shift");
  if (event.metaKey && shortcutSnapshot.platform !== "macos") modifiers.push("Meta");
  const key = event.key === " " ? "Space"
    : event.key.length === 1 ? event.key.toUpperCase()
      : event.key;
  return [...modifiers, key].join("+");
}

async function loadShortcuts() {
  if (typeof window.siteNest?.getShortcuts !== "function") return shortcutSnapshot;
  if (settingsFormActions.get('shortcuts')?.isBusy || pendingShortcutChange || shortcutCaptureActionId) return shortcutSnapshot;
  shortcutSnapshot = await window.siteNest.getShortcuts();
  renderShortcuts();
  return shortcutSnapshot;
}

function shortcutBindingsVisible() {
  const query = String(dom.shortcutSearchInput?.value || "").trim().toLocaleLowerCase("zh-CN");
  const category = dom.shortcutCategoryFilter?.value || "";
  return (shortcutSnapshot.bindings || []).filter((binding) =>
    (!category || binding.category === category) &&
    (!dom.shortcutModifiedOnly?.checked || !binding.isDefault) &&
    (!query || `${binding.label} ${binding.description} ${binding.displayAccelerator} ${binding.category}`.toLocaleLowerCase("zh-CN").includes(query)));
}

function shortcutButton(label, className, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

async function updateShortcutBinding(actionId, patch) {
  return saveShortcutChange({ kind: 'update', actionId, patch: { ...patch } });
}

async function saveShortcutChange(change) {
  const feedback = settingsFormActions.get('shortcuts');
  if (feedback?.isBusy) return;
  pendingShortcutChange = change;
  feedback?.refresh();
  if (feedback && !feedback.begin()) return;
  const retry = settingsPanelCard('shortcuts')?.querySelector('#retryShortcutSave');
  if (retry) retry.hidden = true;
  try {
    const { actionId, patch } = change;
    let result = change.kind === 'reset'
      ? await window.siteNest.resetShortcuts({ platform: shortcutSnapshot.platform, ...change.options })
      : await window.siteNest.updateShortcut({ actionId, platform: shortcutSnapshot.platform, ...patch });
    if (result?.requiresResolution) {
      const conflict = result.conflictBindings?.[0];
      const replace = window.confirm(`该快捷键已用于：${conflict?.label || conflict?.actionId || "其他动作"}\n\n确定替换原快捷键吗？选择取消会保留原配置。`);
      if (!replace) {
        pendingShortcutChange = null; shortcutCaptureActionId = '';
        renderShortcuts(); feedback?.saved('已取消修改，保留原快捷键'); return;
      }
      result = await window.siteNest.updateShortcut({ actionId, platform: shortcutSnapshot.platform, ...patch, replaceConflict: true });
    }
    shortcutSnapshot = result;
    dirtySettingsPanels.delete("shortcuts");
    shortcutCaptureActionId = "";
    pendingShortcutChange = null;
    renderShortcuts();
    feedback?.saved('快捷键已保存');
  } catch (error) {
    shortcutCaptureActionId = '';
    renderShortcuts();
    const retained = change.kind === 'update' ? `本次组合${change.patch.accelerator || '（清除）'}仍保留，可按其他组合重新修改` : '本次恢复默认操作尚未完成，已有配置仍在';
    feedback?.failed(error, { fallback: '快捷键修改未完成', retained, nextStep: '检查冲突后点击“重试修改”。' });
    if (retry) retry.hidden = false;
  }
}

function beginShortcutCapture(actionId) {
  if (settingsFormActions.get('shortcuts')?.isBusy) return;
  pendingShortcutChange = null;
  shortcutCaptureActionId = actionId;
  dirtySettingsPanels.add("shortcuts");
  renderShortcuts();
  const feedback = settingsFormActions.get('shortcuts');
  feedback?.refresh();
  if (feedback) feedback.status.textContent = '未保存 · 请按新的组合，Esc 取消';
  settingsPanelCard('shortcuts')?.querySelector('#retryShortcutSave')?.setAttribute('hidden', '');
}

function renderShortcuts() {
  if (!dom.shortcutGroupList) return;
  dom.shortcutPlatformStatus.textContent = { windows: "Windows", macos: "macOS", linux: "Linux" }[shortcutSnapshot.platform] || shortcutSnapshot.platform;
  const selectedCategory = dom.shortcutCategoryFilter.value;
  dom.shortcutCategoryFilter.replaceChildren(new Option("全部分类", ""), ...(shortcutSnapshot.categories || []).map((category) => new Option(category, category)));
  dom.shortcutCategoryFilter.value = (shortcutSnapshot.categories || []).includes(selectedCategory) ? selectedCategory : "";
  const visible = shortcutBindingsVisible();
  const modified = (shortcutSnapshot.bindings || []).filter((item) => !item.isDefault).length;
  dom.shortcutSummary.textContent = `${shortcutSnapshot.bindings?.length || 0} 个真实动作 · 已修改 ${modified} 个 · 冲突 ${shortcutSnapshot.conflicts?.length || 0} 个`;
  dom.shortcutGroupList.replaceChildren();
  for (const category of shortcutSnapshot.categories || []) {
    const bindings = visible.filter((item) => item.category === category);
    if (!bindings.length) continue;
    const group = document.createElement("details");
    group.className = "shortcut-group";
    group.open = true;
    const summary = document.createElement("summary");
    summary.textContent = `${category} · ${bindings.length}`;
    group.append(summary);
    const list = document.createElement("div");
    list.className = "shortcut-list";
    for (const binding of bindings) {
      const row = document.createElement("div");
      row.className = "shortcut-row";
      row.dataset.shortcutActionId = binding.actionId;
      if (!binding.isDefault) row.classList.add("is-modified");
      const copy = document.createElement("div");
      copy.className = "shortcut-row-copy";
      const titleRow = document.createElement("div");
      titleRow.className = "shortcut-row-title";
      const title = document.createElement("strong");
      title.textContent = binding.label;
      const modified = document.createElement("span");
      modified.className = `shortcut-modified-state${binding.isDefault ? "" : " is-modified"}`;
      modified.textContent = binding.isDefault ? "默认" : "已修改";
      const detail = document.createElement("small");
      detail.textContent = `${binding.description} · ${binding.scope}${shortcutCaptureActionId === binding.actionId ? " · Esc 取消 · Backspace 清除" : ""}`;
      titleRow.append(title, modified);
      copy.append(titleRow, detail);
      const capture = shortcutButton(
        shortcutCaptureActionId === binding.actionId ? "请按下新的快捷键" : (binding.displayAccelerator || "未设置"),
        "shortcut-capture-button",
        () => beginShortcutCapture(binding.actionId),
      );
      capture.setAttribute("aria-label", `编辑 ${binding.label} 快捷键`);
      const enabled = document.createElement("label");
      enabled.className = "shortcut-enabled";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = binding.enabled;
      checkbox.addEventListener("change", () => void updateShortcutBinding(binding.actionId, { accelerator: binding.accelerator, enabled: checkbox.checked }));
      enabled.append(checkbox, document.createTextNode("启用"));
      const actions = document.createElement("div");
      actions.className = "shortcut-row-actions";
      actions.append(
        shortcutButton("清除", "text-button text-button--quiet", () => void updateShortcutBinding(binding.actionId, { accelerator: "", enabled: true })),
        shortcutButton("恢复默认", "text-button text-button--quiet", () => void saveShortcutChange({ kind: 'reset', options: { actionId: binding.actionId } })),
      );
      row.append(copy, capture, enabled, actions);
      list.append(row);
    }
    group.append(list);
    dom.shortcutGroupList.append(group);
  }
  if (!visible.length) {
    const empty = document.createElement("p");
    empty.className = "shortcut-empty";
    empty.textContent = "没有符合当前筛选条件的快捷键。";
    dom.shortcutGroupList.append(empty);
  }
}

function captureShortcutKey(event) {
  if (!shortcutCaptureActionId) return false;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (settingsFormActions.get('shortcuts')?.isBusy) return true;
  if (event.key === "Escape") {
    shortcutCaptureActionId = "";
    pendingShortcutChange = null;
    dirtySettingsPanels.delete("shortcuts");
    renderShortcuts();
    settingsFormActions.get('shortcuts')?.resetBaseline({ message: '已取消修改' });
    return true;
  }
  if (event.key === "Backspace") {
    void updateShortcutBinding(shortcutCaptureActionId, { accelerator: "", enabled: true });
    return true;
  }
  const accelerator = eventAccelerator(event);
  if (accelerator) void updateShortcutBinding(shortcutCaptureActionId, { accelerator, enabled: true });
  return true;
}

async function executeShortcutAction(actionId) {
  const activeTab = activeBrowserTab(browserSnapshot);
  if (actionId === "search.open" || actionId === "tab.new") openGlobalSearchPalette();
  else if (actionId === "browser.focus-address") { dom.addressInput.focus(); dom.addressInput.select(); }
  else if (actionId === "settings.open") navigateTo("settings");
  else if (actionId === "sidebar.toggle") applySidebarCollapsed(!dom.appShell.classList.contains("is-sidebar-collapsed"));
  else if (["browser.back", "browser.forward", "browser.reload"].includes(actionId)) await window.siteNest.browserAction(actionId.split(".")[1]);
  else if (actionId === "session.close" && activeTab) await closeBrowserTab(activeTab.tabId);
  else if (actionId === "tab.restore-closed") await restoreRecentlyClosedBrowserTab();
  else if (actionId === "tab.duplicate" && activeTab) await duplicateExistingBrowserTab(activeTab.tabId);
  else if (["tab.next", "tab.previous"].includes(actionId) && browserSnapshot.tabs?.length > 1) {
    const index = browserSnapshot.tabs.findIndex((item) => item.tabId === browserSnapshot.activeTabId);
    const offset = actionId === "tab.next" ? 1 : -1;
    const target = browserSnapshot.tabs[(index + offset + browserSnapshot.tabs.length) % browserSnapshot.tabs.length];
    await activateBrowserTab(target.tabId);
  } else if (actionId.startsWith("workspace.")) await switchWorkspace(actionId.slice("workspace.".length));
  else if (actionId === "home.open") navigateTo("home");
  else if (actionId === "task.quick-create") { if (navigateTo("plan")) openTaskModal(); }
  else if (actionId === "plan.open") navigateTo("plan");
  else if (actionId === "timeline.quick-create") { if (navigateTo("plan")) { currentTaskView = "timeline"; renderPlan(); openTimelineEventModal(); } }
  else if (actionId === "automation.open") navigateTo("automations");
  else if (actionId === "page-actions.open") setPageActionPanelOpen(true);
  else if (actionId === "translation.page") await window.siteNest.showTranslationPageMenu();
  else if (actionId === "companion.expand") navigateTo("conversations");
  else if (actionId === "companion.ai.summarize") showToast("小序交互暂未开放", "顶部与右下角图标当前仅展示状态，交互内容等待确认");
  else if (actionId === "google.sync") await runGoogleSyncAction("sync");
  else throw new Error("当前界面没有这个动作的可执行入口");
}

function invokeConfiguredShortcut(actionId, accelerator) {
  const binding = (shortcutSnapshot.bindings || []).find((item) =>
    item.actionId === actionId && item.enabled && item.accelerator && item.accelerator === accelerator);
  if (!binding) return false;
  void window.siteNest.dispatchShortcut({ actionId, accelerator, platform: shortcutSnapshot.platform, context: { route: currentRoute, hasBrowser: Boolean(currentSite) } }).then(async (result) => {
    if (!result?.ok) {
      if (["SHORTCUT_DISABLED", "SHORTCUT_BINDING_MISMATCH"].includes(result?.errorCode)) return;
      throw new Error(result?.message || "快捷键当前不可用");
    }
    await executeShortcutAction(result.actionId);
  }).catch((error) => showToast("快捷键执行失败", googleSyncErrorMessage(error, "当前无法执行该动作"), "error"));
  return true;
}

function dispatchConfiguredShortcut(event) {
  if (shortcutCaptureActionId || event.defaultPrevented) return false;
  const accelerator = eventAccelerator(event);
  const binding = (shortcutSnapshot.bindings || []).find((item) => item.enabled && item.accelerator === accelerator);
  if (!binding) return false;
  if (event.repeat) {
    event.preventDefault();
    return true;
  }
  const editable = event.target.closest?.("input, textarea, select, [contenteditable='true']");
  if (editable && !["search.open", "browser.focus-address"].includes(binding.actionId)) return false;
  if (document.querySelector(".modal-backdrop.is-open") && binding.scope !== "modal") return false;
  event.preventDefault();
  invokeConfiguredShortcut(binding.actionId, accelerator);
  return true;
}

const CONTENT_TAG_OBJECT_LABELS = Object.freeze({
  task: "日程",
  habit: "习惯",
  timeline: "时间线",
  site: "站点",
  userScript: "用户脚本",
});

const CONTENT_TAG_API_METHODS = Object.freeze({
  get: ["getContentTags", "get"],
  saveGroup: ["saveContentTagGroup", "saveGroup"],
  deleteGroup: ["deleteContentTagGroup", "deleteGroup"],
  saveTag: ["saveContentTag", "saveTag"],
  deleteTag: ["deleteContentTag", "deleteTag"],
  saveAlias: ["saveContentTagAlias", "saveAlias"],
  deleteAlias: ["deleteContentTagAlias", "deleteAlias"],
  previewMerge: ["previewContentTagMerge", "previewMerge"],
  merge: ["mergeContentTags", "merge"],
  undoMerge: ["undoLastContentTagMerge", "undoMerge"],
  setObjectTags: ["setContentObjectTags", "setObjectTags"],
});

function resolveContentTagApiMethod(operation) {
  const names = CONTENT_TAG_API_METHODS[operation] || [];
  const providers = [window.siteNest, window.qiye?.contentTags].filter(Boolean);
  for (const provider of providers) {
    for (const name of names) {
      if (typeof provider[name] === "function") return provider[name].bind(provider);
    }
  }
  return null;
}

async function callContentTagApi(operation, ...args) {
  const method = resolveContentTagApiMethod(operation);
  if (!method) throw new Error("当前版本尚未提供内容标签数据接口");
  return method(...args);
}

function normalizeContentTagSnapshot(value = {}) {
  const source = value?.snapshot || value?.state || value || {};
  const groups = source.groups || source.contentTagGroups || value.groups || value.contentTagGroups || [];
  const tags = source.tags || source.contentTags || value.tags || value.contentTags || [];
  const aliases = source.aliases || source.contentTagAliases || value.aliases || value.contentTagAliases || [];
  const mergeRecords = source.mergeRecords || source.contentTagMergeRecords || value.mergeRecords || value.contentTagMergeRecords || [];
  const referenceCounts = value.referenceCounts || value.usage || source.referenceCounts || source.usage || { byTagId: {} };
  return {
    groups: Array.isArray(groups) ? groups : [],
    tags: Array.isArray(tags) ? tags : [],
    aliases: Array.isArray(aliases) ? aliases : [],
    mergeRecords: Array.isArray(mergeRecords) ? mergeRecords : [],
    referenceCounts: referenceCounts && typeof referenceCounts === "object" ? referenceCounts : { byTagId: {} },
  };
}

function activeContentTagGroups() {
  return contentTagState.groups.filter((group) => !group.deletedAt);
}

function activeContentTags() {
  return contentTagState.tags.filter((tag) => !tag.deletedAt);
}

function contentTagAliases(tagId) {
  return contentTagState.aliases.filter((alias) => alias.tagId === tagId);
}

function contentTagReferenceSummary(tagId) {
  const record = contentTagState.referenceCounts?.byTagId?.[tagId] || {};
  return {
    objectCount: Number(record.objectCount) || 0,
    referenceCount: Number(record.referenceCount) || 0,
    byType: record.byType && typeof record.byType === "object" ? record.byType : {},
  };
}

function parseTagIdsValue(value) {
  if (Array.isArray(value)) return Array.from(new Set(value.map(String).filter(Boolean)));
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? Array.from(new Set(parsed.map(String).filter(Boolean))) : [];
  } catch {
    return String(value || "").split(",").map((item) => item.trim()).filter(Boolean);
  }
}

function pickerForKey(key) {
  return document.querySelector(`[data-content-tag-picker="${CSS.escape(String(key || ""))}"]`);
}

function tagIdsForPicker(key) {
  const picker = pickerForKey(key);
  if (!picker) return [];
  const checked = Array.from(picker.querySelectorAll('input[type="checkbox"][data-content-tag-id]:checked'))
    .map((input) => input.dataset.contentTagId)
    .filter(Boolean);
  if (checked.length) return Array.from(new Set(checked));
  return parseTagIdsValue(picker.querySelector('input[type="hidden"]')?.value);
}

function renderContentTagPicker(key, selectedTagIds) {
  const picker = pickerForKey(key);
  if (!picker) return;
  const hidden = picker.querySelector('input[type="hidden"]');
  const host = picker.querySelector(".content-tag-picker-options");
  const empty = picker.querySelector(".content-tag-picker-empty");
  const selected = new Set(parseTagIdsValue(selectedTagIds ?? hidden?.value));
  if (hidden) hidden.value = JSON.stringify(Array.from(selected));
  host?.replaceChildren();
  const tags = activeContentTags();
  if (empty) empty.hidden = tags.length > 0;
  if (!host || !tags.length) return;
  const groups = new Map(activeContentTagGroups().map((group) => [group.id, group]));
  tags
    .slice()
    .sort((left, right) => {
      const leftGroup = groups.get(left.groupId)?.sortOrder ?? Number.MAX_SAFE_INTEGER;
      const rightGroup = groups.get(right.groupId)?.sortOrder ?? Number.MAX_SAFE_INTEGER;
      return leftGroup - rightGroup || String(left.canonicalName).localeCompare(String(right.canonicalName), "zh-CN");
    })
    .forEach((tag) => {
      const label = document.createElement("label");
      label.className = "content-tag-choice";
      label.dataset.accent = tag.accentKey || "neutral";
      label.title = groups.get(tag.groupId)?.name ? `${groups.get(tag.groupId).name} · ${tag.canonicalName}` : tag.canonicalName;
      const input = document.createElement("input");
      input.type = "checkbox";
      input.dataset.contentTagId = tag.id;
      input.checked = selected.has(tag.id);
      input.addEventListener("change", () => {
        if (hidden) hidden.value = JSON.stringify(Array.from(host.querySelectorAll('input[data-content-tag-id]:checked')).map((item) => item.dataset.contentTagId));
      });
      const dot = document.createElement("span");
      dot.className = "content-tag-dot";
      const name = document.createElement("span");
      name.textContent = tag.canonicalName;
      label.append(input, dot, name);
      host.appendChild(label);
    });
}

function renderAllContentTagPickers() {
  document.querySelectorAll("[data-content-tag-picker]").forEach((picker) => {
    renderContentTagPicker(picker.dataset.contentTagPicker, picker.querySelector('input[type="hidden"]')?.value || "[]");
  });
}

function populateContentTagSelect(select, selectedValue = "", includeEmpty = false) {
  if (!select) return;
  select.replaceChildren();
  if (includeEmpty) {
    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = "未分组";
    select.appendChild(empty);
  }
  const groups = activeContentTagGroups();
  if (select === dom.contentTagGroup) {
    groups.forEach((group) => {
      const option = document.createElement("option");
      option.value = group.id;
      option.textContent = group.name;
      select.appendChild(option);
    });
  } else {
    const groupMap = new Map(groups.map((group) => [group.id, group.name]));
    activeContentTags().forEach((tag) => {
      const option = document.createElement("option");
      option.value = tag.id;
      option.textContent = `${groupMap.get(tag.groupId) ? `${groupMap.get(tag.groupId)} · ` : ""}${tag.canonicalName}`;
      select.appendChild(option);
    });
  }
  select.value = selectedValue || (includeEmpty ? "" : select.options[0]?.value || "");
}

function openContentTagGroupModal(group = null) {
  dom.contentTagGroupForm.reset();
  dom.contentTagGroupModalTitle.textContent = group ? "编辑标签分组" : "新增标签分组";
  dom.contentTagGroupId.value = group?.id || "";
  dom.contentTagGroupName.value = group?.name || "";
  dom.contentTagGroupIcon.value = group?.iconKey || "folder";
  dom.contentTagGroupSortOrder.value = String(group?.sortOrder || 0);
  dom.deleteContentTagGroupButton.classList.toggle("is-hidden", !group);
  openModal(dom.contentTagGroupModal);
}

function openContentTagModal(tag = null, groupId = "") {
  dom.contentTagForm.reset();
  dom.contentTagModalTitle.textContent = tag ? "编辑内容标签" : "新增内容标签";
  dom.contentTagId.value = tag?.id || "";
  dom.contentTagName.value = tag?.canonicalName || "";
  populateContentTagSelect(dom.contentTagGroup, tag?.groupId || groupId, true);
  dom.contentTagAccent.value = tag?.accentKey || "neutral";
  dom.contentTagDescription.value = tag?.description || "";
  dom.deleteContentTagButton.classList.toggle("is-hidden", !tag);
  openModal(dom.contentTagModal);
}

function openContentTagAliasModal(tag, alias = null) {
  if (!tag) return;
  dom.contentTagAliasForm.reset();
  dom.contentTagAliasModalTitle.textContent = alias ? "编辑明确别名" : "添加明确别名";
  dom.contentTagAliasId.value = alias?.id || "";
  populateContentTagSelect(dom.contentTagAliasTag, tag.id);
  dom.contentTagAliasTag.disabled = Boolean(alias);
  dom.contentTagAliasName.value = alias?.alias || "";
  dom.deleteContentTagAliasButton.classList.toggle("is-hidden", !alias);
  openModal(dom.contentTagAliasModal);
}

function createContentTagRow(tag) {
  const row = document.createElement("article");
  row.className = "content-tag-row";
  row.dataset.accent = tag.accentKey || "neutral";
  const marker = document.createElement("span");
  marker.className = "content-tag-color";
  const copy = document.createElement("div");
  copy.className = "content-tag-row-copy";
  const title = document.createElement("strong");
  title.textContent = tag.canonicalName;
  const description = document.createElement("small");
  description.textContent = tag.description || "没有说明";
  const aliases = document.createElement("div");
  aliases.className = "content-tag-alias-list";
  contentTagAliases(tag.id).forEach((alias) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "content-tag-alias-chip";
    button.textContent = alias.alias;
    button.title = "编辑明确别名";
    button.addEventListener("click", () => openContentTagAliasModal(tag, alias));
    aliases.appendChild(button);
  });
  const addAlias = document.createElement("button");
  addAlias.type = "button";
  addAlias.className = "content-tag-alias-chip content-tag-alias-chip--add";
  addAlias.textContent = "+ 别名";
  addAlias.addEventListener("click", () => openContentTagAliasModal(tag));
  aliases.appendChild(addAlias);
  copy.append(title, description, aliases);
  const references = contentTagReferenceSummary(tag.id);
  const usage = document.createElement("div");
  usage.className = "content-tag-reference-count";
  const total = document.createElement("strong");
  total.textContent = `${references.objectCount} 个对象`;
  const typeSummary = Object.entries(references.byType)
    .filter(([, count]) => Number(count) > 0)
    .map(([type, count]) => `${CONTENT_TAG_OBJECT_LABELS[type] || type} ${count}`)
    .join(" · ");
  const detail = document.createElement("small");
  detail.textContent = typeSummary || "暂无引用";
  usage.append(total, detail);
  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "icon-button content-tag-edit";
  edit.title = "编辑标签";
  edit.setAttribute("aria-label", `编辑标签 ${tag.canonicalName}`);
  edit.appendChild(createIconElement("edit"));
  edit.addEventListener("click", () => openContentTagModal(tag));
  row.append(marker, copy, usage, edit);
  return row;
}

function renderContentTags() {
  if (!dom.contentTagGroupList) return;
  const groups = activeContentTagGroups();
  const tags = activeContentTags();
  dom.contentTagTotal.textContent = `${tags.length} 个标签`;
  dom.contentTagsStatus.textContent = contentTagState.loading
    ? "正在读取本地内容标签…"
    : contentTagState.error
      ? contentTagState.error
      : `${groups.length} 个分组 · ${contentTagState.aliases.length} 个明确别名`;
  dom.contentTagsStatus.classList.toggle("is-error", Boolean(contentTagState.error));
  dom.mergeContentTagsButton.disabled = tags.length < 2;
  const latestMerge = contentTagState.mergeRecords
    .filter((record) => !record.undoneAt)
    .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))[0];
  dom.undoContentTagMergeButton.disabled = !latestMerge;
  dom.undoContentTagMergeButton.title = latestMerge ? `撤销 ${new Date(latestMerge.createdAt).toLocaleString("zh-CN")} 的合并` : "没有可撤销的合并";
  dom.contentTagGroupList.replaceChildren();
  if (!groups.length && !tags.length) {
    const empty = document.createElement("div");
    empty.className = "content-tags-empty";
    empty.innerHTML = "<strong>还没有内容标签</strong><small>先创建分组或直接新增标签；正式界面不会自动生成标签或同义词。</small>";
    dom.contentTagGroupList.appendChild(empty);
    renderAllContentTagPickers();
    return;
  }
  const groupBuckets = [
    ...groups.map((group) => ({ group, tags: tags.filter((tag) => tag.groupId === group.id) })),
    { group: null, tags: tags.filter((tag) => !groups.some((group) => group.id === tag.groupId)) },
  ].filter((bucket) => bucket.group || bucket.tags.length);
  groupBuckets.forEach(({ group, tags: groupTags }) => {
    const section = document.createElement("section");
    section.className = "content-tag-group";
    const header = document.createElement("header");
    const heading = document.createElement("div");
    heading.append(createIconElement(group?.iconKey || "tag"));
    const title = document.createElement("strong");
    title.textContent = group?.name || "未分组";
    const count = document.createElement("small");
    count.textContent = `${groupTags.length} 个标签`;
    heading.append(title, count);
    const actions = document.createElement("div");
    const add = document.createElement("button");
    add.type = "button";
    add.className = "text-button text-button--quiet";
    add.textContent = "新增标签";
    add.addEventListener("click", () => openContentTagModal(null, group?.id || ""));
    actions.appendChild(add);
    if (group) {
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "icon-button";
      edit.title = "编辑分组";
      edit.setAttribute("aria-label", `编辑分组 ${group.name}`);
      edit.appendChild(createIconElement("edit"));
      edit.addEventListener("click", () => openContentTagGroupModal(group));
      actions.appendChild(edit);
    }
    header.append(heading, actions);
    const list = document.createElement("div");
    list.className = "content-tag-list";
    if (groupTags.length) groupTags.forEach((tag) => list.appendChild(createContentTagRow(tag)));
    else {
      const empty = document.createElement("small");
      empty.className = "content-tag-group-empty";
      empty.textContent = "这个分组还没有标签";
      list.appendChild(empty);
    }
    section.append(header, list);
    dom.contentTagGroupList.appendChild(section);
  });
  renderAllContentTagPickers();
}

function applyContentTagSnapshot(snapshot = {}) {
  contentTagState = { ...contentTagState, ...normalizeContentTagSnapshot(snapshot), loading: false, error: "" };
  renderContentTags();
  if (currentRoute === "automations" && currentAutomationTab === "scripts") renderUserScripts();
}

async function loadContentTags(options = {}) {
  if (contentTagState.loading) return;
  const method = resolveContentTagApiMethod("get");
  if (!method) {
    contentTagState = { ...contentTagState, loading: false, error: "内容标签数据接口尚未配置" };
    renderContentTags();
    return;
  }
  contentTagState = { ...contentTagState, loading: true, error: "" };
  if (!options.silent) renderContentTags();
  try {
    applyContentTagSnapshot(await method());
  } catch (error) {
    contentTagState = { ...contentTagState, loading: false, error: error?.message || "无法读取内容标签" };
    renderContentTags();
  }
}

async function openContentTagSettings() {
  if (!navigateTo("settings?section=data&panel=content-tags")) return;
  await loadContentTags({ silent: true });
  dom.contentTagsSettingsCard?.scrollIntoView({ block: "start", behavior: "smooth" });
}

async function applyContentTagMutation(operation, payload, successTitle) {
  const result = await callContentTagApi(operation, payload);
  const normalized = normalizeContentTagSnapshot(result);
  if (normalized.groups.length || normalized.tags.length || operation === "deleteTag" || operation === "deleteGroup") {
    applyContentTagSnapshot(result);
  } else {
    await loadContentTags({ silent: true });
  }
  if (successTitle) showToast(successTitle, "内容标签已保存在本机");
  return result;
}

function resetContentTagMergePreview() {
  pendingContentTagMergePreview = null;
  dom.contentTagMergePreview.hidden = true;
  dom.contentTagMergePreview.replaceChildren();
  dom.confirmContentTagMergeRow.hidden = true;
  dom.confirmContentTagMerge.checked = false;
  dom.executeContentTagMergeButton.disabled = true;
}

function selectedContentTagMergeInput() {
  return {
    targetTagId: dom.contentTagMergeTarget.value,
    sourceTagIds: Array.from(dom.contentTagMergeSources.querySelectorAll('input[type="checkbox"]:checked')).map((input) => input.value),
  };
}

function syncContentTagMergeSources() {
  const targetId = dom.contentTagMergeTarget.value;
  dom.contentTagMergeSources.querySelectorAll('input[type="checkbox"]').forEach((input) => {
    input.disabled = input.value === targetId;
    if (input.disabled) input.checked = false;
  });
  resetContentTagMergePreview();
}

function openContentTagMergeModal() {
  const tags = activeContentTags();
  if (tags.length < 2) return;
  populateContentTagSelect(dom.contentTagMergeTarget, tags[0]?.id || "");
  dom.contentTagMergeSources.replaceChildren();
  tags.forEach((tag) => {
    const label = document.createElement("label");
    label.className = "content-tag-merge-source";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = tag.id;
    input.addEventListener("change", resetContentTagMergePreview);
    const name = document.createElement("span");
    name.textContent = tag.canonicalName;
    label.append(input, name);
    dom.contentTagMergeSources.appendChild(label);
  });
  syncContentTagMergeSources();
  openModal(dom.contentTagMergeModal);
}

function renderContentTagMergePreview(preview) {
  const sourceNames = (preview.sourceTags || []).map((tag) => tag.canonicalName).join("、");
  const targetName = preview.targetTag?.canonicalName || activeContentTags().find((tag) => tag.id === preview.targetTagId)?.canonicalName || "目标标签";
  const heading = document.createElement("strong");
  heading.textContent = `${sourceNames} → ${targetName}`;
  const summary = document.createElement("p");
  summary.textContent = `将改写 ${Number(preview.affectedObjectCount) || 0} 个对象中的 ${Number(preview.affectedReferenceCount) || 0} 处引用；来源标签会保留为明确别名并软删除。`;
  const usage = document.createElement("p");
  usage.textContent = `来源标签当前 ${Number(preview.sourceUsage?.referenceCount) || 0} 处引用；目标标签当前 ${Number(preview.targetUsage?.referenceCount) || 0} 处引用。`;
  const types = document.createElement("div");
  types.className = "content-tag-merge-type-counts";
  Object.entries(preview.affectedByType || {}).forEach(([type, count]) => {
    const item = document.createElement("span");
    item.textContent = `${CONTENT_TAG_OBJECT_LABELS[type] || type} ${Number(count) || 0}`;
    types.appendChild(item);
  });
  const note = document.createElement("small");
  note.textContent = "合并不根据名称推断；这里只处理你明确选择的标签。合并后可撤销最近一次操作。";
  dom.contentTagMergePreview.replaceChildren(heading, summary, usage, types, note);
  dom.contentTagMergePreview.hidden = false;
  dom.confirmContentTagMergeRow.hidden = false;
}

function openContentObjectTagsModal(objectType, object, label = "") {
  if (!object?.id) return;
  dom.contentObjectTagType.value = objectType;
  dom.contentObjectTagId.value = object.id;
  dom.contentObjectTagsModalTitle.textContent = `${label || CONTENT_TAG_OBJECT_LABELS[objectType] || "对象"}内容标签`;
  renderContentTagPicker("object", object.tagIds || []);
  openModal(dom.contentObjectTagsModal);
}

function bindZohoConfigEvents() {
  if (!dom.zohoConfigForm || zohoFormEventsBound) return;
  zohoFormEventsBound = true;
  const feedback = window.QiyeFormActions.bind(dom.zohoConfigForm, {
    actions: dom.zohoConfigForm.querySelector('.connector-form-actions'),
    saveButton: document.getElementById('saveZohoConfig'),
    reset: async () => { await loadZohoConnectorStatus({ forceForm: true, throwOnError: true }); },
    onDirty: dirty => dirty ? dirtySettingsPanels.add('zoho') : dirtySettingsPanels.delete('zoho'),
  });
  settingsFormActions.set('zoho', feedback);
  dom.zohoConfigForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!feedback.begin()) return;
    try {
      const result = await window.siteNest.configureConnector("zoho-desk", {
        displayName: dom.zohoDisplayName.value,
        orgId: dom.zohoOrgId.value,
        apiBase: dom.zohoApiBase.value,
        webBaseUrl: dom.zohoWebBase.value,
        lookbackDays: Number(dom.zohoLookbackDays.value),
        slaWarningHours: Number(dom.zohoSlaWarningHours.value),
      });
      if (!result?.ok) throw new Error(result?.error?.message || "无法保存 Zoho 配置");
      if (result.state) appState = result.state;
      dirtySettingsPanels.delete("zoho");
      await loadZohoConnectorStatus({ forceForm: true });
      feedback.saved();
      showToast("Zoho 配置已保存", "OAuth Client Secret 仍只保存在桌面端安全存储中");
    } catch (error) {
      feedback.failed(error, { fallback: 'Zoho 配置保存未完成', nextStep: '检查组织 ID 与地址后点击“重试保存”。' });
    }
  });
  dom.connectZohoButton.addEventListener("click", async () => {
    if (feedback.isBusy) return;
    if (feedback.isDirty) { showToast('请先保存当前配置', '保存修改后，再连接 Zoho Desk'); return; }
    dom.connectZohoButton.disabled = true;
    dom.connectZohoButton.textContent = "等待授权…";
    try {
      const result = await window.siteNest.connectConnector("zoho-desk");
      if (!result?.ok) throw new Error(result?.error?.message || "Zoho 授权未完成");
      dirtySettingsPanels.delete("zoho");
      await loadZohoConnectorStatus();
      await loadZohoDashboard({ refresh: true });
      showToast("Zoho Desk 已连接", "只读工单数据已开始同步");
    } catch (error) {
      showToast("Zoho Desk 连接失败", error?.message || "请检查 OAuth 配置", "error");
      await loadZohoConnectorStatus({ preserveForm: true });
    } finally {
      dom.connectZohoButton.disabled = false;
      dom.connectZohoButton.textContent = zohoConnectorStatus?.connected ? "重新授权" : "连接 Zoho Desk";
    }
  });
  dom.disconnectZohoButton.addEventListener("click", async () => {
    if (feedback.isBusy) return;
    if (!window.confirm("确定断开 Zoho Desk 吗？\n\n本地安全凭据和工单缓存会被清理，现有网页登录会话不会被清空。")) return;
    try {
      const result = await window.siteNest.disconnectConnector("zoho-desk");
      if (!result?.ok) throw new Error(result?.error?.message || "无法断开 Zoho Desk");
      zohoDashboard = null;
      await loadZohoConnectorStatus();
      renderAll();
      showToast("Zoho Desk 已断开", "网页 Cookie 与已打开会话未被清理");
    } catch (error) {
      showToast("无法断开 Zoho Desk", error?.message || "请稍后重试", "error");
    }
  });
}

function mountZohoConfigForm() {
  let created = false;
  if (!dom.zohoConfigForm) {
    created = true;
    dom.zohoConfigMount.appendChild(dom.zohoConfigTemplate.content.cloneNode(true));
    dom.zohoConfigForm = document.getElementById("zohoConfigForm");
    dom.zohoDisplayName = document.getElementById("zohoDisplayName");
    dom.zohoOrgId = document.getElementById("zohoOrgId");
    dom.zohoApiBase = document.getElementById("zohoApiBase");
    dom.zohoWebBase = document.getElementById("zohoWebBase");
    dom.zohoLookbackDays = document.getElementById("zohoLookbackDays");
    dom.zohoSlaWarningHours = document.getElementById("zohoSlaWarningHours");
    dom.zohoOAuthConfigState = document.getElementById("zohoOAuthConfigState");
    dom.zohoOAuthConfigPath = document.getElementById("zohoOAuthConfigPath");
    dom.connectZohoButton = document.getElementById("connectZohoButton");
    dom.disconnectZohoButton = document.getElementById("disconnectZohoButton");
    bindZohoConfigEvents();
    mountIcons(dom.zohoConfigMount);
  }
  dom.zohoConfigMount.hidden = false;
  dom.toggleZohoConfig.setAttribute("aria-expanded", "true");
  dom.toggleZohoConfig.textContent = "收起";
  void loadZohoConnectorStatus({ preserveForm: !created || dirtySettingsPanels.has("zoho") });
}

function toggleZohoConfigForm(forceOpen = null) {
  const shouldOpen = forceOpen === null ? dom.zohoConfigMount.hidden : Boolean(forceOpen);
  if (shouldOpen) {
    mountZohoConfigForm();
  } else {
    dom.zohoConfigMount.hidden = true;
    dom.toggleZohoConfig.setAttribute("aria-expanded", "false");
    dom.toggleZohoConfig.textContent = "配置";
  }
}

function hostFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url || "未知网站";
  }
}

function colorFromString(value) {
  const colors = ["#5b7cfa", "#16a085", "#ec7a5c", "#9b6bdc", "#d39b32", "#3e7e91"];
  let hash = 0;
  for (const character of String(value || "")) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  return colors[Math.abs(hash) % colors.length];
}

function shortName(value) {
  const clean = String(value || "").trim();
  const ascii = clean.match(/[A-Za-z0-9]+/g);
  if (ascii?.length) {
    return ascii
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
  }
  return Array.from(clean || "页")[0];
}

function workspaces() {
  const stored = Array.isArray(appState.workspaces) ? appState.workspaces : [];
  const byId = new Map(stored.filter((item) => item?.id).map((item) => [String(item.id), item]));
  for (const fallback of FALLBACK_WORKSPACES) {
    if (!byId.has(fallback.id)) byId.set(fallback.id, fallback);
  }
  return Array.from(byId.values()).sort(
    (left, right) => (Number(left.sortOrder) || 0) - (Number(right.sortOrder) || 0),
  );
}

function activeWorkspaceId() {
  const candidate = String(appState.activeWorkspaceId || "personal");
  return workspaces().some((workspace) => workspace.id === candidate) ? candidate : "personal";
}

function workspaceById(workspaceId) {
  return workspaces().find((workspace) => workspace.id === String(workspaceId || "")) ||
    FALLBACK_WORKSPACES[0];
}

function workspaceName(workspaceId) {
  return workspaceById(workspaceId).name || "个人";
}

function siteWorkspaceId(site) {
  return String(site?.workspaceId || "personal");
}

function sitesForWorkspace(workspaceId = activeWorkspaceId()) {
  return appState.sites.filter((site) => siteWorkspaceId(site) === workspaceId);
}

function defaultSiteKind(workspaceId = activeWorkspaceId()) {
  return workspaceId === "work" ? "workApp" : "normal";
}

function tabGroupsForWorkspaceState(workspaceId, source = appState.tabGroups) {
  return (Array.isArray(source) ? source : [])
    .filter((group) => group.workspaceId === workspaceId && !group.deletedAt)
    .sort((left, right) => Number(left.sortOrder) - Number(right.sortOrder) || String(left.createdAt).localeCompare(String(right.createdAt)));
}

function tabGroupById(groupId) {
  return (appState.tabGroups || []).find((group) => group.id === groupId && !group.deletedAt) || null;
}

function emptyBrowserSnapshot(workspaceId = activeWorkspaceId()) {
  return {
    workspaceId,
    siteId: null,
    activeTabId: null,
    tabs: [],
    tabGroups: tabGroupsForWorkspaceState(workspaceId),
    hasOpenPage: false,
    title: "",
    url: "",
    currentURL: null,
    loading: false,
    canGoBack: false,
    canGoForward: false,
    zoomFactor: 1,
    securityState: "unknown",
    error: "",
    siteIssue: "",
  };
}

function normalizeWorkspaceBrowserState(value, workspaceId = activeWorkspaceId()) {
  const persisted = appState.workspaceBrowserStates?.[workspaceId] || {};
  const incoming = value && typeof value === "object" ? value : {};
  const rawTabs = Array.isArray(incoming.tabs)
    ? incoming.tabs
    : Array.isArray(persisted.tabs)
      ? persisted.tabs
      : [];
  const tabs = rawTabs
    .filter((tab) => tab && (tab.tabId || tab.id))
    .map((tab) => ({
      tabId: String(tab.tabId || tab.id),
      sessionId: String(tab.sessionId || tab.tabId || tab.id),
      workspaceId: String(tab.workspaceId || workspaceId),
      siteId: tab.siteId ? String(tab.siteId) : null,
      browserProfileId: String(tab.browserProfileId || "default"),
      partition: String(tab.partition || ""),
      title: String(tab.title || ""),
      url: String(tab.url || tab.currentURL || ""),
      normalizedUrl: String(tab.normalizedUrl || tab.url || tab.currentURL || ""),
      favicon: tab.favicon || null,
      createdAt: tab.createdAt || tab.updatedAt || null,
      lastActiveAt: tab.lastActiveAt || tab.updatedAt || null,
      loadingState: tab.loadingState || (tab.loading ? "loading" : "idle"),
      errorState: tab.errorState || null,
      reliableContext: tab.reliableContext || null,
      loading: Boolean(tab.loading),
      detached: Boolean(tab.detached),
      active: Boolean(tab.active),
      allowDuplicate: tab.allowDuplicate === true,
      keepRunning: tab.keepRunning === true,
      webContentsId: Number.isSafeInteger(Number(tab.webContentsId)) && Number(tab.webContentsId) > 0 ? Number(tab.webContentsId) : null,
      tabGroupId: tab.tabGroupId ? String(tab.tabGroupId) : null,
      groupSortOrder: Number.isFinite(Number(tab.groupSortOrder)) ? Number(tab.groupSortOrder) : 0,
      lifecycleState: String(tab.lifecycleState || ""),
      audible: tab.audible === true,
      muted: tab.muted === true,
    }));
  const rawGroups = Array.isArray(incoming.tabGroups)
    ? incoming.tabGroups
    : tabGroupsForWorkspaceState(workspaceId);
  const tabGroups = rawGroups
    .filter((group) => group && group.id && !group.deletedAt && String(group.workspaceId || workspaceId) === String(workspaceId))
    .map((group, index) => ({
      id: String(group.id),
      workspaceId: String(group.workspaceId || workspaceId),
      name: String(group.name || "未命名分组"),
      colorKey: String(group.colorKey || "pine"),
      iconKey: String(group.iconKey || "folder"),
      collapsed: group.collapsed === true,
      sortOrder: Number.isFinite(Number(group.sortOrder)) ? Number(group.sortOrder) : index,
      lastActiveSessionId: group.lastActiveSessionId ? String(group.lastActiveSessionId) : null,
      createdAt: group.createdAt || null,
      updatedAt: group.updatedAt || null,
      deletedAt: null,
    }))
    .sort((left, right) => left.sortOrder - right.sortOrder);
  const validGroupIds = new Set(tabGroups.map((group) => group.id));
  tabs.forEach((tab) => {
    if (!validGroupIds.has(tab.tabGroupId)) tab.tabGroupId = null;
  });
  const requestedActiveTabId = Object.prototype.hasOwnProperty.call(incoming, "activeTabId")
    ? incoming.activeTabId
    : persisted.activeTabId;
  const activeTabId = tabs.some((tab) => tab.tabId === String(requestedActiveTabId || ""))
    ? String(requestedActiveTabId)
    : tabs.find((tab) => tab.active)?.tabId || tabs[0]?.tabId || null;
  const activeTab = tabs.find((tab) => tab.tabId === activeTabId) || null;
  const currentURL = incoming.currentURL ?? incoming.url ??
    (!activeTab?.detached ? activeTab?.url : null) ?? persisted.currentURL ?? null;
  const siteId = Object.prototype.hasOwnProperty.call(incoming, "siteId")
    ? incoming.siteId
    : (!activeTab?.detached ? activeTab?.siteId : null) ?? persisted.activeSiteId ?? null;
  const hasOpenPage = incoming.hasOpenPage === undefined
    ? Boolean(currentURL && !activeTab?.detached)
    : Boolean(incoming.hasOpenPage);
  return {
    ...emptyBrowserSnapshot(workspaceId),
    ...incoming,
    workspaceId: String(incoming.workspaceId || workspaceId),
    activeTabId,
    tabs,
    tabGroups,
    siteId: hasOpenPage && siteId ? String(siteId) : null,
    hasOpenPage,
    currentURL: hasOpenPage ? currentURL : null,
    url: hasOpenPage ? String(incoming.url || currentURL || "") : "",
  };
}

function siteForWorkspaceBrowserState(value) {
  const snapshot = normalizeWorkspaceBrowserState(value, value?.workspaceId || activeWorkspaceId());
  if (!snapshot.hasOpenPage) return null;
  const stored = snapshot.siteId
    ? appState.sites.find(
      (site) => site.id === snapshot.siteId && siteWorkspaceId(site) === snapshot.workspaceId,
    )
    : null;
  if (stored) return stored;
  const url = snapshot.currentURL || snapshot.url;
  if (!url) return null;
  return {
    id: snapshot.siteId || `workspace-browser:${snapshot.workspaceId}`,
    workspaceId: snapshot.workspaceId,
    name: snapshot.title || hostFromUrl(url) || `${workspaceName(snapshot.workspaceId)}空间网页`,
    shortName: shortName(snapshot.title || hostFromUrl(url)),
    url,
    color: colorFromString(url),
    siteKind: "normal",
    openMode: "internal",
    transient: true,
  };
}

function activeBrowserTab(value = browserSnapshot) {
  const tabs = Array.isArray(value?.tabs) ? value.tabs : [];
  return tabs.find((tab) => tab.tabId === value?.activeTabId) || tabs.find((tab) => tab.active) || tabs[0] || null;
}

function browserStateFromResult(result) {
  if (result?.browserState && typeof result.browserState === "object") return result.browserState;
  return result && typeof result === "object" ? result : null;
}

function detachedTabWindowBounds(anchor = {}) {
  const screenLeft = Number(window.screen?.availLeft) || 0;
  const screenTop = Number(window.screen?.availTop) || 0;
  const screenWidth = Number(window.screen?.availWidth) || window.outerWidth || 1200;
  const screenHeight = Number(window.screen?.availHeight) || window.outerHeight || 800;
  const width = Math.max(720, Math.min(1120, (window.outerWidth || 1200) - 120));
  const height = Math.max(520, Math.min(820, (window.outerHeight || 800) - 100));
  const proposedX = Number(anchor.screenX) || (window.screenX || screenLeft) + 76;
  const proposedY = Number(anchor.screenY) || (window.screenY || screenTop) + 64;
  return {
    x: Math.round(Math.max(screenLeft, Math.min(screenLeft + screenWidth - width, proposedX - 150))),
    y: Math.round(Math.max(screenTop, Math.min(screenTop + screenHeight - height, proposedY - 24))),
    width: Math.round(width),
    height: Math.round(height),
  };
}

function updateBrowserTabContentState(value = browserSnapshot) {
  const snapshot = normalizeWorkspaceBrowserState(value, value?.workspaceId || activeWorkspaceId());
  const activeTab = activeBrowserTab(snapshot);
  const noAttachedTab = !snapshot.hasOpenPage;
  dom.browserPage.classList.toggle("has-no-attached-tab", noAttachedTab && snapshot.tabs.length > 0);
  dom.webviewPlaceholderSpinner.classList.toggle("is-hidden", noAttachedTab);
  dom.webviewPlaceholderIcon.classList.toggle("is-hidden", !noAttachedTab);
  dom.webviewPlaceholderTitle.textContent = noAttachedTab && snapshot.tabs.length
    ? "当前标签已在独立窗口打开"
    : "正在连接网页";
  dom.webviewPlaceholderDetail.textContent = noAttachedTab && snapshot.tabs.length
    ? "点击独立标签可聚焦窗口，也可以使用“合回”按钮返回栖页主窗口。"
    : "浏览视图会立即显示，网页内容将渐进载入";
  dom.pageActionsButton.disabled = noAttachedTab;
  dom.browserMoreMenu.disabled = !activeTab;
  dom.browserMoreMenu.dataset.tabId = activeTab?.tabId || "";
  const audioVisible = Boolean(activeTab && (activeTab.audible || activeTab.muted));
  dom.browserAudioButton.classList.toggle("is-hidden", !audioVisible);
  dom.browserAudioButton.disabled = !activeTab;
  dom.browserAudioButton.dataset.tabId = activeTab?.tabId || "";
  dom.browserAudioButton.title = activeTab?.muted ? "取消静音当前页" : "静音当前页";
  dom.browserAudioButton.setAttribute("aria-label", dom.browserAudioButton.title);
  const audioIcon = dom.browserAudioButton.querySelector("[data-icon]");
  if (audioIcon) {
    audioIcon.dataset.icon = activeTab?.muted ? "muted" : "volume";
    audioIcon.dataset.iconMounted = "true";
    audioIcon.innerHTML = iconMarkup(audioIcon.dataset.icon);
  }
  if (noAttachedTab && activeTab) {
    dom.browserBack.disabled = true;
    dom.browserForward.disabled = true;
    dom.addressField.classList.remove("is-loading");
    dom.addressInput.value = activeTab.url || "";
    dom.browserSiteLogo.textContent = shortName(activeTab.title || hostFromUrl(activeTab.url));
    dom.browserSiteLogo.style.setProperty("--site-color", colorFromString(activeTab.url));
    dom.browserSiteName.textContent = activeTab.title || hostFromUrl(activeTab.url) || "独立窗口标签";
    dom.browserSiteName.title = activeTab.title || activeTab.url || "";
    dom.browserSiteStatus.textContent = "独立窗口";
  }
}

function commitTabOrganizationResult(result) {
  const next = browserStateFromResult(result?.browserState || result);
  if (next) handleBrowserState(next);
  return next;
}

function tabGroupFormActions() {
  return window.QiyeFormActions.bind(dom.tabGroupModal, {
    actions: dom.tabGroupForm.querySelector(".modal-actions"),
    saveButton: dom.tabGroupForm.querySelector('[type="submit"]'),
    cancelButton: dom.tabGroupForm.querySelector("[data-close-modal]"),
    read: () => ({ id: dom.tabGroupId.value, workspaceId: dom.tabGroupWorkspaceId.value,
      tabIds: dom.tabGroupTabIds.value, name: dom.tabGroupName.value,
      colorKey: dom.tabGroupColor.value, iconKey: dom.tabGroupIcon.value }),
    dirtyMessage: "有未提交的修改",
  });
}

function openTabGroupModal(options = {}) {
  const actions = tabGroupFormActions();
  if (actions.isBusy) return false;
  const group = options.group || null;
  dom.tabGroupModalTitle.textContent = group ? "编辑页签组" : "新建页签组";
  dom.tabGroupId.value = group?.id || "";
  dom.tabGroupWorkspaceId.value = group?.workspaceId || options.workspaceId || activeWorkspaceId();
  dom.tabGroupTabIds.value = JSON.stringify(options.tabIds || []);
  dom.tabGroupName.value = group?.name || options.name || "";
  dom.tabGroupColor.value = group?.colorKey || options.colorKey || "pine";
  dom.tabGroupIcon.value = group?.iconKey || options.iconKey || "folder";
  actions.resetBaseline();
  openModal(dom.tabGroupModal);
  return true;
}

async function toggleTabGroup(group) {
  try {
    const result = await window.siteNest.updateTabGroup(group.id, { collapsed: !group.collapsed });
    commitTabOrganizationResult(result);
  } catch (error) {
    showToast("无法切换分组", error?.message || "请稍后重试", "error");
  }
}

function tabCountForGroup(groupId, workspaceId = null) {
  return allCurrentSessions().filter((session) =>
    session.tabGroupId === groupId && (!workspaceId || session.workspaceId === workspaceId),
  ).length;
}

async function mergeTabGroupWith(source, target) {
  if (!source || !target || source.id === target.id) return;
  const sourceCount = tabCountForGroup(source.id, source.workspaceId);
  const targetCount = tabCountForGroup(target.id, target.workspaceId);
  const confirmed = window.confirm(
    `将“${source.name}”（${sourceCount} 个页签）合并到“${target.name}”（${targetCount} 个页签）？\n\n页签会移动到目标组末尾，网页不会重新加载。`,
  );
  if (!confirmed) return;
  try {
    const result = await window.siteNest.mergeTabGroups(source.id, target.id);
    commitTabOrganizationResult(result);
    showToast("分组已合并", "网页、会话编号和浏览身份均保持不变；可在组菜单撤销一次");
  } catch (error) {
    showToast("无法合并分组", error?.message || "请稍后重试", "error");
  }
}

async function undoLastTabGroupMerge() {
  try {
    commitTabOrganizationResult(await window.siteNest.undoTabGroupMerge());
    showToast("已撤销上次分组合并");
  } catch (error) {
    showToast("无法撤销分组合并", error?.message || "没有可撤销的操作", "error");
  }
}

async function executeTabGroupContextAction(group, action) {
  if (!group?.id || !action) return;
  if (action === "edit") {
    openTabGroupModal({ group });
    return;
  }
  if (action === "toggle") {
    await toggleTabGroup(group);
    return;
  }
  if (action === "ungroup") {
    commitTabOrganizationResult(await window.siteNest.ungroupTabGroup(group.id));
    return;
  }
  if (action.startsWith("merge-group:")) {
    const target = tabGroupById(action.slice("merge-group:".length));
    await mergeTabGroupWith(group, target);
    return;
  }
  if (action === "undo-merge") {
    await undoLastTabGroupMerge();
    return;
  }
  if (action === "close-group") {
    const result = await window.siteNest.closeTabGroup(group.id);
    commitTabOrganizationResult(result);
    if (!result.ok) showToast("批量关闭已停止", result.blocked?.reason || "页签受到保护", "error");
    return;
  }
  if (action === "delete-empty") {
    commitTabOrganizationResult(await window.siteNest.deleteEmptyTabGroup(group.id));
  }
}

async function openTopTabGroupContextMenu(group) {
  if (typeof window.siteNest?.showBrowserTabGroupContextMenu !== "function") {
    openTabGroupContextMenu(group);
    return;
  }
  try {
    const result = await window.siteNest.showBrowserTabGroupContextMenu(group.id);
    await executeTabGroupContextAction(group, result?.action);
  } catch (error) {
    showToast("无法打开分组菜单", error?.message || "请稍后重试", "error");
  }
}

function openTabGroupContextMenu(group, anchor = {}) {
  if (!group?.id) return;
  siteContextMenuTarget = { type: "tab-group", groupId: group.id };
  const title = document.createElement("strong");
  title.className = "app-context-menu-title";
  title.textContent = `${group.name} · ${tabCountForGroup(group.id, group.workspaceId)} 个页签`;
  const divider = document.createElement("div");
  divider.className = "app-context-menu-divider";
  const mergeTargets = tabGroupsForWorkspaceState(group.workspaceId)
    .filter((candidate) => candidate.id !== group.id);
  const buttons = [
    title,
    contextMenuButton("重命名与修改标识", "edit", () => openTabGroupModal({ group })),
    contextMenuButton(group.collapsed ? "展开分组" : "折叠分组", group.collapsed ? "chevron-right" : "chevron-down", () => toggleTabGroup(group)),
    contextMenuButton("将全部页签移出分组", "route", async () => {
      try {
        commitTabOrganizationResult(await window.siteNest.ungroupTabGroup(group.id));
      } catch (error) {
        showToast("无法移出页签", error?.message || "请稍后重试", "error");
      }
    }),
  ];
  mergeTargets.forEach((target) => buttons.push(
    contextMenuButton(`合并到“${target.name}”`, "folder", () => mergeTabGroupWith(group, target)),
  ));
  buttons.push(
    contextMenuButton("撤销上次分组合并", "arrow-left", () => undoLastTabGroupMerge()),
    divider,
    contextMenuButton("关闭分组中的页签", "close", async () => {
      try {
        const result = await window.siteNest.closeTabGroup(group.id);
        commitTabOrganizationResult(result);
        if (!result.ok) showToast("批量关闭已停止", result.blocked?.reason || "页签受到保护", "error");
      } catch (error) {
        showToast("无法关闭分组", error?.message || "请稍后重试", "error");
      }
    }, { danger: true }),
  );
  if (tabCountForGroup(group.id, group.workspaceId) === 0) {
    buttons.push(contextMenuButton("删除空分组", "trash", async () => {
      try {
        commitTabOrganizationResult(await window.siteNest.deleteEmptyTabGroup(group.id));
      } catch (error) {
        showToast("无法删除分组", error?.message || "请稍后重试", "error");
      }
    }, { danger: true }));
  }
  dom.appContextMenu.replaceChildren(...buttons);
  dom.appContextMenu.hidden = false;
  positionAppContextMenu(anchor);
}

async function openSiteGroupSuggestion(session) {
  try {
    const result = await window.siteNest.suggestSiteTabGroups(session.workspaceId);
    const suggestion = (result?.suggestions || []).find((candidate) => candidate.tabIds.includes(session.tabId));
    if (!suggestion) {
      showToast("没有可分组的同站点页签", "至少需要两个明确属于同一 hostname 或已配置站点家族的页签");
      return;
    }
    openTabGroupModal({
      workspaceId: session.workspaceId,
      tabIds: suggestion.tabIds,
      name: suggestion.suggestedName,
    });
  } catch (error) {
    showToast("无法分析站点分组", error?.message || "请稍后重试", "error");
  }
}

function duplicateTabStatusLabels(tab) {
  const labels = [];
  if (tab.audible) labels.push("正在播放声音");
  if (tab.downloading) labels.push("正在下载");
  if (tab.unsavedRisk) labels.push(tab.protectionReason || "可能有未保存内容");
  return labels;
}

function formatSessionLastActive(value) {
  const timestamp = Date.parse(value || "");
  if (!Number.isFinite(timestamp)) return "未知";
  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(timestamp));
}

function renderDuplicateTabsReport(report) {
  dom.duplicateTabsGroups.replaceChildren();
  dom.duplicateTabsSimilar.replaceChildren();
  const exactGroups = report?.exact || [];
  if (!exactGroups.length) {
    const empty = document.createElement("div");
    empty.className = "duplicate-tabs-empty";
    empty.textContent = "没有发现完全重复的页签。";
    dom.duplicateTabsGroups.appendChild(empty);
  }
  exactGroups.forEach((group, groupIndex) => {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "duplicate-tabs-group";
    const legend = document.createElement("legend");
    legend.textContent = `完全重复 · ${group.tabs.length} 个`;
    fieldset.appendChild(legend);
    group.tabs.forEach((tab) => {
      const label = document.createElement("label");
      label.className = `duplicate-tab-choice${tab.unsavedRisk ? " has-risk" : ""}`;
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `duplicate-keeper-${groupIndex}`;
      radio.value = tab.tabId;
      radio.checked = tab.tabId === group.recommendedKeeperId;
      const copy = document.createElement("span");
      const title = document.createElement("strong");
      title.textContent = tab.title || hostFromUrl(tab.url) || "未命名页签";
      const url = document.createElement("small");
      url.textContent = tab.url;
      const meta = document.createElement("small");
      const status = duplicateTabStatusLabels(tab);
      meta.textContent = `${tab.groupName} · 最后使用 ${formatSessionLastActive(tab.lastActiveAt)}${status.length ? ` · ${status.join(" · ")}` : ""}`;
      copy.append(title, url, meta);
      label.append(radio, copy);
      fieldset.appendChild(label);
    });
    dom.duplicateTabsGroups.appendChild(fieldset);
  });
  const similar = (report?.similar || []).filter((group) => group.tabs.length > 1);
  if (similar.length) {
    const heading = document.createElement("strong");
    heading.textContent = "同站点提示（不会关闭）";
    dom.duplicateTabsSimilar.appendChild(heading);
    similar.forEach((group) => {
      const row = document.createElement("div");
      row.textContent = `${group.hostname} · ${group.tabs.length} 个不同页面`;
      dom.duplicateTabsSimilar.appendChild(row);
    });
  }
  dom.resolveDuplicateTabsButton.disabled = exactGroups.length === 0;
}

async function openDuplicateTabsDialog(workspaceId = activeWorkspaceId()) {
  try {
    duplicateTabsCurrentReport = await window.siteNest.detectDuplicateTabs(workspaceId);
    renderDuplicateTabsReport(duplicateTabsCurrentReport);
    openModal(dom.duplicateTabsModal);
  } catch (error) {
    showToast("无法检测重复页签", error?.message || "请稍后重试", "error");
  }
}

function renderBrowserTabs(value = browserSnapshot) {
  const snapshot = normalizeWorkspaceBrowserState(value, value?.workspaceId || activeWorkspaceId());
  dom.browserTabList.replaceChildren();
  const appendBrowserTab = (tab, target) => {
    const item = document.createElement("div");
    item.className = "browser-tab";
    item.dataset.browserTabId = tab.tabId;
    item.draggable = true;
    item.classList.toggle("is-active", tab.tabId === snapshot.activeTabId || tab.active);
    item.classList.toggle("is-loading", tab.loading);
    item.classList.toggle("is-detached", tab.detached);

    const main = document.createElement("button");
    main.type = "button";
    main.className = "browser-tab-main";
    main.draggable = !tab.detached;
    main.dataset.tabAction = tab.detached ? "focus" : "select";
    main.setAttribute("role", "tab");
    main.setAttribute("aria-selected", String(tab.tabId === snapshot.activeTabId || tab.active));
    main.title = tab.detached
      ? `聚焦独立窗口：${tab.title || hostFromUrl(tab.url)}`
      : tab.title || tab.url || "网页标签";
    const state = document.createElement("span");
    state.className = "browser-tab-state";
    const title = document.createElement("span");
    title.className = "browser-tab-title";
    title.textContent = tab.title || hostFromUrl(tab.url) || "新标签";
    main.append(state, title);
    if (tab.detached) {
      const detached = document.createElement("span");
      detached.className = "browser-tab-detached-label";
      detached.textContent = "独立";
      main.appendChild(detached);
    }
    main.addEventListener("click", () => {
      if (tab.detached) void focusDetachedBrowserTab(tab.tabId);
      else void activateBrowserTab(tab.tabId);
    });

    const actions = document.createElement("span");
    actions.className = "browser-tab-actions";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "browser-tab-action";
    close.dataset.tabAction = "close";
    close.title = "关闭标签";
    close.setAttribute("aria-label", "关闭标签");
    close.appendChild(createIconElement("close"));
    close.addEventListener("click", (event) => {
      event.stopPropagation();
      void closeBrowserTab(tab.tabId);
    });
    actions.append(close);
    item.append(main, actions);

    item.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void openTopTabContextMenu(
        { ...tab, workspaceId: tab.workspaceId || snapshot.workspaceId },
      );
    });

    item.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button") && !event.target.closest(".browser-tab-main")) return;
      browserTabDrag = {
        tabId: tab.tabId,
        detached: tab.detached,
        startScreenX: event.screenX,
        startScreenY: event.screenY,
        lastScreenX: event.screenX,
        lastScreenY: event.screenY,
        lastClientX: event.clientX,
        lastClientY: event.clientY,
      };
    });
    item.addEventListener("dragstart", (event) => {
      if (tab.detached || event.target.closest(".browser-tab-action")) {
        event.preventDefault();
        return;
      }
      browserTabDrag = browserTabDrag?.tabId === tab.tabId
        ? browserTabDrag
        : {
            tabId: tab.tabId,
            detached: false,
            startScreenX: event.screenX,
            startScreenY: event.screenY,
            lastScreenX: event.screenX,
            lastScreenY: event.screenY,
            lastClientX: event.clientX,
            lastClientY: event.clientY,
          };
      item.classList.add("is-dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", tab.tabId);
      event.dataTransfer.setData("application/x-site-nest-tab", tab.tabId);
    });
    item.addEventListener("drag", (event) => {
      if (!browserTabDrag || browserTabDrag.tabId !== tab.tabId) return;
      if (Number(event.screenX) !== 0 || Number(event.screenY) !== 0) {
        browserTabDrag.lastScreenX = Number(event.screenX);
        browserTabDrag.lastScreenY = Number(event.screenY);
      }
      if (Number(event.clientX) !== 0 || Number(event.clientY) !== 0) {
        browserTabDrag.lastClientX = Number(event.clientX);
        browserTabDrag.lastClientY = Number(event.clientY);
      }
    });
    item.addEventListener("dragend", (event) => {
      item.classList.remove("is-dragging");
      const drag = browserTabDrag;
      browserTabDrag = null;
      if (!drag || drag.tabId !== tab.tabId || drag.detached) return;
      if (drag.droppedInside) return;
      const endScreenX = Number(event.screenX) !== 0
        ? Number(event.screenX)
        : Number(drag.lastScreenX ?? drag.startScreenX);
      const endScreenY = Number(event.screenY) !== 0
        ? Number(event.screenY)
        : Number(drag.lastScreenY ?? drag.startScreenY);
      const distance = Math.hypot(
        endScreenX - Number(drag.startScreenX || 0),
        endScreenY - Number(drag.startScreenY || 0),
      );
      const barRect = dom.browserTabBar.getBoundingClientRect();
      const barScreenLeft = window.screenX + barRect.left;
      const barScreenTop = window.screenY + barRect.top;
      const outsideBar = endScreenX < barScreenLeft - 24 ||
        endScreenX > barScreenLeft + barRect.width + 24 ||
        endScreenY < barScreenTop - 24 ||
        endScreenY > barScreenTop + barRect.height + 32;
      const outsideWindow = endScreenX < window.screenX ||
        endScreenX > window.screenX + window.outerWidth ||
        endScreenY < window.screenY ||
        endScreenY > window.screenY + window.outerHeight;
      const pulledDown = endScreenY - Number(drag.startScreenY || 0) >= TAB_DETACH_DRAG_THRESHOLD;
      if (distance >= TAB_DETACH_DRAG_THRESHOLD && (outsideBar || outsideWindow || pulledDown)) {
        void detachBrowserTabToWindow(tab.tabId, { screenX: endScreenX, screenY: endScreenY });
      }
    });
    item.addEventListener("dragover", (event) => {
      const draggedTabId = event.dataTransfer.getData("application/x-site-nest-tab") || browserTabDrag?.tabId;
      if (!draggedTabId || draggedTabId === tab.tabId) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    });
    item.addEventListener("drop", async (event) => {
      const draggedTabId = event.dataTransfer.getData("application/x-site-nest-tab") || browserTabDrag?.tabId;
      if (!draggedTabId || draggedTabId === tab.tabId) return;
      event.preventDefault();
      event.stopPropagation();
      if (browserTabDrag) browserTabDrag.droppedInside = true;
      const dragged = snapshot.tabs.find((candidate) => candidate.tabId === draggedTabId);
      if (!dragged) return;
      try {
        if ((dragged.tabGroupId || null) !== (tab.tabGroupId || null)) {
          commitTabOrganizationResult(await window.siteNest.assignTabsToGroup(
            snapshot.workspaceId,
            [draggedTabId],
            tab.tabGroupId || null,
          ));
        }
        const orderedIds = snapshot.tabs.map((candidate) => candidate.tabId).filter((id) => id !== draggedTabId);
        const targetIndex = orderedIds.indexOf(tab.tabId);
        const rect = item.getBoundingClientRect();
        const insertAfter = event.clientX > rect.left + rect.width / 2;
        orderedIds.splice(targetIndex + (insertAfter ? 1 : 0), 0, draggedTabId);
        commitTabOrganizationResult(await window.siteNest.reorderBrowserTabs(snapshot.workspaceId, orderedIds));
      } catch (error) {
        showToast("无法移动页签", error?.message || "请稍后重试", "error");
      }
    });
    target.appendChild(item);
  };

  const groupedTabIds = new Set();
  const groups = snapshot.tabGroups || [];
  for (const group of groups) {
    const tabs = snapshot.tabs
      .filter((tab) => tab.tabGroupId === group.id)
      .sort((left, right) => left.groupSortOrder - right.groupSortOrder);
    tabs.forEach((tab) => groupedTabIds.add(tab.tabId));
    const wrapper = document.createElement("div");
    wrapper.className = `browser-tab-group color-${group.colorKey}${group.collapsed ? " is-collapsed" : ""}`;
    wrapper.dataset.tabGroupId = group.id;
    const label = document.createElement("button");
    label.type = "button";
    label.className = "browser-tab-group-label";
    label.draggable = true;
    const activeTab = tabs.find((tab) => tab.tabId === snapshot.activeTabId || tab.active);
    label.classList.toggle("is-active", Boolean(activeTab));
    label.title = activeTab
      ? `${group.name} · 当前：${activeTab.title || hostFromUrl(activeTab.url)}`
      : `${group.name} · ${tabs.length} 个页签`;
    label.append(
      createIconElement(group.iconKey || "folder"),
      document.createTextNode(group.name),
    );
    const count = document.createElement("span");
    count.textContent = String(tabs.length);
    label.append(count, createIconElement(group.collapsed ? "chevron-right" : "chevron-down"));
    label.addEventListener("click", () => void toggleTabGroup(group));
    label.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      void openTopTabGroupContextMenu(group);
    });
    label.addEventListener("dragstart", (event) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("application/x-site-nest-tab-group", group.id);
    });
    label.addEventListener("dragover", (event) => {
      const tabId = event.dataTransfer.getData("application/x-site-nest-tab") || browserTabDrag?.tabId;
      const groupId = event.dataTransfer.getData("application/x-site-nest-tab-group");
      if (tabId || (groupId && groupId !== group.id)) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      }
    });
    label.addEventListener("drop", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const tabId = event.dataTransfer.getData("application/x-site-nest-tab") || browserTabDrag?.tabId;
      if (tabId) {
        if (browserTabDrag) browserTabDrag.droppedInside = true;
        try {
          commitTabOrganizationResult(await window.siteNest.assignTabsToGroup(snapshot.workspaceId, [tabId], group.id));
        } catch (error) {
          showToast("无法加入分组", error?.message || "请稍后重试", "error");
        }
        return;
      }
      const sourceGroupId = event.dataTransfer.getData("application/x-site-nest-tab-group");
      const sourceGroup = groups.find((candidate) => candidate.id === sourceGroupId);
      if (!sourceGroup || sourceGroup.id === group.id) return;
      const rect = label.getBoundingClientRect();
      const ratio = (event.clientX - rect.left) / Math.max(1, rect.width);
      if (ratio > 0.25 && ratio < 0.75) {
        await mergeTabGroupWith(sourceGroup, group);
        return;
      }
      const orderedGroupIds = groups.map((candidate) => candidate.id).filter((id) => id !== sourceGroup.id);
      const targetIndex = orderedGroupIds.indexOf(group.id);
      orderedGroupIds.splice(targetIndex + (ratio >= 0.75 ? 1 : 0), 0, sourceGroup.id);
      try {
        commitTabOrganizationResult(await window.siteNest.reorderTabGroups(snapshot.workspaceId, orderedGroupIds));
      } catch (error) {
        showToast("无法调整分组顺序", error?.message || "请稍后重试", "error");
      }
    });
    const tabContainer = document.createElement("div");
    tabContainer.className = "browser-tab-group-tabs";
    if (!group.collapsed) tabs.forEach((tab) => appendBrowserTab(tab, tabContainer));
    wrapper.append(label, tabContainer);
    dom.browserTabList.appendChild(wrapper);
  }
  snapshot.tabs
    .filter((tab) => !groupedTabIds.has(tab.tabId))
    .forEach((tab) => appendBrowserTab(tab, dom.browserTabList));

  dom.browserTabList.ondragover = (event) => {
    if (!event.target.closest(".browser-tab, .browser-tab-group-label") && (browserTabDrag?.tabId || event.dataTransfer.getData("application/x-site-nest-tab"))) {
      event.preventDefault();
    }
  };
  dom.browserTabList.ondrop = async (event) => {
    if (event.target.closest(".browser-tab, .browser-tab-group-label")) return;
    const tabId = event.dataTransfer.getData("application/x-site-nest-tab") || browserTabDrag?.tabId;
    if (!tabId) return;
    event.preventDefault();
    if (browserTabDrag) browserTabDrag.droppedInside = true;
    try {
      commitTabOrganizationResult(await window.siteNest.assignTabsToGroup(snapshot.workspaceId, [tabId], null));
    } catch (error) {
      showToast("无法移出分组", error?.message || "请稍后重试", "error");
    }
  };
  updateBrowserTabContentState(snapshot);
  requestAnimationFrame(() => {
    dom.browserTabList.querySelector(".browser-tab.is-active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}

function commitBrowserTabResult(result) {
  applyReturnedState(result);
  const next = browserStateFromResult(result);
  if (!next) return null;
  handleBrowserState(next);
  return next;
}

async function activateBrowserTab(tabId) {
  if (typeof window.siteNest?.selectBrowserTab !== "function") {
    showToast("标签切换尚未配置", "桌面端未提供标签切换接口", "error");
    return;
  }
  try {
    const result = await window.siteNest.selectBrowserTab(tabId, browserBounds());
    commitBrowserTabResult(result);
  } catch (error) {
    showToast("无法切换标签", error?.message || "请稍后重试", "error");
  }
}

async function closeBrowserTab(tabId) {
  if (typeof window.siteNest?.closeBrowserTab !== "function") {
    showToast("标签关闭尚未配置", "桌面端未提供标签关闭接口", "error");
    return;
  }
  try {
    setPageActionPanelOpen(false);
    const result = await window.siteNest.closeBrowserTab(tabId, browserBounds());
    commitBrowserTabResult(result);
  } catch (error) {
    showToast("无法关闭标签", error?.message || "请稍后重试", "error");
  }
}

async function restoreRecentlyClosedBrowserTab(closedId = null) {
  if (typeof window.siteNest?.restoreRecentlyClosedBrowserTab !== "function") {
    showToast("页签恢复尚未配置", "桌面端未提供最近关闭页签恢复接口", "error");
    return;
  }
  try {
    return await performRecentlyClosedRestore(closedId);
  } catch (error) {
    showToast("无法恢复页签", error?.message || "没有可恢复的最近关闭页签", "error");
  }
}

async function performRecentlyClosedRestore(closedId) {
  if (!canLeaveSettingsSection(null)) return { cancelled: true };
  const initialIntent = workspacePresentationSequence;
  const freshState = await window.siteNest.getState();
  if (initialIntent !== workspacePresentationSequence) return { cancelled: true };
  appState = freshState;
  const record = closedId
    ? appState.recentlyClosedTabs?.find((item) => item.id === closedId)
    : appState.recentlyClosedTabs?.[0];
  if (!record) throw new Error("这条关闭记录已不存在，请选择其他网页。");
  if (!await prepareBrowserWorkspace(record.workspaceId)) return { cancelled: true };
  const intent = workspacePresentationSequence;
  try {
    const result = await window.siteNest.restoreRecentlyClosedBrowserTab(closedId, browserBounds());
    if (intent !== workspacePresentationSequence) {
      await reconcileSiteActionPresentation();
      return result;
    }
    applyReturnedState(result);
    renderAll();
    restoreWorkspaceBrowserPresentation(browserStateFromResult(result));
    const title = String(record.title || "").trim();
    showToast("网页已恢复", title && !/^https?:\/\/\S+$/i.test(title) ? title : hostFromUrl(record.url));
    return result;
  } catch (error) {
    if (intent !== workspacePresentationSequence) { await reconcileSiteActionPresentation(); return { cancelled: true }; }
    try {
      const state = await window.siteNest.getState();
      if (intent !== workspacePresentationSequence) return { cancelled: true };
      appState = state; renderCurrentSessions();
    } catch { /* Keep the last known list if state refresh fails. */ }
    throw error;
  }
}

async function openRecentlyClosedList() {
  closeSiteContextMenu();
  const intent = workspacePresentationSequence;
  try {
    const state = await window.siteNest.getState();
    if (intent !== workspacePresentationSequence) return;
    appState = state;
    window.QiyeRecentlyClosed?.open({
      records: () => appState.recentlyClosedTabs || [],
      workspaces: () => workspaces(),
      workspaceId: activeWorkspaceId(),
      onRestore: performRecentlyClosedRestore,
      openModal,
      closeModal,
    });
  } catch (error) {
    showToast("无法读取最近关闭的网页", error?.message || "请稍后重试", "error");
  }
}

async function detachBrowserTabToWindow(tabId, anchor = {}) {
  if (typeof window.siteNest?.detachBrowserTab !== "function") {
    showToast("独立窗口尚未配置", "桌面端未提供标签拆出接口", "error");
    return;
  }
  try {
    setPageActionPanelOpen(false);
    const result = await window.siteNest.detachBrowserTab(tabId, detachedTabWindowBounds(anchor));
    commitBrowserTabResult(result);
    showToast("标签已拆到独立窗口", "主窗口仍会保留这个标签入口");
  } catch (error) {
    showToast("无法拆出标签", error?.message || "请稍后重试", "error");
  }
}

async function reattachBrowserTab(tabId) {
  if (typeof window.siteNest?.reattachBrowserTab !== "function") {
    showToast("合回标签尚未配置", "桌面端未提供标签合回接口", "error");
    return;
  }
  try {
    const result = await window.siteNest.reattachBrowserTab(tabId, browserBounds());
    commitBrowserTabResult(result);
    showToast("标签已合回主窗口");
  } catch (error) {
    showToast("无法合回标签", error?.message || "请稍后重试", "error");
  }
}

async function focusDetachedBrowserTab(tabId) {
  if (typeof window.siteNest?.focusDetachedBrowserTab !== "function") {
    showToast("无法聚焦独立窗口", "桌面端未提供独立窗口聚焦接口", "error");
    return;
  }
  try {
    const result = await window.siteNest.focusDetachedBrowserTab(tabId);
    commitBrowserTabResult(result);
  } catch (error) {
    showToast("无法聚焦独立窗口", error?.message || "窗口可能已关闭", "error");
  }
}

function clearWorkspaceBrowserPresentation(workspaceId, options = {}) {
  setPageActionPanelOpen(false);
  currentSite = null;
  browserSnapshot = emptyBrowserSnapshot(workspaceId);
  renderBrowserTabs(browserSnapshot);
  if (options.hideNative !== false) window.siteNest?.hideBrowser();
  dom.browserPage.classList.remove("is-visible");
  dom.addressInput.value = "";
  dom.addressField.classList.remove("is-loading");
  dom.browserBack.disabled = true;
  dom.browserForward.disabled = true;
  dom.browserSiteLogo.textContent = shortName(workspaceName(workspaceId));
  dom.browserSiteName.textContent = `${workspaceName(workspaceId)}空间`;
  dom.browserSiteStatus.textContent = "尚未打开网页";
  if (options.showEmpty) {
    currentRoute = "browser-empty";
    dom.browserEmptyWorkspaceName.textContent = workspaceName(workspaceId);
    setVisibleLocalPage("browser-empty");
  } else if (options.showHome) {
    currentRoute = "sites";
    setVisibleLocalPage("sites");
  }
  updateActiveNavigation();
}

function restoreWorkspaceBrowserPresentation(value) {
  const snapshot = normalizeWorkspaceBrowserState(value, activeWorkspaceId());
  if (
    (!snapshot.hasOpenPage && !snapshot.tabs.length) ||
    snapshot.workspaceId !== activeWorkspaceId()
  ) {
    return false;
  }
  const site = snapshot.hasOpenPage ? siteForWorkspaceBrowserState(snapshot) : null;
  if (snapshot.hasOpenPage && (!site || siteWorkspaceId(site) !== activeWorkspaceId())) return false;
  currentSite = site;
  currentRoute = site ? `site:${site.id}` : "browser-tabs";
  document.querySelectorAll(".local-page").forEach((page) => page.classList.remove("is-visible"));
  dom.browserPage.classList.add("is-visible");
  if (site) {
    dom.browserSiteLogo.textContent = site.shortName || shortName(site.name);
    dom.browserSiteLogo.style.setProperty("--site-color", site.color || colorFromString(site.url));
    dom.browserSiteName.textContent = site.name || hostFromUrl(site.url);
    dom.addressInput.value = snapshot.currentURL || snapshot.url || site.url;
  }
  renderBrowserTabs(snapshot);
  handleBrowserState(snapshot);
  updateActiveNavigation();
  requestAnimationFrame(() => requestAnimationFrame(syncBrowserBounds));
  return true;
}

function applyReturnedState(result) {
  const nextState = result?.state || (result?.sites && !Array.isArray(result) ? result : null);
  if (nextState) appState = nextState;
  return nextState;
}

function normalizeAssistantList(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.assistants)) return value.assistants;
  if (Array.isArray(value?.matchedAssistants)) return value.matchedAssistants;
  if (Array.isArray(value?.items)) return value.items;
  return [];
}

function normalizeExecutionLogs(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.logs)) return value.logs;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.records)) return value.records;
  return [];
}

function siteOpenModeLabel(site) {
  return site?.openMode === "external" ? "系统浏览器" : "栖页内打开";
}

function siteKindLabel(site) {
  return site?.siteKind === "workApp" ? "工作应用" : "普通站点";
}

function formatFullDate(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(date);
}

function createIconElement(name, className = "") {
  const span = document.createElement("span");
  span.className = className;
  span.dataset.icon = name;
  span.dataset.iconMounted = "true";
  span.innerHTML = iconMarkup(name);
  return span;
}

let toastFeedback;

function showToast(title, detail = "", type = "success", options = {}) {
  toastFeedback ||= window.QiyeToastFeedback.create({ document, stack: dom.toastStack, createIcon: createIconElement });
  return toastFeedback.show(title, detail, type, options);
}

function showWorkspaceToast(title, detail = "", type = "success") {
  showToast(title, detail, type, {
    key: "workspace",
    durationMs: type === "error" ? 3200 : 1400,
  });
}

function formatGoogleSyncTime(value) {
  if (!value) return "尚未同步";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "尚未同步";
  return `上次同步 ${new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)}`;
}

function mergeGoogleSyncState(value) {
  const source = value && typeof value === "object" ? value : {};
  const sourceHasStatus = Object.prototype.hasOwnProperty.call(source, "status");
  const next = { ...googleSyncState };
  for (const key of ["configured", "signedIn", "email", "lastSyncAt", "lastRestoreAt", "remoteRevision", "localRevision", "deviceName", "oauthConfigPath", "status", "error", "errorCode", "conflict", "dataHealth", "syncRuntime", "topTone", "animated"]) {
    if (Object.prototype.hasOwnProperty.call(source, key)) next[key] = source[key];
  }
  if (source.identity && typeof source.identity === "object") next.identity = { ...(next.identity || {}), ...source.identity };
  if (source.drive && typeof source.drive === "object") next.drive = { ...(next.drive || {}), ...source.drive };
  if (source.incremental && typeof source.incremental === "object") next.incremental = { ...(next.incremental || {}), ...source.incremental };
  next.configured = Boolean(next.configured);
  next.signedIn = Boolean(next.signedIn);
  next.email = String(next.email || "");
  next.lastSyncAt = next.lastSyncAt || null;
  next.status = String(next.status || "idle");
  next.error = typeof next.error === "string"
    ? next.error
    : String(next.error?.message || "");
  if (!sourceHasStatus && Object.prototype.hasOwnProperty.call(source, "error") && !next.error) {
    next.status = "idle";
  }
  googleSyncState = next;
  return next;
}

function renderDataStatus() {
  if (!dom.dataStatusButton) return;
  const tone = googleSyncState.topTone || "neutral";
  const runtime = googleSyncState.syncRuntime || "notConfigured";
  const lastSync = formatGoogleSyncTime(googleSyncState.incremental?.lastSuccessfulSyncAt || googleSyncState.lastSyncAt)
    .replace("上次同步 ", "已同步 · ");
  const title = tone === "error"
    ? runtime === "conflict" ? "存在同步冲突\n点击查看详情" : runtime === "authRequired" ? "Google 授权已失效\n点击查看详情" : "数据或同步失败\n点击查看详情"
    : runtime === "offline" ? "数据正常\n离线，等待同步" : runtime === "notConfigured" ? "本地数据正常\nGoogle Drive 未配置" : `数据正常\n${lastSync}`;
  dom.dataStatusButton.classList.toggle("is-healthy", tone === "healthy");
  dom.dataStatusButton.classList.toggle("is-error", tone === "error");
  dom.dataStatusButton.classList.toggle("is-neutral", tone === "neutral");
  dom.dataStatusButton.classList.toggle("is-syncing", googleSyncState.animated === true);
  dom.dataStatusButton.dataset.health = tone;
  dom.dataStatusButton.title = title;
  dom.dataStatusButton.setAttribute("aria-label", title.replace("\n", "，"));
}

function googleSyncErrorMessage(error, fallback = "Google 同步操作失败") {
  const raw = String(error?.message || fallback).trim();
  return raw
    .replace(/^Error invoking remote method ['"][^'"]+['"]:\s*/i, "")
    .replace(/^Error:\s*/i, "")
    .trim() || fallback;
}

function googleSyncBusyCopy() {
  return {
    import: "正在安全导入 OAuth 配置…",
    "sign-in": "正在连接 Google…",
    sync: "正在同步栖页数据…",
    restore: "正在从云端恢复…",
    test: "正在测试 Drive 连接…",
    conflict: "正在处理同步冲突…",
    "sign-out": "正在退出 Google…",
  }[googleSyncBusyAction] || "";
}

function renderGoogleSync() {
  const configured = Boolean(googleSyncState.configured);
  const signedIn = googleSyncState.identity?.status === "signedIn" || Boolean(googleSyncState.signedIn);
  const driveStatus = googleSyncState.drive?.status || googleSyncState.status;
  const driveReady = ["ready", "synced"].includes(driveStatus);
  const busyCopy = googleSyncBusyCopy();
  // A missing desktop OAuth client is an ordinary unconfigured state. Keep the
  // indicator neutral; red is reserved for a configured connection/sync error.
  const hasError = configured && ["permissionDenied", "apiDisabled", "testUserRequired", "networkError", "error", "conflict", "tokenExpired"].includes(driveStatus);
  const lastSyncCopy = formatGoogleSyncTime(googleSyncState.lastSyncAt);
  const needsAttention = hasError || (configured && signedIn && driveStatus === "authorizationRequired");
  dom.googleSyncCard.dataset.status = needsAttention ? "attention" : "normal";

  if (!configured) {
    dom.googleSyncCardTitle.textContent = "本地使用";
    dom.googleSyncCardSubtitle.textContent = "云端未配置";
  } else if (signedIn) {
    dom.googleSyncCardTitle.textContent = needsAttention ? "同步需要处理" : "Google 同步";
    dom.googleSyncCardSubtitle.textContent = busyCopy || (driveReady ? lastSyncCopy : driveStatus === "authorizationRequired" ? "Drive 未授权 · 点击修复" : hasError ? "同步异常 · 点击修复" : "等待云端连接");
  } else {
    dom.googleSyncCardTitle.textContent = needsAttention ? "同步需要处理" : "本地使用";
    dom.googleSyncCardSubtitle.textContent = busyCopy || (needsAttention ? "同步异常 · 点击修复" : "连接云端");
  }
  dom.googleSyncCard.title = `${dom.googleSyncCardTitle.textContent} · ${dom.googleSyncCardSubtitle.textContent}`;
  dom.googleSyncCard.setAttribute("aria-label", dom.googleSyncCard.title);

  dom.googleSyncStateDot.className = "google-sync-state-dot";
  dom.googleSyncStateDot.classList.toggle("is-connected", configured && driveReady && !busyCopy);
  dom.googleSyncStateDot.classList.toggle("is-error", hasError && !busyCopy);
  dom.googleSyncStateDot.classList.toggle("is-busy", Boolean(busyCopy) || ["authorizing", "syncing", "restoring", "tokenExpired"].includes(driveStatus));

  if (!configured) {
    dom.googleSyncAccount.textContent = "尚未配置 Google 同步";
    dom.googleSyncLastSync.textContent = "完成桌面 OAuth 配置后即可连接";
  } else if (signedIn) {
    dom.googleSyncAccount.textContent = googleSyncState.email || "Google 账号已连接";
    dom.googleIdentityStatus.textContent = "已登录";
  } else {
    dom.googleSyncAccount.textContent = "尚未连接 Google";
    dom.googleIdentityStatus.textContent = "未登录";
  }

  const driveLabels = {
    notConfigured: "未配置", authorizationRequired: "未授权", authorizing: "正在授权",
    ready: "已就绪", syncing: "正在同步", synced: "已同步", restoring: "正在恢复",
    tokenExpired: "授权已过期", permissionDenied: "权限不足", apiDisabled: "API 未启用",
    testUserRequired: "需要测试用户", conflict: "存在同步冲突", networkError: "网络错误", error: "同步失败",
  };
  dom.googleDriveStatus.textContent = driveLabels[driveStatus] || "未授权";
  dom.googleSyncLastSync.textContent = busyCopy || (googleSyncState.deviceName && googleSyncState.lastSyncAt
    ? `${lastSyncCopy} · ${googleSyncState.deviceName}` : lastSyncCopy);

  const errorTitles = {
    DRIVE_API_DISABLED: "Google Drive API 未启用",
    DRIVE_SCOPE_MISSING: "尚未授权 Drive 数据同步",
    GOOGLE_TEST_USER_REQUIRED: "当前账号不在 OAuth 测试用户中",
    GOOGLE_AUTH_EXPIRED: "Google Drive 授权已失效",
    GOOGLE_TOKEN_REFRESH_FAILED: "Google Drive 授权已失效",
    GOOGLE_CONFIG_NOT_FOUND: "未找到 Google 桌面 OAuth 配置",
    GOOGLE_CLIENT_CONFIG_MISSING: "未找到 Google 桌面 OAuth 配置",
    GOOGLE_CLIENT_SECRET_UNAVAILABLE: "本机无法读取 OAuth 客户端凭据",
    GOOGLE_CONFIG_SECRET_MISSING: "请选择原始 Google 桌面 OAuth 配置",
    GOOGLE_CONFIG_INVALID_JSON: "Google OAuth 配置不是有效 JSON",
    GOOGLE_CONFIG_CLIENT_TYPE: "OAuth 客户端类型不正确",
    GOOGLE_CONFIG_TOO_LARGE: "Google OAuth 配置文件过大",
    GOOGLE_NETWORK_FAILED: "暂时无法连接 Google Drive",
    GOOGLE_NETWORK_ERROR: "暂时无法连接 Google Drive",
    GOOGLE_REQUEST_TIMEOUT: "Google Drive 请求超时",
  };
  dom.googleSyncErrorTitle.textContent = errorTitles[googleSyncState.errorCode] || (googleSyncState.error ? "Drive 数据同步需要处理" : "");
  dom.googleSyncErrorTitle.classList.toggle("is-hidden", !dom.googleSyncErrorTitle.textContent);

  const configMissing = ["GOOGLE_CONFIG_NOT_FOUND", "GOOGLE_CLIENT_CONFIG_MISSING"].includes(googleSyncState.errorCode);
  dom.googleSyncError.textContent = configMissing
    ? "当前程序缺少 Google 登录配置，请联系发布者提供完整程序包。普通使用无需选择文件或文件夹。"
    : googleSyncState.error;
  dom.googleSyncError.classList.toggle("is-hidden", !googleSyncState.error);
  const needsAuthorization = !signedIn || ["authorizationRequired", "tokenExpired", "permissionDenied", "testUserRequired"].includes(driveStatus);
  dom.googleSignInButton.classList.toggle("is-hidden", !needsAuthorization);
  dom.googleSyncNowButton.classList.toggle("is-hidden", !driveReady);
  dom.googleRestoreButton.classList.toggle("is-hidden", !driveReady);
  dom.googleTestConnectionButton.classList.toggle("is-hidden", !driveReady);
  dom.googleSignOutButton.classList.toggle("is-hidden", !signedIn);
  dom.googleSignInButtonLabel.textContent = signedIn ? "重新授权 Drive" : "登录 Google 并同步";
  dom.googleSyncConflict.classList.toggle("is-hidden", driveStatus !== "conflict");

  const busy = Boolean(googleSyncBusyAction);
  dom.googleSignInButton.disabled = busy || !configured;
  document.getElementById("googleImportClientButton").disabled = busy;
  dom.googleSyncNowButton.disabled = busy || !driveReady;
  dom.googleRestoreButton.disabled = busy || !driveReady;
  dom.googleTestConnectionButton.disabled = busy || !driveReady;
  dom.googleSignOutButton.disabled = busy || !signedIn;
  dom.googleSyncPopover.setAttribute("aria-busy", String(busy));
  renderDataStatus();
  renderGoogleSettingsStatus();
}

function setGoogleSyncPopoverOpen(open, options = {}) {
  const next = Boolean(open);
  if (next && dom.appShell.classList.contains("is-sidebar-collapsed")) {
    applySidebarCollapsed(false);
    window.setTimeout(() => setGoogleSyncPopoverOpen(true, options), 190);
    return;
  }
  googleSyncPopoverOpen = next;
  dom.googleSyncPopover.hidden = !next;
  dom.googleSyncPopover.setAttribute("aria-hidden", String(!next));
  dom.googleSyncCard.setAttribute("aria-expanded", String(next));
  if (next) renderGoogleSync();
  if (!next && options.focusCard) dom.googleSyncCard.focus();
}

async function loadGoogleSyncStatus() {
  if (typeof window.siteNest?.googleSyncStatus !== "function") {
    mergeGoogleSyncState({
      configured: false,
      signedIn: false,
      status: "unavailable",
      error: "当前桌面端尚未提供 Google 同步接口",
    });
    renderGoogleSync();
    return googleSyncState;
  }
  try {
    const result = await window.siteNest.googleSyncStatus();
    mergeGoogleSyncState(result);
  } catch (error) {
    mergeGoogleSyncState({
      configured: false,
      signedIn: false,
      status: "error",
      error: googleSyncErrorMessage(error, "无法读取 Google 同步状态"),
    });
  }
  renderGoogleSync();
  return googleSyncState;
}

async function importGoogleOAuthAndSignIn() {
  if (googleSyncBusyAction) return;
  if (typeof window.siteNest?.googleImportOAuthClient !== "function") {
    showToast("无法导入 OAuth 配置", "当前桌面端尚未提供配置导入功能", "error");
    return;
  }
  googleSyncBusyAction = "import";
  mergeGoogleSyncState({ error: "" });
  renderGoogleSync();
  let imported = false;
  try {
    const result = await window.siteNest.googleImportOAuthClient();
    mergeGoogleSyncState(result);
    renderGoogleSync();
    if (result?.cancelled) return;
    if (googleSyncState.errorCode && googleSyncState.error) {
      throw new Error(googleSyncState.error);
    }
    imported = Boolean(googleSyncState.configured);
    if (!imported) throw new Error("OAuth 配置导入后仍不可用");
    showToast("OAuth 配置已安全保存", "正在打开系统浏览器完成 Google 授权", "success", {
      key: "google-sync",
      durationMs: 2400,
    });
  } catch (error) {
    showToast("无法导入 OAuth 配置", googleSyncErrorMessage(error), "error", {
      key: "google-sync",
      durationMs: 3600,
    });
  } finally {
    googleSyncBusyAction = "";
    renderGoogleSync();
  }
  if (imported) await runGoogleSyncAction("sign-in");
}

async function runGoogleSyncAction(action) {
  if (googleSyncBusyAction) return;
  if (action === "restore") {
    const confirmed = window.confirm(
      "确定从 Google 云端恢复栖页数据吗？\n\n云端的空间、站点和收藏书签会更新到本机；本机 Chrome 原始书签不会被修改。",
    );
    if (!confirmed) return;
  }
  const actionConfig = {
    "sign-in": {
      method: "googleSignIn",
      successTitle: "Google 已连接",
      successDetail: () => "授权成功，正在后台同步栖页数据；首次同步请稍候",
    },
    sync: {
      method: "googleSyncNow",
      successTitle: "Google 同步完成",
      successDetail: (result) => result?.syncResult?.message || formatGoogleSyncTime(googleSyncState.lastSyncAt),
    },
    restore: {
      method: "googleRestoreFromCloud",
      successTitle: "已从云端恢复",
      successDetail: (result) => result?.syncResult?.message || "空间、站点和收藏书签已按云端数据更新",
    },
    test: {
      method: "googleTestConnection",
      successTitle: "Google Drive 连接正常",
      successDetail: (result) => result?.health?.empty ? "appDataFolder 可访问，云端暂无栖页同步数据" : "appDataFolder 读写测试通过",
    },
    "sign-out": {
      method: "googleSignOut",
      successTitle: "已退出 Google",
      successDetail: () => "本机栖页数据仍会保留",
    },
  }[action];
  const actionMethod = actionConfig && window.siteNest?.[actionConfig.method];
  if (typeof actionMethod !== "function") {
    showToast("Google 同步不可用", "当前桌面端尚未提供这个操作", "error");
    return;
  }

  googleSyncBusyAction = action;
  mergeGoogleSyncState({ error: "" });
  renderGoogleSync();
  try {
    const result = await actionMethod();
    mergeGoogleSyncState(result);
    if (result?.state) {
      applyReturnedState(result);
      desiredWorkspaceId = activeWorkspaceId();
      renderAll();
    } else {
      renderGoogleSync();
    }
    if (googleSyncState.status === "conflict") {
      showToast("发现记录冲突", "栖页不会整库覆盖；请查看冲突记录并逐条确认", "info", { key: "google-sync", durationMs: 3600 });
      return;
    }
    if (googleSyncState.errorCode && googleSyncState.error) {
      throw new Error(googleSyncState.error);
    }
    showToast(actionConfig.successTitle, actionConfig.successDetail(result), "success", {
      key: "google-sync",
      durationMs: 2400,
    });
    if (action === "sign-out") setGoogleSyncPopoverOpen(false);
  } catch (error) {
    mergeGoogleSyncState({
      status: "error",
      error: googleSyncErrorMessage(error),
    });
    showToast("Google 同步失败", googleSyncState.error, "error", {
      key: "google-sync",
      durationMs: 3600,
    });
  } finally {
    googleSyncBusyAction = "";
    renderGoogleSync();
  }
}

async function resolveGoogleConflict(strategy) {
  if (googleSyncBusyAction || typeof window.siteNest?.googleResolveConflict !== "function") return;
  if (strategy === "cancel") {
    setGoogleSyncPopoverOpen(false, { focusCard: true });
    return;
  }
  googleSyncBusyAction = "conflict";
  renderGoogleSync();
  try {
    const result = await window.siteNest.googleResolveConflict(strategy);
    // Local conflict review remains available while Google needs reauthorization.
    if (result?.error && !Array.isArray(result?.conflicts)) throw new Error(result.error);
    mergeGoogleSyncState(result);
    if (result?.state) {
      applyReturnedState(result);
      renderAll();
    }
    const records = Array.isArray(result?.conflicts) ? result.conflicts : (result?.diff?.records || []);
    renderGoogleConflictDialog(records, result?.resolvedId ? result.message : "");
  } catch (error) {
    showToast("无法处理同步冲突", googleSyncErrorMessage(error), "error");
  } finally {
    googleSyncBusyAction = "";
    renderGoogleSync();
  }
}

function renderGoogleConflictDialog(records, message = "") {
  let modal = document.getElementById("googleConflictReviewModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "googleConflictReviewModal";
    modal.className = "modal-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "googleConflictReviewTitle");
    modal.addEventListener("click", (event) => { if (event.target === modal) void window.QiyeModals.requestClose(modal); });
    document.body.appendChild(modal);
  }
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const card = element("div", "modal-card sync-conflict-review-card");
  const header = element("div", "modal-header");
  const title = element("h2", "", `逐条处理同步冲突 · ${records.length}`);
  title.id = "googleConflictReviewTitle";
  const close = element("button", "secondary-button", "关闭");
  close.type = "button";
  close.dataset.closeModal = modal.id;
  header.append(title, close);
  card.append(header, element("p", "modal-intro", "仅修改当前记录，不会覆盖整库。选择后先保存到本机，再通过同步传到其他电脑；其他未处理冲突会保留。"));
  if (message) {
    const notice = element("p", "sync-conflict-review-notice", message);
    notice.setAttribute("role", "status");
    card.appendChild(notice);
  }
  const list = element("div", "sync-conflict-review-list");
  const labels = { task: "日程", timelineEvent: "个人记录", userScriptMetadata: "脚本信息", companionMemoryFact: "助手记忆", site: "站点", workspace: "空间", bookmark: "书签", habit: "习惯", contentTag: "内容标签", contentTagGroup: "标签分组" };
  const fields = { title: "标题", name: "名称", content: "内容", text: "文本", description: "描述", notes: "备注", startAt: "开始时间", endAt: "结束时间", startDate: "开始日期", endDate: "结束日期", dueAt: "时间", updatedAt: "修改时间", status: "状态", workspaceId: "所属空间", allDay: "全天", recurrence: "重复", reminderOffsets: "提醒", url: "网址", color: "颜色" };
  const format = (value) => value === undefined ? "（无此字段）" : value === null ? "（空）" : typeof value === "object" ? JSON.stringify(value, null, 2) : String(value);
  if (!records.length) list.appendChild(element("p", "empty-state", "没有待处理冲突。已确认的选择会在下次同步时上传。"));
  for (const record of records) {
    const local = record.localVersion;
    const remote = record.remoteVersion;
    const row = element("section", "sync-conflict-review-record");
    row.appendChild(element("h3", "", `${labels[record.entityType] || record.entityType} · ${local?.title || local?.name || remote?.title || remote?.name || record.entityId}`));
    row.appendChild(element("p", "sync-conflict-review-meta", `发现于 ${new Date(record.detectedAt).toLocaleString()} · 另一设备 ${record.remoteDeviceName || String(record.remoteDeviceId || "未知").slice(0, 12)} · 记录 ${record.entityId}`));
    if (!local || !remote) row.appendChild(element("p", "sync-conflict-review-notice", `${!local ? "本机" : "另一设备"}已删除这条记录。选择已删除的一侧将确认删除；选择有内容的一侧将恢复该记录。`));
    const table = element("table", "sync-conflict-review-diff");
    const head = element("thead");
    const headings = element("tr");
    for (const text of ["差异字段", local ? "本机当前内容" : "本机：已删除", remote ? "另一设备内容" : "另一设备：已删除"]) headings.appendChild(element("th", "", text));
    head.appendChild(headings);
    table.appendChild(head);
    const body = element("tbody");
    const keys = Array.from(new Set([...Object.keys(local || {}), ...Object.keys(remote || {})]))
      .filter((key) => JSON.stringify(local?.[key]) !== JSON.stringify(remote?.[key]) && !/token|secret|password|cookie|authorization/i.test(key));
    for (const key of keys) {
      const diff = element("tr");
      diff.appendChild(element("th", "", fields[key] || key));
      for (const version of [local, remote]) {
        const cell = element("td");
        cell.appendChild(element("pre", "", version ? format(version[key]) : "（已删除）"));
        diff.appendChild(cell);
      }
      body.appendChild(diff);
    }
    table.appendChild(body);
    row.appendChild(table);
    const actions = element("div", "sync-conflict-review-actions");
    for (const [strategy, label] of [["local", local ? "保留本机" : "确认本机删除"], ["remote", remote ? "保留另一设备" : "确认另一设备删除"], ["both", "保留两份"]]) {
      if (strategy === "both" && !record.canKeepBoth) continue;
      const button = element("button", "secondary-button", label);
      button.type = "button";
      button.addEventListener("click", async () => {
        if (googleSyncBusyAction) return;
        if (strategy === "both" && !window.confirm("保留本机原记录，并将另一设备内容另存为冲突副本。日程副本不会额外开启提醒。继续吗？")) return;
        const selected = strategy === "remote" ? remote : local;
        if (strategy !== "both" && !selected && !window.confirm("确认删除这条记录？删除会在同步后传到其他电脑。")) return;
        actions.querySelectorAll("button").forEach((item) => { item.disabled = true; });
        await resolveGoogleConflict({ id: record.id, strategy, reviewToken: record.reviewToken });
        actions.querySelectorAll("button").forEach((item) => { item.disabled = false; });
      });
      actions.appendChild(button);
    }
    row.appendChild(actions);
    list.appendChild(row);
  }
  card.appendChild(list);
  modal.replaceChildren(card);
  setGoogleSyncPopoverOpen(false);
  openModal(modal);
}

function readSidebarCollapsedPreference() {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function applySidebarCollapsed(collapsed, options = {}) {
  sidebarResizeController?.cancel();
  const next = Boolean(collapsed);
  dom.appShell.classList.toggle("is-sidebar-collapsed", next);
  dom.sidebarToggle.setAttribute("aria-expanded", String(!next));
  dom.sidebarToggle.title = next ? "展开侧栏" : "收起侧栏";
  dom.sidebarToggle.setAttribute("aria-label", dom.sidebarToggle.title);
  dom.sidebarToggleLabel.textContent = next ? "展开侧栏" : "收起侧栏";
  const icon = dom.sidebarToggle.querySelector("[data-icon]");
  if (icon) {
    icon.dataset.icon = next ? "arrow-right" : "arrow-left";
    icon.dataset.iconMounted = "true";
    icon.innerHTML = iconMarkup(icon.dataset.icon);
  }
  if (options.persist !== false) {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
    } catch {
      // The rail still works when local storage is unavailable.
    }
  }
  requestAnimationFrame(() => requestAnimationFrame(syncBrowserBounds));
  window.setTimeout(syncBrowserBounds, 280);
}

function browserBounds() {
  const rect = dom.webviewFrame.getBoundingClientRect();
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}

function syncBrowserBounds() {
  if (browserBoundsFrame) return;
  browserBoundsFrame = window.requestAnimationFrame(() => {
    browserBoundsFrame = 0;
    if (!currentSite || !dom.browserPage.classList.contains("is-visible")) return;
    const bounds = browserBounds();
    const key = `${bounds.x}:${bounds.y}:${bounds.width}:${bounds.height}`;
    if (key === lastBrowserBoundsKey) return;
    lastBrowserBoundsKey = key;
    window.siteNest?.setBrowserBounds(bounds);
  });
}

function resyncBrowserBoundsAfterRestore() {
  if (document.visibilityState === "hidden") return;
  // Native window clipping can change without changing this DOM rectangle.
  // Force one fresh measurement when returning, even if the last key matches.
  lastBrowserBoundsKey = "";
  syncBrowserBounds();
}

function formatAutomationTime(value) {
  if (!value) return "尚未运行";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "尚未运行";
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function automationExecutionTimestamp(log) {
  return log?.timestamp || log?.createdAt || log?.executedAt || log?.finishedAt || log?.startedAt || log?.time || "";
}

function renderAutomationMetrics(naixi = appState.automations?.naixi) {
  if (!naixi || !dom.automationTodayRate) return;
  const today = localDateKey(new Date());
  const configs = Array.from(document.querySelectorAll("[data-checkin-id]")).map((card) => ({ id: card.dataset.checkinId, ...appState.automations?.[card.dataset.checkinId] }));
  const enabled = configs.filter((config) => config.enabled);
  const completed = enabled.filter((config) => config.lastSuccessDate === today);
  const managedCount = document.querySelectorAll('[data-managed-automation="true"]').length;
  dom.managedAutomationCount.textContent = String(managedCount);
  dom.automationTodayRate.textContent = enabled.length ? `${Math.round(completed.length / enabled.length * 100)}%` : "—";
  dom.automationTodayRateText.textContent = enabled.length ? `${completed.length}/${enabled.length} 已完成 · 按各自时间执行` : "没有启用自动任务";

  const todayLogs = executionLogCache.filter((log) =>
    localDateKey(automationExecutionTimestamp(log)) === today,
  );
  for (const config of configs) {
    for (const run of config.runs || []) {
      if (localDateKey(run.timestamp) === today && !todayLogs.some((log) => log.automationId === config.id && automationExecutionTimestamp(log) === run.timestamp)) todayLogs.push(run);
    }
    const timestamp = config.lastRunAt || config.lastSuccessAt;
    if (localDateKey(timestamp) === today && !todayLogs.some((log) => log.automationId === config.id && automationExecutionTimestamp(log) === timestamp)) {
      todayLogs.push({ timestamp, automationId: config.id, status: config.lastSuccessDate === today ? "success" : config.status, source: "checkin" });
    }
  }

  const successStatuses = new Set(["success", "completed"]);
  const issueStatuses = new Set(["error", "failed", "failure", "denied", "not-configured", "blocked", "needs-login", "needs-action"]);
  const successful = todayLogs.filter((log) => successStatuses.has(String(log?.status || "").toLowerCase())).length;
  const issues = todayLogs.filter((log) => issueStatuses.has(String(log?.status || "").toLowerCase())).length;
  const pending = Math.max(0, todayLogs.length - successful - issues);
  dom.automationTodayRunCount.textContent = String(todayLogs.length);
  const summary = [];
  if (successful) summary.push(`${successful} 次成功`);
  if (issues) summary.push(`${issues} 次未完成`);
  if (pending) summary.push(`${pending} 次处理中`);
  dom.automationTodayRunSummary.textContent = summary.join(" · ") || "今天暂无执行记录";
}

function renderNaixiAutomation(naixi) {
  if (naixi) renderCheckinAutomations({ naixi });
}

function renderCheckinAutomations(snapshot = {}) {
  const { definitions, ...configs } = snapshot;
  appState.automations = { ...(appState.automations || {}), ...configs };
  // Registered future adapters reuse the same card, controls and event handlers.
  for (const definition of definitions || []) {
    if (Array.from(document.querySelectorAll("[data-checkin-id]")).some((card) => card.dataset.checkinId === definition.id)) continue;
    const template = document.querySelector('[data-checkin-id="naixi"]');
    const card = template.cloneNode(true);
    card.dataset.checkinId = definition.id;
    card.querySelectorAll("[id], [data-action-id]").forEach((element) => { element.removeAttribute("id"); element.removeAttribute("data-action-id"); });
    card.querySelector("h3").textContent = definition.name;
    card.querySelector(".automation-site-logo").textContent = definition.logo;
    card.querySelector(".automation-site-logo").style.setProperty("--site-color", definition.color);
    card.querySelector("[data-checkin-run]").dataset.checkinRun = definition.id;
    card.querySelector("[data-checkin-run]").dataset.actionId = `automation.${definition.id}.run`;
    const open = card.querySelector("[data-open-url]");
    open.dataset.openUrl = definition.url;
    open.dataset.openName = definition.name;
    open.dataset.openColor = definition.color;
    card.querySelector('[data-checkin-setting="time"]').setAttribute("aria-label", `${definition.name}时间`);
    template.parentElement.insertBefore(card, template.nextSibling);
  }
  const statusLabels = {
    idle: "等待检查",
    running: "正在签到",
    success: "今日已完成",
    "needs-login": "需要登录",
    "needs-action": "需要人工处理",
    error: "执行失败",
    disabled: "已关闭",
  };
  let enabledCount = 0;
  document.querySelectorAll("[data-checkin-id]").forEach((card) => {
    const config = appState.automations[card.dataset.checkinId];
    if (!config) return;
    if (config.enabled) enabledCount += 1;
    card.querySelector('[data-checkin-setting="enabled"]').checked = Boolean(config.enabled);
    card.querySelector('[data-checkin-setting="time"]').value = config.time || "08:30";
    const currentStatus = config.status === "success" && config.lastSuccessDate !== localDateKey(new Date()) ? "idle" : config.status;
    const badge = card.querySelector('[data-checkin-field="badge"]');
    badge.textContent = statusLabels[currentStatus] || "等待检查";
    badge.className = `status-pill${currentStatus === "success" ? " status-pill--ready" : currentStatus === "error" ? " status-pill--error" : ["needs-action", "needs-login"].includes(currentStatus) ? " status-pill--preview" : ""}`;
    card.querySelector('[data-checkin-field="message"]').textContent = currentStatus === "idle" ? "按设定时间检查当天签到；只在栖页运行期间执行。" : (config.message || "等待检查");
    card.querySelector('[data-checkin-field="lastRun"]').replaceChildren(
      createIconElement("clock", "automation-meta-icon"),
      document.createTextNode(`上次运行：${formatAutomationTime(config.lastRunAt)}`),
    );
    const run = card.querySelector("[data-checkin-run]");
    run.disabled = false;
    run.dataset.checkinBusy = String(config.status === "running");
    run.replaceChildren(createIconElement(config.status === "running" ? "close" : "spark"), document.createTextNode(config.status === "running" ? "停止检查" : "立即签到"));
  });
  const dot = document.createElement("span");
  dot.className = "pulse-dot";
  dom.automationHeaderStatus.classList.toggle("is-disabled", !enabledCount);
  dom.automationHeaderStatus.replaceChildren(dot, document.createTextNode(enabledCount ? `自动签到已开启 (${enabledCount})` : "自动签到已关闭"));
  renderAutomationMetrics();
}

function renderWorkspaceSwitcher() {
  const workspaceId = activeWorkspaceId();
  const workspace = workspaceById(workspaceId);
  dom.activeWorkspaceName.textContent = workspace.name;
  dom.workspaceSwitcher.querySelectorAll("[data-workspace-id]").forEach((button) => {
    const active = button.dataset.workspaceId === workspaceId;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function setVisibleLocalPage(route) {
  document.querySelectorAll(".local-page").forEach((page) => page.classList.remove("is-visible"));
  if (route === "home") {
    const workspaceId = activeWorkspaceId();
    if (workspaceId === "work") dom.workHomePage.classList.add("is-visible");
    else if (workspaceId === "research") dom.researchHomePage.classList.add("is-visible");
    else dom.homePage.classList.add("is-visible");
    return;
  }
  document.querySelector(`.local-page[data-page="${route}"]`)?.classList.add("is-visible");
}

function switchWorkspace(workspaceId) {
  const nextId = String(workspaceId || "");
  if (!workspaces().some((workspace) => workspace.id === nextId)) return Promise.resolve();
  const currentIntent = workspaceSwitchInProgress ? desiredWorkspaceId : activeWorkspaceId();
  if (nextId === currentIntent) return workspaceSwitchChain;

  if (!workspaceSwitchInProgress) {
    workspaceSwitchBrowserIntent =
      dom.browserPage.classList.contains("is-visible") ||
      dom.workspaceBrowserEmptyPage.classList.contains("is-visible");
  }
  workspaceSwitchInProgress = true;
  desiredWorkspaceId = nextId;
  const requestId = ++workspaceSwitchSequence;
  const presentationRequestId = ++workspacePresentationSequence;
  dom.toastStack.querySelectorAll('[data-toast-key="workspace"]').forEach((item) => item.remove());

  appState = { ...appState, activeWorkspaceId: nextId };
  if (currentRoute === "sites") void refreshSiteRecentHistory();
  void window.QiyeLibrary?.activate(currentRoute, { workspaceId: nextId, force: true });
  clearWorkspaceBrowserPresentation(nextId, {
    showEmpty: workspaceSwitchBrowserIntent,
    hideNative: false,
  });
  renderAll();

  const runSwitch = async () => {
    if (requestId !== workspaceSwitchSequence) return;
    try {
      let result;
      let persistenceUnavailable = false;
      if (typeof window.siteNest?.setActiveWorkspace === "function") {
        result = await window.siteNest.setActiveWorkspace(nextId);
      } else {
        persistenceUnavailable = true;
        result = {
          state: appState,
          browserState: normalizeWorkspaceBrowserState(null, nextId),
        };
      }
      if (requestId !== workspaceSwitchSequence) return;

      applyReturnedState(result);
      if (!result?.state && !result?.sites) appState.activeWorkspaceId = nextId;
      desiredWorkspaceId = activeWorkspaceId();
      renderAll();
      if (nextId === "work" && !zohoDashboard) void loadZohoDashboard();

      const nextBrowserState = normalizeWorkspaceBrowserState(result?.browserState, nextId);
      const presentationStillCurrent = presentationRequestId === workspacePresentationSequence;
      const shouldPresentBrowser = workspaceSwitchBrowserIntent && presentationStillCurrent;
      const restored = shouldPresentBrowser &&
        (nextBrowserState.hasOpenPage || nextBrowserState.tabs.length > 0)
        ? restoreWorkspaceBrowserPresentation(nextBrowserState)
        : false;
      if (presentationStillCurrent && !restored) {
        clearWorkspaceBrowserPresentation(nextId, { showEmpty: shouldPresentBrowser });
        if (currentRoute === "home") setVisibleLocalPage("home");
      } else if (!presentationStillCurrent && !dom.browserPage.classList.contains("is-visible")) {
        window.siteNest?.hideBrowser();
      }

      if (persistenceUnavailable) {
        showWorkspaceToast(
          "空间选择仅在当前窗口生效",
          "桌面端尚未提供空间持久化接口",
          "error",
        );
      } else {
        const detail = shouldPresentBrowser
          ? restored
            ? "已恢复这个空间上次打开的网页"
            : "该空间尚未打开网页，已显示空白页"
          : workspaceName(nextId);
        showWorkspaceToast("已切换空间", detail);
      }
    } catch (error) {
      if (requestId !== workspaceSwitchSequence) return;
      try {
        if (typeof window.siteNest?.getState === "function") {
          appState = await window.siteNest.getState();
        }
      } catch {
        appState.activeWorkspaceId = nextId;
      }
      desiredWorkspaceId = activeWorkspaceId();
      const presentationStillCurrent = presentationRequestId === workspacePresentationSequence;
      const shouldPresentBrowser = workspaceSwitchBrowserIntent && presentationStillCurrent;
      if (presentationStillCurrent) {
        clearWorkspaceBrowserPresentation(activeWorkspaceId(), { showEmpty: shouldPresentBrowser });
      } else if (!dom.browserPage.classList.contains("is-visible")) {
        window.siteNest?.hideBrowser();
      }
      renderAll();
      showWorkspaceToast("无法切换空间", error?.message || "请稍后重试", "error");
    } finally {
      if (requestId === workspaceSwitchSequence) {
        workspaceSwitchInProgress = false;
        workspaceSwitchBrowserIntent = false;
      }
    }
  };

  workspaceSwitchChain = workspaceSwitchChain.catch(() => undefined).then(runSwitch);
  return workspaceSwitchChain;
}

function updateActiveNavigation() {
  dom.appShell.classList.toggle(
    "is-browser-active",
    dom.browserPage.classList.contains("is-visible"),
  );
  document.querySelectorAll("[data-route]").forEach((button) => {
    const route = ["bookmarks", "chromeBookmarks", "chrome-bookmarks"].includes(button.dataset.route)
      ? "settings"
      : button.dataset.route;
    button.classList.toggle("is-active", route === currentRoute);
  });
}

function parseSettingsRoute(rawRoute) {
  const raw = String(rawRoute || "").replace(/^#/, "");
  const legacy = {
    bookmarks: { section: "accounts", panel: "chrome-bookmarks" },
    chromeBookmarks: { section: "accounts", panel: "chrome-bookmarks" },
    "chrome-bookmarks": { section: "accounts", panel: "chrome-bookmarks" },
    "settings/chrome-bookmarks": { section: "accounts", panel: "chrome-bookmarks" },
    "settings#zoho": { section: "connections", panel: "zoho" },
    "settings-translation": { section: "translation", panel: "translation" },
    "settings-tasks": { section: "notifications", panel: "notifications" },
    "settings-memory": { section: "browsing", panel: "memory" },
    "settings-popup": { section: "browsing", panel: "popup-policy" },
  };
  if (legacy[raw]) return legacy[raw];
  if (raw === "settings") return { section: "", panel: "" };
  if (!raw.startsWith("settings?")) return null;
  const params = new URLSearchParams(raw.slice(raw.indexOf("?") + 1));
  return {
    section: params.get("section") || "",
    panel: params.get("panel") || "",
  };
}

function navigateTo(route, options = {}) {
  const requestedRoute = String(route || "sites");
  route = requestedRoute;
  const settingsTarget = parseSettingsRoute(requestedRoute);
  const chromeBookmarksTarget = settingsTarget?.panel === "chrome-bookmarks";
  if (settingsTarget) route = "settings";
  const settingsSection = route === "settings"
    ? settingsSectionDefinition(options.section || settingsTarget?.section || searchState.settings.settingsLastSection || "general").id
    : null;
  if (!canLeaveSettingsSection(settingsSection)) {
    restoreSettingsNavigation();
    return false;
  }
  workspacePresentationSequence += 1;
  closeTimelineDetail();
  if (["checkins", "signin", "signins"].includes(route)) {
    currentAutomationTab = "checkins";
    route = "automations";
  } else if (String(route).startsWith("automations:")) {
    currentAutomationTab = String(route).split(":")[1] || "checkins";
    route = "automations";
  }
  if (route !== "sites") siteLibrarySelectionController?.exit();
  currentRoute = route;
  currentSite = null;
  setPageActionPanelOpen(false);
  window.siteNest?.hideBrowser();
  dom.browserPage.classList.remove("is-visible");
  setVisibleLocalPage(route);
  void window.QiyeLibrary?.activate(route);
  void window.siteNestMediaLibrary?.activate(route);
  void window.QiyeEnglishLearning?.activate(route);
  if (route === "home") {
    renderWorkHome();
    renderResearchHome();
    if (activeWorkspaceId() === "work" && !zohoDashboard) void loadZohoDashboard();
  }
  if (route === "sites") {
    renderSiteLibrary();
    void refreshSiteRecentHistory();
  }
  if (route === "plan") renderPlan();
  if (route === "settings") {
    void loadSystemInfo();
    void loadZohoConnectorStatus();
    if (typeof window.siteNest?.getCompanionMemory === "function") {
      void window.siteNest.getCompanionMemory().then(memory => {
        companionMemoryView = memory;
        if (currentRoute === "settings" && !dom.companionMemoryFacts.querySelector("textarea")) renderCompanionMemoryFacts();
      }).catch(error => showToast("无法读取对话与草稿统计", error?.message || "请重新打开设置重试", "error"));
    }
    renderBookmarks();
    const panel = options.panel || settingsTarget?.panel || "";
    showSettingsSection(settingsSection, panel, {
      pushHistory: options.pushHistory !== false,
      force: true,
    });
    if (chromeBookmarksTarget) requestAnimationFrame(() => dom.chromeBookmarksSettingsSection.focus({ preventScroll: true }));
  }
  if (route === "automations") {
    selectAutomationTab(currentAutomationTab, { load: false });
    void window.siteNest?.getAutomationStatus().then((status) =>
      renderCheckinAutomations(status),
    );
    if (currentAutomationTab === "assistants") void loadAssistants();
    if (currentAutomationTab === "scripts") void loadUserScripts();
    if (currentAutomationTab === "extensions") void loadBrowserExtensions();
    if (["checkins", "logs"].includes(currentAutomationTab)) void loadExecutionLogs();
  }
  updateActiveNavigation();
  return true;
}

async function showSite(site, options = {}) {
  if (!site?.url) return;
  if (!canLeaveSettingsSection(null, { skipDirty: options.settingsLeaveApproved })) return null;
  const intent = ++workspacePresentationSequence;
  const browserSite = {
    ...site,
    workspaceId: site.workspaceId || activeWorkspaceId(),
  };
  setPageActionPanelOpen(false);
  closeAllModals(false);
  currentRoute = `site:${browserSite.id}`;
  currentSite = browserSite;
  browserSnapshot = {
    ...emptyBrowserSnapshot(activeWorkspaceId()),
    siteId: browserSite.id || null,
    hasOpenPage: true,
    url: browserSite.url,
    currentURL: browserSite.url,
    loading: true,
  };
  document.querySelectorAll(".local-page").forEach((page) =>
    page.classList.remove("is-visible"),
  );
  dom.browserPage.classList.add("is-visible");
  dom.browserSiteLogo.textContent = browserSite.shortName || shortName(browserSite.name);
  dom.browserSiteLogo.style.setProperty("--site-color", browserSite.color || colorFromString(browserSite.url));
  dom.browserSiteName.textContent = browserSite.name || hostFromUrl(browserSite.url);
  dom.browserSiteStatus.textContent = "正在连接";
  dom.addressInput.value = browserSite.url;
  const host = hostFromUrl(browserSite.url);
  dom.siteLoginButton.classList.toggle("is-hidden", host !== "nodeseek.com");
  dom.repairNetworkButton.classList.add("is-hidden");
  dom.resetNodeSeekSession.classList.add("is-hidden");
  updateActiveNavigation();
  // The bounds read below flushes layout; network startup must not wait for paint.
  try {
    const result = options.duplicate
      ? await window.siteNest?.duplicateSiteTab?.(browserSite.id, browserBounds())
      : await window.siteNest?.showBrowser({
          url: browserSite.url,
          siteId: browserSite.id,
          bounds: browserBounds(),
        });
    if (options.duplicate && !result) {
      throw new Error("桌面端尚未提供复制页签接口");
    }
    if (intent !== workspacePresentationSequence) {
      await reconcileSiteActionPresentation();
      return null;
    }
    applyReturnedState(result);
    const nextBrowserState = browserStateFromResult(result);
    if (nextBrowserState) {
      if (document.querySelector(".modal-backdrop.is-open")) {
        handleBrowserState(nextBrowserState);
        await window.siteNest.hideBrowser();
      } else if (!dom.browserPage.classList.contains("is-visible")
        && restoreWorkspaceBrowserPresentation(nextBrowserState)) {
        // A queued empty workspace event can hide the just-requested page.
        // Its confirmed response restores the shell; reselect the exact tab
        // only on this recovery path to reattach the same native view.
        if (nextBrowserState.hasOpenPage && nextBrowserState.activeTabId
          && typeof window.siteNest.selectBrowserTab === "function") {
          const recovered = await window.siteNest.selectBrowserTab(nextBrowserState.activeTabId, browserBounds());
          if (intent !== workspacePresentationSequence) {
            await reconcileSiteActionPresentation();
            return null;
          }
          commitBrowserTabResult(recovered);
          if (document.querySelector(".modal-backdrop.is-open")) await window.siteNest.hideBrowser();
        }
      } else handleBrowserState(nextBrowserState);
    }
    const storedSite = appState.sites.find((item) => item.id === browserSite.id);
    if (storedSite) {
      storedSite.lastOpenedAt = new Date().toISOString();
      renderQuickSites();
    }
    return nextBrowserState;
  } catch (error) {
    if (intent !== workspacePresentationSequence) {
      await reconcileSiteActionPresentation();
      return null;
    }
    showToast(
      options.duplicate ? "无法复制页签" : "网站无法打开",
      error?.message || "请检查网络连接",
      "error",
    );
    return null;
  }
}

async function duplicateSiteAsTab(site, options = {}) {
  if (!site?.id || !site?.url) return null;
  if (!canLeaveSettingsSection(null)) return null;
  const targetWorkspaceId = siteWorkspaceId(site);
  if (targetWorkspaceId !== activeWorkspaceId()) {
    await switchWorkspace(targetWorkspaceId);
  }
  const next = await showSite(site, { duplicate: true, settingsLeaveApproved: true });
  if (!next?.activeTabId) return null;
  if (options.detach) {
    await detachBrowserTabToWindow(next.activeTabId, options.anchor || {});
  } else {
    showToast("已复制页签", site.name || hostFromUrl(site.url));
  }
  return next;
}

async function duplicateExistingBrowserTab(tabId, options = {}) {
  if (!tabId || typeof window.siteNest?.duplicateBrowserTab !== "function") {
    showToast("无法复制页签", "桌面端尚未提供复制页签接口", "error");
    return null;
  }
  try {
    const result = await window.siteNest.duplicateBrowserTab(tabId, browserBounds());
    const next = commitBrowserTabResult(result);
    if (!next?.activeTabId) throw new Error("没有收到新标签状态");
    if (options.detach) {
      await detachBrowserTabToWindow(next.activeTabId, options.anchor || {});
    } else {
      showToast("已复制页签", next.title || hostFromUrl(next.url));
    }
    return next;
  } catch (error) {
    showToast("无法复制页签", error?.message || "请稍后重试", "error");
    return null;
  }
}

async function openSite(site) {
  if (!site?.url) return;
  if (site.openMode !== "external" && !canLeaveSettingsSection(null)) return null;
  const targetWorkspaceId = site.workspaceId ? siteWorkspaceId(site) : activeWorkspaceId();
  if (!await prepareBrowserWorkspace(targetWorkspaceId)) return;
  if (site.openMode !== "external") {
    await showSite(site, { settingsLeaveApproved: true });
    return;
  }
  try {
    let result;
    if (site.id && typeof window.siteNest?.openSite === "function") {
      result = await window.siteNest.openSite(site.id);
      applyReturnedState(result);
    } else {
      result = await window.siteNest?.openExternal(site.url);
    }
    const storedSite = appState.sites.find((item) => item.id === site.id);
    if (storedSite) storedSite.lastOpenedAt = new Date().toISOString();
    renderAll();
    showToast("已在系统浏览器打开", site.name || hostFromUrl(site.url));
    return result;
  } catch (error) {
    showToast("网站无法打开", error?.message || "请检查系统默认浏览器", "error");
  }
}

async function prepareBrowserWorkspace(workspaceId) {
  // Space cards update optimistically. Wait for the main-process switch before
  // opening a page, and abandon an older click when a newer navigation wins.
  let intent = ++workspacePresentationSequence;
  if (workspaceSwitchInProgress) {
    await workspaceSwitchChain;
    if (intent !== workspacePresentationSequence) return false;
  }
  if (workspaceId !== activeWorkspaceId()) {
    const pending = switchWorkspace(workspaceId);
    intent = workspacePresentationSequence;
    await pending;
    if (intent !== workspacePresentationSequence) return false;
  }
  return workspaceId === activeWorkspaceId();
}

async function resumeBrowserAfterModal() {
  if (!currentSite || !dom.browserPage.classList.contains("is-visible")) return;
  const intent = workspacePresentationSequence;
  const activeTab = activeBrowserTab(browserSnapshot);
  const resumeUrl = browserSnapshot.url || currentSite.url;
  try {
    if (activeTab?.tabId && typeof window.siteNest?.selectBrowserTab === "function") {
      const result = await window.siteNest.selectBrowserTab(activeTab.tabId, browserBounds());
      if (intent !== workspacePresentationSequence) { await reconcileSiteActionPresentation(); return; }
      const snapshot = browserStateFromResult(result);
      if (snapshot) handleBrowserState(snapshot);
      return;
    }
    await window.siteNest?.showBrowser({
      url: resumeUrl,
      siteId: currentSite.id,
      bounds: browserBounds(),
    });
    if (intent !== workspacePresentationSequence) await reconcileSiteActionPresentation();
  } catch {
    // The regular browser status event will expose a navigation error.
  }
}

async function reconcileSiteActionPresentation() {
  // An operation may complete after the user leaves it. Preserve the latest
  // workspace and visibility instead of presenting that operation's old result.
  const intent = workspacePresentationSequence;
  const workspaceId = workspaceSwitchInProgress ? desiredWorkspaceId : activeWorkspaceId();
  const visible = dom.browserPage.classList.contains("is-visible");
  const modalOpen = Boolean(document.querySelector(".modal-backdrop.is-open"));
  const tabId = visible ? activeBrowserTab(browserSnapshot)?.tabId : null;
  if (!visible || modalOpen) await window.siteNest.hideBrowser();
  if (workspaceSwitchInProgress) await workspaceSwitchChain;
  if (intent !== workspacePresentationSequence) return;
  let state = await window.siteNest.getState();
  if (intent !== workspacePresentationSequence) return;
  if (state.activeWorkspaceId !== workspaceId) {
    const result = await window.siteNest.setActiveWorkspace(workspaceId);
    if (intent !== workspacePresentationSequence) return;
    state = result.state;
  }
  appState = state;
  renderWorkspaceSwitcher();
  renderCurrentSessions();
  if (!visible || modalOpen) {
    await window.siteNest.hideBrowser();
  } else if (tabId && state.workspaceBrowserStates?.[workspaceId]?.tabs?.some((tab) => tab.tabId === tabId)) {
    const result = await window.siteNest.selectBrowserTab(tabId, browserBounds());
    if (intent === workspacePresentationSequence) commitBrowserTabResult(result);
    else if (!dom.browserPage.classList.contains("is-visible")) await window.siteNest.hideBrowser();
  }
}

function isSitePinned(site) {
  return site?.pinned !== false;
}

function readSidebarToolsPreference() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(SIDEBAR_TOOLS_STORAGE_KEY) || "null");
    if (stored && Array.isArray(stored.pinned)) sidebarToolsPreference = {
      expanded: stored.expanded === true,
      pinned: [...new Set(stored.pinned.filter((route) => SIDEBAR_TOOL_ROUTES.includes(route)))],
    };
  } catch { /* Use the default navigation if local preferences are unavailable. */ }
}

function saveSidebarToolsPreference() {
  try {
    window.localStorage.setItem(SIDEBAR_TOOLS_STORAGE_KEY, JSON.stringify(sidebarToolsPreference));
  } catch { /* The controls remain usable for the current window. */ }
}

function renderSidebarTools() {
  if (!dom.sidebarToolsList) return;
  for (const route of SIDEBAR_TOOL_ROUTES) {
    const row = document.querySelector(`.sidebar-tool-row[data-tool-route="${route}"]`);
    if (!row) continue;
    const pinned = sidebarToolsPreference.pinned.includes(route);
    const target = pinned ? dom.sidebarPinnedTools : dom.sidebarToolsList;
    if (row.parentElement !== target) target.appendChild(row);
    const pin = row.querySelector("[data-pin-tool]");
    const label = row.querySelector(".nav-item > span:not(.nav-icon)")?.textContent.trim() || route;
    pin.setAttribute("aria-pressed", String(pinned));
    pin.title = `${pinned ? "取消固定" : "固定"}${label}`;
    pin.setAttribute("aria-label", pin.title);
  }
  dom.sidebarPinnedTools.hidden = !sidebarToolsPreference.pinned.length;
  dom.sidebarToolsList.hidden = !sidebarToolsPreference.expanded || dom.sidebarToolsList.childElementCount === 0;
  dom.sidebarToolsToggle.setAttribute("aria-expanded", String(sidebarToolsPreference.expanded));
  renderSidebarActivity();
}

function renderSidebarActivity() {
  if (!dom.sidebarToolsStatus) return;
  const unfinished = taskState.tasks.filter((task) => !["done", "cancelled"].includes(task.status)).length;
  const count = (status) => Math.max(0, Number(sidebarMediaCounts?.[status]) || 0);
  const processing = count("queued") + count("downloading") + count("saving");
  const attention = count("failed") + count("interrupted");
  const parts = [];
  if (processing) parts.push(`处理中 ${processing}`);
  if (attention) parts.push(`下载待处理 ${attention}`);
  if (count("paused")) parts.push(`已暂停 ${count("paused")}`);
  if (unfinished) parts.push(`待办 ${unfinished}`);
  dom.sidebarToolsStatus.textContent = parts.join(" · ");
  dom.sidebarToolsStatus.title = `全部空间${parts.length ? `：${parts.join("，")}` : "暂无待处理事项"}`;
  dom.sidebarToolsToggle.title = `${sidebarToolsPreference.expanded ? "收起" : "展开"}工具${parts.length ? ` · ${dom.sidebarToolsStatus.title}` : ""}`;
  const mediaButton = document.querySelector('.sidebar-tool-row [data-route="media"]');
  if (mediaButton) {
    let badge = mediaButton.querySelector(".sidebar-media-count");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "nav-count sidebar-media-count";
      mediaButton.appendChild(badge);
    }
    badge.hidden = !processing && !attention && !count("paused");
    badge.textContent = String(processing || attention || count("paused"));
    mediaButton.title = `下载与资料${parts.length ? ` · ${parts.filter((part) => !part.startsWith("待办")).join("，")}` : ""}`;
  }
  if (dom.siteTodayTasks) {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    const scheduled = taskState.tasks.filter((task) => task.workspaceId === activeWorkspaceId() && (task.startAt || task.dueAt) && !["done", "cancelled"].includes(task.status));
    const today = TASK_CALENDAR.expandOccurrences(scheduled, start, end).filter((item) => !item.completed);
    dom.siteTodayTasks.hidden = today.length === 0;
    dom.siteTodayTasks.textContent = `今日 ${today.length} 项日程 · 查看`;
    dom.siteTodayTasks.title = `${workspaceName(activeWorkspaceId())}空间今日未完成日程`;
  }
}

async function refreshSidebarMediaStatus() {
  if (typeof window.siteNest?.mediaLibrary !== "function") return;
  const request = ++sidebarMediaRequest;
  try {
    const result = await window.siteNest.mediaLibrary({ action: "list", limit: 1 });
    if (request !== sidebarMediaRequest) return;
    sidebarMediaCounts = result?.counts || {};
    renderSidebarActivity();
  } catch {
    // Keep the last known counts; the media page offers detailed error/retry UI.
  }
}

function scheduleSidebarMediaStatus() {
  if (sidebarMediaRefreshTimer) return;
  sidebarMediaRefreshTimer = window.setTimeout(() => {
    sidebarMediaRefreshTimer = 0;
    void refreshSidebarMediaStatus();
  }, 500);
}

function recentSites(workspaceId = activeWorkspaceId()) {
  return sitesForWorkspace(workspaceId)
    .map((site, index) => ({ site, index }))
    .sort((left, right) => {
      const leftTime = Date.parse(left.site.lastOpenedAt || "") || 0;
      const rightTime = Date.parse(right.site.lastOpenedAt || "") || 0;
      if (leftTime !== rightTime) return rightTime - leftTime;
      return left.index - right.index;
    })
    .map(({ site }) => site);
}

function closeSiteContextMenu(options = {}) {
  const opener = siteContextMenuOpener;
  siteContextMenuOpener = null;
  siteContextMenuTarget = null;
  dom.appContextMenu.hidden = true;
  dom.appContextMenu.replaceChildren();
  if (options.restoreFocus !== false && opener?.isConnected && opener.checkVisibility()) opener.focus({ preventScroll: true });
}

function contextMenuButton(label, icon, handler, options = {}) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `app-context-menu-button${options.danger ? " is-danger" : ""}`;
  button.setAttribute("role", "menuitem");
  button.append(createIconElement(icon), document.createTextNode(label));
  button.addEventListener("click", () => {
    closeSiteContextMenu();
    void handler();
  });
  return button;
}

function positionAppContextMenu(anchor = {}) {
  const element = anchor.element;
  const active = document.activeElement;
  const opener = element?.tabIndex >= 0 ? element
    : element?.contains(active) && active?.tabIndex >= 0 ? active
      : element?.querySelector('button:not([disabled]),a[href],select:not([disabled]),[tabindex="0"]') || active;
  if (opener && !dom.appContextMenu.contains(opener)) siteContextMenuOpener = opener;
  const sidebarRect = dom.appSidebar.getBoundingClientRect();
  const fromSidebar = anchor.element?.closest?.("#appSidebar");
  const requestedX = Number(anchor.clientX) || anchor.element?.getBoundingClientRect?.().right || 12;
  const requestedY = Number(anchor.clientY) || anchor.element?.getBoundingClientRect?.().bottom || 12;
  requestAnimationFrame(() => {
    if (!siteContextMenuTarget) return;
    const menuRect = dom.appContextMenu.getBoundingClientRect();
    const maxX = fromSidebar
      ? Math.max(8, sidebarRect.right - menuRect.width - 8)
      : Math.max(8, window.innerWidth - menuRect.width - 8);
    const x = Math.max(8, Math.min(maxX, requestedX));
    const y = Math.max(8, Math.min(window.innerHeight - menuRect.height - 8, requestedY));
    dom.appContextMenu.style.left = `${Math.round(x)}px`;
    dom.appContextMenu.style.top = `${Math.round(y)}px`;
    dom.appContextMenu.querySelector(".app-context-menu-button")?.focus();
  });
}

function openSiteContextMenu(site, anchor = {}) {
  if (!site?.id || !site?.url) return;
  siteContextMenuTarget = site;
  const title = document.createElement("strong");
  title.className = "app-context-menu-title";
  title.textContent = `${workspaceName(siteWorkspaceId(site))} · ${site.name}`;
  const divider = document.createElement("div");
  divider.className = "app-context-menu-divider";
  dom.appContextMenu.replaceChildren(
    title,
    contextMenuButton("打开", "compass", () => openSite(site)),
    contextMenuButton("复制页签", "copy", () => duplicateSiteAsTab(site)),
    divider,
    contextMenuButton(isSitePinned(site) ? "取消组内置顶" : "组内置顶", "pin", async () => {
      try {
        const result = await window.siteNest.toggleSitePin(site.id);
        applySiteLibraryEditResult(result);
      } catch (error) { showToast("无法更新站点置顶", error?.message || "请稍后重试", "error"); }
    }),
    contextMenuButton("在独立窗口打开", "external", () =>
      duplicateSiteAsTab(site, { detach: true, anchor }),
    ),
    contextMenuButton("上移站点", "arrow-up", async () => {
      try {
        const result = await window.siteNest.reorderSite({ id: site.id, direction: -1 });
        applySiteLibraryEditResult(result);
      } catch (error) { showToast("无法移动站点", error.message, "error"); }
    }),
    contextMenuButton("下移站点", "arrow-down", async () => {
      try {
        const result = await window.siteNest.reorderSite({ id: site.id, direction: 1 });
        applySiteLibraryEditResult(result);
      } catch (error) { showToast("无法移动站点", error.message, "error"); }
    }),
  );
  if (site.source !== "built-in") dom.appContextMenu.append(contextMenuButton("删除站点", "trash", async () => {
    const { id, name, url, workspaceId, updatedAt } = site;
    const confirmedSite = { id, name, url, workspaceId, updatedAt };
    if (!confirmSiteLibraryDelete([site])) return;
    try {
      const result = await window.siteNest.deleteSite(site.id, confirmedSite);
      applySiteLibraryEditResult(result);
    } catch (error) { showToast("无法删除站点", error.message, "error"); }
  }));
  dom.appContextMenu.hidden = false;
  positionAppContextMenu(anchor);
}

async function copySessionUrl(tabId) {
  try {
    const result = await window.siteNest.copyBrowserTabUrl(tabId);
    showToast("页面链接已复制", hostFromUrl(result?.url || ""));
  } catch (error) {
    showToast("无法复制页面链接", error?.message || "请稍后重试", "error");
  }
}

async function openSessionExternally(tabId) {
  try {
    const result = await window.siteNest.openBrowserTabExternal(tabId);
    showToast("已在外部浏览器打开", hostFromUrl(result?.url || ""));
  } catch (error) {
    showToast("无法外部打开", error?.message || "请稍后重试", "error");
  }
}

async function executeSessionContextAction(session, action) {
  if (!session?.tabId || !action) return;
  if (action === "duplicate") {
    await duplicateExistingBrowserTab(session.tabId);
  } else if (action === "copy-url") {
    await copySessionUrl(session.tabId);
  } else if (action === "open-external") {
    await openSessionExternally(session.tabId);
  } else if (action === "detach") {
    await detachBrowserTabToWindow(session.tabId);
  } else if (action === "reattach") {
    await reattachBrowserTab(session.tabId);
  } else if (action === "toggle-mute") {
    commitBrowserTabResult(await window.siteNest.toggleBrowserTabMute(session.tabId));
  } else if (action === "keep-running" || action === "allow-sleep") {
    browserLifecycleState = await window.siteNest.setBrowserTabKeepRunning(session.tabId, action === "keep-running");
    renderBrowserMemorySettings();
    showToast(action === "keep-running" ? "页签将保持运行" : "页签可以自动休眠", sessionTitle(session));
  } else if (action === "suspend") {
    browserLifecycleState = await window.siteNest.suspendBrowserTab(session.tabId);
    renderBrowserMemorySettings();
    showToast("页签已休眠", "再次选择时会恢复原地址和登录身份");
  } else if (action === "new-group") {
    openTabGroupModal({ workspaceId: session.workspaceId, tabIds: [session.tabId] });
  } else if (action.startsWith("assign-group:")) {
    const groupId = action.slice("assign-group:".length);
    commitTabOrganizationResult(await window.siteNest.assignTabsToGroup(session.workspaceId, [session.tabId], groupId));
  } else if (action === "remove-group") {
    commitTabOrganizationResult(await window.siteNest.assignTabsToGroup(session.workspaceId, [session.tabId], null));
  } else if (action === "suggest-site-group") {
    await openSiteGroupSuggestion(session);
  } else if (action === "organize-duplicates") {
    await openDuplicateTabsDialog(session.workspaceId);
  } else if (action === "restore-recently-closed") {
    await restoreRecentlyClosedBrowserTab();
  } else if (action === "close") {
    await closeSessionFromSidebar(session);
  }
}

async function openTopTabContextMenu(session) {
  if (!session?.tabId) return;
  if (typeof window.siteNest?.showBrowserTabContextMenu !== "function") {
    openSessionContextMenu(session);
    return;
  }
  try {
    const result = await window.siteNest.showBrowserTabContextMenu(session.tabId);
    await executeSessionContextAction(session, result?.action);
  } catch (error) {
    showToast("无法打开页签菜单", error?.message || "请稍后重试", "error");
  }
}

function openSessionContextMenu(session, anchor = {}) {
  if (!session?.tabId) return;
  siteContextMenuTarget = { type: "session", tabId: session.tabId };
  const title = document.createElement("strong");
  title.className = "app-context-menu-title";
  title.textContent = `${workspaceName(session.workspaceId)} · ${sessionTitle(session)}`;
  const divider = document.createElement("div");
  divider.className = "app-context-menu-divider";
  dom.appContextMenu.replaceChildren(
    title,
    contextMenuButton("复制页签", "copy", () => executeSessionContextAction(session, "duplicate")),
    contextMenuButton("复制页面链接", "link", () => executeSessionContextAction(session, "copy-url")),
    contextMenuButton("在外部浏览器打开", "external", () => executeSessionContextAction(session, "open-external")),
    contextMenuButton(session.keepRunning ? "取消保持运行" : "保持运行", "window", () => executeSessionContextAction(session, session.keepRunning ? "allow-sleep" : "keep-running")),
    contextMenuButton("立即休眠", "clock", () => executeSessionContextAction(session, "suspend")),
    divider.cloneNode(),
    contextMenuButton("添加到新分组", "folder", () => executeSessionContextAction(session, "new-group")),
    ...tabGroupsForWorkspaceState(session.workspaceId)
      .filter((group) => group.id !== session.tabGroupId)
      .map((group) => contextMenuButton(`添加到“${group.name}”`, "folder", () => executeSessionContextAction(session, `assign-group:${group.id}`))),
    ...(session.tabGroupId
      ? [contextMenuButton("从分组移除", "route", () => executeSessionContextAction(session, "remove-group"))]
      : []),
    contextMenuButton("将相同站点页签分组", "grid", () => executeSessionContextAction(session, "suggest-site-group")),
    contextMenuButton("整理重复页签", "copy", () => executeSessionContextAction(session, "organize-duplicates")),
    divider,
    contextMenuButton("恢复最近关闭的页签", "arrow-left", () => executeSessionContextAction(session, "restore-recently-closed")),
    contextMenuButton("最近关闭列表…", "nav-history", openRecentlyClosedList),
    contextMenuButton("关闭页签", "close", () => executeSessionContextAction(session, "close"), { danger: true }),
  );
  dom.appContextMenu.hidden = false;
  positionAppContextMenu(anchor);
}

function bindSiteContextMenu(element, site) {
  element.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openSiteContextMenu(site, {
      clientX: event.clientX,
      clientY: event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
      element,
    });
  });
}

function allCurrentSessions(order = "recent") {
  const result = [];
  for (const workspace of workspaces()) {
    const snapshot = appState.workspaceBrowserStates?.[workspace.id] || {};
    const tabs = Array.isArray(snapshot.tabs) ? snapshot.tabs : [];
    tabs.forEach((tab) => result.push({
      ...tab,
      sessionId: tab.sessionId || tab.tabId,
      workspaceId: workspace.id,
      active: workspace.id === activeWorkspaceId() && snapshot.activeTabId === tab.tabId,
    }));
  }
  if (order === "tabs") return result;
  return result.sort((left, right) =>
    Date.parse(right.lastActiveAt || right.updatedAt || 0) -
      Date.parse(left.lastActiveAt || left.updatedAt || 0),
  );
}

function sessionTitle(session) {
  const site = appState.sites.find((item) => item.id === session.siteId);
  return session.title || site?.name || hostFromUrl(session.url) || "未命名页面";
}

async function showSession(session, options = {}) {
  if (!session?.tabId) return;
  if (!canLeaveSettingsSection(null, { skipDirty: options.settingsLeaveApproved })) return null;
  if (!await prepareBrowserWorkspace(session.workspaceId)) return;
  if (!canLeaveSettingsSection(null, { skipDirty: true })) return null;
  const intent = ++workspacePresentationSequence;
  document.querySelectorAll(".local-page").forEach((page) => page.classList.remove("is-visible"));
  dom.browserPage.classList.add("is-visible");
  currentRoute = `session:${session.tabId}`;
  currentSite = appState.sites.find((site) => site.id === session.siteId) || {
    id: `session:${session.tabId}`,
    name: sessionTitle(session),
    shortName: shortName(sessionTitle(session)),
    url: session.url,
    workspaceId: session.workspaceId,
    color: colorFromString(session.url),
  };
  try {
    const result = await window.siteNest.selectBrowserTab(session.tabId, browserBounds());
    if (intent !== workspacePresentationSequence) {
      await reconcileSiteActionPresentation();
      return null;
    }
    commitBrowserTabResult(result);
    updateActiveNavigation();
    renderCurrentSessions();
    requestAnimationFrame(() => requestAnimationFrame(syncBrowserBounds));
  } catch (error) {
    if (intent !== workspacePresentationSequence) {
      await reconcileSiteActionPresentation();
      return null;
    }
    showToast("无法打开当前会话", error?.message || "请稍后重试", "error");
  }
}

async function showTabGroup(group) {
  const sessions = allCurrentSessions()
    .filter((session) => session.workspaceId === group.workspaceId && session.tabGroupId === group.id)
    .sort((left, right) => Date.parse(right.lastActiveAt || 0) - Date.parse(left.lastActiveAt || 0));
  if (!sessions.length) {
    if (group.collapsed) await toggleTabGroup(group);
    showToast("这个分组目前没有页签", group.name);
    return;
  }
  if (!canLeaveSettingsSection(null)) return null;
  if (group.collapsed) {
    try {
      commitTabOrganizationResult(await window.siteNest.updateTabGroup(group.id, { collapsed: false }));
    } catch (error) {
      showToast("无法展开分组", error?.message || "请稍后重试", "error");
      return;
    }
  }
  const preferred = sessions.find((session) => session.tabId === group.lastActiveSessionId) || sessions[0];
  await showSession(preferred, { settingsLeaveApproved: true });
}

async function closeSessionFromSidebar(session) {
  try {
    setPageActionPanelOpen(false);
    const result = await window.siteNest.closeBrowserTab(session.tabId, browserBounds());
    const next = browserStateFromResult(result);
    if (next?.workspaceId === activeWorkspaceId()) handleBrowserState(next);
    appState = await window.siteNest.getState();
    renderAll();
  } catch (error) {
    showToast("无法关闭当前会话", error?.message || "请稍后重试", "error");
  }
}

let currentSessionPointerId = null;
let currentSessionRenderPending = false;
let currentSessionReleaseTimer = null;

function beginCurrentSessionPointer(event) {
  if (event.button !== 0 || !event.target.closest?.('button')) return;
  if (currentSessionReleaseTimer !== null) window.clearTimeout(currentSessionReleaseTimer);
  currentSessionReleaseTimer = null;
  currentSessionPointerId = event.pointerId;
}

function finishCurrentSessionPointer(event) {
  if (currentSessionPointerId === null) return;
  if (event.type.startsWith('pointer') && event.pointerId !== currentSessionPointerId) return;
  currentSessionPointerId = null;
  // pointerup precedes the native click. Replacing its target synchronously
  // would still lose the click, so flush only after this event task completes.
  currentSessionReleaseTimer = window.setTimeout(() => {
    currentSessionReleaseTimer = null;
    if (currentSessionPointerId !== null || !currentSessionRenderPending) return;
    currentSessionRenderPending = false;
    renderCurrentSessions();
  }, 0);
}

function renderCurrentSessions() {
  // Browser title/loading/favicon events may arrive between mouse down/up.
  // Retain the pressed row until its click completes; keyboard updates stay immediate.
  if (currentSessionPointerId !== null || currentSessionReleaseTimer !== null) {
    currentSessionRenderPending = true;
    return;
  }
  if (currentRoute === "sites") renderSiteRecentPages();
  refreshSiteLibrarySessionStatus();
  const focusedKey = dom.currentSessionList.contains(document.activeElement)
    ? document.activeElement.dataset.sessionFocus : null;
  const scrollTop = dom.currentSessionList.scrollTop;
  const visibility = appState.uiSettings?.sessionVisibility === "workspace"
    ? "workspace"
    : "all";
  const sessions = allCurrentSessions("tabs").filter((session) =>
    visibility === "all" || session.workspaceId === activeWorkspaceId(),
  );
  const total = allCurrentSessions().length;
  dom.currentSessionCount.textContent = String(visibility === "all" ? total : sessions.length);
  dom.sessionScopeToggle.textContent = visibility === "all" ? "全部" : "本空间";
  dom.sessionScopeToggle.title = visibility === "all"
    ? "当前显示全部空间会话；点击后仅显示当前空间"
    : "当前仅显示当前空间会话；点击后显示全部空间";
  dom.sessionVisibilitySetting.checked = visibility === "workspace";
  dom.currentSessionList.replaceChildren();
  if (!sessions.length) {
    const empty = document.createElement("div");
    empty.className = "current-session-empty";
    empty.textContent = visibility === "all" ? "暂无打开的页面" : "当前空间暂无打开的页面";
    dom.currentSessionList.appendChild(empty);
    return;
  }
  const appendSessionItem = (session, target) => {
    const item = document.createElement("div");
    item.className = `current-session-item${session.active ? " is-active" : ""}`;
    item.dataset.sessionId = session.tabId;
    const main = document.createElement("button");
    main.type = "button";
    main.className = "current-session-main";
    main.dataset.sessionFocus = `open:${session.tabId}`;
    main.title = sessionTitle(session);
    const favicon = document.createElement("span");
    favicon.className = "session-favicon";
    if (session.favicon) {
      const image = document.createElement("img");
      image.src = session.favicon;
      image.alt = "";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => {
        favicon.replaceChildren(document.createTextNode(shortName(sessionTitle(session))));
      }, { once: true });
      favicon.appendChild(image);
    } else {
      favicon.textContent = shortName(sessionTitle(session));
    }
    const copy = document.createElement("span");
    copy.className = "current-session-copy";
    const title = document.createElement("strong");
    title.textContent = sessionTitle(session);
    const meta = document.createElement("small");
    const badge = document.createElement("span");
    badge.className = "session-workspace-badge";
    badge.textContent = workspaceName(session.workspaceId);
    const lifecycleLabel = session.audible && !session.muted ? " · 正在播放" : session.muted ? " · 已静音" : session.lifecycleState === "suspended"
      ? " · 已休眠"
      : session.keepRunning ? " · 保持运行" : "";
    meta.append(badge, document.createTextNode(`${hostFromUrl(session.url)}${lifecycleLabel}`));
    copy.append(title, meta);
    main.append(favicon, copy);
    main.addEventListener("click", () => void showSession(session));

    const actions = document.createElement("span");
    actions.className = "current-session-actions";
    const close = document.createElement("button");
    close.type = "button";
    close.dataset.sessionFocus = `close:${session.tabId}`;
    close.title = "关闭会话";
    close.setAttribute("aria-label", `关闭 ${sessionTitle(session)}`);
    close.appendChild(createIconElement("close"));
    close.addEventListener("click", (event) => {
      event.stopPropagation();
      void closeSessionFromSidebar(session);
    });
    const more = document.createElement("button");
    more.type = "button";
    more.dataset.sessionFocus = `more:${session.tabId}`;
    more.title = "更多操作";
    more.setAttribute("aria-label", `${sessionTitle(session)} 的更多操作`);
    more.appendChild(createIconElement("copy"));
    more.addEventListener("click", (event) => {
      event.stopPropagation();
      openSessionContextMenu(session, { element: more });
    });
    actions.append(close, more);
    item.append(main, actions);
    item.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openSessionContextMenu(session, {
        clientX: event.clientX,
        clientY: event.clientY,
        screenX: event.screenX,
        screenY: event.screenY,
        element: item,
      });
    });
    target.appendChild(item);
  };

  const groupedSessionIds = new Set();
  for (const workspace of workspaces()) {
    const workspaceSessions = sessions.filter((session) => session.workspaceId === workspace.id);
    for (const group of tabGroupsForWorkspaceState(workspace.id)) {
      const groupSessions = workspaceSessions.filter((session) => session.tabGroupId === group.id)
        .sort((left, right) => (Number(left.groupSortOrder) || 0) - (Number(right.groupSortOrder) || 0));
      if (!groupSessions.length) continue;
      groupSessions.forEach((session) => groupedSessionIds.add(session.tabId));
      const section = document.createElement("section");
      section.className = "current-session-group";
      section.dataset.tabGroupId = group.id;
      const label = document.createElement("button");
      label.type = "button";
      label.className = "current-session-group-label";
      label.dataset.sessionFocus = `group:${group.id}`;
      label.classList.toggle("is-active", groupSessions.some((session) => session.active));
      label.title = `${workspace.name} · ${group.name}`;
      label.append(
        createIconElement(group.collapsed ? "chevron-right" : "chevron-down"),
        createIconElement(group.iconKey || "folder"),
        document.createTextNode(group.name),
      );
      const meta = document.createElement("small");
      meta.textContent = `${workspace.name} · ${groupSessions.length}`;
      label.appendChild(meta);
      label.addEventListener("click", () => void toggleTabGroup(group));
      label.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        event.stopPropagation();
        openTabGroupContextMenu(group, { clientX: event.clientX, clientY: event.clientY, element: label });
      });
      section.appendChild(label);
      if (!group.collapsed) groupSessions.forEach((session) => appendSessionItem(session, section));
      dom.currentSessionList.appendChild(section);
    }
  }
  sessions
    .filter((session) => !groupedSessionIds.has(session.tabId))
    .forEach((session) => appendSessionItem(session, dom.currentSessionList));
  if (focusedKey) {
    [...dom.currentSessionList.querySelectorAll("[data-session-focus]")]
      .find((button) => button.dataset.sessionFocus === focusedKey)?.focus({ preventScroll: true });
  }
  dom.currentSessionList.scrollTop = scrollTop;
}

const POPUP_MODE_LABELS = {
  popup: "受控弹窗",
  tab: "栖页页签",
  external: "外部浏览器",
  ask: "每次询问",
  block: "阻止",
};

function popupPolicies() {
  return Array.isArray(appState.uiSettings?.sitePopupPolicies)
    ? appState.uiSettings.sitePopupPolicies
    : [];
}

function normalizePopupHostnameInput(rawValue) {
  const value = String(rawValue || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
  if (!/^(?:\*\.)?[a-z0-9.-]+$/i.test(value) || !value.includes(".")) {
    throw new Error("请输入有效域名，例如 accounts.sap.com 或 *.example.com");
  }
  return value.slice(0, 253);
}

function renderPopupPolicies() {
  if (!dom.popupPolicyList) return;
  const policies = popupPolicies();
  dom.popupPolicyCount.textContent = policies.length ? `${policies.length} 条规则` : "自动判断";
  dom.popupPolicyList.replaceChildren();
  if (!policies.length) {
    const empty = document.createElement("div");
    empty.className = "popup-policy-empty";
    empty.textContent = "暂无自定义规则；OAuth、SSO、POST 登录窗口将由栖页自动识别。";
    dom.popupPolicyList.appendChild(empty);
    return;
  }
  policies.forEach((policy) => {
    const row = document.createElement("div");
    row.className = "popup-policy-row";
    const copy = document.createElement("div");
    const host = document.createElement("strong");
    host.textContent = policy.hostnamePattern;
    const details = document.createElement("small");
    details.textContent = [
      POPUP_MODE_LABELS[policy.mode] || "每次询问",
      policy.preserveOpener !== false ? "保留 opener" : "隔离 opener",
      policy.allowPost ? "允许 POST" : "阻止 POST",
    ].join(" · ");
    copy.append(host, details);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "text-button text-button--quiet";
    remove.textContent = "删除";
    remove.addEventListener("click", async () => {
      const next = policies.filter((item) => item.hostnamePattern !== policy.hostnamePattern);
      try {
        const result = await window.siteNest.updateUiSettings({ sitePopupPolicies: next });
        appState = result.state || { ...appState, uiSettings: result.uiSettings };
        renderPopupPolicies();
        showToast("弹窗规则已删除", policy.hostnamePattern);
      } catch (error) {
        showToast("无法删除弹窗规则", error?.message || "请稍后重试", "error");
      }
    });
    row.append(copy, remove);
    dom.popupPolicyList.appendChild(row);
  });
}

const BROWSER_MEMORY_LABELS = { saver: "节省内存", standard: "标准", performance: "性能优先" };

function renderBrowserMemorySettings(snapshot = browserLifecycleState, force = false) {
  if (!dom.browserMemoryMode) return;
  const settings = snapshot?.settings || appState.uiSettings?.browserMemory || { mode: "standard", inactiveMinutes: 15 };
  const feedback = settingsFormActions.get('memory');
  if (force || (!feedback?.isDirty && !feedback?.isBusy)) {
    dom.browserMemoryMode.value = settings.mode || "standard";
    dom.browserMemoryInactiveMinutes.value = String(settings.inactiveMinutes ?? 15);
    feedback?.sync();
  }
  dom.browserMemoryStatus.textContent = BROWSER_MEMORY_LABELS[settings.mode] || "标准";
  const counts = snapshot?.counts || {};
  dom.browserMemoryRuntime.textContent = `活动 ${counts.active || 0} · 预热 ${counts.warm || 0} · 已休眠 ${counts.suspended || 0}${counts.crashed ? ` · 异常 ${counts.crashed}` : ""}`;
}

function browserResourcePanelVisible() {
  const panel = document.getElementById("browserMemorySettings");
  return !document.hidden && currentRoute === "settings" && panel?.isConnected && !panel.classList.contains("is-collapsed") && panel.getClientRects().length > 0;
}

function syncBrowserResourcePolling() {
  if (browserResourceTimer) clearTimeout(browserResourceTimer);
  browserResourceTimer = null;
  if (!browserResourcePanelVisible()) return;
  void refreshBrowserResources();
  browserResourceTimer = setTimeout(syncBrowserResourcePolling, 5000);
}

async function refreshBrowserResources() {
  if (browserResourceLoading || !browserResourcePanelVisible() || !window.siteNest?.getBrowserResources) return;
  browserResourceLoading = true;
  const button = document.getElementById("refreshBrowserResources");
  button.disabled = true;
  try {
    const snapshot = await window.siteNest.getBrowserResources();
    if (!browserResourcePanelVisible()) return;
    const size = value => value === null || !Number.isFinite(value) ? "不可用" : `${(value / 1024).toFixed(1)} MiB`;
    document.getElementById("browserResourceTotal").textContent = `应用私有内存 ${size(snapshot.privateKiB)} · ${snapshot.processes.length} 个进程`;
    const host = document.getElementById("browserResourceTabs");
    const states = { active: "正在显示", warm: "后台运行", suspended: "已休眠", restoring: "恢复中", crashed: "异常" };
    const reasons = { selected: "当前正在显示", "recent-background": "保留最近使用的预热页", "keep-running": "已设置保持运行", "page-loaded": "页面已加载，等待检查", "detached-window": "独立窗口正在显示" };
    if (!host.contains(document.activeElement)) {
      host.replaceChildren();
      if (!snapshot.tabs.length) host.textContent = "暂无网页标签。";
      for (const tab of snapshot.tabs.slice(0, 200)) {
        const row = document.createElement("article");
        row.className = "browser-resource-row";
        const copy = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = tab.title || tab.host || "网页标签";
        const note = document.createElement("small");
        const reason = reasons[tab.reason] || (/^[a-z-]+$/.test(tab.reason) ? "等待后台休眠检查" : tab.reason);
        note.textContent = `${states[tab.state] || tab.state} · ${tab.pid ? `PID ${tab.pid}` : "无网页进程"} · ${reason}`;
        copy.append(title, note);
        const actions = document.createElement("div");
        actions.className = "browser-resource-actions";
        for (const [label, disabled, run] of [
          [tab.keepRunning ? "取消保持" : "保持运行", false, () => window.siteNest.setBrowserTabKeepRunning(tab.tabId, !tab.keepRunning)],
          ["立即休眠", !tab.canSuspend, () => window.siteNest.suspendBrowserTab(tab.tabId)],
        ]) {
          const action = document.createElement("button");
          action.type = "button"; action.className = "secondary-button compact-button";
          action.textContent = label; action.disabled = disabled;
          action.addEventListener("click", async () => {
            action.disabled = true;
            try { await run(); }
            catch (error) { showToast("页面暂不能休眠或更新", error?.message || "请重试", "error"); }
            finally { action.blur(); await refreshBrowserResources(); }
          });
          actions.appendChild(action);
        }
        row.append(copy, actions); host.appendChild(row);
      }
    }
    const processes = document.getElementById("browserResourceProcesses");
    processes.replaceChildren();
    for (const item of snapshot.processes) {
      const line = document.createElement("p");
      line.textContent = `PID ${item.pid} · ${item.type} · 私有 ${size(item.privateKiB)} · 工作集 ${size(item.workingSetKiB)}`;
      processes.appendChild(line);
    }
  } catch (error) {
    document.getElementById("browserResourceTotal").textContent = `采样失败：${error?.message || "请刷新重试"}`;
  } finally { browserResourceLoading = false; button.disabled = false; }
}

async function loadBrowserLifecycle() {
  if (typeof window.siteNest?.getBrowserLifecycle !== "function") return browserLifecycleState;
  try {
    browserLifecycleState = await window.siteNest.getBrowserLifecycle();
    renderBrowserMemorySettings();
  } catch (error) {
    showToast("无法读取网页内存状态", error?.message || "请稍后重试", "error");
  }
  return browserLifecycleState;
}

function renderTranslationSettings(force = false) {
  renderCompanionHeader();
  if (!dom.translationConfigForm) return;
  const feedback = settingsFormActions.get('translation');
  if (!force && (feedback?.isDirty || feedback?.isBusy)) return;
  const settings = translationStatusCache?.settings || appState.uiSettings?.translation || {};
  const publicConfig = settings.publicConfig || {};
  const configured = translationStatusCache?.configured === true;
  const legacyUnconfiguredDefault = !configured &&
    publicConfig.baseUrl === "https://api.openai.com/v1" &&
    publicConfig.model === "gpt-4o-mini";
  if (document.activeElement !== dom.translationApiBase) {
    dom.translationApiBase.value = legacyUnconfiguredDefault
      ? DEFAULT_DEEPSEEK_API_BASE
      : publicConfig.baseUrl || DEFAULT_DEEPSEEK_API_BASE;
  }
  if (document.activeElement !== dom.translationModel) {
    dom.translationModel.value = legacyUnconfiguredDefault
      ? DEFAULT_DEEPSEEK_MODEL
      : publicConfig.model || DEFAULT_DEEPSEEK_MODEL;
  }
  dom.translationSourceLanguage.value = settings.sourceLanguage || "auto";
  dom.translationTargetLanguage.value = settings.targetLanguage || "zh-CN";
  dom.translationDefaultMode.value = settings.defaultMode || "bilingual";
  dom.translationSelectionButton.checked = settings.selectionButtonEnabled !== false;
  dom.translationShortPronunciation.value = settings.shortSelectionPronunciationMode || "pronunciation-with-explanation";
  dom.translationShortPronunciationMax.value = String(settings.shortSelectionMaxCharacters || DEFAULT_SHORT_PRONUNCIATION_MAX);
  dom.translationShortPronunciationMax.disabled = dom.translationShortPronunciation.value === "off";
  dom.translationSettingsStatus.textContent = configured ? "DeepSeek 已配置" : "DeepSeek 未配置";
  dom.translationSettingsStatus.classList.toggle("status-pill--success", configured);
  dom.translatePageButton.classList.toggle("is-configured", configured);
  dom.translatePageButton.title = configured ? "使用 DeepSeek 翻译本页" : "翻译本页（DeepSeek 未配置）";
  dom.translationApiKey.placeholder = translationStatusCache?.hasApiKey
    ? "密钥已安全保存；留空保持不变"
    : "输入 API Key";
  feedback?.sync();
}

async function loadTranslationStatus() {
  if (typeof window.siteNest?.getTranslationStatus !== "function") return null;
  try {
    translationStatusCache = await window.siteNest.getTranslationStatus();
    if (translationStatusCache?.settings) {
      appState.uiSettings = {
        ...(appState.uiSettings || {}),
        translation: translationStatusCache.settings,
      };
    }
    renderTranslationSettings();
    return translationStatusCache;
  } catch (error) {
    translationStatusCache = { configured: false, hasApiKey: false };
    renderTranslationSettings();
    showToast("无法读取翻译配置", error?.message || "系统安全存储不可用", "error");
    return null;
  }
}

function translationFormPayload() {
  return {
    baseUrl: dom.translationApiBase.value.trim(),
    model: dom.translationModel.value.trim(),
    apiKey: dom.translationApiKey.value.trim(),
    sourceLanguage: dom.translationSourceLanguage.value,
    targetLanguage: dom.translationTargetLanguage.value,
    defaultMode: dom.translationDefaultMode.value,
    selectionButtonEnabled: dom.translationSelectionButton.checked,
    shortSelectionPronunciationMode: dom.translationShortPronunciation.value,
    shortSelectionMaxCharacters: Number(dom.translationShortPronunciationMax.value || DEFAULT_SHORT_PRONUNCIATION_MAX),
  };
}

const TASK_PRIORITY_LABELS = { low: "低", normal: "普通", high: "高", urgent: "紧急" };
const TASK_STATUS_LABELS = { todo: "待办", doing: "进行中", done: "已完成", cancelled: "已取消" };
const TASK_CALENDAR = window.QiyeTaskCalendar;
const TASK_RECURRENCE_LABELS = {
  none: "不重复",
  daily: "每天",
  weekly: "每周",
  weekdays: "每个工作日（周一至周五）",
  "monthly-date": "每月同日",
  "monthly-weekday": "每月同周次",
  yearly: "每年同日",
  custom: "自定义",
};
const TIMELINE_TYPE_LABELS = {
  achievement: "成就",
  turningPoint: "重大转折",
  responsibility: "职责变化",
  projectMilestone: "项目里程碑",
  decision: "重要决定",
  growth: "成长经历",
  personalEvent: "个人事件",
  challenge: "挑战",
  other: "其他",
};
const TIMELINE_IMPORTANCE_LABELS = { normal: "普通", important: "重要", major: "重大" };
const TIMELINE_DIRECTION_LABELS = { positive: "正向", neutral: "中性记录", negative: "负向" };

function localDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function startOfLocalWeek(value = new Date()) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  const day = date.getDay() || 7;
  date.setDate(date.getDate() - day + 1);
  return date;
}

function isoWeekNumber(value) {
  const date = new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
}

function taskDate(task) {
  return task.dueAt || task.startAt || task.createdAt;
}

function taskDueLabel(task) {
  if (!task.dueAt) return "未设置截止时间";
  const date = new Date(task.dueAt);
  return task.allDay
    ? date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })
    : date.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function taskSort(left, right) {
  const priority = { urgent: 0, high: 1, normal: 2, low: 3 };
  const leftTime = Date.parse(left.dueAt || left.startAt || "9999-12-31");
  const rightTime = Date.parse(right.dueAt || right.startAt || "9999-12-31");
  return leftTime - rightTime || priority[left.priority] - priority[right.priority] || String(left.orderKey).localeCompare(String(right.orderKey));
}

function timelineEventForId(eventId) {
  return timelineState.events.find((event) => event.id === String(eventId || "")) || null;
}

function timelineTrackName(trackId) {
  return timelineState.tracks.find((track) => track.id === trackId)?.name || (trackId === "work" ? "工作线" : "个人线");
}

function timelineDateLabel(event) {
  const [year, month, day] = String(event.startDate || "").split("-");
  const start = event.datePrecision === "year"
    ? `${year} 年`
    : event.datePrecision === "month"
      ? `${year} 年 ${Number(month)} 月`
      : `${year} 年 ${Number(month)} 月 ${Number(day)} 日`;
  if (event.ongoing) return `${start}至今`;
  if (!event.endDate) return start;
  const [endYear, endMonth, endDay] = String(event.endDate).split("-");
  const end = event.datePrecision === "year"
    ? `${endYear} 年`
    : event.datePrecision === "month"
      ? `${endYear} 年 ${Number(endMonth)} 月`
      : `${endYear} 年 ${Number(endMonth)} 月 ${Number(endDay)} 日`;
  return `${start}—${end}`;
}

function timelineDateValueForPrecision(value, precision) {
  const text = String(value || "");
  if (precision === "year") return text.slice(0, 4);
  if (precision === "month") {
    if (/^\d{4}$/.test(text)) return `${text}-01`;
    return text.slice(0, 7);
  }
  if (/^\d{4}$/.test(text)) return `${text}-01-01`;
  if (/^\d{4}-\d{2}$/.test(text)) return `${text}-01`;
  return text.slice(0, 10);
}

function configureTimelineDateInput(input, precision, value = input.value) {
  input.type = precision === "year" ? "number" : precision === "month" ? "month" : "date";
  if (precision === "year") {
    input.min = "1";
    input.max = "9999";
    input.step = "1";
  } else {
    input.removeAttribute("min");
    input.removeAttribute("max");
    input.removeAttribute("step");
  }
  input.value = timelineDateValueForPrecision(value, precision);
}

function syncTimelineDateFields() {
  dom.timelineEndDate.disabled = dom.timelineOngoing.checked;
  dom.timelineEndDate.min = dom.timelineStartDate.value || (dom.timelineDatePrecision.value === "year" ? "1" : "");
  const endBeforeStart = dom.timelineDatePrecision.value === "year"
    ? Number(dom.timelineEndDate.value) < Number(dom.timelineStartDate.value)
    : dom.timelineEndDate.value < dom.timelineStartDate.value;
  dom.timelineEndDate.setCustomValidity(!dom.timelineOngoing.checked && dom.timelineEndDate.value &&
    dom.timelineStartDate.value && endBeforeStart
    ? "结束日期不能早于发生／开始日期" : "");
}

function timelineDefaultTrack(workspaceId) {
  if (workspaceId === "work") return "work";
  if (workspaceId === "personal") return "personal";
  return timelineState.settings.lastTrackId || "personal";
}

function recordFormActions(form) {
  return window.QiyeFormActions.bind(form, {
    cancelButton: form.querySelector('[data-close-modal]'),
    dirtyMessage: "有未提交的修改",
  });
}

async function runRecordFormOperation(modal, form, options) {
  if (modal.getAttribute("aria-busy") === "true") return false;
  const actions = recordFormActions(form);
  const closeButtons = [...modal.querySelectorAll('[data-close-modal]')].map(button => [button, button.disabled]);
  const previousFocus = form.contains(document.activeElement) ? document.activeElement : null;
  if (!actions.begin()) return false;
  const wasInert = form.inert;
  form.inert = true;
  modal.setAttribute("aria-busy", "true");
  modal.querySelector('.modal-close-guard')?.remove();
  closeButtons.forEach(([button]) => { button.disabled = true; });
  const verb = options.removing ? "删除" : "保存";
  if (options.removing) {
    actions.status.textContent = `正在${verb}… 请稍候`;
    form.querySelector('button[type="submit"]').textContent = "处理中…";
  }
  let committed = false;
  try {
    const result = await options.write();
    committed = true;
    options.written?.(result);
    options.apply(result);
    actions.saved(`已${verb}`);
    if (options.close !== false) closeModal(modal);
    options.after?.();
    showToast(options.title, options.detail);
    return true;
  } catch (error) {
    if (committed) {
      // A rendering failure after IPC success must never offer another create.
      actions.saved(`${options.label}已${verb} · 显示未更新`);
      if (options.close !== false) closeModal(modal);
      showToast(`${options.label}已${verb}`, `记录已${verb}，页面暂未刷新。重新打开后查看，无需再次提交。`, "error");
      return true;
    }
    const details = {
      fallback: `${options.label}${verb}未完成`, retained: "当前输入已保留",
      nextStep: options.removing ? "请稍后重新点击删除。" : "请检查后点击“重试保存”。",
      retryLabel: !options.removing,
    };
    actions.failed(error, details);
    showToast(`无法${verb}${options.label}`, actions.status.textContent, "error");
    return false;
  } finally {
    form.inert = wasInert;
    modal.removeAttribute("aria-busy");
    closeButtons.forEach(([button, disabled]) => { button.disabled = disabled; });
    if (modal.classList.contains("is-open") && document.activeElement === document.body && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  }
}

function openTimelineEventModal(event = null, draft = {}) {
  if (dom.timelineEventModal.getAttribute("aria-busy") === "true") return;
  closeTimelineDetail();
  const value = event || draft || {};
  const workspaceId = value.workspaceId || activeWorkspaceId();
  const precision = value.datePrecision || "day";
  dom.timelineEventForm.reset();
  dom.timelineEventId.value = event?.id || "";
  dom.timelineEventModalTitle.textContent = event ? "编辑时间轴记录" : "添加时间轴记录";
  dom.timelineEventTitle.value = value.title || "";
  dom.timelineEventTrack.value = value.trackId || timelineDefaultTrack(workspaceId);
  dom.timelineEventWorkspace.value = workspaceId;
  dom.timelineEventType.value = value.type || "other";
  dom.timelineDatePrecision.value = precision;
  configureTimelineDateInput(dom.timelineStartDate, precision, value.startDate || localDateKey(new Date()));
  configureTimelineDateInput(dom.timelineEndDate, precision, value.endDate || "");
  dom.timelineImportance.value = value.importance || "normal";
  dom.timelineImpactDirection.value = value.impactDirection || "neutral";
  dom.timelineImpactLevel.value = String(value.impactLevel || 1);
  dom.timelineOngoing.checked = value.ongoing === true;
  syncTimelineDateFields();
  dom.timelineSummary.value = value.summary || "";
  dom.timelineBackground.value = value.background || "";
  dom.timelineAction.value = value.action || "";
  dom.timelineResult.value = value.result || "";
  dom.timelineImpact.value = value.impact || "";
  dom.timelineEvidence.value = value.evidence || "";
  dom.timelineTags.value = (value.tags || []).join(", ");
  renderContentTagPicker("timeline", value.tagIds || []);
  dom.timelineSourceType.value = value.sourceType || "manual";
  dom.timelineSourceId.value = value.sourceId || "";
  dom.timelineSourceTitle.value = value.sourceTitle || "";
  dom.timelineSourceUrl.value = value.sourceUrl || "";
  dom.timelineSourceHostname.value = value.sourceHostname || "";
  dom.timelineRelatedTaskIds.value = JSON.stringify(value.relatedTaskIds || []);
  const sourceLabel = value.sourceUrl
    ? `来源网页：${value.sourceTitle || value.sourceHostname || value.sourceUrl}\n${value.sourceUrl}`
    : value.relatedTaskIds?.length
      ? `关联日程：${value.relatedTaskIds.join("、")}`
      : "";
  dom.timelineSourcePreview.hidden = !sourceLabel;
  dom.timelineSourcePreview.textContent = sourceLabel;
  dom.deleteTimelineEventButton.classList.toggle("is-hidden", !event);
  recordFormActions(dom.timelineEventForm).resetBaseline();
  openModal(dom.timelineEventModal);
}

function timelineEventFormPayload() {
  let relatedTaskIds = [];
  try { relatedTaskIds = JSON.parse(dom.timelineRelatedTaskIds.value || "[]"); } catch { relatedTaskIds = []; }
  const trackId = dom.timelineEventTrack.value;
  return {
    id: dom.timelineEventId.value || undefined,
    trackId,
    workspaceId: dom.timelineEventWorkspace.value,
    type: dom.timelineEventType.value,
    title: dom.timelineEventTitle.value.trim(),
    summary: dom.timelineSummary.value,
    background: dom.timelineBackground.value,
    action: dom.timelineAction.value,
    result: dom.timelineResult.value,
    impact: dom.timelineImpact.value,
    evidence: dom.timelineEvidence.value,
    startDate: dom.timelineStartDate.value,
    endDate: dom.timelineOngoing.checked ? null : dom.timelineEndDate.value || null,
    datePrecision: dom.timelineDatePrecision.value,
    ongoing: dom.timelineOngoing.checked,
    impactDirection: dom.timelineImpactDirection.value,
    impactLevel: Number(dom.timelineImpactLevel.value) || 1,
    importance: dom.timelineImportance.value,
    tags: dom.timelineTags.value.split(/[,，]/).map((item) => item.trim()).filter(Boolean),
    tagIds: tagIdsForPicker("timeline"),
    relatedTaskIds,
    sourceType: dom.timelineSourceType.value || "manual",
    sourceId: dom.timelineSourceId.value || null,
    sourceTitle: dom.timelineSourceTitle.value || null,
    sourceUrl: dom.timelineSourceUrl.value || null,
    sourceHostname: dom.timelineSourceHostname.value || null,
    iconKey: trackId === "work" ? "grid" : "home",
    accentKey: trackId,
  };
}

function openTaskAsTimelineDraft(task) {
  if (!task || task.status !== "done") return;
  openTimelineEventModal(null, {
    trackId: timelineDefaultTrack(task.workspaceId),
    workspaceId: task.workspaceId,
    type: "achievement",
    title: task.title,
    summary: task.notes || "",
    startDate: localDateKey(task.completedAt || new Date()),
    datePrecision: "day",
    importance: ["urgent", "high"].includes(task.priority) ? "important" : "normal",
    tags: task.tags || [],
    tagIds: task.tagIds || [],
    relatedTaskIds: [task.id],
    sourceType: "task",
    sourceId: task.id,
    sourceTitle: task.title,
    iconKey: "check",
    accentKey: timelineDefaultTrack(task.workspaceId),
  });
}

async function openCurrentPageAsTimelineDraft() {
  try {
    const draft = await window.siteNest.getTimelinePageDraft();
    openTimelineEventModal(null, draft);
  } catch (error) {
    showToast("无法读取当前页面", error?.message || "请确认网页仍然打开", "error");
  }
}

function filteredTimelineEvents() {
  const settings = timelineState.settings;
  const selectedTrackId = settings.selectedTrackId === "work" ? "work" : "personal";
  const query = String(settings.search || "").trim().toLocaleLowerCase("zh-CN");
  return timelineState.events.filter((event) => {
    if (event.trackId !== selectedTrackId) return false;
    const view = timelineTrackView();
    if (view.scope === "month") {
      const start = timelineDateParts(event.startDate);
      const end = timelineDateParts(event.endDate);
      const year = Number(view.selectedYear || timelineState.loadedYear);
      const month = Number(view.selectedMonth);
      const startsBeforeEnd = start && (start.year < year || (start.year === year && start.month <= month));
      const endsAfterStart = event.ongoing || (end && (end.year > year || (end.year === year && end.month >= month)));
      if (!startsBeforeEnd || !((start.year === year && start.month === month) || endsAfterStart)) return false;
    }
    if (settings.typeFilter !== "all" && event.type !== settings.typeFilter) return false;
    if (!query) return true;
    return [
      event.title,
      event.summary,
      event.background,
      event.action,
      event.result,
      event.impact,
      event.evidence,
      event.sourceTitle,
      event.sourceHostname,
      ...(event.tags || []),
    ].join(" ").toLocaleLowerCase("zh-CN").includes(query);
  });
}

function timelineTrackView() {
  const trackId = timelineState.settings.selectedTrackId === "work" ? "work" : "personal";
  return timelineState.settings.trackViews?.[trackId] || {
    selectedYear: Number(timelineState.loadedYear || timelineState.settings.selectedYear) || new Date().getFullYear(),
    selectedMonth: null,
    scope: "year",
    zoom: 1,
  };
}

function timelineDateParts(value) {
  const match = String(value || "").match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
  return match ? { year: Number(match[1]), month: Number(match[2] || 1), day: Number(match[3] || 1) } : null;
}

function timelineDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function buildTimelineWaveform(events, year, scope, month) {
  return window.QiyeTimelineWaveform.buildTimelineWaveform(events, {
    year, scope, month, trackId: timelineState.settings.selectedTrackId,
  });
}

function createTimelineEventCard(event) {
  const card = document.createElement("article");
  card.className = "timeline-event-card";
  card.dataset.timelineEventId = event.id;
  card.dataset.track = event.trackId;
  card.dataset.trackLabel = timelineTrackName(event.trackId);
  card.dataset.importance = event.importance;
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  if (event.id === timelineFocusEventId) card.classList.add("is-focused");
  const top = document.createElement("div");
  top.className = "timeline-event-topline";
  const date = document.createElement("span");
  date.textContent = timelineDateLabel(event);
  const badge = document.createElement("span");
  badge.className = `timeline-event-badge${event.importance === "major" ? " timeline-event-badge--major" : ""}`;
  badge.textContent = `${TIMELINE_TYPE_LABELS[event.type] || "其他"} · ${TIMELINE_IMPORTANCE_LABELS[event.importance] || "普通"}`;
  top.append(date, badge);
  const title = document.createElement("h3");
  title.textContent = event.title;
  card.append(top, title);
  if (event.summary) {
    const summary = document.createElement("p");
    summary.textContent = event.summary;
    card.appendChild(summary);
  }
  if (event.tags?.length) {
    const tags = document.createElement("div");
    tags.className = "timeline-event-tags";
    event.tags.slice(0, 5).forEach((tag) => {
      const item = document.createElement("span");
      item.textContent = tag;
      tags.appendChild(item);
    });
    card.appendChild(tags);
  }
  if (event.sourceHostname || event.relatedTaskIds?.length) {
    const source = document.createElement("span");
    source.className = "timeline-event-source";
    source.textContent = event.sourceHostname
      ? `来源：${event.sourceHostname}`
      : `关联 ${event.relatedTaskIds.length} 个日程`;
    card.appendChild(source);
  }
  card.addEventListener("click", (clickEvent) => openTimelineEventDetail(event, clickEvent.currentTarget));
  card.addEventListener("keydown", (keyEvent) => {
    if (["Enter", " "].includes(keyEvent.key)) {
      keyEvent.preventDefault();
      openTimelineEventDetail(event, card);
    }
  });
  return card;
}

function closeTimelineDetail() {
  if (!dom.timelineDetailLayer) return;
  activeTimelineDetailId = null;
  activeTimelineDetailAnchor = null;
  dom.timelineDetailLayer.classList.remove("is-open");
  dom.timelineDetailLayer.setAttribute("aria-hidden", "true");
  dom.timelineDetailCard?.style.removeProperty("--task-detail-left");
  dom.timelineDetailCard?.style.removeProperty("--task-detail-top");
}

function addTimelineDetailRow(label, value) {
  if (!value) return;
  const row = document.createElement("dl");
  row.className = "task-detail-row";
  const term = document.createElement("dt");
  term.textContent = label;
  const detail = document.createElement("dd");
  detail.textContent = value;
  detail.title = value;
  row.append(term, detail);
  dom.timelineDetailContent.appendChild(row);
}

function renderTimelineDetail() {
  const event = timelineEventForId(activeTimelineDetailId);
  if (!event) {
    closeTimelineDetail();
    return;
  }
  const isWork = event.trackId === "work";
  dom.timelineDetailEyebrow.textContent = isWork ? "工作记录详情" : "个人记录详情";
  dom.timelineDetailColor.style.setProperty("--schedule-color", isWork ? "#25806b" : "#873cff");
  dom.timelineDetailTitle.textContent = event.title;
  dom.timelineDetailWhen.textContent = timelineDateLabel(event);
  dom.timelineDetailContent.replaceChildren();
  addTimelineDetailRow("类型", `${TIMELINE_TYPE_LABELS[event.type] || "其他"} · ${TIMELINE_IMPORTANCE_LABELS[event.importance] || "普通"}`);
  addTimelineDetailRow("摘要", event.summary);
  addTimelineDetailRow("事件强度", `${TIMELINE_DIRECTION_LABELS[event.impactDirection] || "中性记录"} · ${event.impactLevel || 1}级`);
  const primaryRows = [...dom.timelineDetailContent.children];
  addTimelineDetailRow("背景", event.background);
  addTimelineDetailRow("行动", event.action);
  addTimelineDetailRow("结果", event.result);
  addTimelineDetailRow("影响", event.impact);
  addTimelineDetailRow("证据", event.evidence);
  addTimelineDetailRow("轨道", timelineTrackName(event.trackId));
  addTimelineDetailRow("空间", workspaceName(event.workspaceId));
  addTimelineDetailRow("标签", [
    ...(event.tags || []),
    ...(event.tagIds || []).map((tagId) => contentTagState.tags.find((tag) => tag.id === tagId)?.canonicalName || ""),
  ].filter(Boolean).join("、") || "无标签");
  addTimelineDetailRow("来源", event.sourceTitle || event.sourceHostname || (event.relatedTaskIds?.length ? `关联 ${event.relatedTaskIds.length} 个日程` : "手动记录"));
  const more = document.createElement("details");
  more.className = "timeline-detail-more";
  const summary = document.createElement("summary");
  summary.textContent = "更多详情";
  more.appendChild(summary);
  if (event.summary) {
    const fullSummary = document.createElement("p");
    fullSummary.textContent = event.summary;
    more.appendChild(fullSummary);
  }
  [...dom.timelineDetailContent.children].filter(row => !primaryRows.includes(row)).forEach(row => more.appendChild(row));
  dom.timelineDetailContent.appendChild(more);
}

function openTimelineEventDetail(event, anchor = null) {
  if (!event || !dom.timelineDetailLayer) return;
  activeTimelineDetailId = event.id;
  activeTimelineDetailAnchor = anchor;
  renderTimelineDetail();
  dom.timelineDetailLayer.classList.add("is-open");
  dom.timelineDetailLayer.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => {
    positionTimelineDetail();
    dom.timelineDetailClose.focus();
  });
}

function positionTimelineDetail() {
  const card = dom.timelineDetailCard;
  const anchor = activeTimelineDetailAnchor;
  positionAnchoredDetail(card, dom.timelineDetailLayer, anchor);
  if (!anchor?.isConnected || !anchor.closest('.timeline-waveform-svg')) return;
  const plot = anchor.closest('.timeline-waveform-scroll').getBoundingClientRect();
  const point = anchor.getBoundingClientRect();
  const top = Math.max(14, plot.top + 16, Math.min(point.top - card.offsetHeight / 2, plot.bottom - card.offsetHeight - 42));
  card.style.setProperty('--task-detail-top', `${Math.min(top, innerHeight - card.offsetHeight - 14)}px`);
}

function renderTimelineCluster(events, anchor) {
  dom.timelineCanvas.querySelector(".timeline-cluster-list")?.remove();
  const panel = document.createElement("section");
  panel.className = "timeline-cluster-list";
  const heading = document.createElement("strong");
  heading.textContent = `${events[0]?.startDate || ""} · ${events.length} 条记录`;
  const close = document.createElement("button");
  close.type = "button";
  close.className = "icon-button";
  close.setAttribute("aria-label", "关闭事件簇");
  close.appendChild(createIconElement("close"));
  close.addEventListener("click", () => panel.remove());
  panel.append(heading, close);
  events.forEach((event) => panel.appendChild(createTimelineEventCard(event)));
  dom.timelineCanvas.appendChild(panel);
  anchor?.setAttribute("aria-expanded", "true");
}

function renderTimelineCanvas(events) {
  // Measure the live layout before clearing it: removing the chart can hide the
  // page scrollbar and transiently add its width to the next SVG.
  const canvasWidth = dom.timelineCanvas.clientWidth;
  closeTimelineDetail();
  dom.timelineCanvas.replaceChildren();
  const settings = timelineState.settings;
  const view = timelineTrackView();
  const year = Number(timelineState.loadedYear || view.selectedYear || settings.selectedYear);
  const month = Number(view.selectedMonth) || 1;
  const scope = view.scope === "month" ? "month" : "year";
  const waveform = buildTimelineWaveform(events, year, scope, month);
  const svgNs = "http://www.w3.org/2000/svg";
  const width = Math.round(Math.max(620, canvasWidth - 2) * (Number(view.zoom) || 1));
  const height = 320;
  const left = 48;
  const right = 28;
  const baseline = 145;
  const amplitude = 20;
  const x = (position) => left + position * (width - left - right);
  const y = (value) => baseline - value * amplitude;
  const svg = document.createElementNS(svgNs, "svg");
  svg.classList.add("timeline-waveform-svg");
  svg.dataset.track = settings.selectedTrackId;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${year} 年${settings.selectedTrackId === "work" ? "工作" : "个人"}${scope === "month" ? `${month} 月` : "年度"}事件趋势图`);
  const baselineLine = document.createElementNS(svgNs, "line");
  baselineLine.setAttribute("x1", String(left));
  baselineLine.setAttribute("x2", String(width - right));
  baselineLine.setAttribute("y1", String(baseline));
  baselineLine.setAttribute("y2", String(baseline));
  baselineLine.classList.add("timeline-waveform-baseline");
  svg.appendChild(baselineLine);
  for (const value of [-5, 0, 5]) {
    if (value) {
      const grid = document.createElementNS(svgNs, "line");
      for (const [key, val] of Object.entries({ x1: left, x2: width - right, y1: y(value), y2: y(value) })) grid.setAttribute(key, String(val));
      grid.classList.add("timeline-waveform-grid");
      svg.appendChild(grid);
    }
    const tick = document.createElementNS(svgNs, "text");
    tick.setAttribute("x", "32");
    tick.setAttribute("y", String(y(value) + 4));
    tick.setAttribute("text-anchor", "end");
    tick.classList.add("timeline-waveform-label");
    tick.textContent = value > 0 ? `+${value}` : String(value);
    svg.appendChild(tick);
  }
  const path = document.createElementNS(svgNs, "path");
  path.setAttribute("d", window.QiyeTimelineWaveform.trendPath(waveform.samples, x, y));
  path.classList.add("timeline-waveform-path", `timeline-waveform-path--${settings.selectedTrackId}`);
  svg.appendChild(path);
  const ticks = window.QiyeTimelineWaveform.dateAxis(waveform);
  let lastRecordedX = -Infinity;
  let lastRecordedRow = 0;
  ticks.forEach((tick, index) => {
    const { position } = tick;
    const recorded = tick.events.length > 0;
    const row = recorded && x(position) - lastRecordedX < 35 && lastRecordedRow === 0 ? 1 : 0;
    if (recorded) { lastRecordedX = x(position); lastRecordedRow = row; }
    const capsule = document.createElementNS(svgNs, "g");
    capsule.classList.add("timeline-date-tick");
    capsule.dataset.recorded = String(recorded);
    if (recorded) {
      const pill = document.createElementNS(svgNs, "rect");
      const pillWidth = scope === "month" ? 32 : 40;
      for (const [key, value] of Object.entries({x: x(position) - pillWidth / 2, y: 266 + row * 23, width: pillWidth, height: 20, rx: 7})) pill.setAttribute(key, String(value));
      capsule.appendChild(pill);
    }
    const label = document.createElementNS(svgNs, "text");
    label.textContent = tick.label;
    label.setAttribute("x", x(position).toFixed(2));
    label.setAttribute("y", String(280 + row * 23));
    label.setAttribute("text-anchor", "middle");
    label.classList.add("timeline-waveform-label");
    if (scope === "month") label.classList.add("timeline-waveform-label--day");
    if (recorded) label.classList.add("timeline-waveform-label--recorded");
    // Quiet ordinary ticks may be hidden when the viewport is narrow; recorded dates remain.
    if (!recorded && scope === "month" && width < 880 && (index % 2 || ticks.some(other => other.events.length && Math.abs(x(other.position) - x(position)) < 30))) label.style.opacity = "0";
    if (scope === "year" || recorded) {
      label.setAttribute("tabindex", "0");
      label.setAttribute("role", "button");
      label.setAttribute("aria-label", scope === "year" ? `查看 ${index + 1} 月` : `${tick.label}，${tick.events.length} 条记录`);
      const activate = () => scope === "year" ? void setTimelineTrackView({ selectedMonth: index + 1, scope: "month" })
        : tick.events.length === 1 ? openTimelineEventDetail(tick.events[0], capsule) : renderTimelineCluster(tick.events, capsule);
      capsule.addEventListener("click", activate);
      label.addEventListener("keydown", (event) => {
        if (["Enter", " "].includes(event.key)) { event.preventDefault(); activate(); }
      });
    }
    capsule.appendChild(label);
    svg.appendChild(capsule);
  });
  waveform.clusters.forEach((cluster) => {
    const group = document.createElementNS(svgNs, "g");
    group.classList.add("timeline-waveform-node");
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    group.setAttribute("aria-expanded", "false");
    group.dataset.timelineEventId = cluster.events[0].id;
    group.setAttribute("aria-label", cluster.events.length > 1
      ? `${cluster.events[0].startDate}，${cluster.events.length} 条记录`
      : `${cluster.events[0].startDate}，${cluster.events[0].title}`);
    const title = document.createElementNS(svgNs, "title");
    title.textContent = cluster.events.map((event) => `${event.title} · ${TIMELINE_DIRECTION_LABELS[event.impactDirection] || "中性记录"} · 强度 ${event.impactLevel || 1}`).join("；");
    const circle = document.createElementNS(svgNs, "circle");
    circle.setAttribute("cx", x(cluster.position).toFixed(2));
    circle.setAttribute("cy", y(cluster.value).toFixed(2));
    circle.setAttribute("r", cluster.events.length > 1 ? "9" : cluster.events.some((event) => event.importance === "major") ? "6" : "4.5");
    circle.dataset.direction = cluster.direction;
    group.append(title, circle);
    if (cluster.events.length > 1) {
      const count = document.createElementNS(svgNs, "text");
      count.textContent = `+${cluster.events.length - 1}`;
      count.setAttribute("x", x(cluster.position).toFixed(2));
      count.setAttribute("y", (y(cluster.value) + 3.5).toFixed(2));
      count.setAttribute("text-anchor", "middle");
      count.classList.add("timeline-waveform-count");
      group.appendChild(count);
    }
    const activate = () => cluster.events.length === 1
      ? openTimelineEventDetail(cluster.events[0], group)
      : renderTimelineCluster(cluster.events, group);
    group.addEventListener("click", activate);
    group.addEventListener("keydown", (event) => {
      if (["Enter", " "].includes(event.key)) { event.preventDefault(); activate(); }
    });
    svg.appendChild(group);
  });
  const scroller = document.createElement("div");
  scroller.className = "timeline-waveform-scroll";
  scroller.tabIndex = 0;
  scroller.setAttribute("aria-label", `${svg.getAttribute("aria-label")}；滚轮可在月与日之间缩放`);
  scroller.title = "滚轮向上：查看选中月份的每日记录；滚轮向下：返回全年，保留所选月份";
  scroller.addEventListener("wheel", (wheelEvent) => {
    if (timelineScaleChangePending || Math.abs(wheelEvent.deltaY) < 4) return;
    if (scope === "year" && wheelEvent.deltaY < 0) {
      const today = new Date();
      const targetMonth = Number(view.selectedMonth) || (today.getFullYear() === year ? today.getMonth() + 1 : 1);
      wheelEvent.preventDefault();
      timelineScaleChangePending = true;
      void setTimelineTrackView({ selectedMonth: targetMonth, scope: "month" }).finally(() => { timelineScaleChangePending = false; });
    } else if (scope === "month" && wheelEvent.deltaY > 0) {
      wheelEvent.preventDefault();
      timelineScaleChangePending = true;
      void setTimelineTrackView({ selectedMonth: month, scope: "year" }).finally(() => { timelineScaleChangePending = false; });
    }
  }, { passive: false });
  scroller.appendChild(svg);
  dom.timelineCanvas.appendChild(scroller);
  const explanation = document.createElement("p");
  explanation.className = "timeline-form-help";
  explanation.textContent = "高度 = 记录强度 1–5；正向／中性向上，负向向下。连线只连接事件，不代表未记录日期的数据。同日多条展示强度最高的一条，点击可查看全部；持续时间见记录详情。";
  dom.timelineCanvas.appendChild(explanation);
  if (!waveform.events.length) {
    const empty = document.createElement("p");
    empty.className = "timeline-waveform-empty";
    empty.textContent = `当前${settings.selectedTrackId === "work" ? "工作" : "个人"}时间轴没有记录。`;
    dom.timelineCanvas.appendChild(empty);
  }
}

function renderTimelineList(events) {
  closeTimelineDetail();
  dom.timelineList.replaceChildren();
  const header = document.createElement("div");
  header.className = "timeline-list-header";
  ["日期", "轨道", "类型", "标题", "方向", "影响", "重要", "内容标签", "操作"].forEach((label) => {
    const cell = document.createElement("span");
    cell.textContent = label;
    header.appendChild(cell);
  });
  dom.timelineList.appendChild(header);
  if (!events.length) {
    const empty = document.createElement("div");
    empty.className = "timeline-empty";
    empty.textContent = "当前筛选条件下没有时间轴记录。";
    dom.timelineList.appendChild(empty);
    return;
  }
  events.forEach((event) => {
    const row = document.createElement("article");
    row.className = "timeline-list-row";
    row.tabIndex = 0;
    row.setAttribute("role", "button");
    row.dataset.timelineEventId = event.id;
    if (event.id === timelineFocusEventId) row.classList.add("is-focused");
    const values = [
      timelineDateLabel(event),
      timelineTrackName(event.trackId),
      TIMELINE_TYPE_LABELS[event.type] || "其他",
      event.title,
      TIMELINE_DIRECTION_LABELS[event.impactDirection] || "中性记录",
      String(event.impactLevel || 1),
      TIMELINE_IMPORTANCE_LABELS[event.importance] || "普通",
      (event.tags || []).join("、") || "—",
    ];
    values.forEach((value, index) => {
      const cell = document.createElement(index === 3 ? "strong" : "span");
      cell.textContent = value;
      row.appendChild(cell);
    });
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "编辑";
    edit.addEventListener("click", (clickEvent) => {
      clickEvent.stopPropagation();
      openTimelineEventModal(event);
    });
    row.appendChild(edit);
    row.addEventListener("click", (clickEvent) => openTimelineEventDetail(event, clickEvent.currentTarget));
    row.addEventListener("keydown", (keyEvent) => {
      if (keyEvent.target !== row) return;
      if (["Enter", " "].includes(keyEvent.key)) {
        keyEvent.preventDefault();
        openTimelineEventDetail(event, row);
      }
    });
    dom.timelineList.appendChild(row);
  });
}

function renderTimeline() {
  if (!dom.timelinePanel || currentTaskView !== "timeline") return;
  const settings = timelineState.settings;
  const trackView = timelineTrackView();
  if (document.activeElement !== dom.timelineYearInput) dom.timelineYearInput.value = String(timelineState.loadedYear || trackView.selectedYear || settings.selectedYear);
  dom.timelineTrackSwitch.querySelectorAll("[data-timeline-track]").forEach((button) => {
    const active = button.dataset.timelineTrack === settings.selectedTrackId;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  dom.timelineTypeFilter.value = settings.typeFilter || "all";
  if (document.activeElement !== dom.timelineSearchInput) dom.timelineSearchInput.value = settings.search || "";
  dom.timelineViewSwitch.querySelectorAll("[data-timeline-view]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.timelineView === settings.viewMode);
  });
  dom.timelineScaleSwitch.querySelectorAll("[data-timeline-scale]").forEach((button) => {
    const activeScale = trackView.scope === "month" ? "day" : "month";
    const active = button.dataset.timelineScale === activeScale;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
    button.disabled = settings.viewMode === "list";
  });
  dom.timelineZoomHint.textContent = trackView.scope === "month"
    ? `${trackView.selectedMonth} 月按日查看 · 滚轮向下返回月`
    : `滚轮向上查看 ${Number(trackView.selectedMonth) || (new Date().getFullYear() === Number(trackView.selectedYear) ? new Date().getMonth() + 1 : 1)} 月每日记录`;
  dom.timelineZoomHint.classList.toggle("is-hidden", settings.viewMode === "list");
  const events = filteredTimelineEvents();
  const scopeLabel = trackView.scope === "month" ? `${trackView.selectedMonth} 月 · 日刻度` : "月刻度";
  dom.timelineResultSummary.textContent = timelineState.loading
    ? "正在读取本机时间轴…"
    : `${timelineState.loadedYear || trackView.selectedYear || settings.selectedYear} 年 · ${settings.selectedTrackId === "work" ? "工作" : "个人"} · ${scopeLabel} · ${events.length} 条记录`;
  dom.timelineMonthNav.classList.toggle("is-hidden", settings.viewMode === "list");
  dom.timelineCanvas.hidden = settings.viewMode === "list";
  dom.timelineList.hidden = settings.viewMode !== "list";
  if (settings.viewMode === "list") renderTimelineList(events);
  else renderTimelineCanvas(events);
  dom.timelineMonthNav.querySelectorAll("[data-timeline-month]").forEach((button) => {
    button.classList.toggle("is-active", Number(button.dataset.timelineMonth) === Number(trackView.selectedMonth));
  });
  if (timelineFocusEventId) {
    requestAnimationFrame(() => {
      const target = document.querySelector(`[data-timeline-event-id="${CSS.escape(timelineFocusEventId)}"]`);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }
}

function applyTimelineSnapshot(snapshot = {}) {
  timelineState = {
    ...timelineState,
    loadedYear: Number(snapshot.year) || timelineState.loadedYear,
    tracks: Array.isArray(snapshot.tracks) ? snapshot.tracks : timelineState.tracks,
    events: Array.isArray(snapshot.events) ? snapshot.events : timelineState.events,
    settings: snapshot.settings || timelineState.settings,
    review: snapshot.review || timelineState.review,
    loading: false,
  };
  appState.timelineTracks = timelineState.tracks;
  appState.timelineEvents = timelineState.events;
  appState.timelineUiSettings = timelineState.settings;
  renderTimeline();
}

async function loadTimelineYear(year, options = {}) {
  const targetYear = Number(year) || new Date().getFullYear();
  if (!options.force && timelineState.loadedYear === targetYear && !timelineState.loading) {
    renderTimeline();
    return timelineState;
  }
  const requestId = (timelineState.requestId || 0) + 1;
  timelineState = { ...timelineState, loading: true, requestId };
  renderTimeline();
  try {
    const snapshot = await window.siteNest.getTimeline({ year: targetYear, trackId: timelineState.settings.selectedTrackId });
    if (timelineState.requestId !== requestId) return timelineState;
    applyTimelineSnapshot(snapshot);
  } catch (error) {
    timelineState.loading = false;
    renderTimeline();
    showToast("无法读取时间轴", error?.message || "请稍后重试", "error");
  }
  return timelineState;
}

async function setTimelineSettings(patch) {
  try {
    const snapshot = await window.siteNest.updateTimelineSettings(patch);
    applyTimelineSnapshot(snapshot);
    return snapshot;
  } catch (error) {
    showToast("无法保存时间轴视图", error?.message || "请稍后重试", "error");
    return null;
  }
}

async function setTimelineYear(year, options = {}) {
  const target = Math.max(1, Math.min(9999, Number(year) || new Date().getFullYear()));
  if (options.focusEventId) timelineFocusEventId = options.focusEventId;
  const trackId = timelineState.settings.selectedTrackId === "work" ? "work" : "personal";
  const snapshot = await setTimelineSettings({
    selectedYear: target,
    trackViews: { [trackId]: { ...timelineTrackView(), selectedYear: target } },
  });
  if (!snapshot || Number(snapshot.year) !== target) await loadTimelineYear(target, { force: true });
  return timelineState;
}

async function setTimelineTrackView(patch = {}) {
  const trackId = timelineState.settings.selectedTrackId === "work" ? "work" : "personal";
  const nextView = { ...timelineTrackView(), ...patch };
  return setTimelineSettings({
    selectedYear: nextView.selectedYear,
    trackViews: { [trackId]: nextView },
  });
}

function showTimelineReview() {
  const review = timelineState.review;
  if (!review) return;
  dom.timelineReviewTitle.textContent = `${review.year} 年度回顾`;
  dom.timelineReviewStats.replaceChildren();
  [
    ["年度事件", review.stats.total],
    ["工作线", review.stats.work],
    ["个人线", review.stats.personal],
    ["成就", review.stats.achievements],
    ["重大转折", review.stats.turningPoints],
    ["重大事件", review.stats.major],
  ].forEach(([label, value]) => {
    const item = document.createElement("article");
    const small = document.createElement("small");
    small.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = String(value || 0);
    item.append(small, strong);
    dom.timelineReviewStats.appendChild(item);
  });
  dom.timelineReviewText.textContent = review.text || "本年度暂无记录。";
  openModal(dom.timelineReviewModal);
}

async function exportTimeline(format) {
  try {
    const view = timelineTrackView();
    const result = await window.siteNest.exportTimeline({
      year: timelineState.loadedYear || view.selectedYear || timelineState.settings.selectedYear,
      format,
      trackId: timelineState.settings.selectedTrackId,
      scope: view.scope,
      month: view.selectedMonth,
    });
    if (!result.canceled) showToast("时间轴已导出", result.filePath);
  } catch (error) {
    showToast("无法导出时间轴", error?.message || "请稍后重试", "error");
  }
}

async function setTaskCompleted(task, completed) {
  if (task._occurrenceAt || (task.recurrence?.frequency && task.recurrence.frequency !== "none" && task.status !== "done")) {
    openTaskDetail(taskForId(task.id) || task, null, task._occurrenceAt);
    return;
  }
  try {
    const result = await window.siteNest.setTaskStatus(task.id, completed ? "done" : "todo");
    applyTaskSnapshot(result);
  } catch (error) {
    showToast("无法更新日程", error?.message || "请稍后重试", "error");
  }
}

function createTaskCard(task, options = {}) {
  const card = document.createElement("article");
  card.className = `local-task-card${options.compact ? " local-task-card--compact" : ""}`;
  card.dataset.taskId = task.id;
  card.dataset.priority = task.priority;
  card.dataset.status = task.status;
  const checkbox = document.createElement("button");
  checkbox.type = "button";
  checkbox.className = "task-complete-button";
  checkbox.setAttribute("aria-label", task.status === "done" ? "标记为未完成" : "标记完成");
  checkbox.appendChild(createIconElement(task.status === "done" ? "check" : "clock"));
  checkbox.addEventListener("click", (event) => {
    event.stopPropagation();
    void setTaskCompleted(task, task.status !== "done");
  });
  const copy = document.createElement("div");
  copy.className = "local-task-copy";
  const title = document.createElement("strong");
  title.textContent = task.title;
  const meta = document.createElement("div");
  meta.className = "local-task-meta";
  const due = document.createElement("span");
  due.textContent = taskDueLabel(task);
  const workspace = document.createElement("span");
  workspace.textContent = workspaceName(task.workspaceId);
  const priority = document.createElement("span");
  priority.className = `task-priority task-priority--${task.priority}`;
  priority.textContent = TASK_PRIORITY_LABELS[task.priority] || "普通";
  meta.append(due, workspace, priority);
  if (task.reminderOffsets?.length && task.dueAt) {
    const reminder = document.createElement("span");
    reminder.className = "task-reminder-indicator";
    reminder.title = `${task.reminderOffsets.length} 个本地提醒`;
    reminder.appendChild(createIconElement("clock"));
    meta.appendChild(reminder);
  }
  copy.append(title, meta);
  card.append(checkbox, copy);
  if (task.status === "done") {
    const timeline = document.createElement("button");
    timeline.type = "button";
    timeline.className = "task-timeline-button";
    timeline.title = "记录为时间轴事件（确认后才创建）";
    timeline.append(createIconElement("route"), document.createTextNode("记录时间轴"));
    timeline.addEventListener("click", (event) => {
      event.stopPropagation();
      openTaskAsTimelineDraft(task);
    });
    card.appendChild(timeline);
  }
  card.style.setProperty("--schedule-color", TASK_CALENDAR.normalizeColor(task.color));
  card.addEventListener("click", (event) => openTaskDetail(taskForId(task.id) || task, event.currentTarget, task._occurrenceAt));
  return card;
}

function taskForId(taskId) {
  return taskState.tasks.find((task) => task.id === String(taskId || "")) || null;
}

function localTimeInputValue(value, fallback = "") {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.valueOf())) return fallback;
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function localDateTimeFromParts(dateValue, timeValue, options = {}) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateValue || ""));
  if (!match) return null;
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(String(timeValue || ""));
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    options.endOfDay ? 23 : Number(timeMatch?.[1] || 0),
    options.endOfDay ? 59 : Number(timeMatch?.[2] || 0),
    options.endOfDay ? 59 : 0,
    options.endOfDay ? 999 : 0,
  );
  return Number.isNaN(date.valueOf()) ? null : date;
}

function setTaskDateFields(task, day) {
  const anchor = day ? new Date(day) : new Date();
  if (!task) {
    const now = new Date();
    if (!day || localDateKey(anchor) === localDateKey(now)) {
      const roundedMinutes = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 30) * 30;
      if (roundedMinutes >= 24 * 60) anchor.setHours(23, 59, 0, 0);
      else anchor.setHours(Math.floor(roundedMinutes / 60), roundedMinutes % 60, 0, 0);
    } else {
      anchor.setHours(9, 0, 0, 0);
    }
  }
  const defaultEnd = new Date(anchor.valueOf() + 60 * 60_000);
  const start = task?.startAt ? new Date(task.startAt) : anchor;
  const end = task?.dueAt ? new Date(task.dueAt) : defaultEnd;
  dom.taskStartDate.value = localDateKey(start);
  dom.taskStartTime.value = localTimeInputValue(start, "09:00");
  dom.taskEndTime.value = localTimeInputValue(end, "10:00");
  dom.taskEndDate.value = localDateKey(end);
}

function weekdayLabel(value) {
  const date = new Date(value);
  return ["日", "一", "二", "三", "四", "五", "六"][date.getDay()] || "";
}

function weekdayNumber(value) {
  const day = new Date(value).getDay();
  return day === 0 ? 7 : day;
}

function monthWeekOrdinal(value) {
  const date = new Date(value);
  return Math.floor((date.getDate() - 1) / 7) + 1;
}

function syncTaskRecurrenceLabels() {
  const start = localDateTimeFromParts(dom.taskStartDate.value, dom.taskStartTime.value || "00:00") || new Date();
  const weekly = dom.taskRecurrence.querySelector('option[value="weekly"]');
  const monthlyDate = dom.taskRecurrence.querySelector('option[value="monthly-date"]');
  const monthlyWeekday = dom.taskRecurrence.querySelector('option[value="monthly-weekday"]');
  const yearly = dom.taskRecurrence.querySelector('option[value="yearly"]');
  if (weekly) weekly.textContent = `每周${weekdayLabel(start)}`;
  if (monthlyDate) monthlyDate.textContent = `每月 ${start.getDate()} 日`;
  if (monthlyWeekday) monthlyWeekday.textContent = `每月第 ${monthWeekOrdinal(start)} 个周${weekdayLabel(start)}`;
  if (yearly) yearly.textContent = `每年 ${start.getMonth() + 1} 月 ${start.getDate()} 日`;
}

function syncTaskAllDayFields() {
  const allDay = dom.taskAllDay.checked;
  dom.taskForm.classList.toggle("is-all-day", allDay);
  dom.taskStartTime.disabled = allDay;
  dom.taskEndTime.disabled = allDay;
  dom.taskStartTime.required = !allDay;
  dom.taskEndTime.required = !allDay;
}

function syncTaskRecurrenceFields() {
  const frequency = dom.taskRecurrence.value;
  dom.taskRecurrenceCustom.hidden = frequency !== "custom";
  dom.taskRecurrenceUntil.disabled = frequency === "none";
  if (frequency === "none") dom.taskRecurrenceUntil.value = "";
  syncTaskRecurrenceLabels();
}

function openTaskModal(task = null, day = null) {
  if (dom.taskModal.getAttribute("aria-busy") === "true") return;
  closeTaskDetail();
  dom.taskForm.reset();
  dom.taskId.value = task?.id || "";
  dom.taskModalTitle.textContent = task ? "修改日程" : "创建日程";
  dom.taskTitle.value = task?.title || "";
  dom.taskNotes.value = task?.notes || "";
  dom.taskWorkspace.value = task?.workspaceId || activeWorkspaceId();
  dom.taskPriority.value = task?.priority || "normal";
  dom.taskStatus.value = task?.status || "todo";
  dom.taskColor.value = TASK_CALENDAR.normalizeColor(task?.color);
  setTaskDateFields(task, day);
  dom.taskAllDay.checked = task?.allDay === true;
  const recurrence = TASK_CALENDAR.normalizeRecurrence(task?.recurrence);
  dom.taskRecurrence.value = recurrence.frequency;
  dom.taskRecurrenceUntil.value = recurrence.until ? localDateKey(recurrence.until) : "";
  dom.taskRecurrenceInterval.value = String(recurrence.interval || 1);
  dom.taskRecurrenceUnit.value = recurrence.customUnit || "week";
  const selectedWeekdays = recurrence.weekdays.length ? recurrence.weekdays : [weekdayNumber(dom.taskStartDate.value)];
  dom.taskForm.querySelectorAll('input[name="taskRecurrenceWeekday"]').forEach((input) => {
    input.checked = selectedWeekdays.includes(Number(input.value));
  });
  const standard = new Set([0, 5, 10, 15, 30, 60, 1440]);
  dom.taskForm.querySelectorAll('input[name="taskReminder"]').forEach((input) => {
    input.checked = task?.reminderOffsets?.includes(Number(input.value)) || false;
  });
  const custom = task?.reminderOffsets?.find((offset) => !standard.has(offset));
  dom.taskCustomReminder.value = Number.isFinite(custom) ? String(custom) : "";
  renderContentTagPicker("task", task?.tagIds || []);
  dom.deleteTaskButton.classList.toggle("is-hidden", !task);
  taskPreviewDate = localDateTimeFromParts(dom.taskStartDate.value, "00:00") || new Date();
  syncTaskAllDayFields();
  syncTaskRecurrenceFields();
  recordFormActions(dom.taskForm).resetBaseline();
  openModal(dom.taskModal);
  renderTaskDayPreview({ scrollToDraft: true });
  requestAnimationFrame(() => dom.taskTitle.focus());
}

function taskFormPayload() {
  const reminderOffsets = Array.from(dom.taskForm.querySelectorAll('input[name="taskReminder"]:checked'))
    .map((input) => Number(input.value));
  const custom = Number(dom.taskCustomReminder.value);
  if (dom.taskCustomReminder.value !== "" && Number.isFinite(custom) && custom >= 0) reminderOffsets.push(custom);
  const allDay = dom.taskAllDay.checked;
  const start = localDateTimeFromParts(dom.taskStartDate.value, allDay ? "00:00" : dom.taskStartTime.value);
  const end = localDateTimeFromParts(dom.taskEndDate.value, allDay ? "23:59" : dom.taskEndTime.value, { endOfDay: allDay });
  if (!start || !end) throw new Error("请填写完整的开始与结束日期");
  if (end < start) throw new Error("结束时间不能早于开始时间");
  const frequency = dom.taskRecurrence.value;
  const until = frequency === "none" || !dom.taskRecurrenceUntil.value
    ? null
    : localDateTimeFromParts(dom.taskRecurrenceUntil.value, "23:59", { endOfDay: true });
  if (until && until < start) throw new Error("重复结束日期不能早于日程开始日期");
  let weekdays = [];
  if (frequency === "weekly") weekdays = [weekdayNumber(start)];
  if (frequency === "weekdays") weekdays = [1, 2, 3, 4, 5];
  if (frequency === "custom") {
    weekdays = Array.from(dom.taskForm.querySelectorAll('input[name="taskRecurrenceWeekday"]:checked')).map((input) => Number(input.value));
  }
  return {
    id: dom.taskId.value || undefined,
    title: dom.taskTitle.value.trim(),
    notes: dom.taskNotes.value,
    workspaceId: dom.taskWorkspace.value,
    priority: dom.taskPriority.value,
    status: dom.taskStatus.value,
    color: TASK_CALENDAR.normalizeColor(dom.taskColor.value),
    startAt: start.toISOString(),
    dueAt: end.toISOString(),
    allDay,
    recurrence: {
      frequency,
      interval: frequency === "custom" ? Number(dom.taskRecurrenceInterval.value) || 1 : 1,
      weekdays,
      customUnit: dom.taskRecurrenceUnit.value,
      until: until?.toISOString() || null,
    },
    reminderOffsets,
    tagIds: tagIdsForPicker("task"),
  };
}

function formatTaskClock(value) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function taskDateRangeLabel(task) {
  const interval = TASK_CALENDAR.taskInterval(task);
  if (!interval) return "未设置时间";
  const startDate = interval.start.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  const endDate = interval.end.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
  if (task.allDay) return startDate === endDate ? `${startDate} · 全天` : `${startDate} — ${endDate} · 全天`;
  const start = `${startDate} ${formatTaskClock(interval.start)}`;
  const end = localDateKey(interval.start) === localDateKey(interval.end)
    ? formatTaskClock(interval.end)
    : `${endDate} ${formatTaskClock(interval.end)}`;
  return `${start} — ${end}`;
}

function taskRecurrenceLabel(task) {
  const recurrence = TASK_CALENDAR.normalizeRecurrence(task?.recurrence);
  if (recurrence.frequency === "none") return "不重复";
  let label = TASK_RECURRENCE_LABELS[recurrence.frequency] || "不重复";
  const start = TASK_CALENDAR.taskInterval(task)?.start;
  if (recurrence.frequency === "weekly" && start) label = `每周${weekdayLabel(start)}`;
  if (recurrence.frequency === "monthly-date" && start) label = `每月 ${start.getDate()} 日`;
  if (recurrence.frequency === "monthly-weekday" && start) label = `每月第 ${monthWeekOrdinal(start)} 个周${weekdayLabel(start)}`;
  if (recurrence.frequency === "yearly" && start) label = `每年 ${start.getMonth() + 1} 月 ${start.getDate()} 日`;
  if (recurrence.frequency === "custom") {
    const unit = { day: "天", week: "周", month: "月" }[recurrence.customUnit] || "周";
    const days = recurrence.weekdays.length ? ` · 周${recurrence.weekdays.map((day) => "一二三四五六日"[day - 1]).join("、")}` : "";
    label = `每 ${recurrence.interval} ${unit}${days}`;
  }
  return recurrence.until ? `${label} · 至 ${new Date(recurrence.until).toLocaleDateString("zh-CN")}` : label;
}

function taskReminderLabel(task) {
  if (!task.reminderOffsets?.length) return "无提醒";
  return task.reminderOffsets.map((offset) => {
    if (offset === 0) return "开始时";
    if (offset < 60) return `提前 ${offset} 分钟`;
    if (offset % 1440 === 0) return `提前 ${offset / 1440} 天`;
    if (offset % 60 === 0) return `提前 ${offset / 60} 小时`;
    return `提前 ${offset} 分钟`;
  }).join("、");
}

function closeTaskDetail() {
  if (!dom.taskDetailLayer) return;
  activeTaskDetailId = null;
  activeTaskDetailAnchor = null;
  dom.taskDetailLayer.classList.remove("is-open");
  dom.taskDetailLayer.setAttribute("aria-hidden", "true");
  dom.taskDetailCard?.style.removeProperty("--task-detail-left");
  dom.taskDetailCard?.style.removeProperty("--task-detail-top");
}

function positionAnchoredDetail(card, layer, anchor) {
  if (!card || !layer?.classList.contains("is-open")) return;
  const margin = 14;
  const gap = 10;
  const width = card.offsetWidth || 380;
  const height = card.offsetHeight || 460;
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const anchorRect = anchor?.isConnected && typeof anchor.getBoundingClientRect === "function"
    ? anchor.getBoundingClientRect()
    : null;
  let left = (viewportWidth - width) / 2;
  let top = (viewportHeight - height) / 2;
  if (anchorRect) {
    if (anchorRect.right + gap + width <= viewportWidth - margin) left = anchorRect.right + gap;
    else if (anchorRect.left - gap - width >= margin) left = anchorRect.left - gap - width;
    else left = anchorRect.left + anchorRect.width / 2 - width / 2;
    if (anchorRect.bottom + gap + height <= viewportHeight - margin) top = anchorRect.bottom + gap;
    else if (anchorRect.top - gap - height >= margin) top = anchorRect.top - gap - height;
    else top = anchorRect.top - 42;
  }
  left = Math.max(margin, Math.min(left, viewportWidth - width - margin));
  top = Math.max(margin, Math.min(top, viewportHeight - height - margin));
  card.style.setProperty("--task-detail-left", `${Math.round(left)}px`);
  card.style.setProperty("--task-detail-top", `${Math.round(top)}px`);
}

function positionTaskDetail(anchor = activeTaskDetailAnchor) {
  positionAnchoredDetail(dom.taskDetailCard, dom.taskDetailLayer, anchor);
}

function addTaskDetailRow(label, value) {
  const row = document.createElement("dl");
  row.className = "task-detail-row";
  const term = document.createElement("dt");
  term.textContent = label;
  const detail = document.createElement("dd");
  detail.textContent = value || "—";
  row.append(term, detail);
  dom.taskDetailContent.appendChild(row);
  return row;
}

function renderTaskDetail() {
  const task = taskForId(activeTaskDetailId);
  if (!task) {
    closeTaskDetail();
    return;
  }
  const color = TASK_CALENDAR.normalizeColor(task.color);
  dom.taskDetailColor.style.setProperty("--schedule-color", color);
  dom.taskDetailTitle.textContent = task.title;
  dom.taskDetailWhen.textContent = taskDateRangeLabel(task);
  dom.taskDetailContent.replaceChildren();
  addTaskDetailRow("重复", taskRecurrenceLabel(task));
  const recurring = task.recurrence?.frequency && task.recurrence.frequency !== "none" && task.status !== "done" && task.status !== "cancelled";
  if (recurring) {
    const dateLabel = document.createElement("label");
    dateLabel.className = "task-occurrence-date";
    dateLabel.textContent = "本次日期（只改变完成范围，不修改重复规则）";
    const date = document.createElement("input");
    date.type = "date";
    date.value = activeTaskOccurrenceAt ? localDateKey(activeTaskOccurrenceAt) : "";
    date.setAttribute("aria-label", "本次日期");
    date.addEventListener("change", () => {
      const selected = TASK_CALENDAR.expandOccurrences([task], `${date.value}T12:00:00`, `${date.value}T12:00:00`)
        .find(item => item.startKey === date.value);
      activeTaskOccurrenceAt = selected?.start.toISOString() || null;
      date.setCustomValidity(selected ? "" : "该日期不在重复规则内");
      if (!selected) date.reportValidity();
      updateTaskOccurrenceAction(task);
    });
    dateLabel.appendChild(date);
    dom.taskDetailContent.appendChild(dateLabel);
    addTaskDetailRow("本次状态", "待完成").dataset.occurrenceStatus = "true";
  }
  addTaskDetailRow("执行任务", task.notes || "未填写执行说明");
  addTaskDetailRow("提前提醒", taskReminderLabel(task));
  addTaskDetailRow("空间", workspaceName(task.workspaceId));
  addTaskDetailRow("优先级", TASK_PRIORITY_LABELS[task.priority] || "普通");
  addTaskDetailRow("待办状态", TASK_STATUS_LABELS[task.status] || "待办");
  addTaskDetailRow("标签", [
    ...(task.tags || []),
    ...(task.tagIds || []).map((tagId) => contentTagState.tags.find((tag) => tag.id === tagId)?.canonicalName || ""),
  ].filter(Boolean).join("、") || "无标签");
  dom.taskDetailStatusAction.textContent = task.status === "done" ? "恢复待办" : "标记完成";
  dom.taskDetailStatusAction.disabled = false;
  document.getElementById("taskDetailSeriesAction").hidden = !recurring;
  if (recurring) updateTaskOccurrenceAction(task);
  dom.taskDetailTimeline.disabled = task.status !== "done";
  dom.taskDetailTimeline.title = task.status === "done" ? "将完成结果整理为时间轴记录" : "完成日程后可记录到时间轴";
}

function updateTaskOccurrenceAction(task) {
  dom.taskDetailStatusAction.disabled = !activeTaskOccurrenceAt;
  dom.taskDetailStatusAction.textContent = task.completedOccurrences?.[activeTaskOccurrenceAt] ? "撤销本次完成" : "完成本次";
  const status = dom.taskDetailContent.querySelector('[data-occurrence-status] dd');
  if (status) status.textContent = !activeTaskOccurrenceAt ? "请选择符合重复规则的日期" : task.completedOccurrences?.[activeTaskOccurrenceAt] ? "已完成（后续日程继续提醒）" : "待完成";
}

function openTaskDetail(task, anchor = null, occurrenceAt = null) {
  if (!task || !dom.taskDetailLayer) return;
  activeTaskDetailId = task.id;
  activeTaskOccurrenceAt = occurrenceAt || TASK_CALENDAR.expandOccurrences([task], new Date(), TASK_CALENDAR.addDays(new Date(), 370), { limit: 1000 })
    .find(item => !item.completed)?.start.toISOString() || null;
  activeTaskDetailAnchor = anchor;
  renderTaskDetail();
  dom.taskDetailLayer.classList.add("is-open");
  dom.taskDetailLayer.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => {
    positionTaskDetail();
    dom.taskDetailClose.focus();
  });
}

async function deleteTaskWithConfirmation(task, options = {}) {
  if (dom.taskModal.getAttribute("aria-busy") === "true") return false;
  if (!task || !window.confirm(`删除日程“${task.title}”？此操作同时删除其本地提醒。`)) return false;
  return runRecordFormOperation(dom.taskModal, dom.taskForm, {
    label: "日程", removing: true, close: options.closeModal === true,
    write: () => window.siteNest.deleteTask(task.id), apply: applyTaskSnapshot,
    after: closeTaskDetail, title: "日程已删除", detail: task.title,
  });
}

function taskAgendaTime(entry) {
  const { task, start, end, dayKey } = entry;
  if (task.allDay) return "全天";
  const startsToday = localDateKey(start) === dayKey;
  const endsToday = localDateKey(end) === dayKey;
  if (startsToday) return formatTaskClock(start);
  if (endsToday) return `至${formatTaskClock(end)}`;
  return "延续";
}

function createTaskAgendaItem(entry) {
  const task = entry.task;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "task-agenda-item";
  button.dataset.taskId = task.id;
  button.dataset.status = entry.completed ? "done" : task.status;
  button.style.setProperty("--schedule-color", TASK_CALENDAR.normalizeColor(task.color));
  const dot = document.createElement("span");
  dot.className = "task-agenda-dot";
  const time = document.createElement("span");
  time.className = "task-agenda-time";
  time.textContent = taskAgendaTime(entry);
  const title = document.createElement("span");
  title.className = "task-agenda-title";
  title.textContent = `${entry.completed ? "✓ " : ""}${task.title}`;
  button.title = `${taskAgendaTime(entry)} · ${task.title}`;
  button.append(dot, time, title);
  button.addEventListener("click", (event) => openTaskDetail(task, event.currentTarget, entry.start.toISOString()));
  return button;
}

function previewDraftTask() {
  try {
    const payload = taskFormPayload();
    return { ...payload, id: payload.id || "schedule-draft", title: payload.title || "新日程", createdAt: payload.startAt };
  } catch {
    return null;
  }
}

function previewMinutes(value) {
  const date = new Date(value);
  return date.getHours() * 60 + date.getMinutes();
}

function appendTaskPreviewEvent(occurrence, dayKey, options = {}) {
  const startsToday = localDateKey(occurrence.start) === dayKey;
  const endsToday = localDateKey(occurrence.end) === dayKey;
  const startMinute = startsToday ? previewMinutes(occurrence.start) : 0;
  const endMinute = endsToday ? previewMinutes(occurrence.end) : 1440;
  const element = document.createElement("div");
  element.className = `schedule-preview-event${options.draft ? " is-draft" : ""}`;
  element.style.setProperty("--schedule-color", TASK_CALENDAR.normalizeColor(occurrence.task.color, options.draft ? "#2563eb" : "#3b82f6"));
  element.style.top = `${Math.max(0, startMinute / 60 * 46 + 2)}px`;
  element.style.height = `${Math.max(28, (Math.max(startMinute + 30, endMinute) - startMinute) / 60 * 46 - 4)}px`;
  const title = document.createElement("strong");
  title.textContent = occurrence.task.title;
  const time = document.createElement("small");
  time.textContent = `${startsToday ? formatTaskClock(occurrence.start) : "00:00"} – ${endsToday ? formatTaskClock(occurrence.end) : "24:00"}${options.draft ? " · 当前填写" : ""}`;
  element.append(title, time);
  dom.taskPreviewGrid.appendChild(element);
  return element;
}

function appendTaskPreviewNowLine(now = new Date()) {
  const line = document.createElement("div");
  line.className = "schedule-preview-now-line";
  line.setAttribute("role", "separator");
  line.setAttribute("aria-label", `当前时间 ${formatTaskClock(now)}`);
  line.style.top = `${previewMinutes(now) / 60 * 46}px`;
  const label = document.createElement("span");
  label.textContent = formatTaskClock(now);
  line.appendChild(label);
  dom.taskPreviewGrid.appendChild(line);
  return line;
}

function renderTaskDayPreview(options = {}) {
  if (!dom.taskPreviewGrid || !dom.taskStartDate.value) return;
  const previewDay = TASK_CALENDAR.startOfDay(taskPreviewDate);
  const previewEnd = new Date(previewDay);
  previewEnd.setHours(23, 59, 59, 999);
  const dayKey = localDateKey(previewDay);
  const today = dayKey === localDateKey(new Date());
  dom.taskPreviewDateTitle.textContent = `${previewDay.getMonth() + 1}月${previewDay.getDate()}日${today ? " 今天" : ""}`;
  dom.taskPreviewDateSubtitle.textContent = `周${weekdayLabel(previewDay)}`;
  dom.taskPreviewGrid.replaceChildren();
  dom.taskPreviewGrid.style.height = `${24 * 46}px`;
  for (let hour = 0; hour < 24; hour += 1) {
    const label = document.createElement("span");
    label.className = "schedule-preview-hour";
    label.style.top = `${hour * 46}px`;
    label.textContent = `${String(hour).padStart(2, "0")}:00`;
    dom.taskPreviewGrid.appendChild(label);
  }
  const editingId = dom.taskId.value;
  const existing = TASK_CALENDAR.expandOccurrences(taskState.tasks.filter((task) => task.id !== editingId), previewDay, previewEnd);
  const draft = previewDraftTask();
  const draftOccurrences = draft ? TASK_CALENDAR.expandOccurrences([draft], previewDay, previewEnd) : [];
  const allDay = [...existing.map((occurrence) => ({ occurrence, draft: false })), ...draftOccurrences.map((occurrence) => ({ occurrence, draft: true }))]
    .filter(({ occurrence }) => occurrence.task.allDay);
  dom.taskPreviewAllDay.hidden = !allDay.length;
  dom.taskPreviewAllDay.style.setProperty("--schedule-color", TASK_CALENDAR.normalizeColor(draft?.color));
  dom.taskPreviewAllDay.textContent = allDay.map(({ occurrence, draft: isDraft }) => `${isDraft ? "当前：" : ""}${occurrence.task.title}`).join(" · ");
  for (const occurrence of existing.filter((item) => !item.task.allDay)) appendTaskPreviewEvent(occurrence, dayKey);
  let draftElement = null;
  for (const occurrence of draftOccurrences.filter((item) => !item.task.allDay)) draftElement = appendTaskPreviewEvent(occurrence, dayKey, { draft: true });
  if (today) appendTaskPreviewNowLine();
  if (options.scrollToDraft) {
    requestAnimationFrame(() => {
      const target = draftElement ? Number.parseFloat(draftElement.style.top) : today ? previewMinutes(new Date()) / 60 * 46 : 9 * 46;
      const viewport = dom.taskPreviewScroll || dom.taskPreviewGrid;
      const lead = Math.min(2 * 46, Math.max(46, viewport.clientHeight * .22));
      viewport.scrollTop = Math.max(0, target - lead);
    });
  }
}

function renderTaskList(container, tasks, emptyText = "暂无日程") {
  container.replaceChildren();
  if (!tasks.length) {
    const empty = document.createElement("div");
    empty.className = "task-empty-state";
    empty.textContent = emptyText;
    container.appendChild(empty);
    return;
  }
  tasks.forEach((task) => container.appendChild(createTaskCard(task)));
}

function renderTaskWeek() {
  if (!dom.taskWeekGrid) return;
  const layout = TASK_CALENDAR.occurrencesForWeek(taskState.tasks, taskWeekAnchor);
  const start = layout.weekStart;
  const end = layout.weekEnd;
  dom.taskWeekTitle.textContent = `本周 W${String(isoWeekNumber(start)).padStart(2, "0")}`;
  dom.taskWeekRange.textContent = `${start.toLocaleDateString("zh-CN")} — ${end.toLocaleDateString("zh-CN")}`;
  dom.taskWeekGrid.replaceChildren();
  const todayKey = localDateKey(new Date());
  for (let index = 0; index < 7; index += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    const key = localDateKey(day);
    const column = document.createElement("section");
    column.className = `task-day-column${key === todayKey ? " is-today" : ""}`;
    const header = document.createElement("header");
    header.innerHTML = `<span>${["一", "二", "三", "四", "五", "六", "日"][index]}</span><strong>${day.getMonth() + 1}/${day.getDate()}</strong>`;
    const list = document.createElement("div");
    list.className = "task-day-list";
    const entries = layout.entriesByDay.get(key) || [];
    entries.forEach((entry) => list.appendChild(createTaskAgendaItem(entry)));
    if (!entries.length) {
      const empty = document.createElement("small");
      empty.className = "task-day-empty";
      empty.textContent = "暂无日程";
      list.appendChild(empty);
    }
    const add = document.createElement("button");
    add.type = "button";
    add.className = "task-day-add";
    add.textContent = "+ 创建日程";
    add.addEventListener("click", () => openTaskModal(null, day));
    column.append(header, list, add);
    dom.taskWeekGrid.appendChild(column);
  }
  const todayColumn = dom.taskWeekGrid.querySelector(".task-day-column.is-today");
  if (todayColumn) {
    requestAnimationFrame(() => {
      const scroller = dom.taskWeekGrid.parentElement;
      const target = todayColumn.offsetLeft - (scroller.clientWidth - todayColumn.offsetWidth) / 2;
      scroller.scrollLeft = Math.max(0, target);
    });
  }
}

function renderTaskMonth() {
  if (!dom.taskMonthCalendar) return;
  const year = taskMonthAnchor.getFullYear();
  const month = taskMonthAnchor.getMonth();
  dom.taskMonthTitle.textContent = `${year} 年 ${month + 1} 月`;
  dom.taskMonthCalendar.replaceChildren();
  const layout = TASK_CALENDAR.monthSegments(taskState.tasks, taskMonthAnchor);
  const weekdayHeader = document.createElement("div");
  weekdayHeader.className = "task-month-weekdays";
  for (const label of ["一", "二", "三", "四", "五", "六", "日"]) {
    const head = document.createElement("span");
    head.className = "task-month-weekday";
    head.textContent = label;
    weekdayHeader.appendChild(head);
  }
  dom.taskMonthCalendar.appendChild(weekdayHeader);
  const todayKey = localDateKey(new Date());
  for (let row = 0; row < layout.rowCount; row += 1) {
    const week = document.createElement("div");
    week.className = "task-month-week";
    week.dataset.monthRow = String(row);
    week.style.setProperty("--month-row-height", `${Math.max(92, 64 + (layout.rowLanes[row] || 0) * 23)}px`);
    for (const day of layout.days.filter((item) => item.row === row)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "task-month-day";
      button.style.gridColumn = String(day.column + 1);
      if (!day.inMonth) button.classList.add("is-outside");
      if (day.key === todayKey) button.classList.add("is-today");
      const number = document.createElement("strong");
      number.className = "task-month-day-number";
      number.textContent = String(day.date.getDate());
      button.appendChild(number);
      button.title = `${day.date.toLocaleDateString("zh-CN")} · 创建日程`;
      button.addEventListener("click", () => openTaskModal(null, day.date));
      week.appendChild(button);
    }
    for (const segment of layout.segments.filter((item) => item.row === row)) {
      const event = document.createElement("button");
      event.type = "button";
      event.className = "task-month-event";
      if (segment.continuesBefore) event.classList.add("continues-before");
      if (segment.continuesAfter) event.classList.add("continues-after");
      event.style.gridColumn = `${segment.startColumn + 1} / span ${segment.span}`;
      event.style.setProperty("--month-lane", String(segment.lane));
      event.style.setProperty("--schedule-color", TASK_CALENDAR.normalizeColor(segment.occurrence.task.color));
      event.textContent = `${segment.occurrence.completed ? "✓ " : ""}${segment.occurrence.task.title}`;
      event.title = `${taskDateRangeLabel(segment.occurrence.task)} · ${segment.occurrence.task.title}`;
      event.addEventListener("click", (clickEvent) => {
        clickEvent.stopPropagation();
        openTaskDetail(segment.occurrence.task, clickEvent.currentTarget, segment.occurrence.start.toISOString());
      });
      week.appendChild(event);
    }
    dom.taskMonthCalendar.appendChild(week);
  }
}

function renderPlan() {
  if (!dom.planViewTabs) return;
  const addLabel = currentTaskView === "timeline"
    ? "添加记录"
    : currentTaskView === "habits"
      ? "创建长期目标"
      : "创建日程";
  dom.planAddTaskButton.replaceChildren(
    createIconElement("plus"),
    document.createTextNode(addLabel),
  );
  dom.planViewTabs.querySelectorAll("[data-task-view]").forEach((button) => {
    const active = button.dataset.taskView === currentTaskView;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-task-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.taskPanel !== currentTaskView;
  });
  renderTaskWeek();
  renderTaskMonth();
  renderTaskList(dom.taskAllList, taskState.tasks.filter((task) => task.status !== "done").sort(taskSort), "暂无未完成日程");
  const completedEntries = taskState.tasks.flatMap(task => task.status === "done" ? [task] : Object.entries(task.completedOccurrences || {}).map(([at, done]) => ({ ...task, _occurrenceAt: at, status: "done", startAt: at, dueAt: at, completedAt: done })));
  renderTaskList(dom.taskCompletedList, completedEntries.sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt)).slice(0, 500), "暂无已完成日程");
  if (currentTaskView === "timeline") {
    renderTimeline();
    const year = Number(timelineState.settings.selectedYear) || new Date().getFullYear();
    if (!timelineState.loading && timelineState.loadedYear !== year) void loadTimelineYear(year);
  }
  if (currentTaskView === "habits") renderHabits();
}

function renderWorkspaceTaskWidgets() {
  const today = new Date();
  const todayKey = localDateKey(today);
  const soon = new Date(today.valueOf() + 7 * 86400000);
  document.querySelectorAll("[data-workspace-task-widget]").forEach((container) => {
    const workspaceId = container.dataset.workspaceTaskWidget;
    const candidates = taskState.tasks.filter((task) => {
      if (task.workspaceId !== workspaceId || ["done", "cancelled"].includes(task.status)) return false;
      const due = task.dueAt ? new Date(task.dueAt) : null;
      return localDateKey(taskDate(task)) === todayKey || (due && due <= soon) || ["high", "urgent"].includes(task.priority);
    }).sort(taskSort).slice(0, 5);
    container.hidden = candidates.length === 0;
    container.replaceChildren();
    const header = document.createElement("header");
    const copy = document.createElement("div");
    copy.innerHTML = '<span class="section-kicker">WEEKLY SCHEDULE</span><h2>本周日程</h2>';
    const actions = document.createElement("div");
    const add = document.createElement("button"); add.type = "button"; add.className = "text-button"; add.textContent = "创建日程"; add.addEventListener("click", () => openTaskModal());
    const view = document.createElement("button"); view.type = "button"; view.className = "text-button"; view.textContent = "查看本周"; view.addEventListener("click", () => { currentTaskView = "week"; navigateTo("plan"); });
    actions.append(add, view); header.append(copy, actions);
    const list = document.createElement("div"); list.className = "workspace-task-list";
    if (!candidates.length) {
      const empty = document.createElement("p"); empty.className = "task-widget-empty"; empty.textContent = "本周还没有需要优先处理的日程。"; list.appendChild(empty);
    } else candidates.forEach((task) => list.appendChild(createTaskCard(task, { compact: true })));
    container.append(header, list);
  });
}

function renderTaskSettings(force = false) {
  if (!dom.taskRemindersEnabled) return;
  const feedback = settingsFormActions.get('notifications');
  if (!force && (feedback?.isDirty || feedback?.isBusy)) return;
  const settings = taskState.settings || {};
  dom.taskRemindersEnabled.checked = settings.remindersEnabled === true;
  dom.taskTrayOnClose.checked = settings.trayOnClose === true;
  dom.taskAutoLaunch.checked = settings.autoLaunch === true;
  dom.taskStartMinimized.checked = settings.startMinimized === true;
  dom.taskNotificationSound.checked = settings.notificationSound !== false;
  dom.taskDndEnabled.checked = settings.doNotDisturb?.enabled === true;
  dom.taskDndStart.value = settings.doNotDisturb?.start || "22:00";
  dom.taskDndEnd.value = settings.doNotDisturb?.end || "08:00";
  dom.taskReminderSettingsStatus.textContent = settings.remindersEnabled ? "提醒已启用" : "提醒已关闭";
  dom.taskReminderSettingsStatus.classList.toggle("status-pill--success", settings.remindersEnabled === true);
  const pausedUntil = Date.parse(settings.pausedUntil || 0);
  dom.taskPausedUntil.textContent = Number.isFinite(pausedUntil) && pausedUntil > Date.now()
    ? `提醒暂停至 ${new Date(pausedUntil).toLocaleString("zh-CN")}`
    : "完全退出后提醒停止";
  feedback?.sync();
}

function renderCompanionSettings(force = false) {
  if (!dom.companionEnabledSetting) return;
  const feedback = settingsFormActions.get('companion');
  if (!force && (feedback?.isDirty || feedback?.isBusy)) return;
  const settings = appState.uiSettings?.companion || {};
  const wellness = settings.wellness || {};
  dom.companionEnabledSetting.checked = settings.enabled === true;
  dom.companionFocusSeconds.value = String(settings.focusDockSeconds || 30);
  dom.companionMemoryEnabled.checked = settings.memory?.enabled === true;
  dom.companionMemoryMaxTurns.value = String(settings.memory?.maxTurns || 100);
  dom.companionMemorySyncEnabled.checked = settings.memory?.syncEnabled !== false;
  dom.companionMemoryAutoCapture.checked = settings.memory?.autoCapture !== false;
  renderCompanionMemoryFacts();
  dom.companionWeatherEnabled.checked = settings.weather?.enabled === true;
  dom.companionWeatherCity.value = settings.weather?.city || "";
  dom.companionWeatherPollMinutes.value = String(settings.weather?.pollMinutes || 30);
  dom.companionEyeRestEnabled.checked = wellness.kinds?.["eye-rest"] !== false;
  dom.companionEyeRestMinutes.value = String(wellness.intervalsMinutes?.["eye-rest"] || 20);
  dom.companionWaterEnabled.checked = wellness.kinds?.water !== false;
  dom.companionWaterMinutes.value = String(wellness.intervalsMinutes?.water || 45);
  dom.companionMovementEnabled.checked = wellness.kinds?.movement !== false;
  dom.companionMovementMinutes.value = String(wellness.intervalsMinutes?.movement || 60);
  dom.companionQuietEnabled.checked = settings.quietHours?.enabled === true;
  dom.companionQuietStart.value = settings.quietHours?.start || "22:00";
  dom.companionQuietEnd.value = settings.quietHours?.end || "07:00";
  dom.companionSettingsStatus.textContent = settings.enabled ? "已启用" : "默认关闭";
  dom.companionSettingsStatus.classList.toggle("status-pill--success", settings.enabled === true);
  feedback?.sync();
}

function renderCompanionMemoryFacts() {
  const settings = appState.uiSettings?.companion || {};
  const memoryCount = Number.isFinite(companionMemoryView?.count)
    ? companionMemoryView.count
    : Number.isFinite(appState.companionConversationCount) ? appState.companionConversationCount
      : Array.isArray(appState.companionConversationEntries) ? appState.companionConversationEntries.length : 0;
  const facts = Array.isArray(companionMemoryView?.facts)
    ? companionMemoryView.facts
    : Array.isArray(appState.companionMemoryFacts) ? appState.companionMemoryFacts : [];
  const conversationTurns = Math.ceil(memoryCount / 2);
  const localDraftCount = Number(companionMemoryView?.localDraftCount) || 0;
  dom.companionMemoryStatus.textContent = conversationTurns || facts.length || localDraftCount
    ? `已保存 ${conversationTurns} 轮对话 · ${facts.length} 条长期记忆${localDraftCount ? ` · ${localDraftCount} 份本机草稿` : ""}`
    : "尚未保存对话或长期记忆";
  dom.clearCompanionMemory.disabled = memoryCount === 0 && facts.length === 0 && localDraftCount === 0;
  dom.companionMemoryMaxTurns.disabled = settings.memory?.enabled !== true;
  dom.companionMemorySyncEnabled.disabled = settings.memory?.enabled !== true;
  dom.companionMemoryAutoCapture.disabled = settings.memory?.enabled !== true;
  dom.companionMemoryFacts.replaceChildren();
  const keywords = String(dom.companionMemorySearch?.value || "").trim().toLocaleLowerCase("zh-CN").split(/\s+/).filter(Boolean);
  const visibleFacts = facts.filter((fact) => keywords.every((word) => fact.content.toLocaleLowerCase("zh-CN").includes(word)));
  if (!visibleFacts.length) {
    const empty = document.createElement("small");
    empty.className = "companion-memory-empty";
    empty.textContent = keywords.length ? "没有匹配的长期记忆，请更换关键词。" : "还没有长期记忆。你可以在对话中说“记住：……”";
    dom.companionMemoryFacts.appendChild(empty);
  } else {
    for (const fact of [...visibleFacts].reverse()) {
      const row = document.createElement("article");
      row.className = "companion-memory-fact";
      const content = document.createElement("span");
      content.className = "companion-memory-fact-content";
      content.textContent = fact.sensitive ? "••••••••（点击显示）" : fact.content;
      if (fact.sensitive) {
        content.role = "button";
        content.tabIndex = 0;
        const reveal = () => {
          const visible = content.dataset.visible === "true";
          content.dataset.visible = visible ? "false" : "true";
          content.textContent = visible ? "••••••••（点击显示）" : fact.content;
        };
        content.addEventListener("click", reveal);
        content.addEventListener("keydown", (event) => {
          if (!["Enter", " "].includes(event.key)) return;
          event.preventDefault();
          reveal();
        });
      }
      const meta = document.createElement("small");
      meta.textContent = `个人 · ${fact.source === "automatic" ? "自动记录" : "明确记住"}${fact.sensitive ? " · 敏感" : ""}${fact.updatedAt ? ` · ${new Date(fact.updatedAt).toLocaleDateString("zh-CN")} 更新` : ""}`;
      const actions = document.createElement("div");
      actions.className = "companion-memory-fact-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "text-button";
      edit.textContent = "编辑 / 纠正";
      edit.addEventListener("click", () => {
        if (row.querySelector("textarea")) return;
        const editor = document.createElement("div");
        editor.className = "companion-memory-editor";
        const input = document.createElement("textarea");
        input.maxLength = 1_000;
        input.rows = 3;
        input.value = fact.content;
        input.setAttribute("aria-label", "新的长期记忆内容");
        const note = document.createElement("small");
        note.textContent = "保存会替换这一条旧记忆，不会新增重复事实。开启同步时修改会同步到其他电脑。";
        const save = document.createElement("button");
        save.type = "button";
        save.className = "primary-button compact-button";
        save.textContent = "确认替换旧记忆";
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "text-button";
        cancel.textContent = "取消";
        cancel.addEventListener("click", () => { editor.remove(); edit.disabled = false; });
        save.addEventListener("click", async () => {
          if (!input.value.trim()) { showToast("请输入记忆内容", "内容不能为空", "error"); return; }
          if (!window.confirm("确认用编辑后的内容替换这条旧记忆？\n\n将保留原编号，不会同时保留新旧两条。开启同步时其他电脑也会收到这次修改。")) return;
          save.disabled = true;
          try {
            const result = await window.siteNest.editCompanionMemoryFact({ id: fact.id, content: input.value, expectedUpdatedAt: fact.updatedAt, expectedContent: fact.content, confirmReplace: true });
            if (!result?.ok) throw new Error(result?.error?.message || "记忆修改失败");
            appState = result.state || appState;
            companionMemoryView = result.memory || null;
            renderCompanionMemoryFacts();
            showToast("旧记忆已替换", "后续回答将使用更新后的内容");
          } catch (error) {
            save.disabled = false;
            showToast("无法修改长期记忆", error?.message || "请重试", "error");
          }
        });
        editor.append(input, note, save, cancel);
        row.append(editor);
        edit.disabled = true;
        input.focus();
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-button text-button--quiet";
      remove.textContent = "删除";
      remove.addEventListener("click", async () => {
        if (!window.confirm("删除这条长期记忆？开启同步时，删除操作也会同步到其他电脑。")) return;
        remove.disabled = true;
        try {
          const result = await window.siteNest.deleteCompanionMemoryFact(fact.id);
          if (!result?.ok) throw new Error(result?.error?.message || "无法删除长期记忆");
          appState = result.state || appState;
          companionMemoryView = result.memory || null;
          renderCompanionMemoryFacts();
        } catch (error) {
          remove.disabled = false;
          showToast("无法删除长期记忆", error?.message || "请稍后重试", "error");
        }
      });
      actions.append(edit, remove);
      row.append(content, meta, actions);
      dom.companionMemoryFacts.appendChild(row);
    }
  }
}

function applyTaskSnapshot(snapshot = {}) {
  taskState = {
    tasks: Array.isArray(snapshot.tasks) ? snapshot.tasks : taskState.tasks,
    reminders: Array.isArray(snapshot.reminders) ? snapshot.reminders : taskState.reminders,
    settings: snapshot.settings || taskState.settings,
    timeZone: snapshot.timeZone || taskState.timeZone,
  };
  appState.localTasks = taskState.tasks;
  appState.taskReminders = taskState.reminders;
  appState.taskSettings = taskState.settings;
  const unfinished = taskState.tasks.filter((task) => !["done", "cancelled"].includes(task.status)).length;
  if (dom.sidebarTaskCount) dom.sidebarTaskCount.textContent = unfinished > 99 ? "99+" : String(unfinished);
  renderPlan();
  renderWorkspaceTaskWidgets();
  renderTaskSettings();
  renderSidebarActivity();
  if (activeTaskDetailId) renderTaskDetail();
  if (dom.taskModal?.classList.contains("is-open")) renderTaskDayPreview();
}

async function loadTasks() {
  if (typeof window.siteNest?.getTasks !== "function") return;
  try {
    applyTaskSnapshot(await window.siteNest.getTasks());
  } catch (error) {
    showToast("无法读取本地日程", error?.message || "请稍后重试", "error");
  }
}

const HABIT_STATUS_LABELS = Object.freeze({
  active: "进行中",
  paused: "已暂停",
  completed: "已完成",
  archived: "已归档",
});

const HABIT_FREQUENCY_LABELS = Object.freeze({
  daily: "每天",
  weekdays: "工作日",
  customWeekdays: "指定星期",
  weeklyTarget: "每周次数",
});

function habitForId(habitId) {
  return habitState.habits.find((habit) => habit.id === String(habitId || "")) || null;
}

function usageLevel(day) {
  const seconds = Number(day?.foregroundActiveSeconds) || 0;
  const actions = Number(day?.meaningfulActionCount) || 0;
  if (seconds >= 3600 || actions >= 60) return 4;
  if (seconds >= 1800 || actions >= 30) return 3;
  if (seconds >= 600 || actions >= 10) return 2;
  if (seconds > 0 || actions > 0) return 1;
  return 0;
}

function buildYearDayKeys(year) {
  const days = [];
  const cursor = new Date(Number(year), 0, 1, 12, 0, 0, 0);
  while (cursor.getFullYear() === Number(year)) {
    days.push(localDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

function renderHeatmap(container, year, records, options = {}) {
  if (!container) return;
  const byDate = new Map((Array.isArray(records) ? records : [])
    .map((record) => [record.localDate, record]));
  const grid = document.createElement("div");
  grid.className = "heatmap-grid";
  grid.setAttribute("role", options.clickable ? "grid" : "img");
  grid.setAttribute("aria-label", options.ariaLabel || `${year} 年热力图`);
  const firstDate = new Date(Number(year), 0, 1, 12, 0, 0, 0);
  const firstWeekday = firstDate.getDay() || 7;
  buildYearDayKeys(year).forEach((localDate, index) => {
    const record = byDate.get(localDate) || { localDate };
    const cell = document.createElement(options.clickable ? "button" : "span");
    if (options.clickable) cell.type = "button";
    cell.className = "heatmap-cell";
    cell.style.gridColumn = String(Math.floor((index + firstWeekday - 1) / 7) + 1);
    cell.style.gridRow = String(((index + firstWeekday - 1) % 7) + 1);
    const level = options.mode === "habit"
      ? Math.max(0, Math.min(4, Math.ceil((Number(record.intensity) || 0) * 4)))
      : usageLevel(record);
    cell.dataset.level = String(level);
    if (record.state && record.state !== "none") cell.dataset.state = record.state;
    const detail = options.mode === "habit"
      ? `${localDate} · ${record.state === "completed" ? "已完成" : record.state === "partial" ? "部分完成" : record.state === "skipped" ? "已跳过" : record.scheduled ? "计划日，未打卡" : "非计划日"}`
      : `${localDate} · 前台 ${Math.round((Number(record.foregroundActiveSeconds) || 0) / 60)} 分钟 · ${Number(record.meaningfulActionCount) || 0} 次有效操作`;
    cell.title = detail;
    cell.setAttribute("aria-label", detail);
    if (options.clickable) cell.addEventListener("click", () => options.onDate?.(localDate, record));
    grid.appendChild(cell);
  });
  container.replaceChildren(grid);
}

function usageSummaryFromDays(days, year, today = localDateKey(new Date())) {
  const active = new Set((Array.isArray(days) ? days : [])
    .filter((day) => usageLevel(day) > 0)
    .map((day) => day.localDate));
  const yearPrefix = `${year}-`;
  const monthPrefix = String(today).slice(0, 7);
  let streak = 0;
  const cursor = new Date(`${today}T12:00:00`);
  while (!Number.isNaN(cursor.valueOf()) && active.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return {
    yearActiveDays: Array.from(active).filter((date) => date.startsWith(yearPrefix)).length,
    monthActiveDays: Array.from(active).filter((date) => date.startsWith(monthPrefix)).length,
    currentStreakDays: streak,
    foregroundActiveSeconds: (Array.isArray(days) ? days : []).reduce((sum, day) => sum + (Number(day.foregroundActiveSeconds) || 0), 0),
  };
}

function appendMetric(container, label, value) {
  const item = document.createElement("div");
  item.className = container?.classList.contains("habit-metrics") ? "habit-metric" : "usage-stat";
  const strong = document.createElement("strong");
  strong.textContent = String(value);
  const small = document.createElement("small");
  small.textContent = label;
  item.append(strong, small);
  container.appendChild(item);
}

function renderUsage() {
  const usage = habitState.usage || { enabled: true, days: [], summary: {} };
  const days = Array.isArray(usage.days) ? usage.days : [];
  const year = Number(usage.year || habitState.year) || new Date().getFullYear();
  const summary = { ...usageSummaryFromDays(days, year, habitState.today), ...(usage.summary || {}) };
  if (dom.usageTrackingToggle) dom.usageTrackingToggle.checked = usage.enabled !== false;
  if (dom.usageHomeStats) {
    dom.usageHomeStats.replaceChildren();
    appendMetric(dom.usageHomeStats, "今年活跃天数", summary.yearActiveDays || 0);
    appendMetric(dom.usageHomeStats, "本月活跃天数", summary.monthActiveDays || 0);
    appendMetric(dom.usageHomeStats, "最近连续使用", `${summary.currentStreakDays || 0} 天`);
  }
  renderHeatmap(dom.usageHomeHeatmap, year, days, {
    mode: "usage",
    ariaLabel: `${year} 年栖页使用热力图`,
  });
  if (dom.usageDetailStats) {
    dom.usageDetailStats.replaceChildren();
    appendMetric(dom.usageDetailStats, "今年活跃天数", summary.yearActiveDays || 0);
    appendMetric(dom.usageDetailStats, "本月活跃天数", summary.monthActiveDays || 0);
    appendMetric(dom.usageDetailStats, "最近连续使用", `${summary.currentStreakDays || 0} 天`);
    appendMetric(dom.usageDetailStats, "累计前台使用", `${Math.round((summary.foregroundActiveSeconds || 0) / 60)} 分钟`);
  }
  renderHeatmap(dom.usageDetailHeatmap, year, days, {
    mode: "usage",
    ariaLabel: `${year} 年栖页使用详情热力图`,
  });
  if (dom.openUsageTrackButton) {
    dom.openUsageTrackButton.textContent = usageDetailsVisible
      ? "收起使用热力图"
      : "栖页使用热力图";
    dom.openUsageTrackButton.setAttribute("aria-expanded", String(usageDetailsVisible));
  }
  dom.usageDetailCard?.classList.toggle("is-hidden", !usageDetailsVisible);
}

function createHabitStarBadge(stars, accent = "#8d6d18") {
  const badge = document.createElement("div");
  const display = Number(stars) > 999 ? "999+" : String(Math.max(0, Number(stars) || 0));
  badge.className = "habit-star-badge";
  badge.dataset.digits = String(display.length);
  badge.style.setProperty("--habit-accent", accent);
  badge.title = `累计 ${Number(stars) || 0} 颗坚持星`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M24 3.5 30.2 16l13.8 2-10 9.7 2.4 13.7L24 35l-12.4 6.4L14 27.7 4 18l13.8-2z");
  svg.appendChild(path);
  const count = document.createElement("span");
  count.textContent = display;
  badge.append(svg, count);
  return badge;
}

function habitProgress(habit) {
  const stats = habit.stats || {};
  if (habit.targetType === "totalCheckIns" && Number(habit.targetValue) > 0) {
    return {
      label: `${stats.totalCompletedCount || 0}/${habit.targetValue} 次`,
      percent: Math.min(100, Math.round(((stats.totalCompletedCount || 0) / habit.targetValue) * 100)),
    };
  }
  if (habit.targetType === "endDate" && habit.endDate) {
    const start = Date.parse(`${habit.startDate}T12:00:00`);
    const end = Date.parse(`${habit.endDate}T12:00:00`);
    const now = Date.parse(`${habitState.today}T12:00:00`);
    const ratio = end > start ? (now - start) / (end - start) : 1;
    return { label: `坚持至 ${habit.endDate}`, percent: Math.max(0, Math.min(100, Math.round(ratio * 100))) };
  }
  return { label: "长期坚持", percent: Math.min(100, Math.round(Number(stats.monthCompletionRate || 0) * 100)) };
}

function createHabitCard(habit) {
  const card = document.createElement("article");
  card.className = `habit-card is-${habit.status || "active"}`;
  card.dataset.habitId = habit.id;
  card.style.setProperty("--habit-accent", habit.accentColor || "#287f69");
  card.appendChild(createHabitStarBadge(habit.starCount, habit.accentColor));

  const header = document.createElement("div");
  header.className = "habit-card-header";
  const title = document.createElement("div");
  title.className = "habit-card-title";
  const strong = document.createElement("strong");
  strong.textContent = habit.name;
  const frequency = document.createElement("small");
  frequency.textContent = habit.frequencyType === "weeklyTarget"
    ? `每周 ${habit.weeklyTarget || 1} 次`
    : HABIT_FREQUENCY_LABELS[habit.frequencyType] || "长期目标";
  title.append(strong, frequency);
  const status = document.createElement("span");
  status.className = "habit-status-pill";
  status.textContent = HABIT_STATUS_LABELS[habit.status] || "进行中";
  header.append(title, status);

  const metrics = document.createElement("div");
  metrics.className = "habit-metrics";
  const stats = habit.stats || {};
  appendMetric(metrics, stats.streakUnit === "week" ? "连续达标周" : "当前连续天数", `${stats.currentStreak || 0}${stats.streakUnit === "week" ? " 周" : " 天"}`);
  appendMetric(metrics, stats.streakUnit === "week" ? "最长达标周" : "最长连续天数", `${stats.longestStreak || 0}${stats.streakUnit === "week" ? " 周" : " 天"}`);
  appendMetric(metrics, "本月完成", `${stats.monthCompletedCount || 0} 次`);

  const progress = habitProgress(habit);
  const progressBox = document.createElement("div");
  progressBox.className = "habit-progress";
  progressBox.innerHTML = `<div class="habit-progress-copy"><span>${progress.label}</span><span>${progress.percent}%</span></div><div class="habit-progress-track"><span></span></div>`;
  progressBox.style.setProperty("--habit-progress", `${progress.percent}%`);

  const heatmap = document.createElement("div");
  heatmap.className = "habit-heatmap";
  renderHeatmap(heatmap, Number(habit.heatmap?.year || habitState.year), habit.heatmap?.days || [], {
    mode: "habit",
    clickable: habit.status === "active",
    ariaLabel: `${habit.name} ${habitState.year} 年打卡热力图`,
    onDate: (localDate) => void openHabitCheckInModal(habit, localDate),
  });

  const footer = document.createElement("div");
  footer.className = "habit-card-footer";
  const total = document.createElement("small");
  total.textContent = `今年 ${stats.yearCompletedCount || 0} 次 · 累计 ${stats.totalCompletedCount || 0} 次`;
  const actions = document.createElement("div");
  actions.className = "habit-card-actions";
  if (habit.status === "active") {
    const checkIn = document.createElement("button");
    checkIn.type = "button";
    checkIn.className = "primary-button compact-button";
    checkIn.textContent = habit.todayCheckIn ? "修改今日" : "今日打卡";
    checkIn.addEventListener("click", () => void openHabitCheckInModal(habit, habitState.today));
    actions.appendChild(checkIn);
  }
  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "secondary-button compact-button";
  edit.textContent = "编辑";
  edit.addEventListener("click", () => openHabitModal(habit));
  actions.appendChild(edit);
  footer.append(total, actions);
  card.append(header, metrics, progressBox, heatmap, footer);
  return card;
}

function renderHabits() {
  if (!dom.habitGrid) return;
  const habits = habitState.habits.filter((habit) => !habit.deletedAt);
  dom.habitTodaySummary.textContent = habits.length
    ? `今日待完成 ${habitState.todayPendingCount || 0} 项 · 全部目标累计 ${habitState.totalStars || 0} 颗坚持星`
    : "创建一个长期目标，例如健身、阅读或英语学习。";
  dom.habitGrid.replaceChildren();
  if (!habits.length) {
    const empty = document.createElement("div");
    empty.className = "habit-empty-state";
    const copy = document.createElement("div");
    copy.innerHTML = "<strong>还没有长期目标</strong><small>创建后，每个目标都会显示独立的年度热力图、连续记录和坚持星。</small>";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "primary-button compact-button";
    button.textContent = "创建长期目标";
    button.addEventListener("click", () => openHabitModal());
    empty.append(copy, button);
    dom.habitGrid.appendChild(empty);
  } else {
    habits.forEach((habit) => dom.habitGrid.appendChild(createHabitCard(habit)));
  }
  renderUsage();
}

function applyHabitSnapshot(snapshot = {}) {
  habitState = {
    year: Number(snapshot.year || habitState.year) || new Date().getFullYear(),
    today: snapshot.today || habitState.today || localDateKey(new Date()),
    habits: Array.isArray(snapshot.habits) ? snapshot.habits : habitState.habits,
    todayPendingCount: Number(snapshot.todayPendingCount) || 0,
    totalStars: Number(snapshot.totalStars) || 0,
    usage: snapshot.usage || habitState.usage,
  };
  renderHabits();
}

async function loadHabits(year = new Date().getFullYear()) {
  if (typeof window.siteNest?.getHabits !== "function") return;
  try {
    applyHabitSnapshot(await window.siteNest.getHabits(year));
  } catch (error) {
    showToast("无法读取习惯打卡", error?.message || "请稍后重试", "error");
  }
}

function syncHabitFrequencyFields() {
  const frequency = dom.habitFrequency.value;
  dom.habitWeeklyTargetField.hidden = frequency !== "weeklyTarget";
  dom.habitWeekdays.hidden = frequency !== "customWeekdays";
}

function syncHabitTargetFields() {
  const targetType = dom.habitTargetType.value;
  const usesCountTarget = targetType === "totalCheckIns";
  const usesEndDate = targetType === "endDate";
  dom.habitTargetValueField.hidden = !usesCountTarget;
  dom.habitTargetValue.disabled = !usesCountTarget;
  dom.habitTargetValue.required = usesCountTarget;
  dom.habitEndDateField.hidden = !usesEndDate;
  dom.habitEndDate.disabled = !usesEndDate;
  dom.habitEndDate.required = usesEndDate;
}

function openHabitModal(habit = null) {
  if (dom.habitModal.getAttribute("aria-busy") === "true") return;
  dom.habitForm.reset();
  dom.habitModalTitle.textContent = habit ? "编辑长期目标" : "创建长期目标";
  dom.habitId.value = habit?.id || "";
  dom.habitName.value = habit?.name || "";
  dom.habitDescription.value = habit?.description || "";
  dom.habitWorkspace.value = habit?.workspaceId || activeWorkspaceId();
  dom.habitStatus.value = habit?.status || "active";
  dom.habitFrequency.value = habit?.frequencyType || "daily";
  dom.habitWeeklyTarget.value = String(habit?.weeklyTarget || 3);
  const weekdays = new Set(habit?.weekdays?.length ? habit.weekdays.map(Number) : [1, 2, 3, 4, 5]);
  dom.habitWeekdays.querySelectorAll('input[type="checkbox"]').forEach((input) => { input.checked = weekdays.has(Number(input.value)); });
  dom.habitStartDate.value = habit?.startDate || localDateKey(new Date());
  dom.habitEndDate.value = habit?.endDate || "";
  dom.habitReminderTime.value = habit?.reminderTime || "";
  dom.habitTargetType.value = habit?.targetType || "none";
  dom.habitTargetValue.value = habit?.targetValue || "";
  dom.habitPartialReward.checked = habit?.partialRewardEnabled === true;
  renderContentTagPicker("habit", habit?.tagIds || []);
  dom.deleteHabitButton.classList.toggle("is-hidden", !habit);
  syncHabitFrequencyFields();
  syncHabitTargetFields();
  recordFormActions(dom.habitForm).resetBaseline();
  openModal(dom.habitModal);
}

function habitFormPayload() {
  const targetType = dom.habitTargetType.value;
  return {
    id: dom.habitId.value || undefined,
    name: dom.habitName.value.trim(),
    description: dom.habitDescription.value,
    workspaceId: dom.habitWorkspace.value,
    status: dom.habitStatus.value,
    frequencyType: dom.habitFrequency.value,
    weekdays: Array.from(dom.habitWeekdays.querySelectorAll('input[type="checkbox"]:checked')).map((input) => Number(input.value)),
    weeklyTarget: Number(dom.habitWeeklyTarget.value) || 1,
    startDate: dom.habitStartDate.value,
    endDate: targetType === "endDate" ? dom.habitEndDate.value || null : null,
    reminderTime: dom.habitReminderTime.value || null,
    reminderOffsets: dom.habitReminderTime.value ? [0] : [],
    targetType,
    targetValue: targetType === "totalCheckIns" ? Number(dom.habitTargetValue.value) || null : null,
    partialRewardEnabled: dom.habitPartialReward.checked,
    tagIds: tagIdsForPicker("habit"),
  };
}

let habitCheckInOpenRequest = 0;
async function openHabitCheckInModal(habit, localDate) {
  if (!habit || dom.habitCheckInModal.getAttribute("aria-busy") === "true") return;
  const request = ++habitCheckInOpenRequest;
  const presentation = workspacePresentationSequence;
  const isCurrent = () => request === habitCheckInOpenRequest && presentation === workspacePresentationSequence && dom.habitCheckInModal.getAttribute("aria-busy") !== "true";
  let checkIn = null;
  try {
    checkIn = await window.siteNest.getHabitCheckIn?.(habit.id, localDate);
  } catch (error) {
    if (!isCurrent()) return;
    showToast("无法读取打卡", error?.message || "请稍后重试", "error");
    return;
  }
  if (!isCurrent()) return;
  dom.habitCheckInTitle.textContent = `${habit.name} · ${localDate}`;
  dom.habitCheckInHabitId.value = habit.id;
  dom.habitCheckInDate.value = localDate;
  dom.habitCheckInDate.dataset.checkInId = checkIn?.id || "";
  dom.habitCheckInState.value = checkIn?.state || "completed";
  dom.habitCheckInNote.value = checkIn?.note || "";
  dom.deleteHabitCheckInButton.classList.toggle("is-hidden", !checkIn);
  recordFormActions(dom.habitCheckInForm).resetBaseline();
  openModal(dom.habitCheckInModal);
}

function renderQuickSites() {
  dom.quickSiteGrid.replaceChildren();
  const quickSites = recentSites().slice(0, 3);
  if (!quickSites.length) {
    const empty = document.createElement("button");
    empty.type = "button";
    empty.className = "quick-card quick-card--empty";
    empty.append(
      createIconElement("plus", "quick-empty-icon"),
      document.createTextNode("添加第一个常用网站"),
    );
    empty.addEventListener("click", openAddSiteModal);
    dom.quickSiteGrid.appendChild(empty);
    return;
  }
  for (const site of quickSites) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "quick-card";
    card.style.setProperty("--site-color", site.color);

    const logo = document.createElement("span");
    logo.className = "quick-site-logo";
    logo.style.setProperty("--site-color", site.color);
    logo.textContent = site.shortName || shortName(site.name);

    const copy = document.createElement("span");
    copy.className = "quick-site-copy";
    const name = document.createElement("strong");
    name.textContent = site.name;
    const detail = document.createElement("small");
    detail.textContent = `${site.description || hostFromUrl(site.url)} · 点击打开`;
    copy.append(name, detail);

    card.append(logo, copy, createIconElement("arrow-right", "quick-card-arrow"));
    card.addEventListener("click", () => void openSite(site));
    bindSiteContextMenu(card, site);
    dom.quickSiteGrid.appendChild(card);
  }
}

async function refreshSiteRecentHistory() {
  if (typeof window.siteNest?.queryBrowsingHistory !== "function") return;
  const workspaceId = dom.siteWorkspaceFilter.value === "all" ? "" : activeWorkspaceId();
  const request = ++recentHistoryRequest;
  try {
    const result = await window.siteNest.queryBrowsingHistory({ workspaceId, limit: 24 });
    const currentScope = dom.siteWorkspaceFilter.value === "all" ? "" : activeWorkspaceId();
    if (request !== recentHistoryRequest || currentScope !== workspaceId) return;
    recentPageHistory = result?.items || [];
    renderSiteRecentPages();
  } catch {
    // Open tabs are still usable when browsing history is unavailable.
  }
}

function renderSiteRecentPages() {
  if (!dom.siteRecentPages) return;
  const workspaceId = dom.siteWorkspaceFilter.value === "all" ? "" : activeWorkspaceId();
  const pages = new Map();
  const pageKey = (page) => `${page.workspaceId || "personal"}\n${page.url}`;
  for (const session of allCurrentSessions()) {
    if (workspaceId && session.workspaceId !== workspaceId) continue;
    if (!/^https?:\/\//i.test(session.url || "")) continue;
    const key = pageKey(session);
    if (!pages.has(key)) pages.set(key, { ...session, title: sessionTitle(session), opened: true,
      visitedAt: session.lastActiveAt || session.updatedAt });
  }
  for (const page of recentPageHistory) {
    if (workspaceId && (page.workspaceId || "personal") !== workspaceId) continue;
    if (!/^https?:\/\//i.test(page.url || "")) continue;
    const key = pageKey(page);
    if (!pages.has(key)) pages.set(key, { ...page, visitedAt: page.lastVisitedAt, opened: false });
  }
  const recent = [...pages.values()].sort((left, right) => (Date.parse(right.visitedAt) || 0) - (Date.parse(left.visitedAt) || 0)).slice(0, 3);
  dom.siteRecentSection.hidden = !recent.length;
  dom.siteRecentPages.replaceChildren();
  for (const page of recent) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "site-recent-card";
    card.dataset.recentKind = page.opened ? "session" : "history";
    card.title = `${page.title || hostFromUrl(page.url)}\n${page.url}`;
    const copy = document.createElement("span");
    copy.className = "site-recent-copy";
    const title = document.createElement("strong");
    title.textContent = page.title || hostFromUrl(page.url);
    const detail = document.createElement("small");
    const site = appState.sites.find((item) => item.id === page.siteId) || appState.sites.find((item) => siteWorkspaceId(item) === (page.workspaceId || "personal") && hostFromUrl(item.url) === hostFromUrl(page.url));
    detail.textContent = `${workspaceId ? "" : `${workspaceName(page.workspaceId)} · `}${site?.name || hostFromUrl(page.url)} · ${formatSiteLastOpened(page.visitedAt)}`;
    copy.append(title, detail);
    const state = document.createElement("span");
    state.className = "site-recent-state";
    state.textContent = page.opened ? "切回网页" : "重新打开";
    card.append(createIconElement(page.opened ? "window" : "clock", "site-recent-icon"), copy, state);
    card.addEventListener("click", async () => {
      try {
        const existing = allCurrentSessions().find((session) => pageKey(session) === pageKey(page));
        if (existing) await showSession(existing);
        else {
          if (!await prepareBrowserWorkspace(page.workspaceId || "personal")) return;
          await openGeneralInput(page.url);
        }
      } catch (error) { showToast("无法打开最近网页", error?.message || "请稍后重试", "error"); }
    });
    dom.siteRecentPages.appendChild(card);
  }
}

function formatSiteLastOpened(value) {
  if (!value) return "尚未打开";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "尚未打开";
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return new Intl.DateTimeFormat("zh-CN", sameDay
    ? { hour: "2-digit", minute: "2-digit" }
    : { month: "numeric", day: "numeric" }).format(date);
}

function createWorkspaceSiteCard(site, className = "work-app-card") {
  const card = document.createElement("article");
  card.className = className;
  card.style.setProperty("--site-color", site.color || colorFromString(site.url));

  const header = document.createElement("div");
  header.className = "workspace-site-card-header";
  const logo = document.createElement("span");
  logo.className = "workspace-site-card-logo";
  logo.style.setProperty("--site-color", site.color || colorFromString(site.url));
  logo.textContent = site.shortName || shortName(site.name);
  const copy = document.createElement("div");
  const name = document.createElement("strong");
  name.textContent = site.name;
  const host = document.createElement("small");
  host.textContent = hostFromUrl(site.url);
  copy.append(name, host);
  const kind = document.createElement("span");
  kind.className = "site-source-badge";
  kind.textContent = siteKindLabel(site);
  header.append(logo, copy, kind);

  const description = document.createElement("p");
  description.textContent = site.description || "暂无简介";

  const footer = document.createElement("footer");
  const meta = document.createElement("div");
  meta.className = "workspace-site-card-meta";
  const lastOpened = document.createElement("span");
  lastOpened.append(createIconElement("clock"), document.createTextNode(formatSiteLastOpened(site.lastOpenedAt)));
  const mode = document.createElement("span");
  mode.append(
    createIconElement(site.openMode === "external" ? "external" : "compass"),
    document.createTextNode(siteOpenModeLabel(site)),
  );
  meta.append(lastOpened, mode);
  const openButton = document.createElement("button");
  openButton.type = "button";
  openButton.className = "workspace-site-open-button";
  openButton.append(document.createTextNode("快速打开"), createIconElement("arrow-right"));
  openButton.addEventListener("click", () => void openSite(site));
  footer.append(meta, openButton);
  card.append(header, description, footer);
  bindSiteContextMenu(card, site);
  return card;
}

function createWorkspaceEmptyState(title, detail, buttonText, handler) {
  const empty = document.createElement("div");
  empty.className = "workspace-home-empty";
  empty.appendChild(createIconElement("grid", "empty-state-icon"));
  const strong = document.createElement("strong");
  strong.textContent = title;
  const small = document.createElement("small");
  small.textContent = detail;
  const action = document.createElement("button");
  action.type = "button";
  action.className = "primary-button compact-button";
  action.append(createIconElement("plus"), document.createTextNode(buttonText));
  action.addEventListener("click", handler);
  empty.append(strong, small, action);
  return empty;
}

function renderWorkSearchResults() {
  const query = dom.workGlobalSearch.value.trim().toLocaleLowerCase("zh-CN");
  dom.workSearchResults.replaceChildren();
  dom.workSearchResults.classList.toggle("is-hidden", !query);
  if (!query) return;

  const siteMatches = appState.sites.filter((site) =>
    `${site.name} ${site.url} ${site.description || ""}`.toLocaleLowerCase("zh-CN").includes(query),
  );
  const bookmarkMatches = appState.bookmarks.filter((bookmark) =>
    `${bookmark.name} ${bookmark.url} ${bookmark.folder || ""}`.toLocaleLowerCase("zh-CN").includes(query),
  );
  const matches = [
    ...siteMatches.map((site) => ({ type: "site", value: site })),
    ...bookmarkMatches.map((bookmark) => ({ type: "bookmark", value: bookmark })),
  ].slice(0, 8);

  if (!matches.length) {
    const empty = document.createElement("div");
    empty.className = "work-search-empty";
    empty.textContent = "没有匹配的本地结果，仍可搜索互联网";
    dom.workSearchResults.appendChild(empty);
  }

  for (const match of matches) {
    const item = match.value;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "work-search-result";
    const logo = document.createElement("span");
    logo.style.setProperty("--site-color", item.color || colorFromString(item.url));
    logo.textContent = item.shortName || shortName(item.name || hostFromUrl(item.url));
    const copy = document.createElement("span");
    const strong = document.createElement("strong");
    strong.textContent = item.name || hostFromUrl(item.url);
    const small = document.createElement("small");
    small.textContent = match.type === "site"
      ? `${workspaceName(siteWorkspaceId(item))}空间 · ${hostFromUrl(item.url)}`
      : `Chrome 书签 · ${item.folder || "未分类"}`;
    copy.append(strong, small);
    button.append(logo, copy, createIconElement("arrow-right"));
    button.addEventListener("click", () => {
      dom.workGlobalSearch.value = "";
      renderWorkSearchResults();
      if (match.type === "site") {
        void openSite(item);
      } else {
        void showSite({
          id: `bookmark:${item.id}`,
          name: item.name || hostFromUrl(item.url),
          shortName: shortName(item.name || hostFromUrl(item.url)),
          url: item.url,
          color: colorFromString(item.url),
          openMode: "internal",
        });
      }
    });
    if (match.type === "site") bindSiteContextMenu(button, item);
    dom.workSearchResults.appendChild(button);
  }
  const internet = document.createElement("button");
  internet.type = "button";
  internet.className = "work-search-result";
  const engine = searchEngineById();
  const logo = document.createElement("span");
  logo.textContent = engine.icon || "搜";
  logo.style.setProperty("--site-color", "#267d67");
  const copy = document.createElement("span");
  const strong = document.createElement("strong");
  strong.textContent = `使用 ${engine.name} 搜索：${dom.workGlobalSearch.value.trim()}`;
  const small = document.createElement("small");
  small.textContent = "确认后才会联网搜索";
  copy.append(strong, small);
  internet.append(logo, copy, createIconElement("arrow-right"));
  internet.addEventListener("click", () => openGlobalSearchPalette(dom.workGlobalSearch.value.trim()));
  dom.workSearchResults.appendChild(internet);
}

function renderWorkHomeLegacy() {
  const sites = sitesForWorkspace("work");
  dom.workHomeGreeting.textContent = `${formatFullDate()} · 把每天要用的工作系统集中在这里。`;
  dom.workAppTotal.textContent = `${sites.length} 个站点`;
  dom.workAppGrid.replaceChildren();
  if (!sites.length) {
    dom.workAppGrid.appendChild(createWorkspaceEmptyState(
      "把 Zoho Desk、Gitee、SAP Support 等工作系统加入这里。",
      "工作空间只展示你真实添加并保存在本机的站点。",
      "添加工作站点",
      () => openAddSiteModal({ workspaceId: "work", siteKind: "workApp" }),
    ));
  } else {
    sites.forEach((site) => dom.workAppGrid.appendChild(createWorkspaceSiteCard(site)));
  }

  dom.workRecentList.replaceChildren();
  const recent = recentSites("work").filter((site) => site.lastOpenedAt).slice(0, 5);
  if (!recent.length) {
    const empty = document.createElement("div");
    empty.className = "work-panel-empty";
    empty.textContent = "还没有工作站点访问记录";
    dom.workRecentList.appendChild(empty);
  } else {
    for (const site of recent) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "work-recent-item";
      const logo = document.createElement("span");
      logo.style.setProperty("--site-color", site.color || colorFromString(site.url));
      logo.textContent = site.shortName || shortName(site.name);
      const copy = document.createElement("span");
      const name = document.createElement("strong");
      name.textContent = site.name;
      const time = document.createElement("small");
      time.textContent = formatSiteLastOpened(site.lastOpenedAt);
      copy.append(name, time);
      button.append(logo, copy, createIconElement("chevron-right"));
      button.addEventListener("click", () => void openSite(site));
      bindSiteContextMenu(button, site);
      dom.workRecentList.appendChild(button);
    }
  }
  renderWorkSearchResults();
}

function formatConnectorTime(value) {
  if (!value) return "尚未同步";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "尚未同步" : `最后同步 ${date.toLocaleString("zh-CN", { hour12: false })}`;
}

function connectorStatusCopy(status) {
  const values = {
    "not-configured": ["Zoho Desk 未配置", "连接后显示待回复、今日新增和 SLA 状态，不使用演示数据。"],
    connecting: ["正在连接 Zoho Desk", "请在系统浏览器完成只读 OAuth 授权。"],
    connected: ["Zoho Desk 已连接", "只读连接；实际阅读和回复仍在 Zoho Desk 中完成。"],
    syncing: ["正在更新 Zoho 工单", "保留上一次缓存，更新完成后自动刷新。"],
    error: ["Zoho Desk 连接异常", zohoConnectorStatus?.lastErrorMessage || "请检查授权、权限或网络后重试。"],
    disabled: ["Zoho Desk 已停用", "可以在连接设置中重新启用。"],
  };
  return values[status] || values["not-configured"];
}

function ticketListForFilter(tickets, filter) {
  if (!filter) return tickets;
  if (filter === "sla") return tickets.filter((ticket) => ["due-soon", "overdue"].includes(ticket.sla?.state));
  return tickets.filter((ticket) => Boolean(ticket[filter]));
}

function ticketReasonElement(reason) {
  const tag = document.createElement("span");
  tag.className = "ticket-reason";
  tag.dataset.code = reason.code || "reason";
  tag.textContent = reason.label || "需处理";
  return tag;
}

async function openZohoTicket(ticket) {
  if (!ticket?.id) return;
  document.querySelectorAll(".local-page").forEach((page) => page.classList.remove("is-visible"));
  dom.browserPage.classList.add("is-visible");
  currentRoute = `zoho-ticket:${ticket.id}`;
  currentSite = {
    id: `zoho-ticket:${ticket.id}`,
    name: `Zoho #${ticket.ticketNumber || ticket.id}`,
    shortName: "ZD",
    url: ticket.webUrl || zohoConnectorStatus?.publicConfig?.webBaseUrl || "",
    workspaceId: "work",
    color: "#287d65",
  };
  try {
    const result = await window.siteNest.openZohoTicket(
      ticket.id,
      ticket.title,
      ticket.webUrl || "",
      browserBounds(),
    );
    if (!result?.ok) throw new Error(result?.error?.message || "无法打开 Zoho 工单");
    applyReturnedState(result);
    const next = browserStateFromResult(result.value || result);
    if (next) handleBrowserState(next);
    updateActiveNavigation();
    renderCurrentSessions();
    requestAnimationFrame(() => requestAnimationFrame(syncBrowserBounds));
  } catch (error) {
    showToast("无法打开 Zoho 工单", error?.message || "请稍后重试", "error");
  }
}

function renderTicketList(container, tickets, options = {}) {
  container.replaceChildren();
  const values = Array.isArray(tickets) ? tickets : [];
  if (!values.length) {
    const empty = document.createElement("div");
    empty.className = "ticket-empty-state";
    const connected = zohoConnectorStatus?.connected || zohoDashboard?.connected;
    empty.textContent = connected
      ? options.emptyText || "当前筛选没有工单"
      : "连接 Zoho Desk 后，可以查看真实工单；这里不会显示模拟数据。";
    container.appendChild(empty);
    return;
  }
  for (const ticket of values) {
    const row = document.createElement("article");
    row.className = "ticket-row";
    const main = document.createElement("div");
    main.className = "ticket-row-main";
    const title = document.createElement("div");
    title.className = "ticket-row-title";
    const number = document.createElement("b");
    number.textContent = `#${ticket.ticketNumber || ticket.id}`;
    const subject = document.createElement("strong");
    subject.textContent = ticket.title || "无标题工单";
    subject.title = subject.textContent;
    title.append(number, subject);
    const meta = document.createElement("div");
    meta.className = "ticket-row-meta";
    [
      ticket.customerName || ticket.contactName || "客户未返回",
      ticket.status || "状态未知",
      ticket.priority || "未设置优先级",
      ticket.updatedAt ? new Date(ticket.updatedAt).toLocaleString("zh-CN", { hour12: false }) : "无活动时间",
      ticket.customerWaitingLabel,
      ticket.sla?.available ? ticket.sla.label : "未返回 SLA",
    ].filter(Boolean).forEach((value) => {
      const span = document.createElement("span");
      span.textContent = value;
      meta.appendChild(span);
    });
    main.append(title, meta);
    const reasons = document.createElement("div");
    reasons.className = "ticket-reasons";
    (ticket.reasons || []).forEach((reason) => reasons.appendChild(ticketReasonElement(reason)));
    if (reasons.childElementCount) main.appendChild(reasons);
    const open = document.createElement("button");
    open.type = "button";
    open.className = "ticket-open-button";
    open.textContent = "打开工单";
    open.addEventListener("click", () => void openZohoTicket(ticket));
    row.append(main, open);
    container.appendChild(row);
  }
}

function renderZohoDashboard() {
  const status = zohoDashboardLoading
    ? "syncing"
    : zohoConnectorStatus?.status || zohoDashboard?.status || "not-configured";
  const [title, detail] = connectorStatusCopy(status);
  dom.zohoStatusBar.dataset.status = status;
  dom.zohoStatusTitle.textContent = title;
  dom.zohoStatusDetail.textContent = detail;
  dom.zohoLastSync.textContent = formatConnectorTime(
    zohoDashboard?.syncedAt || zohoConnectorStatus?.lastSyncAt,
  );
  dom.workRefreshTickets.disabled = !zohoDashboardLoading && !zohoConnectorStatus?.connected;
  dom.workRefreshTickets.textContent = zohoDashboardLoading ? "取消刷新" : "手动刷新";
  const counts = zohoDashboard?.counts || null;
  dom.metricNeedsReply.textContent = counts ? String(counts.needsReply) : "—";
  dom.metricAddedToday.textContent = counts ? String(counts.addedToday) : "—";
  dom.metricWaiting24h.textContent = counts ? String(counts.waitingOver24h) : "—";
  dom.metricSlaDueSoon.textContent = counts ? String(counts.slaDueSoon) : "—";
  dom.metricSlaOverdue.textContent = counts ? String(counts.slaOverdue) : "—";
  dom.metricSlaHint.textContent = zohoDashboard && !zohoDashboard.slaAvailable
    ? "当前连接未返回 SLA 数据"
    : "仅使用 Zoho 官方 SLA 字段";
  const priority = ticketListForFilter(zohoDashboard?.priorityTickets || [], activeTicketFilter);
  renderTicketList(dom.priorityTicketList, priority, {
    emptyText: activeTicketFilter ? "当前指标没有需要处理的工单" : "当前没有优先处理工单",
  });
  renderTicketList(dom.recentTicketList, zohoDashboard?.recentTickets || [], {
    emptyText: "最近范围内没有工单",
  });
  renderTicketList(dom.dueSoonTicketList, zohoDashboard?.dueSoonTickets || [], {
    emptyText: zohoDashboard && !zohoDashboard.slaAvailable
      ? "当前连接未返回 SLA 数据"
      : "当前没有即将超时工单",
  });
}

function renderWorkHome() {
  renderWorkHomeLegacy();
  dom.workHomeGreeting.textContent = `${formatFullDate()} · 读取真实工单，回复操作仍在 Zoho Desk 中完成。`;
  renderZohoDashboard();
}

async function loadZohoConnectorStatus(options = {}) {
  if (typeof window.siteNest?.getConnectorStatus !== "function") return;
  try {
    const result = await window.siteNest.getConnectorStatus("zoho-desk");
    if (!result?.ok) throw new Error(result?.error?.message || "无法读取 Zoho 连接状态");
    zohoConnectorStatus = result.value;
    const config = result.value.publicConfig || {};
    const feedback = settingsFormActions.get('zoho');
    if (dom.zohoConfigForm && !options.preserveForm && (options.forceForm || (!feedback?.isDirty && !feedback?.isBusy))) {
      dom.zohoDisplayName.value = result.value.displayName || "Zoho Desk";
      dom.zohoOrgId.value = config.orgId || "";
      dom.zohoApiBase.value = config.apiBase || "https://desk.zoho.com/api/v1";
      dom.zohoWebBase.value = config.webBaseUrl || "https://desk.zoho.com";
      dom.zohoLookbackDays.value = String(config.lookbackDays || 30);
      dom.zohoSlaWarningHours.value = String(config.slaWarningHours || 4);
      feedback?.sync();
    }
    if (dom.zohoOAuthConfigPath) dom.zohoOAuthConfigPath.textContent = result.value.oauthConfigPath || "";
    if (dom.zohoOAuthConfigState) {
      dom.zohoOAuthConfigState.textContent = result.value.clientConfigAvailable
        ? "桌面 OAuth 配置已就绪"
        : "尚未找到 Zoho 桌面 OAuth 配置";
    }
    dom.zohoSettingsStatus.textContent = result.value.connected
      ? "Zoho 已连接"
      : result.value.status === "error"
        ? "Zoho 连接失败"
        : "Zoho 未连接";
    dom.zohoSettingsStatus.className = `status-pill${result.value.connected ? " status-pill--ready" : result.value.status === "error" ? " status-pill--error" : ""}`;
    dom.zohoConnectorSummary.textContent = result.value.connected
      ? `${result.value.currentUser?.name || result.value.currentUser?.email || "已连接"} · ${formatConnectorTime(result.value.lastSyncAt)}`
      : result.value.status === "error"
        ? `连接失败 · ${result.value.lastErrorMessage || "请检查配置"}`
        : config.orgId ? "配置已保存 · 尚未授权" : "只读工单分诊 · 尚未配置";
    if (dom.connectZohoButton) {
      dom.connectZohoButton.disabled = !result.value.clientConfigAvailable || !config.orgId;
      dom.connectZohoButton.textContent = result.value.connected ? "重新授权" : "连接 Zoho Desk";
      dom.disconnectZohoButton.disabled = !result.value.connected;
    }
    renderZohoDashboard();
  } catch (error) {
    zohoConnectorStatus = { status: "error", connected: false, lastErrorMessage: window.QiyeErrorFeedback.describe(error, { fallback: 'Zoho 连接状态暂时无法读取', nextStep: '请检查网络或连接配置后重试。' }) };
    renderZohoDashboard();
    if (options.throwOnError) throw error;
  }
}

async function loadZohoDashboard(options = {}) {
  const method = options.refresh ? "refreshZohoDashboard" : "getZohoDashboard";
  if (typeof window.siteNest?.[method] !== "function") return;
  let refreshStaleInBackground = false;
  if (options.refresh) zohoDashboardCancelRequested = false;
  zohoDashboardLoading = true;
  renderZohoDashboard();
  try {
    const result = await window.siteNest[method]();
    if (!result?.ok) throw new Error(result?.error?.message || "无法读取 Zoho 工单");
    zohoDashboard = result.value;
    refreshStaleInBackground = !options.refresh && result.value?.connected === true && result.value?.stale === true;
    await loadZohoConnectorStatus({ preserveForm: true });
  } catch (error) {
    if (!zohoDashboardCancelRequested) {
      showToast("Zoho 工单未更新", error?.message || "请稍后重试", "error");
    }
  } finally {
    zohoDashboardLoading = false;
    zohoDashboardCancelRequested = false;
    renderZohoDashboard();
  }
  if (refreshStaleInBackground) {
    window.setTimeout(() => void loadZohoDashboard({ refresh: true }), 0);
  }
}

async function cancelZohoDashboardRefresh() {
  if (!zohoDashboardLoading || typeof window.siteNest?.cancelZohoDashboardRefresh !== "function") return;
  zohoDashboardCancelRequested = true;
  try {
    const result = await window.siteNest.cancelZohoDashboardRefresh();
    if (result?.value?.cancelled) {
      showToast("已取消 Zoho 刷新", "保留上一次缓存数据");
    }
  } catch (error) {
    zohoDashboardCancelRequested = false;
    showToast("无法取消刷新", error?.message || "请稍后重试", "error");
  }
}

function renderResearchHome() {
  const sites = sitesForWorkspace("research");
  dom.researchSiteGrid.replaceChildren();
  if (!sites.length) {
    dom.researchSiteGrid.appendChild(createWorkspaceEmptyState(
      "研究空间还是空的",
      "把论文、技术文档、资料库或长期阅读资源加入这里。",
      "添加研究站点",
      () => openAddSiteModal({ workspaceId: "research", siteKind: "normal" }),
    ));
    return;
  }
  sites.forEach((site) =>
    dom.researchSiteGrid.appendChild(createWorkspaceSiteCard(site, "work-app-card research-site-card")),
  );
}

function isZohoDeskSite(site) {
  if (
    Array.isArray(site?.assistantIds) &&
    site.assistantIds.some((id) => id === "zoho-desk-ticket" || id === "zoho-desk")
  ) {
    return true;
  }
  try {
    const host = new URL(site.url).hostname.toLowerCase();
    const exactHosts = new Set([
      "desk.zoho.com",
      "desk.zoho.eu",
      "desk.zoho.in",
      "desk.zoho.com.au",
      "desk.zoho.jp",
      "desk.zoho.com.cn",
      "desk.zoho.sa",
      "desk.zoho.uk",
      "desk.zohocloud.ca",
    ]);
    const deskDomains = [
      "zohodesk.com",
      "zohodesk.eu",
      "zohodesk.in",
      "zohodesk.com.au",
      "zohodesk.jp",
      "zohodesk.com.cn",
      "zohodesk.sa",
      "zohodesk.uk",
      "zohodesk.ca",
    ];
    return exactHosts.has(host) || deskDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

let selectedSiteLibraryGroup = "all";
let siteLibrarySelectionController = null;
let siteLibraryUndoRecord = null;
let editingSiteLibraryGroup = null;
let openingSiteLibraryGroup = false;
let siteLibraryRevealedGroup = null;
let siteLibraryGroupEditorGeneration = 0;
const siteLibrarySearchCollapse = window.QiyeSiteLibraryInteractions.createSearchCollapseState();
const siteLibraryContext = window.QiyeSiteLibraryContext?.create({
  storage: window.siteNest,
  workspaceId: activeWorkspaceId,
  read: () => ({ query: dom.siteSearch.value, filter: dom.siteFilter.value,
    workspaceFilter: dom.siteWorkspaceFilter.value, groupId: selectedSiteLibraryGroup }),
  apply: (value) => {
    dom.siteSearch.value = value.query;
    dom.siteFilter.value = value.filter;
    dom.siteWorkspaceFilter.value = value.workspaceFilter;
    selectedSiteLibraryGroup = value.groupId;
    siteLibraryRevealedGroup = null;
  },
  isVisible: () => Boolean(document.getElementById("sitesPage")?.classList.contains("is-visible")),
  readScroll: () => {
    const node = document.querySelector("#sitesPage .page-scroll");
    return { scrollTop: node.scrollTop, scrollLeft: node.scrollLeft };
  },
  applyScroll: (value) => {
    const node = document.querySelector("#sitesPage .page-scroll");
    node.scrollTop = Number(value.scrollTop); node.scrollLeft = Number(value.scrollLeft);
  },
  onError: () => showToast("站点浏览位置暂未保存", "当前筛选仍可使用；重启后可能无法恢复这次位置。", "warning"),
});
window.siteNestSiteLibraryContext = siteLibraryContext;

function changeSiteLibraryFilters() {
  siteLibraryContext?.changed({ resetScroll: true });
  renderSiteLibrary();
}

async function openSiteLibraryGroup(groupId) {
  if (openingSiteLibraryGroup) return;
  openingSiteLibraryGroup = true;
  document.querySelectorAll("[data-open-site-group]").forEach((button) => { button.disabled = true; });
  try {
    const workspaceId = activeWorkspaceId();
    if (!await prepareBrowserWorkspace(workspaceId)) return;
    const intent = workspacePresentationSequence;
    const result = await window.siteNest.openSiteGroup({ workspaceId, groupId, bounds: browserBounds() });
    if (intent !== workspacePresentationSequence) { await reconcileSiteActionPresentation(); return; }
    applyReturnedState(result);
    renderAll();
    if (result.tabIds?.length) restoreWorkspaceBrowserPresentation(result.browserState);
    const summary = [`新增 ${result.opened || 0} 个`, `复用 ${result.reused || 0} 个`];
    if (result.deferred) summary.push(`${result.deferred} 个在切换时加载`);
    if (result.skipped?.length) summary.push(`${result.skipped.length} 个外部站点请单独打开`);
    if (result.errors?.length) summary.push(`${result.errors.length} 个未打开，可单独重试`);
    showToast(result.tabIds?.length ? "分组网页已就绪" : "没有新增网页", summary.join(" · "));
  } catch (error) {
    showToast("无法打开分组", error?.message || "请稍后重试", "error");
  } finally {
    openingSiteLibraryGroup = false;
    renderSiteLibrary();
  }
}

function siteLibrarySettings() {
  return appState.uiSettings?.siteLibrary || { groups: [], assignments: {}, collapsed: [], view: "grid" };
}

async function organizeSiteLibrary(input, options = {}) {
  const result = await window.siteNest.organizeSites(input);
  applySiteLibraryEditResult(result, options.focusAction?.current() ? {
    focusSnapshot: options.focusAction.saved,
    revealSiteId: input.action === "assign" ? input.siteId : null,
  } : {});
  return result;
}

function applySiteLibraryEditResult(result, options = {}) {
  // Only adopt the site-library slice: a completed edit must not reset a newer
  // workspace choice, conversation or an unsaved settings form.
  if (result?.state) {
    appState.sites = result.state.sites;
    appState.uiSettings = { ...appState.uiSettings, siteLibrary: result.state.uiSettings.siteLibrary };
    appState.workspaceBrowserStates = result.state.workspaceBrowserStates;
    appState.recentlyClosedTabs = result.state.recentlyClosedTabs;
  }
  if (Object.hasOwn(result || {}, "undo")) {
    siteLibraryUndoRecord = result.undo;
    siteLibrarySelectionController?.setUndo(result.undo);
  }
  const count = sitesForWorkspace().length;
  dom.sidebarSiteCount.textContent = count > 99 ? "99+" : String(count);
  const introduction = document.getElementById("homeIntroduction");
  if (introduction) introduction.hidden = appState.sites.length > 0;
  renderQuickSites();
  renderCurrentSessions();
  renderSiteLibrary(options);
  if (result?.syncWarning) showToast("站点已保存", result.syncWarning, "warning");
  return result;
}

function confirmSiteLibraryDelete(sites) {
  const names = sites.slice(0, 12).map((site) => `• ${site.name || "未命名站点"}`).join("\n");
  const remainder = sites.length > 12 ? `\n另有 ${sites.length - 12} 个所选站点` : "";
  return window.confirm(`删除所选 ${sites.length} 个站点？\n\n${names}${remainder}\n\n会关闭这些站点的已打开网页；有未保存内容或受保护网页时，本次删除会停止。\n网站账号与网页数据不会被删除。5 分钟内可撤销最近一次整理，撤销不重新打开已关闭网页。`);
}

function siteLibraryGroupFormActions() {
  const modal = document.getElementById("siteLibraryGroupModal");
  const form = document.getElementById("siteLibraryGroupForm");
  return window.QiyeFormActions.bind(modal, {
    actions: form.querySelector(".modal-actions"),
    saveButton: form.querySelector('[type="submit"]'),
    cancelButton: form.querySelector("[data-close-modal]"),
    read: () => document.getElementById("siteLibraryGroupName").value,
    dirtyMessage: "有未提交的修改",
  });
}

function openSiteLibraryGroupEditor(group = null) {
  const actions = siteLibraryGroupFormActions();
  if (actions.isBusy) return false;
  siteLibraryGroupEditorGeneration += 1;
  editingSiteLibraryGroup = group?.id || null;
  document.getElementById("siteLibraryGroupTitle").textContent = group ? "重命名分组" : "新建分组";
  document.getElementById("siteLibraryGroupName").value = group?.name || "";
  actions.resetBaseline();
  openModal(document.getElementById("siteLibraryGroupModal"));
  requestAnimationFrame(() => document.getElementById("siteLibraryGroupName").focus());
  return true;
}

function renderSiteLibraryNavigation(scope) {
  const settings = siteLibrarySettings();
  const chromeSites = window.QiyeChromeBookmarkSites;
  if (selectedSiteLibraryGroup !== "all" && selectedSiteLibraryGroup !== "ungrouped" && !settings.groups.some((group) => group.id === selectedSiteLibraryGroup) && !(chromeSites?.isChromeGroup(selectedSiteLibraryGroup) && chromeSites.validGroup(selectedSiteLibraryGroup))) selectedSiteLibraryGroup = "all";
  const nav = document.getElementById("siteLibraryGroups");
  nav.replaceChildren();
  document.getElementById("siteLibraryGroupCount").textContent = settings.groups.length + (chromeSites?.folderCount() || 0);
  const groups = [{ id: "all", name: "全部站点" }, { id: "ungrouped", name: "未分组" }, ...settings.groups];
  for (const group of groups) {
    const row = document.createElement("div");
    row.className = "site-library-group-nav-row";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "site-library-group-filter";
    button.dataset.siteLibraryGroup = group.id;
    button.dataset.siteLibraryFocus = `filter:${group.id}`;
    button.setAttribute("aria-pressed", String(selectedSiteLibraryGroup === group.id));
    const label = document.createElement("span");
    label.textContent = group.name;
    label.title = group.name;
    const count = document.createElement("small");
    count.textContent = scope.filter((site) => group.id === "all" || (settings.assignments[site.id] || "ungrouped") === group.id).length + (group.id === "all" ? chromeSites?.total() || 0 : 0);
    button.append(createIconElement(group.id === "all" ? "grid" : "folder"), label, count);
    button.addEventListener("click", () => { selectedSiteLibraryGroup = group.id; changeSiteLibraryFilters(); });
    row.append(button);
    if (!["all", "ungrouped"].includes(group.id)) {
      const rename = createSiteAction("edit", `重命名 ${group.name}`, async () => openSiteLibraryGroupEditor(group));
      rename.dataset.siteLibraryFocus = `rename-group:${group.id}`;
      row.append(rename);
      const remove = createSiteAction("trash", `删除分组 ${group.name}`, async () => {
        if (!window.confirm(`删除“${group.name}”分组？其中的站点会移回未分组，不会删除站点。`)) return;
        await organizeSiteLibrary({ action: "delete", groupId: group.id });
      }, { danger: true });
      remove.dataset.siteLibraryFocus = `delete-group:${group.id}`;
      row.append(remove);
    }
    nav.append(row);
  }
  chromeSites?.renderNavigation(nav, selectedSiteLibraryGroup);
  const chromePlan = chromeSites?.plan({ groupId: selectedSiteLibraryGroup, query: dom.siteSearch.value, filter: dom.siteFilter.value });
  const isChrome = chromeSites?.isChromeGroup(selectedSiteLibraryGroup);
  document.getElementById("siteLibrarySelection").textContent = chromePlan?.selected ? chromePlan.selected.profile.pathFor(chromePlan.selected.folder) || chromePlan.selected.profile.label : groups.find((group) => group.id === selectedSiteLibraryGroup)?.name || "Chrome 书签";
  document.getElementById("pageAddSiteButton").replaceChildren(createIconElement("plus"), document.createTextNode(isChrome ? "添加书签" : "添加网站"));
  document.getElementById("createSiteLibraryGroup").replaceChildren(createIconElement("folder"), document.createTextNode(isChrome ? "新建文件夹" : "新建分组"));
  const bulk = document.getElementById("siteBulkManage");
  if (bulk) { bulk.hidden = Boolean(isChrome); bulk.textContent = chromePlan?.total ? "批量管理本地站点" : "批量管理"; }
  if (isChrome && siteLibrarySelectionController?.isSelecting()) siteLibrarySelectionController.exit();
  document.querySelectorAll("[data-site-library-view]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.siteLibraryView === settings.view)));
}

function filteredSites() {
  const query = dom.siteSearch.value.trim().toLocaleLowerCase("zh-CN");
  const filter = dom.siteFilter.value;
  const workspaceFilter = dom.siteWorkspaceFilter.value;
  const scope = workspaceFilter === "all" ? appState.sites : sitesForWorkspace();
  return scope.filter((site) => {
    const library = siteLibrarySettings();
    if (selectedSiteLibraryGroup !== "all" && (library.assignments[site.id] || "ungrouped") !== selectedSiteLibraryGroup) return false;
    if (filter === "pinned" && !isSitePinned(site)) return false;
    if (filter === "custom" && site.source === "built-in") return false;
    if (!query) return true;
    const groupName = library.groups.find((group) => group.id === library.assignments[site.id])?.name || "";
    const haystack = `${site.name} ${site.url} ${site.description || ""} ${groupName}`.toLocaleLowerCase("zh-CN");
    return haystack.includes(query);
  }).sort((left, right) => Number(isSitePinned(right)) - Number(isSitePinned(left))
    || (Number(left.order) || 0) - (Number(right.order) || 0));
}

function createSiteAction(icon, title, handler, options = {}) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `site-card-action${options.danger ? " site-card-action--danger" : ""}`;
  button.title = title;
  button.setAttribute("aria-label", title);
  button.disabled = Boolean(options.disabled);
  button.appendChild(createIconElement(icon));
  button.addEventListener("click", async (event) => {
    event.stopPropagation();
    if (button.disabled) return;
    button.disabled = true;
    try {
      await handler();
    } catch (error) {
      showToast("无法更新站点", error?.message || "请稍后重试", "error");
    } finally {
      if (button.isConnected) button.disabled = Boolean(options.disabled);
    }
  });
  return button;
}

function revealSavedSiteLibraryItem(siteId) {
  const site = appState.sites.find((item) => item.id === siteId);
  if (!site) {
    showToast("站点已不存在", "它可能已被删除；保留当前筛选，请从我的站点核对。", "error");
    return;
  }
  if (siteLibrarySelectionController?.exit() === false) {
    showToast("站点整理仍在保存", "请等当前操作完成后再查看站点。", "warning");
    return;
  }
  const source = document.activeElement;
  if (!navigateTo("sites")) return;
  dom.siteSearch.value = "";
  dom.siteFilter.value = "all";
  selectedSiteLibraryGroup = "all";
  // A notice may be used after switching spaces. Show the saved target without
  // changing the active workspace or opening its webpage.
  if (siteWorkspaceId(site) !== activeWorkspaceId()) dom.siteWorkspaceFilter.value = "all";
  renderSiteLibrary({ revealSiteId: siteId, focusSnapshot: {
    source, key: `open:${siteId}`, siteId,
    groupId: siteLibrarySettings().assignments[siteId] || "ungrouped",
  } });
}

let siteLibrarySessionsController = null;

function siteLibrarySessions() {
  if (!siteLibrarySessionsController && window.QiyeSiteSessionStatus) {
    siteLibrarySessionsController = window.QiyeSiteSessionStatus.create({
      root: dom.siteLibraryGrid,
      getSites: () => appState.sites,
      getSessions: allCurrentSessions,
      openSite, openModal, closeModal, showToast,
      selectSession: async (session, closePicker) => {
        const identity = { id: session.siteId || "", workspaceId: session.workspaceId,
          browserProfileId: session.browserProfileId, url: session.url || session.currentURL };
        const initiatingModal = window.QiyeModals?.top();
        if (!await prepareBrowserWorkspace(session.workspaceId)) return false;
        const intent = workspacePresentationSequence;
        const superseded = () => intent !== workspacePresentationSequence || window.QiyeModals?.top() !== initiatingModal;
        if (superseded()) { await reconcileSiteActionPresentation(); return false; }
        const latest = window.QiyeSiteSessionStatus.matchingSessions(identity, allCurrentSessions("tabs"))
          .find(tab => tab.tabId === session.tabId);
        if (!latest) throw new Error("这个网页已关闭或已跳到其他客户，请重新选择。");
        try {
          const result = latest.detached
            ? await window.siteNest.focusDetachedBrowserTab(latest.tabId)
            : await window.siteNest.selectBrowserTab(latest.tabId, browserBounds());
          if (superseded()) { await reconcileSiteActionPresentation(); return false; }
          const selected = browserStateFromResult(result);
          if (selected?.activeTabId !== latest.tabId
            || !window.QiyeSiteSessionStatus.matchingSessions(identity, selected?.tabs || []).some(tab => tab.tabId === latest.tabId)) {
            await reconcileSiteActionPresentation();
            throw new Error("网页状态已变化，尚未切回；请重新选择。");
          }
          closePicker();
          if (latest.detached) commitBrowserTabResult(result);
          else presentTransientBrowserResult(result);
          return true;
        } catch (error) {
          if (superseded()) { await reconcileSiteActionPresentation(); return false; }
          throw error;
        }
      },
    });
  }
  return siteLibrarySessionsController;
}

function refreshSiteLibrarySessionStatus() {
  siteLibrarySessionsController?.refresh();
}

function renderSiteLibrary(options = {}) {
  siteLibraryContext?.activate(activeWorkspaceId());
  const root = document.querySelector(".site-library-layout");
  const focusSnapshot = options.focusSnapshot || window.QiyeSiteLibraryInteractions?.captureFocus(root);
  siteLibrarySearchCollapse.sync(dom.siteSearch.value);
  if (options.revealSiteId && appState.sites.some((site) => site.id === options.revealSiteId)) {
    siteLibraryRevealedGroup = siteLibrarySettings().assignments[options.revealSiteId] || "ungrouped";
    siteLibrarySearchCollapse.reveal(siteLibraryRevealedGroup);
    if (selectedSiteLibraryGroup !== "all") selectedSiteLibraryGroup = siteLibraryRevealedGroup;
  }
  const restoreFocus = () => {
    const restored = window.QiyeSiteLibraryInteractions?.restoreFocus(root, focusSnapshot, { reveal: Boolean(options.revealSiteId) });
    // An explicit reveal supersedes a queued return-to-page scroll restoration.
    // Only adopt it when focus restoration accepted this still-current action.
    if (restored && options.revealSiteId) siteLibraryContext?.changed();
    siteLibraryContext?.rendered();
  };
  renderSiteRecentPages();
  renderSiteLibraryNavigation(dom.siteWorkspaceFilter.value === "all" ? appState.sites : sitesForWorkspace());
  const matches = filteredSites();
  const chromePlan = window.QiyeChromeBookmarkSites?.plan({ groupId: selectedSiteLibraryGroup, query: dom.siteSearch.value, filter: dom.siteFilter.value });
  if (options.revealSiteId && !matches.some((site) => site.id === options.revealSiteId)) {
    const moved = appState.sites.find((site) => site.id === options.revealSiteId);
    if (moved) showToast("站点已移动，当前筛选未显示它", `已保留筛选条件。点击查看“${moved.name || "这个站点"}”时清除筛选并定位。`, "success", {
      key: "site-move-filtered", actionLabel: "查看站点",
      actionCallback: () => revealSavedSiteLibraryItem(options.revealSiteId),
    });
  }
  const allWorkspaces = dom.siteWorkspaceFilter.value === "all";
  const scope = allWorkspaces ? appState.sites : sitesForWorkspace();
  const queryActive = Boolean(dom.siteSearch.value.trim() || dom.siteFilter.value !== "all" || selectedSiteLibraryGroup !== "all");
  const scopeLabel = allWorkspaces ? "全部空间" : workspaceName(activeWorkspaceId());
  dom.siteLibraryTotal.textContent = queryActive
    ? `${scopeLabel} · ${matches.length} / ${scope.length} 个站点`
    : `${scopeLabel} · ${scope.length} 个站点`;
  if (chromePlan?.total) dom.siteLibraryTotal.textContent += ` · Chrome ${chromePlan.count} / ${chromePlan.total}`;
  const sidebarTotal = sitesForWorkspace().length + (chromePlan?.total || 0);
  dom.sidebarSiteCount.textContent = sidebarTotal > 99 ? "99+" : String(sidebarTotal);
  dom.siteLibraryGrid.replaceChildren();
  dom.siteLibraryGrid.classList.toggle("is-list", siteLibrarySettings().view === "list");

  if (!matches.length && !chromePlan?.hasContent) {
    const empty = document.createElement("div");
    empty.className = "site-library-empty";
    const emptyGroup = selectedSiteLibraryGroup !== "all" && !dom.siteSearch.value.trim() && dom.siteFilter.value === "all";
    const hasSavedSites = scope.length > 0 || (chromePlan?.total || 0) > 0;
    empty.appendChild(createIconElement(hasSavedSites ? "search" : "globe", "empty-state-icon"));
    const title = document.createElement("strong");
    title.textContent = emptyGroup ? "这个分组还没有站点" : hasSavedSites ? "没有匹配的站点" : "当前范围还没有站点";
    const detail = document.createElement("small");
    detail.textContent = emptyGroup ? "从全部站点拖动手柄到左侧分组，或用卡片底部的分组菜单移入。" : hasSavedSites
      ? "换个关键词或清除筛选后再试。"
      : `把网站添加到${workspaceName(activeWorkspaceId())}空间，之后可以从这里集中管理。`;
    const action = document.createElement("button");
    action.type = "button";
    action.className = "secondary-button";
    if (hasSavedSites) {
      action.append(createIconElement("reload"), document.createTextNode("清除筛选"));
      action.addEventListener("click", () => {
        dom.siteSearch.value = "";
        dom.siteFilter.value = "all";
        selectedSiteLibraryGroup = "all";
        changeSiteLibraryFilters();
      });
    } else {
      action.append(createIconElement("plus"), document.createTextNode("添加网站"));
      action.addEventListener("click", openAddSiteModal);
    }
    empty.append(title, detail, action);
    dom.siteLibraryGrid.appendChild(empty);
    siteLibrarySelectionController?.refresh();
    restoreFocus();
    return;
  }

  const groupContainers = new Map();
  const library = siteLibrarySettings();
  for (const group of [...library.groups, { id: "ungrouped", name: "未分组" }]) {
    const count = matches.filter((site) => (library.assignments[site.id] || "ungrouped") === group.id).length;
    if (!count) continue;
    const section = document.createElement("section");
    section.className = "site-library-group-section";
    section.dataset.siteDropGroup = group.id;
    const collapsed = siteLibrarySearchCollapse.active
      ? siteLibrarySearchCollapse.isCollapsed(group.id)
      : library.collapsed.includes(group.id) && group.id !== siteLibraryRevealedGroup;
    const heading = document.createElement("button");
    heading.type = "button";
    heading.className = "site-library-group-heading";
    heading.dataset.siteLibraryFocus = `heading:${group.id}`;
    heading.setAttribute("aria-expanded", String(!collapsed));
    if (siteLibrarySearchCollapse.active) heading.title = "仅折叠当前搜索结果；清除搜索后恢复原来的分组状态。";
    heading.append(createIconElement(collapsed ? "chevron-right" : "chevron-down"), document.createTextNode(`${group.name} · ${count}`));
    heading.addEventListener("click", async () => {
      if (siteLibrarySearchCollapse.active) {
        siteLibrarySearchCollapse.toggle(group.id);
        renderSiteLibrary();
        return;
      }
      if (siteLibraryRevealedGroup === group.id) {
        siteLibraryRevealedGroup = null;
        if (library.collapsed.includes(group.id)) { renderSiteLibrary(); return; }
      }
      try { await organizeSiteLibrary({ action: "collapse", groupId: group.id }); }
      catch (error) { showToast("无法更新分组", error.message, "error"); }
    });
    const grid = document.createElement("div");
    grid.className = "site-library-group-grid";
    grid.hidden = collapsed;
    const groupHeader = document.createElement("div");
    groupHeader.className = "site-library-group-header";
    const openGroup = document.createElement("button");
    openGroup.type = "button";
    openGroup.className = "site-library-open-group";
    openGroup.dataset.openSiteGroup = group.id;
    openGroup.dataset.siteLibraryFocus = `open-group:${group.id}`;
    const workspaceGroupCount = sitesForWorkspace().filter((site) => (library.assignments[site.id] || "ungrouped") === group.id).length;
    openGroup.disabled = openingSiteLibraryGroup || workspaceGroupCount === 0;
    const groupLabel = `${allWorkspaces ? `打开${workspaceName(activeWorkspaceId())}空间` : "打开本组"}（${workspaceGroupCount}）`;
    openGroup.append(createIconElement("arrow-right"), document.createTextNode(groupLabel));
    openGroup.setAttribute("aria-label", `${group.name}：${groupLabel}`);
    openGroup.title = `打开${workspaceName(activeWorkspaceId())}空间内本组全部 ${workspaceGroupCount} 个站点，不受搜索筛选影响；复用已打开网页，其余切换时加载。外部站点需单独打开。`;
    openGroup.addEventListener("click", () => void openSiteLibraryGroup(group.id));
    groupHeader.append(heading, openGroup);
    section.append(groupHeader, grid);
    dom.siteLibraryGrid.append(section);
    groupContainers.set(group.id, grid);
  }
  for (const site of matches) {
    const card = document.createElement("article");
    card.className = "site-library-card";
    card.dataset.librarySiteId = site.id;
    card.style.setProperty("--site-color", site.color || colorFromString(site.url));

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.className = "site-card-open";
    openButton.dataset.siteLibraryFocus = `open:${site.id}`;
    openButton.title = site.openMode === "external"
      ? `在系统浏览器中打开 ${site.name}`
      : `在栖页中打开 ${site.name}`;

    const logo = document.createElement("span");
    logo.className = "site-library-logo";
    logo.style.setProperty("--site-color", site.color || colorFromString(site.url));
    logo.textContent = site.shortName || shortName(site.name);

    const copy = document.createElement("span");
    copy.className = "site-library-copy";
    const nameRow = document.createElement("span");
    nameRow.className = "site-library-name-row";
    const name = document.createElement("strong");
    name.textContent = site.name;
    const source = document.createElement("span");
    source.className = "site-source-badge";
    source.textContent = workspaceName(siteWorkspaceId(site));
    source.title = site.source === "built-in" ? "内置站点" : "自定义站点";
    const openMode = document.createElement("span");
    openMode.className = "site-open-mode-badge";
    openMode.textContent = site.openMode === "external" ? "外部" : "内置";
    nameRow.append(name, source, openMode);
    const host = document.createElement("small");
    host.className = "site-library-host";
    host.textContent = hostFromUrl(site.url);
    const description = document.createElement("small");
    description.className = "site-library-description";
    description.textContent = site.description || "暂无简介";
    copy.append(nameRow, host, description);
    openButton.append(logo, copy, createIconElement("arrow-right", "site-library-open-icon"));
    openButton.addEventListener("click", () => void openSite(site));
    bindSiteContextMenu(card, site);

    const footer = document.createElement("footer");
    footer.className = "site-card-footer";
    const lastOpened = document.createElement("span");
    lastOpened.className = "site-last-opened";
    lastOpened.append(
      createIconElement("clock"),
      document.createTextNode(formatSiteLastOpened(site.lastOpenedAt)),
    );
    const actions = document.createElement("div");
    actions.className = "site-card-actions";

    const dragHandle = document.createElement("button");
    dragHandle.type = "button";
    dragHandle.className = "site-card-action site-drag-handle";
    dragHandle.draggable = true;
    dragHandle.dataset.siteDragHandle = site.id;
    dragHandle.dataset.siteLibraryFocus = `drag:${site.id}`;
    dragHandle.title = "拖动排序或移入分组；也可使用更多菜单的上移、下移";
    dragHandle.setAttribute("aria-label", `拖动 ${site.name} 排序或移入分组`);
    dragHandle.textContent = "⠿";
    actions.append(dragHandle);

    const edit = createSiteAction("edit", "编辑站点", async () => {
      openEditSiteModal(site);
    });
    edit.dataset.siteLibraryFocus = `edit:${site.id}`;
    actions.appendChild(edit);
    const more = createSiteAction("more", "更多操作：置顶、排序、删除", async () => {
      const rect = more.getBoundingClientRect();
      openSiteContextMenu(site, { clientX: rect.left, clientY: rect.bottom, element: more });
    });
    more.dataset.siteLibraryFocus = `more:${site.id}`;
    actions.append(more);

    const move = document.createElement("select");
    move.className = "site-library-move";
    move.dataset.siteLibraryFocus = `move:${site.id}`;
    move.setAttribute("aria-label", `移动 ${site.name} 到分组`);
    for (const group of [{ id: "", name: "未分组" }, ...library.groups]) {
      const option = document.createElement("option");
      option.value = group.id;
      option.textContent = group.name;
      move.append(option);
    }
    move.value = library.assignments[site.id] || "";
    move.addEventListener("change", async () => {
      const focusAction = window.QiyeSiteLibraryInteractions?.beginFocusAction(root, move);
      move.disabled = true;
      try { await organizeSiteLibrary({ action: "assign", siteId: site.id, groupId: move.value }, { focusAction }); }
      catch (error) {
        move.value = library.assignments[site.id] || ""; move.disabled = false;
        if (focusAction?.current()) window.QiyeSiteLibraryInteractions?.restoreFocus(root, focusAction.saved);
        showToast("无法移动站点", error.message, "error");
      }
      finally { focusAction?.finish(); }
    });
    lastOpened.title = `上次打开：${formatSiteLastOpened(site.lastOpenedAt)}`;
    footer.append(move, lastOpened, actions);
    card.append(openButton);
    const sessionStatus = siteLibrarySessions()?.mount(site);
    if (sessionStatus) card.append(sessionStatus);
    card.append(footer);
    groupContainers.get(library.assignments[site.id] || "ungrouped").appendChild(card);
  }
  if (chromePlan) window.QiyeChromeBookmarkSites.renderGrid(dom.siteLibraryGrid, chromePlan);
  siteLibrarySelectionController?.refresh();
  restoreFocus();
}

function updateBookmarkSummary() {
  const count = appState.bookmarks.length;
  const importedAt = appState.importMeta?.importedAt;
  const importedDate = importedAt ? new Date(importedAt) : null;
  const hasImport = Boolean(appState.importMeta);
  const status = chromeBookmarkReadState === "reading"
    ? "正在更新"
    : chromeBookmarkReadState === "error"
      ? "更新失败"
      : hasImport
        ? "已读取"
        : "未配置";
  dom.chromeBookmarkStatus.textContent = status;
  dom.chromeBookmarkStatus.className = "status-pill";
  if (status === "已读取") dom.chromeBookmarkStatus.classList.add("status-pill--safe");
  if (status === "正在更新") dom.chromeBookmarkStatus.classList.add("status-pill--preview");
  if (status === "更新失败") dom.chromeBookmarkStatus.classList.add("status-pill--error");
  dom.chromeBookmarkProfile.textContent = appState.importMeta?.profileName || "尚未选择";
  dom.chromeBookmarkCount.textContent = `${count} 个书签`;
  dom.chromeBookmarkUpdatedAt.textContent = importedDate && !Number.isNaN(importedDate.valueOf())
    ? importedDate.toLocaleString("zh-CN", { hour12: false })
    : "尚未读取";
  dom.chromeBookmarkError.textContent = chromeBookmarkReadError;
  dom.chromeBookmarkError.classList.toggle("is-hidden", !chromeBookmarkReadError);
  dom.clearImportedBookmarks.disabled = !count && !hasImport;
  if (appState.importMeta) {
    dom.bookmarkFeatureCopy.textContent = `已从 ${appState.importMeta.profileName} 导入 ${count} 个书签；可随时重新读取更新。`;
  } else {
    dom.bookmarkFeatureCopy.textContent =
      "从本机 Chrome 配置读取书签，不触碰密码、历史记录或 Cookie。";
  }
}

function updateFolderOptions() {
  const previous = dom.bookmarkFolder.value;
  const folders = Array.from(
    new Set(appState.bookmarks.map((bookmark) => bookmark.folder).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b, "zh-CN"));
  dom.bookmarkFolder.replaceChildren();
  const all = document.createElement("option");
  all.value = "";
  all.textContent = "全部文件夹";
  dom.bookmarkFolder.appendChild(all);
  for (const folder of folders) {
    const option = document.createElement("option");
    option.value = folder;
    option.textContent = folder;
    dom.bookmarkFolder.appendChild(option);
  }
  if (folders.includes(previous)) dom.bookmarkFolder.value = previous;
}

function matchingBookmarks() {
  const query = dom.bookmarkSearch.value.trim().toLocaleLowerCase("zh-CN");
  const folder = dom.bookmarkFolder.value;
  return appState.bookmarks.filter((bookmark) => {
    if (folder && bookmark.folder !== folder) return false;
    if (!query) return true;
    const haystack = `${bookmark.name} ${bookmark.url} ${bookmark.folder}`.toLocaleLowerCase(
      "zh-CN",
    );
    return haystack.includes(query);
  });
}

function createBookmarkEmptyState(hasAnyBookmarks) {
  const wrapper = document.createElement("div");
  wrapper.className = "empty-state";
  wrapper.appendChild(createIconElement(hasAnyBookmarks ? "search" : "bookmark", "empty-state-icon"));
  const title = document.createElement("h3");
  title.textContent = hasAnyBookmarks ? "没有匹配的书签" : "还没有导入 Chrome 书签";
  const copy = document.createElement("p");
  copy.textContent = hasAnyBookmarks
    ? "换一个关键词或文件夹试试。"
    : "选择一个本机 Chrome 配置，栖页会以只读方式复制书签到本地。";
  wrapper.append(title, copy);
  if (!hasAnyBookmarks) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "primary-button";
    button.append(createIconElement("download"), document.createTextNode("导入 Chrome 书签"));
    button.addEventListener("click", () => void openImportModal());
    wrapper.appendChild(button);
  }
  return wrapper;
}

function renderBookmarks() {
  const matches = matchingBookmarks();
  dom.bookmarkTotal.textContent = `${matches.length} 个书签`;
  dom.bookmarkList.replaceChildren();
  if (!matches.length) {
    dom.bookmarkList.appendChild(createBookmarkEmptyState(appState.bookmarks.length > 0));
    dom.loadMoreBookmarks.classList.add("is-hidden");
    return;
  }

  for (const bookmark of matches.slice(0, bookmarkRenderLimit)) {
    const row = document.createElement("article");
    row.className = "bookmark-row";
    row.tabIndex = 0;
    row.title = `在栖页中打开 ${bookmark.url}`;

    const host = hostFromUrl(bookmark.url);
    const color = colorFromString(host);
    const logo = document.createElement("span");
    logo.className = "bookmark-logo";
    logo.style.setProperty("--site-color", color);
    logo.textContent = shortName(host);

    const main = document.createElement("div");
    main.className = "bookmark-main";
    const name = document.createElement("strong");
    name.textContent = bookmark.name || host;
    const url = document.createElement("small");
    url.textContent = bookmark.url;
    main.append(name, url);

    const folder = document.createElement("div");
    folder.className = "bookmark-folder";
    folder.textContent = bookmark.folder;

    const actions = document.createElement("div");
    actions.className = "bookmark-actions";
    const pinButton = document.createElement("button");
    pinButton.type = "button";
    pinButton.className = "bookmark-action";
    pinButton.title = `添加到${workspaceName(activeWorkspaceId())}空间`;
    pinButton.appendChild(createIconElement("plus"));
    pinButton.addEventListener("click", async (event) => {
      event.stopPropagation();
      try {
        const result = await window.siteNest.addSite({
          name: bookmark.name || host,
          url: bookmark.url,
          color,
          workspaceId: activeWorkspaceId(),
          siteKind: defaultSiteKind(),
          openMode: "internal",
          pinned: true,
          assistantIds: [],
        });
        appState = result.state;
        renderAll();
        showToast(
          result.existed ? `已在${workspaceName(activeWorkspaceId())}空间中` : `已添加到${workspaceName(activeWorkspaceId())}空间`,
          bookmark.name || host,
        );
      } catch (error) {
        showToast("无法固定网站", error?.message || "请稍后重试", "error");
      }
    });

    const externalButton = document.createElement("button");
    externalButton.type = "button";
    externalButton.className = "bookmark-action";
    externalButton.title = "在默认浏览器打开";
    externalButton.appendChild(createIconElement("external"));
    externalButton.addEventListener("click", (event) => {
      event.stopPropagation();
      void window.siteNest.openExternal(bookmark.url);
    });

    actions.append(pinButton, externalButton);
    const openBookmark = () =>
      void showSite({
        id: `bookmark:${bookmark.id}`,
        name: bookmark.name || host,
        shortName: shortName(host),
        url: bookmark.url,
        color,
      });
    row.addEventListener("click", openBookmark);
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openBookmark();
      }
    });
    row.append(logo, main, folder, actions);
    dom.bookmarkList.appendChild(row);
  }

  dom.loadMoreBookmarks.classList.toggle(
    "is-hidden",
    bookmarkRenderLimit >= matches.length,
  );
}

function renderBackgroundColor() {
  const color = appState.uiSettings?.backgroundColor || "";
  const root = document.documentElement;
  const palette = window.backgroundPalette(color);
  if (palette.custom) {
    root.style.setProperty("--canvas", palette.canvas);
    root.style.setProperty("--sidebar", palette.sidebar);
    root.dataset.customBackground = "true";
  } else {
    root.style.removeProperty("--canvas");
    root.style.removeProperty("--sidebar");
    delete root.dataset.customBackground;
  }
  const card = settingsPanelCard("appearance");
  if (!card) return;
  const preset = card.querySelector("#backgroundPreset");
  preset.value = Array.from(preset.options).some((option) => option.value === color) ? color : "custom";
  card.querySelector("#backgroundColor").value = color || "#f3f2ee";
}

function bindBackgroundColor() {
  const card = settingsPanelCard("appearance");
  if (!card) return;
  const preset = card.querySelector("#backgroundPreset");
  const picker = card.querySelector("#backgroundColor");
  const reset = card.querySelector("#resetBackground");
  const status = card.querySelector("#backgroundColorStatus");
  const save = async (backgroundColor) => {
    [preset, picker, reset].forEach((control) => { control.disabled = true; });
    status.textContent = "正在保存…";
    try {
      const result = await window.siteNest.updateUiSettings({ backgroundColor });
      appState.uiSettings = result.uiSettings;
      renderBackgroundColor();
      status.textContent = "已保存，下次启动仍会生效。";
    } catch {
      renderBackgroundColor();
      status.textContent = "保存失败，请重试。";
    } finally {
      [preset, picker, reset].forEach((control) => { control.disabled = false; });
    }
  };
  preset.addEventListener("change", () => { if (preset.value === "custom") picker.focus(); else void save(preset.value); });
  picker.addEventListener("change", () => void save(picker.value));
  reset.addEventListener("click", () => void save(""));
}

function renderAll() {
  renderBackgroundColor();
  renderWorkspaceSwitcher();
  renderCurrentSessions();
  renderPopupPolicies();
  renderBrowserMemorySettings();
  renderTranslationSettings();
  renderPlan();
  renderWorkspaceTaskWidgets();
  renderTaskSettings();
  renderCompanionSettings();
  const siteCount = sitesForWorkspace().length;
  dom.sidebarSiteCount.textContent = siteCount > 99 ? "99+" : String(siteCount);
  renderSidebarTools();
  const introduction = document.getElementById("homeIntroduction");
  if (introduction) introduction.hidden = appState.sites.length > 0;
  renderQuickSites();
  renderWorkHome();
  renderResearchHome();
  renderSiteLibrary();
  updateBookmarkSummary();
  updateFolderOptions();
  renderCheckinAutomations(appState.automations);
  renderAssistants(assistantCache);
  renderExecutionLogs(executionLogCache);
  renderGoogleSync();
  renderGoogleSettingsStatus();
  renderSearchEngineControls();
  renderSearchHistory();
  renderBrowserEmptyRecent();
  renderCompanionShell();
  if (currentRoute === "home") setVisibleLocalPage("home");
  if (currentRoute === "settings") renderBookmarks();
}

function openModal(modal) {
  if (modal !== dom.habitCheckInModal) ++habitCheckInOpenRequest;
  window.siteNest?.hideBrowser();
  modal.classList.add("is-open");
  window.QiyeModals?.opened(modal);
}

function closeModal(modal, resume = true) {
  if (modal === dom.userScriptReviewModal && userScriptReviewConfirmBusy) return;
  if (modal === dom.habitCheckInModal && modal.classList.contains("is-open")) ++habitCheckInOpenRequest;
  const draft = window.QiyeFormDrafts?.session(modal);
  if (draft?.dirty()) void draft.flush().catch(() => showToast("草稿未能保存", "请重新打开表单核对输入", "error"));
  if (modal === dom.userScriptInstallModal) invalidateUserScriptInstallRequest();
  modal.classList.remove("is-open");
  window.QiyeModals?.closed(modal);
  if (resume) void resumeBrowserAfterModal();
}

function closeAllModals(resume = true) {
  document.querySelectorAll(".modal-backdrop.is-open").forEach((modal) => closeModal(modal, false));
  if (resume) void resumeBrowserAfterModal();
}

function updateSiteWorkspaceOptions(selectedWorkspaceId) {
  dom.siteWorkspaceInput.replaceChildren();
  for (const workspace of workspaces()) {
    const option = document.createElement("option");
    option.value = workspace.id;
    option.textContent = workspace.name;
    dom.siteWorkspaceInput.appendChild(option);
  }
  dom.siteWorkspaceInput.value = workspaces().some((workspace) => workspace.id === selectedWorkspaceId)
    ? selectedWorkspaceId
    : "personal";
}

function renderSiteAssistantOptions(selectedIds = []) {
  const selected = new Set(Array.isArray(selectedIds) ? selectedIds.map(String) : []);
  dom.siteAssistantOptions.replaceChildren();
  if (!assistantCache.length) {
    const empty = document.createElement("span");
    empty.className = "site-assistant-empty";
    empty.textContent = typeof window.siteNest?.getAssistants === "function"
      ? "当前没有可绑定的站点助手"
      : "站点助手接口尚未配置";
    dom.siteAssistantOptions.appendChild(empty);
    return;
  }
  for (const assistant of assistantCache) {
    const id = String(assistant.id || "");
    if (!id) continue;
    const label = document.createElement("label");
    label.className = "site-assistant-option";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "assistantIds";
    input.value = id;
    input.checked = selected.has(id);
    const check = document.createElement("span");
    check.appendChild(createIconElement("check"));
    const copy = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = assistant.name || id;
    const source = document.createElement("small");
    source.textContent = assistant.source === "built-in" ? "内置助手" : assistant.source || "本地助手";
    copy.append(name, source);
    label.append(input, check, copy);
    dom.siteAssistantOptions.appendChild(label);
  }
}

function openAddSiteModal(options = {}) {
  if (dom.addSiteModal.getAttribute("aria-busy") === "true") return;
  const preset = options && !options.currentTarget ? options : {};
  editingSiteId = null;
  dom.addSiteForm.reset();
  document.querySelector('input[name="color"][value="#5b7cfa"]').checked = true;
  const workspaceId = String(preset.workspaceId || activeWorkspaceId());
  updateSiteWorkspaceOptions(workspaceId);
  dom.siteKindInput.value = preset.siteKind || defaultSiteKind(workspaceId);
  dom.siteOpenModeInput.value = preset.openMode === "external" ? "external" : "internal";
  dom.sitePinnedInput.checked = preset.pinned !== false;
  document.getElementById("siteNameInput").value = preset.name || "";
  document.getElementById("siteUrlInput").value = preset.url || "";
  dom.siteDescriptionInput.value = preset.description || "";
  renderContentTagPicker("site", preset.tagIds || []);
  renderSiteAssistantOptions(preset.assistantIds || []);
  dom.siteModalKicker.textContent = "NEW WEBSITE";
  dom.addSiteTitle.textContent = workspaceId === "work" ? "添加工作站点" : "添加一个常用网站";
  dom.siteFormSubmitText.textContent = "添加并打开";
  document.getElementById("siteSaveOnlyButton").hidden = false;
  document.getElementById("siteAdvancedSettings").open = false;
  document.getElementById("siteFormError").textContent = "";
  dom.siteFormSubmitButton.replaceChildren(
    createIconElement("plus"),
    dom.siteFormSubmitText,
  );
  openModal(dom.addSiteModal);
  beginSiteFormDraft(workspaceId, "");
}

function openEditSiteModal(site) {
  if (!site || dom.addSiteModal.getAttribute("aria-busy") === "true") return;
  editingSiteId = site.id;
  dom.addSiteForm.reset();
  updateSiteWorkspaceOptions(siteWorkspaceId(site));
  document.getElementById("siteNameInput").value = site.name || "";
  document.getElementById("siteUrlInput").value = site.url || "";
  dom.siteDescriptionInput.value = site.description || "";
  renderContentTagPicker("site", site.tagIds || []);
  dom.siteKindInput.value = site.siteKind === "workApp" ? "workApp" : "normal";
  dom.siteOpenModeInput.value = site.openMode === "external" ? "external" : "internal";
  dom.sitePinnedInput.checked = isSitePinned(site);
  renderSiteAssistantOptions(site.assistantIds || []);
  const colorInput = document.querySelector(`input[name="color"][value="${site.color}"]`);
  (colorInput || document.querySelector('input[name="color"][value="#5b7cfa"]')).checked = true;
  dom.siteModalKicker.textContent = "EDIT WEBSITE";
  dom.addSiteTitle.textContent = "编辑站点";
  dom.siteFormSubmitText.textContent = "保存更改";
  document.getElementById("siteSaveOnlyButton").hidden = true;
  document.getElementById("siteAdvancedSettings").open = false;
  document.getElementById("siteFormError").textContent = "";
  dom.siteFormSubmitButton.replaceChildren(
    createIconElement("check"),
    dom.siteFormSubmitText,
  );
  openModal(dom.addSiteModal);
  beginSiteFormDraft(siteWorkspaceId(site), site.id);
}

function siteFormValues() {
  return { name: document.getElementById("siteNameInput").value, url: document.getElementById("siteUrlInput").value,
    workspaceId: dom.siteWorkspaceInput.value, siteKind: dom.siteKindInput.value, openMode: dom.siteOpenModeInput.value,
    pinned: dom.sitePinnedInput.checked, description: dom.siteDescriptionInput.value,
    color: dom.addSiteForm.querySelector('[name="color"]:checked')?.value || "#5b7cfa",
    assistantIds: [...dom.addSiteForm.querySelectorAll('[name="assistantIds"]:checked')].map(e => e.value),
    tagIds: tagIdsForPicker("site") };
}

function siteFormActions() {
  return window.QiyeFormActions.bind(dom.addSiteForm, {
    actions: dom.addSiteForm.querySelector(".modal-actions"),
    saveButton: dom.siteFormSubmitButton, labelTarget: dom.siteFormSubmitText,
    saveLabel: () => editingSiteId ? "保存更改" : "添加并打开",
    cancelButton: dom.addSiteForm.querySelector("[data-close-modal]"),
    dirtyMessage: "有未提交的修改",
    read: siteFormValues,
  });
}

let siteFormRetryOnlySave = false;

async function finishSavedFormDraft(modal, label, onCleanup) {
  const draft = window.QiyeFormDrafts?.session(modal);
  if (!draft) return true;
  try { await draft.discard(); return true; }
  catch {
    // The record has already been written. Keep its current values as the local
    // baseline, so closing the dialog never rewrites the stale draft or offers
    // another record submission as a remedy for draft cleanup.
    clearTimeout(draft.timer);
    draft.base = draft.adapter.read();
    draft.conflict = false;
    draft.message(`${label}已保存，旧草稿暂未清理。无需再次提交。`);
    showToast(`${label}已保存，草稿未清理`, "已保存内容可正常使用。可单独重试清理这份旧草稿，无需再次保存。", "error", {
      key: `saved-form-draft:${modal.id}`,
      actionLabel: "重试清理草稿",
      actionCallback: async () => {
        if (window.QiyeFormDrafts?.session(modal) !== draft || draft.dirty() || modal.getAttribute("aria-busy") === "true") {
          throw new Error("表单已重新打开或有新的修改，请在表单中核对草稿提示");
        }
        const wasInert = modal.inert;
        modal.inert = true;
        modal.setAttribute("aria-busy", "true");
        try {
          await draft.discard();
          window.QiyeFormActions?.get(modal.querySelector("form"))?.saved("已保存");
          onCleanup?.();
        } finally {
          modal.inert = wasInert;
          modal.removeAttribute("aria-busy");
        }
      },
    });
    return false;
  }
}

function beginSiteFormDraft(workspaceId, id) {
  const actions = siteFormActions();
  siteFormRetryOnlySave = false;
  actions.resetBaseline();
  const read = () => ({ name: document.getElementById("siteNameInput").value, url: document.getElementById("siteUrlInput").value,
    workspaceId: dom.siteWorkspaceInput.value, siteKind: dom.siteKindInput.value, openMode: dom.siteOpenModeInput.value,
    pinned: dom.sitePinnedInput.checked, description: dom.siteDescriptionInput.value,
    color: dom.addSiteForm.querySelector('[name="color"]:checked')?.value || "#5b7cfa",
    assistantIds: [...dom.addSiteForm.querySelectorAll('[name="assistantIds"]:checked')].map(e => e.value),
    tagIds: tagIdsForPicker("site"), expanded: document.getElementById("siteAdvancedSettings").open });
  window.QiyeFormDrafts?.begin(dom.addSiteModal, { kind: "site", workspaceId, id }, { read, apply(value) {
    document.getElementById("siteNameInput").value = value.name || ""; document.getElementById("siteUrlInput").value = value.url || "";
    updateSiteWorkspaceOptions(value.workspaceId); dom.siteKindInput.value = value.siteKind; dom.siteOpenModeInput.value = value.openMode;
    dom.sitePinnedInput.checked = value.pinned; dom.siteDescriptionInput.value = value.description || "";
    const color = [...dom.addSiteForm.querySelectorAll('[name="color"]')].find(e => e.value === value.color); if(color)color.checked=true;
    renderSiteAssistantOptions(value.assistantIds); renderContentTagPicker("site",value.tagIds);
    document.getElementById("siteAdvancedSettings").open = value.expanded === true;
    actions.refresh();
  } });
}

function renderChromeProfiles(profiles) {
  dom.chromeProfileList.replaceChildren();
  selectedChromeProfile = "";
  selectedChromeProfileBookmarkCount = 0;
  dom.confirmImportButton.disabled = true;
  if (!profiles.length) {
    const empty = document.createElement("div");
    empty.className = "profile-empty";
    empty.textContent = "未找到可读取的 Chrome 书签配置。请先确认本机已安装并使用过 Chrome。";
    dom.chromeProfileList.appendChild(empty);
    return;
  }

  let preferredOption = null;
  for (const profile of profiles) {
    const localCount = Math.max(0, Number(profile.localBookmarkCount) || 0);
    const accountCount = Math.max(0, Number(profile.accountBookmarkCount) || 0);
    const bookmarkCount = Math.max(
      0,
      Number(profile.bookmarkCount) || localCount + accountCount,
    );
    const encryptedOnly = Boolean(profile.encryptedOnly);
    const label = document.createElement("label");
    label.className = "profile-option";
    label.classList.toggle("is-empty", bookmarkCount === 0 || encryptedOnly);
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "chromeProfile";
    input.value = profile.id;

    const avatar = document.createElement("span");
    avatar.className = "profile-avatar";
    avatar.textContent = shortName(profile.name);

    const copy = document.createElement("span");
    copy.className = "profile-copy";
    const name = document.createElement("strong");
    name.textContent = profile.name;
    const folder = document.createElement("small");
    const hasSourceBreakdown = "localBookmarkCount" in profile || "accountBookmarkCount" in profile;
    folder.textContent = hasSourceBreakdown
      ? `Chrome 配置：${profile.id} · 本机 ${localCount} · Google 账号 ${accountCount}`
      : `Chrome 配置：${profile.id}`;
    copy.append(name, folder);

    const count = document.createElement("span");
    count.className = "profile-count";
    count.textContent = encryptedOnly
      ? "账号书签已加密"
      : bookmarkCount
        ? `${bookmarkCount} 个书签`
        : "无可导入书签";
    const radio = document.createElement("span");
    radio.className = "profile-radio";
    label.append(input, avatar, copy, count, radio);
    label.addEventListener("click", () => {
      dom.chromeProfileList.querySelectorAll(".profile-option").forEach((option) =>
        option.classList.remove("is-selected"),
      );
      label.classList.add("is-selected");
      input.checked = true;
      selectedChromeProfile = profile.id;
      selectedChromeProfileBookmarkCount = encryptedOnly ? 0 : bookmarkCount;
      dom.confirmImportButton.disabled = selectedChromeProfileBookmarkCount === 0;
      if (encryptedOnly) {
        dom.importProfileHint.innerHTML = "<strong>此配置的账号书签已加密。</strong>栖页无法直接读取，建议在 Chrome 书签管理器中导出 HTML。";
      } else if (bookmarkCount === 0) {
        dom.importProfileHint.innerHTML = "<strong>此配置没有可导入书签。</strong>请确认选中了正确配置，并让 Chrome 先把 Google 账号书签同步到本机。";
      } else {
        const detail = hasSourceBreakdown
          ? `其中本机书签 ${localCount} 个，Google 账号书签 ${accountCount} 个。`
          : "";
        dom.importProfileHint.innerHTML = `<strong>准备导入 ${bookmarkCount} 个书签。</strong>${detail}原始数据不会被修改。`;
      }
    });
    dom.chromeProfileList.appendChild(label);
    if (!preferredOption && bookmarkCount > 0 && !encryptedOnly) {
      preferredOption = label;
    }
  }

  (preferredOption || (profiles.length === 1 ? dom.chromeProfileList.firstElementChild : null))?.click();
}

async function openImportModal() {
  openModal(dom.importModal);
  dom.chromeProfileList.innerHTML =
    '<div class="profile-loading"><div class="placeholder-spinner"></div>正在查找本机 Chrome 配置…</div>';
  dom.confirmImportButton.disabled = true;
  selectedChromeProfile = "";
  selectedChromeProfileBookmarkCount = 0;
  dom.importProfileHint.innerHTML = "<strong>导入方向：</strong>本机 Chrome → 栖页。原始书签与 Google 云端书签都不会被修改。";
  try {
    renderChromeProfiles(await window.siteNest.getChromeProfiles());
  } catch (error) {
    renderChromeProfiles([]);
    chromeBookmarkReadState = "error";
    chromeBookmarkReadError = error?.message || "无法读取本机 Chrome 配置";
    updateBookmarkSummary();
    showToast("无法读取 Chrome 配置", error?.message || "请确认 Chrome 数据目录可访问", "error");
  }
}

async function loadSystemInfo() {
  try {
    const info = await window.siteNest?.getSystemInfo();
    if (dom.brandVersion && info?.version) {
      dom.brandVersion.textContent = `${info.version}${info.development ? " DEV" : ""}`;
      dom.brandVersion.title = info.prodLocal ? "本地生产配置" : info.development ? "开发运行" : "正式构建";
    }
    if (info?.dataFile) {
      dom.dataPathDisplay.textContent = info.dataFile;
      dom.dataPathDisplay.title = info.dataFile;
    }
  } catch {
    dom.dataPathDisplay.textContent = "无法读取数据目录";
  }
}

function userScriptSourceLabel(sourceType) {
  return { builtIn: "内置", localFile: "本地文件", pasted: "粘贴", remoteUrl: "远程 URL", createdInApp: "栖页创建" }[sourceType] || "本地";
}

function userScriptRunAtLabel(runAt) {
  return { "document-start": "文档开始", "document-end": "文档完成", "document-idle": "页面空闲" }[runAt] || runAt;
}

function renderUserScriptExecutions() {
  if (!dom.userScriptExecutionList) return;
  dom.userScriptExecutionList.replaceChildren();
  const matches = userScriptDiagnostics ? userScriptDiagnostics.filter(userScriptState.executions || []) : userScriptState.executions || [];
  const values = matches.slice(0, userScriptLogLimit);
  if (!values.length) {
    const empty = document.createElement("div");
    empty.className = "automation-empty-state";
    empty.innerHTML = '<strong>没有符合条件的执行记录</strong><small>可调整脚本、状态和网站筛选；仅记录域名、状态、耗时和脱敏摘要。</small>';
    dom.userScriptExecutionList.appendChild(empty);
    return;
  }
  for (const execution of values) {
    const script = userScriptState.scripts.find((item) => item.id === execution.scriptId);
    const row = document.createElement("article");
    row.className = "userscript-execution-row";
    row.dataset.status = execution.status;
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = script?.name || execution.scriptId;
    const detail = document.createElement("small");
    detail.textContent = `${formatAutomationTime(execution.startedAt)} · ${execution.hostname || "unknown"} · ${execution.durationMs || 0} ms · ${execution.sanitizedMessage || execution.status}`;
    copy.append(title, detail);
    const status = document.createElement("span");
    status.className = `status-pill${execution.status === "success" ? " status-pill--ready" : execution.status === "failure" || execution.status === "timeout" ? " status-pill--error" : ""}`;
    status.textContent = window.QiyeUserScriptDiagnostics?.labels[execution.status] || execution.status;
    row.append(copy, status);
    dom.userScriptExecutionList.appendChild(row);
  }
  if (matches.length > values.length) {
    const more = document.createElement("button"); more.type = "button"; more.className = "secondary-button compact-button userscript-log-more"; more.textContent = `加载更多（还有 ${matches.length - values.length} 条）`;
    more.addEventListener("click", () => { userScriptLogLimit += 30; renderUserScriptExecutions(); });
    dom.userScriptExecutionList.append(more);
  }
}

function renderUserScripts() {
  if (!dom.userScriptList) return;
  userScriptLibrary?.update();
  const visibleScripts = userScriptLibrary ? userScriptLibrary.filter(userScriptState.scripts) : userScriptState.scripts.filter(script => !script.deletedAt);
  dom.userScriptList.replaceChildren();
  if (!visibleScripts.length) {
    const empty = document.createElement("div");
    empty.className = "automation-empty-state";
    empty.textContent = userScriptLibrary?.emptyMessage() || "尚未安装用户脚本";
    dom.userScriptList.appendChild(empty);
    renderUserScriptExecutions();
    return;
  }
  for (const script of visibleScripts) {
    const card = document.createElement("article");
    card.className = "userscript-card";
    card.dataset.scriptId = script.id;
    card.dataset.enabled = String(script.enabled);
    card.dataset.deleted = String(Boolean(script.deletedAt));
    const top = document.createElement("div");
    top.className = "userscript-card-main";
    const icon = createIconElement("code", "userscript-icon");
    const copy = document.createElement("div");
    const heading = document.createElement("div");
    heading.className = "userscript-card-title";
    const name = document.createElement("h3");
    name.textContent = script.name;
    const version = document.createElement("span");
    version.className = "status-pill";
    version.textContent = `v${script.version}`;
    const source = document.createElement("span");
    source.className = "status-pill";
    source.textContent = userScriptSourceLabel(script.sourceType);
    heading.append(name, version, source);
    const description = document.createElement("p");
    description.textContent = script.description || "没有脚本说明";
    const meta = document.createElement("div");
    meta.className = "userscript-meta";
    const domains = [...(script.matches || []), ...(script.includes || [])];
    [
      userScriptRunAtLabel(script.runAt),
      domains.length ? domains.slice(0, 2).join("、") : "无匹配网址",
      script.grants?.length ? `${script.grants.length} 项权限` : "无宿主权限",
      script.connects?.length ? `${script.connects.length} 个跨域范围` : "不访问跨域网络",
      script.lastRunAt ? `最近运行 ${formatAutomationTime(script.lastRunAt)}` : "尚未运行",
      script.runtimeStats?.runCount ? `${script.runtimeStats.runCount} 次运行 · ${script.runtimeStats.failureCount || 0} 次失败` : "无运行指标",
    ].forEach((value) => { const span = document.createElement("span"); span.textContent = value; meta.appendChild(span); });
    if (script.disabledReason) {
      const disabledReason = document.createElement("p");
      disabledReason.className = "userscript-disabled-reason";
      disabledReason.textContent = script.disabledReason;
      copy.append(heading, description, meta, disabledReason);
    } else {
      copy.append(heading, description, meta);
    }
    const toggle = document.createElement("label");
    toggle.className = "toggle-control userscript-toggle";
    const input = document.createElement("input");
    input.type = "checkbox";
    const currentHost = hostFromUrl(browserSnapshot.url || "").toLowerCase();
    const isBuiltIn = script.sourceType === "builtIn";
    input.checked = isBuiltIn
      ? Boolean(currentHost && script.approvedSites?.includes(currentHost))
      : script.enabled === true;
    input.disabled = Boolean(script.deletedAt);
    const track = document.createElement("span");
    track.className = "toggle-track";
    track.appendChild(document.createElement("span"));
    toggle.append(input, track, document.createTextNode(script.deletedAt ? "回收站" : isBuiltIn ? "当前网站" : script.enabled ? "已启用" : "已停用"));
    input.addEventListener("change", async () => {
      const nextEnabled = input.checked;
      if (nextEnabled) {
        const permissionSummary = [...(script.grants || []), ...(script.connects || []).map((item) => `connect:${item}`)];
        const approved = window.confirm(isBuiltIn
          ? `在当前网站 ${currentHost || "（未打开网页）"} 启用“${script.name}”？\n\n仅保存当前域名授权；登录、支付、密码和 OAuth 回调页面仍会被阻止。`
          : `启用“${script.name}”？\n\n网址：${domains.join("、") || "无自动匹配"}\n权限：${permissionSummary.join("、") || "无"}\n\n登录、支付、密码和 OAuth 回调页面仍会被阻止。`);
        if (!approved) { input.checked = false; return; }
      }
      input.disabled = true;
      try {
        const snapshot = isBuiltIn
          ? await window.siteNest.setUserScriptSiteApproved(script.id, nextEnabled)
          : await window.siteNest.setUserScriptEnabled(script.id, nextEnabled);
        applyUserScriptSnapshot(snapshot);
        showToast(
          nextEnabled ? "脚本已启用" : "脚本已停用",
          isBuiltIn ? `${snapshot.hostname || currentHost} · 刷新页面后生效` : nextEnabled ? "刷新匹配页面后运行" : snapshot.cleanupFailed ? "脚本已停用，页面资源清理未确认；请保存工作后刷新" : "已停止可管理的脚本资源；原有网页修改可能需要刷新才能恢复",
        );
      } catch (error) {
        input.checked = !nextEnabled;
        showToast("无法更新脚本", error?.message || "请稍后重试", "error");
      } finally { input.disabled = false; }
    });
    top.append(icon, copy, toggle);
    const actions = document.createElement("div");
    actions.className = "userscript-card-actions";
    if (!script.deletedAt) {
      const settings = document.createElement("button"); settings.type = "button"; settings.className = "secondary-button compact-button";
      settings.textContent = "网站与空间"; settings.dataset.scriptSettings = script.id;
      settings.addEventListener("click", () => void userScriptSettings?.open(script.id)); actions.append(settings);
    }
    if (!script.deletedAt && script.sourceType !== "builtIn") {
      const edit = document.createElement("button"); edit.type = "button"; edit.className = "secondary-button compact-button";
      edit.textContent = "编辑脚本"; edit.dataset.editUserScript = script.id;
      edit.addEventListener("click", () => void userScriptEditor?.open(script.id)); actions.append(edit);
    }
    if (script.deletedAt) {
      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "secondary-button compact-button";
      restore.textContent = "恢复脚本";
      restore.dataset.restoreUserScript = script.id;
      restore.addEventListener("click", () => void restoreInstalledUserScript(script));
      actions.appendChild(restore);
    }
    if (script.sourceType === "builtIn") {
      const temporary = document.createElement("button");
      temporary.type = "button";
      temporary.className = "secondary-button compact-button";
      temporary.textContent = "当前页面临时运行";
      temporary.addEventListener("click", () => void runRestoreCopyScript());
      actions.appendChild(temporary);
      if (script.approvedSites?.length) {
        const sites = document.createElement("span");
        sites.className = "userscript-site-approvals";
        sites.textContent = `已允许：${script.approvedSites.join("、")}`;
        actions.appendChild(sites);
      }
    }
    const currentUrl = browserSnapshot.url || "";
    const currentLoginPage = /^https?:\/\//i.test(currentUrl) && /(?:login|logon|sign[-_]?in|signin|authorize|authorization|accounts\.)/i.test(currentUrl);
    if (!script.deletedAt && script.sourceType !== "builtIn" && currentHost && currentLoginPage) {
      const sensitiveApproved = script.sensitiveApprovedSites?.includes(currentHost) === true;
      const sensitiveButton = document.createElement("button");
      sensitiveButton.type = "button";
      sensitiveButton.className = "secondary-button compact-button";
      sensitiveButton.textContent = sensitiveApproved ? "撤销登录页授权" : "登录页高级授权";
      sensitiveButton.addEventListener("click", async () => {
        sensitiveButton.disabled = true;
        try {
          const snapshot = await window.siteNest.setUserScriptSensitiveSiteApproved(script.id, !sensitiveApproved);
          applyUserScriptSnapshot(snapshot);
          showToast(sensitiveApproved ? "已撤销登录页授权" : "已授予登录页权限", `${currentHost} · OAuth/SAML 回调、支付和密码页面仍禁止`);
        } catch (error) {
          showToast("登录页授权未更改", error?.message || "请重新确认", "error");
        } finally {
          sensitiveButton.disabled = false;
        }
      });
      actions.appendChild(sensitiveButton);
    }
    if (!script.deletedAt && (script.updateUrl || script.downloadUrl || (script.sourceType === "remoteUrl" && script.sourceUrl))) {
      const update = document.createElement("button");
      update.type = "button";
      update.className = "secondary-button compact-button";
      update.textContent = "检查更新";
      update.addEventListener("click", () => void reviewUserScriptUpdate(script, update));
      actions.appendChild(update);
    }
    const localhostHosts = (script.connects || [])
      .map((value) => String(value).toLowerCase().replace(/^\[|\]$/g, ""))
      .filter((value) => ["localhost", "127.0.0.1", "::1"].includes(value));
    for (const hostname of localhostHosts) {
      const approved = script.localhostApprovedHosts?.includes(hostname) === true;
      const localButton = document.createElement("button");
      localButton.type = "button";
      localButton.className = "secondary-button compact-button";
      localButton.textContent = approved ? `撤销 ${hostname}` : `允许 ${hostname}`;
      localButton.disabled = Boolean(script.deletedAt);
      localButton.addEventListener("click", () => void setUserScriptLocalhostApproval(script, hostname, !approved));
      actions.appendChild(localButton);
    }
    const previousVersions = (userScriptState.versions || [])
      .filter((item) => item.scriptId === script.id && item.sourceHash !== script.sourceHash)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    if (!script.deletedAt && previousVersions[0]) {
      const rollback = document.createElement("button");
      rollback.type = "button";
      rollback.className = "secondary-button compact-button";
      rollback.textContent = `回滚到 v${previousVersions[0].version}`;
      rollback.addEventListener("click", () => void rollbackInstalledUserScript(script, previousVersions[0]));
      actions.appendChild(rollback);
    }
    const tagButton = document.createElement("button");
    tagButton.type = "button";
    tagButton.className = "secondary-button compact-button";
    tagButton.append(createIconElement("tag"), document.createTextNode("内容标签"));
    tagButton.addEventListener("click", () => openContentObjectTagsModal("userScript", script, `${script.name} · `));
    actions.appendChild(tagButton);
    if (!script.deletedAt && script.sourceType !== "builtIn") {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-button text-button--danger";
      remove.textContent = "移到回收站";
      remove.addEventListener("click", () => void removeInstalledUserScript(script));
      actions.appendChild(remove);
    }
    const hash = document.createElement("code");
    hash.className = "userscript-hash";
    hash.textContent = `SHA-256 ${script.sourceHash.slice(0, 12)}… · 自动更新关闭`;
    actions.prepend(hash);
    card.append(top, actions);
    dom.userScriptList.appendChild(card);
  }
  renderUserScriptExecutions();
}

function applyUserScriptSnapshot(snapshot = {}) {
  userScriptState = {
    scripts: Array.isArray(snapshot.scripts) ? snapshot.scripts : userScriptState.scripts,
    executions: Array.isArray(snapshot.executions) ? snapshot.executions : userScriptState.executions,
    versions: Array.isArray(snapshot.versions) ? snapshot.versions : userScriptState.versions,
  };
  userScriptDiagnostics?.updateScripts();
  renderUserScripts();
  if (currentRoute === "automations" && currentAutomationTab === "scripts") userScriptDiagnostics?.refresh();
}

async function loadUserScripts() {
  if (typeof window.siteNest?.getUserScripts !== "function") return;
  try { applyUserScriptSnapshot(await window.siteNest.getUserScripts()); }
  catch (error) { showToast("无法读取网页脚本", error?.message || "请稍后重试", "error"); }
}

function openUserScriptInstall(type) {
  if (userScriptReviewConfirmBusy) return false;
  invalidateUserScriptInstallRequest();
  cancelUserScriptSourceRequest();
  dom.userScriptInstallForm.reset();
  dom.userScriptInstallType.value = type;
  dom.userScriptInstallTitle.textContent = type === "remoteUrl" ? "检查远程脚本" : type === "createdInApp" ? "新建网页脚本" : "检查粘贴脚本";
  dom.userScriptRemoteField.hidden = type !== "remoteUrl";
  dom.userScriptSourceField.hidden = type === "remoteUrl";
  if (type === "createdInApp") {
    dom.userScriptSourceCode.value = `// ==UserScript==
// @name         新建网页脚本
// @namespace    local.qiye.userscripts
// @version      0.1.0
// @description  在栖页中创建
// @match        https://example.com/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  // 在这里编写脚本。
})();
`;
  }
  openModal(dom.userScriptInstallModal);
}

function userScriptReviewActions() {
  const actions = dom.userScriptReviewModal.querySelector(".modal-actions");
  let retry = document.getElementById("retryUserScriptReview");
  if (!retry) {
    retry = document.createElement("button"); retry.id = "retryUserScriptReview"; retry.type = "button";
    retry.className = "secondary-button"; retry.textContent = "重新检查"; retry.hidden = true; retry.dataset.actionId = "userscript.recheck";
    retry.addEventListener("click", async () => {
      if (userScriptReviewConfirmBusy || !userScriptReviewNeedsCheck || !pendingUserScriptReviewRetry) return;
      const resume = pendingUserScriptReviewRetry;
      pendingUserScriptReview = null; pendingUserScriptReviewRetry = null; userScriptReviewNeedsCheck = false;
      closeModal(dom.userScriptReviewModal, false);
      try { await resume(); } catch (error) { showToast("重新检查未完成", error?.message || "请从原入口重新检查", "error"); }
    });
    actions.insertBefore(retry, dom.confirmUserScriptInstall);
  }
  return window.QiyeFormActions.bind(dom.userScriptReviewModal, { actions, saveButton: dom.confirmUserScriptInstall,
    cancelButton: actions.querySelector("[data-close-modal]"), read: () => ({ token: pendingUserScriptReview?.reviewToken, confirmed: dom.confirmUserScriptPermissions.checked }),
    saveLabel: () => pendingUserScriptReview?.updateOf ? "确认更新" : "确认安装" });
}

function renderUserScriptReview(review, retryReview = null) {
  if (userScriptReviewConfirmBusy) return false;
  pendingUserScriptReview = review;
  pendingUserScriptReviewRetry = retryReview || (review.sourceType === "remoteUrl" && /^https:\/\//i.test(review.sourceUrl || "")
    ? () => { openUserScriptInstall("remoteUrl"); dom.userScriptRemoteUrl.value = review.sourceUrl; } : null);
  userScriptReviewNeedsCheck = false;
  const actions = userScriptReviewActions();
  document.getElementById("retryUserScriptReview").hidden = true;
  dom.userScriptReviewSummary.replaceChildren();
  const title = document.createElement("h3");
  title.textContent = `${review.name} · v${review.version}`;
  const description = document.createElement("p");
  description.textContent = review.description || "没有脚本说明";
  const author = document.createElement("small");
  author.textContent = `作者：${review.author || "未声明"} · ${review.sourceBytes} 字节 · ${userScriptSourceLabel(review.sourceType)}`;
  dom.userScriptReviewSummary.append(title, description, author);
  dom.userScriptReviewMatches.textContent = [
    `@run-at ${review.runAt || "document-end"}`,
    ...(review.matches || []).map((item) => `@match ${item}`),
    ...(review.includes || []).map((item) => `@include ${item}`),
    ...(review.excludes || []).map((item) => `@exclude ${item}`),
  ].join("\n") || "未声明（不会自动运行）";
  dom.userScriptReviewPermissions.textContent = [
    ...(review.grants || []).map((item) => `@grant ${item}`),
    ...(review.connects || []).map((item) => `@connect ${item}`),
    ...(review.requires || []).map((item) => `@require ${item}（当前不支持）`),
    ...(review.resources || []).map((item) => `@resource ${item}（当前不支持）`),
    review.updateUrl ? `@updateURL ${review.updateUrl}` : "",
    review.downloadUrl ? `@downloadURL ${review.downloadUrl}` : "",
  ].filter(Boolean).join("\n") || "无宿主权限；不允许跨域请求";
  const changes = [];
  if (review.versionChange) changes.push(`版本：${review.versionChange.from || "未声明"} → ${review.versionChange.to || "未声明"}`);
  for (const [label, difference] of [
    ["权限", review.permissionChanges],
    ["匹配网址", review.domainChanges?.matches],
    ["包含网址", review.domainChanges?.includes],
    ["排除网址", review.domainChanges?.excludes],
    ["跨域范围", review.domainChanges?.connects],
  ]) {
    if (!difference) continue;
    if (difference.added?.length) changes.push(`${label}新增：${difference.added.join("、")}`);
    if (difference.removed?.length) changes.push(`${label}移除：${difference.removed.join("、")}`);
  }
  dom.userScriptReviewChangesSection.hidden = !review.updateOf;
  dom.userScriptReviewChanges.textContent = changes.join("\n") || "Metadata 权限和网址范围没有变化";
  const issues = review.compatibility?.unsupported || [];
  const warnings = review.compatibility?.warnings || [];
  dom.userScriptCompatibility.className = `userscript-compatibility${issues.length ? " is-error" : " is-ready"}`;
  dom.userScriptCompatibility.textContent = issues.length
    ? `不兼容：${issues.join("；")}`
    : warnings.length ? `可以安装；注意：${warnings.join("；")}` : "兼容性检查通过";
  const diff = review.updateOf && review.diff
    ? `\n\n代码差异：新增 ${review.diff.addedLines} 行，删除 ${review.diff.removedLines} 行${review.diff.truncated ? "（摘要已截断）" : ""}\n${review.diff.preview}`
    : "";
  dom.userScriptSourcePreview.textContent = `SHA-256 ${review.sourceHash}${diff}\n\n新源码摘要：\n${review.sourcePreview}`;
  dom.confirmUserScriptPermissions.checked = false;
  dom.confirmUserScriptPermissions.disabled = false;
  dom.confirmUserScriptInstall.disabled = true;
  dom.confirmUserScriptInstall.textContent = review.updateOf ? "确认更新" : "确认安装";
  if (review.updateOf && review.changed === false) {
    dom.userScriptCompatibility.textContent = "当前本地副本已是最新 Hash，不需要替换。";
  }
  actions.resetBaseline();
  openModal(dom.userScriptReviewModal);
  return true;
}

async function reviewUserScriptUpdate(script, button) {
  button.disabled = true;
  try {
    const review = await requestUserScriptSource(requestId => window.siteNest.checkUserScriptUpdate(script.id, { requestId }), false);
    if (review) renderUserScriptReview(review, () => reviewUserScriptUpdate(script, button));
  }
  catch (error) { showToast("无法检查脚本更新", error?.message || "请稍后重试", "error"); }
  finally { button.disabled = false; }
}

function cancelUserScriptSourceRequest() {
  const request = userScriptSourceRequest;
  if (!request) return;
  request.cancelled = true;
  userScriptSourceRequest = null;
  request.notice.remove();
  if (request.remote) void window.siteNest.cancelUserScriptReview(request.id).catch(() => undefined);
}

function invalidateUserScriptInstallRequest() {
  const request = userScriptInstallRequest;
  userScriptInstallRequest = null;
  if (request) request.submit.disabled = false;
  if (userScriptSourceRequest?.fromModal) cancelUserScriptSourceRequest();
}

async function requestUserScriptSource(run, fromModal, remote = true) {
  cancelUserScriptSourceRequest();
  const request = { id: crypto.randomUUID(), cancelled: false, fromModal, remote, notice: document.createElement("div") };
  request.notice.className = "userscript-source-request form-hint";
  request.notice.setAttribute("role", "status");
  request.notice.append(document.createTextNode(remote ? "正在获取脚本并检查，最多等待 30 秒。 " : "正在检查当前源码；继续编辑会取消本次检查。 "));
  const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "secondary-button compact-button"; cancel.textContent = "取消检查";
  cancel.addEventListener("click", () => {
    if (userScriptSourceRequest !== request) return;
    if (fromModal) invalidateUserScriptInstallRequest(); else cancelUserScriptSourceRequest();
  });
  request.notice.append(cancel);
  (fromModal ? dom.userScriptInstallForm : dom.userScriptList.parentElement).prepend(request.notice);
  userScriptSourceRequest = request;
  try { const review = await run(request.id); return request.cancelled || userScriptSourceRequest !== request ? null : review; }
  catch (error) { if (!request.cancelled) throw error; return null; }
  finally { request.notice.remove(); if (userScriptSourceRequest === request) userScriptSourceRequest = null; }
}

async function removeInstalledUserScript(script) {
  if (!window.confirm(`将“${script.name}”移到回收站？脚本会立即停用，但版本、存储和执行记录会保留。`)) return;
  try {
    applyUserScriptSnapshot(await window.siteNest.removeUserScript(script.id));
    showToast("脚本已移到回收站", `${script.name} · 版本、存储和记录均已保留`, "success", {
      actionLabel: "撤销",
      actionCallback: () => restoreInstalledUserScript(script),
      durationMs: 15_000,
    });
  }
  catch (error) { showToast("无法移除脚本", error?.message || "请稍后重试", "error"); }
}

async function restoreInstalledUserScript(script) {
  try {
    applyUserScriptSnapshot(await window.siteNest.restoreUserScript(script.id));
    showToast("脚本已恢复", `${script.name} · 仍保持停用，请核对后手动启用`);
  } catch (error) { showToast("无法恢复脚本", error?.message || "请稍后重试", "error"); }
}

async function rollbackInstalledUserScript(script, version) {
  try {
    applyUserScriptSnapshot(await window.siteNest.rollbackUserScriptVersion(script.id, version.sourceHash));
    showToast("脚本已回滚", `${script.name} · v${version.version}`);
  } catch (error) { showToast("脚本未回滚", error?.message || "请稍后重试", "error"); }
}

async function setUserScriptLocalhostApproval(script, hostname, approved) {
  try {
    applyUserScriptSnapshot(await window.siteNest.setUserScriptLocalhostApproved(script.id, hostname, approved));
    showToast(approved ? "已允许访问本机服务" : "已撤销本机访问", `${script.name} · ${hostname}`);
  } catch (error) { showToast("本机访问授权未更改", error?.message || "请重新确认", "error"); }
}

async function runRestoreCopyScript() {
  if (typeof window.siteNest?.runRestoreCopyScript !== "function" || !browserSnapshot.hasOpenPage) {
    showToast("当前没有可处理的网页", "请先打开目标页面", "error");
    return;
  }
  try {
    const result = await window.siteNest.runRestoreCopyScript();
    if (!result?.ok) throw new Error(result?.message || "脚本未完成");
    showToast("已临时恢复复制与选择", "仅对当前页面生效，刷新后需要重新运行");
    if (dom.pageActionLastResult) dom.pageActionLastResult.textContent = "恢复复制与选择脚本执行完成";
  } catch (error) { showToast("无法恢复复制限制", error?.message || "当前页面不允许执行", "error"); }
}

async function refreshPageUserScriptCommands() {
  if (!dom.pageUserScriptCommands || typeof window.siteNest?.getUserScriptCommands !== "function") return;
  dom.pageUserScriptCommands.replaceChildren();
  try {
    const commands = await window.siteNest.getUserScriptCommands();
    dom.pageUserScriptStatus.textContent = commands.length ? `${commands.length} 个命令` : "可查看状态";
    for (const command of commands) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "page-action-item";
      button.disabled = command.busy === true;
      button.append(createIconElement("code"));
      const copy = document.createElement("span");
      const title = document.createElement("strong"); title.textContent = command.name;
      const detail = document.createElement("small"); detail.textContent = command.busy ? `${command.scriptName} · 命令执行中` : command.scriptName;
      copy.append(title, detail);
      button.append(copy, createIconElement("chevron-right"));
      button.addEventListener("click", async () => {
        button.disabled = true;
        try { await window.siteNest.executeUserScriptCommand(command.scriptId, command.commandId); showToast("脚本命令已执行", command.name); }
        catch (error) { showToast("脚本命令执行失败", error?.message || "页面已变化", "error"); }
        finally { button.disabled = false; }
      });
      dom.pageUserScriptCommands.appendChild(button);
    }
  } catch { dom.pageUserScriptStatus.textContent = "不可用"; }
}

function formatResourceSize(value) {
  const size = Number(value);
  if (!Number.isFinite(size) || size < 0) return "大小未知";
  if (size < 1024) return `${size} B`;
  if (size < 1024 ** 2) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 ** 3) return `${(size / 1024 ** 2).toFixed(1)} MB`;
  return `${(size / 1024 ** 3).toFixed(2)} GB`;
}

function renderPageResources(snapshot = pageResourceState) {
  if (!dom.pageResourceList) return;
  pageResourceState = {
    items: Array.isArray(snapshot?.items) ? snapshot.items : [],
    detecting: snapshot?.detecting === true,
    detectionEndsAt: snapshot?.detectionEndsAt || null,
  };
  dom.pageResourceStatus.textContent = pageResourceState.detecting
    ? "检测中 · 最多 60 秒"
    : pageResourceState.items.length ? `${pageResourceState.items.length} 项` : "尚未扫描";
  dom.detectNetworkResources.textContent = pageResourceState.detecting ? "停止网络检测" : "开始网络检测";
  dom.pageResourceList.replaceChildren();
  if (!pageResourceState.items.length) {
    const empty = document.createElement("div");
    empty.className = "page-resource-empty";
    empty.textContent = "扫描结果仅保存在当前页面内存中，导航或关闭页面后清理。";
    dom.pageResourceList.appendChild(empty);
    return;
  }
  for (const resource of pageResourceState.items.slice(0, 100)) {
    const row = document.createElement("article");
    row.className = "page-resource-row";
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = resource.filename || "未命名资源";
    const details = document.createElement("small");
    details.textContent = `${resource.type || "file"} · ${resource.mime || "MIME 未知"} · ${formatResourceSize(resource.size)} · ${resource.sourceElement || "页面"}`;
    const url = document.createElement("code");
    url.textContent = resource.url;
    url.title = resource.url;
    copy.append(title, details, url);
    const actions = document.createElement("div");
    actions.className = "page-resource-row-actions";
    const copyUrl = document.createElement("button");
    copyUrl.type = "button";
    copyUrl.className = "icon-button";
    copyUrl.title = "复制资源地址";
    copyUrl.appendChild(createIconElement("copy"));
    copyUrl.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(resource.url); showToast("资源地址已复制", resource.filename); }
      catch { showToast("无法复制资源地址", "系统剪贴板不可用", "error"); }
    });
    const download = document.createElement("button");
    download.type = "button";
    download.className = "secondary-button compact-button";
    download.textContent = "保存";
    download.addEventListener("click", async () => {
      download.disabled = true;
      try { await window.siteNest.downloadPageResource(resource.id); showToast("已打开保存对话框", resource.filename); }
      catch (error) { showToast("无法保存资源", error?.message || "资源可能已失效", "error"); }
      finally { download.disabled = false; }
    });
    actions.append(copyUrl, download);
    row.append(copy, actions);
    dom.pageResourceList.appendChild(row);
  }
}

async function loadPageResources() {
  if (typeof window.siteNest?.getPageResources !== "function" || !browserSnapshot.hasOpenPage) {
    renderPageResources({ items: [], detecting: false });
    return pageResourceState;
  }
  try { renderPageResources(await window.siteNest.getPageResources()); }
  catch { renderPageResources({ items: [], detecting: false }); }
  return pageResourceState;
}

function browserExtensionStatus(extension) {
  if (extension.status === "loaded") return { label: "已加载", tone: "ready" };
  if (extension.status === "disabled") return { label: "已停用", tone: "preview" };
  return { label: "加载失败", tone: "error" };
}

function renderBrowserExtensions(snapshot = browserExtensionState) {
  browserExtensionState = { ...browserExtensionState, ...snapshot, loading: false };
  const profiles = Array.isArray(browserExtensionState.profiles) ? browserExtensionState.profiles : [];
  const selectedProfileId = browserExtensionState.profileId || "default";
  if (dom.browserExtensionProfile) {
    const previousOptions = Array.from(dom.browserExtensionProfile.options).map((option) => option.value).join("|");
    const nextOptions = profiles.map((profile) => profile.id).join("|");
    if (previousOptions !== nextOptions) {
      dom.browserExtensionProfile.replaceChildren(...profiles.map((profile) => {
        const option = document.createElement("option");
        option.value = profile.id;
        option.textContent = `${profile.name}${profile.sensitive ? "（敏感）" : ""}`;
        return option;
      }));
    }
    dom.browserExtensionProfile.value = selectedProfileId;
  }
  if (!dom.browserExtensionList) return;
  dom.browserExtensionList.replaceChildren();
  if (browserExtensionState.error) {
    const error = document.createElement("div");
    error.className = "automation-empty-state browser-extension-error";
    const title = document.createElement("strong");
    title.textContent = "无法读取扩展";
    const detail = document.createElement("small");
    detail.textContent = browserExtensionState.error;
    error.append(createIconElement("alert"), title, detail);
    dom.browserExtensionList.appendChild(error);
    return;
  }
  const extensions = Array.isArray(browserExtensionState.extensions) ? browserExtensionState.extensions : [];
  if (!extensions.length) {
    const empty = document.createElement("div");
    empty.className = "automation-empty-state";
    const title = document.createElement("strong");
    title.textContent = "尚未导入扩展";
    const detail = document.createElement("small");
    detail.textContent = "在 Chrome 扩展目录中选择具体版本文件夹（其中必须包含 manifest.json）。";
    empty.append(createIconElement("chrome"), title, detail);
    dom.browserExtensionList.appendChild(empty);
    return;
  }
  for (const extension of extensions) {
    const card = document.createElement("article");
    card.className = "browser-extension-card";
    const mark = document.createElement("span");
    mark.className = "browser-extension-mark";
    mark.textContent = String(extension.name || "扩").slice(0, 1).toUpperCase();
    const body = document.createElement("div");
    body.className = "browser-extension-copy";
    const titleRow = document.createElement("div");
    titleRow.className = "browser-extension-title-row";
    const title = document.createElement("strong");
    title.textContent = extension.name || extension.id;
    const version = document.createElement("span");
    version.className = "browser-extension-version";
    version.textContent = `v${extension.version || "?"} · MV${extension.manifestVersion || "?"}`;
    const status = browserExtensionStatus(extension);
    const badge = document.createElement("span");
    badge.className = `status-pill status-pill--${status.tone}`;
    badge.textContent = status.label;
    titleRow.append(title, version, badge);
    const description = document.createElement("p");
    description.textContent = extension.error || extension.description || "此扩展未提供说明。";
    const permissions = document.createElement("small");
    permissions.className = "browser-extension-permissions";
    const permissionList = Array.isArray(extension.permissions) ? extension.permissions : [];
    permissions.textContent = permissionList.length
      ? `权限：${permissionList.slice(0, 8).join("、")}${permissionList.length > 8 ? ` 等 ${permissionList.length} 项` : ""}`
      : "清单未声明额外权限";
    body.append(titleRow, description, permissions);
    const actions = document.createElement("div");
    actions.className = "browser-extension-card-actions";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = extension.enabled ? "secondary-button compact-button" : "primary-button compact-button";
    toggle.textContent = extension.enabled ? "停用" : "启用";
    toggle.addEventListener("click", async () => {
      toggle.disabled = true;
      try {
        renderBrowserExtensions(await window.siteNest.setBrowserExtensionEnabled(
          selectedProfileId,
          extension.id,
          !extension.enabled,
        ));
        await refreshBrowserExtensionActions();
      } catch (error) {
        showToast("扩展状态修改失败", error?.message || "请稍后重试", "error");
      } finally {
        toggle.disabled = false;
      }
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "ghost-button compact-button browser-extension-remove";
    remove.textContent = "卸载";
    remove.addEventListener("click", async () => {
      remove.disabled = true;
      try {
        const result = await window.siteNest.removeBrowserExtension(selectedProfileId, extension.id);
        renderBrowserExtensions(result);
        await refreshBrowserExtensionActions();
      } catch (error) {
        showToast("扩展卸载失败", error?.message || "请稍后重试", "error");
      } finally {
        remove.disabled = false;
      }
    });
    actions.append(toggle, remove);
    card.append(mark, body, actions);
    dom.browserExtensionList.appendChild(card);
  }
}

async function loadBrowserExtensions(profileId = dom.browserExtensionProfile?.value || browserExtensionState.profileId || "default") {
  if (typeof window.siteNest?.listBrowserExtensions !== "function") return browserExtensionState;
  browserExtensionState = { ...browserExtensionState, profileId, loading: true, error: "" };
  try {
    const snapshot = await window.siteNest.listBrowserExtensions(profileId);
    renderBrowserExtensions(snapshot);
  } catch (error) {
    renderBrowserExtensions({ profileId, extensions: [], error: error?.message || "扩展组件初始化失败" });
  }
  return browserExtensionState;
}

function renderBrowserExtensionActions(state, tab, partition) {
  if (!dom.browserExtensionActions) return;
  dom.browserExtensionActions.replaceChildren();
  const actions = Array.isArray(state?.actions) ? state.actions : [];
  for (const action of actions) {
    const tabState = action.tabs?.[tab.webContentsId] || {};
    const button = document.createElement("button");
    button.type = "button";
    button.className = "toolbar-button browser-extension-action";
    button.title = tabState.title || action.title || "浏览器扩展";
    const image = document.createElement("img");
    image.alt = "";
    image.src = `crx://extension-icon/${encodeURIComponent(action.id)}/32/2?tabId=${tab.webContentsId}&partition=${encodeURIComponent(partition)}`;
    image.addEventListener("error", () => {
      image.remove();
      button.textContent = String(button.title || "扩").slice(0, 1);
    }, { once: true });
    button.appendChild(image);
    if (tabState.text || action.text) {
      const badge = document.createElement("span");
      badge.className = "browser-extension-action-badge";
      badge.textContent = String(tabState.text || action.text).slice(0, 4);
      badge.style.backgroundColor = tabState.color || action.color || "#cf4b43";
      button.appendChild(badge);
    }
    const activate = (eventType) => {
      const rect = button.getBoundingClientRect();
      return window.siteNest.activateBrowserExtensionAction(partition, {
        eventType,
        extensionId: action.id,
        tabId: tab.webContentsId,
        anchorRect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      });
    };
    button.addEventListener("click", () => void activate("click").catch((error) =>
      showToast("扩展无法打开", error?.message || "此扩展与当前运行时不兼容", "error")));
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      void activate("contextmenu").catch((error) =>
        showToast("扩展菜单无法打开", error?.message || "请稍后重试", "error"));
    });
    dom.browserExtensionActions.appendChild(button);
  }
  dom.browserExtensionActions.hidden = actions.length === 0;
}

async function refreshBrowserExtensionActions() {
  const sequence = ++browserExtensionActionSequence;
  const tab = activeBrowserTab(browserSnapshot);
  const partition = tab?.partition;
  if (!tab?.webContentsId || !partition || typeof window.siteNest?.getBrowserExtensionActions !== "function") {
    if (dom.browserExtensionActions) {
      dom.browserExtensionActions.hidden = true;
      dom.browserExtensionActions.replaceChildren();
    }
    return;
  }
  try {
    if (!observedBrowserExtensionPartitions.has(partition)) {
      await window.siteNest.observeBrowserExtensionActions(partition);
      observedBrowserExtensionPartitions.add(partition);
    }
    const state = await window.siteNest.getBrowserExtensionActions(partition);
    if (sequence !== browserExtensionActionSequence) return;
    const current = activeBrowserTab(browserSnapshot);
    if (current?.webContentsId !== tab.webContentsId || current?.partition !== partition) return;
    renderBrowserExtensionActions(state, tab, partition);
  } catch {
    if (sequence === browserExtensionActionSequence && dom.browserExtensionActions) {
      dom.browserExtensionActions.hidden = true;
      dom.browserExtensionActions.replaceChildren();
    }
  }
}

function selectAutomationTab(tab, options = {}) {
  const aliases = { workflows: "schedules", extension: "extensions" };
  const requested = aliases[tab] || tab;
  const allowed = new Set(["checkins", "scripts", "extensions", "assistants", "schedules", "logs"]);
  currentAutomationTab = allowed.has(requested) ? requested : "checkins";
  dom.automationTabs.querySelectorAll("[data-automation-tab]").forEach((button) => {
    const active = button.dataset.automationTab === currentAutomationTab;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-automation-panel]").forEach((panel) => {
    const active = panel.dataset.automationPanel === currentAutomationTab;
    panel.classList.toggle("is-active", active);
    panel.hidden = !active;
  });
  if (options.load === false) return;
  if (currentAutomationTab === "scripts") void loadUserScripts();
  if (currentAutomationTab === "extensions") void loadBrowserExtensions();
  if (currentAutomationTab === "assistants") void loadAssistants();
  if (["checkins", "logs"].includes(currentAutomationTab)) void loadExecutionLogs();
}

function formatAssistantMatchPattern(pattern) {
  if (typeof pattern === "string") return pattern;
  if (!pattern || typeof pattern !== "object") return "";
  const explicit = pattern.pattern || pattern.urlPattern || "";
  if (explicit) return String(explicit);
  const formatRule = (rule, kind) => {
    if (typeof rule === "string") return rule;
    if (Array.isArray(rule)) return rule.map(String).slice(0, 3).join("、");
    if (!rule || typeof rule !== "object") return "";
    const values = [];
    const pushValues = (value, prefix = "") => {
      const list = Array.isArray(value) ? value : value ? [value] : [];
      list.slice(0, 3).forEach((item) => values.push(`${prefix}${String(item)}`));
    };
    pushValues(rule.exact);
    pushValues(rule.suffix, kind === "hostname" ? "*." : "*");
    pushValues(rule.prefix, kind === "pathname" ? "" : "前缀 ");
    pushValues(rule.prefixes, kind === "pathname" ? "" : "前缀 ");
    if (rule.any === true) values.push("任意");
    return values.join("、");
  };
  const hostname = formatRule(pattern.hostname || pattern.host || pattern.domain, "hostname");
  const pathname = formatRule(pattern.pathname || pattern.path, "pathname");
  if (hostname && pathname && pathname !== "任意") return `${hostname} · 路径 ${pathname}`;
  if (hostname) return hostname;
  if (pathname) return `路径 ${pathname}`;
  return "已声明网址规则";
}

function renderAssistants(assistants = assistantCache) {
  assistantCache = Array.isArray(assistants) ? assistants : [];
  dom.assistantCountBadge.textContent = `${assistantCache.length} 个助手`;
  dom.assistantList.replaceChildren();
  if (!assistantCache.length) {
    const empty = document.createElement("div");
    empty.className = "automation-empty-state";
    empty.appendChild(createIconElement("spark"));
    const title = document.createElement("strong");
    title.textContent = typeof window.siteNest?.getAssistants === "function"
      ? "暂无可用站点助手"
      : "站点助手尚未配置";
    const detail = document.createElement("small");
    detail.textContent = typeof window.siteNest?.getAssistants === "function"
      ? "安装或注册本地助手后会显示在这里。"
      : "当前桌面端尚未提供助手注册接口；这里不会展示模拟数据。";
    empty.append(title, detail);
    dom.assistantList.appendChild(empty);
    return;
  }

  for (const assistant of assistantCache) {
    const id = String(assistant.id || "");
    const card = document.createElement("article");
    card.className = "assistant-card";
    const logo = document.createElement("span");
    logo.className = "assistant-card-logo";
    logo.textContent = assistant.shortName || shortName(assistant.name || id);
    const copy = document.createElement("div");
    copy.className = "assistant-card-copy";
    const titleRow = document.createElement("div");
    titleRow.className = "assistant-card-title-row";
    const title = document.createElement("h3");
    title.textContent = assistant.name || id || "未命名助手";
    const version = document.createElement("span");
    version.className = "status-pill";
    version.textContent = assistant.version ? `v${assistant.version}` : "版本未标注";
    titleRow.append(title, version);
    const description = document.createElement("p");
    description.textContent = assistant.description || "暂无助手说明";
    const meta = document.createElement("div");
    meta.className = "assistant-card-meta";
    const patterns = Array.isArray(assistant.matchPatterns)
      ? assistant.matchPatterns.slice(0, 3).map(formatAssistantMatchPattern).filter(Boolean).join("、") || "未声明适用站点"
      : assistant.sites || assistant.applicableSites || "未声明适用站点";
    const permissions = Array.isArray(assistant.permissions)
      ? assistant.permissions.join("、")
      : "未声明额外权限";
    const source = assistant.source === "built-in" ? "内置" : assistant.source || "本地";
    const lastRun = assistant.lastExecutedAt || assistant.lastRunAt;
    [
      `适用：${patterns}`,
      `来源：${source}`,
      `权限：${permissions}`,
      `上次执行：${formatAutomationTime(lastRun)}`,
    ].forEach((value) => {
      const span = document.createElement("span");
      span.textContent = value;
      meta.appendChild(span);
    });
    copy.append(titleRow, description, meta);

    const toggle = document.createElement("label");
    toggle.className = "assistant-toggle toggle-control";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = assistant.enabled !== false;
    input.disabled = assistant.canDisable === false || !id || typeof window.siteNest?.setAssistantEnabled !== "function";
    const track = document.createElement("span");
    track.className = "toggle-track";
    track.appendChild(document.createElement("span"));
    const label = document.createElement("span");
    label.textContent = assistant.canDisable === false ? "始终启用" : input.checked ? "已启用" : "已停用";
    toggle.append(input, track, label);
    input.addEventListener("change", async () => {
      const desired = input.checked;
      input.disabled = true;
      try {
        await window.siteNest.setAssistantEnabled(id, desired);
        label.textContent = desired ? "已启用" : "已停用";
        showToast(desired ? "站点助手已启用" : "站点助手已停用", assistant.name || id);
        await loadAssistants({ preserveModalSelection: true });
      } catch (error) {
        input.checked = !desired;
        label.textContent = input.checked ? "已启用" : "已停用";
        input.disabled = false;
        showToast("无法更新站点助手", error?.message || "请稍后重试", "error");
      }
    });
    card.append(logo, copy, toggle);
    dom.assistantList.appendChild(card);
  }
}

async function loadAssistants(options = {}) {
  const selectedIds = options.preserveModalSelection
    ? Array.from(dom.siteAssistantOptions.querySelectorAll('input[name="assistantIds"]:checked')).map((input) => input.value)
    : null;
  if (typeof window.siteNest?.getAssistants !== "function") {
    assistantCache = [];
    renderAssistants();
    renderSiteAssistantOptions(selectedIds || []);
    return assistantCache;
  }
  try {
    const result = await window.siteNest.getAssistants();
    applyReturnedState(result);
    assistantCache = normalizeAssistantList(result);
    renderAssistants();
    renderSiteAssistantOptions(selectedIds || []);
  } catch (error) {
    assistantCache = [];
    renderAssistants();
    showToast("无法读取站点助手", error?.message || "请稍后重试", "error");
  }
  return assistantCache;
}

function executionStatusLabel(status) {
  const labels = {
    success: "成功",
    completed: "成功",
    error: "失败",
    failed: "失败",
    failure: "失败",
    denied: "已拒绝",
    "not-configured": "未配置",
    "needs-login": "需要登录",
    "needs-action": "需要人工处理",
    blocked: "已阻止",
    running: "执行中",
  };
  return labels[String(status || "").toLowerCase()] || status || "已记录";
}

function renderExecutionLogs(logs = executionLogCache) {
  executionLogCache = Array.isArray(logs) ? logs : [];
  renderAutomationMetrics();
  dom.executionLogList.replaceChildren();
  const filteredLogs = executionLogCache.filter((log) => {
    const timestamp = automationExecutionTimestamp(log);
    const dateKey = timestamp ? localDateKey(timestamp) : "";
    return (!executionLogStartDate || dateKey >= executionLogStartDate) &&
      (!executionLogEndDate || dateKey <= executionLogEndDate);
  });
  const pageCount = Math.max(1, Math.ceil(filteredLogs.length / EXECUTION_LOG_PAGE_SIZE));
  executionLogPage = Math.min(Math.max(1, executionLogPage), pageCount);
  const pageLogs = filteredLogs.slice(
    (executionLogPage - 1) * EXECUTION_LOG_PAGE_SIZE,
    executionLogPage * EXECUTION_LOG_PAGE_SIZE,
  );
  dom.executionLogResultCount.textContent = filteredLogs.length === executionLogCache.length
    ? `共 ${filteredLogs.length} 条`
    : `筛选出 ${filteredLogs.length} / ${executionLogCache.length} 条`;
  dom.executionLogPageInfo.textContent = `第 ${executionLogPage} / ${pageCount} 页`;
  dom.executionLogPreviousPage.disabled = executionLogPage <= 1;
  dom.executionLogNextPage.disabled = executionLogPage >= pageCount;
  if (!filteredLogs.length) {
    const empty = document.createElement("div");
    empty.className = "automation-empty-state";
    empty.appendChild(createIconElement("clock"));
    const title = document.createElement("strong");
    title.textContent = typeof window.siteNest?.getExecutionLogs === "function"
      ? "暂无执行记录"
      : "执行记录接口尚未配置";
    const detail = document.createElement("small");
    detail.textContent = typeof window.siteNest?.getExecutionLogs === "function"
      ? "执行真实页面动作后，结果会显示在这里。"
      : "当前版本不会使用模拟记录填充此页面。";
    empty.append(title, detail);
    dom.executionLogList.appendChild(empty);
    return;
  }

  for (const log of pageLogs) {
    const row = document.createElement("article");
    row.className = "execution-log-row";
    const time = document.createElement("time");
    const timestamp = log.timestamp || log.createdAt || log.executedAt || log.time;
    time.dateTime = timestamp || "";
    time.textContent = formatAutomationTime(timestamp);
    const main = document.createElement("div");
    main.className = "execution-log-copy";
    const title = document.createElement("strong");
    title.textContent = `${log.assistantName || log.assistant || "通用页面动作"} · ${log.actionName || log.action || "未命名动作"}`;
    const site = document.createElement("small");
    const siteValue = log.site;
    site.textContent = log.siteName ||
      (typeof siteValue === "string" ? siteValue : siteValue?.name || siteValue?.hostname || siteValue?.siteId) ||
      log.hostname ||
      log.siteId ||
      "当前页面";
    const result = document.createElement("p");
    result.textContent = log.error || log.errorMessage || log.summary || log.result || log.message || "动作已执行";
    main.append(title, site, result);
    const status = document.createElement("span");
    const statusValue = String(log.status || (log.error ? "error" : "success")).toLowerCase();
    status.className = `status-pill${["error", "failed", "failure", "denied", "not-configured", "blocked"].includes(statusValue) ? " status-pill--error" : ["needs-login", "needs-action", "running"].includes(statusValue) ? " status-pill--preview" : " status-pill--ready"}`;
    status.textContent = executionStatusLabel(statusValue);
    row.append(time, main, status);
    dom.executionLogList.appendChild(row);
  }
}

async function deleteExecutionLogRange() {
  const startDate = dom.executionLogStartDate.value;
  const endDate = dom.executionLogEndDate.value;
  if (!startDate || !endDate || startDate > endDate) {
    showToast("请选择有效日期范围", "开始与结束日期均必填，且开始不能晚于结束。", "error");
    return;
  }
  dom.deleteExecutionLogRange.disabled = true;
  try {
    const preview = await window.siteNest.previewExecutionLogDeletion(startDate, endDate);
    if (!preview.count) {
      showToast("没有可删除的记录", preview.protectedCount ? `范围内 ${preview.protectedCount} 条执行中记录已保留。` : "请调整日期范围。", "info");
      return;
    }
    if (!window.confirm(`删除 ${startDate} 至 ${endDate}（含全天）的 ${preview.count} 条执行记录？\n\n不限当前页；执行中记录 ${preview.protectedCount} 条保留。\n仅删除执行历史，不删除签到状态、脚本、站点和登录数据。删除后无法撤销，已有备份不会清理。`)) return;
    const result = await window.siteNest.confirmExecutionLogDeletion(preview.token);
    executionLogPage = 1;
    await loadExecutionLogs();
    showToast("执行记录已删除", result.mirrorWarning ? "SQLite 已更新，但兼容镜像写入失败。请检查磁盘空间后重启。" : `实际删除 ${result.deleted} 条；预览后新增或变化的记录已保留。`, result.mirrorWarning ? "error" : "success");
  } catch (error) {
    showToast("无法删除执行记录", error?.message || "请重新预览后重试", "error");
  } finally { dom.deleteExecutionLogRange.disabled = false; }
}

async function loadExecutionLogs() {
  if (typeof window.siteNest?.getExecutionLogs !== "function") {
    executionLogCache = [];
    renderExecutionLogs();
    return executionLogCache;
  }
  dom.refreshExecutionLogs.disabled = true;
  try {
    const result = await window.siteNest.getExecutionLogs();
    executionLogCache = normalizeExecutionLogs(result);
    renderExecutionLogs();
  } catch (error) {
    executionLogCache = [];
    renderExecutionLogs();
    showToast("无法读取执行记录", error?.message || "请稍后重试", "error");
  } finally {
    dom.refreshExecutionLogs.disabled = false;
  }
  return executionLogCache;
}

function actionIconName(action) {
  if (ICONS[action?.icon]) return action.icon;
  const id = String(action?.id || action?.actionId || "").toLowerCase();
  if (id.includes("copy")) return "copy";
  if (id.includes("external") || id.includes("browser")) return "external";
  if (id.includes("pin")) return "pin";
  if (id.includes("save") || id.includes("add")) return "plus";
  return "spark";
}

function normalizePageActionPayload(payload) {
  const context = payload?.context || payload?.pageContext || payload?.page || {};
  const assistants = normalizeAssistantList(payload);
  const primaryAssistant = payload?.assistant ||
    payload?.matchedAssistant ||
    assistants.find((assistant) => assistant?.id !== "generic-page-actions") ||
    assistants[0] ||
    null;
  let actions = Array.isArray(payload?.actions) ? payload.actions : [];
  if (!actions.length && assistants.length) {
    actions = assistants.flatMap((assistant) =>
      (Array.isArray(assistant.actions) ? assistant.actions : []).map((action) => ({
        ...action,
        assistantId: action.assistantId || assistant.id,
      })),
    );
  } else if (!actions.length && primaryAssistant && Array.isArray(primaryAssistant.actions)) {
    actions = primaryAssistant.actions.map((action) => ({
      ...action,
      assistantId: action.assistantId || primaryAssistant.id,
    }));
  }
  const permissions = Array.isArray(payload?.permissions)
    ? payload.permissions
    : Array.isArray(primaryAssistant?.permissions)
      ? primaryAssistant.permissions
      : [];
  return { context, assistants, primaryAssistant, actions, permissions, lastResult: payload?.lastResult };
}

function renderPageActions(payload, serviceError = "") {
  window.QiyePageActionGroups.initialize(dom.pageActionPanel, appState.uiSettings?.pageActionGroups);
  pageActionSnapshot = payload || null;
  const normalized = normalizePageActionPayload(payload || {});
  const contextUrl = normalized.context.url || browserSnapshot.url || currentSite?.url || "";
  const contextTitle = normalized.context.title || browserSnapshot.title || currentSite?.name || "当前页面";
  dom.pageActionTitle.textContent = contextTitle;
  dom.pageActionHost.textContent = normalized.context.hostname || hostFromUrl(contextUrl);

  const assistants = normalized.assistants.length
    ? normalized.assistants
    : normalized.primaryAssistant
      ? [normalized.primaryAssistant]
      : [];
  if (assistants.length) {
    dom.pageAssistantStatus.textContent = `${assistants.length} 个匹配`;
    dom.pageAssistantStatus.className = "status-pill status-pill--ready";
    dom.pageAssistantSummary.replaceChildren();
    assistants.forEach((assistant) => {
      const item = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = assistant.name || assistant.id || "站点助手";
      const small = document.createElement("small");
      small.textContent = assistant.description || "已匹配当前网址";
      item.append(strong, small);
      if (assistant.id === "zoho-desk-ticket") {
        const context = document.createElement("small");
        const ticketId = assistant.context?.ticketId;
        context.textContent = ticketId ? `工单编号：${ticketId}` : "当前页面尚未识别到工单编号";
        item.appendChild(context);
      }
      dom.pageAssistantSummary.appendChild(item);
    });
  } else {
    dom.pageAssistantStatus.textContent = serviceError ? "未配置" : "通用页面";
    dom.pageAssistantStatus.className = `status-pill${serviceError ? " status-pill--preview" : ""}`;
    dom.pageAssistantSummary.textContent = serviceError
      ? serviceError
      : "当前页面没有专用助手；可使用服务返回的通用页面动作。";
  }

  dom.pageActionPermissions.textContent = normalized.permissions.length
    ? `本次可能使用：${normalized.permissions.join("、")}`
    : "当前未声明额外页面权限；动作执行前仍会由桌面端检查。";
  dom.pageActionList.replaceChildren();
  const actionGroups = new Map();
  const groupBody = (assistantId) => {
    const key = assistantId === "zoho-desk-ticket" ? "zoho" : assistantId === "generic" || assistantId === "generic-page-actions" ? "general" : "other";
    if (!actionGroups.has(key)) {
      const title = key === "zoho" ? "工单操作" : key === "general" ? "页面常用操作" : "其他站点操作";
      const group = window.QiyePageActionGroups.create(key, title);
      actionGroups.set(key, group);
      dom.pageActionList.appendChild(group.element);
    }
    return actionGroups.get(key).body;
  };
  const canRecordTimeline = /^https?:\/\//i.test(contextUrl);
  if (canRecordTimeline) {
    const timeline = document.createElement("button");
    timeline.type = "button";
    timeline.className = "page-action-item";
    const copy = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = "记录到时间轴";
    const detail = document.createElement("small");
    detail.textContent = "读取标题、脱敏网址与最多 1000 字选中文本；确认后才保存";
    copy.append(title, detail);
    timeline.append(createIconElement("route"), copy, createIconElement("chevron-right"));
    timeline.addEventListener("click", () => void openCurrentPageAsTimelineDraft());
    groupBody("generic").appendChild(timeline);
  }
  if (!normalized.actions.length && !canRecordTimeline) {
    const empty = document.createElement("div");
    empty.className = "page-action-empty";
    empty.textContent = serviceError || "当前页面没有可执行动作";
    dom.pageActionList.appendChild(empty);
  } else {
    normalized.actions.forEach((action) => {
      const actionId = String(action.id || action.actionId || "");
      const assistantId = String(
        action.assistantId || normalized.primaryAssistant?.id || action.source || "generic",
      );
      const button = document.createElement("button");
      button.type = "button";
      button.className = "page-action-item";
      button.disabled = !actionId || action.disabled === true || action.enabled === false || Boolean(action.disabledReason);
      const icon = createIconElement(actionIconName(action));
      const copy = document.createElement("span");
      const title = document.createElement("strong");
      title.textContent = action.name || action.label || action.title || actionId || "未命名动作";
      const detail = document.createElement("small");
      detail.textContent = action.disabledReason || action.unavailableReason || action.description || action.permissionSummary || "由栖页在本机执行";
      copy.append(title, detail);
      button.append(icon, copy, createIconElement("chevron-right"));
      button.addEventListener("click", () => void executePageAction(assistantId, actionId, button, title.textContent));
      groupBody(assistantId).appendChild(button);
    });
  }
  for (const group of actionGroups.values()) group.updateCount();
  const lastResult = normalized.lastResult;
  if (lastResult) {
    dom.pageActionLastResult.textContent = lastResult.message || lastResult.result || "最近一次动作已执行";
    dom.pageActionLastResult.classList.toggle("is-error", lastResult.ok === false || lastResult.status === "error");
  } else {
    dom.pageActionLastResult.textContent = "尚未执行页面动作";
    dom.pageActionLastResult.classList.remove("is-error");
  }
}

function currentZohoTicketId() {
  const tab = activeBrowserTab(browserSnapshot);
  const reliable = tab?.reliableContext;
  if (
    reliable?.system === "zoho-desk" &&
    reliable?.objectType === "ticket" &&
    /^\d{6,30}$/.test(String(reliable.objectId || ""))
  ) return String(reliable.objectId);
  try {
    const parsed = new URL(browserSnapshot.url || browserSnapshot.currentURL || "");
    const allowed = /(^|\.)desk\.zoho\.(com|eu|in|com\.au|jp|com\.cn|sa|uk)$/.test(parsed.hostname) ||
      parsed.hostname === "desk.zohocloud.ca";
    if (!allowed || parsed.protocol !== "https:") return null;
    const match = parsed.pathname.match(/(?:^|\/)tickets\/details\/(\d{6,30})(?=\/|$)/i) ||
      parsed.hash.match(/^#Cases\/dv\/(\d{6,30})\/?$/i);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

function addZohoContextField(label, value) {
  const row = document.createElement("div");
  row.className = "zoho-context-field";
  const key = document.createElement("span");
  key.textContent = label;
  const text = document.createElement("strong");
  text.textContent = value || "—";
  row.append(key, text);
  dom.zohoTicketContext.appendChild(row);
}

function renderZohoTicketContext(ticketId, ticket, errorMessage = "") {
  const show = Boolean(ticketId);
  dom.zohoContextAssistant.classList.toggle("is-hidden", !show);
  if (!show) {
    zohoTicketContext = null;
    return;
  }
  dom.pageActionPanel.querySelector(".page-action-panel-header h2").textContent = "工单上下文助手";
  dom.zohoTicketContext.replaceChildren();
  if (!ticket) {
    zohoTicketContext = null;
    dom.zohoContextStatus.textContent = errorMessage ? "已识别链接" : "正在读取";
    dom.zohoContextStatus.className = "status-pill";
    addZohoContextField("工单 ID", ticketId);
    if (errorMessage) addZohoContextField("连接状态", errorMessage);
  } else {
    zohoTicketContext = ticket;
    dom.zohoContextStatus.textContent = "已识别";
    dom.zohoContextStatus.className = "status-pill status-pill--ready";
    addZohoContextField("工单号", `#${ticket.ticketNumber || ticket.id}`);
    addZohoContextField("标题", ticket.title);
    addZohoContextField("状态", ticket.status);
    addZohoContextField("优先级", ticket.priority);
    addZohoContextField("客户", ticket.customerName || ticket.accountName);
    addZohoContextField("联系人", ticket.contactName);
    addZohoContextField("最后活动", ticket.updatedAt ? new Date(ticket.updatedAt).toLocaleString("zh-CN", { hour12: false }) : "—");
    addZohoContextField("客户等待", ticket.customerWaitingLabel || "当前无需等待判断");
    addZohoContextField("SLA", ticket.sla?.label || "当前连接未返回 SLA 数据");
  }
  const link = appState.externalObjectLinks?.find((item) =>
    item.sourceSystem === "zoho-desk" &&
    item.sourceObjectType === "ticket" &&
    String(item.sourceObjectId) === String(ticketId) &&
    item.targetSystem === "gitee",
  );
  dom.giteeAssociationState.textContent = link
    ? `${link.targetObjectId || "已关联"}${link.metadata?.status ? ` · ${link.metadata.status}` : ""}`
    : "尚未获取到 Gitee 关联信息";
}

async function refreshZohoTicketContext() {
  const ticketId = currentZohoTicketId();
  const sourceTabId = browserSnapshot.activeTabId;
  const sourceUrl = browserSnapshot.url;
  const isCurrent = () => currentZohoTicketId() === ticketId && browserSnapshot.activeTabId === sourceTabId && browserSnapshot.url === sourceUrl;
  if (!ticketId) {
    dom.pageActionPanel.querySelector(".page-action-panel-header h2").textContent = "当前页面动作";
    renderZohoTicketContext(null, null);
    return;
  }
  renderZohoTicketContext(ticketId, null);
  if (typeof window.siteNest?.getZohoTicketContext !== "function") {
    renderZohoTicketContext(ticketId, null, "Zoho 连接器不可用");
    return;
  }
  try {
    const result = await window.siteNest.getZohoTicketContext(ticketId);
    if (!isCurrent()) return;
    if (!result?.ok) throw new Error(result?.error?.message || "无法读取工单上下文");
    renderZohoTicketContext(ticketId, result.value);
  } catch (error) {
    if (!isCurrent()) return;
    renderZohoTicketContext(ticketId, null, error?.message || "无法读取工单上下文");
  }
}

async function executePageAction(assistantId, actionId, button, label) {
  if (typeof window.siteNest?.executePageAction !== "function") {
    showToast("页面动作尚未配置", "桌面端未提供动作执行接口", "error");
    return;
  }
  button.disabled = true;
  dom.pageActionLastResult.classList.remove("is-error");
  dom.pageActionLastResult.textContent = `正在执行：${label}`;
  try {
    const result = await window.siteNest.executePageAction(assistantId, actionId);
    applyReturnedState(result);
    const failed = result?.ok === false ||
      ["error", "failed", "failure", "denied", "not-configured", "blocked"].includes(
        String(result?.status || "").toLowerCase(),
      );
    const message = result?.message || result?.result || (failed ? "动作未完成" : "动作已完成");
    dom.pageActionLastResult.textContent = message;
    dom.pageActionLastResult.classList.toggle("is-error", failed);
    showToast(failed ? "页面动作未完成" : "页面动作已完成", message, failed ? "error" : "success");
    renderAll();
    void loadExecutionLogs();
    void refreshPageActions();
  } catch (error) {
    dom.pageActionLastResult.textContent = error?.message || "页面动作执行失败";
    dom.pageActionLastResult.classList.add("is-error");
    showToast("页面动作执行失败", error?.message || "请稍后重试", "error");
  } finally {
    if (button.isConnected) button.disabled = false;
  }
}

async function refreshPageActions() {
  const requestId = ++pageActionRequestId;
  dom.pageActionTitle.textContent = browserSnapshot.title || currentSite?.name || "正在读取当前页面";
  dom.pageActionHost.textContent = hostFromUrl(browserSnapshot.url || currentSite?.url);
  dom.pageAssistantStatus.textContent = "正在识别";
  if (typeof window.siteNest?.getPageActions !== "function") {
    renderPageActions(null, "当前桌面端尚未提供页面动作接口");
    return;
  }
  try {
    const result = await window.siteNest.getPageActions();
    if (requestId !== pageActionRequestId) return;
    renderPageActions(result);
    void refreshZohoTicketContext();
    void refreshPageUserScriptCommands();
    void loadPageResources();
  } catch (error) {
    if (requestId !== pageActionRequestId) return;
    renderPageActions(null, error?.message || "无法读取当前页面动作");
    void refreshZohoTicketContext();
    void refreshPageUserScriptCommands();
    void loadPageResources();
  }
}

function setPageActionPanelOpen(open) {
  pageActionPanelOpen = Boolean(open && browserSnapshot.hasOpenPage && dom.browserPage.classList.contains("is-visible"));
  activeRightPanel = pageActionPanelOpen ? "page-actions" : activeRightPanel === "page-actions" ? null : activeRightPanel;
  dom.pageActionPanel.hidden = !pageActionPanelOpen;
  dom.browserContent.classList.toggle("is-action-panel-open", pageActionPanelOpen);
  dom.pageActionPanel.setAttribute("aria-hidden", String(!pageActionPanelOpen));
  dom.pageActionsButton.setAttribute("aria-expanded", String(pageActionPanelOpen));
  dom.pageActionsButton.classList.toggle("is-active", pageActionPanelOpen);
  if (pageActionPanelOpen) void refreshPageActions();
  requestAnimationFrame(() => requestAnimationFrame(syncBrowserBounds));
}

function companionEnabled() {
  return appState.uiSettings?.companion?.enabled === true;
}

function renderCompanionShell() {
  renderCompanionHeader();
  dom.browserContent.classList.remove(
    "is-companion-enabled",
    "is-companion-reminding",
    "is-companion-panel-open",
  );
}

function renderCompanionRuntime(snapshot = companionRuntime) {
  companionRuntime = { ...companionRuntime, ...(snapshot || {}) };
  const reminder = companionRuntime.reminder;
  const key = reminder ? `${reminder.kind}:${reminder.dueAt}` : "";
  if (key && key !== companionHeaderReminderKey) companionHeaderReminder = reminder.message || "有健康提醒";
  companionHeaderReminderKey = key;
  renderCompanionShell();
}

function renderCompanionHeader() {
  const trigger = dom.globalCompanionTrigger;
  if (!trigger || typeof window.companionHeaderState !== "function") return;
  const value = window.companionHeaderState({ runtime: companionRuntime, configured: translationStatusCache?.configured, busy: companionHeaderBusy, reminder: companionHeaderReminder });
  trigger.dataset.state = value.state;
  trigger.title = value.tooltip;
  trigger.setAttribute("aria-label", value.tooltip);
  trigger.querySelector(".companion-header-badge").hidden = !value.badge;
  trigger.querySelector(".companion-header-pause").hidden = value.state !== "paused";
}

function renderCompanionHome() {
  dom.companionContent.replaceChildren();
  const empty = document.createElement("div");
  empty.className = "companion-empty";
  const title = document.createElement("strong");
  const detail = document.createElement("small");
  const actions = document.createElement("div");
  actions.className = "companion-ai-actions";
  if (companionEnabled()) {
    title.textContent = "小序已在当前窗口待命";
    detail.textContent = "天气和健康提醒仍分别遵循设置；不会因为打开面板而自动联网或读取网页正文。";
  } else {
    title.textContent = "小序尚未启用";
    detail.textContent = "入口会一直保留。你可以只启用基础伴随功能，天气、健康提醒和网页 AI 都不会随之自动开启。";
    const enable = document.createElement("button");
    enable.type = "button";
    enable.className = "primary-button compact-button";
    enable.dataset.actionId = "companion.toggle";
    enable.textContent = "启用基础小序";
    enable.addEventListener("click", async () => {
      enable.disabled = true;
      const current = appState.uiSettings?.companion || {};
      try {
        const result = await window.siteNest.updateUiSettings({
          companion: {
            ...current,
            enabled: true,
            onboardingSeen: true,
            weather: { ...(current.weather || {}), enabled: false },
            wellness: {
              ...(current.wellness || {}),
              enabled: true,
              kinds: { "eye-rest": false, water: false, movement: false },
            },
          },
        });
        appState = result.state || { ...appState, uiSettings: result.uiSettings };
        renderCompanionSettings();
        renderCompanionRuntime(await window.siteNest.getCompanionRuntime());
        renderCompanionHome();
        showToast("小序已启用", "天气、健康提醒和网页 AI 仍保持关闭或按需使用");
      } catch (error) {
        enable.disabled = false;
        showToast("无法启用小序", error?.message || "请稍后重试", "error");
      }
    });
    actions.appendChild(enable);
  }
  const settings = document.createElement("button");
  settings.type = "button";
  settings.className = "secondary-button compact-button";
  settings.dataset.actionId = "companion.settings.open";
  settings.textContent = "打开小序设置";
  settings.addEventListener("click", () => {
    if (!navigateTo("settings?section=notifications&panel=companion")) return;
    setCompanionPanelOpen(false);
  });
  actions.appendChild(settings);
  empty.append(title, detail, actions);
  dom.companionContent.appendChild(empty);
}

function weatherValue(value, suffix = "") {
  return Number.isFinite(Number(value)) ? `${Math.round(Number(value))}${suffix}` : "—";
}

function renderCompanionWeather(status = companionWeather) {
  companionWeather = { ...companionWeather, ...(status || {}) };
  if (!dom.companionWeatherText || !dom.companionContent) return;
  const pillSnapshot = companionWeather.snapshot;
  dom.companionWeatherText.textContent = pillSnapshot
    ? `${weatherValue(pillSnapshot.temperature, "℃")} ${pillSnapshot.condition || "天气"}`
    : companionWeather.configured ? "天气待更新" : "天气未配置";
  if (dom.companionContent.dataset.panel !== "weather") return;
  dom.companionContent.replaceChildren();
  if (!companionWeather.configured) {
    const empty = document.createElement("div");
    empty.className = "companion-empty";
    const title = document.createElement("strong");
    title.textContent = "天气尚未配置";
    const detail = document.createElement("small");
    detail.textContent = "在“设置与数据 → 日程与小序”中开启天气并填写城市。";
    empty.append(title, detail);
    dom.companionContent.appendChild(empty);
    return;
  }
  const snapshot = companionWeather.snapshot;
  if (!snapshot) {
    const empty = document.createElement("div");
    empty.className = "companion-empty";
    const title = document.createElement("strong");
    title.textContent = companionWeather.status === "refreshing" ? "正在获取天气" : "尚无天气数据";
    const refresh = document.createElement("button");
    refresh.type = "button";
    refresh.className = "secondary-button compact-button";
    refresh.textContent = "手动刷新";
    refresh.addEventListener("click", () => void refreshCompanionWeather());
    empty.append(title, refresh);
    dom.companionContent.appendChild(empty);
    return;
  }
  const card = document.createElement("div");
  card.className = "companion-weather-card";
  const heading = document.createElement("div");
  const city = document.createElement("strong");
  city.textContent = snapshot.city || "当前城市";
  const condition = document.createElement("small");
  condition.textContent = `${snapshot.condition || "天气未知"}${snapshot.stale ? " · 数据可能已过期" : ""}`;
  heading.append(city, condition);
  const temperature = document.createElement("span");
  temperature.className = "companion-weather-temperature";
  temperature.textContent = weatherValue(snapshot.temperature, "℃");
  card.append(heading, temperature);
  const metrics = document.createElement("div");
  metrics.className = "companion-weather-metrics";
  const rain = Math.max(...(snapshot.nextHours || []).map((item) => Number(item.precipitationProbability) || 0), 0);
  [["体感", weatherValue(snapshot.apparentTemperature, "℃")], ["高 / 低", `${weatherValue(snapshot.todayHigh, "°")} / ${weatherValue(snapshot.todayLow, "°")}`], ["两小时降雨", `${Math.round(rain)}%`], ["风速", weatherValue(snapshot.windSpeed, " km/h")]].forEach(([label, value]) => {
    const row = document.createElement("div");
    const key = document.createElement("small");
    key.textContent = label;
    const text = document.createElement("strong");
    text.textContent = value;
    row.append(key, text);
    metrics.appendChild(row);
  });
  const footer = document.createElement("div");
  footer.className = "companion-weather-footer";
  const updated = document.createElement("small");
  updated.textContent = `更新：${snapshot.fetchedAt ? new Date(snapshot.fetchedAt).toLocaleString("zh-CN", { hour12: false }) : "未知"} · Open-Meteo`;
  const refresh = document.createElement("button");
  refresh.type = "button";
  refresh.className = "text-button";
  refresh.textContent = companionWeather.status === "refreshing" ? "刷新中…" : "刷新";
  refresh.disabled = companionWeather.status === "refreshing";
  refresh.addEventListener("click", () => void refreshCompanionWeather());
  footer.append(updated, refresh);
  dom.companionContent.append(card, metrics, footer);
}

async function loadCompanionWeather() {
  const status = await window.siteNest?.getCompanionWeather?.();
  renderCompanionWeather(status);
}

async function refreshCompanionWeather() {
  companionWeather.status = "refreshing";
  renderCompanionWeather(companionWeather);
  const result = await window.siteNest?.refreshCompanionWeather?.();
  renderCompanionWeather(result?.status || companionWeather);
  if (result?.ok === false) showToast("天气刷新失败", result.error?.message || "请稍后重试", "error");
}

function companionAIRequestIdForNow() {
  return `companion-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function renderCompanionAssistant(status = {}, options = {}) {
  dom.companionContent.replaceChildren();
  const form = document.createElement("form");
  form.className = "companion-ai-form";
  const input = document.createElement("textarea");
  input.rows = 3;
  input.maxLength = 4_000;
  input.placeholder = status.configured === false ? "请先在翻译设置中配置 DeepSeek" : "问一个简短的问题…";
  input.disabled = status.configured === false;
  input.setAttribute("aria-label", "询问小序");
  input.value = String(options.prompt || "").slice(0, 4_000);
  const actions = document.createElement("div");
  actions.className = "companion-ai-actions";
  const ask = document.createElement("button");
  ask.type = "submit";
  ask.dataset.actionId = "companion.ai.ask";
  ask.className = "primary-button compact-button";
  ask.textContent = "询问";
  ask.disabled = status.configured === false;
  const summary = document.createElement("button");
  summary.type = "button";
  summary.dataset.actionId = "companion.ai.summarize";
  summary.className = "secondary-button compact-button";
  summary.textContent = "总结本页";
  summary.disabled = status.configured === false;
  const explain = document.createElement("button");
  explain.type = "button";
  explain.dataset.actionId = "companion.ai.explain-selection";
  explain.className = "secondary-button compact-button";
  explain.textContent = "解释选中文字";
  explain.disabled = status.configured === false;
  actions.append(ask, summary, explain);
  const result = document.createElement("div");
  result.className = "companion-ai-result";
  result.textContent = companionAIResult || (status.configured === false ? "DeepSeek 未配置；天气、专注和本地健康提醒仍可正常使用。" : "对话会保存在个人空间，切换网站或下次打开小序时继续显示。 ");
  const resultActions = document.createElement("div");
  resultActions.className = "companion-ai-result-actions";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "text-button";
  copy.textContent = "复制";
  copy.disabled = !companionAIResult;
  copy.addEventListener("click", () => void navigator.clipboard.writeText(companionAIResult));
  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "text-button";
  clear.textContent = "清除";
  clear.addEventListener("click", () => { companionAIResult = ""; companionSummaryId = null; result.textContent = "当前结果已清除；对话记录仍保存在个人空间。"; copy.disabled = true; createTask.disabled = true; createTimeline.disabled = true; });
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "text-button";
  cancel.textContent = "取消请求";
  cancel.hidden = true;
  cancel.addEventListener("click", () => { if (companionAIRequestId) void window.siteNest?.cancelCompanionAI?.(companionAIRequestId); });
  const createTask = document.createElement("button");
  createTask.type = "button";
  createTask.className = "text-button";
  createTask.textContent = "生成日程草稿";
  createTask.dataset.actionId = "task.quick-create";
  createTask.disabled = !companionAIResult;
  createTask.addEventListener("click", () => {
    if (dom.taskModal.getAttribute("aria-busy") === "true") return;
    if (companionSummaryId) { void requestCompanionSummaryDraft("task"); return; }
    openTaskModal();
    dom.taskWorkspace.value = "personal";
    dom.taskTitle.value = companionAIResult.split(/\r?\n/).find((line) => line.trim())?.replace(/^#+\s*/, "").slice(0, 120) || "小序建议";
    dom.taskNotes.value = companionAIResult.slice(0, 5_000);
  });
  const createTimeline = document.createElement("button");
  createTimeline.type = "button";
  createTimeline.className = "text-button";
  createTimeline.textContent = "保存为个人记录";
  createTimeline.dataset.actionId = "timeline.quick-create";
  createTimeline.disabled = !companionAIResult;
  createTimeline.addEventListener("click", () => {
    if (companionSummaryId) { void requestCompanionSummaryDraft("timeline"); return; }
    openTimelineEventModal(null, {
      title: companionAIResult.split(/\r?\n/).find((line) => line.trim())?.replace(/^#+\s*/, "").slice(0, 160) || "小序记录",
      summary: companionAIResult.slice(0, 5_000),
      workspaceId: "personal",
      trackId: "personal",
      sourceType: "manual",
    });
  });
  resultActions.append(createTask, createTimeline, copy, clear, cancel);
  const run = async (operation) => {
    companionAIRequestId = companionAIRequestIdForNow();
    companionSummaryId = null;
    companionAIResult = "";
    createTask.disabled = true;
    createTimeline.disabled = true;
    copy.disabled = true;
    ask.disabled = true;
    summary.disabled = true;
    explain.disabled = true;
    cancel.hidden = false;
    result.textContent = "小序正在处理…";
    let response;
    if (operation === "ask") response = await window.siteNest?.askCompanion?.(companionAIRequestId, input.value);
    if (operation === "summary") response = await window.siteNest?.summarizeCompanionPage?.(companionAIRequestId);
    if (operation === "explain") response = await window.siteNest?.explainCompanionSelection?.();
    companionAIRequestId = null;
    cancel.hidden = true;
    ask.disabled = status.configured === false;
    summary.disabled = status.configured === false;
    explain.disabled = status.configured === false;
    if (response?.ok) {
      companionSummaryId = response.value?.summaryId || null;
      companionAIResult = response.value?.answer || (operation === "explain" ? "解释已显示在网页选区旁。" : "已完成");
      result.textContent = companionAIResult;
      copy.disabled = !companionAIResult;
      createTask.disabled = !companionAIResult;
      createTimeline.disabled = !companionAIResult;
    } else {
      result.textContent = response?.error?.message || "请求未完成";
      showToast("小序请求未完成", response?.error?.message || "请稍后重试", "error");
    }
  };
  form.addEventListener("submit", (event) => { event.preventDefault(); void run("ask"); });
  summary.addEventListener("click", () => void run("summary"));
  explain.addEventListener("click", () => void run("explain"));
  form.append(input, actions);
  dom.companionContent.append(form, result, resultActions);
  if (options.autoSubmit && input.value.trim() && status.configured !== false) form.requestSubmit();
}

async function loadCompanionAssistant() {
  const status = await window.siteNest?.getCompanionAIStatus?.();
  renderCompanionAssistant(status || { configured: false });
}

async function requestCompanionSummaryDraft(kind) {
  try {
    const response = await window.siteNest.openCompanionSummaryDraft(companionSummaryId, kind);
    if (!response?.ok) throw new Error(response?.error?.message || "无法打开草稿");
  } catch (error) { showToast("无法打开总结草稿", error?.message || "请重新总结", "error"); }
}

function openCompanionDraft(payload = {}) {
  const draft = payload.draft || {};
  if (payload.kind === "timeline") {
    if (dom.timelineEventModal.getAttribute("aria-busy") === "true") return;
    openTimelineEventModal(null, { ...draft, workspaceId: "personal", trackId: "personal" });
    dom.timelineEventModalTitle.textContent = "保存网页总结为个人记录";
  } else if (payload.kind === "task") {
    if (dom.taskModal.getAttribute("aria-busy") === "true") return;
    openTaskModal();
    dom.taskWorkspace.value = "personal";
    dom.taskTitle.value = draft.title || "网页日程";
    dom.taskNotes.value = draft.notes || "";
    dom.taskModalTitle.textContent = "网页总结日程草稿 · 请确认时间";
    renderTaskDayPreview({ scrollToDraft: true });
  }
}

async function askCompanionFromQuickBox() {
  const prompt = dom.companionQuickAskInput.value.trim();
  if (!prompt || !companionEnabled()) return;
  setCompanionPanelOpen(true, "assistant");
  const status = await window.siteNest?.getCompanionAIStatus?.() || { configured: false };
  renderCompanionAssistant(status, { prompt, autoSubmit: status.configured !== false });
  if (status.configured === false) {
    showToast("DeepSeek 尚未配置", "公开设置可以同步，但 API Key 需要在本机安全配置", "error");
    return;
  }
  dom.companionQuickAskInput.value = "";
}

async function summarizeCurrentPageWithCompanion() {
  showToast("小序交互暂未开放", "当前只保留状态图标，提问与总结内容等待确认");
}

function setCompanionPanelOpen() {
  activeRightPanel = activeRightPanel === "companion" ? null : activeRightPanel;
  dom.browserContent.classList.remove("is-companion-panel-open");
  requestAnimationFrame(() => requestAnimationFrame(syncBrowserBounds));
}

async function rememberContextAssistantCollapsed(collapsed) {
  appState.uiSettings = {
    ...(appState.uiSettings || {}),
    contextAssistantCollapsed: Boolean(collapsed),
  };
  if (typeof window.siteNest?.updateUiSettings !== "function") return;
  try {
    const result = await window.siteNest.updateUiSettings({
      contextAssistantCollapsed: Boolean(collapsed),
    });
    if (result?.state) appState = result.state;
  } catch (error) {
    showToast("无法保存助手状态", error?.message || "请稍后重试", "error");
  }
}

let browserLoadNoticeTimer = null;
let browserLoadNoticeKey = "";

function renderBrowserSiteNotice() {
  window.clearTimeout(browserLoadNoticeTimer);
  browserLoadNoticeTimer = null;
  const model = window.QiyeBrowserLoadFeedback.feedback(browserSnapshot);
  const key = JSON.stringify([browserSnapshot.activeTabId, model]);
  if (key !== browserLoadNoticeKey) {
    browserLoadNoticeKey = key;
    dom.browserSiteNotice.replaceChildren();
    if (model) {
      const copy = document.createElement("div");
      copy.className = "browser-site-notice-copy";
      const title = document.createElement("strong");
      title.textContent = model.title;
      const detail = document.createElement("span");
      detail.textContent = model.detail;
      copy.append(title, detail);
      const actions = document.createElement("div");
      actions.className = "browser-site-notice-actions";
      for (const action of model.actions) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.browserRecovery = action;
        button.textContent = action === "reload" ? "重新加载" : action === "stop" ? "停止加载" : "外部浏览器打开";
        button.addEventListener("click", async () => {
          button.disabled = true;
          try { await window.siteNest.browserAction(action); }
          catch { showToast("操作未完成", "请稍后重试", "error"); }
          finally { button.disabled = false; }
        });
        actions.append(button);
      }
      dom.browserSiteNotice.append(copy, actions);
    }
    dom.browserSiteNotice.hidden = !model;
    dom.browserPage.classList.toggle("has-site-notice", Boolean(model));
    // This row lives outside the native WebContentsView. Move the native view
    // immediately as the row opens, rather than paint an obscured shell overlay.
    if (dom.browserPage.classList.contains("is-visible")) {
      const bounds = browserBounds();
      lastBrowserBoundsKey = `${bounds.x}:${bounds.y}:${bounds.width}:${bounds.height}`;
      window.siteNest?.setBrowserBounds(bounds);
    }
  }
  if (!model && browserSnapshot.hasOpenPage && browserSnapshot.loading && Number.isFinite(browserSnapshot.loadStartedAt)) {
    browserLoadNoticeTimer = window.setTimeout(renderBrowserSiteNotice,
      Math.max(1, window.QiyeBrowserLoadFeedback.SLOW_LOAD_MS - (Date.now() - browserSnapshot.loadStartedAt)));
  }
}

function handleBrowserState(next = {}) {
  const nextWorkspaceId = String(next.workspaceId || activeWorkspaceId());
  if (nextWorkspaceId !== activeWorkspaceId()) return;
  const normalized = normalizeWorkspaceBrowserState(next, nextWorkspaceId);
  const previousUrl = browserSnapshot.url;
  browserSnapshot = { ...browserSnapshot, ...normalized };
  renderBrowserSiteNotice();
  appState.tabGroups = [
    ...(appState.tabGroups || []).filter((group) => group.workspaceId !== nextWorkspaceId),
    ...normalized.tabGroups,
  ];
  if (previousUrl && normalized.url && previousUrl !== normalized.url) {
    renderPageResources({ items: [], detecting: false });
  }
  appState.workspaceBrowserStates = {
    ...(appState.workspaceBrowserStates || {}),
    [nextWorkspaceId]: {
      ...(appState.workspaceBrowserStates?.[nextWorkspaceId] || {}),
      activeSiteId: normalized.siteId,
      activeTabId: normalized.activeTabId,
      tabs: normalized.tabs,
      currentURL: normalized.currentURL,
      updatedAt: new Date().toISOString(),
    },
  };
  renderBrowserTabs(normalized);
  void refreshBrowserExtensionActions();
  renderCurrentSessions();

  if (!normalized.hasOpenPage) {
    if (normalized.tabs.length && dom.browserPage.classList.contains("is-visible")) {
      setPageActionPanelOpen(false);
      currentSite = null;
      currentRoute = "browser-tabs";
      window.siteNest?.hideBrowser();
      dom.siteLoginButton.classList.add("is-hidden");
      dom.repairNetworkButton.classList.add("is-hidden");
      dom.resetNodeSeekSession.classList.add("is-hidden");
      dom.repairSapSession.classList.add("is-hidden");
      updateActiveNavigation();
    } else if (!normalized.tabs.length && dom.browserPage.classList.contains("is-visible")) {
      clearWorkspaceBrowserPresentation(nextWorkspaceId, { showEmpty: true });
      renderAll();
    }
    renderCompanionShell();
    return;
  }

  if (dom.browserPage.classList.contains("is-visible")) {
    const matchingSite = siteForWorkspaceBrowserState(normalized);
    if (matchingSite && siteWorkspaceId(matchingSite) === nextWorkspaceId) {
      currentSite = matchingSite;
      currentRoute = `site:${matchingSite.id}`;
      dom.browserSiteLogo.textContent = matchingSite.shortName || shortName(matchingSite.name);
      dom.browserSiteLogo.style.setProperty(
        "--site-color",
        matchingSite.color || colorFromString(matchingSite.url),
      );
      dom.browserSiteName.textContent = matchingSite.name || hostFromUrl(matchingSite.url);
    }
    if (
      currentZohoTicketId() &&
      appState.uiSettings?.contextAssistantCollapsed !== true &&
      !pageActionPanelOpen
    ) {
      setPageActionPanelOpen(true);
    }
  }
  const currentHost = hostFromUrl(browserSnapshot.url);
  dom.browserBack.disabled = !browserSnapshot.canGoBack;
  dom.browserForward.disabled = !browserSnapshot.canGoForward;
  dom.addressField.classList.toggle("is-loading", Boolean(browserSnapshot.loading));
  if (document.activeElement !== dom.addressInput && browserSnapshot.url) {
    dom.addressInput.value = browserSnapshot.url;
  }
  dom.zoomLabel.textContent = `${Math.round((browserSnapshot.zoomFactor || 1) * 100)}%`;
  const securityState = browserSnapshot.securityState || "unknown";
  const securityLabel = securityState === "secure"
    ? "HTTPS"
    : securityState === "insecure"
      ? "不安全"
      : "安全状态";
  dom.browserSecurityLabel.textContent = securityLabel;
  dom.browserSecurityNote.title = securityState === "secure"
    ? "当前页面使用 HTTPS；登录 Cookie 仍只保存在栖页浏览身份中"
    : securityState === "insecure"
      ? "当前页面未使用 HTTPS，请勿输入敏感信息"
      : "暂时无法判断当前页面的连接安全状态";
  dom.browserSecurityNote.classList.toggle("is-insecure", securityState === "insecure");
  const securityIcon = dom.browserSecurityNote.querySelector("[data-icon]");
  if (securityIcon) {
    securityIcon.dataset.icon = securityState === "insecure" ? "alert" : "lock";
    securityIcon.dataset.iconMounted = "true";
    securityIcon.innerHTML = iconMarkup(securityIcon.dataset.icon);
  }
  dom.browserSiteName.title = browserSnapshot.title || currentSite?.name || "";
  dom.browserSiteStatus.textContent = browserSnapshot.error
    ? "加载失败"
    : browserSnapshot.loading
      ? "正在加载页面"
      : "已连接";
  dom.browserSiteStatus.title = browserSnapshot.error || dom.browserSiteStatus.textContent;
  dom.browserReload.title = browserSnapshot.loading ? "停止加载" : "刷新";
  dom.browserReload.replaceChildren(
    createIconElement(browserSnapshot.loading ? "close" : "reload"),
  );
  dom.siteLoginButton.classList.toggle("is-hidden", currentHost !== "nodeseek.com");
  dom.repairNetworkButton.classList.toggle(
    "is-hidden",
    browserSnapshot.siteIssue !== "nodeseek-network",
  );
  dom.resetNodeSeekSession.classList.toggle(
    "is-hidden",
    !["nodeseek-network", "nodeseek-challenge"].includes(browserSnapshot.siteIssue),
  );
  dom.repairSapSession.classList.toggle(
    "is-hidden",
    browserSnapshot.siteIssue !== "sap-auth-state",
  );
  if (pageActionPanelOpen) {
    window.clearTimeout(pageActionRefreshTimer);
    pageActionRefreshTimer = window.setTimeout(() => void refreshPageActions(), 180);
  }
  renderCompanionShell();
}

function bindEvents() {
  dom.sidebarToolsToggle?.addEventListener("click", () => {
    const rail = dom.appShell.classList.contains("is-sidebar-collapsed");
    if (rail) applySidebarCollapsed(false);
    sidebarToolsPreference.expanded = rail || !sidebarToolsPreference.expanded;
    saveSidebarToolsPreference();
    renderSidebarTools();
  });
  document.querySelectorAll("[data-pin-tool]").forEach((button) => button.addEventListener("click", () => {
    const route = button.dataset.pinTool;
    if (!SIDEBAR_TOOL_ROUTES.includes(route)) return;
    const pinned = sidebarToolsPreference.pinned.includes(route);
    sidebarToolsPreference.pinned = pinned ? sidebarToolsPreference.pinned.filter((item) => item !== route) : [...sidebarToolsPreference.pinned, route];
    saveSidebarToolsPreference();
    renderSidebarTools();
    if (pinned && !sidebarToolsPreference.expanded) dom.sidebarToolsToggle.focus();
    else button.focus();
  }));
  dom.siteTodayTasks?.addEventListener("click", () => { currentTaskView = "week"; navigateTo("plan"); });
  window.siteNest?.onMediaLibraryChanged?.(scheduleSidebarMediaStatus);
  dom.globalCompanionTrigger?.addEventListener("click", async () => {
    const trigger = dom.globalCompanionTrigger;
    trigger.disabled = true;
    try {
      if (!dom.browserPage.classList.contains("is-visible")) { navigateTo("conversations"); return; }
      const result = await window.siteNest?.toggleCompanionPagePanel?.();
      if (result?.ok) { companionHeaderReminder = ""; renderCompanionHeader(); }
      else if (result?.reason === "no-page") {
        navigateTo("conversations");
      } else showToast("小序暂时无法展开", "请等页面加载完成后再试", "error");
    } catch (error) { showToast("小序暂时无法展开", error?.message || "请稍后重试", "error"); }
    finally { trigger.disabled = false; }
  });
  window.siteNest?.onCompanionAIActivity?.((value) => { companionHeaderBusy = value?.busy === true; renderCompanionHeader(); });
  bindBackgroundColor();
  dom.globalSearchTrigger.addEventListener("click", () => openGlobalSearchPalette());
  dom.closeGlobalSearch.addEventListener("click", () => closeGlobalSearchPalette());
  dom.globalSearchPalette.addEventListener("mousedown", (event) => {
    if (event.target === dom.globalSearchPalette) closeGlobalSearchPalette();
  });
  dom.globalSearchInput.addEventListener("input", () => {
    invalidateGlobalSearch();
    if (!globalSearchComposing) globalSearchDebounceTimer = window.setTimeout(() => void refreshGlobalSearch(), 120);
  });
  dom.globalSearchInput.addEventListener("compositionstart", () => {
    globalSearchComposing = true;
    invalidateGlobalSearch();
  });
  dom.globalSearchInput.addEventListener("compositionend", () => {
    globalSearchComposing = false;
    invalidateGlobalSearch();
    globalSearchDebounceTimer = window.setTimeout(() => void refreshGlobalSearch(), 120);
  });
  dom.globalSearchInput.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229 || globalSearchComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!globalSearchItems.length) return;
      const delta = event.key === "ArrowDown" ? 1 : -1;
      globalSearchSelectedIndex = (globalSearchSelectedIndex + delta + globalSearchItems.length) % globalSearchItems.length;
      updateGlobalSearchSelection();
      dom.globalSearchResults.querySelector(`[data-search-result-index="${globalSearchSelectedIndex}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      void executeGlobalSearchItem();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeGlobalSearchPalette();
    }
  });
  dom.globalSearchEngine.addEventListener("change", () => {
    invalidateGlobalSearch();
    void refreshGlobalSearch();
  });
  document.querySelectorAll(".workspace-search-form").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = form.querySelector("input");
      if (input?.value.trim()) openGlobalSearchPalette(input.value.trim());
    });
  });
  dom.browserEmptySearchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void openGeneralInput(dom.browserEmptySearchInput.value, { disposition: "current" });
  });
  dom.settingsSectionSelect.addEventListener("change", () => showSettingsSection(dom.settingsSectionSelect.value));
  dom.settingsSearchInput.addEventListener("input", renderSettingsSearchResults);
  dom.refreshUIActionAudit?.addEventListener("click", () => void loadUIActionAudit());
  document.querySelectorAll("[data-open-content-tags]").forEach((button) => {
    button.addEventListener("click", () => void openContentTagSettings());
  });
  dom.addContentTagButton.addEventListener("click", () => openContentTagModal());
  dom.addContentTagGroupButton.addEventListener("click", () => openContentTagGroupModal());
  dom.mergeContentTagsButton.addEventListener("click", openContentTagMergeModal);
  dom.undoContentTagMergeButton.addEventListener("click", async () => {
    if (!window.confirm("撤销最近一次内容标签合并？\n\n标签、明确别名和对象引用将恢复到合并前；合并后另行修改过的关联不会被强制覆盖。")) return;
    dom.undoContentTagMergeButton.disabled = true;
    try {
      applyContentTagSnapshot(await callContentTagApi("undoMerge"));
      showToast("已撤销最近合并", "标签与引用已恢复");
    } catch (error) {
      showToast("无法撤销标签合并", error?.message || "关联可能已在合并后发生变化", "error");
      renderContentTags();
    }
  });
  dom.contentTagGroupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = event.submitter || dom.contentTagGroupForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await applyContentTagMutation("saveGroup", {
        id: dom.contentTagGroupId.value || undefined,
        name: dom.contentTagGroupName.value.trim(),
        iconKey: dom.contentTagGroupIcon.value,
        sortOrder: Number(dom.contentTagGroupSortOrder.value) || 0,
      }, dom.contentTagGroupId.value ? "标签分组已更新" : "标签分组已创建");
      closeModal(dom.contentTagGroupModal);
    } catch (error) {
      showToast("无法保存标签分组", error?.message || "请检查分组名称", "error");
    } finally { submit.disabled = false; }
  });
  dom.deleteContentTagGroupButton.addEventListener("click", async () => {
    const group = activeContentTagGroups().find((item) => item.id === dom.contentTagGroupId.value);
    if (!group || !window.confirm(`删除分组“${group.name}”？\n\n组内标签会变为未分组，不会删除标签或对象引用。`)) return;
    dom.deleteContentTagGroupButton.disabled = true;
    try {
      await applyContentTagMutation("deleteGroup", group.id, "标签分组已删除");
      closeModal(dom.contentTagGroupModal);
    } catch (error) {
      showToast("无法删除标签分组", error?.message || "请稍后重试", "error");
    } finally { dom.deleteContentTagGroupButton.disabled = false; }
  });
  dom.contentTagForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = event.submitter || dom.contentTagForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await applyContentTagMutation("saveTag", {
        id: dom.contentTagId.value || undefined,
        canonicalName: dom.contentTagName.value.trim(),
        groupId: dom.contentTagGroup.value || null,
        iconKey: "tag",
        accentKey: dom.contentTagAccent.value,
        description: dom.contentTagDescription.value,
      }, dom.contentTagId.value ? "内容标签已更新" : "内容标签已创建");
      closeModal(dom.contentTagModal);
    } catch (error) {
      showToast("无法保存内容标签", error?.message || "标签名称可能已存在", "error");
    } finally { submit.disabled = false; }
  });
  dom.deleteContentTagButton.addEventListener("click", async () => {
    const tag = activeContentTags().find((item) => item.id === dom.contentTagId.value);
    if (!tag) return;
    const references = contentTagReferenceSummary(tag.id);
    const detail = references.objectCount ? `\n\n当前有 ${references.objectCount} 个对象引用；若接口拒绝删除，请先合并或移除引用。` : "";
    if (!window.confirm(`删除内容标签“${tag.canonicalName}”？${detail}`)) return;
    dom.deleteContentTagButton.disabled = true;
    try {
      await applyContentTagMutation("deleteTag", tag.id, "内容标签已删除");
      closeModal(dom.contentTagModal);
    } catch (error) {
      showToast("无法删除内容标签", error?.message || "请先处理引用对象", "error");
    } finally { dom.deleteContentTagButton.disabled = false; }
  });
  dom.contentTagAliasForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = event.submitter || dom.contentTagAliasForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await applyContentTagMutation("saveAlias", {
        id: dom.contentTagAliasId.value || undefined,
        tagId: dom.contentTagAliasTag.value,
        alias: dom.contentTagAliasName.value.trim(),
      }, dom.contentTagAliasId.value ? "明确别名已更新" : "明确别名已添加");
      closeModal(dom.contentTagAliasModal);
    } catch (error) {
      showToast("无法保存明确别名", error?.message || "别名可能已存在", "error");
    } finally { submit.disabled = false; }
  });
  dom.deleteContentTagAliasButton.addEventListener("click", async () => {
    const alias = contentTagState.aliases.find((item) => item.id === dom.contentTagAliasId.value);
    if (!alias || !window.confirm(`删除明确别名“${alias.alias}”？`)) return;
    dom.deleteContentTagAliasButton.disabled = true;
    try {
      await applyContentTagMutation("deleteAlias", alias.id, "明确别名已删除");
      closeModal(dom.contentTagAliasModal);
    } catch (error) {
      showToast("无法删除明确别名", error?.message || "请稍后重试", "error");
    } finally { dom.deleteContentTagAliasButton.disabled = false; }
  });
  dom.contentTagMergeTarget.addEventListener("change", syncContentTagMergeSources);
  dom.previewContentTagMergeButton.addEventListener("click", async () => {
    const input = selectedContentTagMergeInput();
    if (!input.sourceTagIds.length) {
      showToast("请选择来源标签", "至少选择一个要合并的标签", "error");
      return;
    }
    dom.previewContentTagMergeButton.disabled = true;
    try {
      pendingContentTagMergePreview = await callContentTagApi("previewMerge", input);
      renderContentTagMergePreview(pendingContentTagMergePreview);
    } catch (error) {
      resetContentTagMergePreview();
      showToast("无法预览标签合并", error?.message || "请检查标签选择", "error");
    } finally { dom.previewContentTagMergeButton.disabled = false; }
  });
  dom.confirmContentTagMerge.addEventListener("change", () => {
    dom.executeContentTagMergeButton.disabled = !dom.confirmContentTagMerge.checked || !pendingContentTagMergePreview;
  });
  dom.contentTagMergeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = selectedContentTagMergeInput();
    if (!pendingContentTagMergePreview || !dom.confirmContentTagMerge.checked) return;
    const expectedSources = JSON.stringify([...(pendingContentTagMergePreview.sourceTagIds || [])].sort());
    if (pendingContentTagMergePreview.targetTagId !== input.targetTagId || expectedSources !== JSON.stringify([...input.sourceTagIds].sort())) {
      resetContentTagMergePreview();
      showToast("标签选择已改变", "请重新预览影响范围", "error");
      return;
    }
    const targetName = pendingContentTagMergePreview.targetTag?.canonicalName || "目标标签";
    if (!window.confirm(`最后确认：将所选标签合并到“${targetName}”？\n\n将改写 ${pendingContentTagMergePreview.affectedObjectCount || 0} 个对象，可在标签管理页撤销最近一次合并。`)) return;
    dom.executeContentTagMergeButton.disabled = true;
    try {
      applyContentTagSnapshot(await callContentTagApi("merge", input));
      closeModal(dom.contentTagMergeModal);
      showToast("内容标签已合并", `目标标签：${targetName}`);
    } catch (error) {
      showToast("无法合并内容标签", error?.message || "引用可能已发生变化，请重新预览", "error");
    } finally { dom.executeContentTagMergeButton.disabled = false; }
  });
  dom.contentObjectTagsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = event.submitter || dom.contentObjectTagsForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    const input = {
      objectType: dom.contentObjectTagType.value,
      objectId: dom.contentObjectTagId.value,
      tagIds: tagIdsForPicker("object"),
    };
    try {
      const result = await callContentTagApi("setObjectTags", input);
      const object = result?.object || result?.item;
      if (input.objectType === "userScript") {
        userScriptState.scripts = userScriptState.scripts.map((script) => script.id === input.objectId
          ? { ...script, tagIds: object?.tagIds || input.tagIds }
          : script);
        renderUserScripts();
      }
      if (result?.contentTags || result?.tags || result?.snapshot || result?.state?.contentTags) applyContentTagSnapshot(result);
      else await loadContentTags({ silent: true });
      closeModal(dom.contentObjectTagsModal);
      showToast("对象标签已保存", `${input.tagIds.length} 个内容标签`);
    } catch (error) {
      showToast("无法保存对象标签", error?.message || "请稍后重试", "error");
    } finally { submit.disabled = false; }
  });
  dom.defaultSearchEngineSelect.addEventListener("change", async () => {
    try {
      applySearchSnapshot(await window.siteNest.updateSearchSettings({ defaultSearchEngineId: dom.defaultSearchEngineSelect.value }));
      showToast("默认搜索引擎已更新", searchEngineById().name);
    } catch (error) {
      renderSearchEngineControls();
      showToast("无法保存搜索引擎", error?.message || "请稍后重试", "error");
    }
  });
  dom.saveSearchHistorySetting.addEventListener("change", async () => {
    try {
      applySearchSnapshot(await window.siteNest.updateSearchSettings({ saveSearchHistory: dom.saveSearchHistorySetting.checked }));
    } catch (error) {
      renderSearchEngineControls();
      showToast("无法保存历史设置", error?.message || "请稍后重试", "error");
    }
  });
  dom.clearSearchHistoryButton.addEventListener("click", async () => {
    if (!searchState.history.length || !window.confirm("清除全部本机搜索历史？\n\n不会删除浏览会话、站点或 Chrome 书签。")) return;
    applySearchSnapshot(await window.siteNest.clearSearchHistory());
    showToast("搜索历史已清除", "站点、书签与浏览会话未受影响");
  });
  dom.openGoogleSyncSettings.addEventListener("click", () => {
    setGoogleSyncPopoverOpen(true);
  });
  dom.toggleZohoConfig.addEventListener("click", () => toggleZohoConfigForm());
  dom.translationShortPronunciation.addEventListener("change", () => {
    dom.translationShortPronunciationMax.disabled = dom.translationShortPronunciation.value === "off";
  });
  window.addEventListener("popstate", () => {
    const parsed = parseSettingsRoute(window.location.hash.slice(1));
    if (parsed) {
      navigateTo("settings", { pushHistory: false, section: parsed.section, panel: parsed.panel });
    }
  });

  dom.appWorkspace.addEventListener("transitionend", (event) => {
    if (event.target === dom.appWorkspace && event.propertyName === "grid-template-columns") {
      syncBrowserBounds();
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest("#appContextMenu")) closeSiteContextMenu({ restoreFocus: false });
    if (googleSyncPopoverOpen && !event.target.closest("#googleSyncArea")) {
      setGoogleSyncPopoverOpen(false);
    }

    const workspaceButton = event.target.closest("[data-workspace-id]");
    if (workspaceButton) void switchWorkspace(workspaceButton.dataset.workspaceId);

    const routeButton = event.target.closest("[data-route]");
    if (routeButton) navigateTo(routeButton.dataset.route);

    const closeButton = event.target.closest("[data-close-modal]");
    if (closeButton) {
      const modal = document.getElementById(closeButton.dataset.closeModal);
      if (modal) void window.QiyeModals.requestClose(modal);
    }

    const openUrlButton = event.target.closest("[data-open-url]");
    if (openUrlButton) {
      void openSite({
        id: `shortcut:${openUrlButton.dataset.openUrl}`,
        name: openUrlButton.dataset.openName || hostFromUrl(openUrlButton.dataset.openUrl),
        shortName: shortName(openUrlButton.dataset.openName),
        url: openUrlButton.dataset.openUrl,
        color: openUrlButton.dataset.openColor || colorFromString(openUrlButton.dataset.openUrl),
        openMode: "internal",
      });
    }
  });

  dom.sidebarToggle.addEventListener("click", () => {
    applySidebarCollapsed(!dom.appShell.classList.contains("is-sidebar-collapsed"));
  });
  dom.currentSessionList.addEventListener("pointerdown", beginCurrentSessionPointer, true);
  window.addEventListener("pointerup", finishCurrentSessionPointer, true);
  window.addEventListener("pointercancel", finishCurrentSessionPointer, true);
  window.addEventListener("blur", finishCurrentSessionPointer);
  document.addEventListener("dragstart", finishCurrentSessionPointer, true);
  dom.sessionScopeToggle.addEventListener("click", async () => {
    const next = appState.uiSettings?.sessionVisibility === "workspace" ? "all" : "workspace";
    try {
      const result = await window.siteNest.updateUiSettings({ sessionVisibility: next });
      appState = result.state || { ...appState, uiSettings: result.uiSettings };
      renderAll();
    } catch (error) {
      showToast("无法保存会话显示设置", error?.message || "请稍后重试", "error");
    }
  });
  dom.sessionVisibilitySetting.addEventListener("change", async () => {
    const sessionVisibility = dom.sessionVisibilitySetting.checked ? "workspace" : "all";
    try {
      const result = await window.siteNest.updateUiSettings({ sessionVisibility });
      appState = result.state || { ...appState, uiSettings: result.uiSettings };
      renderAll();
    } catch (error) {
      dom.sessionVisibilitySetting.checked = !dom.sessionVisibilitySetting.checked;
      showToast("无法保存会话显示设置", error?.message || "请稍后重试", "error");
    }
  });
  dom.popupPolicyForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    let hostnamePattern;
    try {
      hostnamePattern = normalizePopupHostnameInput(dom.popupPolicyHost.value);
    } catch (error) {
      showToast("域名规则无效", error?.message || "请检查域名", "error");
      return;
    }
    const policy = {
      hostnamePattern,
      mode: dom.popupPolicyMode.value,
      preserveOpener: dom.popupPolicyPreserveOpener.checked,
      allowPost: dom.popupPolicyAllowPost.checked,
      allowedRedirectOrigins: [],
    };
    const next = [
      ...popupPolicies().filter((item) => item.hostnamePattern !== hostnamePattern),
      policy,
    ];
    try {
      const result = await window.siteNest.updateUiSettings({ sitePopupPolicies: next });
      appState = result.state || { ...appState, uiSettings: result.uiSettings };
      dom.popupPolicyForm.reset();
      dom.popupPolicyMode.value = "popup";
      dom.popupPolicyPreserveOpener.checked = true;
      renderPopupPolicies();
      showToast("弹窗规则已保存", hostnamePattern);
    } catch (error) {
      showToast("无法保存弹窗规则", error?.message || "请稍后重试", "error");
    }
  });
  dom.saveBrowserMemorySettings.addEventListener("click", async () => {
    const feedback = settingsFormActions.get('memory');
    if (!feedback.begin()) return;
    const browserMemory = {
      mode: dom.browserMemoryMode.value,
      inactiveMinutes: Number(dom.browserMemoryInactiveMinutes.value),
    };
    try {
      const result = await window.siteNest.updateUiSettings({ browserMemory });
      appState = result.state || { ...appState, uiSettings: result.uiSettings };
      browserLifecycleState = { ...browserLifecycleState, settings: appState.uiSettings?.browserMemory || browserMemory };
      renderBrowserMemorySettings(browserLifecycleState, true);
      feedback.saved();
      showToast("网页内存设置已保存", BROWSER_MEMORY_LABELS[browserMemory.mode] || "标准");
      void loadBrowserLifecycle();
    } catch (error) {
      feedback.failed(error, { fallback: '网页内存设置保存未完成' });
    }
  });
  dom.refreshBrowserResources.addEventListener("click", () => void refreshBrowserResources());
  document.addEventListener("visibilitychange", syncBrowserResourcePolling);
  dom.planAddTaskButton.addEventListener("click", () => {
    if (currentTaskView === "timeline") openTimelineEventModal();
    else if (currentTaskView === "habits") openHabitModal();
    else openTaskModal();
  });
  dom.planViewTabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-task-view]");
    if (!button) return;
    currentTaskView = button.dataset.taskView;
    if (currentTaskView === "timeline" && ["work", "personal"].includes(appState.activeWorkspaceId)) {
      const trackId = appState.activeWorkspaceId;
      if (timelineState.settings.selectedTrackId !== trackId) {
        void setTimelineSettings({ selectedTrackId: trackId, lastTrackId: trackId });
      }
    }
    renderPlan();
  });
  dom.habitAddButton?.addEventListener("click", () => openHabitModal());
  dom.openUsageDetails?.addEventListener("click", () => {
    usageDetailsVisible = true;
    currentTaskView = "habits";
    navigateTo("plan");
    renderPlan();
    dom.usageDetailCard?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  dom.openUsageTrackButton?.addEventListener("click", () => {
    usageDetailsVisible = !usageDetailsVisible;
    renderUsage();
  });
  dom.usageTrackingToggle?.addEventListener("change", async () => {
    try {
      applyHabitSnapshot(await window.siteNest.updateUsageSettings({ enabled: dom.usageTrackingToggle.checked }));
      showToast(dom.usageTrackingToggle.checked ? "使用统计已开启" : "使用统计已关闭", "只记录前台有效使用，不记录输入内容");
    } catch (error) {
      dom.usageTrackingToggle.checked = !dom.usageTrackingToggle.checked;
      showToast("无法更新使用统计", error?.message || "请稍后重试", "error");
    }
  });
  dom.clearUsageStats?.addEventListener("click", async () => {
    if (!window.confirm("清除全部栖页使用统计？此操作不会删除日程、习惯或坚持星。")) return;
    try {
      applyHabitSnapshot(await window.siteNest.clearUsageStats());
      showToast("使用统计已清除", "习惯打卡与坚持星未受影响");
    } catch (error) {
      showToast("无法清除使用统计", error?.message || "请稍后重试", "error");
    }
  });
  dom.habitFrequency?.addEventListener("change", syncHabitFrequencyFields);
  dom.habitTargetType?.addEventListener("change", syncHabitTargetFields);
  dom.habitForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (dom.habitModal.getAttribute("aria-busy") === "true") return;
    const payload = habitFormPayload();
    if (!payload.name || !payload.startDate) return;
    await runRecordFormOperation(dom.habitModal, dom.habitForm, {
      label: "长期目标", write: () => payload.id ? window.siteNest.updateHabit(payload) : window.siteNest.addHabit(payload),
      written: snapshot => { dom.habitId.value = snapshot.habit?.id || payload.id || ""; },
      apply: applyHabitSnapshot, title: payload.id ? "长期目标已更新" : "长期目标已创建", detail: payload.name,
    });
  });
  dom.deleteHabitButton?.addEventListener("click", async () => {
    if (dom.habitModal.getAttribute("aria-busy") === "true") return;
    const habit = habitForId(dom.habitId.value);
    if (!habit || !window.confirm(`删除长期目标“${habit.name}”？历史打卡与坚持星会保留，可通过数据恢复。`)) return;
    await runRecordFormOperation(dom.habitModal, dom.habitForm, {
      label: "长期目标", removing: true, write: () => window.siteNest.deleteHabit(habit.id),
      apply: applyHabitSnapshot, title: "长期目标已删除", detail: habit.name,
    });
  });
  dom.habitCheckInForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (dom.habitCheckInModal.getAttribute("aria-busy") === "true") return;
    const habit = habitForId(dom.habitCheckInHabitId.value);
    if (!habit) return;
    const payload = {
      id: dom.habitCheckInDate.dataset.checkInId || undefined,
      habitId: habit.id,
      localDate: dom.habitCheckInDate.value,
      state: dom.habitCheckInState.value,
      note: dom.habitCheckInNote.value,
    };
    ++habitCheckInOpenRequest;
    await runRecordFormOperation(dom.habitCheckInModal, dom.habitCheckInForm, {
      label: "打卡", write: () => window.siteNest.upsertHabitCheckIn(payload),
      written: snapshot => { dom.habitCheckInDate.dataset.checkInId = snapshot.checkIn?.id || payload.id || ""; },
      apply: applyHabitSnapshot, title: "打卡已保存", detail: `${habit.name} · ${payload.localDate}`,
    });
  });
  dom.deleteHabitCheckInButton?.addEventListener("click", async () => {
    if (dom.habitCheckInModal.getAttribute("aria-busy") === "true") return;
    const checkInId = dom.habitCheckInDate.dataset.checkInId;
    const habit = habitForId(dom.habitCheckInHabitId.value);
    if (!checkInId || !habit || !window.confirm(`撤销 ${dom.habitCheckInDate.value} 的打卡？对应坚持星也会撤销。`)) return;
    ++habitCheckInOpenRequest;
    await runRecordFormOperation(dom.habitCheckInModal, dom.habitCheckInForm, {
      label: "打卡", removing: true, write: () => window.siteNest.deleteHabitCheckIn(checkInId),
      apply: applyHabitSnapshot, title: "打卡已撤销", detail: habit.name,
    });
  });
  dom.timelineAddButton.addEventListener("click", () => openTimelineEventModal());
  dom.timelineYearInput.addEventListener("change", () => void setTimelineYear(dom.timelineYearInput.value));
  const persistTimelineFilters = () => void setTimelineSettings({
    typeFilter: dom.timelineTypeFilter.value,
    search: dom.timelineSearchInput.value.trim(),
  });
  dom.timelineTrackSwitch.addEventListener("click", (event) => {
    const button = event.target.closest("[data-timeline-track]");
    if (!button || button.dataset.timelineTrack === timelineState.settings.selectedTrackId) return;
    const trackId = button.dataset.timelineTrack === "work" ? "work" : "personal";
    const nextView = timelineState.settings.trackViews?.[trackId] || { selectedYear: new Date().getFullYear(), selectedMonth: null, scope: "year", zoom: 1 };
    void setTimelineSettings({ selectedTrackId: trackId, lastTrackId: trackId, selectedYear: nextView.selectedYear });
  });
  dom.timelineTypeFilter.addEventListener("change", persistTimelineFilters);
  dom.timelineSearchInput.addEventListener("input", () => {
    timelineState.settings = { ...timelineState.settings, search: dom.timelineSearchInput.value.trim() };
    renderTimeline();
    window.clearTimeout(timelineSearchTimer);
    timelineSearchTimer = window.setTimeout(persistTimelineFilters, 280);
  });
  dom.timelineViewSwitch.addEventListener("click", (event) => {
    const button = event.target.closest("[data-timeline-view]");
    if (!button) return;
    void setTimelineSettings({ viewMode: button.dataset.timelineView });
  });
  dom.timelineScaleSwitch.addEventListener("click", (event) => {
    const button = event.target.closest("[data-timeline-scale]");
    if (!button || timelineScaleChangePending) return;
    const trackView = timelineTrackView();
    if (button.dataset.timelineScale === "month") {
      if (trackView.scope === "year") return;
      void setTimelineTrackView({ selectedMonth: trackView.selectedMonth, scope: "year" });
      return;
    }
    if (trackView.scope === "month") return;
    const year = Number(trackView.selectedYear || timelineState.loadedYear);
    const today = new Date();
    const firstEventMonth = filteredTimelineEvents()
      .map((item) => timelineDateParts(item.startDate))
      .find((parts) => parts?.year === year)?.month;
    const selectedMonth = Number(trackView.selectedMonth) || (today.getFullYear() === year ? today.getMonth() + 1 : firstEventMonth || 1);
    void setTimelineTrackView({ selectedMonth, scope: "month" });
  });
  dom.timelineMonthNav.addEventListener("click", (event) => {
    if (timelineMonthNavSuppressClick && event.detail !== 0) {
      timelineMonthNavSuppressClick = false;
      return;
    }
    const button = event.target.closest("[data-timeline-month]");
    if (!button) return;
    void setTimelineTrackView({ selectedMonth: Number(button.dataset.timelineMonth), scope: "month" });
  });
  dom.timelineMonthNav.addEventListener("pointerdown", (event) => {
    timelineMonthNavSuppressClick = false;
    if (event.button !== 0 || event.isPrimary === false || event.pointerType === "touch") return;
    timelineMonthNavDrag = { pointerId: event.pointerId, x: event.clientX, scrollLeft: dom.timelineMonthNav.scrollLeft, dragging: false };
  });
  dom.timelineMonthNav.addEventListener("pointermove", (event) => {
    if (!timelineMonthNavDrag || timelineMonthNavDrag.pointerId !== event.pointerId) return;
    const delta = event.clientX - timelineMonthNavDrag.x;
    if (!timelineMonthNavDrag.dragging) {
      if (Math.abs(delta) < 6) return;
      timelineMonthNavDrag.dragging = true;
      timelineMonthNavSuppressClick = true;
      dom.timelineMonthNav.classList.add("is-dragging");
      // Capturing on pointerdown retargets an ordinary button click to the nav.
      // Capture only once the gesture is actually a drag.
      dom.timelineMonthNav.setPointerCapture?.(event.pointerId);
    }
    dom.timelineMonthNav.scrollLeft = timelineMonthNavDrag.scrollLeft - delta;
  });
  const endTimelineMonthDrag = (event) => {
    if (!timelineMonthNavDrag || timelineMonthNavDrag.pointerId !== event.pointerId) return;
    timelineMonthNavDrag = null;
    dom.timelineMonthNav.classList.remove("is-dragging");
    if (dom.timelineMonthNav.hasPointerCapture?.(event.pointerId)) dom.timelineMonthNav.releasePointerCapture(event.pointerId);
  };
  window.addEventListener("pointerup", endTimelineMonthDrag);
  window.addEventListener("pointercancel", endTimelineMonthDrag);
  dom.timelineMonthNav.addEventListener("lostpointercapture", endTimelineMonthDrag);
  dom.timelineDatePrecision.addEventListener("change", () => {
    const precision = dom.timelineDatePrecision.value;
    configureTimelineDateInput(dom.timelineStartDate, precision);
    configureTimelineDateInput(dom.timelineEndDate, precision);
    syncTimelineDateFields();
  });
  dom.timelineStartDate.addEventListener("input", syncTimelineDateFields);
  dom.timelineEndDate.addEventListener("input", syncTimelineDateFields);
  dom.timelineOngoing.addEventListener("change", () => {
    if (dom.timelineOngoing.checked) dom.timelineEndDate.value = "";
    syncTimelineDateFields();
  });
  dom.timelineEventForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (dom.timelineEventModal.getAttribute("aria-busy") === "true") return;
    const payload = timelineEventFormPayload();
    if (!payload.title || !payload.startDate) return;
    await runRecordFormOperation(dom.timelineEventModal, dom.timelineEventForm, {
      label: "时间轴记录", write: () => payload.id ? window.siteNest.updateTimelineEvent(payload) : window.siteNest.addTimelineEvent(payload),
      written: snapshot => { timelineFocusEventId = snapshot.event?.id || payload.id || null; dom.timelineEventId.value = timelineFocusEventId || ""; },
      apply: applyTimelineSnapshot, title: payload.id ? "时间轴记录已更新" : "时间轴记录已添加", detail: payload.title,
    });
  });
  dom.timelineDetailScrim.addEventListener("click", closeTimelineDetail);
  dom.timelineDetailClose.addEventListener("click", closeTimelineDetail);
  dom.timelineDetailEdit.addEventListener("click", () => {
    const current = timelineEventForId(activeTimelineDetailId);
    if (current) openTimelineEventModal(current);
  });
  dom.timelineDetailDelete.addEventListener("click", async () => {
    if (dom.timelineEventModal.getAttribute("aria-busy") === "true") return;
    const current = timelineEventForId(activeTimelineDetailId);
    if (!current || !window.confirm(`删除时间轴记录“${current.title}”？`)) return;
    await runRecordFormOperation(dom.timelineEventModal, dom.timelineEventForm, {
      label: "时间轴记录", removing: true, close: false, write: () => window.siteNest.deleteTimelineEvent(current.id),
      written: () => { timelineFocusEventId = null; closeTimelineDetail(); },
      apply: applyTimelineSnapshot, title: "时间轴记录已删除", detail: current.title,
    });
  });
  dom.deleteTimelineEventButton.addEventListener("click", async () => {
    if (dom.timelineEventModal.getAttribute("aria-busy") === "true") return;
    const current = timelineEventForId(dom.timelineEventId.value);
    if (!current || !window.confirm(`删除时间轴记录“${current.title}”？`)) return;
    await runRecordFormOperation(dom.timelineEventModal, dom.timelineEventForm, {
      label: "时间轴记录", removing: true, write: () => window.siteNest.deleteTimelineEvent(current.id),
      written: () => { timelineFocusEventId = null; },
      apply: applyTimelineSnapshot, title: "时间轴记录已删除", detail: current.title,
    });
  });
  dom.timelineReviewButton.addEventListener("click", showTimelineReview);
  dom.timelineCopyReview.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(timelineState.review?.text || "");
      showToast("年度回顾已复制", `${timelineState.loadedYear} 年`);
    } catch (error) {
      showToast("无法复制年度回顾", error?.message || "请检查剪贴板权限", "error");
    }
  });
  dom.timelineExportMarkdown.addEventListener("click", () => void exportTimeline("markdown"));
  dom.timelineExportJson.addEventListener("click", () => void exportTimeline("json"));
  dom.timelineExportSvg.addEventListener("click", () => void exportTimeline("svg"));
  dom.timelineReviewExportMarkdown.addEventListener("click", () => void exportTimeline("markdown"));
  dom.timelineReviewExportJson.addEventListener("click", () => void exportTimeline("json"));
  document.addEventListener("click", (event) => {
    const weekMove = event.target.closest("[data-week-move]");
    if (weekMove) {
      const movement = Number(weekMove.dataset.weekMove);
      taskWeekAnchor = movement === 0 ? new Date() : new Date(taskWeekAnchor.valueOf() + movement * 7 * 86400000);
      renderTaskWeek();
    }
    const monthMove = event.target.closest("[data-month-move]");
    if (monthMove) {
      const movement = Number(monthMove.dataset.monthMove);
      taskMonthAnchor = movement === 0 ? new Date() : new Date(taskMonthAnchor.getFullYear(), taskMonthAnchor.getMonth() + movement, 1);
      renderTaskMonth();
    }
    const previewMove = event.target.closest("[data-task-preview-move]");
    if (previewMove) {
      const movement = Number(previewMove.dataset.taskPreviewMove);
      taskPreviewDate = movement === 0 ? new Date() : TASK_CALENDAR.addDays(taskPreviewDate, movement);
      renderTaskDayPreview({ scrollToDraft: true });
    }
    const timelineYearMove = event.target.closest("[data-timeline-year-move]");
    if (timelineYearMove) {
      const movement = Number(timelineYearMove.dataset.timelineYearMove);
      const current = Number(timelineState.loadedYear || timelineState.settings.selectedYear) || new Date().getFullYear();
      void setTimelineYear(movement === 0 ? new Date().getFullYear() : current + movement);
    }
  });
  dom.taskAllDay.addEventListener("change", () => {
    syncTaskAllDayFields();
    renderTaskDayPreview({ scrollToDraft: true });
  });
  dom.taskRecurrence.addEventListener("change", () => {
    syncTaskRecurrenceFields();
    renderTaskDayPreview();
  });
  dom.taskStartDate.addEventListener("change", () => {
    if (!dom.taskEndDate.value || dom.taskEndDate.value < dom.taskStartDate.value) dom.taskEndDate.value = dom.taskStartDate.value;
    taskPreviewDate = localDateTimeFromParts(dom.taskStartDate.value, "00:00") || taskPreviewDate;
    syncTaskRecurrenceLabels();
    renderTaskDayPreview({ scrollToDraft: true });
  });
  for (const field of [dom.taskEndTime, dom.taskEndDate, dom.taskRecurrenceUntil, dom.taskRecurrenceInterval, dom.taskRecurrenceUnit, dom.taskColor, dom.taskTitle]) {
    field.addEventListener("input", () => renderTaskDayPreview());
    field.addEventListener("change", () => renderTaskDayPreview());
  }
  dom.taskStartTime.addEventListener("input", () => renderTaskDayPreview({ scrollToDraft: true }));
  dom.taskStartTime.addEventListener("change", () => renderTaskDayPreview({ scrollToDraft: true }));
  dom.taskForm.querySelectorAll('input[name="taskRecurrenceWeekday"]').forEach((input) => input.addEventListener("change", () => renderTaskDayPreview()));
  dom.taskForm.querySelectorAll("[data-task-color]").forEach((button) => button.addEventListener("click", () => {
    dom.taskColor.value = TASK_CALENDAR.normalizeColor(button.dataset.taskColor);
    renderTaskDayPreview();
  }));
  dom.taskDetailScrim.addEventListener("click", closeTaskDetail);
  dom.taskDetailClose.addEventListener("click", closeTaskDetail);
  dom.taskDetailEdit.addEventListener("click", () => {
    const task = taskForId(activeTaskDetailId);
    if (task) openTaskModal(task);
  });
  dom.taskDetailDelete.addEventListener("click", () => void deleteTaskWithConfirmation(taskForId(activeTaskDetailId)));
  dom.taskDetailStatusAction.addEventListener("click", async () => {
    const task = taskForId(activeTaskDetailId);
    if (!task) return;
    if (task.recurrence?.frequency && task.recurrence.frequency !== "none" && !["done", "cancelled"].includes(task.status)) {
      if (!activeTaskOccurrenceAt) return;
      dom.taskDetailStatusAction.disabled = true;
      try {
        applyTaskSnapshot(await window.siteNest.setTaskOccurrence(task.id, activeTaskOccurrenceAt, !task.completedOccurrences?.[activeTaskOccurrenceAt]));
        showToast("本次日程已更新", "其他日期与重复提醒不受影响");
      } catch (error) { showToast("无法更新本次日程", error?.message || "请重试", "error"); }
      finally { renderTaskDetail(); }
    } else void setTaskCompleted(task, task.status !== "done");
  });
  document.getElementById("taskDetailSeriesAction").addEventListener("click", async () => {
    const task = taskForId(activeTaskDetailId);
    if (!task || !window.confirm("结束整个重复系列？后续日期将不再提醒。仅完成今天请使用“完成本次”。")) return;
    try { applyTaskSnapshot(await window.siteNest.setTaskStatus(task.id, "done")); }
    catch (error) { showToast("无法结束系列", error?.message || "请重试", "error"); }
  });
  dom.taskDetailTimeline.addEventListener("click", () => {
    const task = taskForId(activeTaskDetailId);
    if (task?.status === "done") {
      closeTaskDetail();
      openTaskAsTimelineDraft(task);
    }
  });
  window.addEventListener("resize", () => {
    positionTaskDetail();
    positionTimelineDetail();
  });
  let timelineResizeFrame = 0;
  const timelineResizeObserver = new ResizeObserver(() => {
    if (currentRoute !== 'plan' || currentTaskView !== 'timeline' || timelineState.settings.viewMode === 'list') return;
    const expected = Math.round(Math.max(620, dom.timelineCanvas.clientWidth - 2) * (Number(timelineTrackView().zoom) || 1));
    if (Math.abs(Number(dom.timelineCanvas.querySelector('svg')?.getAttribute('width')) - expected) <= 1) return;
    cancelAnimationFrame(timelineResizeFrame);
    timelineResizeFrame = requestAnimationFrame(() => {
      if (currentRoute !== 'plan' || currentTaskView !== 'timeline' || timelineState.settings.viewMode === 'list') return;
      const detailId = activeTimelineDetailId;
      renderTimelineCanvas(filteredTimelineEvents());
      if (detailId) {
        const anchor = [...dom.timelineCanvas.querySelectorAll('.timeline-waveform-node')].find(node => node.dataset.timelineEventId === detailId);
        if (anchor) openTimelineEventDetail(timelineEventForId(detailId), anchor);
      }
    });
  });
  timelineResizeObserver.observe(dom.timelineCanvas);
  dom.taskForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (dom.taskModal.getAttribute("aria-busy") === "true") return;
    let payload;
    try {
      payload = taskFormPayload();
      if (!payload.title) throw new Error("请填写日程主题");
    } catch (error) {
      showToast("无法保存日程", error?.message || "请检查日程内容", "error");
      return;
    }
    await runRecordFormOperation(dom.taskModal, dom.taskForm, {
      label: "日程", write: () => payload.id ? window.siteNest.updateTask(payload) : window.siteNest.addTask(payload),
      written: result => { dom.taskId.value = result.task?.id || payload.id || ""; },
      apply: applyTaskSnapshot, title: payload.id ? "日程已更新" : "日程已创建", detail: payload.title,
    });
  });
  dom.deleteTaskButton.addEventListener("click", async () => {
    const task = taskForId(dom.taskId.value);
    await deleteTaskWithConfirmation(task, { closeModal: true });
  });
  dom.saveCompanionSettings.addEventListener("click", async () => {
    const feedback = settingsFormActions.get('companion');
    if (!feedback.begin()) return;
    const current = appState.uiSettings?.companion || {};
    const companion = {
      ...current,
      enabled: dom.companionEnabledSetting.checked,
      onboardingSeen: true,
      focusDockSeconds: Number(dom.companionFocusSeconds.value),
      memory: {
        ...(current.memory || {}),
        enabled: dom.companionMemoryEnabled.checked,
        syncEnabled: dom.companionMemorySyncEnabled.checked,
        maxTurns: Number(dom.companionMemoryMaxTurns.value),
        autoCapture: dom.companionMemoryAutoCapture.checked,
      },
      weather: { ...(current.weather || {}), enabled: dom.companionWeatherEnabled.checked, city: dom.companionWeatherCity.value.trim(), locationMode: "manual", pollMinutes: Number(dom.companionWeatherPollMinutes.value) },
      wellness: {
        ...(current.wellness || {}),
        enabled: true,
        kinds: { "eye-rest": dom.companionEyeRestEnabled.checked, water: dom.companionWaterEnabled.checked, movement: dom.companionMovementEnabled.checked },
        intervalsMinutes: { "eye-rest": Number(dom.companionEyeRestMinutes.value), water: Number(dom.companionWaterMinutes.value), movement: Number(dom.companionMovementMinutes.value) },
      },
      quietHours: { enabled: dom.companionQuietEnabled.checked, start: dom.companionQuietStart.value, end: dom.companionQuietEnd.value },
    };
    try {
      const result = await window.siteNest.updateUiSettings({ companion });
      appState = result.state || { ...appState, uiSettings: result.uiSettings };
      companionMemoryView = null;
      renderCompanionSettings(true);
      renderCompanionShell();
      feedback.saved();
      showToast("小序设置已保存", companion.enabled ? "小序已启用" : "小序已停用");
      // These reads refresh indicators only; failure cannot undo a persisted save.
      void Promise.allSettled([
        window.siteNest.getCompanionRuntime().then(renderCompanionRuntime),
        window.siteNest.getCompanionWeather().then(weather => { companionWeather = weather; renderCompanionWeather(weather); }),
      ]);
    } catch (error) {
      feedback.failed(error, { fallback: '小序设置保存未完成' });
    }
  });
  dom.clearCompanionMemory.addEventListener("click", async () => {
    if (!window.confirm("清除全部 AI 对话、未发送草稿与长期记忆？草稿仅从本机清除；开启同步时，对话和长期记忆的删除也会同步到其他电脑。")) return;
    dom.clearCompanionMemory.disabled = true;
    try {
      const result = await window.siteNest.clearCompanionMemory();
      if (!result?.ok) throw new Error(result?.error?.message || "无法清除对话记忆");
      appState = result.state || appState;
      companionMemoryView = result.memory || null;
      renderCompanionSettings();
      showToast("AI 对话、草稿与记忆已清除", "本机草稿已清除；对话与长期记忆的云端删除会在下次同步时传播");
    } catch (error) {
      renderCompanionSettings();
      showToast("无法清除对话记忆", error?.message || "请稍后重试", "error");
    }
  });
  dom.saveTaskSettingsButton.addEventListener("click", async () => {
    const feedback = settingsFormActions.get('notifications');
    if (!feedback.begin()) return;
    try {
      const result = await window.siteNest.updateTaskSettings({
        remindersEnabled: dom.taskRemindersEnabled.checked,
        trayOnClose: dom.taskTrayOnClose.checked,
        autoLaunch: dom.taskAutoLaunch.checked,
        startMinimized: dom.taskStartMinimized.checked,
        notificationSound: dom.taskNotificationSound.checked,
        doNotDisturb: {
          enabled: dom.taskDndEnabled.checked,
          start: dom.taskDndStart.value,
          end: dom.taskDndEnd.value,
        },
      });
      applyTaskSnapshot(result);
      renderTaskSettings(true);
      feedback.saved();
      showToast("通知设置已保存", result.settings.trayOnClose ? "关闭窗口后将驻留托盘" : "关闭窗口将完全退出");
    } catch (error) {
      feedback.failed(error, { fallback: '通知设置保存未完成' });
    }
  });
  dom.translationConfigForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const feedback = settingsFormActions.get('translation');
    if (!feedback.begin()) return;
    try {
      translationStatusCache = await window.siteNest.configureTranslation(translationFormPayload());
      if (translationStatusCache?.settings) {
        appState.uiSettings.translation = translationStatusCache.settings;
      }
      dom.translationApiKey.value = "";
      dirtySettingsPanels.delete("translation");
      renderTranslationSettings(true);
      feedback.saved();
      showToast("DeepSeek 配置已安全保存", translationStatusCache.configured ? "翻译与划词查询已可用" : "仍需填写 API Key");
    } catch (error) {
      feedback.failed(error, { fallback: '翻译配置保存未完成', nextStep: '检查地址、模型与密钥后点击“重试保存”。' });
    }
  });
  dom.testTranslationButton.addEventListener("click", async () => {
    if (settingsFormActions.get('translation')?.isBusy) return;
    dom.testTranslationButton.disabled = true;
    dom.testTranslationButton.textContent = "正在测试…";
    try {
      await window.siteNest.testTranslation(translationFormPayload());
      showToast("DeepSeek 连接成功", "固定测试文本已得到有效响应");
    } catch (error) {
      showToast("DeepSeek 连接失败", error?.message || "请检查地址、模型与密钥", "error");
    } finally {
      dom.testTranslationButton.disabled = false;
      dom.testTranslationButton.textContent = "测试连接";
    }
  });
  dom.clearTranslationKeyButton.addEventListener("click", async () => {
    const feedback = settingsFormActions.get('translation');
    if (feedback.isBusy) return;
    if (feedback.isDirty) { showToast('请先保存或取消当前修改', '当前输入会保留；完成后再清除已保存的密钥'); return; }
    if (!feedback.begin()) return;
    try {
      translationStatusCache = await window.siteNest.configureTranslation({
        ...translationFormPayload(),
        apiKey: "",
        clearApiKey: true,
      });
      dom.translationApiKey.value = "";
      dirtySettingsPanels.delete("translation");
      renderTranslationSettings(true);
      feedback.saved('密钥已清除');
      showToast("翻译密钥已清除", "安全存储中的 API Key 已删除");
    } catch (error) {
      feedback.failed(error, { fallback: '清除密钥未完成', nextStep: '请重新点击“清除密钥”。', retryLabel: false });
    }
  });
  dom.googleSyncCard.addEventListener("click", () => {
    setGoogleSyncPopoverOpen(!googleSyncPopoverOpen);
  });
  dom.dataStatusButton?.addEventListener("click", async () => {
    if (typeof window.siteNest?.showDataStatusMenu !== "function") return;
    const result = await window.siteNest.showDataStatusMenu();
    mergeGoogleSyncState(result);
    renderGoogleSync();
  });
  dom.closeGoogleSyncPopover.addEventListener("click", () => {
    setGoogleSyncPopoverOpen(false, { focusCard: true });
  });
  dom.googleSignInButton.addEventListener("click", () => {
    void runGoogleSyncAction("sign-in");
  });
  document.getElementById("googleImportClientButton").addEventListener("click", () => void importGoogleOAuthAndSignIn());
  dom.googleSyncNowButton.addEventListener("click", () => void runGoogleSyncAction("sync"));
  dom.googleRestoreButton.addEventListener("click", () => void runGoogleSyncAction("restore"));
  dom.googleTestConnectionButton.addEventListener("click", () => void runGoogleSyncAction("test"));
  dom.googleSignOutButton.addEventListener("click", () => void runGoogleSyncAction("sign-out"));
  dom.googleSyncConflict.addEventListener("click", (event) => {
    const button = event.target.closest("[data-google-conflict]");
    if (button) void resolveGoogleConflict(button.dataset.googleConflict);
  });
  dom.googleSyncModuleSettings?.addEventListener("change", async (event) => {
    const input = event.target.closest("[data-google-sync-module]");
    if (!input) return;
    const googleSync = {
      ...(appState.uiSettings?.googleSync || {}),
      [input.dataset.googleSyncModule]: input.checked,
    };
    try {
      const result = await window.siteNest.updateUiSettings({ googleSync });
      if (result?.state) applyReturnedState(result);
      renderGoogleSettingsStatus();
    } catch (error) {
      input.checked = !input.checked;
      showToast("无法保存同步设置", error?.message || "请稍后重试", "error");
    }
  });
  document.addEventListener("keydown", captureShortcutKey, true);
  window.siteNest.onShortcutTrigger?.((payload) => {
    if (!payload?.actionId || !payload?.accelerator) return;
    invokeConfiguredShortcut(payload.actionId, payload.accelerator);
  });
  window.siteNest.onAppCommand?.((payload) => {
    if (payload?.action === "companion.open") showToast("小序交互暂未开放", "当前仅保留状态提醒图标");
  });
  dom.shortcutSearchInput?.addEventListener("input", renderShortcuts);
  dom.shortcutCategoryFilter?.addEventListener("change", renderShortcuts);
  dom.shortcutModifiedOnly?.addEventListener("change", renderShortcuts);
  dom.checkShortcutConflicts?.addEventListener("click", () => {
    const count = shortcutSnapshot.conflicts?.length || 0;
    showToast(count ? "发现快捷键冲突" : "快捷键检查完成", count ? `${count} 组快捷键上下文重叠，请逐项修改。` : "当前平台没有重复或上下文重叠的组合。", count ? "error" : "success");
  });
  dom.resetShortcutCategory?.addEventListener("click", async () => {
    const category = dom.shortcutCategoryFilter.value;
    if (!category) {
      showToast("请先选择分类", "选择一个快捷键分类后再恢复该分类默认值");
      return;
    }
    await saveShortcutChange({ kind: 'reset', options: { category } });
  });
  dom.resetAllShortcuts?.addEventListener("click", async () => {
    if (!window.confirm("恢复当前平台的全部默认快捷键？\n\n所有自定义组合和禁用状态都会被清除。")) return;
    await saveShortcutChange({ kind: 'reset', options: {} });
  });
  dom.workConnectorSettings.addEventListener("click", () => navigateTo("settings?section=connections&panel=zoho"));
  dom.workRefreshTickets.addEventListener("click", () => {
    if (zohoDashboardLoading) void cancelZohoDashboardRefresh();
    else void loadZohoDashboard({ refresh: true });
  });
  document.getElementById("ticketMetricsGrid").addEventListener("click", (event) => {
    const card = event.target.closest("[data-ticket-filter]");
    if (!card) return;
    const requested = card.dataset.ticketFilter;
    activeTicketFilter = activeTicketFilter === requested ? "" : requested;
    renderZohoDashboard();
  });
  dom.browserEmptyOpenSites.addEventListener("click", () => navigateTo("sites"));
  dom.browserEmptyAddSite.addEventListener("click", () => openAddSiteModal({
    workspaceId: activeWorkspaceId(),
    siteKind: defaultSiteKind(),
  }));
  dom.newBrowserTabButton.addEventListener("click", () => openGlobalSearchPalette());
  dom.tabGroupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const groupId = dom.tabGroupId.value;
    const name = dom.tabGroupName.value.trim();
    if (!name) return;
    const actions = tabGroupFormActions();
    if (!actions.begin()) return;
    const input = { name, colorKey: dom.tabGroupColor.value, iconKey: dom.tabGroupIcon.value };
    let savedResult = null;
    try {
      if (groupId) {
        savedResult = await window.siteNest.updateTabGroup(groupId, input);
      } else {
        let tabIds = [];
        try {
          tabIds = JSON.parse(dom.tabGroupTabIds.value || "[]");
        } catch {
          tabIds = [];
        }
        savedResult = await window.siteNest.createTabGroup({
          workspaceId: dom.tabGroupWorkspaceId.value || activeWorkspaceId(),
          ...input,
          tabIds,
        });
      }
      // A successful write must never be offered as another create operation,
      // even if applying the returned browser snapshot subsequently fails.
      dom.tabGroupId.value = savedResult.group?.id || groupId;
      commitTabOrganizationResult(savedResult);
      actions.saved("分组已保存");
      closeModal(dom.tabGroupModal);
      showToast(groupId ? "页签组已更新" : "页签组已创建", "网页不会重新加载");
    } catch (error) {
      if (savedResult) {
        actions.saved("页签组已保存 · 显示待刷新");
        closeModal(dom.tabGroupModal);
        showToast("页签组已保存", "界面暂未刷新。无需再次保存，可重新打开网页列表查看。", "error");
      } else {
        actions.failed(error, { fallback: "页签组保存未完成", retained: "名称、颜色和图标已保留", nextStep: "请点击“重试保存”" });
        showToast("无法保存页签组", error?.message || "请稍后重试", "error");
      }
    }
  });
  dom.duplicateTabsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const report = duplicateTabsCurrentReport;
    if (!report?.exact?.length) return;
    let totalClosed = 0;
    for (const [index, group] of report.exact.entries()) {
      const keeper = dom.duplicateTabsForm.querySelector(`input[name="duplicate-keeper-${index}"]:checked`)?.value;
      if (!keeper) continue;
      const closeTabIds = group.tabs.map((tab) => tab.tabId).filter((tabId) => tabId !== keeper);
      try {
        const result = await window.siteNest.resolveDuplicateTabs(keeper, closeTabIds);
        commitTabOrganizationResult(result);
        totalClosed += result.closedTabIds?.length || 0;
        if (!result.ok) {
          showToast("重复页签整理已停止", result.blocked?.reason || "页签可能有未保存内容", "error");
          duplicateTabsCurrentReport = await window.siteNest.detectDuplicateTabs(report.workspaceId);
          renderDuplicateTabsReport(duplicateTabsCurrentReport);
          return;
        }
      } catch (error) {
        showToast("无法关闭重复页签", error?.message || "请稍后重试", "error");
        return;
      }
    }
    closeModal(dom.duplicateTabsModal);
    showToast("重复页签已整理", `已关闭 ${totalClosed} 个经确认的完全重复页签`);
  });

  document.querySelectorAll(".modal-backdrop").forEach((modal) => {
    modal.addEventListener("mousedown", (event) => {
      if (event.target === modal) void window.QiyeModals.requestClose(modal);
    });
  });

  ["heroAddSiteButton", "pageAddSiteButton"].forEach((id) =>
    document.getElementById(id).addEventListener("click", () => {
      if (id === "pageAddSiteButton" && window.QiyeChromeBookmarkSites?.create(false)) return;
      openAddSiteModal();
    }),
  );
  ["workAddSiteButton", "workQuickAddSite"].forEach((id) =>
    document.getElementById(id).addEventListener("click", () =>
      openAddSiteModal({ workspaceId: "work", siteKind: "workApp" }),
    ),
  );
  document.getElementById("researchAddSiteButton").addEventListener("click", () =>
    openAddSiteModal({ workspaceId: "research", siteKind: "normal" }),
  );
  document.getElementById("workOpenZoho").addEventListener("click", () => {
    const zohoSite = sitesForWorkspace("work").find(isZohoDeskSite);
    if (zohoSite) {
      void openSite(zohoSite);
      return;
    }
    openAddSiteModal({
      workspaceId: "work",
      siteKind: "workApp",
      name: "Zoho Desk",
      description: "客户支持与工单工作台",
      assistantIds: assistantCache
        .filter((assistant) => String(assistant.id || "").toLowerCase().includes("zoho-desk"))
        .map((assistant) => assistant.id),
    });
    showToast("请添加你的 Zoho Desk 地址", "栖页不会写死组织专属网址");
  });
  document.getElementById("workManageAssistants").addEventListener("click", () => {
    currentAutomationTab = "assistants";
    navigateTo("automations");
  });
  document.getElementById("workViewExecutionLogs").addEventListener("click", () => {
    currentAutomationTab = "logs";
    navigateTo("automations");
  });
  dom.workGlobalSearch.addEventListener("input", renderWorkSearchResults);
  dom.workGlobalSearch.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || window.QiyeInputGuard.isComposing(event) || !dom.workGlobalSearch.value.trim()) return;
    event.preventDefault();
    openGlobalSearchPalette(dom.workGlobalSearch.value.trim());
  });
  dom.automationTabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-automation-tab]");
    if (button) selectAutomationTab(button.dataset.automationTab);
  });
  dom.browserExtensionProfile.addEventListener("change", () =>
    void loadBrowserExtensions(dom.browserExtensionProfile.value));
  dom.importBrowserExtension.addEventListener("click", async () => {
    dom.importBrowserExtension.disabled = true;
    try {
      const result = await window.siteNest.importBrowserExtension(dom.browserExtensionProfile.value);
      renderBrowserExtensions(result);
      if (!result.canceled) {
        showToast("扩展已导入", "已复制到栖页本地目录；重新载入相关网页后可完整应用内容脚本");
        await refreshBrowserExtensionActions();
      }
    } catch (error) {
      showToast("扩展导入失败", error?.message || "请检查所选目录和 manifest.json", "error");
    } finally {
      dom.importBrowserExtension.disabled = false;
    }
  });
  dom.openBrowserExtensionsFolder.addEventListener("click", () =>
    void window.siteNest.openBrowserExtensionsFolder().catch((error) =>
      showToast("无法打开扩展目录", error?.message || "请稍后重试", "error")));
  dom.openCreatedUserScript.addEventListener("click", () => openUserScriptInstall("createdInApp"));
  userScriptLibrary = window.QiyeUserScriptLibrary?.mount({ getScripts: () => userScriptState.scripts,
    getTags: () => activeContentTags(), onChange: () => renderUserScripts() });
  userScriptSettings = window.QiyeUserScriptSettings?.mount({ api: window.siteNest, getCurrentUrl: () => browserSnapshot.url || "",
    openModal, closeModal, onSnapshot: applyUserScriptSnapshot, onNotice: message => showToast("脚本设置", message),
    onError: error => showToast("脚本设置未完成", error?.message || "请重试", "error") });
  userScriptEditor = window.QiyeUserScriptEditor?.mount({ api: window.siteNest, openModal, closeModal,
    onReview: review => renderUserScriptReview(review, () => userScriptEditor.open(review.updateOf)),
    onError: error => showToast("脚本编辑未完成", error?.message || "请重试", "error") });
  userScriptDiagnostics = window.QiyeUserScriptDiagnostics?.mount({ api: window.siteNest, getScripts: () => userScriptState.scripts,
    onFilterChange: () => { userScriptLogLimit = 30; renderUserScriptExecutions(); }, onSnapshot: applyUserScriptSnapshot,
    onNotice: message => showToast("脚本状态已更新", message), onError: error => showToast("脚本操作未完成", error?.message || "请重试", "error") });
  document.getElementById("openUserScriptDiagnostics").addEventListener("click", () => {
    navigateTo("automations:scripts"); userScriptDiagnostics?.refresh();
  });
  dom.openPastedUserScript.addEventListener("click", () => openUserScriptInstall("pasted"));
  dom.openRemoteUserScript.addEventListener("click", () => openUserScriptInstall("remoteUrl"));
  dom.importUserScriptFile.addEventListener("click", async () => {
    dom.importUserScriptFile.disabled = true;
    try {
      const review = await window.siteNest.reviewLocalUserScriptFile();
      if (review) renderUserScriptReview(review, () => dom.importUserScriptFile.click());
    } catch (error) { showToast("无法读取本地脚本", error?.message || "请检查文件", "error"); }
    finally { dom.importUserScriptFile.disabled = false; }
  });
  dom.userScriptInstallForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (userScriptInstallRequest || !dom.userScriptInstallModal.classList.contains("is-open")) return;
    const submit = event.submitter || dom.userScriptInstallForm.querySelector('button[type="submit"]');
    const request = { submit, type: dom.userScriptInstallType.value, source: dom.userScriptSourceCode.value, url: dom.userScriptRemoteUrl.value.trim() };
    userScriptInstallRequest = request;
    submit.disabled = true;
    try {
      const review = await requestUserScriptSource(requestId => request.type === "remoteUrl"
        ? window.siteNest.reviewRemoteUserScript(request.url, { requestId })
        : request.type === "createdInApp"
          ? window.siteNest.reviewCreatedUserScript(request.source)
          : window.siteNest.reviewPastedUserScript(request.source), true, request.type === "remoteUrl");
      if (userScriptInstallRequest !== request || !dom.userScriptInstallModal.classList.contains("is-open")) return;
      if (request.type !== dom.userScriptInstallType.value || (request.type === "remoteUrl"
        ? request.url !== dom.userScriptRemoteUrl.value.trim() : request.source !== dom.userScriptSourceCode.value)) {
        showToast("输入已变化", "当前输入已保留，请重新检查后再安装");
        return;
      }
      if (review) {
        closeModal(dom.userScriptInstallModal, false);
        renderUserScriptReview(review, () => {
          openUserScriptInstall(request.type);
          dom.userScriptSourceCode.value = request.source; dom.userScriptRemoteUrl.value = request.url;
        });
      }
    } catch (error) { if (userScriptInstallRequest === request) showToast("脚本检查失败", error?.message || "请检查 metadata 和来源", "error"); }
    finally { if (userScriptInstallRequest === request) { userScriptInstallRequest = null; submit.disabled = false; } }
  });
  dom.userScriptInstallForm.addEventListener("input", () => {
    if (!userScriptInstallRequest) return;
    invalidateUserScriptInstallRequest();
    showToast("输入已变化", "已取消上次检查，当前输入已保留");
  });
  dom.confirmUserScriptPermissions.addEventListener("change", () => {
    if (userScriptReviewConfirmBusy) return;
    const compatible = pendingUserScriptReview?.compatibility?.compatible === true;
    const needsChange = !pendingUserScriptReview?.updateOf || pendingUserScriptReview?.changed !== false;
    dom.confirmUserScriptInstall.disabled = userScriptReviewNeedsCheck || !pendingUserScriptReview?.reviewToken || !dom.confirmUserScriptPermissions.checked || !compatible || !needsChange;
  });
  dom.confirmUserScriptInstall.addEventListener("click", async () => {
    if (userScriptReviewConfirmBusy || userScriptReviewNeedsCheck || !pendingUserScriptReview?.reviewToken || !dom.confirmUserScriptPermissions.checked
      || !dom.userScriptReviewModal.classList.contains("is-open") || pendingUserScriptReview.compatibility?.compatible !== true) return;
    const actions = userScriptReviewActions(); if (!actions.begin()) return;
    userScriptReviewConfirmBusy = true;
    const review = pendingUserScriptReview;
    let savedResult = null;
    try {
      savedResult = await window.siteNest.confirmUserScriptInstall(review.reviewToken);
      applyUserScriptSnapshot(savedResult);
      await userScriptEditor?.reviewCommitted(review, savedResult);
      actions.saved(review.updateOf ? "脚本已更新" : "脚本已安装并保持停用");
      showToast(review.updateOf ? "脚本已更新" : "脚本已安装并保持停用", savedResult.warning || (review.updateOf ? "刷新匹配网页后使用新版本" : savedResult.installed?.name || "用户脚本"));
    } catch (error) {
      if (savedResult) {
        actions.saved("脚本已保存 · 显示待刷新");
        showToast("脚本已保存", "界面暂未刷新，无需重复安装。请重新打开脚本列表查看。", "error");
      } else {
        // The main process consumes review tokens before writing. An error is
        // not permission to reuse the token or skip a fresh explicit review.
        userScriptReviewNeedsCheck = true;
        dom.confirmUserScriptPermissions.checked = false;
        actions.failed(error, { fallback: "安装未完成", retained: "本次审核内容已保留", nextStep: pendingUserScriptReviewRetry ? "请点击“重新检查”，核对后重新勾选确认。" : "请关闭此窗口，从原入口重新检查后再确认。", retryLabel: false });
        document.getElementById("retryUserScriptReview").hidden = !pendingUserScriptReviewRetry;
        dom.confirmUserScriptPermissions.disabled = true;
      }
    } finally {
      userScriptReviewConfirmBusy = false;
      dom.confirmUserScriptInstall.disabled = true;
      if (savedResult) {
        pendingUserScriptReview = null; pendingUserScriptReviewRetry = null; userScriptReviewNeedsCheck = false;
        closeModal(dom.userScriptReviewModal);
      }
    }
  });
  dom.runRestoreCopyScript.addEventListener("click", () => void runRestoreCopyScript());
  dom.scanPageResources.addEventListener("click", async () => {
    dom.scanPageResources.disabled = true;
    try { renderPageResources(await window.siteNest.scanPageResources()); }
    catch (error) { showToast("页面资源扫描失败", error?.message || "请稍后重试", "error"); }
    finally { dom.scanPageResources.disabled = false; }
  });
  dom.detectNetworkResources.addEventListener("click", async () => {
    dom.detectNetworkResources.disabled = true;
    try {
      const result = pageResourceState.detecting
        ? await window.siteNest.stopPageResourceNetworkDetection()
        : await window.siteNest.startPageResourceNetworkDetection();
      renderPageResources(result);
      showToast(pageResourceState.detecting ? "网络资源检测已开始" : "网络资源检测已停止", pageResourceState.detecting ? "最多运行 60 秒，仅记录 URL、MIME 和大小" : "监听器已经注销");
    } catch (error) { showToast("网络资源检测失败", error?.message || "请稍后重试", "error"); }
    finally { dom.detectNetworkResources.disabled = false; }
  });
  dom.refreshExecutionLogs.addEventListener("click", () => void loadExecutionLogs());
  dom.deleteExecutionLogRange.addEventListener("click", () => void deleteExecutionLogRange());
  dom.executionLogStartDate.addEventListener("change", () => {
    executionLogStartDate = dom.executionLogStartDate.value;
    executionLogPage = 1;
    renderExecutionLogs();
  });
  dom.executionLogEndDate.addEventListener("change", () => {
    executionLogEndDate = dom.executionLogEndDate.value;
    executionLogPage = 1;
    renderExecutionLogs();
  });
  dom.clearExecutionLogDateFilter.addEventListener("click", () => {
    executionLogStartDate = "";
    executionLogEndDate = "";
    executionLogPage = 1;
    dom.executionLogStartDate.value = "";
    dom.executionLogEndDate.value = "";
    renderExecutionLogs();
  });
  dom.executionLogPreviousPage.addEventListener("click", () => {
    executionLogPage -= 1;
    renderExecutionLogs();
  });
  dom.executionLogNextPage.addEventListener("click", () => {
    executionLogPage += 1;
    renderExecutionLogs();
  });
  [dom.pageImportButton, dom.settingsImportButton].forEach((button) =>
    button.addEventListener("click", () => void openImportModal()),
  );
  dom.clearImportedBookmarks.addEventListener("click", async () => {
    if (!window.confirm("确定清理栖页中的 Chrome 书签导入记录吗？\n\n不会修改 Chrome 或 Google 云端书签。")) return;
    try {
      const result = await window.siteNest.clearChromeBookmarks();
      appState = result.state;
      chromeBookmarkReadState = "idle";
      chromeBookmarkReadError = "";
      renderAll();
      showToast("Chrome 书签导入记录已清理", "Chrome 和 Google 云端书签未被修改");
    } catch (error) {
      showToast("无法清理导入记录", error?.message || "请稍后重试", "error");
    }
  });

  document.getElementById("openFirstSiteButton").addEventListener("click", () => {
    const [firstSite] = recentSites();
    if (firstSite) void openSite(firstSite);
    else openAddSiteModal();
  });

  dom.addSiteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (dom.addSiteModal.getAttribute("aria-busy") === "true") return;
    const onlySave = event.submitter?.id === "siteSaveOnlyButton" ||
      (siteFormRetryOnlySave && dom.siteFormSubmitText.textContent === "重试保存");
    const actions = siteFormActions();
    if (!actions.begin()) return;
    const buttons = [...dom.addSiteForm.querySelectorAll('button[type="submit"]')];
    const editing = editingSiteId;
    buttons.forEach(button => { button.disabled = true; });
    dom.addSiteForm.inert = true;
    dom.addSiteModal.setAttribute("aria-busy", "true");
    document.getElementById("siteFormError").textContent = "";
    let savedResult = null;
    try {
      const draft = window.QiyeFormDrafts?.session(dom.addSiteModal);
      await draft?.ready;
      if (draft?.conflict || draft?.failed) throw new Error("请先处理表单上方的草稿提示，再保存站点");
      const formData = new FormData(dom.addSiteForm);
      const input = {
        name: formData.get("name"),
        url: formData.get("url"),
        color: formData.get("color"),
        description: formData.get("description"),
        workspaceId: formData.get("workspaceId") || activeWorkspaceId(),
        siteKind: formData.get("siteKind") || defaultSiteKind(formData.get("workspaceId")),
        openMode: formData.get("openMode") === "external" ? "external" : "internal",
        pinned: dom.sitePinnedInput.checked,
        assistantIds: formData.getAll("assistantIds").map(String),
        tagIds: tagIdsForPicker("site"),
      };
      const result = editing
        ? await window.siteNest.updateSite({ id: editing, ...input })
        : await window.siteNest.addSite(input);
      savedResult = result;
      appState = result.state;
      const draftCleared = await finishSavedFormDraft(dom.addSiteModal, "站点");
      actions.saved(draftCleared ? "已保存" : "站点已保存 · 旧草稿待清理");
      renderAll();
      closeModal(dom.addSiteModal, editing || onlySave);
      editingSiteId = null;
      if (editing) {
        showToast("站点已更新", result.site.name);
      } else {
        showToast(
          result.existed ? "这个网站已经在列表中" : "网站已添加",
          result.site.name,
        );
        if (!onlySave) {
          try { await openSite(result.site); }
          catch (error) {
            showToast("站点已保存，暂时无法打开", error, "error", {
              retained: "站点已保存在我的站点中", nextStep: "请点击“重试打开”",
              actionLabel: "重试打开", actionCallback: () => openSite(result.site),
            });
          }
        }
      }
    } catch (error) {
      if (savedResult) {
        actions.saved("站点已保存 · 显示未更新");
        showToast("站点已保存", "页面未能刷新。请关闭当前表单后重新打开我的站点，无需再次保存。", "error");
      } else {
        siteFormRetryOnlySave = onlySave;
        const details = { fallback: editing ? "站点保存未完成" : "站点添加未完成", retained: "当前输入已保留", nextStep: "请核对后点击“重试保存”" };
        actions.failed(error, details);
        document.getElementById("siteFormError").textContent = window.QiyeErrorFeedback.describe(error, details);
      }
    } finally {
      buttons.forEach(button => { button.disabled = false; });
      dom.addSiteForm.inert = false;
      dom.addSiteModal.removeAttribute("aria-busy");
    }
  });

  dom.siteWorkspaceInput.addEventListener("change", () => {
    if (!editingSiteId) dom.siteKindInput.value = defaultSiteKind(dom.siteWorkspaceInput.value);
  });

  document.getElementById("siteUrlInput").addEventListener("blur", () => {
    const nameInput = document.getElementById("siteNameInput");
    const urlInput = document.getElementById("siteUrlInput");
    if (nameInput.value.trim() || !urlInput.value.trim()) return;
    try {
      const value = /^[a-z][a-z\d+.-]*:/i.test(urlInput.value)
        ? urlInput.value
        : `https://${urlInput.value}`;
      nameInput.value = hostFromUrl(value);
      nameInput.dispatchEvent(new Event("input", { bubbles: true }));
    } catch {
      // Let the main process return the precise validation message on submit.
    }
  });

  dom.confirmImportButton.addEventListener("click", async () => {
    if (!selectedChromeProfile) return;
    dom.confirmImportButton.disabled = true;
    dom.confirmImportButton.textContent = "正在导入…";
    chromeBookmarkReadState = "reading";
    chromeBookmarkReadError = "";
    updateBookmarkSummary();
    try {
      const result = await window.siteNest.importChromeBookmarks(selectedChromeProfile);
      appState = result.state;
      chromeBookmarkReadState = "idle";
      renderAll();
      closeModal(dom.importModal);
      showToast(
        "Chrome 书签已更新",
        `扫描 ${result.stats.scanned} 个，新增 ${result.stats.added} 个，本地共 ${result.stats.total} 个`,
      );
    } catch (error) {
      chromeBookmarkReadState = "error";
      chromeBookmarkReadError = error?.message || "Chrome 书签文件暂时不可读";
      updateBookmarkSummary();
      showToast("导入失败", error?.message || "Chrome 书签文件暂时不可读", "error");
    } finally {
      dom.confirmImportButton.disabled =
        !selectedChromeProfile || selectedChromeProfileBookmarkCount === 0;
      dom.confirmImportButton.replaceChildren(
        createIconElement("download"),
        document.createTextNode("开始导入"),
      );
    }
  });

  dom.bookmarkSearch.addEventListener("input", () => {
    bookmarkRenderLimit = 100;
    renderBookmarks();
  });
  dom.bookmarkFolder.addEventListener("change", () => {
    bookmarkRenderLimit = 100;
    renderBookmarks();
  });
  dom.loadMoreBookmarks.addEventListener("click", () => {
    bookmarkRenderLimit += 100;
    renderBookmarks();
  });
  dom.siteSearch.addEventListener("input", changeSiteLibraryFilters);
  document.querySelector("#sitesPage .page-scroll").addEventListener("scroll", () => siteLibraryContext?.capture(), { passive: true });
  window.addEventListener("beforeunload", () => { void siteLibraryContext?.flush(); });
  document.getElementById("recentlyClosedButton").addEventListener("click", openRecentlyClosedList);
  siteLibrarySelectionController = window.QiyeSiteLibrarySelection?.mount({
    root: document.querySelector('[data-page="sites"]'),
    getContext: () => ({
      workspaceId: activeWorkspaceId(),
      allWorkspaces: dom.siteWorkspaceFilter.value === "all",
      filterKey: JSON.stringify([activeWorkspaceId(), dom.siteSearch.value, dom.siteFilter.value, selectedSiteLibraryGroup]),
      sites: filteredSites(), groups: siteLibrarySettings().groups,
      chromeSelected: Boolean(window.QiyeChromeBookmarkSites?.isChromeGroup(selectedSiteLibraryGroup)),
      chromeAvailable: Boolean(window.QiyeChromeBookmarkSites?.total()),
    }),
    onBatch: async (input) => applySiteLibraryEditResult(await window.siteNest.batchEditSites(input)),
    onUndo: async () => {
      if (!siteLibraryUndoRecord?.undoId) throw new Error("这次撤销已不可用，请刷新站点列表。");
      return applySiteLibraryEditResult(await window.siteNest.undoSiteEdit(siteLibraryUndoRecord.undoId));
    },
    onConfirmDelete: ({ sites }) => confirmSiteLibraryDelete(sites),
    onError: (error) => showToast("站点整理未完成", error?.message || "请稍后重试", "error"),
  });
  if (typeof window.siteNest.getSiteEditUndo === "function") {
    void window.siteNest.getSiteEditUndo().then(({ undo }) => {
      if (!siteLibraryUndoRecord) {
        siteLibraryUndoRecord = undo;
        siteLibrarySelectionController?.setUndo(undo);
      }
    }).catch(() => undefined);
  }
  window.QiyeSiteLibraryInteractions?.init({
    root: document.querySelector(".site-library-layout"),
    getSnapshot: () => appState,
    onMove: async (input, focusAction) => {
      const result = await window.siteNest.moveSite(input);
      applySiteLibraryEditResult(result, focusAction?.current() ? { focusSnapshot: focusAction.saved, revealSiteId: input.siteId } : {});
    },
    onError: (error) => showToast("无法移动站点", error?.message || "请稍后重试", "error"),
    onHandleClick: (siteId, handle) => {
      const site = appState.sites.find((item) => item.id === siteId);
      if (!site) return;
      const rect = handle.getBoundingClientRect();
      openSiteContextMenu(site, { clientX: rect.left, clientY: rect.bottom, element: handle });
    },
  });
  document.getElementById("createSiteLibraryGroup").addEventListener("click", () => {
    if (window.QiyeChromeBookmarkSites?.create(true)) return;
    openSiteLibraryGroupEditor();
  });
  document.getElementById("siteLibraryGroupForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const actions = siteLibraryGroupFormActions();
    if (!actions.begin()) return;
    const generation = siteLibraryGroupEditorGeneration;
    const input = { action: editingSiteLibraryGroup ? "rename" : "create", groupId: editingSiteLibraryGroup,
      name: document.getElementById("siteLibraryGroupName").value };
    try {
      await organizeSiteLibrary(input);
      if (generation !== siteLibraryGroupEditorGeneration) return;
      actions.saved("分组已保存");
      closeModal(document.getElementById("siteLibraryGroupModal"));
      showToast("分组已保存");
    } catch (error) {
      if (generation !== siteLibraryGroupEditorGeneration) return;
      actions.failed(error, { fallback: "无法保存分组" });
      showToast("无法保存分组", error.message, "error");
    }
  });
  document.querySelectorAll("[data-site-library-view]").forEach((button) => button.addEventListener("click", async () => {
    try { await organizeSiteLibrary({ action: "view", view: button.dataset.siteLibraryView }); }
    catch (error) { showToast("无法保存布局", error.message, "error"); }
  }));
  dom.siteFilter.addEventListener("change", changeSiteLibraryFilters);
  dom.siteWorkspaceFilter.addEventListener("change", () => {
    changeSiteLibraryFilters();
    void refreshSiteRecentHistory();
  });

  dom.browserBack.addEventListener("click", () => void window.siteNest.browserAction("back"));
  dom.browserForward.addEventListener("click", () =>
    void window.siteNest.browserAction("forward"),
  );
  dom.browserReload.addEventListener("click", () =>
    void window.siteNest.browserAction(browserSnapshot.loading ? "stop" : "reload"),
  );
  dom.translatePageButton.addEventListener("click", async () => {
    if (typeof window.siteNest?.showTranslationPageMenu !== "function") return;
    try {
      await window.siteNest.showTranslationPageMenu();
    } catch (error) {
      showToast("无法打开翻译菜单", error?.message || "请稍后重试", "error");
    }
  });
  document.getElementById("zoomOut").addEventListener("click", () =>
    void window.siteNest.browserAction("zoom-out"),
  );
  document.getElementById("zoomIn").addEventListener("click", () =>
    void window.siteNest.browserAction("zoom-in"),
  );
  dom.zoomLabel.addEventListener("click", () =>
    void window.siteNest.browserAction("zoom-reset"),
  );
  document.getElementById("openExternal").addEventListener("click", () =>
    void window.siteNest.browserAction("external"),
  );
  dom.browserAudioButton.addEventListener("click", async () => {
    const tabId = dom.browserAudioButton.dataset.tabId;
    if (!tabId) return;
    try {
      commitBrowserTabResult(await window.siteNest.toggleBrowserTabMute(tabId));
    } catch (error) {
      showToast("无法切换静音", error?.message || "请稍后重试", "error");
    }
  });
  dom.browserMoreMenu.addEventListener("click", () => {
    const activeTab = activeBrowserTab(browserSnapshot);
    if (activeTab) void openTopTabContextMenu(activeTab);
  });
  dom.pageActionsButton.addEventListener("click", () => {
    const next = !pageActionPanelOpen;
    setPageActionPanelOpen(next);
    if (currentZohoTicketId()) void rememberContextAssistantCollapsed(!next);
  });
  dom.closePageActions.addEventListener("click", () => {
    setPageActionPanelOpen(false);
    if (currentZohoTicketId()) void rememberContextAssistantCollapsed(true);
    dom.pageActionsButton.focus();
  });
  dom.copyZohoTicketNumber.addEventListener("click", async () => {
    const value = zohoTicketContext?.ticketNumber || currentZohoTicketId();
    if (!value) return;
    await navigator.clipboard.writeText(String(value));
    showToast("工单号已复制", `#${value}`);
  });
  dom.copyZohoTicketLink.addEventListener("click", async () => {
    const value = zohoTicketContext?.webUrl || browserSnapshot.url;
    if (!value) return;
    await navigator.clipboard.writeText(value);
    showToast("工单链接已复制", hostFromUrl(value));
  });
  dom.openZohoTicketExternal.addEventListener("click", () => {
    const value = zohoTicketContext?.webUrl || browserSnapshot.url;
    if (value) void window.siteNest.openExternal(value);
  });
  dom.siteLoginButton.addEventListener("click", async () => {
    try {
      await window.siteNest.browserAction("site-login");
    } catch (error) {
      showToast("无法打开登录页", error?.message || "请稍后重试", "error");
    }
  });
  dom.repairNetworkButton.addEventListener("click", async () => {
    dom.repairNetworkButton.disabled = true;
    try {
      await window.siteNest.browserAction("repair-network");
      showToast("正在修复 NodeSeek 网络", "已重置缓存、DNS 和连接，并重新加载页面");
    } catch (error) {
      showToast("网络修复失败", error?.message || "请稍后重试", "error");
    } finally {
      dom.repairNetworkButton.disabled = false;
    }
  });
  dom.resetNodeSeekSession.addEventListener("click", async () => {
    const confirmed = window.confirm(
      "确定重置 NodeSeek 防护状态吗？\n\n这只会清理 NodeSeek 专用浏览身份中的 Cloudflare 防护 Cookie、Service Worker 与缓存，然后重新打开当前页面；不会删除旧默认身份数据，也不影响 Chrome、SAP 或其他网站。",
    );
    if (!confirmed) return;
    dom.resetNodeSeekSession.disabled = true;
    try {
      await window.siteNest.browserAction("reset-site-session");
      showToast("NodeSeek 防护状态已重置", "正在用专用浏览身份重新加载当前页面");
    } catch (error) {
      showToast("无法重置防护状态", error?.message || "请稍后重试", "error");
    } finally {
      dom.resetNodeSeekSession.disabled = false;
    }
  });
  dom.repairSapSession.addEventListener("click", async () => {
    const confirmed = window.confirm(
      "确定修复栖页内的 SAP 登录会话吗？\n\n这会清除栖页内 SAP 及 SAP 身份认证父域的 Cookie 与站点缓存，并退出栖页内的 SAP 账号；修复后会重新打开刚才的搜索结果。不会影响 Chrome、NodeSeek、奶昔或非 SAP 网站。",
    );
    if (!confirmed) return;
    dom.repairSapSession.disabled = true;
    try {
      await window.siteNest.browserAction("repair-sap-session");
      showToast("SAP 会话已修复", "正在重新打开刚才的搜索结果");
    } catch (error) {
      showToast("无法修复 SAP 会话", error?.message || "请稍后重试", "error");
    } finally {
      dom.repairSapSession.disabled = false;
    }
  });
  dom.addressInput.addEventListener("keydown", async (event) => {
    if (event.key !== "Enter" || window.QiyeInputGuard.isComposing(event)) return;
    event.preventDefault();
    try {
      await window.siteNest.browserAction("navigate", dom.addressInput.value);
      dom.addressInput.blur();
    } catch (error) {
      showToast("网址无法打开", error?.message || "请检查网址格式", "error");
    }
  });
  dom.addressInput.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    void window.siteNest.showAddressContextMenu();
  });

  document.querySelector(".automation-list").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-checkin-run]");
    if (!button || button.disabled) return;
    const id = button.dataset.checkinRun;
    if (button.dataset.checkinBusy === "true") {
      button.disabled = true;
      try { await window.siteNest.cancelCheckin(id); }
      catch (error) { showToast("无法停止检查", error?.message || "请稍后重试", "error"); button.disabled = false; }
      return;
    }
    button.disabled = true;
    try {
      const result = await window.siteNest.runCheckin(id);
      renderCheckinAutomations({ [id]: result });
      if (result.status === "success") {
        showToast("签到已完成", result.message);
      } else {
        showToast("签到未完成", result.message, "error");
      }
    } catch (error) {
      showToast("自动签到失败", error?.message || "请打开签到页检查登录状态", "error");
    } finally {
      button.disabled = false;
    }
  });
  document.querySelector(".automation-list").addEventListener("change", async (event) => {
    const input = event.target.closest("[data-checkin-setting]");
    if (!input) return;
    const id = input.closest("[data-checkin-id]").dataset.checkinId;
    const key = input.dataset.checkinSetting;
    const previous = { ...appState.automations?.[id] };
    input.disabled = true;
    try {
      const result = await window.siteNest.updateCheckin(id, { [key]: key === "enabled" ? input.checked : input.value });
      renderCheckinAutomations({ [id]: result });
      showToast("签到设置已保存", `${result.enabled ? "自动执行" : "自动执行已关闭"} · 每天 ${result.time}（栖页运行时）`);
    } catch (error) {
      renderCheckinAutomations({ [id]: previous });
      showToast("无法保存签到设置", error?.message || "请输入有效时间", "error");
    } finally {
      input.disabled = false;
    }
  });

  dom.openDataFolderButton.addEventListener("click", async () => {
    try {
      const result = await window.siteNest.openDataFolder();
      if (!result.ok) throw new Error(result.error);
    } catch (error) {
      showToast("无法打开数据目录", error?.message || "请稍后重试", "error");
    }
  });

  dom.appContextMenu.addEventListener("keydown", (event) => {
    if (window.QiyeInputGuard.isComposing(event)) return;
    const items = [...dom.appContextMenu.querySelectorAll('[role="menuitem"]')].filter(item => !item.disabled && item.checkVisibility());
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) && items.length) {
      event.preventDefault();
      const index = items.indexOf(document.activeElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[next].focus();
    } else if (event.key === "Escape") {
      event.preventDefault(); event.stopPropagation(); closeSiteContextMenu();
    } else if (event.key === "Tab") closeSiteContextMenu();
  });
  window.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || window.QiyeInputGuard.isComposing(event) || globalSearchComposing) return;
    if (!window.QiyeModals?.top() && dispatchConfiguredShortcut(event)) return;
    if (event.key === "Escape") {
      if (globalSearchOpen) {
        event.preventDefault();
        closeGlobalSearchPalette();
        return;
      }
      if (!dom.appContextMenu.hidden) {
        closeSiteContextMenu();
        return;
      }
      if (googleSyncPopoverOpen) {
        setGoogleSyncPopoverOpen(false, { focusCard: true });
        return;
      }
      const modal = window.QiyeModals?.top();
      if (modal) {
        event.preventDefault();
        void window.QiyeModals.requestClose(modal);
        return;
      } else if (dom.timelineDetailLayer?.classList.contains("is-open")) {
        closeTimelineDetail();
        return;
      } else if (pageActionPanelOpen) {
        setPageActionPanelOpen(false);
        if (currentZohoTicketId()) void rememberContextAssistantCollapsed(true);
        dom.pageActionsButton.focus();
        return;
      }
      if (currentSite) {
        event.preventDefault();
        void window.siteNest.browserAction("stop");
      }
      return;
    }
    if (!currentSite) return;
    if (event.key === "F5") {
      event.preventDefault();
      void window.siteNest.browserAction("reload");
    }
  });

  document.addEventListener("contextmenu", (event) => {
    if (!event.target.closest("[data-site-id], .site-library-card, .quick-card, .work-app-card, .research-site-card")) {
      closeSiteContextMenu({ restoreFocus: false });
    }
  });
  window.addEventListener("blur", () => closeSiteContextMenu({ restoreFocus: false }));
  window.addEventListener("resize", () => closeSiteContextMenu({ restoreFocus: false }));
  document.addEventListener("scroll", (event) => {
    if (!dom.appContextMenu.contains(event.target)) closeSiteContextMenu({ restoreFocus: false });
  }, true);

  const recordMeaningfulUsage = () => {
    const now = Date.now();
    if (now - lastMeaningfulUsageAt < 5_000) return;
    lastMeaningfulUsageAt = now;
    window.siteNest?.recordMeaningfulUsageAction?.();
    window.siteNest?.recordCompanionMeaningfulAction?.();
  };
  document.addEventListener("pointerdown", recordMeaningfulUsage, { passive: true });
  document.addEventListener("wheel", recordMeaningfulUsage, { passive: true });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Shift" || event.key === "Control" || event.key === "Alt" || event.key === "Meta") return;
    recordMeaningfulUsage();
  });

  new ResizeObserver(syncBrowserBounds).observe(dom.webviewFrame);
  window.addEventListener("focus", resyncBrowserBoundsAfterRestore);
  document.addEventListener("visibilitychange", resyncBrowserBoundsAfterRestore);
  window.siteNest?.onBrowserState((snapshot) => {
    handleBrowserState(snapshot);
    if (currentRoute === "automations" && currentAutomationTab === "scripts") userScriptDiagnostics?.refresh();
  });
  window.siteNest?.onBrowserExtensionActionsUpdated?.(() => void refreshBrowserExtensionActions());
  window.siteNest?.onCompanionDraft?.(openCompanionDraft);
  dom.companionMemorySearch?.addEventListener("input", renderCompanionMemoryFacts);
  window.siteNest?.onCompanionRuntime?.(renderCompanionRuntime);
  window.siteNest?.onCompanionWeather?.(renderCompanionWeather);
  window.siteNest?.onCompanionMemoryUpdated?.((memory) => {
    companionMemoryView = memory || null;
    if (!dom.companionMemoryFacts.querySelector("textarea")) renderCompanionMemoryFacts();
  });
  window.siteNest?.onCompanionWeatherAlert?.((event) => {
    const message = event?.message || "天气发生变化";
    companionHeaderReminder = message;
    renderCompanionHeader();
    showToast("天气提醒", message);
  });
  window.siteNest?.onDataStatusUpdated?.((snapshot) => {
    mergeGoogleSyncState(snapshot);
    renderGoogleSync();
  });
  window.siteNest?.onDataStatusAction?.((action) => {
    if (action === "conflicts") {
      if (!navigateTo("settings?section=accounts&panel=google")) return;
      setGoogleSyncPopoverOpen(true);
    } else if (action === "settings") {
      navigateTo("settings?section=accounts&panel=google");
    }
  });
  window.siteNest?.onBrowserNotice?.((notice) => {
    showToast(
      notice?.tone === "error" ? "浏览安全提示" : "浏览提示",
      notice?.message || "页面操作已处理",
      notice?.tone === "error" ? "error" : "info",
    );
  });
  window.siteNest?.onSitesChanged?.((value) => {
    if (!Array.isArray(value?.sites)) return;
    appState = { ...appState, sites: value.sites };
    renderAll();
    window.QiyeCustomerShortcuts?.refresh?.();
  });
  window.siteNest?.onBrowserLifecycle?.((snapshot) => {
    browserLifecycleState = snapshot;
    renderBrowserMemorySettings();
    void refreshBrowserResources();
  });
  window.siteNest?.onPageResourcesChanged?.((snapshot) => renderPageResources(snapshot));
  window.siteNest?.onOpenPageActions?.(() => {
    setPageActionPanelOpen(true);
  });
  window.siteNest?.onOpenTranslationSettings?.(() => {
    navigateTo("settings?section=translation&panel=translation");
  });
  window.siteNest?.onTasksChanged?.((snapshot) => applyTaskSnapshot(snapshot));
  window.siteNest?.onHabitsChanged?.((snapshot) => applyHabitSnapshot(snapshot));
  window.siteNest?.onTimelineChanged?.((snapshot) => applyTimelineSnapshot(snapshot));
  window.siteNest?.onOpenTask?.(({ taskId, view }) => {
    if (!navigateTo("plan")) return;
    currentTaskView = view || "week";
    renderPlan();
    if (taskId === "new") openTaskModal();
    else if (taskId) {
      const task = taskForId(taskId);
      if (task) openTaskModal(task);
    }
  });
  window.siteNest?.onOpenHabit?.(({ habitId, localDate }) => {
    if (!navigateTo("plan")) return;
    currentTaskView = "habits";
    renderPlan();
    const habit = habitForId(habitId);
    if (habit) void openHabitCheckInModal(habit, localDate || habitState.today);
  });
  window.siteNest?.onUserScriptCommandsChanged?.(() => {
    if (pageActionPanelOpen) void refreshPageUserScriptCommands();
    if (currentRoute === "automations" && currentAutomationTab === "scripts") userScriptDiagnostics?.refresh();
  });
  window.siteNest?.onUserScriptsChanged?.((snapshot) => applyUserScriptSnapshot(snapshot));
  window.siteNest?.onUserScriptAutoDisabled?.((notice) => {
    showToast("网页脚本已自动暂停", `${notice?.name || "脚本"}：${notice?.message || "连续执行失败"}`, "error");
  });
  window.siteNest?.onUserScriptNotification?.((notice) => {
    showToast(notice?.title || "网页脚本通知", notice?.body || "");
  });
  window.siteNest?.onUserScriptReviewReady?.((review) => {
    renderUserScriptReview(review);
    showToast("检测到用户脚本", "请核对权限和来源后再确认安装");
  });
  window.siteNest?.onContentTagsChanged?.((snapshot) => applyContentTagSnapshot(snapshot));
  window.siteNest?.onUserScriptExecution?.(() => {
    if (currentAutomationTab === "scripts") void loadUserScripts();
  });
  window.siteNest?.onAutomationStatus((snapshot) => renderCheckinAutomations(snapshot));
}

async function initialize() {
  mountIcons();
  readSidebarToolsPreference();
  renderSidebarTools();
  initializeSettingsArchitecture();
  renderBrowserTabs(browserSnapshot);
  renderGoogleSync();
  applySidebarCollapsed(readSidebarCollapsedPreference(), { persist: false });
  sidebarResizeController = window.createSidebarResize({
    shell: dom.appShell,
    sidebar: document.getElementById("appSidebar"),
    handle: document.getElementById("sidebarResizeHandle"),
    onChange: syncBrowserBounds,
    onDragStart: () => {
      window.siteNest?.setBrowserResizing?.(true);
    },
    onDragEnd: () => {
      window.siteNest?.setBrowserResizing?.(false);
      syncBrowserBounds();
    },
  });
  bindEvents();
  try {
    appState = await window.siteNest.getState();
    window.QiyeChromeBookmarkSites?.init({
      context: () => ({ groupId: selectedSiteLibraryGroup, query: dom.siteSearch.value, filter: dom.siteFilter.value }),
      select: (groupId) => { selectedSiteLibraryGroup = groupId; dom.siteFilter.value = "all"; changeSiteLibraryFilters(); },
      render: () => renderSiteLibrary(), navigate: navigateTo, open: openGeneralInput, icon: createIconElement,
      searchChanged: () => {
        if (!globalSearchOpen || globalSearchComposing || !dom.globalSearchInput.value.trim()) return;
        invalidateGlobalSearch();
        globalSearchDebounceTimer = window.setTimeout(() => void refreshGlobalSearch(), 120);
      },
      error: (error) => showToast("Chrome 书签操作未完成", error?.message || "请稍后重试", "error"),
    });
    await siteLibraryContext?.load();
    recentPageHistory = Array.isArray(appState.browsingHistory) ? appState.browsingHistory : [];
    void refreshSidebarMediaStatus();
    void refreshSiteRecentHistory();
    renderCompanionRuntime(await window.siteNest?.getCompanionRuntime?.());
    companionWeather = await window.siteNest?.getCompanionWeather?.() || companionWeather;
    renderCompanionWeather(companionWeather);
    await loadShortcuts();
    timelineState = {
      ...timelineState,
      tracks: Array.isArray(appState.timelineTracks) ? appState.timelineTracks : [],
      settings: appState.timelineUiSettings || timelineState.settings,
      events: [],
      loadedYear: null,
    };
    await loadSearchState();
    activeSettingsSection = searchState.settings.settingsLastSection || "general";
    showSettingsSection(activeSettingsSection, "", { persist: false, pushHistory: false, force: true });
    desiredWorkspaceId = activeWorkspaceId();
    renderAll();
    await loadGoogleSyncStatus();
    await loadTranslationStatus();
    await loadTasks();
    await loadHabits();
    await loadContentTags({ silent: true });
    await loadUserScripts();
    await loadBrowserLifecycle();
    await loadZohoConnectorStatus();
    if (activeWorkspaceId() === "work") void loadZohoDashboard();
    const persistedBrowser = appState.workspaceBrowserStates?.[activeWorkspaceId()];
    if (
      (persistedBrowser?.currentURL || persistedBrowser?.tabs?.length) &&
      typeof window.siteNest?.setActiveWorkspace === "function"
    ) {
      const restored = await window.siteNest.setActiveWorkspace(activeWorkspaceId());
      applyReturnedState(restored);
      desiredWorkspaceId = activeWorkspaceId();
      renderAll();
      if (!restoreWorkspaceBrowserPresentation(restored?.browserState)) {
        clearWorkspaceBrowserPresentation(activeWorkspaceId(), { showHome: true });
      }
    }
    await loadSystemInfo();
    await loadAssistants();
    if (currentAutomationTab === "logs") await loadExecutionLogs();
    const startupSettingsTarget = parseSettingsRoute(window.location.hash.slice(1));
    if (startupSettingsTarget) {
      navigateTo("settings", {
        section: startupSettingsTarget.section || activeSettingsSection,
        panel: startupSettingsTarget.panel,
        pushHistory: false,
        force: true,
      });
    }
  } catch (error) {
    showToast("应用数据初始化失败", error?.message || "请重新启动栖页", "error");
  }
}

const appInitialization = initialize();
