import assert from "node:assert/strict";
import test from "node:test";

export function registerCloudDriveAdapterContractTests(label, factory, options = {}) {
  const seededFileId = options.seededFileId;
  const seededParentId = options.seededParentId;
  const seededBasename = options.seededBasename;

  if (!seededFileId) {
    throw new TypeError("registerCloudDriveAdapterContractTests requires options.seededFileId");
  }

  test(`${label}: exposes a string provider`, async () => {
    const adapter = await factory();
    assert.equal(typeof adapter.provider, "string");
    assert.ok(adapter.provider.length > 0);
  });

  test(`${label}: getFileMetadata returns required fields`, async () => {
    const adapter = await factory();
    const metadata = await adapter.getFileMetadata(seededFileId);
    assert.equal(metadata.fileId, seededFileId);
    assert.equal(typeof metadata.mimeType, "string");
    assert.equal(typeof metadata.revision, "string");
  });

  test(`${label}: getPlayableUrl returns a url string`, async () => {
    const adapter = await factory();
    const playable = await adapter.getPlayableUrl(seededFileId);
    assert.equal(typeof playable.url, "string");
    assert.ok(playable.url.length > 0);
  });

  test(`${label}: getPlayableUrl rotates urls across calls`, async () => {
    const adapter = await factory();
    const first = await adapter.getPlayableUrl(seededFileId);
    const second = await adapter.getPlayableUrl(seededFileId);
    assert.notEqual(first.url, second.url);
  });

  test(`${label}: getStableContentId returns a stable identifier`, async () => {
    const adapter = await factory();
    const metadata = await adapter.getFileMetadata(seededFileId);
    const idA = adapter.getStableContentId(metadata);
    const idB = adapter.getStableContentId(metadata);
    assert.equal(typeof idA, "string");
    assert.equal(idA, idB);
  });

  test(`${label}: missing file rejects with SOURCE_NOT_FOUND`, async () => {
    const adapter = await factory();
    await assert.rejects(
      () => adapter.getFileMetadata("non-existent-file-id"),
      (error) => error?.code === "SOURCE_NOT_FOUND"
    );
  });

  if (typeof options.skipListExternalSubtitles !== "true" && seededParentId && seededBasename) {
    test(`${label}: listExternalSubtitles returns sidecars when present`, async () => {
      const adapter = await factory();
      if (typeof adapter.listExternalSubtitles !== "function") return;
      const subs = await adapter.listExternalSubtitles(seededParentId, seededBasename);
      assert.ok(Array.isArray(subs));
    });
  }

  if (options.seededRangeBytes) {
    test(`${label}: openRange returns the requested slice`, async () => {
      const adapter = await factory();
      if (typeof adapter.openRange !== "function") return;
      const range = await adapter.openRange(seededFileId, 0, options.seededRangeBytes);
      assert.equal(range.start, 0);
      assert.ok(range.end <= options.seededRangeBytes);
      assert.ok(range.totalSize > 0);
    });
  }
}
