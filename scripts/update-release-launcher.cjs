const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const PRODUCT_NAME = "栖页";
const MANIFEST_NAME = ".qiye-launcher.json";
const SCRIPT_NAME = "启动栖页.ps1";
const SHORTCUT_NAME = "启动栖页.lnk";

function validateVersion(value) {
  if (typeof value !== "string" || !/^\d+\.\d+\.\d+$/.test(value)) {
    throw new Error("目录发布必须指定 package.json 中的三段数字版本");
  }
  return value;
}

function powerShellPath() {
  return path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
}

function readExecutableVersion(executablePath) {
  const result = spawnSync(powerShellPath(), ["-NoProfile", "-NonInteractive", "-Command",
    "$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; "
      + "$v = (Get-Item -LiteralPath $env:QIYE_RELEASE_EXECUTABLE).VersionInfo; "
      + "@{productVersion=$v.ProductVersion;fileVersion=$v.FileVersion} | ConvertTo-Json -Compress"],
  { encoding: "utf8", windowsHide: true, env: { ...process.env, QIYE_RELEASE_EXECUTABLE: executablePath } });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`无法读取打包 EXE 的版本：${result.stderr.trim()}`);
  return JSON.parse(result.stdout.replace(/^\uFEFF/, "").trim());
}

function readArchivePackage(archivePath) {
  return JSON.parse(require("@electron/asar").extractFile(archivePath, "package.json").toString("utf8"));
}

function isWithin(directory, file) {
  const relative = path.relative(directory, file);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function requireRegularFile(file, realReleaseRoot) {
  if (!fs.statSync(file).isFile() || !isWithin(realReleaseRoot, fs.realpathSync(file))) {
    throw new Error(`发布文件不在项目 release 目录内：${file}`);
  }
}

function validateRelease({ projectRoot, version, readVersion = readExecutableVersion, readPackage = readArchivePackage }) {
  version = validateVersion(version);
  projectRoot = path.resolve(projectRoot);
  const sourcePackage = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"));
  if (sourcePackage.version !== version || sourcePackage.productName !== PRODUCT_NAME) throw new Error("请求的发布版本与项目 package.json 不一致");
  const releaseRoot = path.join(projectRoot, "release");
  const realReleaseRoot = fs.realpathSync(releaseRoot);
  if (!isWithin(fs.realpathSync(projectRoot), realReleaseRoot)) throw new Error("release 目录不能指向项目外部");
  const packageRoot = path.join(releaseRoot, version, "win-unpacked");
  const executablePath = path.join(packageRoot, `${PRODUCT_NAME}.exe`);
  const archivePath = path.join(packageRoot, "resources", "app.asar");
  const iconPath = path.join(packageRoot, "resources", "app-icon.ico");
  for (const file of [executablePath, archivePath, iconPath]) requireRegularFile(file, realReleaseRoot);
  const fd = fs.openSync(executablePath, "r");
  try {
    const header = Buffer.alloc(2);
    if (fs.readSync(fd, header, 0, 2, 0) !== 2 || header.toString("ascii") !== "MZ") throw new Error("发布目标不是 Windows EXE");
  } finally { fs.closeSync(fd); }
  const metadata = readVersion(executablePath);
  const peVersions = [version, `${version}.0`];
  if (!peVersions.includes(metadata.productVersion) || !peVersions.includes(metadata.fileVersion)) {
    throw new Error(`EXE 版本不匹配，预期 ${version}，实际 ${metadata.productVersion || "未知"}`);
  }
  const packaged = readPackage(archivePath);
  if (packaged.version !== version || packaged.productName !== PRODUCT_NAME || packaged.name !== sourcePackage.name) {
    throw new Error("app.asar 内的产品或版本不匹配，固定入口未更新");
  }
  return { projectRoot, releaseRoot, version, executablePath, iconPath, archivePath };
}

function writeShortcut({ outputPath, scriptPath, iconPath, releaseRoot }) {
  const result = spawnSync(powerShellPath(), ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File",
    path.join(__dirname, "write-release-shortcut.ps1"), "-OutputPath", outputPath, "-PowerShellPath", powerShellPath(),
    "-ScriptPath", scriptPath, "-IconPath", iconPath, "-WorkingDirectory", releaseRoot],
  { encoding: "utf8", windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`固定入口创建失败：${result.stderr.trim()}`);
  if (!fs.statSync(outputPath).isFile()) throw new Error("固定入口创建后不存在");
}

function updateReleaseLauncher({ projectRoot = path.resolve(__dirname, ".."), version, platform = process.platform,
  readVersion = readExecutableVersion, readPackage = readArchivePackage, createShortcut = writeShortcut } = {}) {
  if (platform !== "win32") throw new Error("固定 Windows 启动入口只能在 Windows 上生成");
  // No directory scanning: the exact source version and exact EXE/archive must agree first.
  const release = validateRelease({ projectRoot, version, readVersion, readPackage });
  const scriptPath = path.join(release.releaseRoot, SCRIPT_NAME);
  const shortcutPath = path.join(release.releaseRoot, SHORTCUT_NAME);
  const manifestPath = path.join(release.releaseRoot, MANIFEST_NAME);
  const nonce = `${process.pid}-${crypto.randomBytes(6).toString("hex")}`;
  const temporaryScript = path.join(release.releaseRoot, `.launcher-${nonce}.ps1`);
  const temporaryShortcut = path.join(release.releaseRoot, `.launcher-${nonce}.lnk`);
  const temporaryManifest = path.join(release.releaseRoot, `.launcher-${nonce}.json`);
  try {
    const template = fs.readFileSync(path.join(__dirname, "templates", "start-qiye.ps1"), "utf8").replace(/^\uFEFF/, "");
    // Windows PowerShell 5.1 needs the BOM to preserve the Chinese product name and messages.
    fs.writeFileSync(temporaryScript, `\uFEFF${template}`, "utf8");
    fs.writeFileSync(temporaryManifest, JSON.stringify({ schema: 1, productName: PRODUCT_NAME, version: release.version,
      executable: path.relative(release.releaseRoot, release.executablePath), updatedAt: new Date().toISOString() }, null, 2), "utf8");
    createShortcut({ outputPath: temporaryShortcut, scriptPath, iconPath: release.iconPath, releaseRoot: release.releaseRoot });
    fs.renameSync(temporaryScript, scriptPath);
    fs.renameSync(temporaryShortcut, shortcutPath);
    // Commit the chosen target last; any earlier failure leaves the previous manifest target intact.
    fs.renameSync(temporaryManifest, manifestPath);
  } finally {
    for (const temporary of [temporaryScript, temporaryShortcut, temporaryManifest]) {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }
  return { ...release, scriptPath, shortcutPath, manifestPath };
}

if (require.main === module) {
  try {
    const version = process.argv[2];
    const result = updateReleaseLauncher({ version });
    console.log(`固定入口已指向 ${result.version}：${result.shortcutPath}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { validateVersion, validateRelease, updateReleaseLauncher, readExecutableVersion, readArchivePackage, MANIFEST_NAME, SCRIPT_NAME, SHORTCUT_NAME };
