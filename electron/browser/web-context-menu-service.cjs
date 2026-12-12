function compactSeparators(items) {
  const result = [];
  for (const item of items) {
    if (!item) continue;
    if (item.type === "separator") {
      if (!result.length || result.at(-1)?.type === "separator") continue;
    }
    result.push(item);
  }
  while (result.at(-1)?.type === "separator") result.pop();
  return result;
}

function safeWebUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ""));
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.toString() : "";
  } catch {
    return "";
  }
}

class WebContextMenuService {
  constructor({ Menu, clipboard, actions = {} }) {
    this.Menu = Menu;
    this.clipboard = clipboard;
    this.actions = /** @type {Record<string, (...args: any[]) => any>} */ (actions);
  }

  buildTemplate(webContents, params = {}, context = {}) {
    const pageUrl = safeWebUrl(context.url || webContents.getURL());
    const linkUrl = safeWebUrl(params.linkURL);
    const resourceUrl = safeWebUrl(params.srcURL);
    const mediaType = String(params.mediaType || "none");
    const isMedia = ["image", "audio", "video"].includes(mediaType);
    const isPassword = String(params.inputFieldType || "").toLowerCase() === "password";
    const hasSelection = Boolean(String(params.selectionText || "").trim()) && !isPassword;

    if (params.isEditable) {
      return compactSeparators([
        { label: "撤销", role: "undo", enabled: params.editFlags?.canUndo !== false },
        { label: "重做", role: "redo", enabled: params.editFlags?.canRedo !== false },
        { type: "separator" },
        { label: "剪切", role: "cut", enabled: params.editFlags?.canCut !== false },
        { label: "复制", role: "copy", enabled: params.editFlags?.canCopy !== false },
        { label: "粘贴", role: "paste", enabled: params.editFlags?.canPaste !== false },
        { label: "粘贴为纯文本", role: "pasteAndMatchStyle", enabled: params.editFlags?.canPaste !== false },
        { type: "separator" },
        { label: "全选", role: "selectAll", enabled: params.editFlags?.canSelectAll !== false },
        hasSelection ? { type: "separator" } : null,
        hasSelection
          ? {
              label: "翻译选中文字",
              click: () => this.actions.translateSelection?.({
                text: String(params.selectionText),
                pageUrl,
                context,
                webContents,
                isEditable: true,
                x: params.x,
                y: params.y,
              }),
            }
          : null,
        hasSelection
          ? {
              label: "用 DeepSeek 查询选中文字",
              click: () => this.actions.querySelection?.({
                text: String(params.selectionText),
                pageUrl,
                context,
                webContents,
                isEditable: true,
                x: params.x,
                y: params.y,
              }),
            }
          : null,
      ]);
    }

    if (hasSelection) {
      return compactSeparators([
        { label: "复制", role: "copy" },
        this.actions.customerMenu?.({ text: String(params.selectionText), pageUrl, context }),
        {
          label: "翻译选中文字",
          click: () => this.actions.translateSelection?.({
            text: String(params.selectionText),
            pageUrl,
            context,
            webContents,
            isEditable: false,
            x: params.x,
            y: params.y,
          }),
        },
        {
          label: "用 DeepSeek 查询选中文字",
          click: () => this.actions.querySelection?.({
            text: String(params.selectionText),
            pageUrl,
            context,
            webContents,
            isEditable: false,
            x: params.x,
            y: params.y,
          }),
        },
        { type: "separator" },
        {
          label: "复制页面链接",
          enabled: Boolean(pageUrl),
          click: () => this.clipboard.writeText(pageUrl),
        },
        {
          label: "在外部浏览器打开",
          enabled: Boolean(pageUrl),
          click: () => this.actions.openExternal?.(pageUrl),
        },
      ]);
    }

    if (linkUrl) {
      return compactSeparators([
        { label: "在当前页打开", click: () => this.actions.navigateCurrent?.(linkUrl, context) },
        { label: "在新页签打开", click: () => this.actions.openTab?.(linkUrl, { source: "link", context }) },
        { label: "在外部浏览器打开", click: () => this.actions.openExternal?.(linkUrl) },
        { type: "separator" },
        { label: "复制链接", click: () => this.clipboard.writeText(linkUrl) },
        {
          label: "复制链接文字",
          enabled: Boolean(String(params.linkText || "").trim()),
          click: () => this.clipboard.writeText(String(params.linkText || "")),
        },
      ]);
    }

    if (isMedia) {
      return compactSeparators([
        mediaType === "video"
          ? {
              label: params.mediaFlags?.isShowingPictureInPicture ? "退出画中画" : "开启画中画",
              enabled: params.mediaFlags?.canShowPictureInPicture !== false
                || params.mediaFlags?.isShowingPictureInPicture === true,
              click: () => this.actions.togglePictureInPicture?.({
                webContents,
                context,
                x: params.x,
                y: params.y,
              }),
            }
          : null,
        mediaType === "video"
          ? {
              label: "视频全屏",
              click: () => this.actions.toggleVideoFullscreen?.({
                webContents,
                context,
                x: params.x,
                y: params.y,
              }),
            }
          : null,
        mediaType === "video" ? { type: "separator" } : null,
        { label: "复制资源地址", enabled: Boolean(resourceUrl), click: () => this.clipboard.writeText(resourceUrl) },
        { label: "在新页签打开", enabled: Boolean(resourceUrl), click: () => this.actions.openTab?.(resourceUrl, { source: "media", context }) },
        { label: "在外部浏览器打开", enabled: Boolean(resourceUrl), click: () => this.actions.openExternal?.(resourceUrl) },
        { type: "separator" },
        { label: "检测可下载资源", enabled: Boolean(resourceUrl), click: () => this.actions.inspectResource?.({ url: resourceUrl, mediaType, context }) },
      ]);
    }

    const navigation = webContents.navigationHistory;
    const isLoading = webContents.isLoading();
    return compactSeparators([
      { label: "后退", enabled: Boolean(navigation?.canGoBack()), click: () => this.actions.browserAction?.("back", context) },
      { label: "前进", enabled: Boolean(navigation?.canGoForward()), click: () => this.actions.browserAction?.("forward", context) },
      isLoading
        ? { label: "停止加载", click: () => this.actions.browserAction?.("stop", context) }
        : { label: "重新加载", click: () => this.actions.browserAction?.("reload", context) },
      { type: "separator" },
      {
        label: "复制页面地址",
        enabled: Boolean(pageUrl),
        click: () => this.clipboard.writeText(pageUrl),
      },
      { label: "翻译本页", enabled: Boolean(pageUrl), click: () => this.actions.translatePage?.({ pageUrl, context }) },
      { label: "添加到我的站点", enabled: Boolean(pageUrl), click: () => this.actions.addCurrentPage?.({ pageUrl, context }) },
      { label: "当前页面动作", enabled: Boolean(pageUrl), click: () => this.actions.openPageActions?.({ pageUrl, context }) },
    ]);
  }

  popup(webContents, params, context = {}, ownerWindow) {
    const menu = this.Menu.buildFromTemplate(this.buildTemplate(webContents, params, context));
    menu.popup({ window: ownerWindow || undefined });
  }
}

module.exports = {
  WebContextMenuService,
  compactSeparators,
  safeWebUrl,
};
