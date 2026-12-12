const assert = require("node:assert/strict");
const test = require("node:test");
const { UserScriptSourceService, MAX_SOURCE_BYTES } = require("../../electron/userscripts/source-service.cjs");
const { parseUserScript } = require("../../electron/userscripts/metadata-parser.cjs");

const SOURCE = "// ==UserScript==\n// @name Recovery fixture\n// @match https://example.com/*\n// ==/UserScript==\nvoid 0;";
const remote = { sourceType: "remoteUrl", sourceUrl: "https://example.com/test.user.js" };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const response = source => ({ status: 200, ok: true, headers: { get: () => null }, text: async () => source });

test("source timeout covers an uncooperative fetch and discards its late response", async () => {
  const fetch = deferred(); let cancelCount = 0, signal;
  const service = new UserScriptSourceService({ timeoutMs: 25, fetchFn: (_url, options) => { signal = options.signal; return fetch.promise; } });
  const start = Date.now();
  await assert.rejects(service.review(remote), error => error.code === "USERSCRIPT_SOURCE_TIMEOUT");
  assert.ok(Date.now() - start < 1000); assert.equal(signal.aborted, true);
  fetch.resolve({ ...response(SOURCE), body: { cancel: () => { cancelCount += 1; } } });
  await pause(0);
  assert.equal(cancelCount, 1); assert.equal(service.reviews.size, 0); assert.equal(service.operations.size, 0);
});

test("owner cancellation interrupts a stalled stream and never issues a late review token", async () => {
  const reading = deferred(); let cancelCount = 0, released = 0;
  const service = new UserScriptSourceService({ fetchFn: async () => ({ ...response(SOURCE), body: { getReader: () => ({
    read: () => reading.promise, cancel: () => { cancelCount += 1; return new Promise(() => {}); }, releaseLock: () => { released += 1; },
  }) } }) });
  const pending = service.review(remote, { owner: 5, requestId: "stream" });
  const rejected = assert.rejects(pending, error => error.code === "USERSCRIPT_SOURCE_CANCELLED");
  await pause(0);
  assert.deepEqual(service.cancel({ owner: 6, requestId: "stream" }), { cancelled: false });
  assert.deepEqual(service.cancel({ owner: 5, requestId: "stream" }), { cancelled: true });
  await rejected;
  reading.resolve({ done: false, value: Buffer.from(SOURCE) }); await pause(0);
  assert.equal(cancelCount, 1); assert.equal(released, 1); assert.equal(service.reviews.size, 0);
});

test("caller AbortSignal cancels fallback response.text and pre-aborted input never fetches", async () => {
  const reading = deferred(); let calls = 0;
  const service = new UserScriptSourceService({ fetchFn: async () => { calls += 1; return { ...response(SOURCE), text: () => reading.promise }; } });
  const controller = new AbortController();
  const pending = service.review(remote, { signal: controller.signal });
  const rejected = assert.rejects(pending, error => error.code === "USERSCRIPT_SOURCE_CANCELLED");
  await pause(0); controller.abort(new Error("secret-token-and-path")); await rejected;
  reading.resolve(SOURCE); await pause(0); assert.equal(service.reviews.size, 0);
  await assert.rejects(service.review(remote, { signal: controller.signal }), error => error.code === "USERSCRIPT_SOURCE_CANCELLED" && !error.message.includes("secret"));
  assert.equal(calls, 1);
});

test("redirects share one total deadline and a hanging redirect cancel cannot stall it", async () => {
  let calls = 0;
  const service = new UserScriptSourceService({ timeoutMs: 55, fetchFn: async () => {
    calls += 1; await pause(22);
    return { status: 302, headers: { get: () => "https://example.com/next.user.js" }, body: { cancel: () => new Promise(() => {}) } };
  } });
  const start = Date.now();
  await assert.rejects(service.review(remote), error => error.code === "USERSCRIPT_SOURCE_TIMEOUT");
  assert.ok(calls >= 2 && calls <= 3); assert.ok(Date.now() - start < 1000); assert.equal(service.reviews.size, 0);
  await pause(30);
});

test("streaming body and fallback text both use total timeout without late installation reviews", async () => {
  for (const streaming of [false, true]) {
    let cancelled = false;
    const stalled = new Promise(() => {});
    const service = new UserScriptSourceService({ timeoutMs: 20, fetchFn: async () => ({ ...response(SOURCE),
      ...(streaming ? { body: { getReader: () => ({ read: () => stalled, cancel: () => { cancelled = true; }, releaseLock: () => undefined }) } } : { text: () => stalled }),
    }) });
    await assert.rejects(service.review(remote), error => error.code === "USERSCRIPT_SOURCE_TIMEOUT");
    assert.equal(service.reviews.size, 0); if (streaming) assert.equal(cancelled, true);
  }
});

