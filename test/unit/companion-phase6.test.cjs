const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const {
  COMPANION_STATES,
  COMPANION_WIDGET_HOST_ID,
  COMPANION_WIDGET_WORLD_ID,
  CompanionRuntimeService,
  OpenMeteoWeatherProvider,
  WeatherProviderError,
  classifyPageForAI,
  companionWidgetInstallScript,
  normalizeCompanionWidgetSnapshot,
  summaryExtractionScript,
} = require("../../electron/companion/index.cjs");

const ROOT = path.join(__dirname, "..", "..");

test("100 state transitions and 100 expand/collapse cycles keep one scheduler and no listener surface", () => {
  let now = Date.parse("2026-09-02T04:00:00.000Z");
  const service = new CompanionRuntimeService({
    now: () => now,
    settings: { enabled: true, focusDockSeconds: 20, idleThresholdSeconds: 120, wellness: { enabled: false } },
    getIdleSeconds: () => 0,
    getContext: () => ({ foreground: true }),
    tickIntervalMs: 5_000,
  });
  service.start();
  const timer = service.timer;
  for (let index = 0; index < 100; index += 1) {
    service.action("expand", { panel: index % 2 ? "weather" : "assistant" });
    service.action("collapse");
  }
  for (let index = 0; index < 100; index += 1) {
    now += 1_000;
    service.machine.transition(index % 2 ? "focus" : "rest", { reason: "stress-test" });
  }
  assert.equal(service.timer, timer);
  assert.equal(service.start().state, service.snapshot().state);
  assert.equal(service.listenerCount, undefined);
  assert.ok(COMPANION_STATES.includes(service.snapshot().state));
  service.stop();
  assert.equal(service.timer, null);
});

test("bubble tip expires back to a low-interruption state without creating another reminder", () => {
  let now = Date.parse("2026-09-02T04:00:00.000Z");
  const service = new CompanionRuntimeService({
    now: () => now,
    settings: { enabled: true, focusDockSeconds: 20, idleThresholdSeconds: 120, wellness: { intervalsMinutes: { "eye-rest": 5, water: 240, movement: 240 } } },
    getIdleSeconds: () => 0,
    getContext: () => ({ foreground: true }),
  });
  service.tick();
  now += 5 * 60_000;
  assert.equal(service.tick().state, "bubbleTip");
  const dueAt = service.snapshot().reminder.dueAt;
  now += 13_000;
  assert.equal(service.tick().state, "focusedDocked");
  assert.equal(service.snapshot().reminder.dueAt, dueAt);
});

test("privacy guard never reads credentials or unsubmitted form state and auth routes stay blocked", () => {
  const script = summaryExtractionScript(15_000);
  assert.doesNotMatch(script, /document\.cookie|localStorage|sessionStorage/);
  assert.match(script, /input,textarea,select,option,button,\[contenteditable\]/);
  assert.equal(classifyPageForAI("https://accounts.zoho.com/oauth/authorize?code=secret").allowed, false);
  assert.equal(classifyPageForAI("https://example.test/login").allowed, false);
});

test("weather provider uses bounded timeout and public WEATHER error codes", async () => {
  const rateLimited = new OpenMeteoWeatherProvider({ fetchFn: async () => ({ ok: false, status: 429 }) });
  await assert.rejects(rateLimited.resolveCity("上海"), (error) => error instanceof WeatherProviderError && error.code === "WEATHER_RATE_LIMITED");
  const invalid = new OpenMeteoWeatherProvider({ fetchFn: async () => ({ ok: true, json: async () => { throw new Error("bad json"); } }) });
  await assert.rejects(invalid.resolveCity("上海"), (error) => error.code === "WEATHER_INVALID_RESPONSE");
});

