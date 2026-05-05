import { LMZPlayerError, PlayerErrorCode } from "../errors.js";

const defaultCapabilities = Object.freeze({
  containers: ["dash", "mpd", "hls", "m3u8"],
  videoCodecs: ["h264", "hevc", "vp9", "av1"],
  audioCodecs: ["aac", "opus", "ec-3"],
  subtitleFormats: ["vtt", "ttml"],
  drm: { widevine: true, playready: true, fairplay: true },
  features: { liveSeeking: true }
});

export class ShakaController {
  #shaka;
  #playerConfig;
  #capabilities;
  #player = null;
  #video = null;

  constructor(options = {}) {
    this.#shaka = options.shaka;
    this.#playerConfig = options.playerConfig;
    this.#capabilities = options.capabilities ?? defaultCapabilities;
  }

  get capabilities() {
    return this.#capabilities;
  }

  async attach(video) {
    this.#video = video;

    if (!this.#shaka?.Player) {
      throw new LMZPlayerError(
        PlayerErrorCode.CONTAINER_UNSUPPORTED,
        "shaka-player library was not provided to ShakaController",
        { retryable: false, fallbackAvailable: true, engine: "shaka" }
      );
    }

    if (typeof this.#shaka.Player.isBrowserSupported === "function"
      && !this.#shaka.Player.isBrowserSupported()) {
      throw new LMZPlayerError(
        PlayerErrorCode.CONTAINER_UNSUPPORTED,
        "shaka-player reports the current browser is not supported",
        { retryable: false, fallbackAvailable: true, engine: "shaka" }
      );
    }

    this.#player = new this.#shaka.Player(video);
    if (this.#playerConfig) {
      this.#player.configure?.(this.#playerConfig);
    }
  }

  async load(source) {
    if (!this.#player) {
      throw new LMZPlayerError(
        PlayerErrorCode.INVALID_STATE,
        "ShakaController.load called before attach",
        { retryable: false }
      );
    }

    if (source.drm) {
      this.#player.configure?.(buildDrmConfig(source.drm));
    }

    try {
      await this.#player.load(source.manifestUrl, source.startTimeSeconds, source.mimeType);
    } catch (error) {
      throw mapShakaError(error);
    }
  }

  getMediaUrl() {
    return this.#video?.src;
  }

  async destroy() {
    try {
      await this.#player?.destroy?.();
    } finally {
      this.#player = null;
      this.#video = null;
    }
  }
}

function buildDrmConfig(drm) {
  const servers = {};
  const advanced = {};

  if (drm.widevine?.licenseUrl) {
    servers["com.widevine.alpha"] = drm.widevine.licenseUrl;
  }
  if (drm.playready?.licenseUrl) {
    servers["com.microsoft.playready"] = drm.playready.licenseUrl;
  }
  if (drm.fairplay?.licenseUrl) {
    servers["com.apple.fps"] = drm.fairplay.licenseUrl;
    if (drm.fairplay.certificateUri) {
      advanced["com.apple.fps"] = { serverCertificateUri: drm.fairplay.certificateUri };
    }
  }

  return { drm: { servers, advanced } };
}

function mapShakaError(error) {
  const category = error?.category;
  const code = error?.code;
  let playerCode = PlayerErrorCode.UNKNOWN;
  if (category === 1) playerCode = PlayerErrorCode.NETWORK_TIMEOUT;
  else if (category === 3) playerCode = PlayerErrorCode.DECODER_INIT_FAILED;
  else if (category === 4) playerCode = PlayerErrorCode.CONTAINER_UNSUPPORTED;
  else if (category === 6) playerCode = PlayerErrorCode.DRM_LICENSE_FAILED;

  return new LMZPlayerError(
    playerCode,
    error?.message || `shaka-player error: category=${category} code=${code}`,
    {
      engine: "shaka",
      platformCode: code != null ? `shaka:${category}.${code}` : undefined,
      retryable: playerCode === PlayerErrorCode.NETWORK_TIMEOUT,
      cause: error
    }
  );
}
