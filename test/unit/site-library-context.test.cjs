const test = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const crypto = require("node:crypto");
const { InteractionStore } = require("../../electron/sites/interaction-store.cjs");
const { create, normalize } = require("../../renderer/site-library-context.js");

function harness(storage, initialId = "personal") {
  let id = initialId, visible = true;
  let fields = normalize(), position = { scrollTop: 0, scrollLeft: 0 };
  const frames = [], notices = [];
  const controller = create({ storage, workspaceId: () => id,
    read: () => fields, apply: value => { fields = { ...value }; },
    readScroll: () => position, applyScroll: value => { position = { scrollTop: Number(value.scrollTop), scrollLeft: Number(value.scrollLeft) }; },
    isVisible: () => visible, frame: fn => frames.push(fn), onError: () => notices.push(true),
  });
  return { controller, notices,
    get fields() { return fields; }, get position() { return position; },
    change(value) { fields = { ...fields, ...value }; controller.changed(); },
    scroll(top) { position.scrollTop = top; controller.capture(); },
    switch(value) { id = value; controller.activate(id); controller.rendered(); },
    visible(value) { visible = value; },
    render() { controller.rendered(); },
    paint() { for (const frame of frames.splice(0)) frame(); },
  };
}
function storage() {
  const records = new Map();
  return { records,
    async getFormDraft(key) { return structuredClone(records.get(key.workspaceId) || { revision: 0, data: null }); },
    async saveFormDraft({ key, revision, data }) {
      const previous = records.get(key.workspaceId);
      assert.equal(previous?.revision || 0, revision, "serial saves must use the latest revision");
      records.set(key.workspaceId, { revision: revision + 1, data: structuredClone(data) });
      return { revision: revision + 1 };
    },
  };
}

test("each space restores search, filters, group and scroll after a new controller starts", async () => {
  const db = storage();
  const first = harness(db);
  await first.controller.load(); first.render(); first.paint();
  first.change({ query: "个人查询", filter: "pinned", workspaceFilter: "all", groupId: "daily" }); first.scroll(620);
  first.switch("work"); first.paint();
  assert.equal(first.fields.query, ""); assert.equal(first.position.scrollTop, 0);
  first.change({ query: "客户", filter: "custom", groupId: "support" }); first.scroll(410);
  first.switch("research"); first.paint(); first.change({ query: "研究", groupId: "ungrouped" }); first.scroll(230);
  await first.controller.flush();

  const reopened = harness(db, "work");
  await reopened.controller.load(); reopened.render(); reopened.paint();
  assert.equal(reopened.fields.query, "客户"); assert.equal(reopened.fields.filter, "custom");
  assert.equal(reopened.fields.groupId, "support"); assert.equal(reopened.position.scrollTop, 410);
  reopened.switch("personal"); reopened.paint();
  assert.equal(reopened.fields.query, "个人查询"); assert.equal(reopened.fields.workspaceFilter, "all");
  assert.equal(reopened.fields.groupId, "daily"); assert.equal(reopened.position.scrollTop, 620);
  reopened.switch("research"); reopened.paint();
  assert.equal(reopened.fields.query, "研究"); assert.equal(reopened.position.scrollTop, 230);
});

test("hidden-page renders retain scroll and a newer edit cancels a queued restoration", async () => {
  const db = storage(), ui = harness(db);
  await ui.controller.load(); ui.render(); ui.paint(); ui.scroll(500);
  ui.visible(false); ui.scroll(0); ui.render(); await ui.controller.flush();
  assert.equal(db.records.get("personal").data.values.scrollTop, "500");
  ui.visible(true); ui.render(); ui.paint();
  assert.equal(ui.position.scrollTop, 500, "returning to the same space restores position after hidden rerenders");
  ui.visible(false); ui.scroll(0); ui.render();
  ui.switch("work"); ui.change({ query: "work" });
  ui.switch("personal"); ui.render(); ui.paint();
  assert.equal(ui.position.scrollTop, 0, "hidden pages wait for a visible layout");
  ui.visible(true); ui.render(); ui.paint(); assert.equal(ui.position.scrollTop, 500);
  ui.switch("work"); ui.switch("personal");
  ui.change({ query: "newer" }); ui.scroll(180); ui.paint();
  assert.equal(ui.fields.query, "newer"); assert.equal(ui.position.scrollTop, 180);
});

