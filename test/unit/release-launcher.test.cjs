const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");
const { packageDirectory } = require("../../scripts/package-directory.cjs");
const { validateVersion, validateRelease, updateReleaseLauncher, MANIFEST_NAME, SCRIPT_NAME, SHORTCUT_NAME } = require("../../scripts/update-release-launcher.cjs");

function fixture(t, { packageExists = true } = {}) {
  const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-release-launcher-"));
  t.after(() => fs.rmSync(projectRoot, { recursive: true, force: true }));
  const version = "0.5.41";
  const sourcePackage = { name: "site-nest-desktop", productName: "栖页", version };
  fs.writeFileSync(path.join(projectRoot, "package.json"), JSON.stringify(sourcePackage));
  const packageRoot = path.join(projectRoot, "release", version, "win-unpacked");
  if (packageExists) {
    fs.mkdirSync(path.join(packageRoot, "resources"), { recursive: true });
    fs.writeFileSync(path.join(packageRoot, "栖页.exe"), "MZ isolated fake executable");
    fs.writeFileSync(path.join(packageRoot, "resources", "app.asar"), "isolated archive");
    fs.writeFileSync(path.join(packageRoot, "resources", "app-icon.ico"), "isolated icon");
  }
  return { projectRoot, version, sourcePackage, packageRoot, releaseRoot: path.join(projectRoot, "release"), platform: "win32",
    readVersion: () => ({ productVersion: version, fileVersion: `${version}.0` }), readPackage: () => sourcePackage,
    createShortcut: ({ outputPath, scriptPath, iconPath }) => fs.writeFileSync(outputPath, JSON.stringify({ scriptPath, iconPath })) };
}

test("directory package uses its explicit version output and publishes entry only after successful build", (t) => {
  const f = fixture(t, { packageExists: false });
  const actions = [];
  const result = packageDirectory({ projectRoot: f.projectRoot,
    run: (command, args, options) => { actions.push("build"); assert.equal(command, process.execPath);
      assert.ok(args.includes(`--config.directories.output=${path.join(f.releaseRoot, f.version)}`));
      assert.ok(args.includes("--dir")); assert.equal(options.cwd, f.projectRoot); return { status: 0 }; },
    update: (options) => { actions.push("update"); assert.deepEqual(options, { projectRoot: f.projectRoot, version: f.version }); return "published"; } });
  assert.equal(result, "published");
  assert.deepEqual(actions, ["build", "update"]);
});

test("failed or interrupted build never changes the stable entry", (t) => {
  const f = fixture(t, { packageExists: false });
  let updates = 0;
  for (const result of [{ status: 1 }, { status: null, signal: "SIGTERM" }, { error: new Error("could not start") }]) {
    assert.throws(() => packageDirectory({ projectRoot: f.projectRoot, run: () => result, update: () => { updates += 1; } }));
  }
  assert.equal(updates, 0);
});

test("same-version rebuild is refused before builder and preserves published package and entry bytes", (t) => {
  const f = fixture(t);
  const result = updateReleaseLauncher(f);
  const files = [result.manifestPath, result.shortcutPath, result.scriptPath, result.executablePath, result.archivePath, result.iconPath];
  const before = files.map((file) => fs.readFileSync(file));
  let builds = 0;
  let updates = 0;
  assert.throws(() => packageDirectory({ projectRoot: f.projectRoot,
    run: () => { builds += 1; return { status: 1 }; }, update: () => { updates += 1; } }), /版本目录已存在且非空/);
  assert.equal(builds, 0);
  assert.equal(updates, 0);
  files.forEach((file, index) => assert.deepEqual(fs.readFileSync(file), before[index]));
});

test("failed build of a new version leaves previous version and manifest bytes intact", (t) => {
  const f = fixture(t);
  const previous = updateReleaseLauncher(f);
  const files = [previous.manifestPath, previous.shortcutPath, previous.executablePath, previous.archivePath];
  const before = files.map((file) => fs.readFileSync(file));
  fs.writeFileSync(path.join(f.projectRoot, "package.json"), JSON.stringify({ ...f.sourcePackage, version: "0.5.42" }));
  let builds = 0;
  assert.throws(() => packageDirectory({ projectRoot: f.projectRoot,
    run: () => { builds += 1; fs.mkdirSync(path.join(f.releaseRoot, "0.5.42"));
      fs.writeFileSync(path.join(f.releaseRoot, "0.5.42", "partial.tmp"), "failed new build"); return { status: 1 }; },
    update: () => assert.fail("failed build cannot update launcher") }), /目录版打包失败/);
  assert.equal(builds, 1);
  files.forEach((file, index) => assert.deepEqual(fs.readFileSync(file), before[index]));
});

