const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  createReleaseCleanupService, registerReleaseCleanupIpc, compareVersions, isRecognizedArtifact,
} = require("../../electron/release-cleanup.cjs");

const io = fs.promises;
const CURRENT = "0.5.50";

async function fixture(t, { versions = ["0.5.47", "0.5.48", "0.5.49", CURRENT], serviceOptions = {} } = {}) {
  const temporaryBase = await io.realpath(os.tmpdir());
  const root = await io.mkdtemp(path.join(temporaryBase, "qiye-cleanup-unit-"));
  t.after(async () => {
    // This is only the uniquely allocated test sandbox, never a project path.
    assert.equal(path.dirname(root), temporaryBase);
    assert.match(path.basename(root), /^qiye-cleanup-unit-/);
    await io.rm(root, { recursive: true, force: true });
  });
  async function write(relative, content = "fixture") {
    const file = path.join(root, relative);
    await io.mkdir(path.dirname(file), { recursive: true });
    await io.writeFile(file, content);
    return file;
  }
  async function release(version, manifest = {}) {
    const directory = path.join("release", version, "win-unpacked");
    await write(path.join(directory, "栖页.exe"), "test executable");
    // The injected reader below represents Electron's ASAR-aware fs. This is
    // an ordinary fixture file, so native directory walking stays realistic.
    await write(path.join(directory, "resources", "app.asar"), JSON.stringify({
      name: "site-nest-desktop", productName: "栖页", version, ...manifest,
    }));
    return path.join(root, "release", version);
  }
  async function launcher(version = CURRENT, overrides = {}) {
    return write("release/.qiye-launcher.json", JSON.stringify({ schema: 1, productName: "栖页", version,
      executable: `${version}/win-unpacked/栖页.exe`, ...overrides }));
  }
  async function artifact(name, content = "report") {
    await write(path.join(".codex-artifacts", name, "result.txt"), content);
    return path.join(root, ".codex-artifacts", name);
  }
  await write("package.json", JSON.stringify({ name: "site-nest-desktop", productName: "栖页", version: CURRENT }));
  await write("electron/main.cjs");
  await io.mkdir(path.join(root, "user-profile"));
  for (const version of versions) await release(version);
  await launcher();
  const calls = [];
  let clock = Date.UTC(2026, 9, 13);
  let running = [];
  let processFailure = false;
  let trashHook;
  const app = { isPackaged: false, getVersion: () => CURRENT, getAppPath: () => root,
    getPath: () => path.join(root, "user-profile") };
  const options = {
    app, executablePath: path.join(root, "dev-electron.exe"), io, now: () => clock,
    readReleasePackage: async archive => JSON.parse(await io.readFile(archive, "utf8")),
    listRunningExecutables: async () => { if (processFailure) throw new Error("unavailable"); return running; },
    shell: { trashItem: async file => {
      assert.ok(file.startsWith(`${root}${path.sep}`), "Never recycle outside this fixture");
      calls.push(file);
      if (trashHook) await trashHook(file);
      // Simulate a recycle-bin move within the same disposable fixture.
      const destination = path.join(root, "test-recycle-bin", String(calls.length));
      await io.mkdir(path.dirname(destination), { recursive: true });
      await io.rename(file, destination);
    } },
    ...serviceOptions,
  };
  const service = createReleaseCleanupService(options);
  return { root, write, release, launcher, artifact, app, options, service, calls,
    setTime(value) { clock = value; }, advance(ms) { clock += ms; }, setRunning(value) { running = value; },
    failProcessCheck() { processFailure = true; }, setTrashHook(value) { trashHook = value; } };
}

function item(scan, name, kind = "release") {
  const found = scan.items.find(entry => entry.kind === kind && entry.name === name);
  assert.ok(found, `${kind}/${name} must be listed`);
  return found;
}

