const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const { randomUUID } = require("node:crypto");
const { UserScriptEngine, parseUserScript, upsertUserScript } = require("../../electron/userscripts/index.cjs");

const flush = () => new Promise((resolve) => setImmediate(resolve));
function deferred() { let resolve; const promise = new Promise((done) => { resolve = done; }); return { promise, resolve }; }
function script(id, body, extra = "") {
  return parseUserScript(`// ==UserScript==
// @name ${id}
// @match https://example.com/*
// @run-at document-end
// @grant GM_addStyle
// @grant GM_registerMenuCommand
// @grant GM_xmlhttpRequest
// @grant GM_getValue
// @grant GM_setValue
// @connect api.example.com
${extra}
// ==/UserScript==
${body}`, { id, sourceType: "pasted", enabled: true });
}
function harness(scripts, options = {}) {
  let state = { userScripts: [], userScriptPermissions: [], userScriptExecutions: [], userScriptValues: {}, userScriptVersions: [] };
  for (const item of scripts) state = upsertUserScript(state, item).state;
  const timers = new Map(), intervals = new Map(), frames = new Map(), logs = [], requests = [];
  let handle = 0, url = "https://example.com/page?private_query=never-log", destroyed = false;
  const realm = vm.createContext({
    performance: { now: () => Date.now() }, crypto: { randomUUID },
    setTimeout: (callback) => { const id = ++handle; timers.set(id, callback); return id; },
    clearTimeout: (id) => { timers.delete(id); intervals.delete(id); },
    setInterval: (callback) => { const id = ++handle; intervals.set(id, callback); return id; },
    clearInterval: (id) => { intervals.delete(id); timers.delete(id); },
    requestAnimationFrame: (callback) => { const id = ++handle; frames.set(id, callback); return id; }, cancelAnimationFrame: (id) => frames.delete(id),
  });
  vm.runInContext(`
    class EventTarget {
      constructor() { this.listeners = []; }
      addEventListener(type, callback, options) { this.listeners.push({type,callback,capture:typeof options==='boolean'?options:options?.capture===true}); }
      removeEventListener(type, callback, options) { const capture=typeof options==='boolean'?options:options?.capture===true; this.listeners=this.listeners.filter(x=>x.type!==type||x.callback!==callback||x.capture!==capture); }
      dispatchEvent(event) { for(const item of [...this.listeners]) if(item.type===event.type) typeof item.callback==='function'?item.callback.call(this,event):item.callback.handleEvent(event); }
    }
    class Document extends EventTarget {
      constructor(){super();this.styles=[];this.head={appendChild: node=>this.styles.push(node)};this.documentElement=this.head;}
      createElement(){ const node=new EventTarget(); node.remove=()=>{this.styles=this.styles.filter(x=>x!==node)};return node; }
    }
    class HTMLInputElement extends EventTarget {}
    class MutationObserver { constructor(callback){this.callback=callback;this.active=false;globalThis.observers.push(this);} observe(){this.active=true;} disconnect(){this.active=false;} trigger(){if(this.active)this.callback([],this);} }
    Object.assign(globalThis,{EventTarget,Document,HTMLInputElement,MutationObserver,observers:[],document:new Document()});
    globalThis.window=globalThis;
  `, realm);
  const contents = { id: 70, isDestroyed: () => destroyed, getURL: () => url,
    executeJavaScriptInIsolatedWorld: async (_world, entries) => vm.runInContext(entries[0].code, realm),
  };
  const engine = new UserScriptEngine({
    getState: async () => state, updateState: async (mutator) => { state = mutator(state); }, recordExecution: async (item) => logs.push(item),
    fetchFn: async (requestUrl, init) => { requests.push({ requestUrl, init }); return { status: 200, text: async () => "ok" }; },
    cleanupTimeoutMs: 30, executionTimeoutMs: 100, commandTimeoutMs: 30, ...options,
  });
  realm.qiyeUserScriptHost = { invoke: (token, operation, payload) => engine.handleRuntimeRequest(contents, { token, operation, payload }) };
  const context = { tabId: "tab-test", workspaceId: "personal", browserProfileId: "default" };
  return { engine, contents, context, realm, timers, intervals, frames, logs, requests,
    state: () => state, navigate: (next) => { url = next; engine.cleanup(contents); }, destroy: () => { destroyed = true; engine.cleanup(contents); },
    run: () => engine.runAt(contents, context, "document-end"),
  };
}

