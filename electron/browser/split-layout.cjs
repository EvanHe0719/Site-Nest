const SPLIT_GAP = 10;

function splitRatio(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0.25, Math.min(0.75, number)) : 0.5;
}

function splitLayout(bounds, ratio) {
  const gap = Math.min(SPLIT_GAP, Math.max(0, bounds.width - 2));
  const width = Math.max(2, bounds.width - gap);
  const leftWidth = Math.round(width * splitRatio(ratio));
  return {
    left: { ...bounds, width: leftWidth },
    right: { ...bounds, x: bounds.x + leftWidth + gap, width: width - leftWidth },
    divider: { x: bounds.x + leftWidth, y: bounds.y, width: gap, height: bounds.height },
  };
}

function splitMembers(workspace) {
  const split = workspace?.split;
  if (!split || split.leftTabId === split.rightTabId) return [];
  const left = workspace.tabs.get(split.leftTabId), right = workspace.tabs.get(split.rightTabId);
  return left && right && !left.detached && !right.detached ? [left, right] : [];
}

module.exports = { SPLIT_GAP, splitRatio, splitLayout, splitMembers };