test("HTTPS, no-credentials, redirect limits and byte limits survive cancellation support", async () => {
  let calls = 0;
  const service = new UserScriptSourceService({ fetchFn: async () => { calls += 1; return response(SOURCE); } });
  for (const url of ["http://example.com/a", "https://user:secret@example.com/a", "file:///x"]) await assert.rejects(service.review({ ...remote, sourceUrl: url }));
  assert.equal(calls, 0);
  service.fetchFn = async () => ({ status: 302, headers: { get: () => "http://example.com/down" } });
  await assert.rejects(service.review(remote), /HTTPS/);
  service.fetchFn = async () => ({ status: 302, headers: { get: () => remote.sourceUrl } });
  await assert.rejects(service.review(remote), /重定向次数/);
  let cancelled = false;
  service.fetchFn = async () => ({ ...response(SOURCE), headers: { get: () => String(MAX_SOURCE_BYTES + 1) }, body: { cancel: () => { cancelled = true; } } });
  await assert.rejects(service.review(remote), /1 MB/); assert.equal(cancelled, true);
  service.fetchFn = async () => response("x".repeat(MAX_SOURCE_BYTES + 1));
  await assert.rejects(service.review(remote), /1 MB/); assert.equal(service.reviews.size, 0);
});

test("stream byte limit does not await an uncooperative cancel", async () => {
  const service = new UserScriptSourceService({ timeoutMs: 100, fetchFn: async () => ({ ...response(SOURCE), body: { getReader: () => ({
    read: async () => ({ value: Buffer.alloc(MAX_SOURCE_BYTES + 1), done: false }), cancel: () => new Promise(() => {}), releaseLock: () => undefined,
  }) } }) });
  await assert.rejects(service.review(remote), /1 MB/); assert.equal(service.reviews.size, 0);
});

test("owner-bound confirmations cannot be stolen; cancellation invalidates a completed review", async () => {
  const service = new UserScriptSourceService();
  const review = await service.review({ sourceCode: SOURCE }, { owner: 11, requestId: "ready" });
  assert.throws(() => service.consume(review.reviewToken, { owner: 12 }), error => error.code === "USERSCRIPT_REVIEW_OWNER");
  assert.deepEqual(service.cancel({ owner: 11, requestId: "ready" }), { cancelled: true });
  assert.throws(() => service.consume(review.reviewToken, { owner: 11 }), /过期/);
  const accepted = await service.review({ sourceCode: SOURCE }, { owner: 11 });
  assert.equal(service.consume(accepted.reviewToken, { owner: 11 }).script.sourceCode, SOURCE);
});

test("cancelOwner revokes outstanding calls and completed tokens only for that window", async () => {
  const service = new UserScriptSourceService({ fetchFn: () => new Promise(() => {}) });
  const other = await service.review({ sourceCode: SOURCE }, { owner: 2 });
  const ready = await service.review({ sourceCode: SOURCE }, { owner: 1 });
  const pending = service.review(remote, { owner: 1, requestId: "pending" });
  const rejected = assert.rejects(pending, error => error.code === "USERSCRIPT_SOURCE_CANCELLED");
  await assert.rejects(service.review(remote, { owner: 1, requestId: "pending" }), error => error.code === "USERSCRIPT_SOURCE_BUSY");
  service.cancelOwner(1); await rejected;
  assert.throws(() => service.consume(ready.reviewToken, { owner: 1 }), /过期/);
  assert.equal(service.consume(other.reviewToken, { owner: 2 }).script.sourceCode, SOURCE);
});

test("update confirmations retain an immutable base source and scope for final commit checks", async () => {
  const previous = parseUserScript(SOURCE, { id: "existing", sourceType: "remoteUrl", sourceUrl: remote.sourceUrl, workspaceIds: ["work"], browserProfileIds: ["profile-one"] });
  const fetching = deferred();
  const service = new UserScriptSourceService({ fetchFn: () => fetching.promise });
  const pending = service.review(remote, { updateOf: previous.id, previousScript: previous, previousHash: previous.sourceHash });
  const expected = structuredClone(previous);
  previous.workspaceIds.push("personal"); previous.sourceHash = "changed"; previous.sourceUrl = "https://changed.example.com";
  fetching.resolve(response(SOURCE + "\nvoid 1;"));
  const review = service.consume((await pending).reviewToken);
  assert.equal(review.baseHash, expected.sourceHash); assert.equal(review.baseScript.sourceUrl, expected.sourceUrl);
  assert.deepEqual(review.baseScript.workspaceIds, ["work"]); assert.deepEqual(review.baseScript.browserProfileIds, ["profile-one"]);
});

test("network diagnostics never expose rejected fetch details or source URL parameters", async () => {
  const service = new UserScriptSourceService({ fetchFn: async () => { throw new Error("C:\\private\\code.js https://example.com/?token=SECRET"); } });
  await assert.rejects(service.review(remote), error => error.code === "USERSCRIPT_SOURCE_NETWORK" && !/private|SECRET|example/.test(error.message));
});
