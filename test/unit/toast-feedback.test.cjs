const test = require("node:test");
const assert = require("node:assert/strict");
const { create } = require("../../renderer/toast-feedback.js");

function fixture() {
  let time = 0, nextTimer = 0;
  const timers = new Map(), document = {};
  class Element {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.className = ""; this.attributes = {}; this.events = {}; this.disabled = false;
      this.classList = { contains: name => this.className.split(" ").includes(name), add: name => { if (!this.classList.contains(name)) this.className += ` ${name}`; } }; }
    get isConnected() { return this === document.body || Boolean(this.parent?.isConnected); }
    append(...items) { for (const item of items) { item.remove(); item.parent = this; this.children.push(item); } }
    appendChild(item) { this.append(item); return item; }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(e => e !== this); this.parent = null; }
    replaceChildren() { this.children.forEach(e => { e.parent = null; }); this.children = []; }
    contains(item) { return this === item || this.children.some(e => e.contains(item)); }
    setAttribute(key, value) { this.attributes[key] = value; }
    removeAttribute(key) { delete this.attributes[key]; }
    addEventListener(name, callback) { (this.events[name] ||= []).push(callback); }
    async emit(name, detail = {}, bubble = false) {
      const event = { target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...detail };
      for (let element = this; element; element = bubble && !event.stopped ? element.parent : null) {
        for (const callback of element.events[name] || []) await callback(event);
      }
      return event;
    }
    focus() {
      const prior = document.activeElement;
      document.activeElement = this;
      void prior?.emit("focusout", { relatedTarget: this }, true);
      void this.emit("focusin", { relatedTarget: prior }, true);
    }
  }
  document.createElement = tag => new Element(tag);
  document.body = new Element("body"); document.activeElement = document.body;
  const opener = new Element("button"), stack = new Element("div"); document.body.append(opener, stack); opener.focus();
  const clock = { performance: { now: () => time }, setTimeout(callback, delay) { const id = ++nextTimer; timers.set(id, { at: time + delay, callback }); return id; }, clearTimeout(id) { timers.delete(id); } };
  const notices = create({ document, stack, clock, createIcon: (_, className = "") => { const e = new Element("span"); e.className = className; return e; } });
  const advance = ms => {
    const end = time + ms;
    while (true) {
      const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      time = due[1].at; timers.delete(due[0]); due[1].callback();
    }
    time = end;
  };
  return { ...notices, document, opener, stack, advance, byClass: (toast, name) => toast.children.find(e => e.classList.contains(name)) };
}

test("success stays brief while errors and actionable notices allow time to read", () => {
  const f = fixture();
  const success = f.show("已保存"), error = f.show("连接失败", "请重试", "error", { durationMs: 3600 });
  const actionable = f.show("需要处理", "", "info", { actionLabel: "查看", actionCallback() {} });
  f.advance(4200);
  assert.equal(success.isConnected, false); assert.equal(error.isConnected, true); assert.equal(actionable.isConnected, true);
  f.advance(7800); assert.equal(error.isConnected, false);
  f.advance(60000); assert.equal(actionable.isConnected, true);
});

test("error details use the shared safe explanation without changing successful notifications", () => {
  const f = fixture();
  const failure = f.show("客户入口读取失败", "Error invoking remote method 'customer:list': Error: HTTP 401 Unauthorized https://fixture.invalid/?token=unit-only-placeholder", "error", { retained: "搜索条件已保留", nextStep: "检查登录后点击“重试读取”" });
  const detail = f.byClass(failure, "toast-copy").children.at(-1).textContent;
  assert.match(detail, /客户入口读取失败：登录或授权未通过。搜索条件已保留。检查登录后点击“重试读取”。/);
  assert.doesNotMatch(detail, /remote|401|fixture|token|Unauthorized/);
  const success = f.show("已保存站点", "https://fixture.invalid/", "success");
  assert.equal(f.byClass(success, "toast-copy").children.at(-1).textContent, "https://fixture.invalid/");
});

test("hover and keyboard focus both pause the remaining countdown without resetting it", async () => {
  const f = fixture(), toast = f.show("完成", "", "success", { durationMs: 2000 });
  f.advance(900); await toast.emit("mouseenter"); f.advance(5000); assert.equal(toast.isConnected, true);
  f.byClass(toast, "toast-close").focus(); await toast.emit("mouseleave"); f.advance(5000); assert.equal(toast.isConnected, true);
  f.opener.focus(); await new Promise(resolve => setImmediate(resolve));
  f.advance(1099); assert.equal(toast.isConnected, true); f.advance(1); assert.equal(toast.isConnected, false);
});

test("dismiss button is named and keyboard dismissal restores the triggering control", async () => {
  const f = fixture(), toast = f.show("保存失败", "", "error");
  const close = f.byClass(toast, "toast-close");
  assert.match(close.attributes["aria-label"], /关闭提示.*保存失败/);
  close.focus(); await close.emit("click"); assert.equal(toast.isConnected, false); assert.equal(f.document.activeElement, f.opener);
  const next = f.show("再次失败", "", "error"); f.byClass(next, "toast-close").focus();
  const event = await next.emit("keydown", { key: "Escape" });
  assert.equal(event.defaultPrevented, true); assert.equal(event.stopped, true); assert.equal(next.isConnected, false);
});

test("keyed update restarts its duration, preserves focus, and clears old timers", () => {
  const f = fixture(), toast = f.show("正在同步", "", "info", { key: "sync", durationMs: 1000 });
  f.advance(900); f.byClass(toast, "toast-close").focus();
  const updated = f.show("同步失败", "", "error", { key: "sync" });
  assert.equal(updated, toast); assert.equal(f.stack.children.length, 1);
  assert.equal(f.document.activeElement, f.byClass(toast, "toast-close"));
  f.advance(20000); assert.equal(toast.isConnected, true, "focused replacement must stay readable");
});

test("actions cannot run twice and failed actions remain available to retry", async () => {
  const f = fixture(); let calls = 0, settle;
  const toast = f.show("恢复脚本", "", "info", { actionLabel: "恢复", durationMs: 15000,
    actionCallback: () => { calls += 1; return new Promise((resolve, reject) => { settle = { resolve, reject }; }); } });
  const action = f.byClass(toast, "toast-action");
  const pending = action.emit("click"); await action.emit("click");
  assert.equal(calls, 1); assert.equal(action.disabled, true);
  f.advance(60000); assert.equal(toast.isConnected, true);
  settle.reject(new Error("sensitive details must not be repeated")); await pending;
  assert.equal(action.disabled, false); assert.equal(toast.classList.contains("is-error"), true);
  assert.equal(f.byClass(toast, "toast-copy").children.at(-1).textContent, "操作未完成。请点击按钮重试。");
  f.advance(60000); assert.equal(toast.isConnected, true);
  const retry = action.emit("click"); settle.resolve(); await retry; assert.equal(toast.isConnected, false);
});

test("completion of an old action cannot dismiss a newer message with the same key", async () => {
  const f = fixture(); let finish;
  const toast = f.show("处理中", "", "info", { key: "task", actionLabel: "执行", actionCallback: () => new Promise(resolve => { finish = resolve; }) });
  const pending = f.byClass(toast, "toast-action").emit("click");
  f.show("新的结果", "", "success", { key: "task" }); finish(); await pending;
  assert.equal(toast.isConnected, true); assert.equal(f.byClass(toast, "toast-copy").children[0].textContent, "新的结果");
});
