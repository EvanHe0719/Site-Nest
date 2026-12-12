const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCustomerUrl, customerShortcuts, customerSiteInput, requireCustomerShortcut, buildCustomerMenu } = require("../../electron/sites/customer-shortcuts.cjs");
const { WebContextMenuService } = require("../../electron/browser/web-context-menu-service.cjs");
const { fingerprint } = require("../../electron/sites/interaction-store.cjs");
const { normalizeCustomerAliases } = require("../../electron/sites/customer-aliases.cjs");
const url = "http://127.0.0.1:4174/?appPage=credentials&customerId=167";
const site = (id, name, link = url, workspaceId = "work") => ({ id, name, url: link, workspaceId, browserProfileId: "default" });

test("Customer links retain their full target and reject credentials, malformed IDs and unrelated pages", () => {
  assert.equal(parseCustomerUrl(url).url, url);
  assert.equal(parseCustomerUrl(url + "&accountId=5").accountId, "5");
  for (const invalid of [url + "&token=secret", url + "&password=secret", url + "&customerId=2", url + "#password",
    url.replace("customerId=167", "customerId=0"), url.replace("customerId=167", "customerId=1e2"),
    url.replace("credentials", "dashboard"), url.replace("127.0.0.1", "user:secret@127.0.0.1"), "javascript:alert(1)"]) {
    assert.equal(parseCustomerUrl(invalid), null);
  }
});

test("customer name filtering keeps homonyms as explicit choices and never invents a customer association", () => {
  const state = { sites: [site("a", "赢胜公司"), site("b", "赢胜公司", url.replace("167", "168"), "personal"), site("c", "其他公司"), site("d", "赢胜公司", "https://desk.zoho.com/")] };
  assert.deepEqual(customerShortcuts(state, " 赢胜 ").map(item => item.id), ["a", "b"]);
  assert.deepEqual(customerShortcuts(state, "不存在"), []);
  assert.equal(customerShortcuts(state).length, 3);
  assert.equal(requireCustomerShortcut(state, { id: "a", expectedUrl: url }).customerId, "167");
  assert.throws(() => requireCustomerShortcut(state, { id: "a", expectedUrl: url + "&accountId=2" }), /变化/);
  assert.throws(() => requireCustomerShortcut(state, { id: "missing", expectedUrl: url }), /删除/);
});

test("saving a shortcut only builds an ordinary internal site and validates all requested fields", () => {
  const input = customerSiteInput({ name: "赢胜公司", url, workspaceId: "work", password: "must-not-copy" });
  assert.equal(input.url, url); assert.equal(input.openMode, "internal"); assert.equal(input.pinned, false);
  assert.equal(Object.hasOwn(input, "password"), false);
  assert.throws(() => customerSiteInput({ name: "", url, workspaceId: "work" }), /名称/);
  assert.throws(() => customerSiteInput({ name: "客户", url, workspaceId: "unknown" }), /空间/);
  assert.throws(() => customerSiteInput({ name: "客户", url: "https://example.com", workspaceId: "work" }), /链接/);
});

test("native menu offers explicit matching links, bounded choices and a no-match route without opening automatically", () => {
  const calls = [];
  const actions = { open: value => calls.push(["open", value.id]), manage: value => calls.push(["manage", value]), add: value => calls.push(["add", value]) };
  const state = { sites: [site("a", "赢胜公司")] };
  const menu = buildCustomerMenu(state, "赢胜", actions);
  assert.deepEqual(calls, []);
  menu.submenu[0].click(); assert.deepEqual(calls.shift(), ["open", "a"]);
  const missing = buildCustomerMenu(state, "别的公司", actions);
  assert.equal(missing.submenu[0].enabled, false);
  missing.submenu.at(-1).click(); assert.deepEqual(calls.shift(), ["add", "别的公司"]);
  assert.equal(buildCustomerMenu(state, "", actions), null);
  const large = buildCustomerMenu({ sites: Array.from({ length: 20 }, (_, i) => site(String(i), `公司${i}`)) }, "公司", actions);
  assert.equal(large.submenu.length, 15); assert.match(large.submenu.at(-2).label, /全部/);
});

test("Customer menu uses only an explicit noneditable selection and leaves password and form menus untouched", () => {
  let requests = 0;
  const service = new WebContextMenuService({ Menu: {}, clipboard: {}, actions: {
    customerMenu: () => { requests++; return { label: "Customer 客户资料", submenu: [] }; },
  } });
  const wc = { getURL: () => "https://desk.zoho.com/agent/", navigationHistory: {}, isLoading: () => false };
  assert.ok(service.buildTemplate(wc, { selectionText: "赢胜公司" }).some(item => item.label === "Customer 客户资料"));
  assert.equal(requests, 1);
  for (const params of [{ selectionText: "password", inputFieldType: "password", isEditable: true }, { selectionText: "form", isEditable: true }]) {
    assert.ok(!service.buildTemplate(wc, params).some(item => item.label === "Customer 客户资料"));
  }
  assert.equal(requests, 1);
});

test("manual aliases normalize safely and reject excessive or malformed input", () => {
  assert.deepEqual(normalizeCustomerAliases([" 赢胜 ", "赢 胜", "ＹＳ", "ys", "", "Y S", "赢胜 公司"]), ["赢胜", "YS", "赢胜 公司"]);
  for (const value of ["赢胜", null, {}, Array(11).fill("a"), [false], ["a".repeat(81)], ["a\nb"], ["a\u202eb"]]) {
    assert.throws(() => normalizeCustomerAliases(value), /别名/);
  }
  assert.deepEqual(normalizeCustomerAliases([]), []);
});

test("exact customer names and aliases precede pinned partial matches without resolving homonyms automatically", () => {
  const sites=[site("partial", "赢胜集团分公司"),site("name", "赢胜"),site("alias", "YS 总部",url.replace("167","168"))];
  const preferences={partial:{targetHash:fingerprint(url),pinned:true,lastOpenedAt:"2026-10-12"},alias:{targetHash:fingerprint(sites[2].url),aliases:["赢胜", "ＹＳ"]}};
  const matches=customerShortcuts({sites}," 赢 胜 ",preferences);
  assert.equal(matches[2].id,"partial");assert.equal(matches[2].pinned,true);
  assert.deepEqual(matches.slice(0,2).map(item=>item.id).sort(),["alias","name"]);
  assert.ok(matches.slice(0,2).every(item=>item.exactMatch));
  assert.deepEqual(customerShortcuts({sites},"ys",preferences).map(item=>item.id),["alias"]);
  const calls=[];
  const menu=buildCustomerMenu({sites},"赢胜",{open:item=>calls.push(item.id),manage:()=>{},add:()=>{}},preferences);
  assert.equal(calls.length,0);assert.ok(menu.submenu[0].label.includes(matches[0].name));
  assert.equal(customerShortcuts({sites},"",preferences)[0].id,"partial");
});

test("aliases cannot leak onto a changed Customer target and malformed stored aliases are ignored", () => {
  const original=site("a","甲公司"),preference={a:{targetHash:fingerprint(url),aliases:["老简称"]}};
  assert.equal(customerShortcuts({sites:[original]},"老简称",preference).length,1);
  assert.equal(customerShortcuts({sites:[{...original,url:url.replace("167","168")}]},"老简称",preference).length,0);
  assert.deepEqual(customerShortcuts({sites:[original]},"",{a:{...preference.a,aliases:{unsafe:true}}})[0].aliases,[]);
});
