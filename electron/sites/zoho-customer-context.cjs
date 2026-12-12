// This extractor deliberately ignores the ticket body and form values. The
// caller must verify the active Zoho document before and after executing it.
function normalizeCompanyName(value) {
  return String(value || "").normalize("NFKC").replace(/\s+/gu, "").toLocaleLowerCase("en-US");
}

function cleanCompanyName(value) {
  if (typeof value !== "string" || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)) return "";
  const name = value.trim().replace(/\s+/gu, " ").replace(/^(?:公司(?:名称)?|客户(?:名称)?|所属公司|account(?: name)?|company(?: name)?)\s*[:：]\s*/iu, "");
  if (name.length < 2 || name.length > 120 || /[@<>]|https?:\/\/|^\+?[\d\s().-]+$/iu.test(name)) return "";
  return name;
}

function scanZohoCustomerContext(cleanName, normalizeName) {
  const empty = { status: "missing", candidates: [] };
  if (!document.body) return empty;
  let deadline = Date.now() + 100;
  const headingPattern = /^(?:联系人信息|联系信息|contact\s+(?:information|info|details))\s*[:：]?$/iu;
  const otherHeadingPattern = /^(?:主要信息|工单信息|工单属性|Zia数据透视|main\s+information|ticket\s+(?:information|properties))\s*[:：]?$/iu;
  const excluded = "input,textarea,select,option,button,script,style,noscript,article,blockquote,[role='article'],[role='log'],[role='feed'],[contenteditable]:not([contenteditable='false']),[hidden],[aria-hidden='true']";
  const headingExcluded = excluded.replace(",button,", ",");
  const companySuffix = /(?:公司|集团|合作社|事务所|研究院|有限公司|有限责任公司|股份有限公司|(?:^|\s)(?:ltd\.?|limited|inc\.?|incorporated|corp\.?|corporation|llc|gmbh|group|pte\.?)(?:\s|[,.]|$))/iu;
  const visible = (element, isHeading = false) => {
    if (!element || element.closest(isHeading ? headingExcluded : excluded) || !element.getClientRects().length) return false;
    for (let node = element, depth = 0; node && depth < 30; node = node.parentElement, depth++) {
      const style = getComputedStyle(node);
      if (style.visibility === "hidden" || style.visibility === "collapse" || style.display === "none" || Number(style.opacity) === 0) return false;
    }
    return true;
  };
  // Look only at each element's own short label while finding the contact
  // heading; never concatenate a page, ticket, mail or form into a search text.
  const ownLabel = element => {
    let value = "";
    for (const node of element.childNodes) {
      if (node.nodeType === 3) value += node.nodeValue || "";
      if (value.length > 150) return "";
    }
    return value.trim();
  };
  const fieldText = element => {
    if (!visible(element)) return "";
    let value = "", count = 0;
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node && count++ < 60; node = walker.nextNode()) {
      if (Date.now() > deadline) return "";
      if (node.nodeType !== 3 || !visible(node.parentElement)) continue;
      value += node.nodeValue || "";
      if (value.length > 150) return "";
    }
    return cleanName(value);
  };
  const headings = [], otherHeadings = [];
  const pageWalker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT, {
    acceptNode: node => node.matches(headingExcluded) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  for (let node = pageWalker.nextNode(), count = 0; node && count++ < 10000; node = pageWalker.nextNode()) {
    if (Date.now() > deadline) break;
    if (!/^(?:H[1-6]|DIV|SPAN|LABEL|STRONG|P|SUMMARY|LEGEND|BUTTON)$/.test(node.tagName)) continue;
    const label = ownLabel(node);
    if (!headingPattern.test(label) && !otherHeadingPattern.test(label)) continue;
    if (!visible(node, true)) continue;
    (headingPattern.test(label) ? headings : otherHeadings).push(node);
    if (headings.length > 8) return empty;
  }
  // A very large ticket body must not discard a heading already found. The
  // separate candidate budget leaves at most about 200 ms for both phases.
  deadline = Date.now() + 100;
  const findCandidates = scope => {
    const candidates = new Map();
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT);
    for (let node = walker.nextNode(), count = 0; node && count++ < 500; node = walker.nextNode()) {
      if (Date.now() > deadline) break;
      if (!visible(node)) continue;
      const field = ["data-field", "data-field-name", "data-testid", "data-test-id", "data-zcqa"].map(key => node.getAttribute(key) || "").join(" ");
      const accountField = /(?:^|[\s_-])(?:account|company)[_-]?name(?:$|[\s_-])/iu.test(field);
      const href = node.tagName === "A" ? node.getAttribute("href") || "" : "";
      const accountLink = /(?:\/accounts?(?:\/|\?|#|$)|#accounts?(?:\/|$)|[?&]accountId=)/iu.test(href);
      const link = node.tagName === "A" || node.getAttribute("role") === "link";
      if (!accountField && !accountLink && !link && node.children.length) continue;
      const name = fieldText(node);
      if (!name || headingPattern.test(name) || otherHeadingPattern.test(name)) continue;
      if (!accountField && !accountLink && !companySuffix.test(name)) continue;
      const key = normalizeName(name);
      // Prefer a dedicated account field/link when its label and a fallback
      // leaf differ only by casing, whitespace or full-width punctuation.
      if (!candidates.has(key) || accountField || accountLink) candidates.set(key, name);
      if (candidates.size > 12) break;
    }
    return [...candidates.values()];
  };
  const all = new Map();
  for (const heading of headings) {
    for (let scope = heading.parentElement, depth = 0; scope && depth < 7; scope = scope.parentElement, depth++) {
      if (scope === document.body || /^(?:MAIN|HTML)$/.test(scope.tagName) || Date.now() > deadline) break;
      if (otherHeadings.some(node => scope.contains(node)) || headings.some(node => node !== heading && scope.contains(node))) break;
      const boundedCard = scope.tagName === "SECTION" || scope.getAttribute("role") === "region" || /(?:^|[\s_-])(?:card|panel|accordion-item)(?:$|\s)/iu.test(scope.className || "");
      // Zoho also uses plain div contact cards. Allow their compact column,
      // but stop before a wide application/message wrapper with no boundary.
      if (!boundedCard && depth > 0 && scope.getBoundingClientRect().width > Math.max(520, innerWidth * 0.55)) break;
      const candidates = findCandidates(scope);
      if (candidates.length) {
        for (const name of candidates) all.set(normalizeName(name), name);
        break;
      }
      // An explicitly bounded contact card is the last allowed fallback. Do
      // not ascend to adjacent ticket messages if that card contains no firm.
      if (boundedCard) break;
    }
  }
  const candidates = [...all.values()].slice(0, 12);
  if (candidates.length === 1) return { status: "detected", name: candidates[0], candidates };
  return candidates.length ? { status: "ambiguous", candidates } : empty;
}

function buildZohoCustomerContextScript() {
  return `(${scanZohoCustomerContext.toString()})(${cleanCompanyName.toString()}, ${normalizeCompanyName.toString()})`;
}

module.exports = { buildZohoCustomerContextScript, cleanCompanyName, normalizeCompanyName };
