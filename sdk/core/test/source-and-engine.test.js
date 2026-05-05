import assert from "node:assert/strict";
import test from "node:test";
import { FakeEngine, LMZPlayer, PlayerErrorCode, SourceResolver, supportsSource } from "../src/index.js";

class FlakyPrepareEngine extends FakeEngine {
  attempts = 0;

  async prepare(source) {
    this.attempts += 1;
    if (this.attempts === 1) {
      throw new Error("temporary prepare failure");
    }

    return super.prepare(source);
  }
}

test("source resolver validates remote url source", async () => {
  const resolver = new SourceResolver();

  await assert.rejects(
    () => resolver.resolve({ type: "remote_url" }),
    /requires url/
  );
});

test("source resolver resolves cloud drive source through adapter", async () => {
  const resolver = new SourceResolver({
    cloudDriveAdapters: [{
      provider: "demo",
      async getFileMetadata(fileId) {
        return { fileId, mimeType: "video/mp4", revision: "r1" };
      },
      async getPlayableUrl(fileId) {
        return { url: `https://cdn.example.test/${fileId}.mp4`, cacheKey: `cdn:${fileId}` };
      },
      getStableContentId(file) {
        return `cloud:demo:${file.fileId}:${file.revision}`;
      }
    }]
  });

  const resolved = await resolver.resolve({
    type: "cloud_drive",
    provider: "demo",
    fileId: "file-1"
  });

  assert.equal(resolved.contentId, "cloud:demo:file-1:r1");
  assert.equal(resolved.engineSource.type, "remote_url");
  assert.equal(resolved.engineSource.url, "https://cdn.example.test/file-1.mp4");
});

test("source resolver accepts web local file source with blob uri", async () => {
  const resolver = new SourceResolver();

  const resolved = await resolver.resolve({
    type: "local_file",
    uri: "blob:https://example.test/local-video",
    fileId: "local-video",
    displayName: "local.mp4",
    mimeType: "video/mp4"
  });

  assert.equal(resolved.engineSource.type, "local_file");
  assert.equal(resolved.engineSource.uri, "blob:https://example.test/local-video");
  assert.equal(resolved.contentId, "local:local-video::");
});

test("supportsSource allows local blob uri without extension", () => {
  assert.equal(
    supportsSource({ containers: ["mp4"] }, { type: "local_file", uri: "blob:https://example.test/local-video" }),
    true
  );
});

test("supportsSource checks inferred container extension", () => {
  assert.equal(
    supportsSource({ containers: ["mp4"] }, { type: "remote_url", url: "https://example.test/video.mp4" }),
    true
  );
  assert.equal(
    supportsSource({ containers: ["mp4"] }, { type: "remote_url", url: "https://example.test/video.avi" }),
    false
  );
});

test("player selects a compatible engine during prepare", async () => {
  const mp4Engine = new FakeEngine({
    capabilities: {
      containers: ["mp4"],
      videoCodecs: [],
      audioCodecs: [],
      subtitleFormats: [],
      hdr: {},
      drm: {},
      features: {}
    }
  });
  mp4Engine.name = "mp4-engine";

  const mkvEngine = new FakeEngine({
    capabilities: {
      containers: ["mkv"],
      videoCodecs: [],
      audioCodecs: [],
      subtitleFormats: [],
      hdr: {},
      drm: {},
      features: {}
    }
  });
  mkvEngine.name = "mkv-engine";

  const player = new LMZPlayer({ engines: [mkvEngine, mp4Engine] });
  await player.setSource({ type: "remote_url", url: "https://example.test/movie.mp4" });
  await player.prepare();

  assert.equal(player.getState().engine, "mp4-engine");
  await player.release();
});

test("player rejects prepare when no engine is compatible", async () => {
  const engine = new FakeEngine({
    capabilities: {
      containers: ["mp4"],
      videoCodecs: [],
      audioCodecs: [],
      subtitleFormats: [],
      hdr: {},
      drm: {},
      features: {}
    }
  });

  const player = new LMZPlayer({ engine });
  await player.setSource({ type: "remote_url", url: "https://example.test/movie.avi" });

  await assert.rejects(() => player.prepare(), /No compatible engine/);
  assert.equal(player.getState().state, "failed");
});

