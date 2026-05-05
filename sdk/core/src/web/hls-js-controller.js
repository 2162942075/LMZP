import { LMZPlayerError, PlayerErrorCode } from "../errors.js";

const defaultCapabilities = Object.freeze({
  containers: ["hls", "m3u8"],
  videoCodecs: ["h264", "hevc"],
  audioCodecs: ["aac"],
  subtitleFormats: ["vtt"],
  drm: { fairplay: false, widevine: false, playready: false },
  features: { liveSeeking: true }
});

export class HlsJsController {
  #Hls;
  #hlsConfig;
  #capabilities;
  #hls = null;
  #video = null;
  #nativeHls = false;

  constructor(options = {}) {
    this.#Hls = options.Hls;
    this.#hlsConfig = options.hlsConfig ?? {};
    this.#capabilities = options.capabilities ?? defaultCapabilities;
  }

  get capabilities() {
    return this.#capabilities;
  }

  async attach(video) {
    this.#video = video;
    if (canPlayHlsNatively(video)) {
      this.#nativeHls = true;
      return;
    }

    if (!this.#Hls) {
      throw new LMZPlayerError(
        PlayerErrorCode.CONTAINER_UNSUPPORTED,
        "hls.js library was not provided to HlsJsController",
        { retryable: false, fallbackAvailable: true, engine: "hls.js" }
      );
    }

    if (typeof this.#Hls.isSupported === "function" && !this.#Hls.isSupported()) {
      throw new LMZPlayerError(
        PlayerErrorCode.CONTAINER_UNSUPPORTED,
        "hls.js reports the current environment is not supported",
        { retryable: false, fallbackAvailable: true, engine: "hls.js" }
      );
    }

    this.#hls = new this.#Hls(this.#hlsConfig);
    this.#hls.attachMedia(video);
  }

  async load(source) {
    if (this.#nativeHls) {
      this.#video.src = source.manifestUrl;
      return;
    }

    if (!this.#hls) {
      throw new LMZPlayerError(
        PlayerErrorCode.INVALID_STATE,
        "HlsJsController.load called before attach",
        { retryable: false }
      );
    }

    const Events = this.#Hls?.Events ?? {};
    await new Promise((resolve, reject) => {
      const cleanup = () => {
        this.#hls.off?.(Events.MANIFEST_PARSED, onParsed);
        this.#hls.off?.(Events.ERROR, onError);
      };
      const onParsed = () => {
        cleanup();
        resolve();
      };
      const onError = (_event, data) => {
        if (!data?.fatal) return;
        cleanup();
        reject(new LMZPlayerError(
          mapHlsErrorType(data?.type),
          data?.reason || `hls.js fatal error: ${data?.details ?? "unknown"}`,
          {
            engine: "hls.js",
            platformCode: data?.details,
            retryable: data?.type !== "otherError",
            cause: data?.error
          }
        ));
      };
      this.#hls.on?.(Events.MANIFEST_PARSED, onParsed);
      this.#hls.on?.(Events.ERROR, onError);
      this.#hls.loadSource(source.manifestUrl);
    });
  }

  getMediaUrl(source) {
    if (this.#nativeHls) return source.manifestUrl;
    return this.#video?.src || source.manifestUrl;
  }

  async destroy() {
    try {
      this.#hls?.destroy?.();
    } finally {
      this.#hls = null;
      this.#video = null;
      this.#nativeHls = false;
    }
  }
}

function canPlayHlsNatively(video) {
  if (typeof video?.canPlayType !== "function") return false;
  const result = video.canPlayType("application/vnd.apple.mpegurl");
  return result === "probably" || result === "maybe";
}

function mapHlsErrorType(type) {
  if (type === "networkError") return PlayerErrorCode.NETWORK_TIMEOUT;
  if (type === "mediaError") return PlayerErrorCode.DECODER_INIT_FAILED;
  if (type === "muxError") return PlayerErrorCode.SOURCE_NOT_FOUND;
  return PlayerErrorCode.UNKNOWN;
}
