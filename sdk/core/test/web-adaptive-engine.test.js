import assert from "node:assert/strict";
import test from "node:test";
import { LMZPlayer, WebAdaptiveEngine } from "../src/index.js";
import { registerEngineContractTests } from "../testkit/index.js";

function createFakeVideo() {
  return {
    src: "",
    duration: 180,
    currentTime: 0,
    playbackRate: 1,
    volume: 1,
    muted: false,
    async play() {
      this.played = true;
    },
    async pause() {
      this.paused = true;
    }
  };
}

function createController(overrides = {}) {
  return {
    calls: [],
    capabilities: { containers: ["hls", "m3u8"] },
    async attach(video) {
      this.calls.push(["attach", video]);
    },
    async load(source) {
      this.calls.push(["load", source.manifestUrl]);
    },
    getMediaUrl(source) {
      return `blob:${source.manifestUrl}`;
    },
    async destroy() {
      this.calls.push(["destroy"]);
    },
    ...overrides
  };
}

registerEngineContractTests(
  "WebAdaptiveEngine",
  () => new WebAdaptiveEngine({ video: createFakeVideo(), controller: createController() }),
  { source: { type: "adaptive_stream", manifestUrl: "https://example.test/stream.m3u8", format: "hls" } }
);

test("web adaptive engine delegates adaptive stream loading to controller", async () => {
  const video = createFakeVideo();
  const controller = createController();
  const engine = new WebAdaptiveEngine({ video, controller });

  await engine.prepare({
    type: "adaptive_stream",
    manifestUrl: "https://example.test/stream.m3u8",
    format: "hls"
  });

  assert.equal(controller.calls[0][0], "attach");
  assert.equal(controller.calls[0][1], video);
  assert.deepEqual(controller.calls[1], ["load", "https://example.test/stream.m3u8"]);
  assert.equal(video.src, "blob:https://example.test/stream.m3u8");

  await engine.release();
  assert.deepEqual(controller.calls.at(-1), ["destroy"]);
});

test("player selects web adaptive engine for hls source", async () => {
  const engine = new WebAdaptiveEngine({
    video: createFakeVideo(),
    controller: createController()
  });

  const player = new LMZPlayer({ engine });
  await player.setSource({
    type: "adaptive_stream",
    manifestUrl: "https://example.test/stream.m3u8",
    format: "hls"
  });
  await player.prepare();

  assert.equal(player.getState().engine, "web-adaptive");
  await player.release();
});

test("default web adaptive engine does not advertise hls or dash without a real controller", () => {
  const engine = new WebAdaptiveEngine({ video: createFakeVideo() });
  const capabilities = engine.getCapabilities();

  assert.equal(capabilities.containers.includes("hls"), false);
  assert.equal(capabilities.containers.includes("dash"), false);
  assert.equal(capabilities.containers.includes("m3u8"), false);
  assert.equal(capabilities.containers.includes("mpd"), false);
});

test("controller capabilities are merged into engine capabilities", () => {
  const controller = createController({
    capabilities: { containers: ["dash", "mpd"], drm: { widevine: true } }
  });
  const engine = new WebAdaptiveEngine({ video: createFakeVideo(), controller });
  const capabilities = engine.getCapabilities();

  assert.deepEqual(capabilities.containers.sort(), ["dash", "mpd"]);
  assert.equal(capabilities.drm.widevine, true);
});
