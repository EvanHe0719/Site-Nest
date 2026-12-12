const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { backgroundPalette } = require("../../renderer/background-palette.js");
const { createInitialState, updateUiSettingsInState, migrateState } = require("../../electron/state-model.cjs");

test("background color survives state serialization and rejects CSS input", () => {
  const initial = createInitialState();
  const result = updateUiSettingsInState(initial, { backgroundColor: "#E7EDF6" });
  assert.equal(migrateState(JSON.parse(JSON.stringify(result.state))).state.uiSettings.backgroundColor, "#e7edf6");
  assert.equal(updateUiSettingsInState(result.state, { backgroundColor: "red;url(x)" }).uiSettings.backgroundColor, "");
  assert.equal(updateUiSettingsInState(result.state, { backgroundColor: "" }).uiSettings.backgroundColor, "");
  assert.equal(updateUiSettingsInState(result.state, { sessionVisibility: "all" }).uiSettings.backgroundColor, "#e7edf6");
});

test("background renderer applies light selections, softens dark colors and restores defaults", () => {
  const source = fs.readFileSync(require.resolve("../../renderer/app.js"), "utf8");
  const render = source.slice(source.indexOf("function renderBackgroundColor()"), source.indexOf("function bindBackgroundColor()"));
  const properties = new Map();
  const root = { dataset: {}, style: { setProperty: (key, value) => properties.set(key, value), removeProperty: (key) => properties.delete(key) } };
  const context = vm.createContext({ window: { backgroundPalette }, appState: { uiSettings: { backgroundColor: "#e7edf6" } }, document: { documentElement: root }, settingsPanelCard: () => null });
  vm.runInContext(render + "renderBackgroundColor();", context);
  assert.equal(properties.get("--canvas"), "#e7edf6");
  vm.runInContext('appState.uiSettings.backgroundColor = "#000000"; renderBackgroundColor();', context);
  assert.equal(properties.get("--canvas"), "rgb(204, 204, 204)");
  vm.runInContext('appState.uiSettings.backgroundColor = ""; renderBackgroundColor();', context);
  assert.equal(properties.size, 0);
  assert.equal(root.dataset.customBackground, undefined);
});

test("native window controls use the same palette on save, reset and startup", () => {
  const source = fs.readFileSync(require.resolve("../../electron/main.cjs"), "utf8");
  const apply = source.slice(source.indexOf("function applyNativeBackground("), source.indexOf("function createMainWindow()"));
  const colors = [];
  const context = vm.createContext({ backgroundPalette, nativeBackgroundCache: new WeakMap(), process: { platform: "win32" }, cachedState: {}, mainWindow: {
    isDestroyed: () => false,
    setBackgroundColor: (color) => colors.push(color),
    setTitleBarOverlay: ({ color }) => colors.push(color),
  } });
  vm.runInContext(apply, context);
  for (const color of ["#e7edf6", "#e7f1eb", "#f3ebdf", "#eee9f4", "#ffffff", "#000000", "#123456", ""]) {
    const palette = backgroundPalette(color);
    vm.runInContext(`applyNativeBackground({uiSettings:{backgroundColor:${JSON.stringify(color)}}});`, context);
    assert.equal(colors.pop(), palette.overlay);
    assert.equal(colors.pop(), palette.canvas);
    if (palette.custom) {
      const nativeRGB = [1, 3, 5].map((offset) => parseInt(palette.overlay.slice(offset, offset + 2), 16));
      assert.equal(palette.sidebar, `rgb(${nativeRGB.join(", ")})`);
    }
  }
  assert.match(source, /await mirrorCompatibilityState\(normalized\);\s+applyNativeBackground\(normalized\)/);
  assert.match(source, /cachedState = migration.state;\s+applyNativeBackground\(cachedState\)/);
  assert.match(source, /titleBarOverlay: \{\s+color: palette.overlay/);
});
