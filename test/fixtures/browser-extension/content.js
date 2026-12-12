document.documentElement.dataset.qiyeExtensionFixture = "content-script-ran";
chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message.command !== "fixture-page-session") return;
  chrome.runtime.sendMessage({ command: "fixture-session-read" }).then(respond);
  return true;
});