test("in-page widget is isolated, interactive, reduced-motion aware and excludes private page data", () => {
  const html = fs.readFileSync(path.join(ROOT, "renderer", "index.html"), "utf8");
  const styles = fs.readFileSync(path.join(ROOT, "renderer", "styles.css"), "utf8");
  const renderer = fs.readFileSync(path.join(ROOT, "renderer", "app.js"), "utf8");
  const preload = fs.readFileSync(path.join(ROOT, "electron", "user-script-preload.cjs"), "utf8");
  const main = fs.readFileSync(path.join(ROOT, "electron", "main.cjs"), "utf8");
  const widget = companionWidgetInstallScript({
    settings: { enabled: true, apiKey: "must-not-leak" },
    runtime: { state: "idle", secret: "runtime-secret" },
  });
  const normalized = normalizeCompanionWidgetSnapshot({
    settings: { enabled: true, memory: { enabled: true }, apiKey: "must-not-leak" },
    runtime: { state: "idle", secret: "runtime-secret" },
    weather: { snapshot: { city: "上海", temperature: 26, token: "weather-secret" } },
    memory: { enabled: true, revision: "2:last", messages: [
      { id: "first", role: "user", content: "记住简短回答", extra: "drop-me" },
      { id: "last", role: "assistant", content: "好的" },
    ] },
  });
  const recentlyFocused = normalizeCompanionWidgetSnapshot({
    settings: { enabled: true },
    runtime: { state: "focusedDocked", activeSince: "2026-09-02T08:00:00.000Z" },
    now: Date.parse("2026-09-02T08:00:30.000Z"),
  });
  const longFocused = normalizeCompanionWidgetSnapshot({
    settings: { enabled: true },
    runtime: { state: "focusedDocked", activeSince: "2026-09-02T08:00:00.000Z" },
    now: Date.parse("2026-09-02T08:26:00.000Z"),
  });
  const wellnessOnly = normalizeCompanionWidgetSnapshot({
    settings: { enabled: false, wellness: { enabled: true } },
  });
  assert.equal(COMPANION_WIDGET_WORLD_ID, 1002);
  assert.equal(COMPANION_WIDGET_HOST_ID, "qiye-xiaoxu-widget-host");
  assert.equal((html.match(/id="companionDock"/g) || []).length, 0);
  assert.equal((html.match(/id="companionPanel"/g) || []).length, 0);
  assert.equal((html.match(/id="companionEdgeRail"/g) || []).length, 0);
  assert.doesNotMatch(html, /id="companionQuickAskForm"/);
  assert.doesNotMatch(html, /id="companionWeatherPill"/);
  assert.doesNotMatch(styles, /is-companion-enabled|companion-edge-rail|\.companion-dock/);
  assert.doesNotMatch(renderer, /dom\.companionDock\.focus/);
  const toastSource = fs.readFileSync(path.join(ROOT, "renderer", "toast-feedback.js"), "utf8");
  assert.match(renderer, /QiyeToastFeedback\.create/);
  assert.match(toastSource, /const live = new Map\(\)/);
  assert.match(toastSource, /options\.key \|\| `\$\{type\}:\$\{title\}`/);
  assert.match(widget, /attachShadow\(\{ mode: 'closed' \}\)/);
  assert.match(widget, /data-visual-state="nap"/);
  assert.match(widget, /data-visual-state="happy"/);
  assert.match(widget, /data-visual-state="breathing"/);
  assert.match(widget, /prefers-reduced-motion:reduce/);
  assert.match(widget, /event\.isTrusted/);
  assert.match(widget, /water-wave/);
  assert.match(widget, /active-ripple/);
  assert.equal((widget.match(/class="halo h[1-4]"/g) || []).length, 4);
  assert.match(widget, /brightness\(1\.1\)/);
  assert.match(widget, /backdrop-filter:blur\(28px\) saturate\(150%\)/);
  assert.match(widget, /<iframe class="composer-frame"/);
  assert.match(widget, /role="log" aria-label="小序对话"/);
  assert.equal((widget.match(/class="face-eye"/g) || []).length, 4);
  assert.match(widget, /appendMessage\('user', question\)/);
  assert.match(widget, /const syncMemory = \(memory = \{\}\)/);
  assert.match(widget, /response\?\.value\?\.memory/);
  assert.match(widget, /memory\.enabled === true/);
  assert.match(widget, /showTemporaryExpression\('happy'\)/);
  assert.match(widget, /conversationOverflowY/);
  assert.match(widget, /nestedMessageScrollerCount/);
  assert.doesNotMatch(widget, /role="tablist"|data-pane=/);
  assert.doesNotMatch(widget, /class="message-avatar"|class="result"/);
  assert.doesNotMatch(widget, /class="feature-line"|class="foot"|class="privacy"|class="health"/);
  assert.doesNotMatch(widget, /天气、健康和提问都(?:在同一处|可以直接在这里)完成/);
  assert.doesNotMatch(widget, /AI 驱动 · 本地隐私保护|健康提醒待设置/);
  assert.doesNotMatch(widget, /天气已开启|天气功能已经开启|天气待设置/);
  assert.match(widget, /天气未配置/);
  assert.match(widget, /正在获取天气/);
  assert.doesNotMatch(widget, /\.result \{ max-height|overflow:hidden auto/);
  assert.match(widget, /event\.stopPropagation\(\)/);
  assert.match(widget, /ResizeObserver\(syncHostBox\)/);
  assert.match(widget, /Math\.min\(360, innerWidth - 24\)/);
  assert.match(widget, /问小序天气、健康或其他问题/);
  assert.match(widget, /inputBoundary: 'iframe'/);
  assert.doesNotMatch(widget, /尚未启用/);
  assert.match(styles, /@keyframes companion-face-blink/);
  assert.match(styles, /radial-gradient\(circle at 38% 24%/);
  assert.doesNotMatch(widget, /document\.cookie|localStorage|sessionStorage|innerText/);
  assert.doesNotMatch(widget, /must-not-leak|runtime-secret|weather-secret/);
  assert.doesNotMatch(JSON.stringify(normalized), /must-not-leak|runtime-secret|weather-secret/);
  assert.deepEqual(normalized.memory.messages, [
    { id: "first", role: "user", content: "记住简短回答", status: "complete" },
    { id: "last", role: "assistant", content: "好的", status: "complete" },
  ]);
  assert.equal(recentlyFocused.visualState, "idle");
  assert.equal(recentlyFocused.muted, false);
  assert.equal(longFocused.visualState, "nap");
  assert.equal(longFocused.muted, true);
  assert.equal(wellnessOnly.available, true);
  assert.match(summaryExtractionScript(15_000), /\[data-qiye-companion-host\]/);
  assert.match(preload, /exposeInIsolatedWorld\(COMPANION_WIDGET_WORLD_ID, "qiyeCompanionHost"/);
  assert.match(main, /runtimeTabForWebContentsId\(event\.sender\.id\)/);
  assert.match(main, /companion:page-widget-action/);
  assert.match(main, /const memory = await appendCompanionConversation\(question, value\.answer\);[\s\S]*broadcastCompanionPageWidget\(companionRuntimeService\?\.snapshot\(\), \{ memory \}\);/);
});

test("fullscreen and privacy quiet modes hide the widget while ordinary focus still permits interaction", () => {
  for (const quietReason of ["fullscreen", "screen-sharing", "system-away"]) {
    const value = normalizeCompanionWidgetSnapshot({ settings: { enabled: true }, runtime: { quietReason }, alertMessage: "提醒" });
    assert.equal(value.visible, false, quietReason);
  }
  assert.equal(normalizeCompanionWidgetSnapshot({ runtime: { temporarilyHidden: true } }).visible, false);
  assert.equal(normalizeCompanionWidgetSnapshot({ runtime: { longFocus: true } }).visible, true);
  assert.equal(normalizeCompanionWidgetSnapshot({ runtime: { state: "idle" } }).visible, true);
});

test("production lifecycle stops companion, weather and AI in the 0.5.69 release", () => {
  const main = fs.readFileSync(path.join(ROOT, "electron", "main.cjs"), "utf8");
  const packageJson = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.match(main, /companionRuntimeService\?\.stop\(\)/);
  assert.match(main, /weatherService\?\.stop\(\)/);
  assert.match(main, /companionAIService\?\.cancelAll\(\)/);
  assert.equal(packageJson.version, "0.5.69");
  assert.equal(packageJson.build.appId, "local.qiye.sitehub");
  assert.doesNotMatch(main, /new BrowserWindow\([^)]*companion/is);
});
