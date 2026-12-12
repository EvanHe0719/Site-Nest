(function () {
  "use strict";
  const status = document.getElementById("englishWindowStatus");
  function showStatus(message, state = "error") {
    status.textContent = message;
    status.dataset.state = state;
    status.hidden = false;
  }
  window.siteNest.onEnglishWindowCloseBlocked?.(value => showStatus(value?.reason || "草稿尚未保存，请保存后再关闭。"));
  window.englishWindowReady = (async () => {
    try {
      const context = await window.siteNest.getEnglishWindowContext();
      if (!window.QiyeEnglishLearning?.openContext) throw new Error("练习模块未加载。");
      await window.QiyeEnglishLearning.openContext({ ...context, standalone: true });
      const title = { spelling: "单词拼写", sentence: "英语造句", email: "邮件练习" }[context.kind] || "英语练习";
      document.title = `${title} · 栖页`;
      if (context.recovered) showStatus("练习窗口已恢复，可继续已保存的草稿；崩溃前未保存的输入无法恢复。", "info");
      return true;
    } catch {
      showStatus("英语练习未能加载。请关闭此窗口，再从栖页重新打开。");
      return false;
    }
  })();
})();
