const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { RuntimeDiagnostics, sanitizeRuntimeEvent } = require("../../electron/runtime-diagnostics.cjs");
const { diagnosticReport } = require("../../electron/data-safety.cjs");

async function directory(t) {
  const value = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-runtime-diagnostics-"));
  t.after(() => fs.rm(value, { recursive: true, force: true }));
  return value;
}

test("crash and checkin diagnostics persist a bounded queue without free-form payloads", async (t) => {
  const filePath = path.join(await directory(t), "events.json");
  const logger = new RuntimeDiagnostics(filePath, { now: () => new Date("2026-09-08T08:00:00.000Z") });
  await Promise.all(Array.from({ length: 35 }, (_, index) => logger.record({ type: "renderer-gone", source: "browser", processType: "Renderer", reason: "crashed", exitCode: index, url: "https://private.example/token=secret", name: "private-page-title", message: "password-secret" })));
  await logger.record({ type: "checkin", source: "naixi", code: "CHECKIN_TIMEOUT", message: "Bearer super-secret" });
  const restored = new RuntimeDiagnostics(filePath);
  const events = await restored.snapshot();
  assert.equal(events.length, 30);
  assert.equal(events[0].exitCode, 6);
  assert.equal(events.at(-1).code, "CHECKIN_TIMEOUT");
  assert.equal(events.at(-1).timestamp, "2026-09-08T08:00:00.000Z");
  const raw = await fs.readFile(filePath, "utf8");
  for (const secret of ["private.example", "secret", "Bearer", "private-page-title"]) assert.ok(!raw.includes(secret));
  const report = diagnosticReport({ runtimeEvents: [...events, { type: "checkin", source: "secret-site", code: "PASSWORD_SECRET", message: "never-export" }] });
  assert.equal(report.runtimeEvents.length, 30);
  assert.equal(report.runtimeEvents.at(-1).code, "UNKNOWN");
  assert.equal(report.runtimeEvents.at(-1).source, "unknown");
  assert.ok(!JSON.stringify(report).includes("never-export"));
});

test("diagnostic storage failures do not reject or crash callers", async (t) => {
  const root = await directory(t);
  const blocker = path.join(root, "file"); await fs.writeFile(blocker, "block");
  const logger = new RuntimeDiagnostics(path.join(blocker, "diagnostics.json"));
  assert.equal(await logger.record({ type: "child-process-gone", processType: "GPU", reason: "oom", exitCode: 1 }), false);
  assert.equal((await logger.snapshot())[0].code, "CHILD_PROCESS_GONE");
  assert.equal(await logger.record({ type: "private-event" }), false);
});

test("runtime normalizer rejects unknown categories and filters fields", () => {
  assert.equal(sanitizeRuntimeEvent({ type: "arbitrary-secret" }), null);
  const event = sanitizeRuntimeEvent({ type: "child-process-gone", processType: "GPU", reason: "memory-eviction", exitCode: 3221225477, serviceName: "private service" });
  assert.equal(event.reason, "memory-eviction");
  assert.equal(event.exitCode, 3221225477);
  assert.equal(event.serviceName, undefined);
});
