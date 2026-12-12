(() => {
  if (!window.siteNest?.quickTools) return;
  const mail = document.getElementById('mailCodeButton'), downloads = document.getElementById('downloadProgressButton');
  const status = document.getElementById('downloadProgressLabel');
  async function open(mode) { const result = await window.siteNest.quickTools({ action:'open', mode }); if (!result.ok) { downloads.title = result.error; } }
  mail.addEventListener('click', () => void open('mail'));
  downloads.addEventListener('click', () => void open('downloads'));
  function render(value) {
    mail.title = value.mailShortcut ? `验证码助手（${value.mailShortcut}）` : '验证码助手（快捷键被占用，点击打开）';
    const summary = value.summary;
    const label = summary.active ? `${summary.active}项 ${summary.paused ? '暂停' : summary.percent === null ? '下载中' : `${summary.percent}%`}` : '下载';
    status.textContent = label; downloads.classList.toggle('has-downloads', summary.active > 0);
    downloads.title = summary.active ? `${label} · 点击查看进度、暂停或取消` : '查看下载进度与最近文件';
    downloads.setAttribute('aria-label', downloads.title);
  }
  window.siteNest.onQuickDownloads(render);
  void window.siteNest.quickTools({ action:'downloads' }).then(result => { if (result.ok) render(result.value); });
})();
