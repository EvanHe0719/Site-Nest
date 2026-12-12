(() => {
  "use strict";
  const keys = new Set(["assistants", "general", "zoho", "other", "scripts", "resources", "ticket", "development", "connectors", "permissions"]);
  const bound = new WeakSet();
  const preferences = Object.create(null);
  let initialized = false;
  let pending = Promise.resolve();
  let panel = null;

  function reportSaveError() {
    const status = panel?.querySelector("#pageActionGroupStatus");
    if (!status) return;
    status.textContent = "分组状态未保存，可稍后重试。";
    status.hidden = false;
  }

  function save() {
    const snapshot = { ...preferences };
    pending = pending.catch(() => {}).then(async () => {
      if (typeof window.siteNest?.updateUiSettings !== "function") throw new Error("Settings unavailable");
      await window.siteNest.updateUiSettings({ pageActionGroups: snapshot });
      const status = panel?.querySelector("#pageActionGroupStatus");
      if (status) { status.hidden = true; status.textContent = ""; }
    }).catch(reportSaveError);
    return pending;
  }

  function bind(group) {
    const key = group.dataset.pageActionGroup;
    if (!keys.has(key) || bound.has(group)) return group;
    bound.add(group);
    if (typeof preferences[key] === "boolean") group.open = preferences[key];
    // Native details also fires toggle after hydration. Save only a real change.
    let current = group.open;
    group.addEventListener("toggle", () => {
      if (!group.isConnected || current === group.open) return;
      current = group.open;
      preferences[key] = current;
      void save();
    });
    return group;
  }

  function initialize(root, saved = {}) {
    panel = root;
    if (!initialized) {
      for (const key of keys) if (typeof saved?.[key] === "boolean") preferences[key] = saved[key];
      initialized = true;
    }
    for (const group of root.querySelectorAll("details[data-page-action-group]")) bind(group);
  }

  function create(key, title) {
    const group = document.createElement("details");
    group.className = "page-action-group page-action-group--actions";
    group.dataset.pageActionGroup = key;
    const heading = document.createElement("summary");
    const label = document.createElement("span");
    label.textContent = title;
    const count = document.createElement("span");
    count.className = "status-pill";
    heading.append(label, count);
    const body = document.createElement("div");
    body.className = "page-action-group-body page-action-list";
    group.append(heading, body);
    bind(group);
    return { element: group, body, updateCount: () => { count.textContent = `${body.children.length} 项`; } };
  }

  window.QiyePageActionGroups = { initialize, create, flush: () => pending };
})();
