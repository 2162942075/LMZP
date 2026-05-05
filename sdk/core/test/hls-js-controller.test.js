import assert from "node:assert/strict";
import test from "node:test";
import { HlsJsController, WebAdaptiveEngine } from "../src/index.js";

function createFakeVideo({ canPlay = "" } = {}) {
  return {
    src: "",
    duration: 120,
    currentTime: 0,
    playbackRate: 1,
    volume: 1,
    muted: false,
    canPlayType() { return canPlay; },
    async play() { this.played = true; },
    async pause() { this.paused = true; }
  };
}

function createHlsStub() {
  const Events = { MANIFEST_PARSED: "hlsManifestParsed", ERROR: "hlsError" };
  class StubHls {
    static Events = Events;
    static isSupported() { return true; }
    constructor(config) {
      this.config = config;
      this.handlers = new Map();
      this.attached = null;
      this.loaded = null;
      this.destroyed = false;
    }
    on(event, handler) {
      if (!this.handlers.has(event)) this.handlers.set(event, new Set());
      this.handlers.get(event).add(handler);
    }
    off(event, handler) { this.handlers.get(event)?.delete(handler); }
    attachMedia(video) {
      this.attached = video;
      video.src = "blob:mediasource://hls";
    }
    loadSource(url) {
      this.loaded = url;
      queueMicrotask(() => {
        for (const h of this.handlers.get(Events.MANIFEST_PARSED) ?? []) h();
      });
    }
    emitFatal(type, details) {
      for (const h of this.handlers.get(Events.ERROR) ?? []) {
        h(Events.ERROR, { fatal: true, type, details });
      }
    }
    destroy() { this.destroyed = true; }
  }
  return StubHls;
}

test("HlsJsController attaches hls.js, loads manifest and exposes mediasource url", async () => {
  const Hls = createHlsStub();
  const video = createFakeVideo();
  const controller = new HlsJsController({ Hls });

  await controller.attach(video);
  await controller.load({ type: "adaptive_stream", manifestUrl: "https://example.test/playlist.m3u8" });

  assert.equal(controller.getMediaUrl({ manifestUrl: "https://example.test/playlist.m3u8" }), "blob:mediasource://hls");

  await controller.destroy();
});

test("HlsJsController falls back to native HLS when canPlayType reports support", async () => {
  const video = createFakeVideo({ canPlay: "probably" });
  const controller = new HlsJsController({});

  await controller.attach(video);
  await controller.load({ manifestUrl: "https://example.test/native.m3u8" });

  assert.equal(video.src, "https://example.test/native.m3u8");
  await controller.destroy();
});

test("HlsJsController throws fallbackAvailable error when hls.js is missing and native HLS unavailable", async () => {
  const controller = new HlsJsController({});
  await assert.rejects(
    () => controller.attach(createFakeVideo()),
    (error) => error?.code === "CONTAINER_UNSUPPORTED" && error.fallbackAvailable === true
  );
});

test("HlsJsController surfaces fatal hls.js errors as LMZPlayerError", async () => {
  const Hls = createHlsStub();
  const video = createFakeVideo();
  const controller = new HlsJsController({ Hls });

  await controller.attach(video);

  const originalLoadSource = Hls.prototype.loadSource;
  Hls.prototype.loadSource = function (url) {
    this.loaded = url;
    queueMicrotask(() => this.emitFatal("networkError", "manifestLoadError"));
  };

  await assert.rejects(
    () => controller.load({ manifestUrl: "https://example.test/broken.m3u8" }),
    (error) => error?.code === "NETWORK_TIMEOUT"
  );

  Hls.prototype.loadSource = originalLoadSource;
  await controller.destroy();
});

test("WebAdaptiveEngine drives hls.js via the controller end to end", async () => {
  const Hls = createHlsStub();
  const video = createFakeVideo();
  const controller = new HlsJsController({ Hls });
  const engine = new WebAdaptiveEngine({ video, controller });

  await engine.prepare({
    type: "adaptive_stream",
    manifestUrl: "https://example.test/stream.m3u8",
    format: "hls"
  });

  assert.equal(video.src, "blob:mediasource://hls");
  assert.equal(engine.getCapabilities().containers.includes("hls"), true);

  await engine.release();
});
