const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {InteractionStore,fingerprint}=require('../../electron/sites/interaction-store.cjs');
const {customerShortcuts}=require('../../electron/sites/customer-shortcuts.cjs');
const crypto=require('node:crypto');
const encryptionKey=crypto.randomBytes(32);
const safeStorage={isEncryptionAvailable:()=>true,
  encryptString:text=>{const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',encryptionKey,iv);const out=Buffer.concat([cipher.update(text,'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),out]);},
  decryptString:bytes=>{const cipher=crypto.createDecipheriv('aes-256-gcm',encryptionKey,bytes.subarray(0,12));cipher.setAuthTag(bytes.subarray(12,28));return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString();},
};
const key={kind:'site',workspaceId:'personal',id:''};
const data={values:{name:'私有草稿',url:'http://127.0.0.1/?token=unfinished',workspaceId:'personal'},base:{name:'',url:'',workspaceId:'personal'}};
function fixture(t,security=safeStorage){const db=new DatabaseSync(':memory:');t.after(()=>db.close());return new InteractionStore({db,safeStorage:security,now:()=>Date.parse('2026-10-11T10:00:00Z')});}
test('form drafts keep invalid unfinished input encrypted and isolated by workspace and record',t=>{
  const store=fixture(t);store.saveDraft({key,revision:0,data});assert.deepEqual(store.getDraft(key).data,data);
  const bytes=Buffer.from(store.db.prepare('SELECT payload FROM qiye_form_drafts').get().payload);
  assert.ok(!bytes.includes(Buffer.from('私有草稿')));assert.ok(!bytes.includes(Buffer.from('unfinished')));
  assert.equal(store.getDraft({...key,workspaceId:'work'}).data,null);assert.equal(store.getDraft({...key,id:'another'}).data,null);
  assert.equal(store.getDraft(key).localOnly,true);
});