async function previewNames(h, names, owner = "main", kind = "release") {
  const scan = await h.service.scan();
  return h.service.preview({ ids: names.map(name => item(scan, name, kind).id) }, owner);
}

test("cleanup recognizes only project-generated artifact names and numeric semantic version order", () => {
  assert.ok(compareVersions("0.5.50", "0.5.9") > 0);
  assert.ok(compareVersions("1.0.0", "0.99.99") > 0);
  assert.equal(compareVersions("0.5.50", "0.5.50"), 0);
  for (const name of ["release-0.5.47", "0.5.40-packaged", "schedule-qa-20260903", "site-focus-0549", "sidebar-final"]) {
    assert.equal(isRecognizedArtifact(name), true, name);
  }
  for (const name of ["customer-20260903", "documents", "../release-0.5.47", "release-0.5.47-copy", "backup-qa", "schedule-important"]) {
    assert.equal(isRecognizedArtifact(name), false, name);
  }
});

test("scan protects current/newer, launcher, running, rollback and latest verification material", async t => {
  const h = await fixture(t, { versions: ["0.5.45", "0.5.46", "0.5.47", "0.5.48", "0.5.49", CURRENT, "0.5.51"] });
  await h.launcher("0.5.46");
  h.setRunning([path.join(h.root, "release/0.5.47/win-unpacked/栖页.exe")]);
  for (const name of ["release-0.5.45", "release-0.5.49", `release-${CURRENT}`, "release-0.5.51", "my-documents"]) await h.artifact(name);
  const scan = await h.service.scan();
  assert.equal(scan.available, true, scan.reason);
  assert.equal(item(scan, "0.5.45").protected, false);
  assert.equal(item(scan, "0.5.48").protected, false);
  assert.match(item(scan, "0.5.46").reason, /固定启动入口/);
  assert.match(item(scan, "0.5.47").reason, /运行版本/);
  assert.match(item(scan, "0.5.49").reason, /回退/);
  for (const version of [CURRENT, "0.5.51"]) assert.match(item(scan, version).reason, /当前版本或更新/);
  assert.equal(item(scan, "release-0.5.45", "artifacts").protected, false);
  for (const version of ["0.5.49", CURRENT, "0.5.51"]) assert.equal(item(scan, `release-${version}`, "artifacts").protected, true);
  assert.match(item(scan, "my-documents", "artifacts").reason, /无法确认用途/);
  assert.ok(item(scan, "0.5.45").bytes > 0);
  assert.equal(item(scan, "0.5.45").fileCount, 2);
  assert.equal(item(scan, "0.5.45").sizeComplete, true);
  assert.equal("fingerprint" in item(scan, "0.5.45"), false);
  assert.equal("context" in scan, false);
  assert.deepEqual(h.calls, []);
});

test("only matching ASAR product identity is eligible, and invalid latest versions cannot replace rollback", async t => {
  const h = await fixture(t);
  await h.release("0.5.49", { productName: "another app" });
  await h.release("0.5.46", { version: "0.1.0" });
  await h.release("0.5.45", { name: "other-project" });
  await h.write("release/unpacked-copy/note.txt");
  const scan = await h.service.scan();
  for (const name of ["0.5.45", "0.5.46", "0.5.49"]) assert.match(item(scan, name).reason, /产品或版本信息/);
  assert.match(item(scan, "0.5.48").reason, /回退/);
  assert.equal(item(scan, "0.5.47").protected, false);
  assert.match(item(scan, "unpacked-copy").reason, /无法确认用途/);
});

