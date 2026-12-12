const fs = require("node:fs");
const { randomUUID } = require("node:crypto");

const STAGES = new Set([
  "process-start", "runner-start", "session-wait", "session-ready",
  "window-create-begin", "window-created", "load-begin", "load-complete", "settle-complete",
  "inspect-begin", "inspect-complete", "result-selected", "submit-begin", "submit-headers", "submit-body",
  "submit-page-response",
  "verify-load-begin", "verify-load-complete", "verify-inspect-begin", "verify-inspect-complete",
  "runner-error", "cleanup-begin", "window-destroy-begin", "window-destroy-return",
  "window-closed", "contents-destroyed", "cleanup-complete", "abort-requested", "scheduler-published",
  "renderer-gone", "main-window-closed", "before-quit", "will-quit",
]);
const STATUSES = new Set(["running", "success", "needs-login", "needs-action", "error"]);
const MAX_BYTES = 64 * 1024;

// A bounded, local-only breadcrumb trail. Flush before each risky native call;
// an async queue can be lost when the main process terminates. Never log content.
function createCheckinTrace(filePath, { io = fs, now = () => new Date(), version = "", pid = process.pid } = {}) {
  const session = randomUUID();
  return (stage, details = {}) => {
    if (!STAGES.has(stage)) return false;
    try {
      const entry = { timestamp: now().toISOString(), session, pid, version: /^\d+\.\d+\.\d+$/.test(version) ? version : "", stage };
      if (STATUSES.has(details.status)) entry.status = details.status;
      for (const key of ["signed", "needsLogin", "captcha", "hasButton", "hasSafeButtonUrl", "aborted"]) {
        if (typeof details[key] === "boolean") entry[key] = details[key];
      }
      if (Number.isInteger(details.httpStatus) && details.httpStatus >= 100 && details.httpStatus <= 599) entry.httpStatus = details.httpStatus;
      if (Number.isSafeInteger(details.exitCode)) entry.exitCode = details.exitCode;
      if (io.existsSync(filePath) && io.statSync(filePath).size >= MAX_BYTES) {
        io.copyFileSync(filePath, `${filePath}.previous`);
        io.writeFileSync(filePath, "");
      }
      io.appendFileSync(filePath, `${JSON.stringify(entry)}\n`, { encoding: "utf8", flush: true });
      return true;
    } catch { return false; } // Logging failure must not alter check-in or shutdown.
  };
}

module.exports = { createCheckinTrace, MAX_BYTES };