test("player emits error event when prepare fails", async () => {
  const engine = new FakeEngine({
    capabilities: {
      containers: ["mp4"],
      videoCodecs: [],
      audioCodecs: [],
      subtitleFormats: [],
      hdr: {},
      drm: {},
      features: {}
    }
  });
  const player = new LMZPlayer({ engine });
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.setSource({ type: "remote_url", url: "https://example.test/movie.avi" });
  await assert.rejects(() => player.prepare(), /No compatible engine/);

  assert.equal(events.some((event) => event.type === "error"), true);
  assert.equal(events.find((event) => event.type === "error").error.code, "CODEC_UNSUPPORTED");
});

test("player can switch source after playing", async () => {
  const player = new LMZPlayer({ engine: new FakeEngine({ durationMs: 90_000 }) });

  await player.setSource({ type: "remote_url", url: "https://example.test/one.mp4" });
  await player.prepare();
  await player.play();
  await player.seek(30_000);
  await player.setSource({ type: "remote_url", url: "https://example.test/two.mp4" });

  assert.equal(player.getState().state, "idle");
  assert.equal(player.getState().positionMs, 0);
  assert.equal(player.getState().source.url, "https://example.test/two.mp4");

  await player.prepare();
  assert.equal(player.getState().state, "ready");
});

test("player can recover from failed prepare by setting a new source", async () => {
  const engine = new FakeEngine({
    capabilities: {
      containers: ["mp4"],
      videoCodecs: [],
      audioCodecs: [],
      subtitleFormats: [],
      hdr: {},
      drm: {},
      features: {}
    }
  });

  const player = new LMZPlayer({ engine });
  await player.setSource({ type: "remote_url", url: "https://example.test/bad.avi" });
  await assert.rejects(() => player.prepare(), /No compatible engine/);
  assert.equal(player.getState().state, "failed");
  assert.ok(player.getState().error);

  await player.setSource({ type: "remote_url", url: "https://example.test/good.mp4" });
  assert.equal(player.getState().state, "idle");
  assert.equal(player.getState().error, null);

  await player.prepare();
  assert.equal(player.getState().state, "ready");
});

test("player can retry a failed prepare with the same source", async () => {
  const engine = new FlakyPrepareEngine({ durationMs: 60_000 });
  const player = new LMZPlayer({ engine });
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.setSource({ type: "remote_url", url: "https://example.test/retry.mp4" });
  await assert.rejects(() => player.prepare(), /temporary prepare failure/);

  assert.equal(player.getState().state, "failed");
  assert.equal(player.getState().error.message, "temporary prepare failure");

  await player.retry();

  assert.equal(player.getState().state, "ready");
  assert.equal(player.getState().error, null);
  assert.equal(engine.attempts, 2);
  assert.equal(events.some((event) => event.type === "retry_started"), true);

  await player.release();
});

test("player retry requires an existing source", async () => {
  const player = new LMZPlayer();

  await assert.rejects(
    () => player.retry(),
    (error) => error.code === PlayerErrorCode.INVALID_STATE
  );

  await player.release();
});

test("player transitions to failed when engine emits an error event", async () => {
  const listeners = [];
  const engine = {
    name: "error-stub",
    getCapabilities() {
      return {
        containers: ["mp4"],
        videoCodecs: [],
        audioCodecs: [],
        subtitleFormats: [],
        hdr: {},
        drm: {},
        features: {}
      };
    },
    onEvent(listener) {
      listeners.push(listener);
      return { unsubscribe() {} };
    },
    async prepare() {
      listeners.forEach((listener) => listener({
        type: "error",
        error: { code: "NETWORK_TIMEOUT", message: "timeout", retryable: true }
      }));
    },
    async play() {},
    async pause() {},
    async stop() {},
    async seek() {},
    async setRate() {},
    async setVolume() {},
    async setMuted() {},
    async setVideoFitMode() {},
    async selectTrack() {},
    async setSurface() {},
    async release() {}
  };

  const player = new LMZPlayer({ engine });
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.setSource({ type: "remote_url", url: "https://example.test/error.mp4" });
  await assert.rejects(() => player.prepare(), /timeout/);

  assert.equal(player.getState().state, "failed");
  assert.equal(player.getState().error.code, "NETWORK_TIMEOUT");
  assert.equal(events.some((event) => event.type === "error"), true);

  await player.release();
});
