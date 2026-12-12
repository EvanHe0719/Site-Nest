const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function englishWindowProbe(mainProbe, kind, artifacts) {
  const locate = `process.mainModule.require('electron').BrowserWindow.getAllWindows().find(w=>{try{const u=new URL(w.webContents.getURL());return /english-window\\.html$/.test(u.pathname)&&u.searchParams.get('mode')===${JSON.stringify(kind)};}catch{return false;}})`;
  const native = expression => mainProbe.inspect(`(async()=>{const win=${locate};if(!win)throw Error('Practice window missing');return ${expression};})()`);
  const exists = () => mainProbe.inspect(`Boolean(${locate})`);
  const evaluate = expression => native(`win.webContents.executeJavaScript(${JSON.stringify(expression)},true)`);
  const waitNative = async expression => {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      if (await exists() && await native(expression)) return;
      await pause(60);
    }
    throw new Error(`Independent English native state timed out: ${expression}`);
  };
  const wait = async expression => {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      if (await exists() && await evaluate(expression)) return;
      await pause(60);
    }
    throw new Error(`Independent English window timed out: ${expression}`);
  };
  const click = async selector => {
    await wait(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0;})()`);
    const box = await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();if(!r.width||!r.height)throw Error('Control hidden');return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()`);
    await native(`(()=>{win.focus();win.webContents.focus();win.webContents.sendInputEvent({type:'mouseDown',...${JSON.stringify(box)},button:'left',clickCount:1});win.webContents.sendInputEvent({type:'mouseUp',...${JSON.stringify(box)},button:'left',clickCount:1});return true;})()`);
  };
  return {
    exists, evaluate, native, wait, waitNative, click,
    async type(selector, text) {
      await click(selector);
      await evaluate(`document.querySelector(${JSON.stringify(selector)}).select();true`);
      await native(`win.webContents.insertText(${JSON.stringify(text)}).then(()=>true)`);
    },
    async capture(name) {
      await fs.mkdir(artifacts, { recursive: true });
      const base64 = await native("win.webContents.capturePage().then(image=>image.toPNG().toString('base64'))");
      assert.ok(base64);
      await fs.writeFile(path.join(artifacts, `english-window-${kind}-${name}.png`), Buffer.from(base64, "base64"));
    },
  };
}

module.exports = { englishWindowProbe };
