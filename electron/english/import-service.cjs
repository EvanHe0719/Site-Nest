const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { parseWordbook, IMPORT_LIMITS } = require("./wordbook-import.cjs");

const NCE_FILE = encodeURIComponent("新概念英语第一册（新版）.csv");
const SOURCES = Object.freeze([
  { id: "nce-one-csv", title: "新概念英语第一册 · CSV 词表", format: "CSV",
    url: `https://github.com/busiyiworld/maimemo-export/blob/main/exported/translation/${NCE_FILE}`,
    description: "第三方整理，已验证文件格式。部分释义缺失或不准确，请对照教材校对。",
    instructions: "打开页面，点击 Download raw file 下载 CSV；回到栖页选择“导入单词本”。预览会列出空释义、重复和不支持的词条。" },
  { id: "nce-reference", title: "新东方 · 新概念第一册词汇参考", format: "网页参考",
    url: "https://mtoutiao.xdf.cn/newconcept/202001/11021090.html",
    description: "教学机构整理的词汇表，可对照核查基础中文释义。",
    instructions: "这是网页参考，不能直接导入网页或 PDF。需要整理时，使用栖页 CSV 模板填写单词与释义，再导入。" },
  { id: "qwerty-json", title: "Qwerty Learner · 更多 JSON 词库", format: "JSON",
    url: "https://github.com/RealKai42/qwerty-learner/tree/master/public/dicts",
    description: "支持该项目的 name / trans 数组格式，可选择适合自己的英语词库。",
    instructions: "选择一个 JSON 文件并点击 Download raw file。下载后在栖页导入；每个文件最多 2 MB、5000 条，超出时先拆分。" },
]);
const TEMPLATE = "\uFEFF单词,释义,例句,例句翻译,音标\r\nhello,你好,Hello!,你好！,\r\nthank you,谢谢你,Thank you for your help.,谢谢你的帮助。,\r\n";

function createEnglishImportService({ dialog, getStore, ownerWindow, shell, now = Date.now }) {
  const pending = new Map();
  const choosing = new Set();
  const maxAge = 30 * 60 * 1000;
  return {
    async choose(ownerId) {
      if (choosing.has(ownerId)) throw new Error("词书选择窗口已经打开。");
      choosing.add(ownerId);
      try {
        const result = await dialog.showOpenDialog(ownerWindow(ownerId), { title: "导入单词本", properties: ["openFile"],
          filters: [{ name: "单词本（CSV、TSV、TXT、JSON）", extensions: ["csv", "tsv", "txt", "json"] }] });
        if (result.canceled || !result.filePaths?.[0]) return { cancelled: true };
        if (!ownerWindow(ownerId)) return { cancelled: true };
        const file = result.filePaths[0];
        if (![".csv", ".tsv", ".txt", ".json"].includes(path.extname(file).toLowerCase())) throw new Error("请选择 CSV、TSV、TXT 或 JSON；Excel 请先另存为 CSV UTF-8。");
        let bytes, handle;
        try {
          handle = await fs.open(file, "r");
          const info = await handle.stat();
          if (!info.isFile() || info.size > IMPORT_LIMITS.bytes) throw new Error("词书文件不能超过 2 MB，请拆分后导入。");
          const buffer = Buffer.alloc(IMPORT_LIMITS.bytes + 1);
          let count = 0;
          while (count < buffer.length) {
            const read = await handle.read(buffer, count, buffer.length - count, null);
            if (!read.bytesRead) break;
            count += read.bytesRead;
          }
          bytes = buffer.subarray(0, count);
        } finally { await handle?.close(); }
        const preview = parseWordbook(bytes, { filename: path.basename(file) });
        if (!ownerWindow(ownerId)) return { cancelled: true };
        const token = randomUUID();
        pending.set(ownerId, { token, words: preview.words, createdAt: now() });
        return { ...preview, token };
      } finally { choosing.delete(ownerId); }
    },
    confirm(ownerId, input) {
      const value = pending.get(ownerId);
      if (!value || input?.token !== value.token || now() - value.createdAt > maxAge) {
        pending.delete(ownerId);
        throw new Error("导入预览已过期，请重新选择词书。");
      }
      // Keep the token until the next selection so a lost IPC response can be retried safely.
      return getStore().importWordbook({ name: input.name, words: value.words, requestId: value.token });
    },
    async template(ownerId) {
      const result = await dialog.showSaveDialog(ownerWindow(ownerId), { title: "保存单词本模板", defaultPath: "栖页单词本模板.csv",
        filters: [{ name: "CSV UTF-8", extensions: ["csv"] }] });
      if (result.canceled || !result.filePath) return { cancelled: true };
      await fs.writeFile(result.filePath, TEMPLATE, "utf8");
      return { saved: true };
    },
    sources: () => SOURCES.map(value => ({ ...value })),
    async openSource(id) {
      const source = SOURCES.find(value => value.id === id);
      if (!source) throw new Error("词表来源不可用，请重新打开来源列表。");
      await shell.openExternal(source.url);
      return { opened: true };
    },
    clearOwner(ownerId) { pending.delete(ownerId); },
  };
}
module.exports = { createEnglishImportService, SOURCES, TEMPLATE };
