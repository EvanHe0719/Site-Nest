const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFile } = require("node:child_process");

// Electron's ordinary fs can read package.json inside an ASAR. Directory walks
// must inspect the real archive file rather than its virtual filesystem.
const nativeFs = (() => { try { return require("original-fs"); } catch { return fs; } })();
const VERSION = /^\d+\.\d+\.\d+$/;
const PRODUCT = "栖页";
const PACKAGE_NAME = "site-nest-desktop";
const TOKEN_LIFETIME_MS = 2 * 60 * 1000;
const DATA_NAME = /^(?:user[ -]?data|partitions|cookies|login data|local storage|session storage|indexeddb|local state|preferences|backups?|credentials?|passwords?|site-nest-data|connector-secrets|google-oauth-token)(?:[._ -]|$)|\.(?:db|sqlite|sqlite3|bak)(?:[-.]|$)|^(?:google|zoho)-oauth-client\.secure\.json$/i;

function normalize(file) {
  const resolved = path.resolve(file);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function overlaps(first, second) {
  const a = normalize(first);
  const b = normalize(second);
  return a === b || a.startsWith(`${b}${path.sep}`) || b.startsWith(`${a}${path.sep}`);
}

function compareVersions(first, second) {
  const a = first.split(".").map(Number);
  const b = second.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) if (a[index] !== b[index]) return a[index] - b[index];
  return 0;
}

function hash(value) {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function publicItem(item) {
  const { id, kind, name, path: itemPath, version, bytes, fileCount, sizeComplete, protected: protectedItem, reason } = item;
  return { id, kind, name, path: itemPath, version, bytes, fileCount, sizeComplete, protected: protectedItem, reason };
}

function isRecognizedArtifact(name) {
  if (/^release-\d+\.\d+\.\d+$/.test(name)) return true;
  if (/^\d+\.\d+\.\d+(?:-(?:packaged|qa|debug|final|trend-preview))?$/.test(name)) return true;
  if (!/^[a-z][a-z0-9.-]{1,100}$/.test(name)) return false;
  // This is deliberately a list of this project's test/report prefixes. A
  // folder merely ending in a date is not sufficient proof it is disposable.
  return /^(?:schedule|sidebar|taskbar|interaction|ux|site-focus|toast-feedback|userscript-workbench|conversation-bubbles|reference-layout|high-priority|automation|ai-performance|live-douyin|nodeseek-probe|nodeseek-refresh|bitwarden-probe|portable|win-unpacked)(?:-|$)/.test(name)
    && /(?:\d+\.\d+\.\d+|20\d{2}-?\d{2}-?\d{2}|(?:^|-)(?:qa|probe|review|final|debug|after|before)(?:-|$)|^site-focus-\d{4}$)/.test(name);
}

function artifactVersion(name) {
  const compact = name.match(/^site-focus-(\d)(\d)(\d{2})$/);
  return name.match(/(?:^|-)(\d+\.\d+\.\d+)(?:-|$)/)?.[1]
    || (compact ? `${Number(compact[1])}.${Number(compact[2])}.${Number(compact[3])}` : "");
}

function listRunningQiyeExecutables() {
  if (process.platform !== "win32") return Promise.reject(new Error("仅支持 Windows 进程检查"));
  const powerShell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const command = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.Encoding]::UTF8; "
    + "$items=@(Get-CimInstance Win32_Process -Filter \"Name = '栖页.exe'\"); "
    + "if (@($items | Where-Object { -not $_.ExecutablePath }).Count -gt 0) { throw 'Process path unavailable' }; "
    + "ConvertTo-Json -Compress -InputObject @($items | ForEach-Object { $_.ExecutablePath })";
  return new Promise((resolve, reject) => {
    execFile(powerShell, ["-NoProfile", "-NonInteractive", "-Command", command],
      { timeout: 5000, maxBuffer: 128 * 1024, encoding: "utf8", windowsHide: true }, (error, stdout) => {
        if (error) { reject(new Error("无法核对正在运行的栖页版本")); return; }
        try {
          const values = JSON.parse(stdout.replace(/^\uFEFF/, "").trim());
          if (!Array.isArray(values) || values.some((value) => typeof value !== "string" || !path.isAbsolute(value))) throw new Error();
          resolve(values);
        } catch { reject(new Error("无法核对正在运行的栖页版本")); }
      });
  });
}

