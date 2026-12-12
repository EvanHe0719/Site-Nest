// Per-record causal clocks distinguish concurrent edits from late/out-of-order delivery.
// Wall clocks and a single numeric revision cannot make that distinction across devices.
function normalizeVector(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result = {};
  for (const [key, raw] of Object.entries(value).slice(0, 500)) {
    if (["__proto__", "constructor", "prototype"].includes(key)) continue;
    const count = Number(raw);
    if (key && Number.isSafeInteger(count) && count > 0) result[key] = count;
  }
  return Object.keys(result).length ? result : null;
}

function mergeVectors(...vectors) {
  const merged = {};
  for (const vector of vectors) for (const [key, value] of Object.entries(normalizeVector(vector) || {})) {
    merged[key] = Math.max(merged[key] || 0, value);
  }
  return merged;
}

function nextVector(vector, deviceId, revision = 0) {
  const next = mergeVectors(vector || { legacy: Math.max(1, revision) });
  next[deviceId] = (next[deviceId] || 0) + 1;
  return next;
}

function compareVectors(local, remote) {
  if (!normalizeVector(local) || !normalizeVector(remote)) return "unknown";
  let localNewer = false;
  let remoteNewer = false;
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    if ((local[key] || 0) > (remote[key] || 0)) localNewer = true;
    if ((remote[key] || 0) > (local[key] || 0)) remoteNewer = true;
  }
  return localNewer && remoteNewer ? "concurrent" : localNewer ? "local" : remoteNewer ? "remote" : "equal";
}

module.exports = { normalizeVector, mergeVectors, nextVector, compareVectors };
