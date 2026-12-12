const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { createBookmarkBridge, EXTENSION_ID, SECRET_REF } = require("../../electron/bookmarks/bridge.cjs");
const { createBookmarkSyncStore } = require("../../electron/bookmarks/sync-store.cjs");
const { registerBookmarkSyncIpc } = require("../../electron/bookmarks/ipc.cjs");

const ORIGIN = `chrome-extension://${EXTENSION_ID}`;
function nodes() {
  return [{ id: "0", parentId: null, index: 0, title: "" }, { id: "1", parentId: "0", index: 0, title: "Bar", folderType: "bookmarks-bar" }];
}
async function fixture(t) {
  const store = createBookmarkSyncStore(":memory:"), saved = new Map();
  const secretStore = { get: async key => structuredClone(saved.get(key)), set: async (key, value) => saved.set(key, structuredClone(value)) };
  const bridge = createBookmarkBridge({ store, secretStore, port: 0 });
  t.after(async () => { await bridge.stop(); store.close(); });
  await bridge.start({ force: true });
  const request = async (route, value, token) => {
    const response = await fetch(`http://127.0.0.1:${bridge.status().port}${route}`, {
      method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(value), signal: AbortSignal.timeout(3000),
    });
    return { status: response.status, value: await response.json() };
  };
  const pair = async clientId => {
    const pairing = await bridge.pair();
    return request("/v1/pair", { clientId, code: pairing.code, label: "Isolated test profile" });
  };
  return { store, secretStore, saved, bridge, request, pair };
}

test("failed bookmark database connect must preserve previously working pairing credentials", async t => {
  const f = await fixture(t), clientId = randomUUID();
  const first = await f.pair(clientId);
  assert.equal(first.status, 200);
  const before = structuredClone(f.saved.get(SECRET_REF));
  const originalConnect = f.store.connect.bind(f.store);
  f.store.connect = () => { throw Object.assign(new Error("isolated SQLite failure"), { code: "SQLITE_BUSY" }); };
  const second = await f.pair(clientId);
  assert.equal(second.status, 400);
  f.store.connect = originalConnect;
  const sync = await f.request("/v1/sync", { clientId, nodes: nodes() }, first.value.token);
  assert.equal(sync.status, 200, "failed re-pair must not invalidate the existing authorized extension");
  assert.deepEqual(f.saved.get(SECRET_REF), before);
});

test("failed first bookmark database connect cannot leave an invisible authorized profile", async t => {
  const f = await fixture(t), clientId = randomUUID();
  f.store.connect = () => { throw new Error("isolated SQLite failure"); };
  assert.equal((await f.pair(clientId)).status, 400);
  assert.equal(Boolean(f.saved.get(SECRET_REF)?.clients?.[clientId]), false);
  assert.deepEqual(f.bridge.status().clients, []);
});

test("failed credential persistence does not authorize a new bookmark profile or change an existing pairing", async t => {
  const f = await fixture(t), clientId = randomUUID();
  const first = await f.pair(clientId), before = structuredClone(f.saved.get(SECRET_REF));
  f.secretStore.set = async () => { throw new Error("isolated safe-storage failure"); };
  assert.equal((await f.pair(randomUUID())).status, 400);
  assert.equal((await f.pair(clientId)).status, 400);
  assert.deepEqual(f.saved.get(SECRET_REF), before);
  assert.equal((await f.request("/v1/sync", { clientId, nodes: nodes() }, first.value.token)).status, 200);
  assert.equal(f.store.list().filter(client => client.connected).length, 1);
});

test("bookmark IPC rejects embedded pages and non-main frames before creating local services", async () => {
  const handlers = new Map(), mainFrame = {}, webContents = { mainFrame }, window = { isDestroyed: () => false, webContents };
  const controller = registerBookmarkSyncIpc({
    ipcMain: { handle: (name, callback) => handlers.set(name, callback) },
    app: { getPath: () => "N:\\isolated-never-create-bookmark-test" },
    shell: { openPath: async () => { throw new Error("must not open"); } },
    safeStorage: { isEncryptionAvailable: () => { throw new Error("must not initialize"); } },
    getMainWindow: () => window,
  });
  const invoke = handlers.get("chrome-bookmarks:sync");
  for (const event of [{ sender: { mainFrame: {} }, senderFrame: {} }, { sender: webContents, senderFrame: {} }, { sender: webContents }]) {
    await assert.rejects(invoke(event, { action: "pair" }), /只有栖页主界面/);
  }
  await assert.rejects(invoke({ sender: webContents, senderFrame: mainFrame }, []), /书签操作无效/);
  await controller.close();
});

test("extension install uses a stable local directory and preserves unrelated user files", async t => {
  const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'qiye-bookmark-install-'));
  const target = path.join(profile, 'ChromeBookmarkExtension');
  await fs.mkdir(target); await fs.writeFile(path.join(target, 'user-note.txt'), 'keep me');
  const handlers = new Map(), mainFrame = {}, webContents = {mainFrame}, opened = [];
  const controller = registerBookmarkSyncIpc({ipcMain:{handle:(name,handler)=>handlers.set(name,handler)}, app:{getPath:()=>profile,isPackaged:false},
    shell:{openPath:async directory=>{opened.push(directory);return '';}}, safeStorage:{isEncryptionAvailable:()=>true},
    getMainWindow:()=>({isDestroyed:()=>false,webContents})});
  t.after(()=>controller.close());
  const invoke = handlers.get('chrome-bookmarks:sync'), event = {sender:webContents,senderFrame:mainFrame};
  const result = await invoke(event,{action:'open-extension'});
  assert.equal(result.extensionPath,target); assert.equal(result.running,false);
  assert.equal(await fs.readFile(path.join(target,'user-note.txt'),'utf8'),'keep me');
  const installed = JSON.parse(await fs.readFile(path.join(target,'manifest.json'),'utf8'));
  assert.equal(installed.manifest_version,3);
  assert.ok((await fs.readFile(path.join(target,'background.js'),'utf8')).includes('/v1/sync'));
  await invoke(event,{action:'open-extension'});
  assert.deepEqual(opened,[target,target]);
});