test("configured userdata is protected without traversing it, even inside recognized artifacts", async t => {
  const h = await fixture(t);
  const profile = await h.artifact("schedule-qa-20260101");
  h.app.getPath = () => profile;
  let traversedProfile = false;
  const service = createReleaseCleanupService({ ...h.options, io: { ...io, readdir: async (file, ...args) => {
    if (file === profile) { traversedProfile = true; throw new Error("must not inspect profile"); }
    return io.readdir(file, ...args);
  } } });
  const entry = item(await service.scan(), "schedule-qa-20260101", "artifacts");
  assert.equal(entry.protected, true);
  assert.equal(entry.sizeComplete, false);
  assert.equal(traversedProfile, false);
  h.app.getPath = () => h.root;
  const skipped = await service.scan();
  assert.deepEqual(skipped.items, []);
  assert.equal(skipped.warnings.length, 2);
});

test("data, credential and backup markers protect recognized test folders", async t => {
  const h = await fixture(t);
  const markers = ["site-nest.db", "user-data/note.txt", "Cookies", "Login Data", "Local State", "Preferences",
    "site-nest-data.json", "connector-secrets.json", "google-oauth-token.json", "google-oauth-client.secure.json", "backup/data.txt"];
  for (const [index, marker] of markers.entries()) {
    const name = `schedule-qa-202601${String(index + 1).padStart(2, "0")}`;
    await h.write(path.join(".codex-artifacts", name, marker), "sensitive test fixture");
  }
  const scan = await h.service.scan();
  assert.equal(scan.items.filter(entry => entry.kind === "artifacts").length, markers.length);
  for (const entry of scan.items.filter(entry => entry.kind === "artifacts")) assert.match(entry.reason, /数据、凭据或备份/);
  assert.deepEqual(h.calls, []);
});

test("junctions at candidate or nested paths are protected and never followed", async t => {
  const h = await fixture(t);
  const outside = path.join(h.root, "outside-data");
  await h.write("outside-data/secret.txt", "outside fixture data");
  await h.artifact("schedule-qa-20260101");
  await io.symlink(outside, path.join(h.root, ".codex-artifacts/schedule-qa-20260102"), process.platform === "win32" ? "junction" : "dir");
  await io.symlink(outside, path.join(h.root, ".codex-artifacts/schedule-qa-20260101/nested"), process.platform === "win32" ? "junction" : "dir");
  const scan = await h.service.scan();
  for (const name of ["schedule-qa-20260101", "schedule-qa-20260102"]) {
    const entry = item(scan, name, "artifacts");
    assert.equal(entry.protected, true);
    assert.equal(entry.sizeComplete, false);
    assert.match(entry.reason, /链接|重解析/);
  }
  assert.equal(await io.readFile(path.join(outside, "secret.txt"), "utf8"), "outside fixture data");
});

test("missing/invalid launcher or unavailable process check fails closed for releases", async t => {
  const h = await fixture(t);
  await h.artifact("schedule-qa-20260101");
  h.failProcessCheck();
  let scan = await h.service.scan();
  assert.equal(item(scan, "0.5.47").protected, true);
  assert.match(scan.warnings.join(" "), /正在运行/);
  assert.equal(item(scan, "schedule-qa-20260101", "artifacts").protected, false);
  for (const content of ["invalid", JSON.stringify({ schema: 1, productName: "栖页", version: CURRENT, executable: "../elsewhere.exe" })]) {
    await h.write("release/.qiye-launcher.json", content);
    scan = await h.service.scan();
    assert.match(scan.warnings.join(" "), /启动入口/);
    assert.equal(item(scan, "0.5.47").protected, true);
  }
});

test("packaged discovery requires original version directory and matching project identity", async t => {
  const h = await fixture(t);
  h.app.isPackaged = true;
  const executablePath = path.join(h.root, `release/${CURRENT}/win-unpacked/栖页.exe`);
  h.app.getAppPath = () => path.join(path.dirname(executablePath), "resources/app.asar");
  const service = createReleaseCleanupService({ ...h.options, executablePath });
  assert.equal((await service.scan()).available, true);
  const moved = createReleaseCleanupService({ ...h.options, executablePath: path.join(h.root, "moved/栖页.exe") });
  assert.match((await moved.scan()).reason, /已移动/);
  h.app.getAppPath = () => path.join(h.root, "wrong/app.asar");
  assert.equal((await service.scan()).available, false);
  h.app.isPackaged = false;
  h.app.getAppPath = () => h.root;
  await h.write("package.json", JSON.stringify({ name: "another-project", productName: "栖页", version: CURRENT }));
  assert.match((await h.service.scan()).reason, /未识别到/);
});

