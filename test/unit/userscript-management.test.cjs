const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { registerUserScriptManagementIpc, assertReviewCurrent } = require("../../electron/userscripts/management-ipc.cjs");
const { filterExecutions } = require("../../renderer/userscript-diagnostics.js");
const source = fs.readFileSync(path.resolve(__dirname, "../../electron/main.cjs"), "utf8");
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
const flush = () => new Promise(resolve => setImmediate(resolve));
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }

test("script diagnostics combine filters without mutating log order and include denied/timeouts as errors", () => {
  const rows = [{scriptId:"a",status:"success",hostname:"a.example"},{scriptId:"a",status:"timeout",hostname:"A.Example"},
    {scriptId:"b",status:"denied",hostname:"a.example"},{scriptId:"a",status:"failure",hostname:"b.example"}];
  assert.deepEqual(filterExecutions(rows,{scriptId:"a",status:"errors",hostname:"  A.example "}),[rows[1]]);
  assert.deepEqual(filterExecutions(rows,{status:"errors"}),rows.slice(1));
  assert.deepEqual(filterExecutions(rows,{status:"running"}),[]);
  assert.equal(rows.length,4);
});

test("management IPC guards every handler before accessing editor, cancellation or webpage services", async () => {
  const handlers = new Map(), called = [];
  const editor = Object.fromEntries(["read","saveDraft","discardDraft","review"].map(key => [key, (...args) => {called.push([key,...args]); return {ok:true};}]));
  registerUserScriptManagementIpc({ipcMain:{handle:(name,handler)=>handlers.set(name,handler)},
    requireMainFrame:event=>{if(event.sender.id!==7) throw new Error("not main frame");},editor:()=>editor,
    sources:()=>({cancel:input=>called.push(["cancel",input])}),pageStatus:()=>called.push(["status"]),controlPage:()=>called.push(["control"])});
  assert.equal(handlers.size,10);
  for (const handler of handlers.values()) await assert.rejects(async()=>handler({sender:{id:8}},{}),/not main frame/);
  assert.equal(called.length,0);
  await handlers.get("userscripts:editor-review")({sender:{id:7}},{id:"script"});
  assert.deepEqual(called[0],["review",{id:"script"},{owner:7}]);
  handlers.get("userscripts:cancel-review")({sender:{id:7}},"request");
  assert.deepEqual(called[1],["cancel",{owner:7,requestId:"request"}]);
  editor.read=()=>{throw Object.assign(new Error("database C:/private/user-data error"),{code:"SQLITE_ERROR"});};
  const safe=await handlers.get("userscripts:editor-read")({sender:{id:7}},{});
  assert.equal(safe.error.code,"USERSCRIPT_EDITOR_FAILED");
  assert.doesNotMatch(safe.error.message,/private|database/);
  editor.read=()=>{throw Object.assign(new Error("语法错误"),{code:"USERSCRIPT_SYNTAX",details:{line:3}});};
  assert.equal((await handlers.get("userscripts:editor-read")({sender:{id:7}},{})).error.details.line,3);
});

test("review confirmation rejects newer source, removed scripts and changed scopes but allows unrelated name or runtime changes", () => {
  const base={id:"s",sourceHash:"hash",sourceType:"pasted",sourceUrl:null,workspaceIds:["personal"],browserProfileIds:["default"],deletedAt:null};
  const review={updateOf:"s",baseScript:base};
  assertReviewCurrent(review,{userScripts:[{...base,errorCount:2,tagIds:["keep"]}]});
  for(const changed of [{sourceHash:"new"},{sourceType:"remoteUrl"},{sourceUrl:"https://fixture.invalid/s.user.js"},{workspaceIds:["work"]},{browserProfileIds:["other"]},{deletedAt:"today"}]) {
    assert.throws(()=>assertReviewCurrent(review,{userScripts:[{...base,...changed}]}),/已被更新、移除或调整作用范围/);
  }
  assert.throws(()=>assertReviewCurrent(review,{userScripts:[]}),/已被更新/);
});

