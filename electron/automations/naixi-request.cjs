const NAIXI_REQUEST_WORLD_ID = 1003;
const NAIXI_ORIGIN = "https://forum.naixi.net";

// Run in a separate JS world so page scripts cannot replace fetch. The browser
// supplies this page's existing cookies; no credentials are copied or exported.
async function naixiPageRequest(formhash) {
  if (location.origin !== "https://forum.naixi.net") return { failed: true };
  const endpoint = new URL("/plugin.php", location.origin);
  endpoint.searchParams.set("id", "k_misign:sign");
  endpoint.searchParams.set("operation", "qiandao");
  endpoint.searchParams.set("formhash", formhash);
  endpoint.searchParams.set("format", "empty");
  endpoint.searchParams.set("inajax", "1");
  endpoint.searchParams.set("ajaxtarget", "JD_sign");
  try {
    const response = await fetch(endpoint.href, {
      method: "GET",
      credentials: "same-origin",
      mode: "same-origin",
      redirect: "error",
      referrer: location.href,
      referrerPolicy: "same-origin",
      headers: { accept: "*/*", "x-requested-with": "XMLHttpRequest" },
    });
    return { ok: response.ok, status: response.status, text: (await response.text()).slice(0, 1200) };
  } catch { return { failed: true }; }
}

async function submitNaixiInPage(contents, formhash, signal) {
  signal?.throwIfAborted();
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(formhash)) throw new Error("签到令牌格式无效，已停止操作");
  if (contents.isDestroyed() || new URL(contents.getURL()).origin !== NAIXI_ORIGIN) {
    throw new Error("签到页面已关闭或离开奶昔论坛，已停止操作");
  }
  let result;
  try {
    result = await contents.executeJavaScriptInIsolatedWorld(NAIXI_REQUEST_WORLD_ID, [{
      code: `(${naixiPageRequest.toString()})(${JSON.stringify(formhash)})`,
    }]);
  } catch {
    signal?.throwIfAborted();
    throw new Error("签到页面请求已中断，请打开页面核对结果");
  }
  signal?.throwIfAborted();
  if (!result || result.failed || typeof result.ok !== "boolean" || !Number.isInteger(result.status) || typeof result.text !== "string") {
    throw new Error("签到页面请求失败或被拦截，请打开页面检查后重试");
  }
  return { ok: result.ok, status: result.status, text: result.text.slice(0, 1200) };
}

module.exports = { submitNaixiInPage, naixiPageRequest, NAIXI_REQUEST_WORLD_ID };
