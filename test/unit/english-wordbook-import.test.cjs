const test = require("node:test");
const assert = require("node:assert/strict");
const { parseWordbook, normalizeWordEntry, IMPORT_LIMITS } = require("../../electron/english/wordbook-import.cjs");

const parse = (text, filename = "我的词书.csv") => parseWordbook(Buffer.from(text), { filename });

test("CSV imports quoted commas, escaped quotes and multiline examples with Chinese headings", () => {
  const parsed = parse('单词,释义,例句,例句翻译,词性,音标\r\nhello,"你好，问候","He said, ""hello"".\nThen he smiled.",他说你好。,int.,/həˈləʊ/\r\n');
  assert.equal(parsed.totalRows, 1);
  assert.equal(parsed.invalidCount, 0);
  assert.deepEqual(parsed.words[0], { word: "hello", meaning: "int. 你好，问候", example: 'He said, "hello".\nThen he smiled.', translation: "他说你好。", phonetic: "/həˈləʊ/" });
  assert.equal(parsed.suggestedName, "我的词书");
  assert.equal(parsed.format, "CSV");
  assert.equal(parsed.encoding, "UTF-8");
  assert.equal(parse("word,meaning,example,translation\nhello,你好,Hello!,你好！").words[0].translation, "你好！");
  assert.equal(parse("word,translation\nhello,你好").words[0].meaning, "你好");
});

test("TSV and TXT preserve short phrases while recognizing supported separators", () => {
  const cases = [
    ["word\tmeaning\nthank you\t谢谢\ncan't\t不能\nwell-known\t著名的", "words.tsv"],
    ["thank you  谢谢\ncan't  不能\nwell-known  著名的", "words.txt"],
    ["thank you 谢谢\ncan't 不能\nwell-known 著名的", "words.txt"],
  ];
  for (const [text, filename] of cases) {
    const result = parse(text, filename);
    assert.equal(result.invalidCount, 0);
    assert.deepEqual(result.words.map(word => word.word), ["thank you", "can't", "well-known"]);
  }
  const entries = parse("apple n. 苹果\nhello greeting", "simple.txt");
  assert.equal(entries.words[0].word, "apple");
  assert.equal(entries.words[0].meaning, "n. 苹果");
  assert.equal(entries.invalidCount, 1, "unmarked English whitespace cannot guess a word/meaning boundary");
  assert.equal(parse("thank  you  谢谢", "spaced.txt").words[0].word, "thank you");
});

test("UTF-8 BOM, UTF-16LE BOM and explicitly invalid UTF-8 GB18030 are decoded", () => {
  const text = "word,meaning\napple,苹果";
  assert.equal(parseWordbook(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text)]), { filename: "bom.csv" }).words[0].meaning, "苹果");
  const utf16 = parseWordbook(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]), { filename: "wide.csv" });
  assert.equal(utf16.words[0].meaning, "苹果");
  assert.equal(utf16.encoding, "UTF-16LE");
  const gb = parseWordbook(Buffer.concat([Buffer.from("apple,"), Buffer.from([0xc6, 0xbb, 0xb9, 0xfb])]), { filename: "legacy.csv" });
  assert.equal(gb.words[0].meaning, "苹果");
  assert.equal(gb.encoding, "GB18030");
  assert.throws(() => parseWordbook(Buffer.from([0xff, 0xfe, 0x61])), /不完整/);
  assert.throws(() => parseWordbook(Buffer.from([0xff, 0xff, 0xff])), /编码/);
});

test("JSON accepts documented and Qwerty entries and retains both pronunciations", () => {
  const words = [{ word: "support", meaning: "支持", example: "We support you.", translation: "我们支持你。", phonetic: "/səˈpɔːt/" },
    { name: "thank you", trans: ["谢谢", "感谢"], usphone: "/θæŋk juː/", ukphone: "/θæŋk juː/" }];
  for (const value of [words, { words }]) {
    const result = parse(JSON.stringify(value), "New-Concept.json");
    assert.equal(result.words.length, 2);
    assert.equal(result.words[1].meaning, "谢谢；感谢");
    assert.equal(result.words[1].phonetic, "美 /θæŋk juː/ · 英 /θæŋk juː/");
    assert.equal(result.words[1].example, "");
    assert.equal(result.words[1].translation, "");
  }
  assert.equal(parse('[{"word":"apple","meaning":123},{"name":"book","trans":["书",{}]}]', "bad.json").invalidCount, 2);
  assert.throws(() => parse('{"entries":[]}', "bad.json"), /words/);
  assert.throws(() => parse("[{}", "bad.json"), /格式/);
});

test("duplicate spellings keep first definitions and report row-level conflicts", () => {
  const result = parse("word,meaning\nApple,苹果\napple,电脑\nthank  you,谢谢\nthank you,感谢\nmissing,\n123,无效");
  assert.equal(result.totalRows, 6);
  assert.equal(result.words.length, 2);
  assert.equal(result.words[0].meaning, "苹果");
  assert.equal(result.duplicateCount, 2);
  assert.equal(result.invalidCount, 2);
  assert.deepEqual(result.issues.map(issue => issue.row), [3, 5, 6, 7]);
  assert.match(result.issues[0].message, /首次释义/);
});

test("import treats content as plain text and rejects markup, executable URLs and unsafe words", () => {
  const entries = [
    { word: "apple", meaning: '<img src=x onerror="alert(1)">' },
    { word: "book", meaning: "书", example: "javascript:alert(1)" },
    { word: "<script>", meaning: "无效" },
    { word: "__proto__", meaning: "无效" },
    { word: "okay", meaning: "<3 喜欢 > 1", example: 'He said "okay" & smiled.' },
    { word: "term", pos: "n." },
    JSON.parse('{"word":"safe","meaning":"安全","__proto__":{"polluted":true}}'),
  ];
  const result = parse(JSON.stringify(entries), "safe.json");
  assert.equal(result.invalidCount, 5);
  assert.deepEqual(result.words.map(word => word.word), ["okay", "safe"]);
  assert.equal({}.polluted, undefined);
  assert.throws(() => normalizeWordEntry({ word: "okay", meaning: "x".repeat(1001) }), /过长/);
  assert.throws(() => normalizeWordEntry({ word: "okay", meaning: "broken\u0000text" }), /控制字符/);
});

test("file and row limits fail before importing any partial oversized book", () => {
  assert.throws(() => parseWordbook(Buffer.alloc(IMPORT_LIMITS.bytes + 1)), /2 MB/);
  assert.throws(() => parseWordbook(Buffer.alloc(0)), /为空/);
  const rows = Array.from({ length: 5001 }, () => "apple,苹果").join("\n");
  assert.throws(() => parse(rows), /5000/);
  assert.equal(parse(rows.split("\n").slice(0, 5000).join("\n")).totalRows, 5000);
  assert.throws(() => parse('word,meaning\napple,"broken'), /未闭合/);
  assert.throws(() => parse('word,meaning\napple,"broken"wrong'), /引号格式/);
});