test("scope IPC requires main-frame authority, returns conflict codes and suppresses storage internals", async () => {
  const handlers = new Map(), seen = [];
  const settings = { read: async input => { seen.push(["read",input]); return {scriptId:input.scriptId}; },
    save: async input => { seen.push(["save",input]); return {changed:true}; }, revoke: async input => { seen.push(["revoke",input]); return {changed:true}; } };
  registerUserScriptManagementIpc({ipcMain:{handle:(name,handler)=>handlers.set(name,handler)},
    requireMainFrame:event=>{if(event.sender.id!==7) throw new Error("not main frame");}, settings});
  for (const [name, action] of [["userscripts:settings-read","read"],["userscripts:settings-save","save"],["userscripts:revoke-authorization","revoke"]]) {
    await assert.rejects(handlers.get(name)({sender:{id:8}},{scriptId:"s"}),/not main frame/);
    const input={scriptId:"s",revision:"r"}; await handlers.get(name)({sender:{id:7}},input);
    assert.deepEqual(seen.at(-1),[action,input]);
  }
  settings.save=async()=>{throw Object.assign(new Error("设置已变化"),{code:"USERSCRIPT_SCOPE_CONFLICT"});};
  const conflict=await handlers.get("userscripts:settings-save")({sender:{id:7}},{});
  assert.equal(conflict.error.code,"USERSCRIPT_SCOPE_CONFLICT"); assert.equal(conflict.error.message,"设置已变化");
  settings.save=async()=>{throw new Error("failed database C:/private/user-data");};
  assert.doesNotMatch((await handlers.get("userscripts:settings-save")({sender:{id:7}},{})).error.message,/database|private/);
});

test("scope settings expose only an HTTP hostname and return the freshly committed library snapshot",async()=>{
  let url="https://user:secret@EXAMPLE.com/path?token=private#hidden";
  let state={scripts:[{id:"old"}]};
  const settings={read:async()=>({scriptId:"s",revision:"before"}),save:async()=>{state={scripts:[{id:"new"}]};return {settings:{scriptId:"s",revision:"after"},changed:true};}};
  const h=vm.createContext({URL,activeUserScriptContext:()=>({view:{webContents:{getURL:()=>url}}}),
    getUserScriptScopeService:()=>settings,userScriptSnapshot:()=>state});
  vm.runInContext(section("function currentUserScriptHostname(","function userScriptSnapshot("),h);
  const read=await h.readUserScriptSettings({scriptId:"s"}); assert.equal(read.currentHostname,"example.com");
  assert.doesNotMatch(JSON.stringify(read),/secret|token|private|hidden/);
  const saved=await h.changeUserScriptSettings("save",{}); assert.equal(saved.settings.revision,"after");
  assert.equal(saved.snapshot.scripts[0].id,"new");
  for(const value of ["file:///private/path","about:blank","javascript:alert(1)","bad URL"]){url=value;assert.equal(h.currentUserScriptHostname(),"");}
});

function commitHarness() {
  const records=[],mirrors=[],events=[];
  const h=vm.createContext({cachedState:{count:0,other:0},writeQueue:Promise.resolve(),getState:async()=>h.cachedState,
    migrateState:state=>({state}),DEFAULT_SITES:[],getRecordSyncStore:()=>({commitState:state=>records.push(structuredClone(state))}),
    structuredClone,mirrorCompatibilityState:async state=>mirrors.push(state),scheduleIncrementalGoogleSync(){},
    mainWindow:{isDestroyed:()=>false,webContents:{send:(_topic,state)=>events.push(state)}},userScriptSnapshot:state=>structuredClone(state)});
  vm.runInContext(section("async function commitUserScriptState(","async function stopUserScriptInstances("),h);
  return {h,records,mirrors,events};
}
test("script mutations drain pending writers and never replace newer unrelated edits after mirror IO",async()=>{
  const {h,records,events}=commitHarness(), initial=deferred(),mirror=deferred();
  h.writeQueue=initial.promise; h.mirrorCompatibilityState=()=>mirror.promise;
  const saved=h.commitUserScriptState(state=>({...state,count:state.count+1}));
  await flush(); h.cachedState={count:0,other:4}; initial.resolve(); await flush();
  assert.equal(records[0].other,4); h.cachedState={...h.cachedState,other:8}; mirror.resolve(); await saved;
  assert.equal(h.cachedState.other,8); assert.equal(events[0].other,8);
  await h.commitUserScriptState(state=>({...state,count:state.count+1}));
  assert.equal(h.cachedState.count,2);
});
test("failed authoritative script commit does not mutate cache or stop page resources",async()=>{
  const {h,mirrors}=commitHarness(); let stopped=false;
  h.getRecordSyncStore=()=>({commitState(){throw new Error("disk full");}});
  await assert.rejects(h.commitUserScriptState(state=>({...state,count:1}),()=>{stopped=true;}),/disk full/);
  assert.equal(h.cachedState.count,0); assert.equal(stopped,false); assert.equal(mirrors.length,0);
});

