(function (scope) {
  function createGuard(doc, win = doc?.defaultView) {
    let composingTarget = null;
    const start = event => { composingTarget = event.target; };
    const end = event => { if (composingTarget === event.target) composingTarget = null; };
    const reset = () => { composingTarget = null; };
    doc?.addEventListener('compositionstart', start, true);
    doc?.addEventListener('compositionend', end, true);
    doc?.addEventListener('blur', end, true);
    win?.addEventListener('blur', reset);
    return {
      isComposing(event) {
        return Boolean(event?.isComposing || event?.keyCode === 229 || (composingTarget && event?.target === composingTarget));
      },
      destroy() {
        doc?.removeEventListener('compositionstart', start, true);
        doc?.removeEventListener('compositionend', end, true);
        doc?.removeEventListener('blur', end, true);
        win?.removeEventListener('blur', reset);
        reset();
      },
    };
  }
  if (typeof module === 'object' && module.exports) module.exports = { createGuard };
  else scope.QiyeInputGuard = createGuard(scope.document, scope);
})(typeof window !== 'undefined' ? window : globalThis);
