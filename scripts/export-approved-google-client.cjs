// Explicit publisher operation: never invoked by the build automatically.
// Reads only the approved desktop registration and its encrypted client secret,
// never google-oauth-token.json or other user data.
const { app, safeStorage } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { releaseDesktopClient } = require("../electron/google-oauth-release.cjs");
const args = process.argv.slice(2);
if (args[0] !== "--approved-desktop-registration" || !path.isAbsolute(args[1] || "")) {
  console.error("Explicit approval and an absolute desktop registration path are required.");
  app.exit(1);
} else {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "qiye-publisher-export-"));
  // Windows OSCrypt also needs this profile's DPAPI-wrapped encryption key.
  // Copy only that encryption metadata to the disposable profile, not the
  // profile, cookies, account tokens or any other Local State fields.
  try {
    const localState = JSON.parse(fs.readFileSync(path.join(path.dirname(args[1]), "Local State"), "utf8"));
    if (localState.os_crypt?.encrypted_key) {
      fs.writeFileSync(path.join(temporary, "Local State"), JSON.stringify({os_crypt:{encrypted_key:localState.os_crypt.encrypted_key}}), {mode:0o600});
    }
  } catch { /* A direct platform-backed secret may not need a Local State key. */ }
  app.setPath("userData", temporary);
  let stage = "read-registration";
  app.whenReady().then(() => {
    const source = args[1];
    const value = JSON.parse(fs.readFileSync(source, "utf8"));
    if (!value.installed?.client_secret) {
      if (value.installed?.client_secret_reference !== "google-oauth-client.secure.json") throw new Error("Invalid reference");
      if (!safeStorage.isEncryptionAvailable()) throw new Error("Secure storage unavailable");
      stage = "read-client-secret-wrapper";
      const wrapper = JSON.parse(fs.readFileSync(path.join(path.dirname(source), "google-oauth-client.secure.json"), "utf8"));
      if (wrapper.format !== "electron-safe-storage" || typeof wrapper.ciphertext !== "string") throw new Error("Invalid wrapper");
      stage = "decrypt-client-secret";
      const plaintext = safeStorage.decryptString(Buffer.from(wrapper.ciphertext, "base64"));
      stage = "decode-client-secret";
      // Older registrations stored the secret string directly; newer imports
      // use a JSON wrapper. Both contain only the desktop registration secret.
      value.installed.client_secret = plaintext.trim().startsWith("{")
        ? JSON.parse(plaintext).clientSecret : plaintext;
    }
    stage = "validate-desktop-registration";
    const client = releaseDesktopClient(value);
    const output = path.resolve(__dirname, "../build-config/google-oauth-client.json");
    stage = "write-approved-registration";
    fs.mkdirSync(path.dirname(output), {recursive:true});
    fs.writeFileSync(output, `${JSON.stringify(client, null, 2)}\n`, {flag:"wx",mode:0o600});
    console.log("Approved desktop registration exported; no account tokens read or included.");
    app.quit();
  }).catch(() => {
    console.error(`Desktop registration export failed at ${stage}; no credential contents logged.`);
    app.exit(1);
  });
  app.on("quit", () => { try { fs.rmSync(temporary, {recursive:true,force:true}); } catch {} });
}
