(function (scope) {
  const errors = typeof module !== "undefined" && module.exports ? require("./error-feedback.js") : scope.QiyeErrorFeedback;
  function durationFor(type, options = {}) {
    const provided = options.durationMs !== undefined && Number.isFinite(Number(options.durationMs));
    const duration = provided ? Math.max(500, Number(options.durationMs)) : 4200;
    const actionable = typeof options.actionCallback === "function" && Boolean(options.actionLabel);
    if (actionable) return provided ? Math.max(15000, duration) : null;
    return type === "error" ? Math.max(12000, duration) : duration;
  }

  function create({ document, stack, createIcon, clock = scope }) {
    const live = new Map(), states = new WeakMap();
    const now = () => clock.performance?.now() ?? Date.now();
    const originalParent = stack.parentElement;
    const settingsPage = document.getElementById?.("settingsPage");
    const settingsLayout = settingsPage?.querySelector(".settings-layout");
    function syncSettingsRegion() {
      if (!settingsLayout) return;
      const inline = stack.parentElement === settingsLayout && stack.children.length > 0;
      if (settingsLayout.classList.contains("has-inline-notifications") !== inline) settingsLayout.classList.toggle("has-inline-notifications", inline);
    }
    function syncHost() {
      const modal = scope.QiyeModals?.top?.();
      const settingsHost = settingsPage?.classList.contains("is-visible") ? settingsLayout : null;
      const host = modal?.querySelector(".modal-card, .global-search-card") || modal || settingsHost || originalParent;
      if (host && stack.parentElement !== host) host.appendChild(stack);
      syncSettingsRegion();
    }
    if (scope.MutationObserver) {
      // Keep notifications inside the active dialog's keyboard boundary.
      const observer = new scope.MutationObserver(records => {
        if (records.some(record => record.target === settingsPage || record.target.getAttribute?.("role") === "dialog" ||
          record.target.classList?.contains("modal-backdrop") || record.target.classList?.contains("global-search-backdrop"))) syncHost();
      });
      observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
    }

    function stop(state) {
      if (state.timer !== null) {
        clock.clearTimeout(state.timer);
        state.timer = null;
        state.remaining = Math.max(0, state.remaining - (now() - state.startedAt));
      }
    }
    function dismiss(toast, state = states.get(toast)) {
      if (!state || states.get(toast) !== state) return;
      stop(state);
      const restore = toast.contains(document.activeElement);
      if (live.get(state.key) === toast) live.delete(state.key);
      states.delete(toast);
      toast.remove();
      syncSettingsRegion();
      if (restore && state.opener?.isConnected && !state.opener.disabled) state.opener.focus({ preventScroll: true });
    }
    function resume(toast, state) {
      if (states.get(toast) !== state || state.remaining === null || state.timer !== null || state.busy ||
        state.hovered || toast.contains(document.activeElement)) return;
      state.startedAt = now();
      state.timer = clock.setTimeout(() => dismiss(toast, state), state.remaining);
    }
    function wire(toast) {
      toast.addEventListener("mouseenter", () => {
        const state = states.get(toast); if (!state) return;
        state.hovered = true; stop(state);
      });
      toast.addEventListener("mouseleave", () => {
        const state = states.get(toast); if (!state) return;
        state.hovered = false; resume(toast, state);
      });
      toast.addEventListener("focusin", () => { const state = states.get(toast); if (state) stop(state); });
      toast.addEventListener("focusout", event => {
        const state = states.get(toast); if (!state || toast.contains(event.relatedTarget)) return;
        // activeElement is updated only after the focusout event finishes.
        queueMicrotask(() => resume(toast, state));
      });
      toast.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        event.preventDefault(); event.stopPropagation(); dismiss(toast);
      });
    }

    function show(title, detail = "", type = "success", options = {}) {
      if (type === "error") detail = errors.describe(detail, {
        fallback: title, retained: options.retained, nextStep: options.nextStep,
      });
      syncHost();
      const key = String(options.key || `${type}:${title}`);
      let toast = live.get(key), prior = toast && states.get(toast);
      const hadFocus = Boolean(toast?.contains(document.activeElement));
      const focusedAction = hadFocus && document.activeElement.classList.contains("toast-action");
      if (!toast?.isConnected) {
        if (prior) stop(prior);
        toast = document.createElement("div"); toast.dataset.toastKey = key; wire(toast); live.set(key, toast); prior = null;
      } else { stop(prior); toast.replaceChildren(); }
      const state = { key, remaining: durationFor(type, options), timer: null, startedAt: 0,
        hovered: prior?.hovered || false, busy: false, opener: prior?.opener || document.activeElement };
      states.set(toast, state);
      toast.className = `toast${type === "error" ? " is-error" : ""}`;
      toast.removeAttribute("aria-busy");
      const icon = createIcon(type === "error" ? "alert" : "check", "toast-icon");
      icon.setAttribute("aria-hidden", "true");
      const copy = document.createElement("div"); copy.className = "toast-copy";
      const strong = document.createElement("strong"); strong.textContent = title; copy.appendChild(strong);
      const small = document.createElement("small"); small.textContent = detail;
      if (detail) copy.appendChild(small);
      toast.append(icon, copy);
      let action;
      if (typeof options.actionCallback === "function" && options.actionLabel) {
        toast.classList.add("has-action");
        action = document.createElement("button"); action.type = "button"; action.className = "toast-action";
        const label = String(options.actionLabel).slice(0, 30); action.textContent = label;
        action.addEventListener("click", async () => {
          if (state.busy || states.get(toast) !== state) return;
          state.busy = true; stop(state); action.disabled = true; action.textContent = "处理中…";
          toast.setAttribute("aria-busy", "true");
          try { await options.actionCallback(); dismiss(toast, state); }
          catch (error) {
            if (states.get(toast) !== state) return;
            toast.classList.add("is-error");
            small.textContent = errors.describe(error, { fallback: "操作未完成", nextStep: "请点击按钮重试" }); if (!small.isConnected) copy.appendChild(small);
            state.remaining = null;
          } finally {
            if (states.get(toast) === state) {
              state.busy = false; action.disabled = false; action.textContent = label; toast.removeAttribute("aria-busy");
              resume(toast, state);
            }
          }
        });
        toast.appendChild(action);
      }
      const close = document.createElement("button"); close.type = "button"; close.className = "toast-close";
      close.setAttribute("aria-label", `关闭提示：${title}`); close.title = "关闭提示";
      close.appendChild(createIcon("close")); close.addEventListener("click", () => dismiss(toast, state)); toast.appendChild(close);
      if (!toast.isConnected) stack.appendChild(toast);
      syncSettingsRegion();
      if (hadFocus) (focusedAction && action ? action : close).focus({ preventScroll: true });
      resume(toast, state);
      return toast;
    }
    return { show };
  }
  const api = { create, durationFor };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else scope.QiyeToastFeedback = api;
})(typeof window !== "undefined" ? window : globalThis);
