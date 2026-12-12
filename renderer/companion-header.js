(function (root) {
  function companionHeaderState({ runtime = {}, configured, busy = false, reminder = "" } = {}) {
    const paused = ["paused", "dismissed", "quiet-hours"].includes(runtime.quietReason);
    const focused = runtime.state === "focusedDocked" || runtime.quietReason === "fullscreen";
    const state = paused ? "paused" : busy ? "thinking" : configured !== true ? "unconfigured" : focused ? "focused" : "idle";
    const labels = { paused: "小序已暂停或处于安静时段", thinking: "小序正在回答", unconfigured: "DeepSeek 未配置，本地提醒仍可使用", focused: "正在专注，小序已贴边", idle: "小序待命中" };
    return { state, badge: Boolean(reminder), tooltip: `${labels[state]}${reminder ? `；新提醒：${reminder}` : ""}；点击展开/收起小序` };
  }
  if (typeof module === "object" && module.exports) module.exports = { companionHeaderState };
  else root.companionHeaderState = companionHeaderState;
})(globalThis);
