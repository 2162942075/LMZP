import assert from "node:assert/strict";
import test from "node:test";
import { MemoryProgressStore, ProgressManager } from "../src/index.js";

test("progress manager saves normalized progress", async () => {
  const manager = new ProgressManager({
    store: new MemoryProgressStore(),
    nearEndThresholdMs: 30_000
  });

  await manager.save({
    contentId: "url:asset",
    source: { type: "remote_url", url: "https://example.test/video.mp4" },
    durationMs: 120_000,
    positionMs: 60_000,
    subtitleDelayMs: 750,
    playbackRate: 1.25,
    updatedAt: 100
  });

  const progress = await manager.get("url:asset");
  assert.equal(progress.sourceType, "remote_url");
  assert.equal(progress.positionMs, 60_000);
  assert.equal(progress.completionRatio, 0.5);
  assert.equal(progress.completed, false);
  assert.equal(progress.subtitleDelayMs, 750);
  assert.equal(progress.playbackRate, 1.25);
});

test("progress manager marks near-end records completed", async () => {
  const manager = new ProgressManager({ nearEndThresholdMs: 30_000 });

  const progress = await manager.save({
    contentId: "url:asset",
    source: { type: "remote_url", url: "https://example.test/video.mp4" },
    durationMs: 120_000,
    positionMs: 100_000
  });

  assert.equal(progress.completed, true);
  assert.equal(manager.shouldResume(progress), false);
});

test("progress manager resumes only meaningful positions", () => {
  const manager = new ProgressManager({ nearEndThresholdMs: 30_000 });

  assert.equal(manager.shouldResume(null), false);
  assert.equal(manager.shouldResume({ positionMs: 5_000 }), false);
  assert.equal(manager.shouldResume({ positionMs: 20_000, durationMs: 120_000 }), true);
  assert.equal(manager.shouldResume({ positionMs: 110_000, durationMs: 120_000 }), false);
});