test("an accepted explicit reveal cancels queued return scroll and persists the revealed position", async () => {
  const db = storage(), ui = harness(db);
  await ui.controller.load(); ui.render(); ui.paint();
  ui.scroll(240);
  ui.visible(false); ui.scroll(0); ui.render();
  ui.visible(true); ui.render();
  // scrollIntoView runs synchronously after the new cards are mounted, before
  // the frame queued by the return-to-page renderer can restore the old 240px.
  ui.scroll(920);
  ui.controller.changed();
  ui.render(); ui.paint();
  assert.equal(ui.position.scrollTop, 920, "the queued restoration cannot undo a newer explicit reveal");
  await ui.controller.flush();
  assert.equal(db.records.get("personal").data.values.scrollTop, "920");
  ui.visible(false); ui.scroll(0); ui.render();
  ui.visible(true); ui.render(); ui.paint();
  assert.equal(ui.position.scrollTop, 920, "returning later remembers the revealed card position");
});

test("late reads cannot replace typing and serialized writes retain the newest change", async () => {
  const db = storage();
  let readReady; const gate = new Promise(resolve => { readReady = resolve; });
  const ui = harness({ ...db, getFormDraft: async key => { await gate; return db.getFormDraft(key); } });
  const loading = ui.controller.load();
  ui.change({ query: "正在输入" }); readReady(); await loading;
  ui.render(); ui.paint();
  assert.equal(ui.fields.query, "正在输入");
  ui.change({ query: "甲" }); ui.change({ query: "乙" }); ui.change({ query: "最后" });
  await ui.controller.flush();
  assert.equal(db.records.get("personal").data.values.query, "最后");
  assert.equal(ui.notices.length, 0);
});

test("failed reads preserve stored records and report once while in-memory switching still works", async () => {
  let writes = 0;
  const ui = harness({ getFormDraft: async () => { throw new Error("unreadable"); }, saveFormDraft: async () => { writes += 1; } });
  await ui.controller.load(); ui.render(); ui.paint();
  ui.change({ query: "本次输入" }); ui.switch("work"); ui.switch("personal"); ui.paint();
  assert.equal(ui.fields.query, "本次输入"); assert.equal(await ui.controller.flush(), false);
  assert.equal(writes, 0); assert.equal(ui.notices.length, 1);
});

test("context payloads use encrypted primary storage, stay separate from form drafts and reject extra fields", t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  const secret = crypto.randomBytes(32);
  const safeStorage = { isEncryptionAvailable: () => true,
    encryptString(text) { const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", secret, iv);
      return Buffer.concat([iv, cipher.update(text), cipher.final(), cipher.getAuthTag()]); },
    decryptString(bytes) { const decipher = crypto.createDecipheriv("aes-256-gcm", secret, bytes.subarray(0, 12));
      decipher.setAuthTag(bytes.subarray(-16)); return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString(); },
  };
  const store = new InteractionStore({ db, safeStorage });
  const key = { kind: "site-library-context", workspaceId: "work", id: "" };
  const values = normalize({ query: "private-customer-query", groupId: "customer", scrollTop: 777 });
  store.saveDraft({ key, revision: 0, data: { base: {}, values } });
  assert.deepEqual(store.getDraft(key).data.values, values);
  assert.equal(Buffer.from(db.prepare("SELECT payload FROM qiye_form_drafts").get().payload).includes(Buffer.from(values.query)), false);
  assert.equal(store.getDraft({ ...key, kind: "site" }).data, null);
  assert.equal(store.getDraft({ ...key, workspaceId: "personal" }).data, null);
  assert.throws(() => store.saveDraft({ key, revision: 1, data: { base: {}, values: { password: "forbidden" } } }), /字段/);
  assert.deepEqual(store.getDraft(key).data.values, values);
});
