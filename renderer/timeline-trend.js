(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.QiyeTimelineWaveform = factory();
})(globalThis, function () {
function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function eventMagnitude(event) {
  const level = clamp(Math.trunc(Number(event?.impactLevel) || 1), 1, 5);
  if (event?.impactDirection === "positive") return level;
  if (event?.impactDirection === "negative") return -level;
  return level;
}

function dateParts(value) {
  const match = String(value || "").match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2] || 1),
    day: Number(match[3] || 1),
  };
}

function annualPosition(event, year) {
  const parts = dateParts(event?.startDate);
  if (!parts) return 0;
  if (parts.year < year) return 0;
  if (parts.year > year) return 1;
  const total = daysInMonth(year, parts.month);
  return clamp(((parts.month - 1) + (parts.day - 1) / total) / 12, 0, 1);
}

function monthlyPosition(event, year, month) {
  const parts = dateParts(event?.startDate);
  if (!parts) return 0;
  const total = daysInMonth(year, month);
  if (parts.year < year || (parts.year === year && parts.month < month)) return 0;
  if (parts.year > year || (parts.year === year && parts.month > month)) return 1;
  return clamp((parts.day - 1) / Math.max(1, total - 1), 0, 1);
}

// Smooth only between observations; horizontal controls never overshoot either value.
function trendPath(samples, x, y) {
  return samples.map((point, index) => {
    const px = x(point.position), py = y(point.value);
    if (!index) return `M${px.toFixed(2)},${py.toFixed(2)}`;
    const previous = samples[index - 1];
    const beforeX = x(previous.position), beforeY = y(previous.value);
    const offset = (px - beforeX) / 3;
    return `C${(beforeX + offset).toFixed(2)},${beforeY.toFixed(2)} ${(px - offset).toFixed(2)},${py.toFixed(2)} ${px.toFixed(2)},${py.toFixed(2)}`;
  }).join(" ");
}

function dateAxis(waveform) {
  const { scope, year, month, events } = waveform;
  const count = scope === "month" ? daysInMonth(year, month) : 12;
  return Array.from({ length: count }, (_, index) => ({
    label: scope === "month" ? `${month}/${index + 1}` : `${index + 1} 月`,
    position: scope === "month" ? index / Math.max(1, count - 1) : (index + 0.5) / 12,
    events: events.filter(event => {
      const parts = dateParts(event.startDate);
      if (!parts || parts.year !== year || String(event.startDate).length < 7) return false;
      return scope === "month"
        ? String(event.startDate).length >= 10 && parts.month === month && parts.day === index + 1
        : parts.month === index + 1;
    }),
  }));
}

function buildTimelineWaveform(events, options = {}) {
  const year = Number(options.year) || new Date().getFullYear();
  const month = Number(options.month);
  const scope = options.scope === "month" && month >= 1 && month <= 12 ? "month" : "year";
  const trackId = options.trackId === "work" ? "work" : "personal";
  const filtered = (Array.isArray(events) ? events : [])
    .filter((event) => !event.deletedAt && event.trackId === trackId)
    .filter((event) => {
      const start = dateParts(event.startDate);
      const end = dateParts(event.endDate);
      if (!start) return false;
      if (scope === "year") {
        return start.year === year || (start.year < year && (event.ongoing || (end && end.year >= year)));
      }
      const beforeOrDuring = start.year < year || (start.year === year && start.month <= month);
      const endsAfter = event.ongoing || !end || end.year > year || (end.year === year && end.month >= month);
      return beforeOrDuring && (start.year === year && start.month === month || (event.endDate || event.ongoing) && endsAfter);
    });
  // Connect recorded dates only; duration is metadata, not daily observations.
  const grouped = new Map();
  for (const event of filtered) {
    const key = event.startDate;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(event);
  }
  const clusters = Array.from(grouped.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([key, items]) => {
    const ordered = items.slice().sort((a, b) =>
      Math.abs(eventMagnitude(b)) - Math.abs(eventMagnitude(a)) ||
      String(a.id || "").localeCompare(String(b.id || "")));
    const representative = ordered[0];
    return {
      key, events: ordered,
      position: scope === "month" ? monthlyPosition(representative, year, month) : annualPosition(representative, year),
      value: eventMagnitude(representative),
      direction: representative.impactDirection || "neutral",
    };
  });
  return {
    scope, year, month: scope === "month" ? month : null, trackId,
    events: filtered,
    samples: clusters.map(({ position, value }) => ({ position, value })),
    clusters,
  };
}
return { annualPosition, buildTimelineWaveform, daysInMonth, eventMagnitude, monthlyPosition, dateAxis, trendPath };

});
