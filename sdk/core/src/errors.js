export class LMZPlayerError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = "LMZPlayerError";
    this.code = code;
    this.retryable = Boolean(options.retryable);
    this.engine = options.engine;
    this.platformCode = options.platformCode;
    this.fallbackAvailable = Boolean(options.fallbackAvailable);
    this.cause = options.cause;
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
      engine: this.engine,
      platformCode: this.platformCode,
      fallbackAvailable: this.fallbackAvailable
    };
  }
}

export const PlayerErrorCode = Object.freeze({
  INVALID_STATE: "INVALID_STATE",
  SOURCE_NOT_FOUND: "SOURCE_NOT_FOUND",
  SOURCE_PERMISSION_DENIED: "SOURCE_PERMISSION_DENIED",
  SOURCE_TOKEN_EXPIRED: "SOURCE_TOKEN_EXPIRED",
  NETWORK_TIMEOUT: "NETWORK_TIMEOUT",
  NETWORK_RANGE_UNSUPPORTED: "NETWORK_RANGE_UNSUPPORTED",
  CONTAINER_UNSUPPORTED: "CONTAINER_UNSUPPORTED",
  CODEC_UNSUPPORTED: "CODEC_UNSUPPORTED",
  DECODER_INIT_FAILED: "DECODER_INIT_FAILED",
  DRM_LICENSE_FAILED: "DRM_LICENSE_FAILED",
  DRM_OUTPUT_RESTRICTED: "DRM_OUTPUT_RESTRICTED",
  SUBTITLE_PARSE_FAILED: "SUBTITLE_PARSE_FAILED",
  AUDIO_RENDER_FAILED: "AUDIO_RENDER_FAILED",
  VIDEO_RENDER_FAILED: "VIDEO_RENDER_FAILED",
  PROGRESS_STORE_FAILED: "PROGRESS_STORE_FAILED",
  FEATURE_UNAVAILABLE: "FEATURE_UNAVAILABLE",
  UNKNOWN: "UNKNOWN"
});
