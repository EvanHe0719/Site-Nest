const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { connectCdp } = require('./site-library-bulk-probe.cjs');
const { EXTENSION_ID } = require('../../electron/bookmarks/bridge.cjs');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function launchChromeBookmarkProbe(profile, extensionPath) {
  assert.ok(path.basename(profile).startsWith('qiye-chrome-bookmarks-'), 'Only isolated Chrome profiles are allowed');
  assert.ok(process.env.QIYE_TEST_CHROME_EXE, 'Use Chrome for Testing, never a live user profile');
  const child = spawn(process.env.QIYE_TEST_CHROME_EXE, [
    `--user-data-dir=${profile}`, `--load-extension=${extensionPath}`, `--disable-extensions-except=${extensionPath}`,
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    `chrome-extension://${EXTENSION_ID}/popup.html`,
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '', exited = false, cdp;
  child.stderr.on('data', data => { stderr += data; });
  const exit = new Promise(resolve => child.once('exit', () => { exited = true; resolve(); }));
  const close = async () => {
    try { if (cdp && !exited) await cdp.call('Browser.close'); } catch { /* Browser closes the CDP transport first. */ }
    cdp?.close(); await Promise.race([exit, pause(3000)]);
    if (!exited) { child.kill(); await Promise.race([exit, pause(2000)]); }
  };
  try {
    let target;
    for (const deadline = Date.now() + 20000; Date.now() < deadline;) {
      assert.equal(exited, false, stderr);
      const endpoint = stderr.match(/DevTools listening on (ws:\/\/\S+)/)?.[1];
      if (endpoint) {
        const targets = await (await fetch(`http://127.0.0.1:${new URL(endpoint).port}/json/list`)).json();
        target = targets.find(item => item.type === 'page' && item.url === `chrome-extension://${EXTENSION_ID}/popup.html`);
        if (target) break;
      }
      await pause(80);
    }
    assert.ok(target, `Extension popup did not load: ${stderr}`);
    cdp = await connectCdp(target.webSocketDebuggerUrl);
    const evaluate = async expression => {
      const result = await cdp.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
      return result.result?.value;
    };
    for (const end = Date.now() + 1000; Date.now() < end;) {
      if (await evaluate('Boolean(globalThis.chrome?.runtime?.id)')) break;
      await pause(80);
    }
    // Chrome can resolve an initial extension URL before unpacked extensions finish loading.
    if (!await evaluate('globalThis.chrome?.runtime?.id')) {
      await cdp.call('Page.navigate', {url:`chrome-extension://${EXTENSION_ID}/popup.html`});
      await pause(500);
    }
    const actualId = await evaluate('globalThis.chrome?.runtime?.id');
    if (!actualId) {
      await cdp.call('Page.navigate', {url:'chrome://extensions/'}); await pause(700);
      throw new Error(JSON.stringify(await evaluate('new Promise(r=>chrome.developerPrivate.getExtensionsInfo({},rows=>r(rows.map(({id,state,disableReasons,manifestErrors,runtimeErrors})=>({id,state,disableReasons,manifestErrors,runtimeErrors})))))')) + stderr);
    }
    assert.equal(actualId, EXTENSION_ID);
    return { evaluate, close, cdp,
      sync: () => evaluate("chrome.runtime.sendMessage({type:'sync'})"),
      tree: () => evaluate("chrome.bookmarks.getTree()"),
      async capture(file) { const shot = await cdp.call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(file, Buffer.from(shot.data, 'base64')); },
    };
  } catch (error) { await close(); throw error; }
}
module.exports = { launchChromeBookmarkProbe, pause };
