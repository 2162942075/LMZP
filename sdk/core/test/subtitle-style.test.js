import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeSubtitleStyle,
  subtitleStyleToCueCss,
  subtitleStyleToWebVttCueSettings
} from "../src/index.js";

test("normalizeSubtitleStyle merges defaults", () => {
  const style = normalizeSubtitleStyle({ color: "#ff0" });

  assert.equal(style.color, "#ff0");
  assert.equal(style.fontSize, "20px");
});

test("subtitleStyleToCueCss serializes cue CSS", () => {
  const css = subtitleStyleToCueCss({
    fontSize: "24px",
    color: "#00ff00",
    backgroundColor: "rgba(0,0,0,0.8)"
  });

  assert.ok(css.includes("video::cue"));
  assert.ok(css.includes("font-size: 24px;"));
  assert.ok(css.includes("color: #00ff00;"));
  assert.ok(css.includes("background-color: rgba(0,0,0,0.8);"));
});

test("subtitleStyleToWebVttCueSettings serializes positioning settings", () => {
  const settings = subtitleStyleToWebVttCueSettings({
    positionPercent: 20,
    linePercent: 105,
    sizePercent: "75%",
    align: "start"
  });

  assert.equal(settings, "position:20% line:100% size:75% align:start");
});
