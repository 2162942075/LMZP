import assert from "node:assert/strict";
import test from "node:test";
import { TrackManager } from "../src/index.js";

test("track manager selects one track per type", () => {
  const manager = new TrackManager();
  manager.setTracks([
    { id: "v-720", type: "video", selected: true },
    { id: "v-1080", type: "video", selected: false },
    { id: "a-1", type: "audio", selected: true },
    { id: "a-2", type: "audio", selected: false }
  ]);

  assert.equal(manager.selectTrack("v-1080"), true);
  assert.deepEqual(manager.getSelectedTrackIds(), ["v-1080", "a-1"]);
  assert.equal(manager.getSelectedByType("video").id, "v-1080");
  assert.equal(manager.getSelectedByType("audio").id, "a-1");
});

test("track manager ignores unknown track ids", () => {
  const manager = new TrackManager();
  manager.setTracks([{ id: "a-1", type: "audio", selected: true }]);

  assert.equal(manager.selectTrack("missing"), false);
  assert.deepEqual(manager.getSelectedTrackIds(), ["a-1"]);
  assert.equal(manager.hasTrack("a-1"), true);
  assert.equal(manager.hasTrack("missing"), false);
});
