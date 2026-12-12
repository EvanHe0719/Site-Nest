const { validateInstalledClientConfig } = require("./google-drive-sync.cjs");

// Public desktop-client registration only. Never copy a source JSON verbatim:
// token/account/private-key fields must not travel with the application.
function releaseDesktopClient(value) {
  if (value?.web || value?.type === "service_account") throw new Error("只能发布桌面应用客户端，不能发布 Web 或服务账号凭据");
  const config = validateInstalledClientConfig(value);
  if (!/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(config.clientId) || !config.clientSecret) {
    throw new Error("发布配置需要完整的 Google Desktop OAuth 客户端");
  }
  if (!["https://accounts.google.com/o/oauth2/auth", "https://accounts.google.com/o/oauth2/v2/auth"].includes(config.authUri) ||
      config.tokenUri !== "https://oauth2.googleapis.com/token") {
    throw new Error("发布配置只允许 Google 官方 OAuth 地址");
  }
  return { installed: {
    client_id: config.clientId,
    client_secret: config.clientSecret,
    ...(config.projectId ? { project_id: config.projectId } : {}),
    auth_uri: config.authUri,
    token_uri: config.tokenUri,
    redirect_uris: ["http://localhost"],
  } };
}

module.exports = { releaseDesktopClient };