test("entry and elapsed-time scan budgets protect incompletely checked folders", async t => {
  const h = await fixture(t);
  const bounded = createReleaseCleanupService({ ...h.options, maxEntries: 1 });
  const scan = await bounded.scan();
  assert.ok(scan.items.length > 0);
  for (const entry of scan.items) {
    assert.equal(entry.protected, true);
    assert.equal(entry.sizeComplete, false);
  }
  let time = 0;
  const timed = createReleaseCleanupService({ ...h.options, now: () => time += 100, maxScanMs: 1 });
  assert.equal((await timed.scan()).items.every(entry => entry.protected), true);
});

test("preview rejects arbitrary paths, duplicate/unknown/protected ids and excessive selection", async t => {
  const h = await fixture(t);
  const scan = await h.service.scan();
  const id = item(scan, "0.5.47").id;
  for (const input of [{}, { path: h.root }, { ids: [] }, { ids: [h.root] }, { ids: [id, id] },
    { ids: Array.from({ length: 21 }, (_, index) => index.toString(16).padStart(64, "0")) }]) {
    await assert.rejects(h.service.preview(input, "main"), /请选择/);
  }
  await assert.rejects(h.service.preview({ ids: ["f".repeat(64)] }, "main"), /已变化或受保护/);
  await assert.rejects(h.service.preview({ ids: [item(scan, CURRENT).id] }, "main"), /已变化或受保护/);
  const preview = await h.service.preview({ ids: [id] }, "main");
  assert.match(preview.token, /^[a-f0-9]{64}$/);
  assert.equal(preview.items[0].path, path.join(h.root, "release/0.5.47"));
  assert.equal(preview.totalBytes, item(scan, "0.5.47").bytes);
  assert.equal(preview.totalFiles, 2);
  assert.deepEqual(h.calls, []);
});

test("preview is owner-bound, replaces earlier preview, expires and can execute only once", async t => {
  const h = await fixture(t);
  const first = await previewNames(h, ["0.5.47"]);
  const next = await previewNames(h, ["0.5.47"]);
  await assert.rejects(h.service.cleanup(first, "main"), /预览已失效/);
  await assert.rejects(h.service.cleanup(next, "webpage"), /预览已失效/);
  const result = await h.service.cleanup(next, "main");
  assert.equal(result.ok, true);
  assert.equal(result.deleted.length, 1);
  assert.deepEqual(result.failed, []);
  assert.match(result.message, /回收站/);
  await assert.rejects(h.service.cleanup(next, "main"), /预览已失效/);
  assert.equal(h.calls.length, 1);
  const expiring = await previewNames(h, ["0.5.48"]);
  h.advance(120001);
  await assert.rejects(h.service.cleanup(expiring, "main"), /预览已失效/);
  assert.equal(h.calls.length, 1);
});

test("changes to selected content or a newly sensitive file invalidate preview before any move", async t => {
  for (const marker of ["extra.txt", "site-nest-data.json"]) {
    const h = await fixture(t);
    const preview = await previewNames(h, ["0.5.47", "0.5.48"]);
    await h.write(path.join("release/0.5.48", marker), "new data");
    await assert.rejects(h.service.cleanup(preview, "main"), marker === "extra.txt" ? /内容已变化/ : /目录或保护状态已变化/);
    assert.deepEqual(h.calls, []);
    await assert.rejects(h.service.cleanup(preview, "main"), /预览已失效/);
  }
});

