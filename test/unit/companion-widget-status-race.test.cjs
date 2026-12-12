const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { CompanionRuntimeService } = require('../../electron/companion/runtime-service.cjs');
const { normalizeCompanionWidgetSnapshot } = require('../../electron/companion/page-widget.cjs');

const main = fs.readFileSync(path.resolve(__dirname, '../../electron/main.cjs'), 'utf8');
const start = main.indexOf('  ipcMain.handle("companion:page-widget-action",');
const end = main.indexOf('  ipcMain.handle("companion:ask",', start);
assert.ok(start >= 0 && end > start, 'Actual page widget IPC handler must be loaded');

for (const action of ['status', 'weather.refresh']) {
  for (const fullscreen of [true, false]) {
    test(`${action} samples current fullscreen at reply time after delayed service status (${fullscreen ? 'enter' : 'exit'})`, async () => {
      const context = { fullscreen: !fullscreen, foreground: true };
      const runtime = new CompanionRuntimeService({ settings: { enabled: true, wellness: { enabled: false } },
        getContext: () => context, getIdleSeconds: () => 0 });
      runtime.tick();
      let handler, releaseAI, enteredAI;
      const entered = new Promise(resolve => { enteredAI = resolve; });
      const delayed = new Promise(resolve => { releaseAI = resolve; });
      const sender = { id: 123, mainFrame: {}, getURL: () => 'https://example.test/video' };
      const tab = { workspaceId: 'personal', view: { webContents: sender } };
      const scope = vm.createContext({
        ipcMain: { handle: (_name, callback) => { handler = callback; } },
        runtimeTabForWebContentsId: id => id === sender.id ? tab : null,
        isSafeWebUrl: () => true,
        initializeCompanionRuntime: async () => runtime,
        initializeWeatherService: async () => ({ status: () => ({ configured: false }), refresh: async () => {} }),
        getCompanionAIServices: () => ({ ai: { status: () => { enteredAI(); return delayed; } } }),
        companionPageWidgetSnapshot: value => normalizeCompanionWidgetSnapshot({ runtime: value, settings: { enabled: true } }),
        companionMemorySnapshot: () => ({ enabled: false }), cachedState: {},
        publicCompanionAIError: error => ({ message: error.message }),
      });
      vm.runInContext(main.slice(start, end), scope);
      const response = handler({ sender, senderFrame: sender.mainFrame }, { action });
      await entered;
      // This is the same change a native fullscreen event samples and broadcasts
      // while the widget's older status request is waiting for AI configuration.
      context.fullscreen = fullscreen; runtime.tick();
      releaseAI({ configured: false });
      const result = await response;
      assert.equal(result.ok, true);
      assert.equal(result.value.visible, !fullscreen, 'A late status reply must not undo the newer fullscreen state');
      assert.equal(result.value.quietReason, fullscreen ? 'fullscreen' : '');
    });
  }
}
