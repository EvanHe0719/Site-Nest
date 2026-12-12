(function (root) {
  const SLOW_LOAD_MS = 8000;

  function failureDetail(error) {
    const value = String(error || "");
    if (/ERR_(?:NAME_NOT_RESOLVED|NAME_RESOLUTION_FAILED)/.test(value)) return "无法找到网站地址，请检查网址或网络 DNS 后重试。";
    if (/ERR_INTERNET_DISCONNECTED/.test(value)) return "网络连接已断开，恢复网络后可以重试。";
    if (/ERR_(?:PROXY_CONNECTION_FAILED|TUNNEL_CONNECTION_FAILED|NO_SUPPORTED_PROXIES)/.test(value)) return "系统代理连接失败，请检查代理是否可用后重试。";
    if (/ERR_(?:CONNECTION_TIMED_OUT|TIMED_OUT)/.test(value)) return "连接超时，网站或当前网络暂时没有响应，可以稍后重试。";
    if (/ERR_(?:CONNECTION_REFUSED|CONNECTION_RESET|CONNECTION_CLOSED|EMPTY_RESPONSE)/.test(value)) return "网站连接被拒绝或中断，可以检查网络后重试。";
    if (/ERR_(?:CERT_|SSL_)/.test(value)) return "网站的安全连接验证失败，请检查系统时间或联系网站管理员。";
    if (/页面进程已停止|页面已关闭/.test(value)) return "网页进程已停止，点击重新加载可恢复此页。";
    // Errors from loadURL can include the complete URL, including credentials
    // and query parameters. Only display a bounded error-code token.
    const code = value.match(/\bERR_[A-Z_]+\b/)?.[0];
    return `暂时无法打开此网页，请检查网络后重试。${code ? `（${code.slice(0, 70)}）` : ""}`;
  }

  function feedback(snapshot = {}, now = Date.now()) {
    if (!snapshot.hasOpenPage) return null;
    if (snapshot.siteIssue?.startsWith("nodeseek-") && snapshot.error) {
      return { kind: "error", title: "网站暂时无法正常访问", detail: snapshot.error, actions: ["reload", "external"] };
    }
    if (snapshot.error) return { kind: "error", title: "网页加载失败", detail: failureDetail(snapshot.error), actions: ["reload", "external"] };
    if (snapshot.navigationStopped) return { kind: "stopped", title: "已停止加载", detail: "已显示的内容仍可浏览，需要时可以重新加载。", actions: ["reload", "external"] };
    if (!snapshot.loading || !Number.isFinite(snapshot.loadStartedAt) || now - snapshot.loadStartedAt < SLOW_LOAD_MS) return null;
    const detail = snapshot.loadPhase === "preparing"
      ? "正在准备浏览身份、系统代理和扩展，请稍候。"
      : snapshot.loadPhase === "rendering"
        ? "网页仍在载入资源；已显示的内容可以继续浏览。"
        : "正在等待网站响应，耗时可能与网站、网络或代理有关。";
    return { kind: "slow", title: "加载时间较长", detail, actions: ["stop", "external"] };
  }

  const api = { SLOW_LOAD_MS, failureDetail, feedback };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.QiyeBrowserLoadFeedback = api;
})(typeof window === "undefined" ? globalThis : window);
