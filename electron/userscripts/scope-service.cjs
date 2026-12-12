const { createHash } = require("node:crypto");
const { normalizeExactUserScriptHost } = require("./matcher.cjs");
const { sourceHash } = require("./metadata-parser.cjs");

const REVOKABLE_PERMISSIONS = new Set(["site", "sensitive-site", "localhost-connect"]);
const MAX_BLOCKED_HOSTS = 100;
const failure = (code, message) => Object.assign(new Error(message), { code });
const invalid = message => failure("USERSCRIPT_SCOPE_INVALID", message);
const sortedUnique = values => [...new Set(values)].sort();

function scriptFor(state, id) {
  if (typeof id !== "string" || !id || id.length > 120) throw invalid("脚本标识无效，请重新打开设置。");
  const script = (state.userScripts || []).find(item => item.id === id && !item.deletedAt);
  if (!script) throw failure("USERSCRIPT_SCOPE_NOT_FOUND", "脚本已移除或不存在，请刷新列表；当前输入未保存。");
  return script;
}

function scopeRevision(state, script) {
  // Execution counters and updatedAt change on every run. Only fields relevant
  // to the user's reviewed script/scope/grants participate in this CAS value.
  const permissions = (state.userScriptPermissions || []).filter(item => item.scriptId === script.id)
    .map(item => [item.permission, item.value, item.approvedAt || null])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const input = {
    id: script.id, name: script.name, sourceHash: sourceHash(script.sourceCode), sourceType: script.sourceType,
    sourceUrl: script.sourceUrl || null, enabled: script.enabled === true, deletedAt: script.deletedAt || null,
    workspaceIds: sortedUnique(script.workspaceIds || []), browserProfileIds: sortedUnique(script.browserProfileIds || []),
    permissions, workspaceDirectory: sortedUnique((state.workspaces || []).map(item => item.id)),
  };
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function scopeSettings(state, script) {
  const permissions = (state.userScriptPermissions || []).filter(item => item.scriptId === script.id);
  return {
    scriptId: script.id, name: script.name, sourceType: script.sourceType, editable: script.sourceType !== "builtIn",
    enabled: script.enabled === true, revision: scopeRevision(state, script),
    workspaceIds: [...(script.workspaceIds || [])], browserProfileIds: [...(script.browserProfileIds || [])],
    blockedHosts: sortedUnique(permissions.filter(item => item.permission === "site-block").map(item => normalizeExactUserScriptHost(item.value)).filter(Boolean)),
    workspaces: (state.workspaces || []).map(item => ({ id: item.id, name: item.name })),
    authorizations: permissions.filter(item => REVOKABLE_PERMISSIONS.has(item.permission))
      .map(item => ({ permission: item.permission, value: item.value, approvedAt: item.approvedAt })),
    matches: [...(script.matches || [])], includes: [...(script.includes || [])], excludes: [...(script.excludes || [])],
  };
}

function assertRevision(state, script, revision) {
  if (typeof revision !== "string" || !/^[a-f0-9]{64}$/.test(revision) || revision !== scopeRevision(state, script)) {
    throw failure("USERSCRIPT_SCOPE_CONFLICT", "脚本、作用范围或授权已变化；请保留当前输入，重新加载后再核对保存。");
  }
}

function checkedScope(state, input) {
  if (!Array.isArray(input.workspaceIds) || input.workspaceIds.length > 100 || input.workspaceIds.some(id => typeof id !== "string" || !id || id.length > 120)) throw invalid("请选择有效空间；全部空间使用空列表表示。");
  let workspaceIds = sortedUnique(input.workspaceIds);
  const available = new Set((state.workspaces || []).map(item => item.id));
  if (workspaceIds.some(id => !available.has(id))) throw invalid("所选空间已不存在，请重新加载设置。");
  // The settings UI represents "all spaces" with every checkbox selected.
  // Keep the existing [] representation, including future spaces, and avoid
  // stopping running scripts when that unchanged selection is saved.
  if (available.size && workspaceIds.length === available.size) workspaceIds = [];
  if (!Array.isArray(input.blockedHosts) || input.blockedHosts.length > MAX_BLOCKED_HOSTS) throw invalid(`最多可以排除 ${MAX_BLOCKED_HOSTS} 个精确域名。`);
  const hosts = input.blockedHosts.map(normalizeExactUserScriptHost);
  if (hosts.some(host => !host)) throw invalid("排除项须为精确域名或 IP，不支持网址、路径、端口或通配符。");
  return { workspaceIds, blockedHosts: sortedUnique(hosts) };
}

function createUserScriptScopeService({ getState, commitLatest, stopInstances, now = () => new Date().toISOString() } = {}) {
  if (typeof getState !== "function" || typeof commitLatest !== "function" || typeof stopInstances !== "function") throw new Error("脚本作用范围服务未初始化");
  const read = async input => {
    const state = await getState();
    return scopeSettings(state, scriptFor(state, typeof input === "string" ? input : input?.scriptId));
  };
  const change = async (input, action) => {
    let settings, changed = false, stopping = Promise.resolve({ requiresReload: false });
    await commitLatest(state => {
      const script = scriptFor(state, input?.scriptId);
      assertRevision(state, script, input?.revision);
      let next;
      if (action === "save") {
        if (script.sourceType === "builtIn") throw failure("USERSCRIPT_SCOPE_READ_ONLY", "内置脚本的作用范围不可编辑，可在下方撤销已授予的网站权限。");
        const scope = checkedScope(state, input);
        const before = scopeSettings(state, script);
        changed = JSON.stringify(sortedUnique(before.workspaceIds)) !== JSON.stringify(scope.workspaceIds) || JSON.stringify(before.blockedHosts) !== JSON.stringify(scope.blockedHosts);
        if (!changed) { settings = before; return state; }
        next = structuredClone(state);
        const timestamp = now();
        const nextScript = next.userScripts.find(item => item.id === script.id);
        nextScript.workspaceIds = scope.workspaceIds;
        nextScript.updatedAt = timestamp;
        const previous = new Map((next.userScriptPermissions || []).filter(item => item.scriptId === script.id && item.permission === "site-block")
          .map(item => [normalizeExactUserScriptHost(item.value), item]));
        next.userScriptPermissions = [
          ...(next.userScriptPermissions || []).filter(item => item.scriptId !== script.id || item.permission !== "site-block"),
          ...scope.blockedHosts.map(value => ({ scriptId: script.id, permission: "site-block", value, approvedAt: previous.get(value)?.approvedAt || timestamp })),
        ];
        next.updatedAt = timestamp;
      } else {
        if (!REVOKABLE_PERMISSIONS.has(input?.permission) || typeof input?.value !== "string" || !input.value || input.value.length > 300) throw invalid("这里只能撤销已授予的网站、登录页或本机访问权限。");
        const exists = (state.userScriptPermissions || []).some(item => item.scriptId === script.id && item.permission === input.permission && item.value === input.value);
        if (!exists) throw failure("USERSCRIPT_SCOPE_CONFLICT", "这项授权已变化或已撤销，请重新加载设置。");
        next = structuredClone(state);
        next.userScriptPermissions = next.userScriptPermissions.filter(item => !(item.scriptId === script.id && item.permission === input.permission && item.value === input.value));
        const nextScript = next.userScripts.find(item => item.id === script.id);
        if (script.sourceType === "builtIn" && input.permission === "site") nextScript.enabled = next.userScriptPermissions.some(item => item.scriptId === script.id && item.permission === "site");
        nextScript.updatedAt = now(); next.updatedAt = nextScript.updatedAt;
        changed = true;
      }
      settings = scopeSettings(next, next.userScripts.find(item => item.id === script.id));
      return next;
    }, () => {
      if (!changed) return;
      // Main invokes this synchronously after the durable commit, so tokens are
      // revoked before a queued page continuation can use the old permissions.
      try { stopping = Promise.resolve(stopInstances(input.scriptId, action === "save" ? "scope-changed" : "permission-revoked")).catch(() => ({ requiresReload: true, cleanupFailed: true })); }
      catch { stopping = Promise.resolve({ requiresReload: true, cleanupFailed: true }); }
    });
    const stopped = await stopping;
    return { settings, changed, requiresReload: stopped?.requiresReload === true,
      message: !changed ? "作用范围没有变化。" : stopped?.cleanupFailed ? "设置已保存；页面资源清理未确认，请保存网页内容后刷新。" : action === "save" ? "作用范围已保存；现有运行实例已停止，刷新符合条件的网页后重新运行。" : "授权已撤销；现有运行实例已停止，网页上的修改可能需要刷新后恢复。" };
  };
  return { read, save: input => change(input, "save"), revoke: input => change(input, "revoke") };
}

module.exports = { createUserScriptScopeService, scopeRevision, scopeSettings, MAX_BLOCKED_HOSTS };
