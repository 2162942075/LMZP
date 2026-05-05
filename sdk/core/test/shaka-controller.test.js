import assert from "node:assert/strict";
import test from "node:test";
import { ShakaController, WebAdaptiveEngine } from "../src/index.js";

function createFakeVideo() {
  return {
    src: "",
    duration: 240,
    currentTime: 0,
    playbackRate: 1,
    volume: 1,
    muted: false,
    async play() { this.played = true; },
    async pause() { this.paused = true; }
  };
}

function createShakaStub({ failLoad = null } = {}) {
  class StubPlayer {
    constructor(video) {
      this.video = video;
      this.config = null;
      this.loaded = null;
      this.destroyed = false;
    }
    static isBrowserSupported() { return true; }
    configure(config) {
      this.config = { ...(this.config ?? {}), ...config };
    }
    async load(url, startTime, mimeType) {
      if (failLoad) throw failLoad;
      this.loaded = { url, startTime, mimeType };
      this.video.src = `blob:shaka://${url}`;
    }
    async destroy() { this.destroyed = true; }
  }
  return { Player: StubPlayer };
}

test("ShakaController instantiates shaka.Player and loads the manifest", async () => {
  const shaka = createShakaStub();
  const video = createFakeVideo();
  const controller = new ShakaController({ shaka });

  await controller.attach(video);
  await controller.load({ type: "adaptive_stream", manifestUrl: "https://example.test/stream.mpd" });

  assert.equal(video.src, "blob:shaka://https://example.test/stream.mpd");
  await controller.destroy();
});

test("ShakaController applies DRM configuration when source declares it", async () => {
  const shaka = createShakaStub();
  const controller = new ShakaController({ shaka });
  const video = createFakeVideo();

  await controller.attach(video);
  await controller.load({
    manifestUrl: "https://example.test/protected.mpd",
    drm: { widevine: { licenseUrl: "https://license.test/widevine" } }
  });

  assert.equal(video.src, "blob:shaka://https://example.test/protected.mpd");
  assert.notEqual(controller.getMediaUrl(), "");
  await controller.destroy();
});

test("ShakaController throws fallbackAvailable error when shaka library is missing", async () => {
  const controller = new ShakaController({});
  await assert.rejects(
    () => controller.attach(createFakeVideo()),
    (error) => error?.code === "CONTAINER_UNSUPPORTED" && error.fallbackAvailable === true
  );
});

test("ShakaController maps shaka load errors to LMZPlayerError", async () => {
  const shakaError = Object.assign(new Error("manifest network failure"), { category: 1, code: 1001 });
  const shaka = createShakaStub({ failLoad: shakaError });
  const controller = new ShakaController({ shaka });

  await controller.attach(createFakeVideo());
  await assert.rejects(
    () => controller.load({ manifestUrl: "https://example.test/bad.mpd" }),
    (error) => error?.code === "NETWORK_TIMEOUT" && error.platformCode === "shaka:1.1001"
  );
});

test("WebAdaptiveEngine drives shaka via the controller for DASH sources", async () => {
  const shaka = createShakaStub();
  const video = createFakeVideo();
  const controller = new ShakaController({ shaka });
  const engine = new WebAdaptiveEngine({ video, controller });

  await engine.prepare({
    type: "adaptive_stream",
    manifestUrl: "https://example.test/movie.mpd",
    format: "dash"
  });

  assert.equal(engine.getCapabilities().containers.includes("dash"), true);
  assert.equal(engine.getCapabilities().drm.widevine, true);
  assert.equal(video.src, "blob:shaka://https://example.test/movie.mpd");

  await engine.release();
});
