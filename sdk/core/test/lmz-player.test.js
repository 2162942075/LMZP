import assert from "node:assert/strict";
import test from "node:test";
import { FakeEngine, LMZPlayer, MemoryProgressStore } from "../src/index.js";

const source = {
  type: "remote_url",
  url: "https://example.test/video.mp4",
  cacheKey: "asset-1"
};

function createEventEngine() {
  const listeners = [];
  return {
    name: "event-engine",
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
    emit(event) {
      listeners.forEach((listener) => listener(event));
    },
    async prepare() {
      this.emit({ type: "prepared", durationMs: 120_000 });
      this.emit({ type: "tracks_changed", tracks: [] });
    },
    async play() {
      this.emit({ type: "first_frame_rendered", renderTimeMs: 1 });
    },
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
}

test("player prepares and plays through fake engine", async () => {
  const player = new LMZPlayer({ engine: new FakeEngine({ durationMs: 120_000 }) });
  const events = [];
  player.onEvent((event) => events.push(event.type));

  await player.setSource(source);
  await player.prepare();
  await player.play();

  const state = player.getState();
  assert.equal(state.state, "playing");
  assert.equal(state.durationMs, 120_000);
  assert.deepEqual(state.selectedTrackIds, ["v-1080p", "a-main", "s-off"]);
  assert.ok(events.includes("prepared"));
  assert.ok(events.includes("first_frame_rendered"));

  await player.release();
});

test("player saves and resumes progress", async () => {
  const progressStore = new MemoryProgressStore();

  const first = new LMZPlayer({ progressStore, engine: new FakeEngine({ durationMs: 120_000 }) });
  await first.setSource(source);
  await first.prepare();
  await first.seek(45_000);
  await first.pause();
  await first.release();

  const second = new LMZPlayer({ progressStore, engine: new FakeEngine({ durationMs: 120_000 }) });
  await second.setSource(source);
  await second.prepare();

  assert.equal(second.getState().positionMs, 45_000);
  await second.release();
});

test("player restores saved playback preferences during prepare", async () => {
  const progressStore = new MemoryProgressStore();
  const tracks = [
    { id: "v-1080p", type: "video", label: "1080p", selected: true },
    { id: "a-main", type: "audio", label: "Main", selected: true },
    { id: "s-off", type: "subtitle", label: "Off", selected: true },
    { id: "s-zh", type: "subtitle", label: "Chinese", selected: false }
  ];

  const firstEngine = new FakeEngine({ durationMs: 120_000, tracks });
  const first = new LMZPlayer({ progressStore, engine: firstEngine });
  await first.setSource(source);
  await first.prepare();
  await first.setRate(1.5);
  await first.setSubtitleDelay(800);
  await first.selectTrack("s-zh");
  await first.seek(45_000);
  await first.pause();
  await first.release();

  const secondEngine = new FakeEngine({ durationMs: 120_000, tracks });
  const second = new LMZPlayer({ progressStore, engine: secondEngine });
  await second.setSource(source);
  await second.prepare();

  assert.equal(second.getState().positionMs, 45_000);
  assert.equal(second.getState().rate, 1.5);
  assert.equal(second.getState().subtitleDelayMs, 800);
  assert.deepEqual(second.getState().selectedTrackIds, ["v-1080p", "a-main", "s-zh"]);
  assert.equal(secondEngine.rate, 1.5);
  assert.equal(secondEngine.subtitleDelayMs, 800);

  await second.release();
});

test("player handles playlist next and previous", async () => {
  const player = new LMZPlayer();
  await player.setPlaylist([
    { contentId: "one", source: { type: "remote_url", url: "https://example.test/one.mp4" } },
    { contentId: "two", source: { type: "remote_url", url: "https://example.test/two.mp4" } }
  ]);

  assert.equal(player.getState().playlist.index, 0);
  await player.next();
  assert.equal(player.getState().playlist.index, 1);
  assert.equal(player.getState().source.url, "https://example.test/two.mp4");
  await player.previous();
  assert.equal(player.getState().playlist.index, 0);

  await player.release();
});

test("player delegates track selection to engine", async () => {
  const player = new LMZPlayer({
    engine: new FakeEngine({
      tracks: [
        { id: "v-720p", type: "video", label: "720p", selected: true },
        { id: "v-1080p", type: "video", label: "1080p", selected: false },
        { id: "a-main", type: "audio", label: "Main", selected: true }
      ]
    })
  });

  await player.setSource(source);
  await player.prepare();
  await player.selectTrack("v-1080p");

  assert.deepEqual(player.getState().selectedTrackIds, ["v-1080p", "a-main"]);
  await player.release();
});

test("release is terminal", async () => {
  const player = new LMZPlayer();
  await player.release();

  await assert.rejects(() => player.setSource(source), /released/);
});

test("commands that require prepared source reject in idle state", async () => {
  const player = new LMZPlayer();

  await assert.rejects(() => player.pause(), /requires a prepared source/);
  await assert.rejects(() => player.seek(1000), /requires a prepared source/);
  await assert.rejects(() => player.selectTrack("a-main"), /requires a prepared source/);

  await player.release();
});

test("getProgress exposes persisted progress for current source", async () => {
  const player = new LMZPlayer({ engine: new FakeEngine({ durationMs: 100_000 }) });
  await player.setSource(source);
  await player.prepare();
  await player.seek(20_000);

  const progress = await player.getProgress();
  assert.equal(progress.contentId, "url:asset-1");
  assert.equal(progress.positionMs, 20_000);
  assert.equal(progress.sourceType, "remote_url");

  await player.release();
});

test("player auto-saves progress on progress events", async () => {
  const engine = createEventEngine();
  const progressStore = new MemoryProgressStore();
  const player = new LMZPlayer({
    engine,
    progressStore,
    progressFlushIntervalMs: 0
  });

  await player.setSource(source);
  await player.prepare();
  engine.emit({ type: "progress_changed", positionMs: 15_000, durationMs: 120_000 });

  const progress = await player.getProgress();
  assert.equal(progress.positionMs, 15_000);

  await player.release();
});

test("event subscriptions can be removed", async () => {
  const player = new LMZPlayer();
  let count = 0;
  const subscription = player.onEvent(() => {
    count += 1;
  });

  await player.setSource(source);
  subscription.unsubscribe();
  await player.prepare();

  assert.equal(count, 1);
  await player.release();
});

test("capabilities are read from engine", () => {
  const player = new LMZPlayer();
  const capabilities = player.getCapabilities()[0].capabilities;

  assert.equal(capabilities.hdr.hdr10, true);
  assert.ok(capabilities.videoCodecs.includes("h264"));
});

test("volume is clamped and mute is reflected in state", async () => {
  const player = new LMZPlayer();

  await player.setVolume(2);
  assert.equal(player.getState().volume, 1);

  await player.setVolume(-1);
  assert.equal(player.getState().volume, 0);

  await player.setMuted(true);
  assert.equal(player.getState().muted, true);

  await player.release();
});

test("picture in picture and external playback emit events", async () => {
  const engine = new FakeEngine({
    capabilities: {
      containers: ["mp4"],
      videoCodecs: [],
      audioCodecs: [],
      subtitleFormats: [],
      hdr: {},
      drm: {},
      features: { pip: true, cast: true }
    }
  });
  const player = new LMZPlayer({ engine });
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.enterPictureInPicture();
  assert.equal(player.getState().pictureInPictureActive, true);
  await player.exitPictureInPicture();
  assert.equal(player.getState().pictureInPictureActive, false);
  await player.startExternalPlayback({ type: "cast", deviceName: "Living Room" });
  assert.equal(player.getState().externalPlaybackSession.deviceName, "Living Room");
  await player.stopExternalPlayback();
  assert.equal(player.getState().externalPlaybackSession.state, "ended");

  assert.deepEqual(
    events.filter((event) => event.type === "picture_in_picture_changed").map((event) => event.active),
    [true, false]
  );
  assert.equal(
    events.find((event) => event.type === "external_playback_changed" && event.session.state === "connected")
      .session.deviceName,
    "Living Room"
  );

  await player.release();
});

test("picture in picture and external playback delegate to engine when supported", async () => {
  const calls = [];
  const engine = {
    name: "delegating-engine",
    getCapabilities() {
      return { containers: ["mp4"], videoCodecs: [], audioCodecs: [], subtitleFormats: [], hdr: {}, drm: {}, features: {} };
    },
    onEvent() { return { unsubscribe() {} }; },
    async prepare() {},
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
    async release() {},
    async enterPictureInPicture() { calls.push("enterPip"); },
    async exitPictureInPicture() { calls.push("exitPip"); },
    async startExternalPlayback(target) { calls.push(`startExt:${target.type}`); return { type: target.type, state: "connected", deviceName: "Engine Provided", route: "test" }; },
    async stopExternalPlayback() { calls.push("stopExt"); }
  };

  const player = new LMZPlayer({ engine });
  await player.enterPictureInPicture();
  await player.exitPictureInPicture();
  await player.startExternalPlayback({ type: "airplay", deviceName: "Caller" });
  await player.stopExternalPlayback();

  assert.deepEqual(calls, ["enterPip", "exitPip", "startExt:airplay", "stopExt"]);
  await player.release();
});

test("setSource resets playback metadata before new prepare", async () => {
  const player = new LMZPlayer({ engine: new FakeEngine({ durationMs: 50_000 }) });

  await player.setSource(source);
  await player.prepare();
  await player.seek(10_000);
  await player.setSource({ type: "remote_url", url: "https://example.test/other.mp4" });

  const state = player.getState();
  assert.equal(state.positionMs, 0);
  assert.equal(state.durationMs, undefined);
  assert.deepEqual(state.tracks, []);

  await player.release();
});

test("player exposes subtitle delay control", async () => {
  const player = new LMZPlayer();
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.setSubtitleDelay(750);

  assert.equal(player.getState().subtitleDelayMs, 750);
  assert.equal(events.some((event) => event.type === "subtitle_delay_changed"), true);

  await player.release();
});

test("player exposes subtitle style control", async () => {
  const player = new LMZPlayer();
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.setSubtitleStyle({ color: "#ff0", fontSize: "24px" });

  const style = player.getState().subtitleStyle;
  assert.equal(style.color, "#ff0");
  assert.equal(style.fontSize, "24px");
  assert.equal(style.align, "center");
  assert.equal(style.positionPercent, 50);
  assert.equal(events.some((event) => event.type === "subtitle_style_changed"), true);

  await player.release();
});

test("player persists and restores subtitle style across sessions", async () => {
  const progressStore = new MemoryProgressStore();

  const first = new LMZPlayer({ progressStore, engine: new FakeEngine({ durationMs: 120_000 }) });
  await first.setSource(source);
  await first.prepare();
  await first.setSubtitleStyle({ color: "#00ff00", fontSize: "30px" });
  await first.seek(20_000);
  await first.pause();
  await first.release();

  const secondEngine = new FakeEngine({ durationMs: 120_000 });
  const second = new LMZPlayer({ progressStore, engine: secondEngine });
  await second.setSource(source);
  await second.prepare();

  const style = second.getState().subtitleStyle;
  assert.equal(style.color, "#00ff00");
  assert.equal(style.fontSize, "30px");
  assert.equal(secondEngine.subtitleStyle.color, "#00ff00");
  await second.release();
});

test("player exposes audio delay control and forwards it to the engine", async () => {
  const engine = new FakeEngine({ durationMs: 60_000 });
  const player = new LMZPlayer({ engine });
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.setAudioDelay(-120);

  assert.equal(player.getState().audioDelayMs, -120);
  assert.equal(engine.audioDelayMs, -120);
  assert.equal(events.some((event) => event.type === "audio_delay_changed" && event.delayMs === -120), true);

  await player.release();
});

test("player persists and restores audio delay across sessions", async () => {
  const progressStore = new MemoryProgressStore();

  const firstEngine = new FakeEngine({ durationMs: 120_000 });
  const first = new LMZPlayer({ progressStore, engine: firstEngine });
  await first.setSource(source);
  await first.prepare();
  await first.setAudioDelay(250);
  await first.seek(20_000);
  await first.pause();
  await first.release();

  const secondEngine = new FakeEngine({ durationMs: 120_000 });
  const second = new LMZPlayer({ progressStore, engine: secondEngine });
  await second.setSource(source);
  await second.prepare();

  assert.equal(second.getState().audioDelayMs, 250);
  assert.equal(secondEngine.audioDelayMs, 250);
  await second.release();
});

test("enterPictureInPicture rejects with FEATURE_UNAVAILABLE when engine does not support PiP", async () => {
  const engine = new FakeEngine({
    capabilities: {
      containers: ["mp4"],
      videoCodecs: [],
      audioCodecs: [],
      subtitleFormats: [],
      hdr: {},
      drm: {},
      features: { pip: false }
    }
  });
  const player = new LMZPlayer({ engine });

  await assert.rejects(
    () => player.enterPictureInPicture(),
    (error) => error?.code === "FEATURE_UNAVAILABLE" && /pip/.test(error.message)
  );

  await player.release();
});

test("startExternalPlayback rejects with FEATURE_UNAVAILABLE when target is not supported", async () => {
  const engine = new FakeEngine({
    capabilities: {
      containers: ["mp4"],
      videoCodecs: [],
      audioCodecs: [],
      subtitleFormats: [],
      hdr: {},
      drm: {},
      features: { airPlay: false, cast: false }
    }
  });
  const player = new LMZPlayer({ engine });

  await assert.rejects(
    () => player.startExternalPlayback({ type: "airplay" }),
    (error) => error?.code === "FEATURE_UNAVAILABLE" && /airPlay/.test(error.message)
  );
  await assert.rejects(
    () => player.startExternalPlayback({ type: "cast" }),
    (error) => error?.code === "FEATURE_UNAVAILABLE" && /cast/.test(error.message)
  );

  await player.release();
});

test("prepare transitions through resolving_source before preparing", async () => {
  const player = new LMZPlayer({ engine: new FakeEngine({ durationMs: 60_000 }) });
  const states = [];
  player.onEvent((event) => {
    if (event.type === "state_changed") states.push(event.state);
  });

  await player.setSource(source);
  await player.prepare();

  assert.deepEqual(states, ["resolving_source", "preparing", "ready"]);
  await player.release();
});

test("play awaits an in-flight prepare without breaking state machine", async () => {
  const player = new LMZPlayer({ engine: new FakeEngine({ durationMs: 60_000 }) });
  await player.setSource(source);

  const preparePromise = player.prepare();
  const playPromise = player.play();
  await Promise.all([preparePromise, playPromise]);

  assert.equal(player.getState().state, "playing");
  await player.release();
});

test("setSource recovers from failed prepare without calling engine.stop", async () => {
  let stopCalls = 0;
  const failingEngine = {
    name: "failing-engine",
    getCapabilities() {
      return { containers: ["mp4"], videoCodecs: [], audioCodecs: [], subtitleFormats: [], hdr: {}, drm: {}, features: {} };
    },
    onEvent() { return { unsubscribe() {} }; },
    async prepare() { throw new Error("prepare failed"); },
    async play() {},
    async pause() {},
    async stop() { stopCalls += 1; },
    async seek() {},
    async setRate() {},
    async setVolume() {},
    async setMuted() {},
    async setVideoFitMode() {},
    async selectTrack() {},
    async setSurface() {},
    async release() {}
  };

  const player = new LMZPlayer({ engine: failingEngine });
  await player.setSource(source);
  await assert.rejects(() => player.prepare());
  assert.equal(player.getState().state, "failed");

  await player.setSource({ type: "remote_url", url: "https://example.test/next.mp4" });
  assert.equal(player.getState().state, "idle");
  assert.equal(stopCalls, 0);
  await player.release();
});

test("progress flush failure emits progress_flush_failed and preserves throttle window", async () => {
  const engine = createEventEngine();
  const failingStore = {
    async get() { return null; },
    async put() { throw new Error("disk full"); },
    async delete() {}
  };
  const player = new LMZPlayer({
    engine,
    progressStore: failingStore,
    progressFlushIntervalMs: 0
  });
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.setSource(source);
  await player.prepare();
  engine.emit({ type: "progress_changed", positionMs: 5_000, durationMs: 60_000 });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(events.some((event) => event.type === "progress_flush_failed"), true);
  await player.release();
});

test("prepare falls back to next compatible engine when primary reports fallbackAvailable", async () => {
  const { LMZPlayerError, PlayerErrorCode } = await import("../src/errors.js");

  const baseCapabilities = {
    containers: ["mp4"],
    videoCodecs: [],
    audioCodecs: [],
    subtitleFormats: [],
    hdr: {},
    drm: {},
    features: {}
  };

  const primary = {
    name: "primary-engine",
    prepareCalls: 0,
    getCapabilities() { return baseCapabilities; },
    onEvent() { return { unsubscribe() {} }; },
    async prepare() {
      this.prepareCalls += 1;
      throw new LMZPlayerError(PlayerErrorCode.DECODER_INIT_FAILED, "decoder init failed", {
        engine: "primary-engine",
        fallbackAvailable: true
      });
    },
    async play() {}, async pause() {}, async stop() {}, async seek() {},
    async setRate() {}, async setVolume() {}, async setMuted() {}, async setVideoFitMode() {},
    async selectTrack() {}, async setSurface() {}, async release() {}
  };

  const fallback = createEventEngine();
  fallback.name = "fallback-engine";

  const player = new LMZPlayer({ engines: [primary, fallback] });
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.setSource(source);
  await player.prepare();

  assert.equal(primary.prepareCalls, 1);
  assert.equal(player.getState().state, "ready");
  const fallbackEvent = events.find((event) => event.type === "engine_fallback");
  assert.ok(fallbackEvent);
  assert.equal(fallbackEvent.from, "primary-engine");
  assert.equal(fallbackEvent.error.code, "DECODER_INIT_FAILED");
  await player.release();
});

test("prepare fails when no compatible engine can prepare and last error is propagated", async () => {
  const { LMZPlayerError, PlayerErrorCode } = await import("../src/errors.js");

  const caps = {
    containers: ["mp4"],
    videoCodecs: [], audioCodecs: [], subtitleFormats: [], hdr: {}, drm: {}, features: {}
  };
  const makeEngine = (name) => ({
    name,
    getCapabilities() { return caps; },
    onEvent() { return { unsubscribe() {} }; },
    async prepare() {
      throw new LMZPlayerError(PlayerErrorCode.DECODER_INIT_FAILED, `${name} failed`, {
        engine: name,
        fallbackAvailable: true
      });
    },
    async play() {}, async pause() {}, async stop() {}, async seek() {},
    async setRate() {}, async setVolume() {}, async setMuted() {}, async setVideoFitMode() {},
    async selectTrack() {}, async setSurface() {}, async release() {}
  });

  const player = new LMZPlayer({ engines: [makeEngine("a"), makeEngine("b")] });
  await player.setSource(source);
  await assert.rejects(() => player.prepare(), /b failed/);
  assert.equal(player.getState().state, "failed");
  await player.release();
});

test("player updates state from engine buffering, progress and ended events", async () => {
  const engine = createEventEngine();
  const player = new LMZPlayer({ engine });
  const events = [];
  player.onEvent((event) => events.push(event));

  await player.setSource(source);
  await player.prepare();
  await player.play();

  engine.emit({ type: "buffering_start" });
  assert.equal(player.getState().state, "buffering");

  engine.emit({ type: "buffered_changed", bufferedPositionMs: 20_000, durationMs: 120_000 });
  engine.emit({ type: "progress_changed", positionMs: 10_000, durationMs: 120_000, bufferedPositionMs: 20_000 });
  assert.equal(player.getState().positionMs, 10_000);
  assert.equal(player.getState().bufferedPositionMs, 20_000);

  engine.emit({ type: "buffering_end" });
  assert.equal(player.getState().state, "playing");

  engine.emit({ type: "ended", positionMs: 120_000, durationMs: 120_000 });
  assert.equal(player.getState().state, "ended");
  assert.equal(player.getState().positionMs, 120_000);
  assert.equal(events.some((event) => event.type === "ended"), true);

  await player.release();
});
