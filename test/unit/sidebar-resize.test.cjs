const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function resizeFixture() {
  const target = () => {
    const listeners = new Map();
    return { addEventListener: (type, callback) => listeners.set(type, callback),
      emit: (type, event = {}) => listeners.get(type)?.({ preventDefault() {}, ...event }) };
  };
  let width = 272;
  let ended = 0;
  const saved = new Map();
  const classes = new Set();
  const captures = new Set();
  const shell = { classList: { add: key => classes.add(key), remove: key => classes.delete(key), contains: key => classes.has(key) },
    style: { setProperty: (_key, value) => { width = parseInt(value, 10); } } };
  const handle = { ...target(), focus() {}, setAttribute() {},
    setPointerCapture: id => captures.add(id), releasePointerCapture: id => captures.delete(id), hasPointerCapture: id => captures.has(id) };
  const window = target();
  const context = { window, innerWidth: 1480, localStorage: {
    getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../renderer/sidebar-resize.js"), "utf8"), context);
  window.createSidebarResize({ shell, sidebar: { getBoundingClientRect: () => ({ width }) }, handle,
    onChange() {}, onDragStart() {}, onDragEnd: () => { ended += 1; } });
  return { handle, window, captures, classes, saved, width: () => width, ended: () => ended };
}

test("sidebar drag recovers lost native-view capture without treating hover or another pointer as a resize", () => {
  const f = resizeFixture();
  f.handle.emit("pointerdown", { button: 0, pointerId: 1, clientX: 267 });
  f.captures.clear(); // Native view hide invalidates pending capture before its first move.
  f.window.emit("pointermove", { pointerId: 1, buttons: 0, clientX: 658 });
  f.window.emit("pointermove", { pointerId: 2, buttons: 1, clientX: 800 });
  assert.equal(f.width(), 272);
  assert.equal(f.classes.has("is-sidebar-resizing"), true);
  f.window.emit("pointermove", { pointerId: 1, buttons: 1, clientX: 347 });
  assert.equal(f.width(), 352);
  assert.equal(f.captures.has(1), true);
  f.window.emit("pointerup", { pointerId: 1, buttons: 0, clientX: 347 });
  assert.equal(f.ended(), 1);
  assert.equal(f.classes.has("is-sidebar-resizing"), false);
  assert.equal(f.saved.get("site-nest.sidebar-width"), "352");
  f.window.emit("pointermove", { pointerId: 1, buttons: 1, clientX: 200 });
  assert.equal(f.width(), 352, "Window events do nothing after the drag finishes");
});

test("sidebar pointer cancellation rolls back only the active drag and blur still releases it", () => {
  const f = resizeFixture();
  f.handle.emit("pointerdown", { button: 0, pointerId: 1, clientX: 267 });
  f.window.emit("pointermove", { pointerId: 1, buttons: 1, clientX: 347 });
  f.window.emit("pointercancel", { pointerId: 2 });
  assert.equal(f.width(), 352);
  assert.equal(f.ended(), 0);
  f.window.emit("pointercancel", { pointerId: 1 });
  assert.equal(f.width(), 272);
  assert.equal(f.saved.size, 0);
  f.handle.emit("pointerdown", { button: 0, pointerId: 3, clientX: 267 });
  f.window.emit("blur");
  assert.equal(f.classes.has("is-sidebar-resizing"), false);
  assert.equal(f.captures.size, 0);
});
