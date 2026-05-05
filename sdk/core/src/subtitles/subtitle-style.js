export const defaultSubtitleStyle = Object.freeze({
  fontSize: "20px",
  color: "#ffffff",
  backgroundColor: "rgba(0, 0, 0, 0.55)",
  textShadow: "0 1px 2px rgba(0, 0, 0, 0.85)",
  positionPercent: 50,
  linePercent: 90,
  sizePercent: 90,
  align: "center"
});

export function normalizeSubtitleStyle(style = {}) {
  return {
    ...defaultSubtitleStyle,
    ...removeUndefined(style)
  };
}

export function subtitleStyleToCueCss(style = {}) {
  const normalized = normalizeSubtitleStyle(style);
  const declarations = [
    ["font-size", normalized.fontSize],
    ["color", normalized.color],
    ["background-color", normalized.backgroundColor],
    ["text-shadow", normalized.textShadow],
    ["font-family", normalized.fontFamily],
    ["font-weight", normalized.fontWeight],
    ["line-height", normalized.lineHeight]
  ]
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([name, value]) => `  ${name}: ${value};`)
    .join("\n");

  return `video::cue {\n${declarations}\n}`;
}

export function subtitleStyleToWebVttCueSettings(style = {}) {
  const normalized = normalizeSubtitleStyle(style);
  const settings = [
    ["position", toPercent(normalized.positionPercent)],
    ["line", toPercent(normalized.linePercent)],
    ["size", toPercent(normalized.sizePercent)],
    ["align", normalized.align]
  ]
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([name, value]) => `${name}:${value}`);

  return settings.join(" ");
}

function toPercent(value) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "string" && value.endsWith("%")) return value;
  const number = Number(value);
  if (Number.isNaN(number)) return undefined;
  return `${Math.max(0, Math.min(100, number))}%`;
}

function removeUndefined(value) {
  return Object.fromEntries(
    Object.entries(value).filter(([, entryValue]) => entryValue !== undefined)
  );
}
