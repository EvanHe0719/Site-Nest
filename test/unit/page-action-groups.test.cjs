const test = require("node:test");
const assert = require("node:assert/strict");
const { createInitialState, updateUiSettingsInState, migrateState } = require("../../electron/state-model.cjs");
const { portableState } = require("../../electron/data-safety.cjs");

test("page action group preferences keep only known boolean states through migration and backup", () => {
  const original = createInitialState({ defaultSites: [] });
  const { state } = updateUiSettingsInState(original, { pageActionGroups: { general: true, ticket: false, scripts: "true", url: "private.example", connectors: false } });
  const expected = { general: true, ticket: false, connectors: false };
  assert.deepEqual(state.uiSettings.pageActionGroups, expected);
  assert.deepEqual(migrateState(state).state.uiSettings.pageActionGroups, expected);
  assert.deepEqual(portableState(state).uiSettings.pageActionGroups, expected);
});