test("launcher, running processes, userdata and rollback changes invalidate the whole preview", async t => {
  const changes = [h => h.launcher("0.5.47"), h => h.setRunning([path.join(h.root, "release/0.5.47/win-unpacked/栖页.exe")]),
    h => { h.app.getPath = () => path.join(h.root, "release/0.5.47"); }, h => h.release("0.5.49", { name: "no-longer-valid" })];
  for (const change of changes) {
    const h = await fixture(t);
    const preview = await previewNames(h, ["0.5.47"]);
    await change(h);
    await assert.rejects(h.service.cleanup(preview, "main"), /目录或保护状态已变化/);
    assert.deepEqual(h.calls, []);
  }
});

test("a credential file appearing after its full-scan visit is caught immediately before moving", async t => {
  const h = await fixture(t);
  let mutate = false;
  const service = createReleaseCleanupService({ ...h.options, readReleasePackage: async archive => {
    const manifest = await h.options.readReleasePackage(archive);
    if (mutate && manifest.version === CURRENT) {
      mutate = false;
      await h.write("release/0.5.47/connector-secrets.json", "new sensitive fixture");
    }
    return manifest;
  } });
  const scan = await service.scan();
  const preview = await service.preview({ ids: [item(scan, "0.5.47").id] }, "main");
  mutate = true;
  const result = await service.cleanup(preview, "main");
  assert.equal(result.ok, false);
  assert.equal(result.failed.length, 1);
  assert.match(result.failed[0].error, /保护状态已变化/);
  assert.deepEqual(h.calls, []);
});

