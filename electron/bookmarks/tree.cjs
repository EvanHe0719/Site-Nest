const { createHash } = require("node:crypto");

const LIMITS = Object.freeze({ nodes: 50000, bytes: 20 * 1024 * 1024, depth: 100, title: 4096, url: 8192, id: 160 });
const SEMANTIC_FIELDS = ["id", "parentId", "index", "title", "url", "folderType", "syncing", "unmodifiable"];
function failure(code, message) { return Object.assign(new Error(message), { code }); }
function record(value) { return value && typeof value === "object" && !Array.isArray(value); }
function identifier(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9._:-]{1,160}$/.test(value)) throw failure("BOOKMARK_INVALID_ID", "书签标识无效，请重新读取 Chrome 书签");
  return value;
}
function boundedText(value, maximum, field, empty = true) {
  if (typeof value !== "string" || value.length > maximum || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value) || (!empty && !value.trim())) {
    throw failure("BOOKMARK_INVALID_TEXT", `${field}为空、过长或格式无效`);
  }
  return value;
}
function normalizeNode(value) {
  if (!record(value)) throw failure("BOOKMARK_INVALID_NODE", "Chrome 书签节点格式无效");
  const node = {
    id: identifier(value.id),
    parentId: value.parentId == null ? null : identifier(value.parentId),
    index: value.index == null && value.parentId == null ? 0 : value.index,
    title: boundedText(value.title ?? "", LIMITS.title, "书签名称"),
  };
  if (!Number.isInteger(node.index) || node.index < 0 || node.index > LIMITS.nodes) throw failure("BOOKMARK_INVALID_INDEX", "书签顺序无效");
  if (value.url !== undefined) node.url = boundedText(value.url, LIMITS.url, "书签网址", false);
  if (value.folderType !== undefined) node.folderType = boundedText(value.folderType, 80, "书签根目录类型", false);
  if (value.unmodifiable !== undefined) node.unmodifiable = boundedText(value.unmodifiable, 80, "书签管理状态", false);
  if (value.syncing !== undefined) {
    if (typeof value.syncing !== "boolean") throw failure("BOOKMARK_INVALID_NODE", "Chrome 书签同步状态无效");
    node.syncing = value.syncing;
  }
  if (value.readOnly !== undefined) {
    if (typeof value.readOnly !== "boolean") throw failure("BOOKMARK_INVALID_NODE", "Chrome 书签只读状态无效");
    node.readOnly = value.readOnly;
  }
  return node;
}
function childrenMap(nodes) {
  const children = new Map();
  for (const node of nodes) {
    if (!children.has(node.parentId)) children.set(node.parentId, []);
    children.get(node.parentId).push(node);
  }
  for (const siblings of children.values()) siblings.sort((a, b) => a.index - b.index || a.id.localeCompare(b.id));
  return children;
}
function normalizeTree(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > LIMITS.nodes) throw failure("BOOKMARK_TREE_LIMIT", "Chrome 书签树为空或超过 50000 个节点，未更新本机数据");
  let encoded;
  try { encoded = JSON.stringify(raw); } catch { throw failure("BOOKMARK_INVALID_TREE", "Chrome 书签数据无法读取"); }
  if (Buffer.byteLength(encoded, "utf8") > LIMITS.bytes) throw failure("BOOKMARK_TREE_LIMIT", "Chrome 书签树超过 20 MB，未更新本机数据");
  const nodes = raw.map(normalizeNode), byId = new Map();
  for (const node of nodes) {
    if (byId.has(node.id)) throw failure("BOOKMARK_DUPLICATE_ID", "Chrome 书签树含重复编号，未更新本机数据");
    byId.set(node.id, node);
  }
  const roots = nodes.filter(node => node.parentId === null);
  if (roots.length !== 1 || roots[0].url !== undefined) throw failure("BOOKMARK_INVALID_ROOT", "Chrome 书签树需要一个有效根目录");
  const positions = new Map();
  for (const node of nodes) {
    if (node.parentId === null) continue;
    const parent = byId.get(node.parentId);
    if (!parent || parent.url !== undefined) throw failure("BOOKMARK_MISSING_PARENT", "Chrome 书签父文件夹缺失或无效，未更新本机数据");
    if (!positions.has(node.parentId)) positions.set(node.parentId, new Set());
    if (positions.get(node.parentId).has(node.index)) throw failure("BOOKMARK_DUPLICATE_INDEX", "Chrome 书签顺序重复，未更新本机数据");
    positions.get(node.parentId).add(node.index);
  }
  const children = childrenMap(nodes), visited = new Set(), ordered = [], stack = [{ node: roots[0], depth: 0 }];
  while (stack.length) {
    const { node, depth } = stack.pop();
    if (depth > LIMITS.depth) throw failure("BOOKMARK_TREE_DEPTH", "Chrome 书签文件夹超过 100 层，未更新本机数据");
    if (visited.has(node.id)) throw failure("BOOKMARK_TREE_CYCLE", "Chrome 书签文件夹存在循环，未更新本机数据");
    visited.add(node.id); ordered.push(node);
    const descendants = children.get(node.id) || [];
    for (let index = descendants.length - 1; index >= 0; index--) stack.push({ node: descendants[index], depth: depth + 1 });
  }
  if (visited.size !== nodes.length) throw failure("BOOKMARK_TREE_CYCLE", "Chrome 书签文件夹存在循环，未更新本机数据");
  return ordered;
}
function semanticNode(node) {
  if (!node) return null;
  return Object.fromEntries(SEMANTIC_FIELDS.filter(field => Object.hasOwn(node, field)).map(field => [field, node[field]]));
}
function nodeEquivalent(left, right) { return JSON.stringify(semanticNode(left)) === JSON.stringify(semanticNode(right)); }
function subtree(nodes, id) {
  const root = nodes.find(node => node.id === id);
  if (!root) return [];
  const children = childrenMap(nodes), result = [], stack = [root];
  while (stack.length) {
    const node = stack.pop(); result.push(node);
    const descendants = children.get(node.id) || [];
    for (let index = descendants.length - 1; index >= 0; index--) stack.push(descendants[index]);
  }
  return result.map(node => ({ ...node }));
}
function subtreeEquivalent(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
  const other = new Map(right.map(node => [node.id, node]));
  return left.every(node => nodeEquivalent(node, other.get(node.id)));
}
function fingerprint(nodes) { return createHash("sha256").update(JSON.stringify(nodes)).digest("hex"); }
function managed(nodes, node, byId = new Map(nodes.map(item => [item.id, item]))) {
  let current = node;
  while (current) {
    if (current.unmodifiable || current.readOnly) return true;
    current = byId.get(current.parentId);
  }
  return false;
}
function protectedNode(nodes, node, byId = new Map(nodes.map(item => [item.id, item]))) {
  if (!node || node.parentId === null || node.folderType || managed(nodes, node, byId)) return true;
  return byId.get(node.parentId)?.parentId === null;
}
function mutableNode(nodes, id) {
  const node = nodes.find(item => item.id === identifier(id));
  if (!node) throw failure("BOOKMARK_NOT_FOUND", "书签已不存在，请刷新后重试");
  if (protectedNode(nodes, node)) throw failure("BOOKMARK_READ_ONLY", "Chrome 根目录或受管理书签不能修改");
  return node;
}
function writableParent(nodes, id) {
  const parent = nodes.find(node => node.id === identifier(id));
  if (!parent || parent.url !== undefined || parent.parentId === null || managed(nodes, parent)) throw failure("BOOKMARK_INVALID_PARENT", "请选择一个可写的 Chrome 书签文件夹");
  return parent;
}
function mutationUrl(value) {
  boundedText(value, LIMITS.url, "书签网址", false);
  let parsed;
  try { parsed = new URL(value); } catch { throw failure("BOOKMARK_INVALID_URL", "请输入完整的 HTTP 或 HTTPS 网址"); }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) throw failure("BOOKMARK_INVALID_URL", "新增或恢复仅支持不含账号密码的 HTTP 或 HTTPS 网址");
  if (parsed.href.length > LIMITS.url) throw failure("BOOKMARK_INVALID_URL", "网址编码后超过允许长度，请使用较短的链接");
  return parsed.href;
}
function mutationIndex(nodes, parentId, value, excludingId) {
  const count = nodes.filter(node => node.parentId === parentId && node.id !== excludingId).length;
  const index = value === undefined ? count : value;
  if (!Number.isInteger(index) || index < 0 || index > count) throw failure("BOOKMARK_INVALID_INDEX", "目标位置已变化，请刷新文件夹后重试");
  return index;
}
function depthAt(nodes, id) {
  const byId = new Map(nodes.map(node => [node.id, node]));
  let node = byId.get(id), depth = 0;
  while (node?.parentId != null) { depth++; node = byId.get(node.parentId); }
  return depth;
}
function assertDestinationDepth(nodes, parentId, moving = []) {
  const rootDepth = depthAt(nodes, parentId) + 1;
  const ids = new Set(moving.map(node => node.id));
  const root = moving.find(node => !ids.has(node.parentId));
  const children = childrenMap(moving), stack = root ? [{ node: root, depth: rootDepth }] : [];
  let deepest = rootDepth;
  while (stack.length) {
    const current = stack.pop(); deepest = Math.max(deepest, current.depth);
    for (const child of children.get(current.node.id) || []) stack.push({ node: child, depth: current.depth + 1 });
  }
  if (deepest > LIMITS.depth) throw failure("BOOKMARK_TREE_DEPTH", "该操作会让书签文件夹超过 100 层，请选择更浅的目标文件夹");
}
function assertCommandCapacity(nodes, command) {
  const adding = command.type === "create" ? 1 : command.type === "restore" ? command.subtree.length : 0;
  if (nodes.length + adding > LIMITS.nodes) throw failure("BOOKMARK_TREE_LIMIT", "该操作会让 Chrome 书签超过 50000 个节点，本次未提交");
  const bytes = value => Buffer.byteLength(JSON.stringify(value), "utf8");
  let estimate = bytes(nodes);
  if (command.type === "update") {
    const node = nodes.find(item => item.id === command.nodeId);
    const next = { ...node, ...(command.title !== undefined ? { title: command.title } : {}), ...(command.url !== undefined ? { url: command.url } : {}) };
    estimate += bytes(next) - bytes(node);
  } else if (command.type === "move") {
    const node = nodes.find(item => item.id === command.nodeId);
    estimate += bytes({ ...node, parentId: command.parentId, index: command.index ?? LIMITS.nodes }) - bytes(node);
    for (const moved of subtree(nodes, node.id)) estimate += bytes({ ...moved, syncing: false }) - bytes(moved);
  } else if (adding) {
    // Chrome allocates new IDs after the write. Reserve their full protocol
    // length and optional writable flags so a successful create cannot produce
    // a snapshot that this client then refuses to receive.
    const futureId = "x".repeat(LIMITS.id);
    const source = command.type === "create" ? [{ title: command.title, ...(command.url !== undefined ? { url: command.url } : {}) }] : command.subtree;
    const sourceIds = new Set(source.map(node => node.id));
    for (const node of source) {
      const root = command.type === "create" || !sourceIds.has(node.parentId);
      const next = { id: futureId, parentId: root ? command.parentId : futureId,
        index: root ? command.index ?? LIMITS.nodes : LIMITS.nodes, title: node.title,
        ...(node.url !== undefined ? { url: mutationUrl(node.url) } : {}), syncing: false, readOnly: false };
      estimate += bytes(next) + 1;
    }
  }
  if (["create", "restore", "move"].includes(command.type)) {
    const parents = new Set([command.parentId]);
    if (command.type === "move") parents.add(command.expected.parentId);
    // Existing sibling positions can gain decimal digits after an insertion.
    // Counting the maximum index width is conservative and remains linear.
    for (const node of nodes) {
      if (parents.has(node.parentId) && node.id !== command.nodeId) estimate += String(LIMITS.nodes).length - String(node.index).length;
    }
  }
  if (estimate > LIMITS.bytes) throw failure("BOOKMARK_TREE_LIMIT", "该操作会让 Chrome 书签超过 20 MB 同步容量，本次未提交");
}
function expectedMatches(nodes, command) {
  const current = nodes.find(node => node.id === command.expected?.id);
  if (!nodeEquivalent(current, command.expected)) return false;
  if (["create", "restore"].includes(command.type)) {
    try { writableParent(nodes, command.parentId); } catch { return false; }
  } else {
    try { mutableNode(nodes, command.nodeId); } catch { return false; }
    if (command.type === "move") { try { writableParent(nodes, command.parentId); } catch { return false; } }
  }
  try {
    assertCommandCapacity(nodes, command);
    if (["create", "restore", "move"].includes(command.type)) {
      const moving = command.type === "restore" ? command.subtree : command.type === "move" ? subtree(nodes, command.nodeId) : [];
      if (command.type === "move" && moving.some(node => node.id === command.parentId)) return false;
      assertDestinationDepth(nodes, command.parentId, moving);
    }
  } catch { return false; }
  return command.type !== "remove" || subtreeEquivalent(subtree(nodes, command.nodeId), command.expectedSubtree);
}
function validateCommand(nodes, input, trash = []) {
  if (!record(input) || !["create", "update", "move", "remove", "restore"].includes(input.type)) throw failure("BOOKMARK_INVALID_COMMAND", "书签操作类型无效");
  const command = { type: input.type };
  if (input.type === "create") {
    const parent = writableParent(nodes, input.parentId);
    command.parentId = parent.id; command.expected = { ...parent };
    command.title = boundedText(input.title, LIMITS.title, "书签名称", false);
    if (input.url !== undefined && input.url !== "") command.url = mutationUrl(input.url);
    if (input.index !== undefined) command.index = mutationIndex(nodes, parent.id, input.index);
    assertDestinationDepth(nodes, parent.id);
  } else if (input.type === "restore") {
    const entry = trash.find(item => item.id === input.trashId);
    if (!entry || entry.status !== "deleted" || entry.restorable === false) throw failure("BOOKMARK_TRASH_UNAVAILABLE", "这份删除记录尚不能恢复，请先核对 Chrome 当前书签");
    const parent = writableParent(nodes, input.parentId ?? entry.parentId);
    for (const node of entry.nodes) if (node.url !== undefined) mutationUrl(node.url);
    command.parentId = parent.id; command.expected = { ...parent };
    const originalIndex = parent.id === entry.parentId ? Math.min(entry.index, nodes.filter(node => node.parentId === parent.id).length) : undefined;
    command.index = mutationIndex(nodes, parent.id, input.index ?? originalIndex);
    command.subtree = entry.nodes.map(node => ({ ...node })); command.trashId = entry.id;
    assertDestinationDepth(nodes, parent.id, command.subtree);
  } else {
    const node = mutableNode(nodes, input.nodeId);
    command.nodeId = node.id; command.expected = { ...node };
    if (input.type === "update") {
      if (input.title !== undefined) command.title = boundedText(input.title, LIMITS.title, "书签名称", false);
      if (input.url !== undefined) {
        if (node.url === undefined) throw failure("BOOKMARK_INVALID_COMMAND", "文件夹不能修改为网址");
        command.url = mutationUrl(input.url);
      }
      if (command.title === undefined && command.url === undefined) throw failure("BOOKMARK_EMPTY_UPDATE", "请先填写要修改的书签信息");
    } else if (input.type === "move") {
      const parent = writableParent(nodes, input.parentId);
      if (subtree(nodes, node.id).some(item => item.id === parent.id)) throw failure("BOOKMARK_MOVE_CYCLE", "不能把文件夹移动到自身或其子文件夹");
      command.parentId = parent.id;
      if (input.index !== undefined) command.index = mutationIndex(nodes, parent.id, input.index, node.id);
      assertDestinationDepth(nodes, parent.id, subtree(nodes, node.id));
    } else {
      command.expectedSubtree = subtree(nodes, node.id);
      const byId = new Map(nodes.map(item => [item.id, item]));
      for (const child of command.expectedSubtree) {
        if (protectedNode(nodes, child, byId)) throw failure("BOOKMARK_READ_ONLY", "这个文件夹包含受管理的书签，不能删除");
        if (child.url !== undefined) mutationUrl(child.url);
      }
    }
  }
  assertCommandCapacity(nodes, command);
  return command;
}

module.exports = { LIMITS, failure, identifier, normalizeTree, subtree, subtreeEquivalent, nodeEquivalent, fingerprint, protectedNode, writableParent, mutationUrl, expectedMatches, validateCommand };