function createReleaseCleanupService({ app, shell, executablePath = process.execPath,
  io = nativeFs.promises, readReleasePackage = (archive) => fs.promises.readFile(path.join(archive, "package.json"), "utf8").then(JSON.parse),
  listRunningExecutables = listRunningQiyeExecutables, now = Date.now, tokenLifetimeMs = TOKEN_LIFETIME_MS,
  maxEntries = 60000, maxScanMs = 12000 } = {}) {
  const tokens = new Map();
  let cleaning = false;

  async function ensureReal(file, { directory = false } = {}) {
    const stat = await io.lstat(file);
    if (stat.isSymbolicLink() || (directory && !stat.isDirectory()) || (!stat.isFile() && !stat.isDirectory())) {
      throw new Error("目录含有链接、重解析点或特殊文件，已保护");
    }
    if (normalize(await io.realpath(file)) !== normalize(file)) throw new Error("目录真实位置发生变化，已保护");
    return stat;
  }

  async function discover() {
    const currentVersion = String(app.getVersion());
    if (!VERSION.test(currentVersion)) throw new Error("当前版本信息无效，无法安全识别旧文件");
    let rootPath;
    if (app.isPackaged) {
      const executableDirectory = path.dirname(path.resolve(executablePath));
      const versionDirectory = path.dirname(executableDirectory);
      const releaseDirectory = path.dirname(versionDirectory);
      if (path.basename(executableDirectory) !== "win-unpacked" || !VERSION.test(path.basename(versionDirectory))
        || path.basename(versionDirectory) !== currentVersion || path.basename(releaseDirectory) !== "release"
        || path.basename(executablePath) !== `${PRODUCT}.exe`) {
        throw new Error("当前目录版已移动，无法确认原项目的旧文件位置。请在原项目目录中的版本运行此功能。");
      }
      rootPath = path.dirname(releaseDirectory);
      for (const location of [rootPath, releaseDirectory, versionDirectory, executableDirectory]) await ensureReal(location, { directory: true });
      const appPath = path.join(executableDirectory, "resources", "app.asar");
      if (normalize(app.getAppPath()) !== normalize(appPath)) throw new Error("程序与项目目录位置不一致，无法安全清理");
    } else rootPath = path.resolve(app.getAppPath());
    await ensureReal(rootPath, { directory: true });
    await ensureReal(path.join(rootPath, "package.json"));
    const source = JSON.parse(await io.readFile(path.join(rootPath, "package.json"), "utf8"));
    if (source.name !== PACKAGE_NAME || source.productName !== PRODUCT || !VERSION.test(String(source.version))) {
      throw new Error("未识别到栖页项目，无法安全清理旧文件");
    }
    await ensureReal(path.join(rootPath, "electron"), { directory: true });
    await ensureReal(path.join(rootPath, "electron", "main.cjs"));
    const userData = path.resolve(app.getPath("userData"));
    // A custom userData can itself be a junction. Protect both spellings.
    const protectedPaths = [userData, path.resolve(executablePath)];
    try { protectedPaths.push(await io.realpath(userData)); } catch { /* The configured path remains protected before first use. */ }
    return { rootPath, currentVersion, protectedPaths, userDataPaths: protectedPaths.filter((file) => file !== path.resolve(executablePath)) };
  }

  async function readLauncher(rootPath) {
    const file = path.join(rootPath, "release", ".qiye-launcher.json");
    try {
      await ensureReal(file);
      const raw = await io.readFile(file, "utf8");
      const value = JSON.parse(raw);
      if (value.schema !== 1 || value.productName !== PRODUCT || !VERSION.test(value.version)) throw new Error();
      const relative = String(value.executable || "").replace(/[\\/]/g, path.sep);
      if (relative !== path.join(value.version, "win-unpacked", `${PRODUCT}.exe`)) throw new Error();
      return { valid: true, version: value.version, fingerprint: hash(raw) };
    } catch (error) {
      if (error.code === "ENOENT") return { valid: false, version: "", fingerprint: "missing" };
      return { valid: false, version: "", fingerprint: "invalid" };
    }
  }

  async function inspectTree(directory, budget) {
    let bytes = 0;
    let fileCount = 0;
    const entries = [];
    const pending = [directory];
    let reason = "";
    try {
      while (pending.length) {
        if (budget.count >= maxEntries || now() > budget.deadline) throw new Error("文件较多，未完成完整安全检查；本目录暂不可清理");
        budget.count += 1;
        const file = pending.pop();
        const stat = await ensureReal(file);
        const relative = path.relative(directory, file);
        entries.push([relative, stat.isDirectory() ? "d" : "f", stat.size, stat.mtimeMs, stat.ctimeMs, stat.ino, stat.dev]);
        if (relative && DATA_NAME.test(path.basename(file))) {
          reason = "检测到数据、凭据或备份文件，本目录已保护";
        }
        if (stat.isDirectory()) {
          const names = await io.readdir(file);
          names.sort().reverse();
          for (const name of names) pending.push(path.join(file, name));
        } else {
          bytes += stat.size;
          fileCount += 1;
        }
      }
      return { bytes, fileCount, sizeComplete: true, fingerprint: hash(entries), reason };
    } catch (error) {
      return { bytes, fileCount, sizeComplete: false, fingerprint: "", reason: error.message.startsWith("目录") || error.message.startsWith("文件较多")
        ? error.message : "无法完整读取目录，已保护；请检查占用或访问权限" };
    }
  }

  async function scanInternal() {
    let location;
    try { location = await discover(); } catch (error) {
      return { available: false, reason: error.message.startsWith("ENOENT") ? "未找到完整项目目录，无法安全识别旧文件" : error.message,
        rootPath: "", currentVersion: String(app.getVersion()), items: [], totalBytes: 0, scannedAt: new Date(now()).toISOString(), warnings: [], context: "" };
    }
    const { rootPath, currentVersion, protectedPaths, userDataPaths } = location;
    const warnings = [];
    const launcher = await readLauncher(rootPath);
    let runningPaths = [];
    let processCheck = true;
    try {
      runningPaths = await listRunningExecutables();
      if (!Array.isArray(runningPaths) || runningPaths.some((file) => typeof file !== "string" || !path.isAbsolute(file))) throw new Error();
      for (const file of runningPaths) {
        protectedPaths.push(file);
        try { protectedPaths.push(await io.realpath(file)); } catch { /* Protect a disappearing process's original path as well. */ }
      }
    } catch { processCheck = false; warnings.push("无法核对其他正在运行的栖页，程序版本暂不可清理；测试资料仍可按检查结果选择。"); }
    if (!launcher.valid) warnings.push("固定启动入口配置缺失或无法确认，程序版本暂不可清理。");
    const items = [];
    const budget = { count: 0, deadline: now() + maxScanMs };
    for (const [kind, child] of [["release", "release"], ["artifacts", ".codex-artifacts"]]) {
      const container = path.join(rootPath, child);
      let children;
      try {
        await ensureReal(container, { directory: true });
        if (userDataPaths.some((file) => normalize(container) === normalize(file) || normalize(container).startsWith(`${normalize(file)}${path.sep}`))) {
          warnings.push(`${child} 位于受保护的用户数据目录内，已跳过。`);
          continue;
        }
        children = await io.readdir(container, { withFileTypes: true });
      } catch (error) {
        if (error.code !== "ENOENT") warnings.push(`${child} 无法安全读取，已跳过。`);
        continue;
      }
      children.sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of children) {
        if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
        const itemPath = path.join(container, entry.name);
        const item = { id: hash([kind, entry.name]), kind, name: entry.name, path: itemPath,
          version: kind === "release" && VERSION.test(entry.name) ? entry.name : kind === "artifacts" ? artifactVersion(entry.name) : "",
          bytes: 0, fileCount: 0, sizeComplete: false, protected: false, reason: "", fingerprint: "", validRelease: false };
        if (protectedPaths.some((file) => overlaps(itemPath, file))) item.reason = "当前程序、其他运行版本或用户数据所在目录，已保护";
        if ((kind === "release" && !VERSION.test(entry.name)) || (kind === "artifacts" && !isRecognizedArtifact(entry.name))) {
          item.reason ||= "无法确认用途的目录，保留并不提供清理";
        }
        // Never traverse a configured user-data directory, even just for a size.
        if (!userDataPaths.some((file) => overlaps(itemPath, file))) {
          const tree = await inspectTree(itemPath, budget);
          Object.assign(item, { bytes: tree.bytes, fileCount: tree.fileCount, sizeComplete: tree.sizeComplete, fingerprint: tree.fingerprint });
          item.reason ||= tree.reason;
          if (tree.reason) item.fingerprint = "";
        }
        if (kind === "release" && item.version && item.fingerprint) {
          try {
            const packageDirectory = path.join(itemPath, "win-unpacked");
            const executable = path.join(packageDirectory, `${PRODUCT}.exe`);
            const archive = path.join(packageDirectory, "resources", "app.asar");
            if (!(await ensureReal(executable)).isFile() || !(await ensureReal(archive)).isFile()) throw new Error();
            const packaged = await readReleasePackage(archive);
            item.validRelease = packaged.name === PACKAGE_NAME && packaged.productName === PRODUCT && packaged.version === item.version;
            if (!item.validRelease) throw new Error();
          } catch { item.reason ||= "程序产品或版本信息无法核对，本目录已保护"; }
        }
        if (kind === "release") {
          if (!processCheck) item.reason ||= "无法确认其他运行版本，请稍后刷新";
          if (!launcher.valid) item.reason ||= "无法确认固定启动入口，请修复入口后再试";
          if (item.version === launcher.version) item.reason ||= "固定启动入口使用的版本，已保留";
          if (item.version && compareVersions(item.version, currentVersion) >= 0) item.reason ||= "当前版本或更新版本，已保留";
        }
        items.push(item);
      }
    }
    const validReleases = items.filter((item) => item.kind === "release" && item.validRelease).map((item) => item.version);
    const previous = validReleases.filter((version) => compareVersions(version, currentVersion) < 0).sort(compareVersions).pop();
    const keepArtifactVersions = [...new Set([currentVersion, ...validReleases,
      ...items.filter((item) => item.kind === "artifacts" && item.version).map((item) => item.version)])]
      .filter((version) => compareVersions(version, currentVersion) <= 0).sort(compareVersions).slice(-2);
    for (const item of items) {
      if (item.kind === "release" && item.version === previous) item.reason ||= "保留一个最近的可回退版本";
      if (item.kind === "artifacts" && item.version && (keepArtifactVersions.includes(item.version) || compareVersions(item.version, currentVersion) >= 0)) {
        item.reason ||= "最近两个版本或更新版本的验证资料，已保留";
      }
      item.protected = Boolean(item.reason) || !item.fingerprint;
    }
    return { available: true, reason: "", rootPath, currentVersion, items,
      totalBytes: items.reduce((total, item) => total + item.bytes, 0), scannedAt: new Date(now()).toISOString(), warnings,
      launcherFingerprint: hash(launcher),
      context: hash([normalize(rootPath), currentVersion, launcher, processCheck, runningPaths.map(normalize).sort(), validReleases.sort(compareVersions), keepArtifactVersions, protectedPaths.map(normalize).sort()]) };
  }

  function pruneTokens() {
    for (const [token, data] of tokens) if (data.expiresAt <= now()) tokens.delete(token);
  }

  async function scan() {
    const result = await scanInternal();
    const { context: _context, launcherFingerprint: _launcherFingerprint, ...response } = result;
    return { ...response, items: result.items.map(publicItem) };
  }

  async function preview({ ids } = {}, owner) {
    if (cleaning) throw new Error("正在处理上一批旧文件，请稍候");
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 20 || new Set(ids).size !== ids.length
      || ids.some((id) => typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id))) {
      throw new Error("请选择 1 至 20 个可清理目录后重新预览");
    }
    const result = await scanInternal();
    if (!result.available) throw new Error(result.reason);
    const items = ids.map((id) => result.items.find((item) => item.id === id));
    if (items.some((item) => !item || item.protected)) throw new Error("所选目录已变化或受保护，请刷新后重新选择");
    pruneTokens();
    for (const [token, data] of tokens) if (data.owner === owner) tokens.delete(token);
    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = now() + tokenLifetimeMs;
    tokens.set(token, { owner, expiresAt, context: result.context, items });
    return { token, items: items.map(publicItem), totalBytes: items.reduce((total, item) => total + item.bytes, 0),
      totalFiles: items.reduce((total, item) => total + item.fileCount, 0), expiresAt: new Date(expiresAt).toISOString() };
  }

  async function cleanup({ token } = {}, owner) {
    if (cleaning) throw new Error("正在处理上一批旧文件，请稍候");
    pruneTokens();
    const previewData = typeof token === "string" ? tokens.get(token) : null;
    if (!previewData || previewData.owner !== owner) throw new Error("清理预览已失效，请刷新并重新预览");
    tokens.delete(token); // Single-use, including failures. Repeated clicks can never repeat a partial operation.
    cleaning = true;
    try {
      const current = await scanInternal();
      if (!current.available || current.context !== previewData.context || previewData.expiresAt <= now()) {
        throw new Error("目录或保护状态已变化，请刷新并重新预览");
      }
      for (const previous of previewData.items) {
        const item = current.items.find((candidate) => candidate.id === previous.id);
        if (!item || item.protected || item.fingerprint !== previous.fingerprint || normalize(item.path) !== normalize(previous.path)) {
          throw new Error("所选目录内容已变化，请刷新并重新预览");
        }
      }
      const deleted = [];
      const failed = [];
      for (const [index, item] of previewData.items.entries()) {
        try {
          // A previous recycle-bin move may be slow. Re-scan before every later
          // item so a newly running program or a new fallback version is safe.
          const fresh = index === 0 ? current : await scanInternal();
          const candidate = fresh.items.find((entry) => entry.id === item.id);
          if (!fresh.available || normalize(fresh.rootPath) !== normalize(current.rootPath)
            || fresh.currentVersion !== current.currentVersion || fresh.launcherFingerprint !== current.launcherFingerprint
            || !candidate || candidate.protected || candidate.fingerprint !== item.fingerprint
            || normalize(candidate.path) !== normalize(item.path)) throw new Error("changed");
          // The full scan may continue through many other directories after
          // visiting this candidate. Check its actual tree again immediately
          // before the move; a new credential file or junction must not ride
          // along on the earlier fingerprint.
          const lastTree = await inspectTree(item.path, { count: 0, deadline: now() + maxScanMs });
          if (lastTree.reason || lastTree.fingerprint !== item.fingerprint) throw new Error("changed");
          if (previewData.expiresAt <= now()) throw new Error("expired");
          await shell.trashItem(item.path);
          deleted.push({ id: item.id, name: item.name, path: item.path, bytes: item.bytes });
        } catch (error) {
          const changed = error.message === "changed" || error.message === "expired";
          failed.push({ id: item.id, name: item.name, path: item.path,
            error: changed ? "目录或保护状态已变化，本项未清理；请刷新重新预览" : "无法移入回收站，本项未清理；请检查文件占用、权限或回收站是否可用" });
          if (changed) {
            for (const pending of previewData.items.slice(index + 1)) {
              failed.push({ id: pending.id, name: pending.name, path: pending.path, error: "为保护变化后的文件，后续项目未清理；请刷新重新预览" });
            }
            break;
          }
        }
      }
      return { ok: failed.length === 0, deleted, failed, totalBytes: deleted.reduce((total, item) => total + item.bytes, 0),
        message: failed.length ? `已移入回收站 ${deleted.length} 项，${failed.length} 项未清理，请刷新查看。` : `已将 ${deleted.length} 项移入回收站，可在系统回收站还原。` };
    } finally { cleaning = false; }
  }

  return { scan, preview, cleanup };
}

function registerReleaseCleanupIpc({ ipcMain, getMainWindow, ...options }) {
  const service = createReleaseCleanupService(options);
  function requireMainFrame(event) {
    const window = getMainWindow();
    if (!window || window.isDestroyed() || event.sender !== window.webContents
      || !event.senderFrame || event.senderFrame !== event.sender.mainFrame) {
      throw new Error("只有栖页主界面可以管理旧文件");
    }
    return event.senderFrame;
  }
  ipcMain.handle("system:scan-old-files", async (event) => { requireMainFrame(event); return service.scan(); });
  ipcMain.handle("system:preview-old-files", async (event, input) => service.preview(input, requireMainFrame(event)));
  ipcMain.handle("system:cleanup-old-files", async (event, input) => service.cleanup(input, requireMainFrame(event)));
  return service;
}

module.exports = { createReleaseCleanupService, registerReleaseCleanupIpc, compareVersions, isRecognizedArtifact, listRunningQiyeExecutables };