test('site library drafts preserve long Chrome folder keys and continue saving browsing context',t=>{
  const store=fixture(t),contextKey={kind:'site-library-context',workspaceId:'work',id:''};
  const {key:chromeKey}=require('../../renderer/chrome-bookmarks-sites.js');
  const groupId=chromeKey('f2be9434-505d-4a3b-b908-9cbe15804611','n'.repeat(160));
  assert.equal(groupId.length,401);
  const context={base:{},values:{groupId,query:'客户资料',filter:'all',workspaceFilter:'current',scrollTop:'420',scrollLeft:'0'}};
  store.saveDraft({key:contextKey,revision:0,data:context});
  const reopened=new InteractionStore({db:store.db,safeStorage});
  assert.deepEqual(reopened.getDraft(contextKey).data,context);
  assert.equal(reopened.getDraft(contextKey).localOnly,true);
  assert.equal(reopened.getDraft({...contextKey,workspaceId:'personal'}).data,null);
  const changed={...context,values:{...context.values,query:'另一个搜索',scrollTop:'820'}};
  reopened.saveDraft({key:contextKey,revision:1,data:changed});
  assert.deepEqual(reopened.getDraft(contextKey).data,changed);
  assert.throws(()=>reopened.saveDraft({key:contextKey,revision:2,data:{base:{},values:{groupId:'c'.repeat(513)}}}),/过长/);
  assert.deepEqual(reopened.getDraft(contextKey).data,changed);
  assert.equal(reopened.getDraft(contextKey).revision,2);
});
test('clearing a draft is a revision barrier against late saves and corrupt data stays untouched',t=>{
  const store=fixture(t);store.saveDraft({key,revision:0,data});store.saveDraft({key,revision:1,data:null});
  assert.throws(()=>store.saveDraft({key,revision:1,data}),/变化/);assert.equal(store.getDraft(key).data,null);
  store.saveDraft({key,revision:2,data});store.db.prepare('UPDATE qiye_form_drafts SET payload=?').run(Buffer.from('corrupt'));
  assert.throws(()=>store.getDraft(key),/原稿已保留/);assert.equal(store.db.prepare('SELECT revision FROM qiye_form_drafts').get().revision,3);
});
test('draft validation rejects arbitrary fields and unavailable encryption without writing plaintext',t=>{
  const store=fixture(t,{...safeStorage,isEncryptionAvailable:()=>false});
  assert.throws(()=>store.saveDraft({key,revision:0,data}),/加密/);assert.equal(store.getDraft(key).revision,0);
  assert.throws(()=>store.getDraft({...key,kind:'password'}),/无效/);
  assert.throws(()=>store.getDraft({...key,kind:'constructor'}),/无效/);
  assert.throws(()=>store.getDraft({...key,id:123}),/无效/);
  assert.throws(()=>store.saveDraft({key,revision:Number.MAX_SAFE_INTEGER,data:null}),/重新读取/);
  assert.throws(()=>store.saveDraft({key,revision:0,data:{...data,values:{password:'never-save'}}}),/字段/);
  assert.throws(()=>store.saveDraft({key,revision:0,data:{...data,values:{constructor:'not-a-field'}}}),/字段/);
  assert.throws(()=>store.saveDraft({key,revision:0,data:{...data,values:{url:'a'.repeat(4097)}}}),/过长/);
});
test('media drafts are encrypted and isolated by media id, workspace and form kind',t=>{
  const store=fixture(t),mediaKey={kind:'media',workspaceId:'personal',id:'media-a'};
  const mediaData={base:{tags:'旧标签',transcript:'旧字幕',note:'',seconds:'0',noteId:''},
    values:{tags:'新标签，尚未提交',transcript:'private-media-transcript',note:'本机未提交笔记',seconds:'',noteId:'note-a'}};
  store.saveDraft({key:mediaKey,revision:0,data:mediaData});
  assert.deepEqual(store.getDraft(mediaKey).data,mediaData);
  const bytes=Buffer.from(store.db.prepare('SELECT payload FROM qiye_form_drafts').get().payload);
  for(const text of ['private-media-transcript','本机未提交笔记','尚未提交'])assert.ok(!bytes.includes(Buffer.from(text)));
  assert.equal(store.getDraft({...mediaKey,id:'media-b'}).data,null);
  assert.equal(store.getDraft({...mediaKey,workspaceId:'work'}).data,null);
  assert.equal(store.getDraft({...mediaKey,kind:'site'}).data,null);
  assert.equal(store.getDraft(mediaKey).localOnly,true);
});
test('media drafts preserve maximum length text including JSON escapes without truncation',t=>{
  const store=fixture(t),mediaKey={kind:'media',workspaceId:'research',id:'x'.repeat(160)};
  const fields={tags:'\u0001'.repeat(2000),transcript:'\u0001'.repeat(200000),note:'\u0001'.repeat(4000),seconds:'\u0001'.repeat(32),noteId:'\u0001'.repeat(160)};
  const mediaData={base:fields,values:fields};
  store.saveDraft({key:mediaKey,revision:0,data:mediaData});
  assert.deepEqual(store.getDraft(mediaKey).data,mediaData);
  const second={...mediaData,values:{...fields,transcript:'中文\n"\\'.repeat(40000)}};
  store.saveDraft({key:mediaKey,revision:1,data:second});
  assert.deepEqual(store.getDraft(mediaKey).data,second);
});
test('media validation rejects unknown fields and invalid keys while preserving previous content',t=>{
  const store=fixture(t),mediaKey={kind:'media',workspaceId:'work',id:'media-a'},mediaData={base:{transcript:''},values:{transcript:'preserved'}};
  store.saveDraft({key:mediaKey,revision:0,data:mediaData});
  for(const invalid of ['',undefined,null,123,'a/b','a b','x'.repeat(161)]){
    assert.throws(()=>store.getDraft({...mediaKey,id:invalid}),/无效/);
    assert.throws(()=>store.saveDraft({key:{...mediaKey,id:invalid},revision:0,data:null}),/无效/);
  }
  assert.throws(()=>store.getDraft({...mediaKey,workspaceId:''}),/无效/);
  assert.throws(()=>store.getDraft({...key,id:'x'.repeat(121)}),/无效/);
  for(const [name,length] of Object.entries({tags:2000,transcript:200000,note:4000,seconds:32,noteId:160})){
    assert.throws(()=>store.saveDraft({key:mediaKey,revision:1,data:{base:{},values:{[name]:'x'.repeat(length+1)}}}),/过长/);
    assert.throws(()=>store.saveDraft({key:mediaKey,revision:1,data:{base:{[name]:false},values:{}}}),/格式/);
  }
  for(const name of ['password','summary','constructor']){
    assert.throws(()=>store.saveDraft({key:mediaKey,revision:1,data:{base:{},values:{[name]:'forbidden'}}}),/字段/);
  }
  assert.deepEqual(store.getDraft(mediaKey).data,mediaData);
  assert.equal(store.getDraft(mediaKey).revision,1);
  const unavailable=fixture(t,{...safeStorage,isEncryptionAvailable:()=>false});
  assert.throws(()=>unavailable.saveDraft({key:mediaKey,revision:0,data:mediaData}),/加密/);
  assert.equal(unavailable.getDraft(mediaKey).revision,0);
});
test('media draft restart recovery and clear revision barriers do not change the existing schema or app state',t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qiye-media-draft-unit-')),databasePath=path.join(directory,'state.db');
  let db;
  t.after(()=>{db?.close();assert.equal(path.dirname(path.resolve(directory)),path.resolve(os.tmpdir()));assert.ok(path.basename(directory).startsWith('qiye-media-draft-unit-'));fs.rmSync(directory,{recursive:true,force:true});});
  db=new DatabaseSync(databasePath);db.exec("CREATE TABLE app_state(id INTEGER PRIMARY KEY,state TEXT); INSERT INTO app_state VALUES(1,'preserved')");
  const mediaKey={kind:'media',workspaceId:'personal',id:'media-a'},mediaData={base:{transcript:''},values:{transcript:'重启后保留',note:'未提交',seconds:'8',noteId:''}};
  let store=new InteractionStore({db,databasePath,safeStorage});
  store.saveDraft({key:mediaKey,revision:0,data:mediaData});
  const files=fs.readdirSync(directory).sort();
  db.close();db=new DatabaseSync(databasePath);store=new InteractionStore({db,databasePath,safeStorage});
  assert.deepEqual(store.getDraft(mediaKey).data,mediaData);assert.equal(store.getDraft(mediaKey).revision,1);
  assert.equal(store.migrationBackupPath,undefined);assert.deepEqual(fs.readdirSync(directory).sort(),files);
  assert.equal(db.prepare('SELECT version FROM qiye_interaction_meta').get().version,2);
  assert.equal(db.prepare('SELECT state FROM app_state').get().state,'preserved');
  assert.throws(()=>store.saveDraft({key:mediaKey,revision:0,data:mediaData}),/变化/);
  store.saveDraft({key:mediaKey,revision:1,data:null});
  db.close();db=new DatabaseSync(databasePath);store=new InteractionStore({db,databasePath,safeStorage});
  assert.equal(store.getDraft(mediaKey).data,null);assert.equal(store.getDraft(mediaKey).revision,2);
  assert.throws(()=>store.saveDraft({key:mediaKey,revision:1,data:mediaData}),/变化/);
  assert.equal(store.getDraft(mediaKey).data,null);
  assert.equal(db.prepare('SELECT payload FROM qiye_form_drafts').get().payload,null);
});
test('interaction migration backs up existing SQLite data without modifying primary app state',t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qiye-interaction-unit-')),databasePath=path.join(directory,'state.db');
  const db=new DatabaseSync(databasePath);db.exec("CREATE TABLE app_state(id INTEGER PRIMARY KEY,state TEXT); INSERT INTO app_state VALUES(1,'preserved')");
  const store=new InteractionStore({db,databasePath,safeStorage});
  const backup=new DatabaseSync(store.migrationBackupPath,{readOnly:true});assert.equal(backup.prepare('SELECT state FROM app_state').get().state,'preserved');backup.close();
  store.saveDraft({key,revision:0,data});assert.equal(db.prepare('SELECT state FROM app_state').get().state,'preserved');
  db.close();const reopened=new DatabaseSync(databasePath),again=new InteractionStore({db:reopened,databasePath,safeStorage});
  assert.deepEqual(again.getDraft(key).data,data);assert.equal(again.migrationBackupPath,undefined);reopened.close();
  t.after(()=>{assert.equal(path.dirname(path.resolve(directory)),path.resolve(os.tmpdir()));assert.ok(path.basename(directory).startsWith('qiye-interaction-unit-'));fs.rmSync(directory,{recursive:true,force:true});});
});
test('customer preference ordering is local and a changed target cannot inherit pin or visit history',t=>{
  const store=fixture(t),url='http://127.0.0.1/?appPage=credentials&customerId=167';
  const sites=[{id:'a',name:'A',workspaceId:'personal',url},{id:'b',name:'B',workspaceId:'personal',url:url.replace('167','168')}];
  store.updateCustomer(sites[0],{opened:true});store.updateCustomer(sites[1],{pinned:true});
  let list=customerShortcuts({sites},'',store.preferences());assert.deepEqual(list.map(s=>s.id),['b','a']);assert.equal(sites[1].pinned,undefined);
  assert.equal(list[0].lastOpenedAt,null);assert.ok(list[1].lastOpenedAt);
  const changed={...sites[1],url:url.replace('167','169')};list=customerShortcuts({sites:[sites[0],changed]},'',store.preferences());
  assert.equal(list.find(s=>s.id==='b').pinned,false);store.updateCustomer(changed,{opened:true});
  assert.equal(store.preferences().b.targetHash,fingerprint(changed.url));assert.equal(store.preferences().b.pinned,false);
});

