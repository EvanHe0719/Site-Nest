(function (scope) {
  "use strict";
  const controllers = new WeakMap();
  function bind(container, options = {}) {
    if (!container) return null;
    if (controllers.has(container)) return controllers.get(container);
    const actions = options.actions || container.querySelector('.modal-actions, .translation-form-actions, .connector-form-actions');
    if (!actions) throw new Error('Form actions container is required');
    const saveButton = options.saveButton || actions.querySelector('button[type="submit"]');
    const labelTarget = options.labelTarget || saveButton;
    let savedLabelNodes = null;
    const showSaveLabel = kind => {
      if (!labelTarget) return;
      if (kind === 'default') {
        if (savedLabelNodes) { labelTarget.replaceChildren(...savedLabelNodes); savedLabelNodes = null; }
        if (options.saveLabel) labelTarget.textContent = typeof options.saveLabel === 'function' ? options.saveLabel() : options.saveLabel;
        return;
      }
      if (!savedLabelNodes) savedLabelNodes = [...labelTarget.childNodes];
      labelTarget.textContent = kind === 'saving' ? '保存中…' : '重试保存';
    };
    const doc = container.ownerDocument;
    const status = doc.createElement('span');
    status.className = 'form-save-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.setAttribute('aria-atomic', 'true');
    const cancelButton = options.cancelButton || doc.createElement('button');
    if (!options.cancelButton) {
      cancelButton.type = 'button';
      cancelButton.className = 'secondary-button compact-button form-discard-button';
      cancelButton.textContent = '取消修改';
      actions.insertBefore(cancelButton, saveButton ? saveButton.nextSibling : actions.firstChild);
    }
    actions.append(status);
    actions.classList.add('form-action-bar');
    container.classList.add('has-form-actions');
    const fields = () => [...container.querySelectorAll('input,select,textarea')].filter(field => !options.ignore?.(field) && field.type !== 'hidden');
    const snapshot = () => fields().map(field => ({ field, value: field.value, checked: field.checked }));
    const read = options.read || (() => snapshot().map(({ field, value, checked }) => [field.id || field.name, value, /^(checkbox|radio)$/.test(field.type) ? checked : null]));
    const valueKey = () => JSON.stringify(read());
    let baseline = valueKey(), baselineFields = snapshot(), busy = false, dirty = false, failed = false, retrySaveLabel = true, locks = [];
    let saveDisabled = false, cancelDisabled = false, previousFocus = null;
    const report = (message, kind) => {
      status.textContent = message;
      status.dataset.state = kind;
      actions.dataset.state = kind;
    };
    const update = () => {
      if (busy) return;
      dirty = valueKey() !== baseline;
      options.onDirty?.(dirty);
      if (!options.cancelButton) cancelButton.disabled = !dirty;
      showSaveLabel(failed && retrySaveLabel ? 'retry' : 'default');
      if (!failed) report(dirty ? (options.dirtyMessage || '未保存 · 修改仅在当前页面') : '没有未保存的修改', dirty ? 'dirty' : 'clean');
    };
    const unlock = () => {
      locks.forEach(([element, inert]) => { element.inert = inert; });
      locks = [];
      if (saveButton) { saveButton.disabled = saveDisabled; showSaveLabel('default'); }
      cancelButton.disabled = cancelDisabled;
      container.removeAttribute('aria-busy');
      busy = false;
      // Only restore focus if saving itself removed it; never steal a newer focus.
      if (previousFocus?.isConnected && (!doc.activeElement || doc.activeElement === doc.body)) previousFocus.focus({ preventScroll: true });
      previousFocus = null;
    };
    const api = {
      get isBusy() { return busy; },
      get isDirty() { return dirty; },
      get status() { return status; },
      get actions() { return actions; },
      begin() {
        if (busy) return false;
        busy = true; failed = false;
        previousFocus = container.contains(doc.activeElement) ? doc.activeElement : null;
        // Inert leaves controls in FormData and prevents edits throughout awaits.
        locks = [...container.querySelectorAll('input,select,textarea,button')].map(element => [element, element.inert]);
        locks.forEach(([element]) => { element.inert = true; });
        if (saveButton) { saveDisabled = saveButton.disabled; saveButton.disabled = true; showSaveLabel('saving'); }
        cancelDisabled = cancelButton.disabled; cancelButton.disabled = true;
        container.setAttribute('aria-busy', 'true');
        report('保存中… 请稍候', 'saving');
        return true;
      },
      saved(message = '已保存') {
        unlock(); failed = false; baseline = valueKey(); baselineFields = snapshot(); dirty = false;
        options.onDirty?.(false);
        if (!options.cancelButton) cancelButton.disabled = true;
        report(message, 'saved');
      },
      failed(error, details = {}) {
        unlock(); failed = true; retrySaveLabel = details.retryLabel !== false; update();
        const result = scope.QiyeErrorFeedback?.describe(error, { fallback: '保存未完成', retained: '本次输入仍在当前页面', nextStep: '检查后点击“重试保存”。', ...details });
        const message = typeof result === 'string' ? result : result?.message || result?.body || details.fallback || '保存未完成。本次输入仍在当前页面，请检查后点击“重试保存”。';
        report(message, 'error');
      },
      sync(details = {}) {
        if (busy || ((dirty || failed) && !details.force)) return false;
        if (!details.force && !details.message && status.dataset.state === 'saved' && valueKey() === baseline) return true;
        baseline = valueKey(); baselineFields = snapshot(); failed = false; dirty = false;
        options.onDirty?.(false); update();
        if (details.message) report(details.message, details.saved ? 'saved' : 'clean');
        return true;
      },
      resetBaseline(details = {}) { return api.sync({ ...details, force: true }); },
      refresh() { failed = false; update(); },
      async cancel() {
        if (busy) return false;
        if (dirty && !scope.confirm(options.cancelQuestion || '取消本次尚未保存的修改？')) return false;
        if (!api.begin()) return false;
        showSaveLabel('default');
        report('正在取消修改…', 'saving');
        try {
          if (options.reset) await options.reset();
          else baselineFields.forEach(({ field, value, checked }) => { field.value = value; if (/^(checkbox|radio)$/.test(field.type)) field.checked = checked; });
          unlock();
          api.resetBaseline({ message: '已取消修改' });
          return true;
        } catch (error) {
          api.failed(error, { fallback: '取消修改未完成', nextStep: '请稍后重试取消，或继续编辑。', retryLabel: false });
          return false;
        }
      },
    };
    const changed = event => {
      if (busy || options.ignore?.(event.target) || !event.target.matches?.('input,select,textarea')) return;
      failed = false; update();
    };
    container.addEventListener('input', changed);
    container.addEventListener('change', changed);
    if (!options.cancelButton) cancelButton.addEventListener('click', () => { void api.cancel(); });
    controllers.set(container, api); update();
    return api;
  }
  const api = { bind, get: container => controllers.get(container) || null };
  scope.QiyeFormActions = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
