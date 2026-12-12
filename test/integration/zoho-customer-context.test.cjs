const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { connectCdp } = require("../fixtures/site-library-bulk-probe.cjs");
const root = path.resolve(__dirname, "../..");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test("Zoho company extraction reads only visible contact-card company fields and follows SPA changes", { timeout: 60000 }, async () => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "qiye-zoho-company-"));
  const server = http.createServer((request, response) => {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end("<!doctype html><html><body><div id='fixture'></div></body></html>");
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const executable = process.env.QIYE_TEST_PACKAGED_EXE || require("electron");
  const child = spawn(executable, [...(process.env.QIYE_TEST_PACKAGED_EXE ? [] : [root]), "--inspect=127.0.0.1:0"], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, QIYE_TEST_USER_DATA: profile, QIYE_ALLOW_TEST_CONCURRENT_INSTANCE: "true", QIYE_CAPTURE_PATH: "", QIYE_CAPTURE_ROUTE: "", ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
  });
  let stderr = "", exited = false, inspector;
  child.stderr.on("data", value => { stderr += value; });
  child.stdout.on("data", () => {});
  const exit = new Promise(resolve => child.once("exit", code => { exited = true; resolve(code); }));
  const watchdog = setTimeout(() => child.kill(), 55000);
  try {
    let url;
    const deadline = Date.now() + 18000;
    while (Date.now() < deadline && !url) {
      assert.equal(exited, false, stderr);
      url = stderr.match(/Debugger listening on (ws:\/\/[^\s]+)/)?.[1];
      if (!url) await pause(60);
    }
    assert.ok(url, "Isolated Electron inspector must be available");
    inspector = await connectCdp(url);
    const inspect = async expression => {
      const result = await inspector.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      assert.ok(!result.exceptionDetails, result.exceptionDetails?.exception?.description);
      return result.result?.value;
    };
    await inspect("process.mainModule.require('electron').app.whenReady().then(()=>true)");
    assert.equal(path.resolve(await inspect("process.mainModule.require('electron').app.getPath('userData')")), path.resolve(profile));
    await inspect(`(async()=>{const {BrowserWindow}=process.mainModule.require('electron');globalThis.__qiyeCompanyFixture=new BrowserWindow({show:false,width:900,height:900,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true}});await globalThis.__qiyeCompanyFixture.loadURL(${JSON.stringify(origin)});return true;})()`);
    const run = async html => {
      await inspect(`globalThis.__qiyeCompanyFixture.webContents.executeJavaScript(${JSON.stringify(`document.getElementById('fixture').innerHTML=${JSON.stringify(html)};true`)})`);
      return inspect("globalThis.__qiyeCompanyFixture.webContents.executeJavaScript(process.mainModule.require(process.mainModule.require('node:path').join(process.mainModule.require('electron').app.getAppPath(),'electron/sites/zoho-customer-context.cjs')).buildZohoCustomerContextScript())");
    };
    const company = "皮纳瑞罗自行车（上海）有限公司";
    const card = body => `<section><div class='panel-heading'><h3>联系人信息</h3></div><div>${body}</div></section>`;
    const account = name => `<a href='/accounts/details/169'>${name}</a>`;
    const displayed = await run(card(`<strong>Yuqing Lin</strong>${account(company)}<p>nobody@example.invalid</p><p>18616562763</p>`) + "<article>其他公司邮件签名有限公司</article>");
    assert.deepEqual(displayed, { status: "detected", name: company, candidates: [company] });
    assert.equal(JSON.stringify(displayed).includes("example.invalid"), false);

    assert.deepEqual(await run(card("<strong>联系人</strong><p>none@example.invalid</p>") + "<article><a>正文里的公司有限公司</a></article>"), { status: "missing", candidates: [] });
    assert.deepEqual(await run("<div><div><div>联系人信息</div><p>测试联系人</p></div><div><h3>主要信息</h3><a href='/accounts/2'>工单正文公司</a></div></div>"), { status: "missing", candidates: [] });
    assert.deepEqual(await run("<div><div style='width:300px'><div>联系人信息</div><p>测试联系人</p></div><div><a href='/accounts/2'>宽页面正文公司</a></div></div>"), { status: "missing", candidates: [] });
    assert.deepEqual(await run(card("<article><a href='/accounts/2'>引用的公司</a></article><blockquote>邮件公司有限公司</blockquote>")), { status: "missing", candidates: [] });
    assert.equal((await run(`<div style='width:300px'><div class='heading'><span>联系人信息</span></div><div>${account(company)}</div></div>`)).name, company);
    assert.equal((await run(`<section><button><span>联系人信息</span></button><div>${account(company)}</div></section>`)).name, company);
    assert.equal((await run(card(account(company)) + "<main>" + "<span>普通工单段落</span>".repeat(15000) + "</main>")).name, company);
    assert.equal((await run(card("<a href='/accounts/169'>ACME</a>"))).name, "ACME");
    assert.equal((await run(card("<span data-field='accountName'>明示客户</span>"))).name, "明示客户");
    assert.equal((await run(card("<a href='javascript:void(0)'>法科达拉（上海）高分子材料有限公司</a>"))).name, "法科达拉（上海）高分子材料有限公司");

    const hidden = "<div style='display:none'><a href='/accounts/99'>隐藏公司</a></div><a aria-hidden='true' href='/accounts/98'>旧客户</a><input value='输入公司有限公司'><textarea>草稿公司有限公司</textarea><div contenteditable='true'>编辑公司有限公司</div>";
    assert.deepEqual(await run(card(hidden + account(company))), { status: "detected", name: company, candidates: [company] });
    assert.deepEqual(await run(card(hidden)), { status: "missing", candidates: [] });

    const ambiguous = await run(card(account("第一家公司") + account("第二家公司")));
    assert.equal(ambiguous.status, "ambiguous");
    assert.deepEqual(ambiguous.candidates.sort(), ["第一家公司", "第二家公司"].sort());
    assert.equal(Object.hasOwn(ambiguous, "name"), false);

    const normalized = await run(card(account(company) + account("皮纳瑞罗自行车 (上海) 有限公司")));
    assert.equal(normalized.status, "detected");
    assert.equal(normalized.candidates.length, 1);
    assert.equal((await run(card(account("新客户有限公司")))).name, "新客户有限公司", "Same document is rescanned after SPA contact replacement");
    assert.deepEqual(await run("<section style='display:none'><h3>联系人信息</h3><a href='/accounts/1'>隐藏联系人公司</a></section><article>正文公司有限公司</article>"), { status: "missing", candidates: [] });
    const multiple = await run(card(account("左侧客户有限公司")) + card(account("另外客户有限公司")));
    assert.equal(multiple.status, "ambiguous");
    assert.equal(multiple.candidates.length, 2);
    await inspect("globalThis.__qiyeCompanyFixture.destroy();true");
  } finally {
    inspector?.close();
    if (!exited) child.kill();
    await Promise.race([exit, pause(5000)]);
    clearTimeout(watchdog);
    await new Promise(resolve => server.close(resolve));
    const artifacts = process.env.QIYE_TEST_ARTIFACT_DIR;
    if (artifacts) { await fs.mkdir(artifacts, { recursive: true }); await fs.writeFile(path.join(artifacts, "zoho-company-fixture.log"), stderr); }
    assert.equal(path.dirname(path.resolve(profile)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(profile).startsWith("qiye-zoho-company-"));
    await fs.rm(profile, { recursive: true, force: true });
  }
});
