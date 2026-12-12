chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ integrationFixtureInstalled: true });
});

// Synthetic state only; used to verify that extension contexts do not cross sessions.
const observedChanges = { local: [], session: [] };
const globalChanges = [];
let syntheticLockState = "locked";
chrome.storage.onChanged.addListener((_changes, area) => globalChanges.push(area));
for (const area of ["local", "session"]) {
  chrome.storage[area].onChanged.addListener(changes => {
    observedChanges[area].push(...Object.keys(changes));
    if (area === "session" && changes.fixtureLockState) {
      syntheticLockState = changes.fixtureLockState.newValue || "locked";
    }
  });
}
chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (message.command === "fixture-observed-changes") {
    respond({ ...observedChanges, globalChanges, syntheticLockState });
  }
  if (message.command === "fixture-session-write") {
    chrome.storage.local.set({ sessionMarker: message.marker }).then(() => respond(true));
    return true;
  }
  if (message.command === "fixture-session-read") {
    chrome.storage.local.get("sessionMarker").then(value => respond(value.sessionMarker));
    return true;
  }
});
