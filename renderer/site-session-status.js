(function (scope) {
  function exactUrl(value) {
    try {
      const url = new URL(String(value || ""));
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  function isCustomerTarget(value) {
    try {
      const url = new URL(value);
      return url.searchParams.has("customerId") || url.searchParams.get("appPage") === "credentials";
    } catch { return false; }
  }

  function matchingSessions(site, sessions) {
    if (!site || site.openMode === "external") return [];
    const siteUrl = exactUrl(site.url);
    const ids = new Set();
    return (sessions || []).filter(session => {
      if (!session?.tabId || ids.has(session.tabId)) return false;
      if (String(session.workspaceId || "personal") !== String(site.workspaceId || "personal")) return false;
      if (String(session.browserProfileId || "default") !== String(site.browserProfileId || "default")) return false;
      const currentUrl = exactUrl(session.url || session.currentURL);
      // A customer record may navigate to another customer while retaining its
      // original siteId. A matching host or siteId alone cannot identify it.
      if (isCustomerTarget(site.url) && (!siteUrl || currentUrl !== siteUrl)) return false;
      if (session.siteId ? String(session.siteId) !== String(site.id) : !siteUrl || currentUrl !== siteUrl) return false;
      ids.add(session.tabId);
      return true;
    }).sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || String(a.tabId).localeCompare(String(b.tabId)));
  }

  function summary(sessions, external = false) {
    const total = sessions.length;
    const sleeping = sessions.filter(session => session.lifecycleState === "suspended").length;
    if (!total) return { title: external ? "外部浏览器打开" : "未打开", detail: "", total, sleeping };
    return {
      title: sleeping === total ? `已休眠 ${total} 页` : `已打开 ${total} 页`,
      detail: sleeping === total ? "切回时恢复网页" : sleeping ? `其中 ${sleeping} 页已休眠` : "",
      total, sleeping,
    };
  }

  function create(options) {
    const doc = options.root.ownerDocument;
    const mounted = new Map();
    let modal, list, error, chooserSiteId = null, selecting = false;
    const make = (tag, className, text) => {
      const node = doc.createElement(tag); node.className = className || "";
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const getSite = id => options.getSites().find(site => site.id === id);
    const getMatches = site => matchingSessions(site, options.getSessions());
    const close = () => { if (modal?.classList.contains("is-open")) options.closeModal(modal, false); };

    async function select(siteId, tabId) {
      if (selecting) return;
      const site = getSite(siteId);
      const session = getMatches(site).find(item => item.tabId === tabId);
      if (!session) {
        const message = "这个网页已关闭或已跳到其他客户，请重新选择。";
        if (modal?.classList.contains("is-open")) { error.textContent = message; refreshChooser(); }
        else options.showToast("网页状态已变化", message, "warning");
        refresh(); return;
      }
      selecting = true;
      if (modal?.classList.contains("is-open")) { modal.setAttribute("aria-busy", "true"); error.textContent = "正在切回网页…"; }
      refresh();
      try {
        const opened = await options.selectSession(session, close);
        if (opened === false && modal?.classList.contains("is-open")) error.textContent = "尚未切回网页，请重试。";
      } catch (problem) {
        if (modal?.classList.contains("is-open")) error.textContent = `无法切回网页。${problem?.message || "请重新选择后重试。"}`;
        else options.showToast("无法切回网页", problem?.message || "请重试", "error", {
          key: `site-session:${siteId}`, actionLabel: "重试", actionCallback: () => select(siteId, tabId),
        });
      } finally {
        selecting = false; modal?.removeAttribute("aria-busy"); refresh();
      }
    }

    function ensureModal() {
      if (modal) return;
      modal = make("div", "modal-backdrop site-session-modal"); modal.id = "siteSessionPicker";
      modal.setAttribute("role", "dialog"); modal.setAttribute("aria-modal", "true"); modal.setAttribute("aria-labelledby", "siteSessionPickerTitle");
      const card = make("section", "modal-card site-session-picker-card");
      const header = make("header", "modal-header");
      const title = make("h2"); title.id = "siteSessionPickerTitle";
      const dismiss = make("button", "secondary-button compact-button", "关闭"); dismiss.type = "button"; dismiss.dataset.closeModal = modal.id;
      header.append(title, dismiss);
      const intro = make("p", "site-session-picker-intro", "选择要切回的网页；休眠中的网页会恢复。也可关闭此窗口后点击站点上的“打开”。");
      list = make("div", "site-session-picker-list");
      error = make("p", "site-session-picker-message"); error.setAttribute("role", "status"); error.setAttribute("aria-live", "polite");
      card.append(header, intro, list, error); modal.append(card); doc.body.append(modal);
      modal.addEventListener("mousedown", event => { if (event.target === modal && !selecting) void scope.QiyeModals?.requestClose(modal); });
      list.addEventListener("keydown", event => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || event.isComposing) return;
        const buttons = [...list.querySelectorAll("button:not(:disabled)")]; if (!buttons.length) return;
        const index = buttons.indexOf(doc.activeElement);
        const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
          : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
        event.preventDefault(); buttons[next].focus();
      });
    }

    function refreshChooser() {
      if (!modal?.classList.contains("is-open")) return;
      const site = getSite(chooserSiteId);
      doc.getElementById("siteSessionPickerTitle").textContent = `切回 · ${site?.name || "站点已删除"}`;
      const sessions = getMatches(site);
      const existing = new Map([...list.children].map(node => [node.dataset.siteSessionTab, node]));
      let removedFocus = false;
      for (const session of sessions) {
        let button = existing.get(session.tabId); existing.delete(session.tabId);
        if (!button) {
          button = make("button", "site-session-option"); button.type = "button"; button.dataset.siteSessionTab = session.tabId;
          button.append(make("strong"), make("small"), make("span", "site-session-option-state"));
          button.addEventListener("click", () => void select(chooserSiteId, session.tabId));
          list.append(button);
        }
        button.disabled = selecting;
        button.children[0].textContent = session.title || site.name || "未命名网页";
        button.children[1].textContent = session.url || "";
        button.children[2].textContent = session.detached ? "独立窗口 · 点击前往" : session.lifecycleState === "suspended" ? "已休眠 · 点击恢复"
          : session.lifecycleState === "restoring" ? "恢复中" : session.loading ? "加载中" : session.active ? "当前网页" : "已打开";
      }
      for (const node of existing.values()) { removedFocus ||= node === doc.activeElement; node.remove(); }
      if (!sessions.length && !error.textContent) error.textContent = "已没有可切回的网页，请关闭后重新打开站点。";
      if (removedFocus) (list.querySelector("button:not(:disabled)") || modal.querySelector("[data-close-modal]")).focus();
      const first = list.querySelector("button"); first?.setAttribute("data-modal-autofocus", "");
      modal.querySelector("[data-close-modal]").disabled = selecting;
    }

    function returnToSite(siteId) {
      const site = getSite(siteId), sessions = getMatches(site);
      if (sessions.length === 1) return select(siteId, sessions[0].tabId);
      if (!sessions.length) { refresh(); options.showToast("这个站点暂无打开的网页", "点击“打开”可重新打开站点。", "warning"); return; }
      ensureModal(); chooserSiteId = siteId; error.textContent = "";
      // Reset only when explicitly opening the chooser, never on runtime updates.
      list.replaceChildren(); options.openModal(modal); refreshChooser();
    }

    function update(entry, sessions) {
      const { site, row, title, detail, back } = entry;
      const status = summary(matchingSessions(site, sessions), site.openMode === "external");
      title.textContent = status.title; detail.textContent = status.detail;
      row.dataset.sessionCount = String(status.total); row.dataset.sleepingCount = String(status.sleeping);
      if (!status.total && doc.activeElement === back) row.querySelector(".site-session-open").focus({ preventScroll: true });
      back.hidden = !status.total; back.disabled = selecting;
      back.textContent = status.total > 1 ? "切回 ▾" : "切回";
      back.setAttribute("aria-label", status.total > 1 ? `选择 ${site.name} 已打开的 ${status.total} 个网页` : `切回 ${site.name}`);
      back.setAttribute("aria-haspopup", status.total > 1 ? "dialog" : "false");
    }

    function mount(site) {
      const row = make("div", "site-session-status"); row.dataset.siteSessionStatus = site.id;
      const copy = make("div", "site-session-copy"), title = make("strong"), detail = make("small"); copy.append(title, detail);
      const actions = make("div", "site-session-actions");
      const open = make("button", "site-session-open", "打开"); open.type = "button";
      open.dataset.siteLibraryFocus = `visit:${site.id}`; open.setAttribute("aria-label", `打开 ${site.name} 的保存地址`);
      open.title = site.openMode === "external" ? "在外部浏览器打开" : "打开站点保存的地址";
      open.addEventListener("click", () => { const latest = getSite(site.id); if (latest) void options.openSite(latest); });
      const back = make("button", "site-session-return", "切回"); back.type = "button"; back.dataset.siteLibraryFocus = `return:${site.id}`;
      back.addEventListener("click", () => void returnToSite(site.id));
      actions.append(open, back); row.append(copy, actions);
      const entry = { site, row, title, detail, back }; mounted.set(site.id, entry); update(entry, options.getSessions());
      return row;
    }

    function refresh() {
      const sessions = options.getSessions();
      for (const [id, entry] of mounted) {
        if (!entry.row.isConnected) { mounted.delete(id); continue; }
        const site = getSite(id); if (!site) continue;
        entry.site = site; update(entry, sessions);
      }
      refreshChooser();
    }
    return { mount, refresh };
  }
  const api = { exactUrl, matchingSessions, summary, create };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (scope) scope.QiyeSiteSessionStatus = api;
})(typeof window !== "undefined" ? window : null);
