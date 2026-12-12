(function (root) {
  // Both the DOM and native window controls must use exactly the same blend.
  function backgroundPalette(color = "") {
    if (!/^#[0-9a-f]{6}$/i.test(color)) {
      return { custom: false, canvas: "#f3f2ee", sidebar: "#f8f7f4", overlay: "#f8f7f4" };
    }
    const channels = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16));
    const blend = (amount) => channels.map((value) => Math.round(value + (255 - value) * amount));
    const rgb = (values) => `rgb(${values.join(", ")})`;
    const dark = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 < 180;
    const sidebar = blend(dark ? 0.9 : 0.35);
    return {
      custom: true,
      canvas: dark ? rgb(blend(0.8)) : color.toLowerCase(),
      sidebar: rgb(sidebar),
      overlay: `#${sidebar.map((value) => value.toString(16).padStart(2, "0")).join("")}`,
    };
  }
  if (typeof module === "object" && module.exports) module.exports = { backgroundPalette };
  else root.backgroundPalette = backgroundPalette;
})(globalThis);