function pageHarness() {
  const counters={reload:0,stop:0,commit:0}; let doc="doc1",destroyed=false;
  const contents={id:2,isDestroyed:()=>destroyed,isLoading:()=>false,reload:()=>{counters.reload++;}};
  const tab={tabId:"tab1",view:{webContents:contents},formDirty:false};
  const engine={getDocumentId:()=>doc,getPageSnapshot:async()=>({documentId:doc}),stopScript:async(_c,_id,input)=>{
    if(input.documentId!==doc)throw new Error("文档已变化"); counters.stop++; return {stopped:true};}};
  const h=vm.createContext({activeUserScriptContext:()=>tab,getUserScriptServices:()=>({engine}),getState:async()=>({userScripts:[{id:"s"}]}),
    runtimeTabProtection:async()=>({protected:false}),userScriptPageContext:()=>({}),setTimeout,clearTimeout,
    commitUserScriptState:async(build,after)=>{build({});counters.commit++;after();},updateUserScriptEnabled:()=>({state:{}}),
    stopUserScriptInstances:async()=>{counters.stop++;},userScriptSnapshot:()=>({scripts:[]})});
  vm.runInContext(section("async function controlUserScriptPage(","function getUserScriptServices("),h);
  return {h,tab,contents,engine,counters,setDoc:value=>{doc=value;},destroy:()=>{destroyed=true;},payload:{action:"disable-reload",scriptId:"s",tabId:"tab1",contentsId:2,documentId:"doc1"}};
}
test("page script controls reject changed tabs and protected content without stopping or reloading",async()=>{
  const a=pageHarness();
  await assert.rejects(a.h.controlUserScriptPage({...a.payload,tabId:"stale"}),/网页已变化/);
  a.h.runtimeTabProtection=async()=>({protected:true,reason:"未保存输入"});
  await assert.rejects(a.h.controlUserScriptPage(a.payload),/未保存输入/);
  assert.deepEqual(a.counters,{reload:0,stop:0,commit:0});
  const b=pageHarness(); b.h.getState=async()=>{b.h.activeUserScriptContext=()=>null;return {userScripts:[{id:"s"}]};};
  await assert.rejects(b.h.controlUserScriptPage({...b.payload,action:"stop"}),/网页已变化/);
  assert.equal(b.counters.stop,0);
});
test("disable-reload rejects same-tab document change during writer drain and preserves input typed during cleanup",async()=>{
  const a=pageHarness(); a.h.commitUserScriptState=async(build)=>{a.setDoc("doc2");build({});};
  await assert.rejects(a.h.controlUserScriptPage(a.payload),/页面或输入已变化/);
  assert.deepEqual(a.counters,{reload:0,stop:0,commit:0});
  const b=pageHarness(); b.h.stopUserScriptInstances=async()=>{b.tab.formDirty=true;};
  const result=await b.h.controlUserScriptPage(b.payload);
  assert.equal(result.reloaded,false); assert.equal(b.counters.commit,1); assert.equal(b.counters.reload,0);
  const c=pageHarness(); c.h.stopUserScriptInstances=async()=>c.destroy();
  assert.equal((await c.h.controlUserScriptPage(c.payload)).reloaded,false);
});
test("disable-reload refreshes only after persistence and cleanup, while stop alone leaves enabled state intact",async()=>{
  const a=pageHarness(); assert.equal((await a.h.controlUserScriptPage(a.payload)).reloaded,true);
  assert.deepEqual(a.counters,{reload:1,stop:1,commit:1});
  const b=pageHarness(); assert.equal((await b.h.controlUserScriptPage({...b.payload,action:"stop"})).stopped,true);
  assert.deepEqual(b.counters,{reload:0,stop:1,commit:0});
});