test("replacing a previewed candidate with a junction cannot recycle its target", async t => {
  const h = await fixture(t);
  const target = await h.artifact("schedule-qa-20260101");
  const preview = await previewNames(h, ["schedule-qa-20260101"], "main", "artifacts");
  const protectedData = path.join(h.root, "outside-data");
  await h.write("outside-data/credentials.json", "protected fixture");
  await io.rename(target, path.join(h.root, "original-test-artifact"));
  await io.symlink(protectedData, target, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(h.service.cleanup(preview, "main"), /内容已变化/);
  assert.deepEqual(h.calls, []);
  assert.equal(await io.readFile(path.join(protectedData, "credentials.json"), "utf8"), "protected fixture");
});

test("userdata junction protects both its configured alias and its actual candidate directory", async t => {
  const h = await fixture(t);
  const target = await h.artifact("schedule-qa-20260101");
  const alias = path.join(h.root, "profile-link");
  await io.symlink(target, alias, process.platform === "win32" ? "junction" : "dir");
  h.app.getPath = () => alias;
  const entry = item(await h.service.scan(), "schedule-qa-20260101", "artifacts");
  assert.equal(entry.protected, true);
  assert.equal(entry.sizeComplete, false);
  assert.match(entry.reason, /用户数据/);
});

test("unreadable tree metadata protects the folder and cleanup never hides access errors by deleting it", async t => {
  const h = await fixture(t);
  const directory = await h.artifact("schedule-qa-20260101");
  const service = createReleaseCleanupService({ ...h.options, io: { ...io, readdir: async (file, ...args) => {
    if (file === directory) throw Object.assign(new Error("denied"), { code: "EACCES" });
    return io.readdir(file, ...args);
  } } });
  const entry = item(await service.scan(), "schedule-qa-20260101", "artifacts");
  assert.equal(entry.protected, true);
  assert.equal(entry.sizeComplete, false);
  assert.match(entry.reason, /访问权限/);
  await assert.rejects(service.preview({ ids: [entry.id] }, "main"), /已变化或受保护/);
  assert.deepEqual(h.calls, []);
});

test("partial trash failures do not repeat successes and retain actionable failed entries", async t => {
  const h = await fixture(t);
  h.setTrashHook(async file => { if (path.basename(file) === "0.5.47") throw new Error("EBUSY test"); });
  const preview = await previewNames(h, ["0.5.47", "0.5.48"]);
  const result = await h.service.cleanup(preview, "main");
  assert.equal(result.ok, false);
  assert.deepEqual(result.deleted.map(entry => entry.name), ["0.5.48"]);
  assert.deepEqual(result.failed.map(entry => entry.name), ["0.5.47"]);
  assert.match(result.failed[0].error, /占用、权限或回收站/);
  assert.equal(result.totalBytes, result.deleted[0].bytes);
  await assert.rejects(h.service.cleanup(preview, "main"), /预览已失效/);
  assert.equal(h.calls.length, 2);
});

test("mid-batch new process or changed rollback halts remaining items without deleting newly protected version", async t => {
  for (const mutation of [h => h.setRunning([path.join(h.root, "release/0.5.48/win-unpacked/栖页.exe")]),
    h => h.release("0.5.49", { productName: "changed-app" })]) {
    const h = await fixture(t);
    h.setTrashHook(async () => mutation(h));
    const preview = await previewNames(h, ["0.5.47", "0.5.48"]);
    const result = await h.service.cleanup(preview, "main");
    assert.deepEqual(result.deleted.map(entry => entry.name), ["0.5.47"]);
    assert.deepEqual(result.failed.map(entry => entry.name), ["0.5.48"]);
    assert.equal(h.calls.length, 1);
    assert.match(result.failed[0].error, /保护状态已变化/);
  }
});

test("mid-batch expiration and duplicate cleanup are safe while a recycle move is pending", async t => {
  const h = await fixture(t);
  let releaseMove;
  let moveStarted;
  const started = new Promise(resolve => { moveStarted = resolve; });
  const hold = new Promise(resolve => { releaseMove = resolve; });
  h.setTrashHook(async () => { moveStarted(); await hold; });
  const preview = await previewNames(h, ["0.5.47", "0.5.48"]);
  const operation = h.service.cleanup(preview, "main");
  await started;
  await assert.rejects(h.service.cleanup(preview, "main"), /正在处理上一批/);
  await assert.rejects(h.service.preview({ ids: [preview.items[0].id] }, "main"), /正在处理上一批/);
  h.advance(120001);
  releaseMove();
  const result = await operation;
  assert.deepEqual(result.deleted.map(entry => entry.name), ["0.5.47"]);
  assert.deepEqual(result.failed.map(entry => entry.name), ["0.5.48"]);
  assert.equal(h.calls.length, 1);
});

test("IPC restricts all cleanup operations to current main window main frame", async t => {
  const h = await fixture(t);
  const handlers = new Map();
  const frame = {};
  const contents = { mainFrame: frame };
  let mainWindow = { isDestroyed: () => false, webContents: contents };
  registerReleaseCleanupIpc({ ...h.options, ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
    getMainWindow: () => mainWindow });
  assert.equal(handlers.size, 3);
  const event = { sender: contents, senderFrame: frame };
  for (const handler of handlers.values()) {
    for (const caller of [{ sender: {}, senderFrame: frame }, { ...event, senderFrame: {} }, { sender: contents }]) {
      await assert.rejects(handler(caller, {}), /只有栖页主界面/);
    }
  }
  const scan = await handlers.get("system:scan-old-files")(event);
  const preview = await handlers.get("system:preview-old-files")(event, { ids: [item(scan, "0.5.47").id] });
  // A main-frame replacement after navigation cannot consume its predecessor's token.
  contents.mainFrame = {};
  await assert.rejects(handlers.get("system:cleanup-old-files")({ sender: contents, senderFrame: contents.mainFrame }, preview), /预览已失效/);
  mainWindow = null;
  await assert.rejects(handlers.get("system:scan-old-files")(event), /只有栖页主界面/);
  mainWindow = { isDestroyed: () => true, webContents: contents };
  await assert.rejects(handlers.get("system:scan-old-files")(event), /只有栖页主界面/);
  assert.deepEqual(h.calls, []);
});
