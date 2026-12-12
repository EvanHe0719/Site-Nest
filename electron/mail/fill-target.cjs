const { randomBytes } = require('node:crypto');
async function captureTarget(contents) {
  if (!contents || contents.isDestroyed()) return null;
  // Never scan other frames with an old activeElement; use the browser's focused frame.
  for (const frame of [contents.focusedFrame || contents.mainFrame]) {
    const key = `__qiyeOtp_${randomBytes(16).toString('hex')}`;
    try {
      const found = await frame.executeJavaScript(`(() => {
        let el = document.activeElement;
        while(el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        if (!(el instanceof HTMLInputElement) || el.disabled || el.readOnly || !el.getClientRects().length) return false;
        const label = [el.name, el.id, el.placeholder, el.autocomplete, el.getAttribute('aria-label'), ...Array.from(el.labels || []).map(l => l.textContent)].join(' ');
        const explicit = /one-time-code|验证码|校验码|动态码|验证|verification|passcode|otp|(?:^|[_-])code(?:$|[_-])/i.test(label);
        const numeric = ['numeric','decimal'].includes(el.inputMode) && el.maxLength >= 4 && el.maxLength <= 8;
        let elements = [el];
        if (el.maxLength === 1 && ['text','tel','number','password'].includes(el.type)) {
          elements = Array.from((el.form || el.parentElement).querySelectorAll('input')).filter(e => e.maxLength === 1 && !e.disabled && !e.readOnly && e.getClientRects().length);
          if (elements.length < 4 || elements.length > 8 || !elements.includes(el)) return false;
        } else if (!(explicit || numeric) || !['text','tel','number','password'].includes(el.type)) return false;
        window[${JSON.stringify(key)}] = elements;
        return true;
      })()`);
      if (found) return { contents, frame, url: frame.url, key, capturedAt: Date.now() };
    } catch { /* Navigating frames cannot be selected. */ }
  }
  return null;
}
async function fillTarget(target, code, currentContents) {
  if (!target || target.contents !== currentContents || target.contents.isDestroyed() || target.frame.isDestroyed()
    || target.frame.url !== target.url || Date.now() - target.capturedAt > 5 * 60 * 1000) throw new Error('原输入页面已变化，请回到验证码输入框后重新呼出助手');
  if (!/^[A-Za-z0-9]{4,8}$/.test(code)) throw new Error('验证码格式无效');
  const result = await target.frame.executeJavaScript(`(() => {
    const inputs = window[${JSON.stringify(target.key)}];
    if (!inputs?.length || inputs.some(e => !e.isConnected || e.disabled || e.readOnly || !e.getClientRects().length)) return false;
    const code = ${JSON.stringify(code)};
    if (inputs.length > 1 && inputs.length !== code.length) return false;
    if (inputs.length === 1 && inputs[0].maxLength > 0 && inputs[0].maxLength < code.length) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    inputs.forEach((el, index) => { setter.call(el, inputs.length === 1 ? code : code[index]); el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); });
    inputs.at(-1).focus(); delete window[${JSON.stringify(target.key)}]; return true;
  })()`);
  if (!result) throw new Error('输入框已变化或不支持自动填入，请复制验证码');
  return true;
}
module.exports = { captureTarget, fillTarget };