test("stopping a real VM wrapper clears timers, RAF, styles, observers, listeners and menus without affecting another script", async () => {
  const h = harness([
    script("one", `globalThis.count=0; globalThis.listenerHits=0;
      setTimeout(()=>count++,100); setInterval(()=>count++,100); requestAnimationFrame(()=>count++);
      const observer=new MutationObserver(()=>count++); observer.observe(document);
      GM_addStyle('body{color:red}'); document.addEventListener('click',()=>listenerHits++);
      GM_registerMenuCommand('increment',()=>++count);`),
    script("two", `globalThis.secondHits=0; document.addEventListener('click',()=>secondHits++); GM_addStyle('body{color:blue}');`),
  ]);
  const results = await h.run();
  assert.equal(results.every((item) => item.ok), true);
  await flush();
  vm.runInContext(`document.dispatchEvent({type:'click'})`, h.realm);
  assert.equal(h.realm.listenerHits, 1);
  assert.equal(h.realm.secondHits, 1);
  assert.equal(h.timers.size, 1); assert.equal(h.intervals.size, 1); assert.equal(h.frames.size, 1);
  const snapshot = await h.engine.getPageSnapshot(h.contents, h.context);
  const stopped = await h.engine.stopScript(h.contents, "one", { documentId: snapshot.documentId });
  assert.equal(stopped.stopped, true); assert.equal(stopped.cleaned, true); assert.equal(stopped.requiresReload, true);
  assert.equal(h.timers.size + h.intervals.size + h.frames.size, 0);
  assert.equal(h.realm.observers[0].active, false);
  assert.equal(h.realm.document.styles.length, 1);
  assert.equal(h.engine.commandsFor(h.contents.id).length, 0);
  vm.runInContext(`document.dispatchEvent({type:'click'}); observers[0].trigger()`, h.realm);
  assert.equal(h.realm.listenerHits, 1); assert.equal(h.realm.secondHits, 2); assert.equal(h.realm.count, 0);
});

test("a stopped async continuation cannot register managed timers, GM styles or DOM listeners after it resumes", async () => {
  const gate = deferred();
  const h = harness([script("async-script", `await globalThis.wait;
    document.addEventListener('late',()=>globalThis.lateCalled=true);
    try { setInterval(()=>{},10); } catch { globalThis.timerBlocked=true; }
    try { GM_addStyle('late'); } catch { globalThis.styleBlocked=true; }`)]);
  h.realm.wait = gate.promise;
  const running = h.run();
  await flush();
  assert.equal((await h.engine.getPageSnapshot(h.contents, h.context)).scripts[0].status, "running");
  await h.engine.stopScript(h.contents, "async-script");
  gate.resolve();
  await running;
  await flush();
  assert.equal(h.realm.timerBlocked, true); assert.equal(h.realm.styleBlocked, true);
  assert.equal(h.intervals.size, 0); assert.equal(h.realm.document.styles.length, 0);
  vm.runInContext(`document.dispatchEvent({type:'late'})`, h.realm);
  assert.equal(h.realm.lateCalled, undefined);
});

test("late event listeners from a second script retain that script's ownership after await", async () => {
  const gate = deferred();
  const h = harness([script("bootstrap", "globalThis.bootstrapped=true"), script("later", `await globalThis.wait; document.addEventListener('late',()=>globalThis.lateCalled=true);`)]);
  h.realm.wait = gate.promise;
  const running = h.run();
  await flush();
  await h.engine.stopScript(h.contents, "later");
  gate.resolve();
  await running;
  await flush();
  vm.runInContext(`document.dispatchEvent({type:'late'})`, h.realm);
  assert.equal(h.realm.lateCalled, undefined);
});

test("menu commands keep return values, reject repeat clicks while busy, and time out with a constant sanitized execution record", async () => {
  const gate = deferred();
  const h = harness([script("menu", `GM_registerMenuCommand('answer',()=>42); GM_registerMenuCommand('slow',()=>globalThis.wait);`)]);
  h.realm.wait = gate.promise;
  await h.run(); await flush();
  let commands = h.engine.commandsFor(h.contents.id);
  assert.equal(await h.engine.executeCommand(h.contents, "menu", commands.find((item) => item.name === "answer").commandId), 42);
  const slow = commands.find((item) => item.name === "slow").commandId;
  const running = h.engine.executeCommand(h.contents, "menu", slow);
  const rejected = assert.rejects(running, { code: "USERSCRIPT_TIMEOUT" });
  await assert.rejects(h.engine.executeCommand(h.contents, "menu", slow), { code: "USERSCRIPT_COMMAND_BUSY" });
  assert.equal(h.engine.commandsFor(h.contents.id).every((item) => item.busy), true);
  await rejected;
  assert.equal(h.engine.commandsFor(h.contents.id).length, 0);
  assert.equal(h.logs.at(-1).status, "timeout");
  assert.equal(h.logs.at(-1).sanitizedMessage, "脚本菜单命令执行超时");
  assert.equal((await h.engine.getPageSnapshot(h.contents, h.context)).scripts[0].requiresReload, true);
  assert.doesNotMatch(JSON.stringify(h.logs), /private_query|never-log/);
  gate.resolve("too late");
});

