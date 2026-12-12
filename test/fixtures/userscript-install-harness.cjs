const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createInstallHarness(source = fs.readFileSync(path.join(__dirname, "../../renderer/app.js"), "utf8")) {
  const listeners = {}, calls = [], reviews = [], notices = [], cancelled = [];
  const element = () => ({ value: "", disabled: false, hidden: false, children: [], classList: { open: false,
    contains() { return this.open; }, add() { this.open = true; }, remove() { this.open = false; } },
  append(...values) { this.children.push(...values); }, prepend(value) { this.children.unshift(value); }, remove() {}, setAttribute() {}, addEventListener() {} });
  const dom = Object.fromEntries(["userScriptInstallModal", "userScriptInstallForm", "userScriptInstallType", "userScriptInstallTitle", "userScriptRemoteField", "userScriptSourceField", "userScriptSourceCode", "userScriptRemoteUrl", "userScriptReviewModal"].map(name => [name, element()]));
  const submit = element();
  dom.userScriptList = { parentElement: element() };
  dom.userScriptInstallForm.addEventListener = (name, handler) => { listeners[name] = handler; };
  dom.userScriptInstallForm.querySelector = () => submit;
  dom.userScriptInstallForm.reset = () => { dom.userScriptSourceCode.value = ""; dom.userScriptRemoteUrl.value = ""; };
  const review = type => (text, options) => new Promise((resolve, reject) => calls.push({ type, text, options, resolve, reject }));
  const context = vm.createContext({ dom, crypto: { randomUUID: () => `request-${calls.length}` },
    window: { siteNest: { reviewCreatedUserScript: review("createdInApp"), reviewPastedUserScript: review("pasted"), reviewRemoteUserScript: review("remoteUrl"),
      cancelUserScriptReview: async id => { cancelled.push(id); } } },
    document: { createElement: element, createTextNode: text => text },
    showToast: (...args) => notices.push(args),
    openModal: modal => modal.classList.add(),
    closeModal: modal => { if (typeof context.invalidateUserScriptInstallRequest === "function") context.invalidateUserScriptInstallRequest(); modal.classList.remove(); },
    renderUserScriptReview: value => { reviews.push(value); dom.userScriptReviewModal.classList.add(); },
  });
  const slice = (start, end) => {
    const first = source.indexOf(start), last = source.indexOf(end, first);
    if (first < 0 || last <= first) throw Error(`Cannot locate production handler ${start}`);
    return source.slice(first, last);
  };
  vm.runInContext("let userScriptSourceRequest = null; let userScriptInstallRequest = null; let userScriptReviewConfirmBusy = false;\n" +
    slice("function openUserScriptInstall(type)", source.includes("function userScriptReviewActions()") ? "function userScriptReviewActions()" : "function renderUserScriptReview(review)") +
    slice("function cancelUserScriptSourceRequest()", "async function removeInstalledUserScript(script)") +
    slice('  dom.userScriptInstallForm.addEventListener("submit"', '  dom.confirmUserScriptPermissions.addEventListener("change"'), context);
  return { dom, submit, calls, reviews, notices, cancelled,
    open(type, text = "initial source") { context.openUserScriptInstall(type); if (type === "remoteUrl") dom.userScriptRemoteUrl.value = text; else dom.userScriptSourceCode.value = text; },
    edit(text, signal = true) { dom.userScriptSourceCode.value = text; if (signal) listeners.input?.(); },
    close() { context.closeModal(dom.userScriptInstallModal); },
    send() { return listeners.submit({ preventDefault() {}, submitter: submit }); },
  };
}
module.exports = { createInstallHarness };
