const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
test("extension popouts create and close in their own session without opening remote URLs", {timeout:40000}, async t => {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-popout-test-"));
  t.after(() => fs.rm(userData, {recursive:true,force:true}));
  const result = await new Promise((resolve, reject) => {
    const child = spawn(require("electron"), [path.resolve(__dirname,"../fixtures/extension-session-routing-probe.cjs")], {
      windowsHide:true, env:{...process.env,QIYE_TEST_USER_DATA:userData}, stdio:["ignore","pipe","pipe"],
    });
    let output = "";
    child.stdout.on("data", chunk => {output += chunk;});
    child.stderr.on("data", chunk => {output += chunk;});
    const timer = setTimeout(() => {child.kill(); reject(new Error("Popout fixture timed out"));},35000);
    child.once("error", error => {clearTimeout(timer);reject(error);});
    child.once("exit", code => {clearTimeout(timer);resolve({code,output});});
  });
  assert.equal(result.code,0,result.output);
  assert.match(result.output,/"extensionSessionRouting"/);
});
