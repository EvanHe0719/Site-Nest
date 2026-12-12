const test = require("node:test");
const assert = require("node:assert/strict");
const { SelectionState, MAX_SELECTION } = require("../../renderer/site-library-selection.js");

function context(patch = {}) {
  return {
    workspaceId: "personal", allWorkspaces: true, filterKey: "all|all|",
    groups: [{ id: "read", name: "阅读" }, { id: "tools", name: "工具" }],
    sites: [
      { id: "a", name: "阅读一", workspaceId: "personal", source: "custom", pinned: false },
      { id: "b", name: "阅读二", workspaceId: "personal", source: "custom", pinned: true },
      { id: "built", name: "内置", workspaceId: "personal", source: "built-in" },
      { id: "work", name: "工作站点", workspaceId: "work", source: "custom" },
      { id: "legacy", name: "旧个人站点", source: "custom" },
    ], ...patch,
  };
}
function selection(patch) { const state = new SelectionState(); state.update(context(patch)); state.enter(); return state; }

test("all-spaces selection cannot include a different workspace or an absent site", () => {
  const state = selection();
  assert.equal(state.toggle("work"), false);
  assert.equal(state.toggle("missing"), false);
  state.selectAll();
  assert.deepEqual([...state.ids], ["a", "b", "built", "legacy"]);
  const request = state.begin("move", "read");
  assert.deepEqual(request.input, { workspaceId: "personal", siteIds: ["a", "b", "built", "legacy"], action: "move", targetGroupId: "read" });
  assert.equal(request.sites.some((site) => site.id === "work"), false);
});

test("filter and workspace changes clear selection instead of applying a hidden selection", () => {
  const state = selection();
  state.toggle("a");
  assert.match(state.update(context({ filterKey: "all|custom|reading" })), /清空选择/);
  assert.equal(state.ids.size, 0);
  state.toggle("a");
  assert.match(state.update(context({ workspaceId: "work" })), /清空选择/);
  assert.equal(state.ids.size, 0);
  state.selectAll();
  assert.deepEqual([...state.ids], ["work"]);
  state.update(context({ workspaceId: "work", allWorkspaces: false }));
  assert.equal(state.ids.size, 0);
});

test("a refresh keeps valid choices and prunes removed, hidden or reassigned sites", () => {
  const state = selection(); state.toggle("a"); state.toggle("b");
  const reordered = context(); reordered.sites.reverse();
  assert.equal(state.update(reordered), "");
  assert.deepEqual(state.selected().map((site) => site.id), ["b", "a"]);
  const changed = context(); changed.sites = changed.sites.filter((site) => site.id !== "b").map((site) => site.id === "a" ? { ...site, workspaceId: "work" } : site);
  assert.match(state.update(changed), /当前结果/);
  assert.equal(state.ids.size, 0);
});

test("busy batch freezes a stable request and blocks duplicate or changing actions", () => {
  const state = selection(); state.toggle("a");
  const request = state.begin("pin");
  assert.deepEqual(request.input, { workspaceId: "personal", siteIds: ["a"], action: "pin", pinned: true });
  assert.equal(state.toggle("b"), false);
  assert.equal(state.selectAll(), false);
  state.clear(); state.exit();
  assert.equal(state.active, true);
  assert.deepEqual([...state.ids], ["a"]);
  assert.equal(state.begin("delete"), null);
  state.update(context({ workspaceId: "work" }));
  assert.deepEqual(request.input.siteIds, ["a"], "an in-flight request retains its original ids and explicit workspace");
  assert.equal(request.input.workspaceId, "personal");
  assert.notEqual(request.key, state.key, "a delayed delete confirmation can detect a changed scope");
});

test("delete rejects built-in records as a whole without submitting a partial batch", () => {
  const state = selection(); state.toggle("a"); state.toggle("built");
  assert.throws(() => state.begin("delete"), /内置站点/);
  assert.equal(state.busy, false);
  assert.deepEqual([...state.ids], ["a", "built"]);
  state.toggle("built", false);
  assert.deepEqual(state.begin("delete").input.siteIds, ["a"]);
});

test("move rejects stale group ids while ungroup and unpin have explicit backend intent", () => {
  const state = selection(); state.toggle("a");
  assert.throws(() => state.begin("move", "deleted-group"), /目标分组/);
  assert.equal(state.busy, false);
  assert.equal(state.begin("move", "ungrouped").input.targetGroupId, "ungrouped");
  state.busy = false;
  assert.deepEqual(state.begin("unpin").input, { workspaceId: "personal", siteIds: ["a"], action: "pin", pinned: false });
});

test("selection limits never silently submit a truncated set", () => {
  const sites = Array.from({ length: MAX_SELECTION + 1 }, (_, index) => ({ id: `s${index}`, workspaceId: "personal", source: "custom" }));
  const state = selection({ sites });
  assert.throws(() => state.selectAll(), /缩小筛选/);
  assert.equal(state.ids.size, 0);
  for (let index = 0; index < MAX_SELECTION; index += 1) state.toggle(`s${index}`);
  assert.throws(() => state.toggle(`s${MAX_SELECTION}`), /最多选择/);
  assert.equal(state.ids.size, MAX_SELECTION);
  state.toggle("s0", false);
  state.toggle(`s${MAX_SELECTION}`);
  assert.equal(state.ids.size, MAX_SELECTION);
});

test("normal browsing and exit leave no implicit selection", () => {
  const state = new SelectionState(); state.update(context());
  assert.equal(state.toggle("a"), false);
  assert.equal(state.begin("delete"), null);
  state.enter(); state.toggle("a"); state.exit();
  assert.equal(state.active, false);
  assert.equal(state.ids.size, 0);
  state.enter(); assert.equal(state.begin("pin"), null);
});
