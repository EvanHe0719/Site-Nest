const fsp = require("node:fs/promises");
const { atomicWriteJson } = require("./state-store.cjs");

const TYPES = new Set(["renderer-gone", "child-process-gone", "checkin"]);
const SOURCES = new Set(["shell", "browser", "automation", "companion", "naixi", "nodeseek", "unknown"]);
const PROCESS_TYPES = new Set(["Renderer", "Utility", "Zygote", "Sandbox helper", "GPU", "Pepper Plugin", "Pepper Plugin Broker", "Unknown"]);
const REASONS = new Set(["clean-exit", "abnormal-exit", "killed", "crashed", "oom", "launch-failed", "integrity-failure", "memory-eviction", "unknown"]);
const CODES = new Set(["CHECKIN_CANCELLED", "CHECKIN_TIMEOUT", "ERR_FAILED", "ERR_ABORTED", "ERR_CONNECTION_REFUSED", "ERR_CONNECTION_RESET", "ERR_NAME_NOT_RESOLVED", "ERR_TIMED_OUT", "RENDERER_GONE", "CHILD_PROCESS_GONE", "UNKNOWN"]);

function sanitizeRuntimeEvent(input) {
  if (!input || !TYPES.has(input.type)) return null;
  const parsed = new Date(input.timestamp);
  return {
    timestamp: input.timestamp && !Number.isNaN(parsed.valueOf()) ? parsed.toISOString() : null,
    type: input.type,
    source: SOURCES.has(input.source) ? input.source : "unknown",
    processType: PROCESS_TYPES.has(input.processType) ? input.processType : "Unknown",
    reason: REASONS.has(input.reason) ? input.reason : "unknown",
    code: input.type === "renderer-gone" ? "RENDERER_GONE" : input.type === "child-process-gone" ? "CHILD_PROCESS_GONE" : CODES.has(input.code) ? input.code : "UNKNOWN",
    exitCode: Number.isSafeInteger(input.exitCode) ? input.exitCode : null,
  };
}

class RuntimeDiagnostics {
  constructor(filePath, { now = () => new Date() } = {}) {
    this.filePath = filePath;
    this.now = now;
    this.events = null;
    this.queue = Promise.resolve();
  }
  async load() {
    if (this.events) return this.events;
    try {
      const stat = await fsp.stat(this.filePath);
      if (!stat.isFile() || stat.size > 64 * 1024) throw new Error("Invalid diagnostic store");
      const value = JSON.parse(await fsp.readFile(this.filePath, "utf8"));
      this.events = (value?.version === 1 && Array.isArray(value.events) ? value.events : []).map(sanitizeRuntimeEvent).filter(Boolean).slice(-30);
    } catch { this.events = []; }
    return this.events;
  }
  record(input) {
    const event = sanitizeRuntimeEvent({ ...input, timestamp: this.now() });
    if (!event) return Promise.resolve(false);
    this.queue = this.queue.catch(() => undefined).then(async () => {
      const events = await this.load();
      this.events = [...events, event].slice(-30);
      try { await atomicWriteJson(this.filePath, { version: 1, events: this.events }); return true; }
      catch { return false; } // Diagnostics must never cause another crash.
    });
    return this.queue;
  }
  async snapshot() {
    await this.queue.catch(() => undefined);
    return (await this.load()).map((event) => ({ ...event }));
  }
}

module.exports = { RuntimeDiagnostics, sanitizeRuntimeEvent };
