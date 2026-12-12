(function (scope) {
  const WORKSPACES = ["personal", "work", "research"];
  function normalize(value = {}) {
    const position = (number) => String(Math.min(10000000, Math.max(0, Number(number) || 0)));
    return {
      query: String(value.query || "").slice(0, 512),
      filter: ["all", "pinned", "custom"].includes(value.filter) ? value.filter : "all",
      workspaceFilter: value.workspaceFilter === "all" ? "all" : "current",
      groupId: typeof value.groupId === "string" && /^[a-zA-Z0-9_-]{1,512}$/.test(value.groupId) ? value.groupId : "all",
      scrollTop: position(value.scrollTop), scrollLeft: position(value.scrollLeft),
    };
  }

  // UI position is local-only. Reuse the primary database's encrypted, revisioned
  // payload storage without adding these values to synced settings or form UI.
  function create(options) {
    const entries = new Map(WORKSPACES.map(id => [id, {
      values: normalize(), revision: 0, generation: 0, saved: 0, touched: false, failed: false, tail: Promise.resolve(),
    }]));
    let active = null, loaded = false, pendingRestore = false, restoreSequence = 0, warned = false;
    const frame = options.frame || (callback => scope.requestAnimationFrame(callback));
    const notify = () => { if (!warned) { warned = true; options.onError?.(); } };
    const key = workspaceId => ({ kind: "site-library-context", workspaceId, id: "" });
    function write(id) {
      const entry = entries.get(id);
      if (!loaded || !entry || entry.failed || !options.storage?.saveFormDraft) return Promise.resolve(false);
      entry.tail = entry.tail.catch(() => false).then(async () => {
        if (entry.failed || entry.saved === entry.generation) return !entry.failed;
        const generation = entry.generation;
        const values = { ...entry.values };
        try {
          const result = await options.storage.saveFormDraft({ key: key(id), revision: entry.revision, data: { base: {}, values } });
          entry.revision = result.revision;
          entry.saved = generation;
          return true;
        } catch { entry.failed = true; notify(); return false; }
      });
      return entry.tail;
    }
    function capture({ scroll = true } = {}) {
      const entry = entries.get(active);
      if (!entry) return;
      const current = options.read();
      const values = normalize({ ...entry.values, ...current,
        ...(!scroll || pendingRestore || !options.isVisible() ? { scrollTop: entry.values.scrollTop, scrollLeft: entry.values.scrollLeft } : options.readScroll()),
      });
      if (JSON.stringify(values) !== JSON.stringify(entry.values)) {
        entry.values = values; entry.generation += 1; entry.touched = true;
        void write(active);
      }
    }
    function activate(id) {
      if (!entries.has(id) || id === active) return;
      if (active) capture();
      active = id;
      if (!loaded) return;
      options.apply({ ...entries.get(id).values });
      pendingRestore = true; restoreSequence += 1;
    }
    function changed({ resetScroll = false } = {}) {
      if (!active) active = options.workspaceId();
      pendingRestore = false; restoreSequence += 1;
      if (resetScroll && options.isVisible()) options.applyScroll({ scrollTop: 0, scrollLeft: 0 });
      capture();
    }
    function rendered() {
      if (!loaded || !active) return;
      capture({ scroll: false });
      if (!options.isVisible()) { pendingRestore = true; restoreSequence += 1; return; }
      if (!pendingRestore) return;
      const id = active, sequence = ++restoreSequence;
      frame(() => {
        if (sequence !== restoreSequence || id !== active || !pendingRestore || !options.isVisible()) return;
        options.applyScroll(entries.get(id).values);
        pendingRestore = false;
        // Clamp a saved position after deletions to the actual remaining list.
        capture();
      });
    }
    async function load() {
      await Promise.all(WORKSPACES.map(async id => {
        const entry = entries.get(id);
        if (!options.storage?.getFormDraft) return;
        try {
          const result = await options.storage.getFormDraft(key(id));
          entry.revision = result.revision;
          if (!entry.touched) entry.values = normalize(result.data?.values);
        } catch { entry.failed = true; notify(); }
      }));
      loaded = true;
      const id = options.workspaceId();
      active = entries.has(id) ? id : "personal";
      options.apply({ ...entries.get(active).values });
      pendingRestore = true; restoreSequence += 1;
      await Promise.all(WORKSPACES.map(write));
    }
    async function flush() {
      capture();
      const results = await Promise.all(WORKSPACES.map(write));
      return results.every(Boolean);
    }
    return { load, activate, changed, rendered, capture, flush,
      get activeWorkspaceId() { return active; },
    };
  }
  const api = { create, normalize };
  if (typeof module === "object" && module.exports) module.exports = api;
  else scope.QiyeSiteLibraryContext = api;
})(typeof window === "object" ? window : globalThis);
