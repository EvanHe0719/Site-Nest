(() => {
  const MAX_SOURCE_LENGTH = 120000;
  const MAX_DEPTH = 24;
  const MAX_NODES = 8000;
  const MAX_FORMAT_MARKERS = 2048;
  const MAX_LINE_LENGTH = 8000;
  const entities = Object.freeze({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©", reg: "®", trade: "™", mdash: "—", ndash: "–", hellip: "…", laquo: "«", raquo: "»", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·" });

  function decodeEntities(text) {
    return String(text || "").replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
      if (entity[0] !== "#") return entities[entity] ?? match;
      const hex = entity[1]?.toLowerCase() === "x";
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "�";
    });
  }

  function safeUrl(value) {
    const text = decodeEntities(value).trim();
    if (!text || /[\u0000-\u001f\u007f]/.test(text)) return null;
    try {
      const url = new URL(text);
      return ["https:", "http:"].includes(url.protocol) ? url.href : null;
    } catch { return null; }
  }

  function exceedsParseBudget(source) {
    if (source.length > MAX_SOURCE_LENGTH || /^[ \t]{0,3}(?:>[ \t]*){25}/m.test(source)) return true;
    let markers = 0;
    let lineLength = 0;
    // Bound work before the lexer: repeated list prefixes can be expensive even
    // when the final token tree is small. Keep this scan linear and conservative.
    for (const character of source) {
      if (character === "\n" || character === "\r") lineLength = 0;
      else if (++lineLength > MAX_LINE_LENGTH) return true;
      if ("*_~`[]+-.)>".includes(character) && ++markers > MAX_FORMAT_MARKERS) return true;
    }
    return false;
  }

  function render(container, value, options = {}) {
    const source = String(value ?? "");
    container.classList.add("qiye-markdown");
    container.classList.remove("qiye-markdown--plain");
    let nodeCount = 0;
    const budget = depth => {
      if (depth > MAX_DEPTH || ++nodeCount > MAX_NODES) throw new RangeError("Markdown render limit");
    };
    const node = (tag, className = "") => {
      budget(0);
      const result = document.createElement(tag);
      if (className) result.className = className;
      return result;
    };
    const text = (parent, content) => {
      budget(0);
      parent.append(document.createTextNode(String(content ?? "")));
    };
    const fallback = () => {
      container.classList.add("qiye-markdown--plain");
      container.textContent = source;
      return container;
    };
    const children = (parent, token, depth) => {
      if (Array.isArray(token.tokens)) appendTokens(parent, token.tokens, depth + 1);
      else text(parent, decodeEntities(token.text ?? token.raw ?? ""));
    };

    function link(parent, token, depth, image) {
      const url = safeUrl(token.href);
      const anchor = node(url ? "a" : "span", image ? "qiye-markdown-image-link" : "");
      if (image) text(anchor, `图片：${decodeEntities(token.text) || "查看图片"}`);
      else children(anchor, token, depth);
      if (url) {
        anchor.href = url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        if (typeof options.onLink === "function") anchor.addEventListener("click", event => {
          event.preventDefault();
          options.onLink(url);
        });
      }
      if (token.title) anchor.title = decodeEntities(token.title);
      parent.append(anchor);
    }

    function codeBlock(parent, token) {
      const block = node("div", "qiye-markdown-code");
      const header = node("div", "qiye-markdown-code-heading");
      const language = String(token.lang || "").trim().split(/\s+/)[0].slice(0, 40);
      const label = node("span", "qiye-markdown-code-language");
      text(label, language || "代码");
      const copy = node("button", "qiye-markdown-copy");
      copy.type = "button";
      copy.dataset.copyCode = "";
      copy.setAttribute("aria-label", language ? `复制 ${language} 代码` : "复制代码");
      text(copy, "复制代码");
      const codeText = String(token.text ?? "");
      copy.disabled = typeof options.onCopy !== "function";
      copy.addEventListener("click", () => options.onCopy?.(codeText, copy));
      header.append(label, copy);
      const pre = node("pre");
      pre.tabIndex = 0;
      pre.setAttribute("aria-label", language ? `${language} 代码，可横向滚动` : "代码，可横向滚动");
      const code = node("code");
      text(code, codeText);
      pre.append(code);
      block.append(header, pre);
      parent.append(block);
    }

    function table(parent, token, depth) {
      const wrapper = node("div", "qiye-markdown-table-scroll qiye-table-scroll");
      wrapper.tabIndex = 0;
      wrapper.setAttribute("role", "region");
      wrapper.setAttribute("aria-label", "表格，可横向滚动");
      const result = node("table");
      const head = node("thead");
      const body = node("tbody");
      const row = (target, cells, header) => {
        const tr = node("tr");
        for (const [index, cell] of cells.entries()) {
          const td = node(header ? "th" : "td");
          if (header) td.scope = "col";
          const alignment = token.align?.[index];
          if (["left", "center", "right"].includes(alignment)) td.classList.add(`qiye-markdown-align-${alignment}`);
          children(td, cell, depth);
          tr.append(td);
        }
        target.append(tr);
      };
      row(head, token.header || [], true);
      for (const cells of token.rows || []) row(body, cells, false);
      result.append(head, body);
      wrapper.append(result);
      parent.append(wrapper);
    }

    function appendTokens(parent, tokens, depth) {
      budget(depth);
      for (const token of tokens) {
        budget(depth);
        switch (token.type) {
          case "space": break;
          case "text":
            if (Array.isArray(token.tokens)) children(parent, token, depth);
            else text(parent, decodeEntities(token.raw ?? token.text));
            break;
          case "escape": text(parent, token.text); break;
          // HTML remains visible text. Never parse model output as markup.
          case "html": text(parent, token.raw ?? token.text); break;
          case "def": break;
          case "paragraph": {
            const paragraph = node("p");
            children(paragraph, token, depth);
            parent.append(paragraph);
            break;
          }
          case "heading": {
            const level = Math.min(6, Math.max(3, Number(token.depth || 1) + 2));
            const heading = node(`h${level}`);
            children(heading, token, depth);
            parent.append(heading);
            break;
          }
          case "strong":
          case "em":
          case "del": {
            const inline = node(token.type);
            children(inline, token, depth);
            parent.append(inline);
            break;
          }
          case "codespan": {
            const code = node("code", "qiye-markdown-inline-code");
            text(code, token.text);
            parent.append(code);
            break;
          }
          case "br": parent.append(node("br")); break;
          case "hr": parent.append(node("hr")); break;
          case "blockquote": {
            const quote = node("blockquote");
            children(quote, token, depth);
            parent.append(quote);
            break;
          }
          case "link": link(parent, token, depth, false); break;
          case "image": link(parent, token, depth, true); break;
          case "code": codeBlock(parent, token); break;
          case "list": {
            const list = node(token.ordered ? "ol" : "ul");
            if (token.ordered && Number.isSafeInteger(token.start) && token.start >= 0) list.start = token.start;
            for (const item of token.items || []) {
              const li = node("li", item.task ? "qiye-markdown-task" : "");
              children(li, item, depth);
              list.append(li);
            }
            parent.append(list);
            break;
          }
          case "checkbox": {
            const checkbox = node("input", "qiye-markdown-checkbox");
            checkbox.type = "checkbox";
            checkbox.checked = Boolean(token.checked);
            checkbox.disabled = true;
            checkbox.setAttribute("aria-label", token.checked ? "已完成" : "未完成");
            parent.append(checkbox);
            break;
          }
          case "table": table(parent, token, depth); break;
          default: text(parent, token.raw ?? token.text ?? "");
        }
      }
    }

    if (exceedsParseBudget(source) || typeof window.marked?.lexer !== "function") return fallback();
    try {
      const tokens = window.marked.lexer(source, { gfm: true, breaks: false, pedantic: false });
      const fragment = document.createDocumentFragment();
      appendTokens(fragment, tokens, 0);
      container.replaceChildren(fragment);
      return container;
    } catch { return fallback(); }
  }

  window.QiyeMarkdown = Object.freeze({ render });
})();
