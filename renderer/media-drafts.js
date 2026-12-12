(function () {
  const copy = value => ({ ...value });
  const equal = (left, right) => Object.keys({ ...left, ...right }).every(key => left?.[key] === right?.[key]);
  function mergeDraft(base, saved) {
    const values = copy(base);
    let conflict = false;
    for (const field of Object.keys(base)) {
      if (saved.values[field] === saved.base[field]) continue;
      if (base[field] !== saved.base[field] && base[field] !== saved.values[field]) conflict = true;
      values[field] = saved.values[field];
    }
    return { values, conflict };
  }
  function createMediaDrafts({ api, changed = () => {}, delay = 180 }) {
    const entries = new Map();
    const keyFor = key => JSON.stringify([key.workspaceId, key.id]);
    const notify = entry => changed(entry);
    const payload = entry => equal(entry.values, entry.base) ? null : { base: copy(entry.base), values: copy(entry.values) };
    function schedule(entry) {
      clearTimeout(entry.timer);
      entry.timer = setTimeout(() => void flush(entry).catch(() => {}), delay);
    }
    async function read(entry) {
      try {
        const saved = await api.getFormDraft(entry.key);
        const ownSnapshot = entry.loaded && saved.revision === entry.revision && JSON.stringify(saved.data) === entry.persisted;
        entry.revision = saved.revision;
        entry.persisted = JSON.stringify(saved.data);
        if (saved.data && !ownSnapshot) {
          const merged = mergeDraft(entry.base, saved.data);
          if (entry.edited || merged.conflict) entry.conflict = merged.values;
          else { entry.values = merged.values; entry.restored = true; }
        }
        entry.loaded = true; entry.error = "";
      } catch { entry.error = "本机草稿读取失败，输入仍保留，请重试。"; }
      notify(entry);
      return entry;
    }
    async function open(key, base) {
      const token = keyFor(key);
      let entry = entries.get(token);
      if (!entry) {
        entry = { key, base: copy(base), values: copy(base), revision: 0, persisted: "null", loaded: false,
          edited: false, restored: false, conflict: null, error: "", timer: null, tail: Promise.resolve(), saving: false };
        entries.set(token, entry);
        entry.ready = read(entry);
      } else {
        // Keep only local changes when a formal record changed while this detail was closed.
        const merged = mergeDraft(base, { base: entry.base, values: entry.values });
        entry.base = copy(base);
        if (merged.conflict) { entry.conflict = merged.values; entry.values = copy(base); }
        else entry.values = merged.values;
      }
      await entry.ready;
      return entry;
    }
    function set(entry, values) {
      if (!entry || equal(entry.values, values)) return;
      entry.values = copy(values); entry.edited = true; entry.restored = false;
      notify(entry); schedule(entry);
    }
    function rebase(entry, fields) {
      if (!entry) return;
      Object.assign(entry.base, fields);
      notify(entry); schedule(entry);
    }
    function flush(entry) {
      clearTimeout(entry.timer);
      entry.tail = entry.tail.catch(() => {}).then(async () => {
        await entry.ready;
        if (!entry.loaded || entry.conflict) throw new Error(entry.error || "请先选择恢复或丢弃旧草稿");
        const data = payload(entry);
        const serialized = JSON.stringify(data);
        if (serialized === entry.persisted) return;
        entry.saving = true; entry.error = ""; notify(entry);
        try {
          const result = await api.saveFormDraft({ key: entry.key, revision: entry.revision, data });
          entry.revision = result.revision; entry.persisted = serialized;
        } catch {
          entry.error = "草稿未能保存，输入仍在。请重试保存后再退出。";
          throw new Error(entry.error);
        } finally { entry.saving = false; notify(entry); }
      });
      return entry.tail;
    }
    async function retry(entry) {
      if (!entry.loaded || entry.error) { entry.ready = read(entry); await entry.ready; }
      await flush(entry);
    }
    function discard(entry) {
      clearTimeout(entry.timer);
      const snapshot = copy(entry.values);
      entry.tail = entry.tail.catch(() => {}).then(async () => {
        if (!entry.loaded) throw new Error("草稿尚未读取，请先重试");
        // Clear storage first; do not discard visible input if the write fails.
        const result = await api.saveFormDraft({ key: entry.key, revision: entry.revision, data: null });
        entry.revision = result.revision; entry.persisted = "null"; entry.conflict = null;
        if (equal(entry.values, snapshot)) entry.values = copy(entry.base);
        else schedule(entry);
        entry.restored = false; entry.error = ""; notify(entry);
      });
      return entry.tail;
    }
    function restore(entry) {
      if (!entry.conflict) return;
      entry.values = entry.conflict; entry.conflict = null; entry.restored = true;
      notify(entry); schedule(entry);
    }
    function keep(entry) {
      entry.conflict = null; entry.restored = false;
      notify(entry); schedule(entry);
    }
    async function flushAll() {
      for (;;) {
        const writes = [...entries.values()].map(entry => ({ entry, promise: flush(entry) }));
        const results = await Promise.allSettled(writes.map(write => write.promise));
        if (results.some(result => result.status !== "fulfilled")) return false;
        // Inputs can change while IPC is saving. Drain the latest values too,
        // before the main process is allowed to destroy the renderer.
        if (writes.length === entries.size && writes.every(({ entry, promise }) => entry.tail === promise && JSON.stringify(payload(entry)) === entry.persisted)) return true;
      }
    }
    return { open, set, rebase, flush, flushAll, retry, discard, restore, keep, dirty: entry => Boolean(entry && payload(entry)) };
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { createMediaDrafts, mergeDraft };
  if (typeof window !== "undefined") window.QiyeMediaDrafts = { createMediaDrafts };
})();
