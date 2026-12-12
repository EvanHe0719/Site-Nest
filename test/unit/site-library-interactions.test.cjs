const test = require("node:test");
const assert = require("node:assert/strict");
const { planMove, createSearchCollapseState, restoreFocus } = require("../../renderer/site-library-interactions.js");

function snapshot() {
  return {
    sites: [
      { id: "a", workspaceId: "personal", pinned: true, url: "https://a.example/", browserProfileId: "profile-a" },
      { id: "b", workspaceId: "personal", pinned: true },
      { id: "c", workspaceId: "personal", pinned: false },
      { id: "d", workspaceId: "work", pinned: true },
    ],
    uiSettings: { siteLibrary: { groups: [{ id: "g" }, { id: "other" }], assignments: { a: "g", b: "g", c: "g", d: "g" } } },
  };
}

test("an explicit reveal refuses to replace a newer connected user focus", () => {
  let queried = false;
  const source = { isConnected: false };
  const newerFocus = { isConnected: true, id: "siteSearch" };
  const scroll = { scrollTop: 730, scrollLeft: 0 };
  const root = {
    ownerDocument: { body: {}, activeElement: newerFocus },
    getClientRects: () => [{}],
    querySelectorAll() { queried = true; return []; },
  };
  assert.equal(restoreFocus(root, { source, key: "move:a", siteId: "a", scroll, scrollTop: 0 }, { reveal: true }), false);
  assert.equal(root.ownerDocument.activeElement, newerFocus);
  assert.equal(scroll.scrollTop, 730);
  assert.equal(queried, false, "refused reveals cannot select, scroll or highlight a card");
});

test("drag intent keeps browser identity and workspace and uses a stable before/after anchor", () => {
  const state = snapshot();
  const before = JSON.stringify(state);
  assert.deepEqual(planMove(state, "b", { siteId: "a" }).input, { siteId: "b", workspaceId: "personal", targetGroupId: "g", beforeSiteId: "a" });
  assert.equal(planMove(state, "b", { siteId: "a" }, true).input.afterSiteId, "a");
  assert.equal(JSON.stringify(state), before);
});

test("cross-space and cross-pinned-lane drags cannot silently change membership or unpin", () => {
  const state = snapshot();
  assert.match(planMove(state, "a", { siteId: "d" }).error, /空间/);
  assert.match(planMove(state, "a", { siteId: "c" }).error, /置顶/);
  assert.deepEqual(planMove(state, "c", { groupId: "other" }).input, { siteId: "c", workspaceId: "personal", targetGroupId: "other" });
  delete state.sites[1].pinned;
  assert.ok(planMove(state, "b", { siteId: "a" }).input, "legacy pinned default follows the renderer");
});

test("dropping on All, deleted groups, self or original group is a no-op; ungrouping is explicit", () => {
  const state = snapshot();
  for (const target of [{ groupId: "all" }, { groupId: "deleted" }, { groupId: "g" }, { siteId: "a" }]) assert.equal(planMove(state, "a", target), null);
  assert.equal(planMove(state, "missing", { groupId: "g" }).input, undefined);
  assert.deepEqual(planMove(state, "a", { groupId: "ungrouped" }).input, { siteId: "a", workspaceId: "personal", targetGroupId: "ungrouped" });
});

test("search group folding survives rerenders but does not alter normal group preferences", () => {
  const search = createSearchCollapseState();
  const library = { collapsed: ["normally-collapsed"] };
  const isCollapsed = id => search.active ? search.isCollapsed(id) : library.collapsed.includes(id);
  assert.equal(isCollapsed("normally-collapsed"), true);
  search.sync("匹配");
  assert.equal(isCollapsed("normally-collapsed"), false, "matching results start expanded");
  search.toggle("normally-open"); search.toggle("normally-collapsed");
  search.sync("匹配");
  assert.equal(isCollapsed("normally-open"), true, "background renders retain the explicit search choice");
  assert.equal(isCollapsed("normally-collapsed"), true);
  search.toggle("normally-open");
  assert.equal(isCollapsed("normally-open"), false, "the same heading expands its results again");
  search.sync("");
  assert.equal(isCollapsed("normally-open"), false);
  assert.equal(isCollapsed("normally-collapsed"), true, "leaving search restores the existing preference");
  assert.deepEqual(library.collapsed, ["normally-collapsed"]);
  assert.equal(search.toggle("normally-open"), false, "transient state ignores clicks outside a search");
});

test("a changed search expands matches again and a moved result can be revealed locally", () => {
  const search = createSearchCollapseState();
  search.sync("Alpha"); search.toggle("one"); search.toggle("two");
  search.sync(" ALPHA ");
  assert.equal(search.isCollapsed("one"), true, "equivalent filtering does not erase the user choice");
  search.reveal("one");
  assert.equal(search.isCollapsed("one"), false);
  assert.equal(search.isCollapsed("two"), true, "revealing one group leaves other folds intact");
  search.sync("Beta");
  assert.equal(search.isCollapsed("two"), false);
  search.toggle("two"); search.sync(""); search.sync("Beta");
  assert.equal(search.isCollapsed("two"), false, "a new search session starts expanded");
});
