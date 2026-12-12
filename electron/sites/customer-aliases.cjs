const MAX_ALIASES = 10;
const MAX_ALIAS_LENGTH = 80;

function customerSearchText(value) {
  return String(value || "").normalize("NFKC").toLowerCase().replace(/\s+/g, "").slice(0, 120);
}

function normalizeCustomerAliases(input) {
  if (!Array.isArray(input) || input.length > MAX_ALIASES) throw new Error("客户别名最多 10 个，请每行填写一个");
  const seen = new Set(), result = [];
  for (const value of input) {
    if (typeof value !== "string" || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)) throw new Error("客户别名格式无效，请每行填写一个普通名称");
    const alias = value.normalize("NFKC").trim().replace(/\s+/g, " ");
    if (alias.length > MAX_ALIAS_LENGTH) throw new Error("每个客户别名最多 80 个字符");
    const key = customerSearchText(alias);
    if (key && !seen.has(key)) { seen.add(key); result.push(alias); }
  }
  return result;
}

function savedCustomerAliases(value) {
  try { return normalizeCustomerAliases(value); } catch { return []; }
}

module.exports = { customerSearchText, normalizeCustomerAliases, savedCustomerAliases };
