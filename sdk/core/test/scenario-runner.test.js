import assert from "node:assert/strict";
import test from "node:test";
import { FakeEngine, LMZPlayer } from "../src/index.js";
import { ScenarioRunner, normalizeStep } from "../testkit/scenario-runner.js";

test("normalizeStep parses compact string steps", () => {
  assert.deepEqual(normalizeStep("seek:30000"), { action: "seek", positionMs: 30_000 });
  assert.deepEqual(normalizeStep("assertState:playing"), { action: "assertState", state: "playing" });
  assert.deepEqual(normalizeStep("play"), { action: "play" });
});

test("scenario runner executes basic playback scenario", async () => {
  const runner = new ScenarioRunner({
    createPlayer: () => new LMZPlayer({ engine: new FakeEngine({ durationMs: 120_000 }) }),
    sources: {
      sample: { type: "remote_url", url: "https://example.test/sample.mp4" }
    }
  });

  const result = await runner.run({
    name: "basic playback",
    steps: [
      { action: "setSource", source: "sample" },
      "prepare",
      "play",
      "assertState:playing",
      "seek:30000",
      "assertPosition:30000",
      "pause",
      "assertState:paused",
      "assertEvent:first_frame_rendered"
    ]
  });

  assert.equal(result.state.state, "paused");
  assert.equal(result.events.some((event) => event.type === "seek_completed"), true);
});

test("scenario runner executes playlist scenario", async () => {
  const runner = new ScenarioRunner({
    createPlayer: () => new LMZPlayer(),
    sources: {
      one: { type: "remote_url", url: "https://example.test/one.mp4" },
      two: { type: "remote_url", url: "https://example.test/two.mp4" }
    }
  });

  const result = await runner.run({
    name: "playlist",
    steps: [
      {
        action: "setPlaylist",
        items: [
          { contentId: "one", source: "one" },
          { contentId: "two", source: "two" }
        ]
      },
      "prepare",
      "next",
      "assertState:ready"
    ]
  });

  assert.equal(result.state.playlist.index, 1);
});
