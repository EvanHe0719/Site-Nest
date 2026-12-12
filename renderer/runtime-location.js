(() => {
  // Bind before app.js detaches settings cards into its section registry.
  const version = document.getElementById("runtimeVersionDisplay");
  const directory = document.getElementById("runtimeExecutableDirectory");
  const button = document.getElementById("openRuntimeDirectoryButton");
  const status = document.getElementById("runtimeLocationStatus");
  if (!version || !directory || !button || !status) return;
  const api = window.siteNest;
  const retry = document.createElement("button");
  retry.type = "button"; retry.className = "text-button"; retry.textContent = "重试读取程序位置";
  retry.id = "retryRuntimeLocationButton"; retry.dataset.actionId = "system.runtime-retry"; retry.hidden = true;
  status.after(retry);
  let loading = false;
  button.disabled = true;

  button.addEventListener("click", async () => {
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    status.textContent = "正在打开程序目录…";
    try {
      const result = await api.openRuntimeDirectory();
      if (!result?.ok) throw new Error(result?.error || "无法打开程序目录");
      status.textContent = "已打开当前运行版本的程序目录。";
    } catch (error) {
      status.textContent = window.QiyeErrorFeedback.describe(error, { fallback: "程序目录打开未完成", nextStep: "请点击“打开程序目录”重试" });
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  });

  async function load() {
    if (loading) return;
    loading = true; retry.disabled = true; button.disabled = true;
    retry.setAttribute("aria-busy", "true");
    status.textContent = "正在读取程序位置…";
    try {
      if (!api?.getRuntimeLocation || !api?.openRuntimeDirectory) throw new Error("当前版本无法读取程序位置");
      const location = await api.getRuntimeLocation();
      if (!location?.version || !location?.directory) throw new Error("无法读取程序位置");
      version.textContent = `${location.version}${location.development ? " · 开发运行" : ""}`;
      directory.textContent = location.directory;
      directory.title = location.executablePath;
      status.textContent = location.development
        ? "当前由 Electron 开发环境运行，目录指向正在使用的 Electron 程序。"
        : "更新后请完全退出旧版本（包括托盘），再通过固定入口“启动栖页”打开新版。";
      button.disabled = false;
      retry.hidden = true;
    } catch (error) {
      version.textContent = "读取失败";
      directory.textContent = "暂时无法读取程序目录";
      directory.removeAttribute("title");
      status.textContent = window.QiyeErrorFeedback.describe(error, { fallback: "程序位置读取失败", nextStep: "请点击“重试读取程序位置”" });
      retry.hidden = false;
    } finally {
      loading = false; retry.disabled = false; retry.removeAttribute("aria-busy");
    }
  }
  retry.addEventListener("click", () => void load());
  void load();
})();
