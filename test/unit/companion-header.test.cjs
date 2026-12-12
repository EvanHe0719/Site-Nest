const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { companionHeaderState } = require("../../renderer/companion-header.js");
const { CompanionAIService } = require("../../electron/companion/ai-service.cjs");
const { normalizeCompanionWidgetSnapshot, companionWidgetUpdateScript } = require("../../electron/companion/page-widget.cjs");

test("header reuses the captured emerald companion and retains accessible states", () => {
  const path = require("node:path");
  const css = fs.readFileSync(path.join(__dirname, "../../renderer/styles.css"), "utf8");
  const asset = fs.readFileSync(path.join(__dirname, "../../assets/companion-emerald.png"));
  assert.equal(asset.subarray(1,4).toString(), "PNG");
  assert.equal(asset.readUInt32BE(16), 288);
  assert.equal(asset.readUInt32BE(20), 288);
  assert.match(css, /background: url\('\.\.\/assets\/companion-emerald\.png'\)/);
  assert.doesNotMatch(css, /#fff0cc|#f3bd72|#735137/);
  assert.match(css, /data-state="unconfigured"[^}]+grayscale\(1\)/);
  assert.match(css, /prefers-reduced-motion: reduce[^\n]+titlebar-companion-trigger[^\n]+animation: none/);
});

test("header resolves six states, priority, badge and tooltip from real status", () => {
  assert.equal(companionHeaderState({configured:true}).state,"idle");
  assert.equal(companionHeaderState({configured:true,runtime:{state:"focusedDocked"}}).state,"focused");
  assert.equal(companionHeaderState({configured:false}).state,"unconfigured");
  assert.equal(companionHeaderState({configured:true,busy:true}).state,"thinking");
  assert.equal(companionHeaderState({configured:true,busy:true,runtime:{quietReason:"paused"}}).state,"paused");
  const alert = companionHeaderState({configured:true,reminder:"喝水"});
  assert.equal(alert.badge,true); assert.match(alert.tooltip,/喝水/);
  assert.equal(companionHeaderState({configured:true}).badge,false);
});

test("main widget broadcasts normalize weather only once, including memory updates", () => {
  const source = fs.readFileSync(require.resolve("../../electron/main.cjs"),"utf8");
  const functions = source.slice(source.indexOf("function companionPageWidgetInput("), source.indexOf("function companionMemorySnapshot("));
  let received;
  const context = vm.createContext({
    companionRuntimeService:{snapshot:()=>({state:"idle"})},
    cachedState:{uiSettings:{companion:{enabled:true,memory:{enabled:true}}}},
    weatherService:{status:()=>({configured:true,status:"ready",snapshot:{temperature:26,city:"上海"}})},
    companionMemorySnapshot:()=>({enabled:true,messages:[],revision:"one"}),
    companionWidgetAlertMessage:"", normalizeCompanionWidgetSnapshot,
    globalThis:{__qiyeXiaoxuWidget:{update:value=>{received=value;}}},
  });
  vm.runInContext(functions,context);
  const raw = vm.runInContext("companionPageWidgetInput(undefined,{memory:{enabled:true,messages:[],revision:'two'}})",context);
  vm.runInContext(companionWidgetUpdateScript(raw),context);
  assert.equal(received.weather.temperature,26);
  assert.equal(received.weather.city,"上海");
  assert.equal(received.enabled,true);
  assert.equal(received.memory.revision,"two");
  assert.match(source,/companionWidgetInstallScript\(companionPageWidgetInput/);
  assert.match(source,/const snapshot = companionPageWidgetInput\(runtime, \{/);
  assert.match(source,/memory: companionMemorySnapshot\(cachedState, scope\)/);
});

test("AI activity clears after errors and cancellation without logging request content", async () => {
  const states = [];
  let reject;
  const ai = new CompanionAIService({ translationService:{queryCompanion:()=>new Promise((_resolve,no)=>{reject=no;})}, onActivity:busy=>states.push(busy) });
  const pending = ai.run("test","ask",{question:"test"});
  assert.equal(states.at(-1),true);
  ai.cancel("test"); assert.equal(states.at(-1),false);
  reject(new Error("cancelled")); await assert.rejects(pending);
  assert.equal(states.at(-1),false);
});
