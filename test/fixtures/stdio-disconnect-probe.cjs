if (process.env.QIYE_STDIO_GUARD !== "disabled") require("../../electron/stdio-guard.cjs").installStdioGuards();
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
app.setPath("userData", process.env.QIYE_TEST_USER_DATA);
app.whenReady().then(() => {
  const win = new BrowserWindow({ show: false });
  console.log("PIPE_PROBE_READY");
  setTimeout(() => {
    console.log("late stdout after launcher disconnect");
    console.error("late stderr after launcher disconnect");
    process.emitWarning("extension load warning after launcher disconnect");
    setTimeout(() => {
      fs.writeFileSync(process.env.QIYE_STDIO_RESULT, JSON.stringify({ alive: !win.isDestroyed() }));
      win.destroy();
      app.exit(0);
    }, 300);
  }, 600);
});
