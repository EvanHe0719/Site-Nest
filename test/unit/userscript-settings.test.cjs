const test = require("node:test");
const assert = require("node:assert/strict");
const { parseBlockedHosts, selectedWorkspaces, scopeChanges, unwrap } = require("../../renderer/userscript-settings.js");

const settings = { workspaceIds: [], blockedHosts: ["example.com"], workspaces: [{ id: "personal", name: "个人" }, { id: "work", name: "工作" }, { id: "research", name: "研究" }] };

test("empty stored workspace scope means all spaces and has no false change on opening", () => {
  assert.deepEqual(selectedWorkspaces(settings), ["personal", "work", "research"]);
  assert.deepEqual(scopeChanges(settings, { workspaceIds: ["research", "personal", "work"], blockedHosts: ["example.com"] }), []);
  assert.deepEqual(scopeChanges(settings, { workspaceIds: ["work"], blockedHosts: ["example.com"] }), ["空间：个人、工作、研究 → 工作"]);
});

test("domain input normalizes exact hosts without silently broadening to child domains", () => {
  assert.deepEqual(parseBlockedHosts("Example.COM\nsub.example.com\nEXAMPLE.COM.\nlocalhost,127.0.0.1"), ["example.com", "sub.example.com", "localhost", "127.0.0.1"]);
  assert.deepEqual(parseBlockedHosts("例子.测试"), ["xn--fsqu00a.xn--0zwm56d"]);
  assert.deepEqual(parseBlockedHosts("::1\n[::1]\n2001:db8::1"), ["[::1]", "[2001:db8::1]"]);
  assert.deepEqual(parseBlockedHosts(""), []);
});

test("domain input rejects URLs, ports, wildcards and malformed entries", () => {
  for (const value of ["https://example.com", "example.com:8080", "[::1]:8080", "*.example.com", "example.com/path", "x@example.com", "exa mple.com", "example..com", "example.com?token=private", "-example.com", "example-.com", "a%62.example"]) {
    assert.throws(() => parseBlockedHosts(value), /精确域名|检查域名/, value);
  }
  assert.throws(() => parseBlockedHosts(Array.from({ length: 101 }, (_, i) => `host${i}.example`).join("\n")), /100/);
});

test("review identifies removals that allow a domain again and new exclusions separately", () => {
  assert.deepEqual(scopeChanges(settings, { workspaceIds: ["personal", "work", "research"], blockedHosts: ["sub.example.com"] }), ["新增排除：sub.example.com", "移除排除：example.com"]);
  assert.deepEqual(settings.blockedHosts, ["example.com"]);
});

test("structured revision conflicts retain their code for input-preserving UI treatment", () => {
  assert.throws(() => unwrap({ ok: false, error: { code: "USERSCRIPT_SCOPE_CONFLICT", message: "设置已经更改" } }), { code: "USERSCRIPT_SCOPE_CONFLICT", message: "设置已经更改" });
  assert.equal(unwrap(settings), settings);
});
