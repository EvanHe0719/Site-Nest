// Electron can retain a View wrapper after its webContents getter becomes empty.
function liveViewContents(view) {
  try {
    const contents = view?.webContents;
    return contents && !contents.isDestroyed() ? contents : null;
  } catch {
    return null; // Native wrapper may already have been disposed.
  }
}

module.exports = { liveViewContents };
