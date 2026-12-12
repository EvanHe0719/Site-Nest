const path = require("node:path");

const IMPORT_LIMITS = Object.freeze({ bytes: 2 * 1024 * 1024, rows: 5000, books: 30, totalWords: 50000 });
const FIELD_LIMITS = Object.freeze({ word: 100, meaning: 1000, example: 2500, translation: 2500, phonetic: 250 });
const aliases = new Map();
for (const [field, names] of Object.entries({
  word: ["word", "name", "english", "term", "单词", "英文", "英语", "词汇", "词语", "词条"],
  meaning: ["meaning", "meanings", "definition", "translation", "trans", "中文", "中文释义", "中文意思", "释义", "意思", "含义", "翻译"],
  example: ["example", "sentence", "example sentence", "例句", "英文例句"],
  translation: ["exampletranslation", "example translation", "sentence translation", "例句翻译", "例句中文", "例句译文"],
  phonetic: ["phonetic", "phonetics", "pronunciation", "ipa", "音标", "发音"],
  usphone: ["usphone", "us phonetic", "美式音标", "美音"],
  ukphone: ["ukphone", "uk phonetic", "英式音标", "英音"],
  pos: ["pos", "part of speech", "词性"],
})) for (const name of names) aliases.set(name.toLowerCase().replace(/[\s_-]+/g, ""), field);

function normalizedWord(value) { return value.normalize("NFKC").replace(/[’‘]/g, "'").trim().replace(/\s+/g, " ").toLowerCase(); }
function cleanText(value, field) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new Error(`${field === "word" ? "单词" : "字段"}需要使用文本`);
  const text = value.replace(/\r\n?/g, "\n").trim();
  if (text.length > FIELD_LIMITS[field]) throw new Error("单条词汇内容过长");
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw new Error("字段包含无法识别的控制字符");
  if (/<\/?[a-z][^>]*>/i.test(text) || /(?:javascript|vbscript)\s*:|data\s*:\s*text\/html/i.test(text)) throw new Error("字段包含 HTML 或可执行链接，请先转换为纯文本");
  return text;
}
function normalizeWordEntry(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("词汇记录格式无效");
  const word = cleanText(input.word, "word").normalize("NFKC").replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  if (!/^[A-Za-z]+(?:[ '\-][A-Za-z]+)*$/.test(word)) throw new Error("单词仅支持英文字母、空格、撇号和连字符");
  const meaning = cleanText(input.meaning, "meaning");
  if (!meaning) throw new Error("缺少中文或文字释义");
  return { word, meaning, example: cleanText(input.example, "example"), translation: cleanText(input.translation, "translation"), phonetic: cleanText(input.phonetic, "phonetic") };
}
function decode(bytes) {
  if (!Buffer.isBuffer(bytes) && !(bytes instanceof Uint8Array)) throw new Error("请选择本地词书文件");
  const buffer = Buffer.from(bytes);
  if (buffer.length > IMPORT_LIMITS.bytes) throw new Error("词书文件不能超过 2 MB，请拆分后导入");
  if (!buffer.length) throw new Error("词书文件为空");
  if (buffer[0] === 0xff && buffer[1] === 0xfe) {
    if ((buffer.length - 2) % 2) throw new Error("UTF-16 文件不完整，请重新保存");
    try { return { text: new TextDecoder("utf-16le", { fatal: true }).decode(buffer.subarray(2)), encoding: "UTF-16LE" }; }
    catch { throw new Error("UTF-16 文件无法读取，请另存为 UTF-8"); }
  }
  try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(buffer), encoding: "UTF-8" }; }
  catch {
    try { return { text: new TextDecoder("gb18030", { fatal: true }).decode(buffer), encoding: "GB18030" }; }
    catch { throw new Error("文件编码无法识别，请另存为 UTF-8"); }
  }
}
function parseDelimited(text, delimiter) {
  const rows = [];
  let fields = [], field = "", quoted = false, closed = false, line = 1, rowLine = 1;
  const push = () => { fields.push(field); field = ""; closed = false; };
  const row = () => {
    push();
    if (fields.some(value => value.trim())) rows.push({ row: rowLine, fields });
    fields = []; rowLine = line + 1;
    if (rows.length > IMPORT_LIMITS.rows + 1) throw new Error("一次最多导入 5000 条词汇，请拆分文件");
  };
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index++; }
      else if (char === '"') { quoted = false; closed = true; }
      else { field += char; if (char === "\n") line++; }
    } else if (char === '"' && !field.trim() && !closed) { field = ""; quoted = true; }
    else if (char === delimiter) push();
    else if (char === "\n") { row(); line++; }
    else if (closed && !/\s/.test(char)) throw new Error(`第 ${line} 行的 CSV 引号格式不正确`);
    else if (!closed) field += char;
  }
  if (quoted) throw new Error("CSV 引号未闭合，请检查后重新导入");
  if (field || fields.length || closed) row();
  return rows;
}
function txtRows(text) {
  const rows = [];
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    let fields;
    if (line.includes("\t")) fields = line.split("\t");
    else if (/ {2,}/.test(line)) {
      fields = line.split(/ {2,}/);
      const meaningIndex = fields.findIndex(value => /^(?:(?:n|v|vi|vt|adj|adv|prep|pron|conj|interj|int|num|art|aux)\.\s*)?[\u3400-\u9fff]/i.test(value));
      if (meaningIndex > 1) fields = [fields.slice(0, meaningIndex).join(" "), ...fields.slice(meaningIndex)];
    }
    else {
      const match = line.match(/^(.*?)\s+((?:(?:n|v|vi|vt|adj|adv|prep|pron|conj|interj|int|num|art|aux)\.\s*)?[\u3400-\u9fff].*)$/i);
      fields = match ? [match[1], match[2]] : [line];
    }
    rows.push({ row: index + 1, fields });
  });
  return rows;
}
function fromFields(fields, headers) {
  const output = Object.create(null);
  for (let index = 0; index < fields.length; index++) {
    const key = headers[index];
    if (key && output[key] === undefined) output[key] = fields[index];
  }
  return mappedEntry(output);
}
function mappedEntry(input) {
  const output = Object.create(null);
  for (const field of ["word", "meaning", "example", "translation", "phonetic"]) output[field] = input[field];
  if (input.pos !== undefined && typeof input.pos !== "string") throw new Error("词性需要使用文本");
  if (input.pos?.trim()) {
    if (typeof output.meaning !== "string" || !output.meaning.trim()) throw new Error("缺少中文或文字释义");
    output.meaning = `${input.pos.trim()} ${output.meaning}`;
  }
  if (!output.phonetic) {
    for (const field of ["usphone", "ukphone"]) if (input[field] !== undefined && typeof input[field] !== "string") throw new Error("音标需要使用文本");
    output.phonetic = [input.usphone?.trim() && `美 ${input.usphone.trim()}`, input.ukphone?.trim() && `英 ${input.ukphone.trim()}`].filter(Boolean).join(" · ");
  }
  return normalizeWordEntry(output);
}
function fromJSON(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("词汇记录格式无效");
  const mapped = Object.create(null);
  for (const field of ["word", "meaning", "example", "translation", "phonetic", "pos", "usphone", "ukphone"]) if (Object.hasOwn(input, field)) mapped[field] = input[field];
  if (mapped.word === undefined && Object.hasOwn(input, "name")) mapped.word = input.name;
  if (mapped.meaning === undefined && Object.hasOwn(input, "trans")) {
    if (!Array.isArray(input.trans) || !input.trans.every(item => typeof item === "string")) throw new Error("trans 释义需要使用文本数组");
    mapped.meaning = input.trans.join("；");
  }
  return mappedEntry(mapped);
}

