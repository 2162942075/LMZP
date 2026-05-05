export function parseSrt(input) {
  return String(input)
    .replace(/^\uFEFF/, "")
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((block) => parseSrtBlock(block.trim()))
    .filter(Boolean);
}

export function srtToWebVtt(input, options = {}) {
  const delayMs = options.delayMs ?? 0;
  const cueSettings = options.cueSettings ?? "";
  const cues = parseSrt(input);
  return [
    "WEBVTT",
    "",
    ...cues.flatMap((cue) => [
      [
        `${formatWebVttTime(cue.startMs + delayMs)} --> ${formatWebVttTime(cue.endMs + delayMs)}`,
        cueSettings
      ].filter(Boolean).join(" "),
      cue.text,
      ""
    ])
  ].join("\n");
}

export function parseSrtTimestamp(value) {
  const match = String(value).trim().match(/^(\d{1,2}):(\d{2}):(\d{2}),(\d{3})$/);
  if (!match) {
    throw new Error(`Invalid SRT timestamp: ${value}`);
  }

  const [, hours, minutes, seconds, milliseconds] = match;
  return Number(hours) * 3_600_000
    + Number(minutes) * 60_000
    + Number(seconds) * 1000
    + Number(milliseconds);
}

export function formatWebVttTime(milliseconds) {
  const safe = Math.max(0, Math.floor(milliseconds));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${String(millis).padStart(3, "0")}`;
}

function parseSrtBlock(block) {
  if (!block) return null;

  const lines = block.split("\n");
  if (lines.length < 2) return null;

  const timeLineIndex = lines.findIndex((line) => line.includes("-->"));
  if (timeLineIndex < 0) return null;

  const [start, end] = lines[timeLineIndex].split("-->").map((part) => part.trim());
  const text = lines.slice(timeLineIndex + 1).join("\n").trim();
  if (!text) return null;

  return {
    startMs: parseSrtTimestamp(start),
    endMs: parseSrtTimestamp(end),
    text
  };
}

function pad(value) {
  return String(value).padStart(2, "0");
}
