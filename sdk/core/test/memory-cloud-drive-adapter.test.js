import assert from "node:assert/strict";
import test from "node:test";
import {
  FakeEngine,
  LMZPlayer,
  MemoryCloudDriveAdapter,
  SourceResolver
} from "../src/index.js";
import { registerCloudDriveAdapterContractTests } from "../testkit/index.js";

const subtitleBytes = new TextEncoder().encode("WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nhello\n");
const movieBytes = new Uint8Array(1024).map((_, i) => i & 0xff);

function createSeededAdapter() {
  const adapter = new MemoryCloudDriveAdapter({ provider: "memory-test" });
  adapter.registerFile({
    fileId: "movie-1",
    parentId: "folder-1",
    basename: "movie.mp4",
    mimeType: "video/mp4",
    revision: "rev-1",
    bytes: movieBytes
  });
  adapter.registerFile({
    fileId: "movie-1.srt",
    parentId: "folder-1",
    basename: "movie.srt",
    mimeType: "application/x-subrip",
    revision: "rev-1",
    bytes: subtitleBytes,
    language: "en"
  });
  return adapter;
}

registerCloudDriveAdapterContractTests("MemoryCloudDriveAdapter", createSeededAdapter, {
  seededFileId: "movie-1",
  seededParentId: "folder-1",
  seededBasename: "movie.mp4",
  seededRangeBytes: 256
});

test("memory cloud drive adapter lists matching sidecar subtitles", async () => {
  const adapter = createSeededAdapter();
  const subs = await adapter.listExternalSubtitles("folder-1", "movie.mp4");
  assert.equal(subs.length, 1);
  assert.equal(subs[0].format, "srt");
  assert.equal(subs[0].language, "en");
});

test("memory cloud drive adapter ignores subtitles in other folders", async () => {
  const adapter = createSeededAdapter();
  adapter.registerFile({
    fileId: "other.srt",
    parentId: "folder-2",
    basename: "movie.srt",
    bytes: subtitleBytes
  });
  const subs = await adapter.listExternalSubtitles("folder-1", "movie.mp4");
  assert.equal(subs.length, 1);
});

test("memory cloud drive adapter openRange honors bounds", async () => {
  const adapter = createSeededAdapter();
  const range = await adapter.openRange("movie-1", 100, 132);
  assert.equal(range.start, 100);
  assert.equal(range.end, 132);
  assert.equal(range.bytes.byteLength, 32);
  assert.equal(range.totalSize, movieBytes.byteLength);
});

test("source resolver resolves cloud_drive source through the memory adapter", async () => {
  const resolver = new SourceResolver({ cloudDriveAdapters: [createSeededAdapter()] });
  const resolved = await resolver.resolve({
    type: "cloud_drive",
    provider: "memory-test",
    fileId: "movie-1"
  });

  assert.equal(resolved.engineSource.type, "remote_url");
  assert.match(resolved.engineSource.url, /^memory:\/\/memory-test\/movie-1\?token=/);
  assert.equal(resolved.contentId, "cloud:memory-test:movie-1:rev-1");
  assert.equal(resolved.metadata.revision, "rev-1");
});

test("LMZPlayer plays a cloud_drive source end to end through the memory adapter", async () => {
  const player = new LMZPlayer({
    engine: new FakeEngine({ durationMs: 60_000 }),
    cloudDriveAdapters: [createSeededAdapter()]
  });

  await player.setSource({ type: "cloud_drive", provider: "memory-test", fileId: "movie-1" });
  await player.prepare();
  await player.play();

  const state = player.getState();
  assert.equal(state.state, "playing");
  assert.equal(state.resolvedSource.contentId, "cloud:memory-test:movie-1:rev-1");
  assert.match(state.resolvedSource.engineSource.url, /^memory:\/\/memory-test\/movie-1/);
  await player.release();
});

test("MemoryCloudDriveAdapter throws SOURCE_NOT_FOUND for unknown ids", async () => {
  const adapter = createSeededAdapter();
  await assert.rejects(
    () => adapter.getPlayableUrl("missing"),
    (error) => error?.code === "SOURCE_NOT_FOUND"
  );
});