test("stopping immediately aborts GM network and drops a late fetch result even if the fetch implementation ignores AbortSignal", async () => {
  const fetchGate = deferred();
  let signal;
  const h = harness([script("network", `GM_registerMenuCommand('request',()=>GM_xmlhttpRequest({url:'https://api.example.com/data',onload:()=>globalThis.loaded=true}));`)], {
    fetchFn: async (_url, init) => { signal = init.signal; return fetchGate.promise; },
  });
  await h.run(); await flush();
  const command = h.engine.commandsFor(h.contents.id)[0];
  const request = h.engine.executeCommand(h.contents, "network", command.commandId);
  const rejected = assert.rejects(request, { code: "USERSCRIPT_STOPPED" });
  await flush();
  const stopped = h.engine.stopScript(h.contents, "network");
  assert.equal(signal.aborted, true, "abort is synchronous before renderer cleanup resolves");
  await stopped; await rejected;
  fetchGate.resolve({ status: 200, text: async () => "private response" });
  await flush();
  assert.equal(h.realm.loaded, undefined);
});

test("navigation revokes tokens synchronously, cancels the old batch and never attributes late results to the new document", async () => {
  const gate = deferred();
  const h = harness([script("first", "await globalThis.wait; globalThis.oldFinished=true;"), script("second", "globalThis.secondRan=true;")]);
  h.realm.wait = gate.promise;
  const running = h.run();
  await flush();
  const before = await h.engine.getPageSnapshot(h.contents, h.context);
  const [token] = h.engine.runtimes.get(h.contents.id).keys();
  h.navigate("https://example.com/new-document");
  assert.equal(h.engine.runtimes.has(h.contents.id), false);
  await assert.rejects(h.engine.handleRuntimeRequest(h.contents, { token, operation: "runtime:ready" }), /凭证无效/);
  const after = await h.engine.getPageSnapshot(h.contents, h.context);
  assert.notEqual(after.documentId, before.documentId);
  await assert.rejects(h.engine.stopScript(h.contents, "first", { documentId: before.documentId }), /页面已变化/);
  gate.resolve(); await running; await flush();
  assert.equal(h.realm.secondRan, undefined);
  assert.equal((await h.engine.getPageSnapshot(h.contents, h.context)).scripts[0].status, "waiting");
});

test("same-URL navigation changes the synchronous document identity and rejects a stale stop request", async () => {
  const h = harness([script("identity", "globalThis.didRun=true;")]);
  await h.run();
  const oldDocumentId = h.engine.getDocumentId(h.contents);
  assert.equal(oldDocumentId, (await h.engine.getPageSnapshot(h.contents, h.context)).documentId);
  h.navigate(h.contents.getURL());
  assert.equal(h.engine.getDocumentId(h.contents), null, "a read does not create a new document generation");
  await h.engine.getPageSnapshot(h.contents, h.context);
  const currentDocumentId = h.engine.getDocumentId(h.contents);
  assert.notEqual(currentDocumentId, oldDocumentId);
  await assert.rejects(h.engine.stopScript(h.contents, "identity", { documentId: oldDocumentId }), /页面已变化/);
  assert.equal((await h.engine.getPageSnapshot(h.contents, h.context)).scripts[0].status, "waiting");
  h.destroy();
  assert.equal(h.engine.getDocumentId(h.contents), null);
});

test("a failing script does not block the next script, leak its error text, or retry automatically in the same document", async () => {
  const h = harness([script("broken", `globalThis.brokenRuns=(globalThis.brokenRuns||0)+1; throw new Error('private account body');`), script("healthy", "globalThis.healthyRan=true;")]);
  const result = await h.run();
  assert.equal(result[0].status, "failure");
  assert.equal(result[1].ok, true);
  assert.equal(h.realm.healthyRan, true);
  assert.doesNotMatch(JSON.stringify(h.logs), /private account body/);
  await h.run();
  assert.equal(h.realm.brokenRuns, 1);
  assert.equal((await h.engine.stopAll(h.contents)).requiresReload, true);
});

