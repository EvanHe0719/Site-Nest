const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { connectCdp } = require('./site-library-bulk-probe.cjs');
const root = path.resolve(__dirname, '../..');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function launchEnglishProbe(profile, artifacts, phase) {
  assert.ok(path.basename(profile).startsWith('qiye-english-'));
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require('electron');
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--inspect=127.0.0.1:0', '--disable-features=CalculateNativeWinOcclusion'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: 'true', QIYE_CAPTURE_WIDTH: '1480', QIYE_CAPTURE_HEIGHT: '920', QIYE_CAPTURE_PATH: '', QIYE_CAPTURE_ROUTE: '', ELECTRON_DISABLE_SECURITY_WARNINGS: 'true' },
  });
  let stderr = '', stdout = '', exited = false, cdp, inspector;
  child.stderr.on('data', value => { stderr += value; }); child.stdout.on('data', value => { stdout += value; });
  const exit = new Promise(resolve => child.once('exit', resolve).once('exit', () => { exited = true; }));
  const watchdog = setTimeout(() => child.kill(), 110000);
  async function close() {
    cdp?.close(); inspector?.close();
    if (!exited) child.kill();
    await Promise.race([exit, pause(5000)]); clearTimeout(watchdog);
    await fs.mkdir(artifacts, { recursive: true });
    await fs.writeFile(path.join(artifacts, `english-${phase}.log`), stdout + stderr);
  }
  try {
    let target, mainURL;
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      assert.equal(exited, false, stderr);
      const browserURL = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)?.[1];
      mainURL = stderr.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (browserURL && mainURL) {
        const targets = await (await fetch(`http://127.0.0.1:${new URL(browserURL).port}/json/list`)).json();
        target = targets.find(item => /renderer[\\/]index\.html/.test(item.url));
        if (target) break;
      }
      await pause(80);
    }
    assert.ok(target && mainURL, stderr);
    cdp = await connectCdp(target.webSocketDebuggerUrl); inspector = await connectCdp(mainURL);
    cdp.on('Runtime.exceptionThrown', ({ exceptionDetails }) => { stderr += `\nRenderer exception: ${exceptionDetails.exception?.description || exceptionDetails.text}\n`; });
    await cdp.call('Runtime.enable');
    const run = async (connection, expression) => {
      const result = await connection.call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
      return result.result?.value;
    };
    const evaluate = expression => run(cdp, expression), inspect = expression => run(inspector, expression);
    const wait = async expression => {
      const end = Date.now() + 15000;
      while (Date.now() < end) { if (await evaluate(expression)) return; await pause(70); }
      throw new Error(`English probe timed out: ${expression}`);
    };
    const click = async selector => {
      await wait(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0;})()`);
      const box = await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();if(!r.width||!r.height)throw Error('Control hidden');return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      await cdp.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...box, button: 'left', clickCount: 1 });
      await cdp.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...box, button: 'left', clickCount: 1 });
    };
    const type = async (selector, text) => {
      await click(selector); await evaluate(`document.querySelector(${JSON.stringify(selector)}).select();true`);
      await cdp.call('Input.insertText', { text });
    };
    const capture = async name => {
      await fs.mkdir(artifacts, { recursive: true });
      const image = await cdp.call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(artifacts, `english-${phase}-${name}.png`), Buffer.from(image.data, 'base64'));
    };
    await wait("typeof appInitialization!=='undefined'"); await evaluate('appInitialization.then(()=>true)');
    await wait("document.readyState==='complete'&&Boolean(window.QiyeEnglishLearning)");
    assert.equal(path.resolve(await inspect("process.mainModule.require('electron').app.getPath('userData')")), path.resolve(profile));
    return { evaluate, inspect, wait, click, type, capture, close, cdp,
      async quit() {
        await inspect("setImmediate(()=>process.mainModule.require('electron').app.quit());true");
        // Node's inspector keeps an otherwise finished Electron process alive.
        inspector.close(); inspector = null;
        const code = await Promise.race([exit, pause(8000).then(() => { throw Error('Draft-safe quit timed out'); })]);
        assert.equal(code, 0);
      },
    };
  } catch (error) { await close(); throw error; }
}
module.exports = { launchEnglishProbe };
