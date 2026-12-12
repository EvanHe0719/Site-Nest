const fs = require("node:fs/promises");
const path = require("node:path");
const { releaseDesktopClient } = require("../electron/google-oauth-release.cjs");

async function prepareGoogleOAuth(context = {}) {
  const root = context.packager?.projectDir || path.resolve(__dirname, "..");
  const source = process.env.QIYE_GOOGLE_RELEASE_CONFIG || path.join(root, "build-config", "google-oauth-client.json");
  let value;
  try {
    const stat = await fs.stat(source);
    if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error("Invalid size");
    value = JSON.parse(await fs.readFile(source, "utf8"));
  } catch {
    throw new Error("缺少有效的发布用 Google Desktop OAuth 配置。请设置 QIYE_GOOGLE_RELEASE_CONFIG；不能生成需要最终用户导入配置的发行包。");
  }
  const output = path.join(root, ".release-resources", "google-oauth-client.json");
  const client = releaseDesktopClient(value);
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, `${JSON.stringify(client, null, 2)}\n`, { mode: 0o600 });
}

module.exports = prepareGoogleOAuth;
