import { LMZPlayerError, PlayerErrorCode } from "../errors.js";

const SUBTITLE_EXTENSIONS = new Set(["srt", "vtt", "ass", "ssa"]);

export class MemoryCloudDriveAdapter {
  #provider;
  #files = new Map();
  #urlTtlMs;
  #urlCounter = 0;
  #now;

  constructor(options = {}) {
    this.#provider = options.provider ?? "memory";
    this.#urlTtlMs = options.urlTtlMs ?? 5 * 60 * 1000;
    this.#now = options.now ?? (() => Date.now());

    for (const file of options.files ?? []) {
      this.registerFile(file);
    }
  }

  get provider() {
    return this.#provider;
  }

  registerFile(file) {
    if (!file?.fileId) {
      throw new TypeError("Cloud file must include fileId");
    }

    this.#files.set(file.fileId, {
      revision: file.revision ?? "r0",
      mimeType: file.mimeType ?? "application/octet-stream",
      sizeBytes: file.sizeBytes ?? file.bytes?.byteLength ?? 0,
      parentId: file.parentId ?? null,
      basename: file.basename ?? file.fileId,
      bytes: file.bytes ?? null,
      ...file
    });
  }

  removeFile(fileId) {
    this.#files.delete(fileId);
  }

  async getFileMetadata(fileId) {
    const file = this.#requireFile(fileId);
    return {
      fileId,
      provider: this.#provider,
      revision: file.revision,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      parentId: file.parentId,
      basename: file.basename
    };
  }

  async getPlayableUrl(fileId) {
    const file = this.#requireFile(fileId);
    this.#urlCounter += 1;
    const expiresAt = this.#now() + this.#urlTtlMs;
    const token = `${this.#urlCounter}-${expiresAt}`;
    return {
      url: `memory://${this.#provider}/${encodeURIComponent(fileId)}?token=${token}`,
      headers: {},
      cacheKey: this.getStableContentId(file),
      expiresAt
    };
  }

  async openRange(fileId, start, end) {
    const file = this.#requireFile(fileId);
    if (!file.bytes) {
      throw new LMZPlayerError(
        PlayerErrorCode.NETWORK_RANGE_UNSUPPORTED,
        `File ${fileId} has no bytes registered for range access`
      );
    }
    const lower = Math.max(0, start ?? 0);
    const upper = Math.min(file.bytes.byteLength, end ?? file.bytes.byteLength);
    if (upper < lower) {
      throw new LMZPlayerError(
        PlayerErrorCode.NETWORK_RANGE_UNSUPPORTED,
        `Invalid range ${start}-${end} for ${fileId}`
      );
    }
    return {
      bytes: file.bytes.slice(lower, upper),
      start: lower,
      end: upper,
      totalSize: file.bytes.byteLength
    };
  }

  async listExternalSubtitles(parentId, basename) {
    const stem = stripExtension(basename ?? "");
    const matches = [];
    for (const [fileId, file] of this.#files) {
      if (parentId && file.parentId !== parentId) continue;
      const ext = inferExtension(file.basename ?? fileId);
      if (!ext || !SUBTITLE_EXTENSIONS.has(ext)) continue;
      const candidateStem = stripExtension(file.basename ?? fileId);
      if (stem && candidateStem !== stem) continue;
      matches.push({
        id: `cloud:${this.#provider}:${fileId}`,
        format: ext,
        url: (await this.getPlayableUrl(fileId)).url,
        language: file.language ?? "und",
        label: file.label ?? file.basename ?? fileId
      });
    }
    return matches;
  }

  getStableContentId(file) {
    const fileId = typeof file === "string" ? file : file?.fileId;
    if (!fileId) {
      throw new TypeError("getStableContentId requires a fileId or metadata object");
    }
    const stored = this.#files.get(fileId);
    const revision = (typeof file === "object" ? file.revision : null) ?? stored?.revision ?? "r0";
    return `cloud:${this.#provider}:${fileId}:${revision}`;
  }

  #requireFile(fileId) {
    const file = this.#files.get(fileId);
    if (!file) {
      throw new LMZPlayerError(
        PlayerErrorCode.SOURCE_NOT_FOUND,
        `File not found in ${this.#provider}: ${fileId}`
      );
    }
    return file;
  }
}

function inferExtension(name) {
  if (typeof name !== "string") return null;
  const match = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] ?? null;
}

function stripExtension(name) {
  if (typeof name !== "string") return "";
  return name.replace(/\.[^.]+$/, "");
}
