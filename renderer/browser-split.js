(() => {
  const api = window.siteNest;
  const frame = document.getElementById('webviewFrame'), content = document.getElementById('browserContent');
  if (!api?.browserSplit || !frame || !content) return;
  const start = document.getElementById('browserSplitButton'), customer = document.getElementById('browserCustomerSplit');
  const strip = document.createElement('div'); strip.className = 'browser-split-strip'; strip.hidden = true;
  strip.setAttribute('aria-label', '分屏网页');
  const makeButton = (label, name) => { const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.id = name; strip.append(button); return button; };
  const left = makeButton('', 'browserSplitLeft'), right = makeButton('', 'browserSplitRight');
  left.className = right.className = 'split-page-title';
  const hint = document.createElement('span'); hint.className = 'browser-split-hint'; hint.textContent = '点击页面切换操作对象'; strip.append(hint);
  const swap = makeButton('交换左右', 'browserSplitSwap'), exit = makeButton('退出分屏', 'browserSplitExit');
  content.prepend(strip);
  const divider = document.createElement('div'); divider.id = 'browserSplitDivider'; divider.className = 'browser-split-divider'; divider.hidden = true; divider.tabIndex = 0;
  divider.setAttribute('role', 'separator'); divider.setAttribute('aria-orientation', 'vertical'); divider.setAttribute('aria-label', '调整分屏宽度，左右方向键调整，回车恢复均分');
  divider.setAttribute('aria-valuemin', '25'); divider.setAttribute('aria-valuemax', '75'); frame.append(divider);
  let snapshot = null, drag = null, resizeFrame = 0, wantedRatio = null, actionPending = false;
  const clamp = value => Math.max(0.25, Math.min(0.75, value));
  function paintDivider(ratio = snapshot?.split?.ratio || 0.5) {
    divider.style.left = `${Math.round(Math.max(2, frame.clientWidth - 10) * ratio)}px`;
    divider.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    divider.setAttribute('aria-valuetext', `左侧 ${Math.round(ratio * 100)}%，右侧 ${100 - Math.round(ratio * 100)}%`);
  }
  function render(value) {
    snapshot = value;
    const split = snapshot?.split;
    if (!split && drag) finish(false);
    strip.hidden = divider.hidden = !split;
    content.classList.toggle('has-split', Boolean(split));
    start.disabled = actionPending || !snapshot?.hasOpenPage;
    start.title = split ? '更换分屏网页' : '与另一个网页分屏';
    customer.hidden = !snapshot?.customerReturn?.available || Boolean(split);
    customer.disabled = actionPending;
    if (split) {
      for (const [button, id, side] of [[left, split.leftTabId, '左侧'], [right, split.rightTabId, '右侧']]) {
        const tab = snapshot.tabs?.find(item => item.tabId === id);
        button.textContent = `${side} · ${tab?.title || '网页'}`; button.title = button.textContent;
        button.classList.toggle('is-active', snapshot.activeTabId === id);
        button.setAttribute('aria-pressed', String(snapshot.activeTabId === id));
      }
      paintDivider(drag ? wantedRatio ?? split.ratio : split.ratio);
    }
    if (typeof syncBrowserBounds === 'function') syncBrowserBounds();
  }
  async function run(input, quiet = false) {
    if (!quiet) { if (actionPending) return; actionPending = true; render(snapshot); }
    try { const value = await api.browserSplit(input); render(value); return value; }
    catch (error) { if (typeof showToast === 'function') showToast('分屏操作未完成', error?.message || '请稍后重试', 'warning'); }
    finally { if (!quiet) { actionPending = false; render(snapshot); } }
  }
  function resize(ratio) {
    wantedRatio = clamp(ratio); paintDivider(wantedRatio);
    if (!resizeFrame) resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; if (snapshot?.split && wantedRatio !== null) void run({ action: 'resize', ratio: wantedRatio }, true); });
  }
  function finish(commit = true) {
    if (!drag) return;
    const previous = drag; drag = null;
    if (resizeFrame) { cancelAnimationFrame(resizeFrame); resizeFrame = 0; }
    const ratio = commit ? wantedRatio ?? previous.ratio : previous.ratio;
    if (snapshot?.split) void run({ action: 'resize', ratio }, true);
    wantedRatio = null;
    if (divider.hasPointerCapture(previous.id)) divider.releasePointerCapture(previous.id);
    document.body.classList.remove('is-split-resizing'); api.setBrowserResizing(false);
  }
  start.addEventListener('click', () => void run({ action: 'choose' }));
  customer.addEventListener('click', () => void run({ action: 'customer' }));
  left.addEventListener('click', () => void run({ action: 'focus', tabId: snapshot?.split?.leftTabId }));
  right.addEventListener('click', () => void run({ action: 'focus', tabId: snapshot?.split?.rightTabId }));
  swap.addEventListener('click', () => void run({ action: 'swap' }));
  exit.addEventListener('click', () => void run({ action: 'exit' }));
  divider.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag || !snapshot?.split) return;
    event.preventDefault(); divider.focus({ preventScroll: true }); divider.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, ratio: snapshot.split.ratio }; wantedRatio = drag.ratio;
    document.body.classList.add('is-split-resizing'); api.setBrowserResizing(true);
  });
  window.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId || !(event.buttons & 1)) return;
    if (!divider.hasPointerCapture(event.pointerId)) try { divider.setPointerCapture(event.pointerId); } catch {}
    const rect = frame.getBoundingClientRect(); resize((event.clientX - rect.left - 5) / Math.max(2, rect.width - 10));
  }, true);
  window.addEventListener('pointerup', event => { if (drag?.id === event.pointerId) finish(); }, true);
  window.addEventListener('pointercancel', event => { if (drag?.id === event.pointerId) finish(false); }, true);
  window.addEventListener('blur', () => finish());
  divider.addEventListener('dblclick', () => resize(0.5));
  divider.addEventListener('keydown', event => {
    if (event.key === 'Escape' && drag) { event.preventDefault(); finish(false); return; }
    if (!snapshot?.split || !['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    resize(event.key === 'Home' ? 0.25 : event.key === 'End' ? 0.75 : event.key === 'Enter' ? 0.5 : snapshot.split.ratio + (event.key === 'ArrowRight' ? 0.025 : -0.025));
  });
  new ResizeObserver(() => paintDivider()).observe(frame);
  api.onBrowserState(render);
})();