test("release or version junction is rejected before the builder can write outside the project", (t) => {
  for (const versionJunction of [false, true]) {
    const f = fixture(t, { packageExists: false });
    const external = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-build-external-"));
    t.after(() => fs.rmSync(external, { recursive: true, force: true }));
    const marker = path.join(external, "preserve.txt");
    fs.writeFileSync(marker, "external data");
    if (versionJunction) fs.mkdirSync(f.releaseRoot);
    const link = versionJunction ? path.join(f.releaseRoot, f.version) : f.releaseRoot;
    fs.symlinkSync(external, link, process.platform === "win32" ? "junction" : "dir");
    let builds = 0;
    assert.throws(() => packageDirectory({ projectRoot: f.projectRoot,
      run: () => { builds += 1; return { status: 0 }; }, update: () => assert.fail("junction cannot publish") }), /重解析点/);
    assert.equal(builds, 0);
    assert.equal(fs.readFileSync(marker, "utf8"), "external data");
    assert.deepEqual(fs.readdirSync(external), ["preserve.txt"]);
  }
});

test("release validation rejects mismatched source, PE or archive version and invalid paths", (t) => {
  const f = fixture(t);
  assert.equal(validateRelease(f).executablePath, path.join(f.packageRoot, "栖页.exe"));
  assert.equal(validateRelease({ ...f, readVersion: () => ({ productVersion: `${f.version}.0`, fileVersion: f.version }) }).version, f.version);
  assert.throws(() => validateRelease({ ...f, version: "0.5.40" }), /package.json/);
  assert.throws(() => validateRelease({ ...f, readVersion: () => ({ productVersion: "0.5.40", fileVersion: "0.5.40.0" }) }), /EXE 版本/);
  assert.throws(() => validateRelease({ ...f, readPackage: () => ({ ...f.sourcePackage, version: "0.5.40" }) }), /app.asar/);
  for (const version of [undefined, "", "../0.5.41", "0.5.41/../../", "0.5.41-beta"]) assert.throws(() => validateVersion(version));
  fs.writeFileSync(path.join(f.packageRoot, "栖页.exe"), "not an exe");
  assert.throws(() => validateRelease(f), /Windows EXE/);
});

test("launcher explicitly targets verified version, preserves older packages and never selects a higher folder", (t) => {
  const f = fixture(t);
  const older = path.join(f.releaseRoot, "0.5.40");
  const newer = path.join(f.releaseRoot, "99.0.0");
  fs.mkdirSync(older); fs.mkdirSync(newer);
  fs.writeFileSync(path.join(older, "preserve.txt"), "old package");
  fs.writeFileSync(path.join(newer, "preserve.txt"), "unverified package");
  const result = updateReleaseLauncher(f);
  const manifest = JSON.parse(fs.readFileSync(result.manifestPath, "utf8"));
  assert.equal(manifest.version, f.version);
  assert.equal(manifest.executable, path.join(f.version, "win-unpacked", "栖页.exe"));
  assert.equal(path.basename(result.shortcutPath), SHORTCUT_NAME);
  assert.equal(fs.readFileSync(result.scriptPath, "utf8").charCodeAt(0), 0xFEFF);
  assert.equal(fs.readFileSync(path.join(older, "preserve.txt"), "utf8"), "old package");
  assert.equal(fs.readFileSync(path.join(newer, "preserve.txt"), "utf8"), "unverified package");
  assert.deepEqual(JSON.parse(fs.readFileSync(result.shortcutPath)), { scriptPath: result.scriptPath, iconPath: result.iconPath });
  assert.equal(fs.readdirSync(f.releaseRoot).some((name) => name.startsWith(".launcher-")), false);
});

test("validation or shortcut creation failure preserves previous manifest and launcher", (t) => {
  const f = fixture(t);
  const before = [[MANIFEST_NAME, "previous manifest"], [SCRIPT_NAME, "previous launcher"], [SHORTCUT_NAME, "previous shortcut"]];
  for (const [name, contents] of before) fs.writeFileSync(path.join(f.releaseRoot, name), contents);
  assert.throws(() => updateReleaseLauncher({ ...f, createShortcut: () => { throw new Error("shortcut writer failed"); } }), /shortcut writer/);
  for (const [name, contents] of before) assert.equal(fs.readFileSync(path.join(f.releaseRoot, name), "utf8"), contents);
  assert.throws(() => updateReleaseLauncher({ ...f, readPackage: () => ({ ...f.sourcePackage, version: "0.5.40" }) }), /app.asar/);
  for (const [name, contents] of before) assert.equal(fs.readFileSync(path.join(f.releaseRoot, name), "utf8"), contents);
  assert.equal(fs.readdirSync(f.releaseRoot).some((name) => name.startsWith(".launcher-")), false);
});

test("release directory junction cannot redirect launcher updates outside the project", (t) => {
  const f = fixture(t);
  const external = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-release-external-"));
  t.after(() => fs.rmSync(external, { recursive: true, force: true }));
  fs.renameSync(f.releaseRoot, path.join(external, "release"));
  fs.symlinkSync(path.join(external, "release"), f.releaseRoot, process.platform === "win32" ? "junction" : "dir");
  assert.throws(() => updateReleaseLauncher(f), /release 目录不能/);
  assert.equal(fs.existsSync(path.join(external, "release", MANIFEST_NAME)), false);
});

