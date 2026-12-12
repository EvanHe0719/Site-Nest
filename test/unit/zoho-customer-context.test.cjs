const test = require("node:test");
const assert = require("node:assert/strict");
const { buildZohoCustomerContextScript, cleanCompanyName, normalizeCompanyName } = require("../../electron/sites/zoho-customer-context.cjs");

test("company matching normalizes full-width parentheses, spacing and case while display keeps the original name", () => {
  const name = "皮纳瑞罗自行车（上海）有限公司";
  assert.equal(cleanCompanyName(`  ${name}  `), name);
  assert.equal(normalizeCompanyName(name), normalizeCompanyName("皮纳瑞罗自行车 (上海) 有限公司"));
  assert.equal(normalizeCompanyName("ＡＣＭＥ Co. LTD"), normalizeCompanyName("acme co. ltd"));
  assert.equal(cleanCompanyName("Account Name: Acme Ltd."), "Acme Ltd.");
});

test("company display rejects mail addresses, URL values, phones, markup and hidden direction controls", () => {
  for (const value of ["test@example.invalid", "https://example.invalid/公司", "+86 186 1111 1111", "<img src=x>", "某公司\u202e", "a".repeat(121), "", null, {}]) {
    assert.equal(cleanCompanyName(value), "", String(value));
  }
});

test("browser extraction has no Node dependency and does not read form values or whole-page innerText", () => {
  const script = buildZohoCustomerContextScript();
  assert.match(script, /联系人信息/);
  assert.doesNotMatch(script, /require\(|\.value\b|\.innerText\b|document\.body\.textContent/);
  assert.match(script, /Date\.now\(\) > deadline/);
});
