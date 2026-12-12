const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { updateReleaseLauncher, validateVersion } = require("./update-release-launcher.cjs");

function preflightOutput(projectRoot, version) {
  const realProjectRoot = fs.realpathSync(projectRoot);
  const components = ["release", validateVersion(version)];
  for (let index = 0; index < components.length; index += 1) {
    const parts = components.slice(0, index + 1);
    const candidate = path.join(projectRoot, ...parts);
    const stat = fs.lstatSync(candidate, { throwIfNoEntry: false });
    if (!stat) continue;
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error(`发布输出目录不能是重解析点或文件：${candidate}`);
    }
    const actual = fs.realpathSync(candidate);
    const expected = path.join(realProjectRoot, ...parts);
    const samePath = process.platform === "win32" ? actual.toLowerCase() === expected.toLowerCase() : actual === expected;
    if (!samePath) throw new Error(`发布输出目录真实路径不匹配：${candidate}`);
  }
  const output = path.join(projectRoot, ...components);
  if (fs.existsSync(output) && fs.readdirSync(output).length > 0) {
    throw new Error(`版本目录已存在且非空，不覆盖已生成的发布包：${output}。请递增版本，或先将该目录另行留档后重新打包。`);
  }
  return output;
}

function packageDirectory({ projectRoot = path.resolve(__dirname, ".."), run = spawnSync, update = updateReleaseLauncher } = {}) {
  projectRoot = path.resolve(projectRoot);
  const manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"));
  const version = validateVersion(manifest.version);
  // Never let the builder clean an existing package, or write through an output junction.
  const output = preflightOutput(projectRoot, version);
  const builder = require.resolve("electron-builder/cli.js");
  const result = run(process.execPath, [builder, "--win", "--x64", "--dir", "--publish", "never",
    `--config.directories.output=${output}`], { cwd: projectRoot, stdio: "inherit", windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`目录版打包失败（退出码 ${result.status ?? result.signal ?? "unknown"}），固定入口未更新`);
  return update({ projectRoot, version });
}

if (require.main === module) {
  try {
    const result = packageDirectory();
    console.log(`目录版与固定入口已更新：${result.shortcutPath}`);
    console.log(`目标版本 ${result.version}：${result.executablePath}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { packageDirectory, preflightOutput };
