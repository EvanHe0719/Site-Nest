"use strict";
const elements = Object.fromEntries(["status", "detail", "pairForm", "label", "code", "connectedActions", "pair", "sync", "disconnect", "error"].map((id) => [id, document.getElementById(id)]));
const errorMessages = {
  OFFLINE: "暂时连接不到栖页，请先打开栖页并开启书签同步。", AUTH_REQUIRED: "连接授权已失效，请在栖页重新生成配对码。",
  RATE_LIMITED: "尝试次数较多，请稍后重新生成配对码。", INVALID_CODE: "请填写栖页显示的配对码。",
  BRIDGE_REJECTED: "配对码可能已过期，或栖页暂时无法处理。请重新生成配对码后重试。",
  INVALID_RESPONSE: "连接协议不匹配，请使用随当前栖页版本提供的扩展。",
};
function render(value) {
  const status = value || {};
  elements.status.textContent = ({ connected: "已连接，双向同步已开启", waiting: "已配对，等待同步", offline: "等待栖页连接", "auth-required": "需要重新配对", unpaired: "尚未连接栖页" })[status.status] || "等待连接";
  elements.pairForm.hidden = status.connected && status.status !== "auth-required";
  elements.connectedActions.hidden = !status.connected;
  elements.detail.textContent = status.pendingReceipt ? "上次操作结果等待确认，确认前不会重复执行。" : status.lastSyncAt ? `最近同步：${new Date(status.lastSyncAt).toLocaleString("zh-CN")}` : "连接后可以在栖页新增、改名、移动和删除 Chrome 书签。";
  if (status.label) elements.label.value = status.label;
}
async function send(type, data = {}) {
  for (const id of ["pair", "sync", "disconnect"]) elements[id].disabled = true;
  elements.error.textContent = "";
  try {
    const result = await chrome.runtime.sendMessage({ type, ...data });
    if (!result?.ok) throw new Error(result?.code || "UNAVAILABLE");
    render(result.status);
    if (type === "pair") elements.code.value = "";
  } catch (error) { elements.error.textContent = errorMessages[error.message] || "暂时无法完成，请重试或重新打开扩展。"; }
  finally { for (const id of ["pair", "sync", "disconnect"]) elements[id].disabled = false; }
}
elements.pairForm.addEventListener("submit", (event) => { event.preventDefault(); void send("pair", { code: elements.code.value, label: elements.label.value }); });
elements.sync.addEventListener("click", () => void send("sync"));
elements.disconnect.addEventListener("click", () => void send("disconnect"));
void send("status");
