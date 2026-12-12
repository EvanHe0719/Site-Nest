(() => {
  const button = document.getElementById("customerReturnButton") || document.getElementById("detachedCustomerReturnButton"), api = window.siteNest || window.detachedTab;
  if (!button || !api?.getCustomerReturn) return;
  let status = null, busy = false, revision = 0;
  const feedback = document.createElement("div");
  feedback.className = "customer-return-feedback"; feedback.hidden = true;
  feedback.setAttribute("role", "status"); feedback.setAttribute("aria-live", "polite");
  document.body.append(feedback);
  let feedbackTimer;
  function render(value) {
    revision++; status = value || null; button.hidden = !status;
    button.textContent = busy ? "正在返回…" : status?.label || "返回原工单";
    button.title = status?.message || ""; button.disabled = busy;
  }
  function report(message) {
    clearTimeout(feedbackTimer);
    if (typeof showToast === "function") showToast("暂时无法返回", message, "warning");
    else { feedback.textContent = message; feedback.hidden = false; feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 8000); }
  }
  button.addEventListener("click", async () => {
    if (busy || !status) return;
    const targetTabId = status.targetTabId; busy = true; render(status);
    try {
      const result = await api.returnToCustomerSource({ targetTabId });
      if (!result?.ok) report(result?.message || "请回到工单重新选择客户入口。");
    } catch { report("操作未能完成，可以稍后再试。"); }
    finally { busy = false; render(status); }
  });
  if (window.siteNest) api.onBrowserState(snapshot => render(snapshot?.customerReturn));
  else api.onState(snapshot => render(snapshot?.customerReturn));
  const initialRevision = revision;
  void api.getCustomerReturn().then(value => { if (revision === initialRevision) render(value); }).catch(() => {});
})();
