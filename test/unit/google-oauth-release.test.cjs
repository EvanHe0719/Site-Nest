const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { releaseDesktopClient } = require("../../electron/google-oauth-release.cjs");
const prepare = require("../../scripts/prepare-google-oauth.cjs");
const { GoogleDriveSyncService } = require("../../electron/google-drive-sync.cjs");

const desktop = () => ({ installed: {client_id:"synthetic.apps.googleusercontent.com",client_secret:"synthetic-desktop-registration",
  auth_uri:"https://accounts.google.com/o/oauth2/v2/auth",token_uri:"https://oauth2.googleapis.com/token"} });
const storage = {isEncryptionAvailable:()=>true,encryptString:text=>Buffer.from(text),decryptString:bytes=>bytes.toString()};
async function directory(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-google-release-"));
  t.after(() => fs.rm(root, {recursive:true,force:true}));
  return root;
}

test("release whitelist excludes account data, tokens, private keys and arbitrary redirect URIs", () => {
  const value = desktop();
  value.refresh_token = "NEVER-SHIP";
  value.installed.access_token = "NEVER-SHIP";
  value.installed.private_key = "NEVER-SHIP";
  value.installed.email = "NEVER-SHIP";
  value.installed.redirect_uris = ["https://attacker.invalid"];
  const result = releaseDesktopClient(value);
  assert.doesNotMatch(JSON.stringify(result), /NEVER-SHIP|attacker/);
  assert.deepEqual(result.installed.redirect_uris, ["http://localhost"]);
});

test("release rejects Web clients, missing secrets and foreign OAuth endpoints", () => {
  const foreignAuth = desktop();
  foreignAuth.installed.auth_uri = "https://example.invalid/auth";
  const foreignToken = desktop();
  foreignToken.installed.token_uri = "https://example.invalid/token";
  for (const value of [{web:{}},{...desktop(),web:{}},foreignAuth,foreignToken]) {
    assert.throws(() => releaseDesktopClient(value));
  }
  const missing = desktop(); delete missing.installed.client_secret;
  assert.throws(() => releaseDesktopClient(missing));
});

test("a fresh machine uses read-only bundled client without importing or carrying a login", async t => {
  const root = await directory(t), bundled = path.join(root,"bundled.json"), local = path.join(root,"user","client.json");
  await fs.writeFile(bundled, JSON.stringify(desktop()));
  const before = await fs.readFile(bundled);
  const service = new GoogleDriveSyncService({configPath:local,bundledConfigPath:bundled,
    tokenPath:path.join(root,"user","token.json"),redactConfigAfterImport:true,safeStorage:storage});
  const state = await service.status();
  assert.equal(state.configured, true);
  assert.equal(state.signedIn, false);
  assert.equal(state.clientId, desktop().installed.client_id);
  assert.deepEqual(await fs.readFile(bundled), before);
  await assert.rejects(fs.access(local), {code:"ENOENT"});
});

test("explicit local client wins; invalid local configuration cannot silently switch cloud identity", async t => {
  const root = await directory(t), local = path.join(root,"local.json"), bundled = path.join(root,"bundled.json");
  await fs.writeFile(bundled, JSON.stringify(desktop()));
  const custom = desktop(); custom.installed.client_id = "custom.apps.googleusercontent.com";
  await fs.writeFile(local, JSON.stringify(custom));
  const service = () => new GoogleDriveSyncService({configPath:local,bundledConfigPath:bundled,safeStorage:storage});
  assert.equal((await service().status()).clientId, custom.installed.client_id);
  await fs.writeFile(local, "invalid-json");
  assert.equal((await service().status()).configured, false);
});

test("invalid bundled config is not cached as valid after its first failure", async t => {
  const root = await directory(t), bundled = path.join(root,"bundled.json");
  const value = desktop(); value.installed.token_uri = "https://example.invalid/token";
  await fs.writeFile(bundled, JSON.stringify(value));
  const service = new GoogleDriveSyncService({configPath:path.join(root,"missing.json"),bundledConfigPath:bundled,safeStorage:storage});
  assert.equal((await service.status()).configured, false);
  assert.equal((await service.status()).configured, false);
});

test("packaging fails closed without publisher config and stages only a sanitized registration", async t => {
  const root = await directory(t);
  const previous = process.env.QIYE_GOOGLE_RELEASE_CONFIG;
  delete process.env.QIYE_GOOGLE_RELEASE_CONFIG;
  t.after(() => {if(previous === undefined) delete process.env.QIYE_GOOGLE_RELEASE_CONFIG; else process.env.QIYE_GOOGLE_RELEASE_CONFIG=previous;});
  await assert.rejects(prepare({packager:{projectDir:root}}), /发布用/);
  await fs.mkdir(path.join(root,"build-config"));
  const value = desktop(); value.refresh_token = "NEVER-SHIP";
  await fs.writeFile(path.join(root,"build-config","google-oauth-client.json"),JSON.stringify(value));
  await prepare({packager:{projectDir:root}});
  const result = await fs.readFile(path.join(root,".release-resources","google-oauth-client.json"),"utf8");
  assert.doesNotMatch(result,/NEVER-SHIP/);
  assert.deepEqual(JSON.parse(result),releaseDesktopClient(value));
});
