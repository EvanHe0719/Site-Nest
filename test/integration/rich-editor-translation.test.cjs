const test = require("node:test");
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const path = require("node:path");
test("rich editor insertion preserves formatting and input protection without automatic translation scans", {timeout:30000}, async () => {
  const result = await new Promise((resolve,reject)=>{
    const child=spawn(require("electron"),[path.resolve(__dirname,"../fixtures/rich-editor-translation-probe.cjs")],{
      windowsHide:true,env:{...process.env,ELECTRON_DISABLE_SECURITY_WARNINGS:"true"},stdio:["ignore","pipe","pipe"]});
    let output="";
    const timer=setTimeout(()=>{child.kill();reject(new Error("Rich editor fixture timed out"));},25000);
    child.stdout.on("data",chunk=>{output+=chunk;});child.stderr.on("data",chunk=>{output+=chunk;});
    child.once("error",error=>{clearTimeout(timer);reject(error);});
    child.once("exit",code=>{clearTimeout(timer);code===0?resolve(output):reject(new Error(output));});
  });
  assert.match(result,/richEditorProbe/);
});
