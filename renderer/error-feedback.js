(function (scope) {
  const generic = "操作未完成";
  const chinese = /[\u3400-\u9fff]/;
  // Error messages may come from external services. Never echo addresses,
  // credentials, local paths or a stack into an end-user notification.
  function hasTechnicalDetails(value) {
    return /(?:https?|file|ftp|ws|wss):\/\/|[a-z]:[\\/]|\\\\[^\s]+|(?:^|\s)\/(?:Users|home|tmp|var|etc|mnt)\/|(?:\b(?:bearer|authorization|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|token|password|secret|cookie)\b\s*[:= ]\s*\S+)|(?:密码|令牌|密钥)\s*[:：=]\s*\S+|[?&][\w%.-]+=[^\s]+|\bat\s+\S+\s*\(|\b(?:stack|errno|syscall)\s*[:=]|[A-Za-z0-9_-]{32,}/i.test(value);
  }
  function stripWrapper(value) {
    return String(value || "").trim()
      .replace(/^(?:Error:\s*)?Error invoking remote method ["'][^"']+["']:\s*/i, "")
      .replace(/^(?:[A-Za-z]*Error:\s*)+/, "").trim();
  }
  function safeText(value) {
    const text = stripWrapper(value);
    if (!text || text.length > 240 || /[\r\n<>]/.test(text) || hasTechnicalDetails(text) || !chinese.test(text)) return "";
    return text.replace(/[。.!；;\s]+$/, "");
  }
  function codeOf(error, message) {
    const code = String(error?.code || "").toUpperCase();
    const status = Number(error?.status || error?.statusCode || error?.response?.status);
    if (code === "ENOSPC" || /\bENOSPC\b|no space left|磁盘空间不足|磁盘已满/i.test(message)) return "disk";
    if (code === "EBUSY" || /\bEBUSY\b|being used by another process|文件正被占用|文件被占用/i.test(message)) return "busy";
    if (status === 401 || /(?:\bHTTP(?:\/\d(?:\.\d)?)?\s*|\bstatus(?: code)?\s*[:=]?\s*)401\b|\b401\s+Unauthorized\b|\bUNAUTHENTICATED\b/i.test(message) || code === "UNAUTHORIZED") return "auth";
    if (status === 403 || /(?:\bHTTP(?:\/\d(?:\.\d)?)?\s*|\bstatus(?: code)?\s*[:=]?\s*)403\b|\b403\s+Forbidden\b/i.test(message) || ["EACCES", "EPERM", "FORBIDDEN"].includes(code) || /\b(?:EACCES|EPERM)\b/.test(message)) return "permission";
    if (status === 429 || /(?:\bHTTP(?:\/\d(?:\.\d)?)?\s*|\bstatus(?: code)?\s*[:=]?\s*)429\b|\b429\s+Too Many Requests\b|\brate.?limit(?:ed|ing)?\b/i.test(message) || code === "RATE_LIMITED") return "rate";
    if (code === "ERR_INTERNET_DISCONNECTED" || /\bERR_INTERNET_DISCONNECTED\b|网络已断开|当前离线/i.test(message)) return "offline";
    if (["ETIMEDOUT", "ESOCKETTIMEDOUT", "ERR_TIMED_OUT", "UND_ERR_CONNECT_TIMEOUT"].includes(code) || /\b(?:ETIMEDOUT|ESOCKETTIMEDOUT|ERR_TIMED_OUT|TimeoutError)\b|\b(?:request|connection|connect) (?:has )?timed? ?out\b|请求超时|连接超时/i.test(message)) return "timeout";
    if (["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "ERR_NETWORK_CHANGED"].includes(code) || /\b(?:ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ERR_NETWORK_CHANGED)\b|\bFailed to fetch\b|\bfetch failed\b/i.test(message)) return "network";
    if (status === 409 || code === "CONFLICT" || /\bHTTP\s*409\b/.test(message)) return "conflict";
    if (["ERR_INVALID_ARG_VALUE", "ERR_INVALID_ARG_TYPE", "VALIDATION_ERROR", "INVALID_ARGUMENT"].includes(code) || status === 400 || status === 422) return "validation";
    return "";
  }
  const reasons = {
    disk: ["磁盘可用空间不足", "请释放一些空间后，再手动重试"],
    busy: ["文件正在被其他程序使用", "请关闭占用该文件的程序后，再手动重试"],
    auth: ["登录或授权未通过", "请检查登录状态或连接设置，再手动重试"],
    permission: ["当前操作没有足够的权限", "请检查账号或文件访问权限后，再手动重试"],
    rate: ["服务请求过于频繁", "请稍候再手动重试"],
    offline: ["网络已断开", "请恢复网络后，再手动重试"],
    timeout: ["连接或请求等待超时", "请检查网络或服务是否可用，再手动重试"],
    network: ["暂时无法连接到服务", "请检查网络和服务地址，再手动重试"],
    conflict: ["内容已发生变化，本次操作未完成", "请重新读取最新内容，核对后再保存"],
    validation: ["提交的信息未通过检查", "请核对必填项和输入格式后，再提交"],
  };
  function describe(error, { fallback = generic, retained = "", nextStep = "" } = {}) {
    const raw = typeof error === "string" ? error : error?.message || "";
    const message = stripWrapper(raw), code = codeOf(error, message);
    const fallbackText = safeText(fallback) || generic;
    const meaningful = safeText(message);
    const reason = reasons[code];
    const parts = [reason ? `${fallbackText}：${reason[0]}` : meaningful
      ? (meaningful.includes(fallbackText) || fallbackText === generic ? meaningful : `${fallbackText}：${meaningful}`)
      : fallbackText];
    // A caller must explicitly know which current inputs remain on screen.
    // We never infer persistence, draft availability or a successful save.
    const retainedText = typeof retained === "string" ? safeText(retained) : "";
    if (retainedText && !parts[0].includes(retainedText)) parts.push(retainedText);
    const next = safeText(nextStep) || reason?.[1] || "请检查后再手动重试";
    if (!parts.some(part => part.includes(next)) && !(meaningful && !reason && /请|可以|重新|重试/.test(meaningful) && !nextStep)) parts.push(next);
    return parts.join("。").replace(/。+/g, "。") + "。";
  }
  const api = { describe };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else scope.QiyeErrorFeedback = api;
})(typeof window !== "undefined" ? window : globalThis);
