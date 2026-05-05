import assert from "node:assert/strict";
import test from "node:test";
import { FakeEngine, LMZPlayer, LocalStorageProgressStore } from "../src/index.js";

function createFakeStorage() {
  const records = new Map();
  return {
    get length() {
      return records.size;
    },
    getItem(key) {
      return records.get(key) ?? null;
    },
    setItem(key, value) {
      records.set(key, String(value));
    },
    removeItem(key) {
      records.delete(key);
    },
    key(index) {
      return Array.from(records.keys())[index] ?? null;
    }
  };
}

test("local storage progress store saves and reads progress", async () => {
  const store = new LocalStorageProgressStore({ storage: createFakeStorage() });

  await store.put({
    contentId: "url:asset",
    profileId: "p1",
    positionMs: 30_000,
    playbackRate: 1.25
  });

  const progress = await store.get("url:asset");
  assert.equal(progress.positionMs, 30_000);
  assert.equal(progress.playbackRate, 1.25);
});

test("local storage progress store deletes records", async () => {
  const store = new LocalStorageProgressStore({ storage: createFakeStorage() });

  await store.put({ contentId: "url:asset", positionMs: 30_000 });
  await store.delete("url:asset");

  assert.equal(await store.get("url:asset"), null);
});

test("local storage progress store clears records for profile", async () => {
  const store = new LocalStorageProgressStore({ storage: createFakeStorage() });

  await store.put({ contentId: "url:one", profileId: "p1", positionMs: 10_000 });
  await store.put({ contentId: "url:two", profileId: "p2", positionMs: 20_000 });
  await store.clearForProfile("p1");

  assert.equal(await store.get("url:one"), null);
  assert.equal((await store.get("url:two")).positionMs, 20_000);
});

test("local storage progress store ignores invalid json", async () => {
  const storage = createFakeStorage();
  storage.setItem("lmz-player:progress:url:bad", "{bad");
  const store = new LocalStorageProgressStore({ storage });

  assert.equal(await store.get("url:bad"), null);
});

test("local storage progress store clears all namespaced records", async () => {
  const storage = createFakeStorage();
  const store = new LocalStorageProgressStore({ storage });

  await store.put({ contentId: "url:one", positionMs: 10_000 });
  await store.put({ contentId: "url:two", positionMs: 20_000 });
  storage.setItem("other:key", "value");
  await store.clearAll();

  assert.equal(await store.get("url:one"), null);
  assert.equal(await store.get("url:two"), null);
  assert.equal(storage.getItem("other:key"), "value");
});

test("local storage progress store persists player progress across instances", async () => {
  const storage = createFakeStorage();
  const source = {
    type: "remote_url",
    url: "https://example.test/video.mp4",
    cacheKey: "asset-local-storage"
  };

  const first = new LMZPlayer({
    progressStore: new LocalStorageProgressStore({ storage }),
    engine: new FakeEngine({ durationMs: 120_000 })
  });
  await first.setSource(source);
  await first.prepare();
  await first.setRate(1.25);
  await first.seek(40_000);
  await first.pause();
  await first.release();

  const second = new LMZPlayer({
    progressStore: new LocalStorageProgressStore({ storage }),
    engine: new FakeEngine({ durationMs: 120_000 })
  });
  await second.setSource(source);
  await second.prepare();

  assert.equal(second.getState().positionMs, 40_000);
  assert.equal(second.getState().rate, 1.25);

  await second.release();
});