function parseWordbook(buffer, { filename = "词书" } = {}) {
  const { text: raw, encoding } = decode(buffer);
  const text = raw.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const extension = path.extname(String(filename)).toLowerCase();
  let format, rows, transform;
  if (extension === ".json" || /^[\s]*[\[{]/.test(text)) {
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw new Error("JSON 词书格式不正确"); }
    const values = Array.isArray(parsed) ? parsed : parsed && Object.hasOwn(parsed, "words") ? parsed.words : null;
    if (!Array.isArray(values)) throw new Error("JSON 需要是词汇数组，或包含 words 数组的对象");
    rows = values.map((value, index) => ({ row: index + 1, value }));
    transform = row => fromJSON(row.value); format = "JSON";
  } else {
    const firstLine = text.split("\n").find(line => line.trim()) || "";
    if (extension === ".csv") { format = "CSV"; rows = parseDelimited(text, ","); }
    else if (extension === ".tsv" || firstLine.includes("\t")) { format = "TSV"; rows = parseDelimited(text, "\t"); }
    else if (firstLine.includes(",") && extension !== ".txt") { format = "CSV"; rows = parseDelimited(text, ","); }
    else { format = "TXT"; rows = txtRows(text); }
    let headers = ["word", "meaning", "example", "translation", "phonetic"];
    if (rows.length) {
      const candidate = rows[0].fields.map(value => aliases.get(value.trim().toLowerCase().replace(/[\s_-]+/g, "")));
      if (candidate.filter(field => field === "meaning").length > 1) {
        rows[0].fields.forEach((value, index) => { if (value.trim().toLowerCase() === "translation") candidate[index] = "translation"; });
      }
      if (candidate.includes("word") && candidate.includes("meaning")) { headers = candidate; rows.shift(); }
    }
    transform = row => fromFields(row.fields, headers);
  }
  if (rows.length > IMPORT_LIMITS.rows) throw new Error("一次最多导入 5000 条词汇，请拆分文件");
  const words = [], issues = [], seen = new Set();
  let invalidCount = 0, duplicateCount = 0;
  for (const row of rows) {
    try {
      const word = transform(row), key = normalizedWord(word.word);
      if (seen.has(key)) {
        duplicateCount++;
        if (issues.length < 100) issues.push({ row: row.row, message: "同一文件中单词重复，保留首次释义，其余跳过" });
      } else { seen.add(key); words.push(word); }
    } catch (error) {
      invalidCount++;
      if (issues.length < 100) issues.push({ row: row.row, message: error.message });
    }
  }
  const suggestedName = path.basename(String(filename), path.extname(String(filename))).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60) || "导入词书";
  return { words, totalRows: rows.length, invalidCount, duplicateCount, issues, suggestedName, format, encoding };
}

module.exports = { parseWordbook, normalizeWordEntry, normalizedWord, IMPORT_LIMITS };
