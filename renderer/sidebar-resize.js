(() => {
  const STORAGE_KEY = "site-nest.sidebar-width";
  const MIN_WIDTH = 220;
  const MAX_WIDTH = 420;

  window.createSidebarResize = ({ shell, sidebar, handle, onChange, onDragStart, onDragEnd }) => {
    let preferredWidth = null;
    let drag = null;
    try {
      const stored = Number(localStorage.getItem(STORAGE_KEY));
      if (Number.isFinite(stored) && stored >= MIN_WIDTH && stored <= MAX_WIDTH) preferredWidth = stored;
    } catch { /* Resizing remains available without local storage. */ }
    const maxWidth = () => Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, innerWidth - 640));
    const defaultWidth = () => innerWidth <= 1220 ? 244 : 272;
    const clamp = width => Math.round(Math.max(MIN_WIDTH, Math.min(maxWidth(), width)));
    const refresh = () => {
      const width = clamp(preferredWidth ?? defaultWidth());
      shell.style.setProperty("--sidebar-width", `${width}px`);
      handle.setAttribute("aria-valuemin", String(MIN_WIDTH));
      handle.setAttribute("aria-valuemax", String(maxWidth()));
      handle.setAttribute("aria-valuenow", String(width));
      handle.setAttribute("aria-valuetext", `${width} 像素`);
      onChange();
    };
    const save = () => {
      try {
        if (preferredWidth === null) localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, String(preferredWidth));
      } catch { /* The current width is still usable for this window. */ }
    };
    const finish = (commit = true) => {
      if (!drag) return;
      const previous = drag;
      drag = null;
      if (!commit) preferredWidth = previous.preference;
      refresh();
      shell.classList.remove("is-sidebar-resizing");
      if (handle.hasPointerCapture(previous.id)) handle.releasePointerCapture(previous.id);
      if (commit) save();
      onDragEnd();
    };
    handle.addEventListener("pointerdown", event => {
      if (event.button !== 0 || drag || shell.classList.contains("is-sidebar-collapsed")) return;
      event.preventDefault();
      handle.focus({ preventScroll: true });
      handle.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, width: sidebar.getBoundingClientRect().width, preference: preferredWidth };
      shell.classList.add("is-sidebar-resizing");
      onDragStart();
    });
    window.addEventListener("pointermove", event => {
      if (!drag || event.pointerId !== drag.id || !(event.buttons & 1)) return;
      // Hiding a native child view can deliver a hover before pending pointer
      // capture is applied. Recover on the next pressed move, including when
      // its target is now the page placeholder rather than the narrow handle.
      if (!handle.hasPointerCapture(event.pointerId)) {
        try { handle.setPointerCapture(event.pointerId); } catch { /* Window events still finish an in-window drag. */ }
      }
      preferredWidth = clamp(drag.width + event.clientX - drag.x);
      refresh();
    }, true);
    window.addEventListener("pointerup", event => {
      if (drag?.id === event.pointerId) finish();
    }, true);
    window.addEventListener("pointercancel", event => {
      if (drag?.id === event.pointerId) finish(false);
    }, true);
    handle.addEventListener("dblclick", () => {
      preferredWidth = null;
      save();
      refresh();
    });
    handle.addEventListener("keydown", event => {
      if (event.key === "Escape" && drag) {
        event.preventDefault();
        finish(false);
        return;
      }
      if (drag || !["ArrowLeft", "ArrowRight", "Home", "End", "Enter"].includes(event.key)) return;
      event.preventDefault();
      const step = event.shiftKey ? 40 : 10;
      if (event.key === "Enter") preferredWidth = null;
      else if (event.key === "Home") preferredWidth = MIN_WIDTH;
      else if (event.key === "End") preferredWidth = maxWidth();
      else preferredWidth = clamp(sidebar.getBoundingClientRect().width + (event.key === "ArrowRight" ? step : -step));
      save();
      refresh();
    });
    window.addEventListener("blur", () => finish());
    window.addEventListener("resize", refresh);
    refresh();
    return { cancel: () => finish(false) };
  };
})();
