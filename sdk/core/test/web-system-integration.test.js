import assert from "node:assert/strict";
import test from "node:test";
import { FakeEngine, LMZPlayer, WebSystemIntegration } from "../src/index.js";

function createMediaSession() {
  return {
    metadata: null,
    playbackState: "none",
    handlers: new Map(),
    setActionHandler(action, handler) {
      this.handlers.set(action, handler);
    }
  };
}

test("web system integration sets metadata and playback state", () => {
  const mediaSession = createMediaSession();
  const integration = new WebSystemIntegration({ mediaSession });

  assert.equal(integration.isSupported(), true);
  assert.equal(integration.setMetadata({ title: "Video", artist: "LMZ" }), true);
  assert.deepEqual(mediaSession.metadata, { title: "Video", artist: "LMZ" });

  assert.equal(integration.setPlaybackState("playing"), true);
  assert.equal(mediaSession.playbackState, "playing");

  integration.setPlaybackState("paused");
  assert.equal(mediaSession.playbackState, "paused");
});

test("web system integration binds media session actions to player", async () => {
  const mediaSession = createMediaSession();
  const integration = new WebSystemIntegration({ mediaSession });
  const player = new LMZPlayer({ engine: new FakeEngine({ durationMs: 120_000 }) });

  await player.setSource({ type: "remote_url", url: "https://example.test/video.mp4" });
  await player.prepare();
  const subscription = integration.bindPlayer(player);

  await mediaSession.handlers.get("play")();
  assert.equal(player.getState().state, "playing");
  assert.equal(mediaSession.playbackState, "playing");

  await mediaSession.handlers.get("seekforward")();
  assert.equal(player.getState().positionMs, 10_000);

  await mediaSession.handlers.get("pause")();
  assert.equal(player.getState().state, "paused");
  assert.equal(mediaSession.playbackState, "paused");

  subscription.unsubscribe();
  await player.release();
});

test("web system integration no-ops when media session is unavailable", () => {
  const integration = new WebSystemIntegration({ mediaSession: null });

  assert.equal(integration.isSupported(), false);
  assert.equal(integration.setMetadata({ title: "Video" }), false);
  assert.equal(integration.setPlaybackState("playing"), false);
  assert.equal(integration.setActionHandler("play", () => {}), false);
  assert.equal(integration.bindPlayer({}), null);
});
