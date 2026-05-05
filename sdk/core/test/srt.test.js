import assert from "node:assert/strict";
import test from "node:test";
import { formatWebVttTime, parseSrt, parseSrtTimestamp, srtToWebVtt } from "../src/index.js";

const sampleSrt = `1
00:00:01,000 --> 00:00:03,500
Hello world

2
00:00:04,000 --> 00:00:05,250
Second line
More text`;

test("parseSrtTimestamp parses SRT time", () => {
  assert.equal(parseSrtTimestamp("01:02:03,456"), 3_723_456);
});

test("formatWebVttTime formats milliseconds", () => {
  assert.equal(formatWebVttTime(3_723_456), "01:02:03.456");
});

test("parseSrt parses cues", () => {
  const cues = parseSrt(sampleSrt);

  assert.equal(cues.length, 2);
  assert.deepEqual(cues[0], {
    startMs: 1000,
    endMs: 3500,
    text: "Hello world"
  });
  assert.equal(cues[1].text, "Second line\nMore text");
});

test("srtToWebVtt converts SRT to WebVTT", () => {
  const webVtt = srtToWebVtt(sampleSrt);

  assert.ok(webVtt.startsWith("WEBVTT"));
  assert.ok(webVtt.includes("00:00:01.000 --> 00:00:03.500"));
  assert.ok(webVtt.includes("Second line\nMore text"));
});

test("srtToWebVtt applies subtitle delay", () => {
  const webVtt = srtToWebVtt(sampleSrt, { delayMs: 500 });

  assert.ok(webVtt.includes("00:00:01.500 --> 00:00:04.000"));
});

test("srtToWebVtt writes cue settings onto cue timing lines", () => {
  const webVtt = srtToWebVtt(sampleSrt, {
    cueSettings: "position:45% line:85% size:80% align:start"
  });

  assert.ok(webVtt.includes("00:00:01.000 --> 00:00:03.500 position:45% line:85% size:80% align:start"));
  assert.ok(webVtt.includes("00:00:04.000 --> 00:00:05.250 position:45% line:85% size:80% align:start"));
});