test("Windows launcher pure conflict check warns on old app or own dev process, not unrelated Electron", { skip: process.platform !== "win32" }, (t) => {
  const f = fixture(t);
  const templatePath = updateReleaseLauncher(f).scriptPath;
  const shortcutScript = path.resolve(__dirname, "../../scripts/write-release-shortcut.ps1");
  const probe = path.join(f.projectRoot, "pure-launcher-probe.ps1");
  // Import only the pure function AST. Never execute the launcher's process query, UI or Start-Process body.
  const script = `$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$tokens = $null; $errors = $null
$ast = [Management.Automation.Language.Parser]::ParseFile($env:QIYE_TEMPLATE_PATH, [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw ($errors | Out-String) }
$processQuery = $ast.Find({ param($node) $node -is [Management.Automation.Language.CommandAst] -and $node.GetCommandName() -eq 'Get-CimInstance' }, $true)
if ($processQuery.Extent.Text -notmatch 'SessionId = \\$sessionId AND') { throw 'process query must be limited to this Windows session' }
$sessionDeclaration = $ast.Extent.Text
if ($sessionDeclaration -notmatch '\\[Diagnostics.Process\\]::GetCurrentProcess\\(\\).SessionId') { throw 'session id must come from this launcher process' }
$function = $ast.Find({ param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Find-QiyeLaunchConflict' }, $true)
. ([scriptblock]::Create($function.Extent.Text))
$targetFunction = $ast.Find({ param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Get-QiyeLaunchTarget' }, $true)
. ([scriptblock]::Create($targetFunction.Extent.Text))
$script:fakeVersion = '0.5.41'
function Get-Item { param([string]$LiteralPath) return @{ VersionInfo = @{ ProductVersion = $script:fakeVersion; FileVersion = ($script:fakeVersion + '.0') } } }
$resolved = Get-QiyeLaunchTarget $env:QIYE_FAKE_RELEASE
$expectedExecutable = [IO.Path]::GetFullPath((Join-Path $env:QIYE_FAKE_RELEASE '0.5.41\\win-unpacked\\栖页.exe'))
if ($resolved.version -ne '0.5.41' -or $resolved.executable -ne $expectedExecutable) { throw ('exact manifest target was not restored: ' + ($resolved | ConvertTo-Json -Compress) + ' expected=' + $expectedExecutable) }
$script:fakeVersion = '0.5.40'
$rejected = $false
try { Get-QiyeLaunchTarget $env:QIYE_FAKE_RELEASE } catch { $rejected = $true }
if (-not $rejected) { throw 'wrong PE version must reject launch' }
$script:fakeVersion = '0.5.41'
$manifestPath = Join-Path $env:QIYE_FAKE_RELEASE '.qiye-launcher.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
$manifest.executable = '..\\outside\\栖页.exe'
$manifest | ConvertTo-Json | Set-Content -LiteralPath $manifestPath -Encoding UTF8
$rejected = $false
try { Get-QiyeLaunchTarget $env:QIYE_FAKE_RELEASE } catch { $rejected = $true }
if (-not $rejected) { throw 'manifest traversal must reject launch' }
$target = 'N:\\Project\\release\\0.5.41\\win-unpacked\\栖页.exe'
$root = 'N:\\Project'
if (Find-QiyeLaunchConflict @() $target $root) { throw 'empty process list must allow launch' }
if (Find-QiyeLaunchConflict @(@{Name='栖页.exe';ExecutablePath=$target}) $target $root) { throw 'same executable must allow focus' }
if (-not (Find-QiyeLaunchConflict @(@{Name='栖页.exe';ExecutablePath='N:\\Project\\release\\0.5.40\\栖页.exe'}) $target $root)) { throw 'old executable must warn' }
if (-not (Find-QiyeLaunchConflict @(@{Name='栖页.exe';ExecutablePath=$null}) $target $root)) { throw 'unknown executable must warn' }
if (Find-QiyeLaunchConflict @(@{Name='electron.exe';ExecutablePath='C:\\Unrelated\\electron.exe'}) $target $root) { throw 'unrelated electron must be ignored' }
if (-not (Find-QiyeLaunchConflict @(@{Name='electron.exe';ExecutablePath='N:\\Project\\node_modules\\electron\\dist\\electron.exe'}) $target $root)) { throw 'own dev process must warn' }
[void][Management.Automation.Language.Parser]::ParseFile($env:QIYE_SHORTCUT_SCRIPT, [ref]$tokens, [ref]$errors)
if ($errors.Count) { throw ($errors | Out-String) }
Write-Output 'pure launcher checks passed'
`;
  fs.writeFileSync(probe, `\uFEFF${script}`, "utf8");
  const result = spawnSync(path.join(process.env.SystemRoot, "System32/WindowsPowerShell/v1.0/powershell.exe"),
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", probe], { encoding: "utf8", windowsHide: true,
      env: { ...process.env, QIYE_TEMPLATE_PATH: templatePath, QIYE_SHORTCUT_SCRIPT: shortcutScript, QIYE_FAKE_RELEASE: f.releaseRoot } });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  assert.match(result.stdout, /pure launcher checks passed/);
});
