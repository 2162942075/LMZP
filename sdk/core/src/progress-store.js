export class MemoryProgressStore {
  #records = new Map();

  async get(contentId) {
    return this.#records.get(contentId) ?? null;
  }

  async put(progress) {
    this.#records.set(progress.contentId, { ...progress });
  }

  async delete(contentId) {
    this.#records.delete(contentId);
  }

  async clearForProfile(profileId) {
    for (const [key, value] of this.#records) {
      if (value.profileId === profileId) {
        this.#records.delete(key);
      }
    }
  }
}

export function createContentId(source) {
  if (!source || typeof source !== "object") {
    return "unknown";
  }

  if (source.type === "local_file") {
    return `local:${source.fileId ?? source.uri}:${source.expectedSize ?? ""}:${source.lastModified ?? ""}`;
  }

  if (source.type === "remote_url") {
    return `url:${source.cacheKey ?? source.url}`;
  }

  if (source.type === "adaptive_stream") {
    return `stream:${source.cacheKey ?? source.manifestUrl}`;
  }

  if (source.type === "cloud_drive") {
    return `cloud:${source.provider}:${source.accountId ?? ""}:${source.fileId}:${source.revision ?? source.etag ?? ""}`;
  }

  if (source.type === "drm") {
    return `drm:${source.assetId ?? source.licenseUrl ?? "unknown"}`;
  }

  return `source:${JSON.stringify(source)}`;
}
