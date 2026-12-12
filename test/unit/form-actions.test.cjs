const test = require('node:test');
const assert = require('node:assert/strict');
const { bind } = require('../../renderer/form-actions.js');
globalThis.QiyeErrorFeedback = require('../../renderer/error-feedback.js');

function fixture(options = {}) {
  const doc = { createElement: tag => new Element(tag), body: {}, activeElement: null };
  class Element {
    constructor(tag) { this.tagName = tag; this.ownerDocument = doc; this.childNodes = []; this.dataset = {}; this.handlers = {}; this.attributes = {}; this.classList = { add() {} }; this.value = ''; this.checked = false; this.disabled = false; this.inert = false; this.isConnected = true; }
    get textContent() { return this.childNodes.map(node => typeof node === 'string' ? node : node.textContent).join(''); }
    set textContent(value) { this.childNodes = [value]; }
    append(...nodes) { nodes.forEach(node => { if (typeof node !== 'string') node.parentNode = this; this.childNodes.push(node); }); }
    replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
    insertBefore(node, ref) { const i = this.childNodes.indexOf(ref); this.childNodes.splice(i < 0 ? 0 : i, 0, node); node.parentNode = this; }
    get nextSibling() { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1]; }
    get firstChild() { return this.childNodes[0]; }
    querySelectorAll(selector) { const tags = selector.split(','); return this.childNodes.filter(n => typeof n !== 'string').flatMap(n => [...(tags.includes(n.tagName) ? [n] : []), ...n.querySelectorAll(selector)]); }
    querySelector() { return null; }
    setAttribute(key, value) { this.attributes[key] = value; }
    removeAttribute(key) { delete this.attributes[key]; }
    addEventListener(name, fn) { (this.handlers[name] ||= []).push(fn); }
    contains(node) { return this.childNodes.includes(node) || this.childNodes.some(n => typeof n !== 'string' && n.contains(node)); }
    matches(selector) { return selector.split(',').includes(this.tagName); }
    focus() { doc.activeElement = this; }
  }
  const form = new Element('form'), input = new Element('input'), actions = new Element('div'), save = new Element('button'), icon = new Element('span'), label = new Element('span');
  input.id = 'draft'; input.value = 'original'; icon.textContent = 'icon'; label.textContent = '保存'; save.append(icon, label); actions.append(save); form.append(input, actions);
  const dirtyEvents = [];
  const controller = bind(form, { actions, saveButton: save, onDirty: value => dirtyEvents.push(value), ...(typeof options === 'function' ? options({ form, input, save, label }) : options) });
  const edit = value => { input.value = value; for (const handler of form.handlers.input || []) handler({ target: input }); };
  return { form, input, actions, save, icon, label, controller, edit, dirtyEvents, doc };
}

test('failed save retains current fields, restores controls, supports edited retry and only reports success explicitly', () => {
  const f = fixture(); f.edit('draft');
  assert.equal(f.controller.isDirty, true); assert.equal(f.controller.status.dataset.state, 'dirty');
  assert.equal(f.controller.begin(), true); assert.equal(f.controller.begin(), false);
  assert.equal(f.input.inert, true); assert.equal(f.input.disabled, false, 'inert fields remain included in FormData');
  assert.equal(f.save.disabled, true); assert.equal(f.controller.status.dataset.state, 'saving');
  f.controller.failed(Object.assign(new Error('ENOSPC C:\\secret\\key'), { code: 'ENOSPC' }));
  assert.equal(f.input.value, 'draft'); assert.equal(f.input.inert, false); assert.equal(f.save.disabled, false);
  assert.equal(f.controller.status.dataset.state, 'error'); assert.match(f.controller.status.textContent, /磁盘|输入仍在/); assert.doesNotMatch(f.controller.status.textContent, /secret/);
  f.edit('corrected'); assert.equal(f.save.childNodes[0], f.icon); assert.equal(f.save.childNodes[1], f.label, 'original node identity survives retry');
  assert.equal(f.controller.begin(), true); f.controller.saved();
  assert.equal(f.controller.isDirty, false); assert.equal(f.controller.status.textContent, '已保存'); assert.equal(f.input.value, 'corrected');
  f.controller.sync(); assert.equal(f.controller.status.dataset.state, 'saved', 'background refresh cannot immediately erase success feedback');
});

test('dynamic modal labels and label nodes survive saves, edited retries and reopening another record', () => {
  let editing = false;
  const f = fixture(({ label }) => ({ labelTarget: label, saveLabel: () => editing ? '保存更改' : '添加并打开' }));
  assert.equal(f.label.textContent, '添加并打开'); f.edit('new'); f.controller.begin(); f.controller.failed(new Error('保存失败'));
  assert.equal(f.save.childNodes[0], f.icon); assert.equal(f.save.childNodes[1], f.label); assert.equal(f.label.textContent, '重试保存');
  editing = true; f.controller.resetBaseline(); assert.equal(f.label.textContent, '保存更改');
  f.controller.begin(); f.controller.saved(); assert.equal(f.label.textContent, '保存更改');
});

test('baseline refresh protects an existing draft, resets for new records and ignores updates while saving', () => {
  const f = fixture(); f.edit('draft');
  assert.equal(f.controller.sync(), false); assert.equal(f.controller.isDirty, true);
  f.input.value = 'different record'; assert.equal(f.controller.resetBaseline(), true); assert.equal(f.controller.isDirty, false);
  f.input.value = 'restored draft'; f.controller.refresh(); assert.equal(f.controller.isDirty, true);
  f.controller.begin(); assert.equal(f.controller.resetBaseline(), false); f.controller.saved();
  assert.equal(f.controller.isDirty, false);
});

test('cancel requires explicit confirmation and handles reset rejection without losing the draft', async () => {
  const oldConfirm = globalThis.confirm;
  try {
    const f = fixture(); f.edit('draft'); globalThis.confirm = () => false;
    assert.equal(await f.controller.cancel(), false); assert.equal(f.input.value, 'draft');
    globalThis.confirm = () => true; assert.equal(await f.controller.cancel(), true); assert.equal(f.input.value, 'original');
    const failed = fixture({ reset: async () => { throw new Error('读取失败'); } }); failed.edit('retained');
    assert.equal(await failed.controller.cancel(), false); assert.equal(failed.input.value, 'retained'); assert.equal(failed.controller.isDirty, true); assert.equal(failed.controller.status.dataset.state, 'error');
  } finally { globalThis.confirm = oldConfirm; }
});

test('caller-owned cancel handler and original disabled/inert controls are preserved', () => {
  const f = fixture(); f.input.inert = true; f.save.disabled = true;
  f.controller.begin(); f.controller.failed(new Error('保存失败'));
  assert.equal(f.input.inert, true); assert.equal(f.save.disabled, true);
  assert.equal(bind(f.form), f.controller, 'rebinding does not duplicate handlers');
});

test('asynchronous cancel locks edits and rejects simultaneous saves or duplicate cancels', async () => {
  const oldConfirm = globalThis.confirm;
  let release;
  try {
    globalThis.confirm = () => true;
    const f = fixture({ reset: () => new Promise(resolve => { release = resolve; }) }); f.edit('draft');
    const cancel = f.controller.cancel();
    assert.equal(f.controller.isBusy, true); assert.equal(f.input.inert, true);
    assert.equal(f.controller.begin(), false); assert.equal(await f.controller.cancel(), false);
    assert.equal(f.controller.status.textContent, '正在取消修改…');
    release(); assert.equal(await cancel, true); assert.equal(f.input.inert, false); assert.equal(f.controller.isBusy, false);
  } finally { globalThis.confirm = oldConfirm; }
});