test('customer aliases persist with pins and recents and are cleared on target changes',t=>{
  const store=fixture(t),target={id:'a',url:'http://127.0.0.1/?appPage=credentials&customerId=167'};
  store.updateCustomer(target,{pinned:true,opened:true});
  store.updateCustomer(target,{aliases:[' 赢胜 ','ＹＳ','ys']});
  assert.deepEqual(store.preferences().a.aliases,['赢胜','YS']);assert.equal(store.preferences().a.pinned,true);assert.ok(store.preferences().a.lastOpenedAt);
  store.updateCustomer(target,{pinned:false});store.updateCustomer(target,{opened:true});
  assert.deepEqual(store.preferences().a.aliases,['赢胜','YS']);
  assert.throws(()=>store.updateCustomer(target,{aliases:Array(11).fill('x')}),/最多/);
  assert.deepEqual(store.preferences().a.aliases,['赢胜','YS']);
  store.updateCustomer({...target,url:target.url.replace('167','168')},{pinned:true});
  assert.deepEqual(store.preferences().a.aliases,[]);assert.equal(store.preferences().a.lastOpenedAt,null);
  store.updateCustomer({...target,url:target.url.replace('167','168')},{aliases:['新简称']});
  store.updateCustomer({...target,url:target.url.replace('167','168')},{aliases:[]});assert.deepEqual(store.preferences().a.aliases,[]);
});

