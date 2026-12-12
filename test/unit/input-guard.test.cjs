const test = require('node:test');
const assert = require('node:assert/strict');
const { createGuard } = require('../../renderer/input-guard.js');

function target() {
  const listeners = new Map();
  return {
    addEventListener(type, run) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(run); },
    removeEventListener(type, run) { listeners.get(type)?.delete(run); },
    emit(type, source) { for (const run of listeners.get(type) || []) run({ target: source }); },
    count() { return [...listeners.values()].reduce((sum, runs) => sum + runs.size, 0); },
  };
}

test('input guard honors browser IME flags without swallowing ordinary Enter, Escape or Tab', () => {
  const guard = createGuard();
  for (const key of ['Enter', 'Escape', 'Tab']) {
    assert.equal(guard.isComposing({ key, isComposing: true }), true);
    assert.equal(guard.isComposing({ key, keyCode: 229 }), true);
    assert.equal(guard.isComposing({ key }), false);
  }
});

test('composition lifecycle protects only its input and ends with the candidate session', () => {
  const doc = target(), win = target(), input = {}, other = {};
  const guard = createGuard(doc, win);
  doc.emit('compositionstart', input);
  assert.equal(guard.isComposing({ key: 'Enter', target: input }), true);
  assert.equal(guard.isComposing({ key: 'Escape', target: other }), false);
  doc.emit('compositionend', other);
  assert.equal(guard.isComposing({ target: input }), true);
  doc.emit('compositionend', input);
  assert.equal(guard.isComposing({ target: input }), false);
});

test('input and window blur clear abandoned composition so shortcuts do not stay blocked', () => {
  const doc = target(), win = target(), input = {};
  const guard = createGuard(doc, win);
  doc.emit('compositionstart', input); doc.emit('blur', input);
  assert.equal(guard.isComposing({ key: 'Enter', target: input }), false);
  doc.emit('compositionstart', input); win.emit('blur', win);
  assert.equal(guard.isComposing({ key: 'Escape', target: input }), false);
});

test('destroy releases lifecycle listeners and pending composition state', () => {
  const doc = target(), win = target(), input = {};
  const guard = createGuard(doc, win);
  doc.emit('compositionstart', input); guard.destroy();
  assert.equal(doc.count() + win.count(), 0);
  assert.equal(guard.isComposing({ target: input }), false);
  doc.emit('compositionstart', input);
  assert.equal(guard.isComposing({ target: input }), false);
});
