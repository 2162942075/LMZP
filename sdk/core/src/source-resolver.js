import { LMZPlayerError, PlayerErrorCode } from "./errors.js";
import { createContentId } from "./progress-store.js";

const supportedSourceTypes = new Set([
  "local_file",
  "remote_url",
  "adaptive_stream",
  "cloud_drive",
  "drm"
]);

export class SourceResolver {
  constructor(options = {}) {
    this.cloudDriveAdapters = new Map();

    for (const adapter of options.cloudDriveAdapters ?? []) {
      this.registerCloudDriveAdapter(adapter);
    }
  }

  registerCloudDriveAdapter(adapter) {
    if (!adapter?.provider) {
      throw new TypeError("Cloud drive adapter must expose a provider");
    }

    this.cloudDriveAdapters.set(adapter.provider, adapter);
  }

  async resolve(source, options = {}) {
    this.#validateSource(source);

    if (source.type === "cloud_drive") {
      return this.#resolveCloudDriveSource(source, options);
    }

    return {
      originalSource: source,
      engineSource: source,
      contentId: options.contentId ?? createContentId(source),
      sourceType: source.type,
      metadata: {}
    };
  }

  #validateSource(source) {
    if (!source || typeof source !== "object") {
      throw new LMZPlayerError(PlayerErrorCode.SOURCE_NOT_FOUND, "Source must be an object");
    }

    if (!supportedSourceTypes.has(source.type)) {
      throw new LMZPlayerError(PlayerErrorCode.SOURCE_NOT_FOUND, `Unsupported source type: ${source.type}`);
    }

    if (source.type === "remote_url" && !source.url) {
      throw new LMZPlayerError(PlayerErrorCode.SOURCE_NOT_FOUND, "Remote URL source requires url");
    }

    if (source.type === "adaptive_stream" && !source.manifestUrl) {
      throw new LMZPlayerError(PlayerErrorCode.SOURCE_NOT_FOUND, "Adaptive stream source requires manifestUrl");
    }

    if (source.type === "local_file" && !source.uri && !source.url) {
      throw new LMZPlayerError(PlayerErrorCode.SOURCE_NOT_FOUND, "Local file source requires uri");
    }

    if (source.type === "cloud_drive" && (!source.provider || !source.fileId)) {
      throw new LMZPlayerError(PlayerErrorCode.SOURCE_NOT_FOUND, "Cloud drive source requires provider and fileId");
    }
  }

  async #resolveCloudDriveSource(source, options) {
    const adapter = this.cloudDriveAdapters.get(source.provider);
    if (!adapter) {
      throw new LMZPlayerError(
        PlayerErrorCode.SOURCE_NOT_FOUND,
        `No cloud drive adapter registered for provider: ${source.provider}`
      );
    }

    const metadata = await adapter.getFileMetadata(source.fileId);
    const playable = await adapter.getPlayableUrl(source.fileId);
    const engineSource = {
      type: "remote_url",
      url: playable.url,
      headers: playable.headers,
      cacheKey: playable.cacheKey ?? adapter.getStableContentId?.(metadata),
      mimeType: metadata.mimeType
    };

    return {
      originalSource: source,
      engineSource,
      contentId: options.contentId ?? adapter.getStableContentId?.(metadata) ?? createContentId(source),
      sourceType: source.type,
      metadata
    };
  }
}
