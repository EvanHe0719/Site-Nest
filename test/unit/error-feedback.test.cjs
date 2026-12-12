const test = require("node:test");
const assert = require("node:assert/strict");
const { describe } = require("../../renderer/error-feedback.js");

test("technical failures are classified only from an explicit status, code or recognizable reason", () => {
  const cases = [
    [{ code: "ENOSPC", message: "write failed" }, /磁盘可用空间不足.*释放一些空间/],
    [new Error("EBUSY: resource busy"), /文件正在被其他程序使用.*关闭占用/],
    [{ status: 401, message: "Rejected" }, /登录或授权未通过.*检查登录状态/],
    [new Error("HTTP 403 Forbidden"), /没有足够的权限.*检查账号/],
    [{ code: "EACCES", message: "permission denied" }, /没有足够的权限/],
    [new Error("HTTP status code: 429"), /请求过于频繁.*稍候/],
    [{ code: "ERR_INTERNET_DISCONNECTED" }, /网络已断开.*恢复网络/],
    [new Error("request timed out"), /等待超时.*检查网络/],
    [new Error("getaddrinfo ENOTFOUND fixture.invalid"), /无法连接到服务.*服务地址/],
    [{ status: 409 }, /内容已发生变化.*重新读取最新内容/],
    [{ code: "VALIDATION_ERROR" }, /提交的信息未通过检查.*输入格式/],
  ];
  for (const [error, expected] of cases) {
    const actual = describe(error, { fallback: "连接检查未完成" });
    assert.match(actual, /^连接检查未完成：/);
    assert.match(actual, expected);
  }
});

test("raw IPC wrappers, local paths, URLs and credential-like details never reach feedback", () => {
  const cases = [
    "Error invoking remote method 'customers:save': Error: 保存失败 C:\\Users\\Fixture\\secret.json",
    "读取失败 N:/个人项目/private.json",
    "读取失败 \\\\fixture-server\\credentials\\file.json",
    "读取失败 https://fixture.invalid/?password=unit-only-placeholder",
    "读取失败 /Users/fixture/private.json",
    "读取失败 Bearer unit-only-placeholder",
    "读取失败 token=unit-only-placeholder",
    "读取失败 密码：unit-only-placeholder",
    "读取失败 ?customerId=167&token=unit-only-placeholder",
    "读取失败\n at onSave (private.js:32:1)",
    "读取失败 abcdefghijklmnopqrstuvwxyz0123456789",
  ];
  for (const message of cases) {
    const actual = describe(new Error(message), { fallback: "客户入口读取失败" });
    assert.equal(actual, "客户入口读取失败。请检查后再手动重试。");
  }
  const known = describe(new Error("Error invoking remote method 'test:read': Error: HTTP 401 Unauthorized https://fixture.invalid/?token=unit-only-placeholder"), { fallback: "状态读取失败" });
  assert.match(known, /^状态读取失败：登录或授权未通过/);
  assert.doesNotMatch(known, /fixture|token|Unauthorized|remote|401/);
});

test("actionable local validation remains specific while unknown errors make no claims about cause or persistence", () => {
  assert.equal(describe(new Error("Error invoking remote method 'test:save': Error: 请输入客户名称，最多 80 个字符"), { fallback: "客户入口保存未完成" }),
    "客户入口保存未完成：请输入客户名称，最多 80 个字符。");
  const validation = "请粘贴 Customer 账号资料页链接，需包含 appPage=credentials 和有效的 customerId；不要包含登录令牌或密码";
  assert.match(describe(new Error(validation)), /appPage=credentials.*customerId/);
  for (const error of [new Error("Unexpected failure"), null, {}, new Error("unit 401 failed"), new Error("invalid state after transition")]) {
    const actual = describe(error, { fallback: "操作结果暂时无法确认" });
    assert.equal(actual, "操作结果暂时无法确认。请检查后再手动重试。");
    assert.doesNotMatch(actual, /网络|已保存|已保留|权限|授权/);
  }
});

test("retained input and next action are supplied explicitly, bounded and sanitized", () => {
  const actual = describe(new Error("fetch failed"), { fallback: "列表读取失败", retained: "搜索条件已保留", nextStep: "请点击“重试读取”" });
  assert.equal(actual, "列表读取失败：暂时无法连接到服务。搜索条件已保留。请点击“重试读取”。");
  assert.doesNotMatch(describe(new Error("unexpected"), { retained: true }), /保留|保存/);
  const safe = describe(new Error("unexpected"), { fallback: "失败 token=unit-only-placeholder", retained: "密码：unit-only-placeholder", nextStep: "请打开 C:/private.json" });
  assert.equal(safe, "操作未完成。请检查后再手动重试。");
  assert.equal(describe("输入已保留，请重试。", { retained: "输入已保留" }), "输入已保留，请重试。");
});
