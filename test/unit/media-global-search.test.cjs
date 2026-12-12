const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

const source = fs.readFileSync(path.resolve(__dirname, "../../renderer/app.js"), "utf8");
const start = source.indexOf("async function buildGlobalSearchItems(");
const end = source.indexOf("\nfunction renderGlobalSearchItems", start);
assert.ok(start >= 0 && end > start);
const searchSource = source.slice(start, end);

test("recent regular downloads cannot hide matching video and offline search results", async () => {
  const main = fs.readFileSync(path.resolve(__dirname, "../../electron/main.cjs"), "utf8");
  const handlerSource = main.slice(main.indexOf('  ipcMain.handle("search:library"'), main.indexOf('  ipcMain.handle("companion:page-widget-action"'));
  const records = [
    ...Array.from({ length: 5 }, (_, index) => ({ id: `download-${index}`, kind: "download", updatedAt: "2026-09-26T12:00:00.000Z" })),
    { id: "video-match", kind: "video", updatedAt: "2026-09-26T10:00:00.000Z" },
    { id: "offline-match", kind: "offline", updatedAt: "2026-09-26T11:00:00.000Z" },
  ];
  let handler;
  const sender = {};
  vm.runInNewContext(handlerSource, {
    ipcMain: { handle: (_name, callback) => { handler = callback; } }, mainWindow: { webContents: sender },
    getState: async () => ({ browsingHistory: [], uiSettings: { companion: { memory: { enabled: false } } } }),
    queryBrowsingHistory: () => ({ items: [] }),
    getMediaLibraryStore: () => ({ listItems: input => ({ items: records.filter(item => !input.kind || item.kind === input.kind).slice(0, input.limit) }) }),
  });
  const result = await handler({ sender }, { query: "旅行" });
  assert.deepEqual(Array.from(result.media, item => item.id), ["offline-match", "video-match"]);
});

test("global search combines matching local media with existing sources and opens the selected asset", async () => {
  const opened = [];
  const library = { history: [], conversations: [], media: [
    { id: "video-match", kind: "video", title: "海边散步", author: "小林", tags: ["旅行"], sourceUrl: "https://example.test/video" },
    { id: "offline-match", kind: "offline", title: "海边攻略", author: "", tags: [], sourceUrl: "https://guide.test/article" },
  ] };
  const context = vm.createContext({
    dom: { globalSearchInput: { value: "海边" }, globalSearchEngine: { value: "bing" } },
    window: { siteNest: { searchLibrary: async query => { assert.equal(query, "海边"); return library; }, resolveSearchInput: async () => null }, siteNestMediaLibrary: { openItem: (...args) => opened.push(args) } },
    localSearchMatches: () => [{ group: "我的站点", id: "existing-site" }],
    globalResult: (group, id, title, subtitle, source, run) => ({ group, id, title, subtitle, source, run }),
    hostFromUrl: value => new URL(value).hostname,
    searchEngineById: id => ({ id, name: "Bing" }),
  });
  vm.runInContext(searchSource, context);
  const results = await vm.runInContext("buildGlobalSearchItems('海边', 'bing')", context);
  assert.deepEqual(Array.from(results, item => item.group), ["我的站点", "本地视频", "离线网页", "互联网搜索"]);
  assert.equal(results[1].subtitle, "小林 · #旅行");
  assert.equal(results[2].subtitle, "guide.test");
  await results[1].run(); await results[2].run();
  assert.deepEqual(JSON.parse(JSON.stringify(opened)), [["video-match", "video", { query: "海边" }], ["offline-match", "offline", { query: "海边" }]]);
  library.media = Array.from({ length: 12 }, (_, index) => ({ id: `v${index}`, kind: "video", title: "海边", author: "小林" }));
  assert.equal((await vm.runInContext("buildGlobalSearchItems('海边', 'bing')", context)).filter(item => item.group === "本地视频").length, 5);
});