test("a script disabled or permission-revoked while queued behind another script is never injected", async () => {
  for (const change of ["disable", "permission"]) {
    const gate = deferred();
    const h = harness([script("first", "await globalThis.wait;"), script("queued", "globalThis.queuedRan=true;")]);
    h.realm.wait = gate.promise;
    const running = h.run();
    await flush();
    if (change === "disable") h.state().userScripts.find((item) => item.id === "queued").enabled = false;
    else h.state().userScriptPermissions = h.state().userScriptPermissions.filter((item) => item.scriptId !== "queued");
    gate.resolve();
    await running;
    assert.equal(h.realm.queuedRan, undefined, change);
  }
});

test("a queued GM storage write rechecks the token at mutation time", async () => {
  const writeGate = deferred();
  let pendingMutation;
  const h = harness([script("storage", "")], {
    updateState: async (mutator) => { pendingMutation = mutator; await writeGate.promise; return mutator(h.state()); },
  });
  await h.run();
  const [token] = h.engine.runtimes.get(h.contents.id).keys();
  const write = h.engine.handleRuntimeRequest(h.contents, { token, operation: "storage:set", payload: { key: "late", value: "must not save" } });
  const rejected = assert.rejects(write, { code: "USERSCRIPT_STOPPED" });
  await flush();
  assert.equal(typeof pendingMutation, "function");
  await h.engine.stopScript(h.contents, "storage");
  writeGate.resolve();
  await rejected;
  assert.equal(h.state().userScriptValues.storage?.late, undefined);
});

test("cleanup of an unresponsive renderer is bounded, and an 8-second-style batch budget skips unstarted work after its deadline", async () => {
  const h = harness([script("one", ""), script("two", ""), script("three", "")], { executionTimeoutMs: 15, batchTimeoutMs: 25, cleanupTimeoutMs: 10 });
  const injected = [];
  h.contents.executeJavaScriptInIsolatedWorld = async (_world, entries) => { injected.push(entries[0].code); return new Promise(() => {}); };
  const results = await h.run();
  assert.equal(results[0].status, "timeout");
  assert.equal(results.some((item) => item.status === "waiting"), true);
  assert.ok(injected.filter((code) => code.includes("const runtimeToken")).length < 3);
  assert.equal((await h.engine.getPageSnapshot(h.contents, h.context)).scripts[0].status, "timeout");
  await h.engine.stopAll(h.contents);
});

test("stop of an unresponsive renderer immediately revokes host access and returns an unconfirmed-cleanup result", async () => {
  const h = harness([script("unresponsive", `GM_registerMenuCommand('answer',()=>42);`)], { cleanupTimeoutMs: 10 });
  await h.run(); await flush();
  const [token] = h.engine.runtimes.get(h.contents.id).keys();
  h.contents.executeJavaScriptInIsolatedWorld = async () => new Promise(() => {});
  const stopping = h.engine.stopScript(h.contents, "unresponsive");
  assert.equal(h.engine.commandsFor(h.contents.id).length, 0);
  await assert.rejects(h.engine.handleRuntimeRequest(h.contents, { token, operation: "runtime:ready" }), /凭证无效/);
  const result = await stopping;
  assert.equal(result.cleaned, false); assert.equal(result.requiresReload, true);
  assert.match(result.reason, /清理未确认/);
  assert.match((await h.engine.getPageSnapshot(h.contents, h.context)).scripts[0].reason, /清理未确认/);
});

test("page diagnostics distinguish disabled, rules, permissions and runtime status without exposing the page URL", async () => {
  const disabled = script("disabled", ""); disabled.enabled = false;
  const unmatched = script("unmatched", "", "// @exclude https://example.com/*");
  const h = harness([disabled, unmatched, script("approved", "")]);
  let snapshot = await h.engine.getPageSnapshot(h.contents, h.context);
  assert.equal(snapshot.scripts.find((item) => item.scriptId === "disabled").status, "disabled");
  assert.equal(snapshot.scripts.find((item) => item.scriptId === "unmatched").reason, "命中 @exclude");
  h.state().userScriptPermissions = [];
  snapshot = await h.engine.getPageSnapshot(h.contents, h.context);
  assert.match(snapshot.scripts.find((item) => item.scriptId === "approved").reason, /授权尚未批准/);
  assert.doesNotMatch(JSON.stringify(snapshot), /private_query|never-log|https:/);
  assert.equal(snapshot.contentsId, h.contents.id);
});