test('v1 alias migration creates a consistent backup and preserves drafts, pins and unrelated state',t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'qiye-alias-migration-')),databasePath=path.join(directory,'state.db');
  t.after(()=>{assert.equal(path.dirname(path.resolve(directory)),path.resolve(os.tmpdir()));assert.ok(path.basename(directory).startsWith('qiye-alias-migration-'));fs.rmSync(directory,{recursive:true,force:true});});
  const db=new DatabaseSync(databasePath);
  db.exec(`CREATE TABLE app_state(id INTEGER PRIMARY KEY,state TEXT); INSERT INTO app_state VALUES(1,'preserved');
    CREATE TABLE qiye_interaction_meta(id INTEGER PRIMARY KEY,version INTEGER NOT NULL); INSERT INTO qiye_interaction_meta VALUES(1,1);
    CREATE TABLE qiye_form_drafts(kind TEXT,workspace_id TEXT,record_id TEXT,payload BLOB,revision INTEGER,updated_at TEXT,PRIMARY KEY(kind,workspace_id,record_id));
    CREATE TABLE qiye_customer_shortcut_preferences(site_id TEXT PRIMARY KEY,target_hash TEXT NOT NULL,pinned INTEGER NOT NULL DEFAULT 0,last_opened_at TEXT);
    INSERT INTO qiye_customer_shortcut_preferences VALUES('a','target',1,'2026-10-11T10:00:00Z');`);
  db.prepare('INSERT INTO qiye_form_drafts VALUES(?,?,?,?,?,?)').run('site','personal','',safeStorage.encryptString(JSON.stringify(data)),4,'2026-10-11T10:00:00Z');
  const store=new InteractionStore({db,databasePath,safeStorage});
  assert.equal(db.prepare('SELECT version FROM qiye_interaction_meta').get().version,2);
  assert.deepEqual(store.getDraft(key).data,data);assert.equal(store.getDraft(key).revision,4);
  assert.equal(store.preferences().a.pinned,true);assert.deepEqual(store.preferences().a.aliases,[]);
  const backup=new DatabaseSync(store.migrationBackupPath,{readOnly:true});
  assert.equal(backup.prepare('SELECT version FROM qiye_interaction_meta').get().version,1);
  assert.equal(backup.prepare('SELECT state FROM app_state').get().state,'preserved');
  assert.equal(backup.prepare('PRAGMA table_info(qiye_customer_shortcut_preferences)').all().length,4);backup.close();
  store.updateCustomer({id:'a',url:'https://customer.example/?appPage=credentials&customerId=1'},{aliases:['本机简称']});
  db.close();const reopened=new DatabaseSync(databasePath),again=new InteractionStore({db:reopened,databasePath,safeStorage});
  assert.deepEqual(again.preferences().a.aliases,['本机简称']);assert.equal(again.migrationBackupPath,undefined);
  assert.equal(reopened.prepare('SELECT state FROM app_state').get().state,'preserved');reopened.close();
});

test('alias migration rolls back schema changes when the transaction fails',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  db.exec(`CREATE TABLE qiye_interaction_meta(id INTEGER PRIMARY KEY,version INTEGER NOT NULL); INSERT INTO qiye_interaction_meta VALUES(1,1);
    CREATE TABLE qiye_customer_shortcut_preferences(site_id TEXT PRIMARY KEY,target_hash TEXT,pinned INTEGER,last_opened_at TEXT);
    CREATE TRIGGER block_meta BEFORE UPDATE ON qiye_interaction_meta BEGIN SELECT RAISE(ABORT,'migration-failure'); END;`);
  assert.throws(()=>new InteractionStore({db,safeStorage}),/migration-failure/);
  assert.equal(db.prepare('SELECT version FROM qiye_interaction_meta').get().version,1);
  assert.equal(db.prepare('PRAGMA table_info(qiye_customer_shortcut_preferences)').all().length,4);
  db.exec('DROP TRIGGER block_meta');new InteractionStore({db,safeStorage});
  assert.equal(db.prepare('SELECT version FROM qiye_interaction_meta').get().version,2);
});
