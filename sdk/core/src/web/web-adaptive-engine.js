import { HtmlVideoEngine } from "./html-video-engine.js";

const baseCapabilities = Object.freeze({
  containers: [],
  videoCodecs: ["h264", "hevc", "vp9", "av1"],
  audioCodecs: ["aac", "opus"],
  subtitleFormats: ["vtt"],
  hdr: {
    hdr10: false,
    hlg: false,
    dolbyVision: false,
    toneMapping: false
  },
  drm: {},
  features: {
    pip: true,
    cast: false,
    airPlay: false,
    backgroundPlayback: false,
    lockScreenControls: true,
    externalDisplay: false,
    screenshots: true,
    frameStep: false,
    thumbnails: true
  }
});

export class WebAdaptiveEngine extends HtmlVideoEngine {
  #controller;
  #video;

  constructor(options = {}) {
    const video = options.video ?? createVideoFacade();
    const controller = options.controller ?? new NativeAdaptiveController();
    super({
      ...options,
      video,
      capabilities: options.capabilities ?? mergeCapabilities(baseCapabilities, controller.capabilities)
    });
    this.name = options.name ?? "web-adaptive";
    this.#controller = controller;
    this.#video = video;
  }

  async prepare(source) {
    if (source.type !== "adaptive_stream") {
      return super.prepare(source);
    }

    await this.#controller.attach(this.#video);
    await this.#controller.load(source);
    return super.prepare({
      ...source,
      url: this.#controller.getMediaUrl?.(source) ?? source.manifestUrl
    });
  }

  async release() {
    await this.#controller.destroy?.();
    await super.release();
  }
}

function mergeCapabilities(base, controllerCapabilities) {
  if (!controllerCapabilities) return base;

  return {
    ...base,
    ...controllerCapabilities,
    containers: dedupe([...(base.containers ?? []), ...(controllerCapabilities.containers ?? [])]),
    videoCodecs: dedupe([...(base.videoCodecs ?? []), ...(controllerCapabilities.videoCodecs ?? [])]),
    audioCodecs: dedupe([...(base.audioCodecs ?? []), ...(controllerCapabilities.audioCodecs ?? [])]),
    subtitleFormats: dedupe([...(base.subtitleFormats ?? []), ...(controllerCapabilities.subtitleFormats ?? [])]),
    hdr: { ...base.hdr, ...controllerCapabilities.hdr },
    drm: { ...base.drm, ...controllerCapabilities.drm },
    features: { ...base.features, ...controllerCapabilities.features }
  };
}

function dedupe(values) {
  return Array.from(new Set(values));
}

function createVideoFacade() {
  return {
    src: "",
    duration: 60,
    currentTime: 0,
    playbackRate: 1,
    volume: 1,
    muted: false,
    async play() {},
    async pause() {}
  };
}

class NativeAdaptiveController {
  async attach() {}

  async load() {}

  getMediaUrl(source) {
    return source.manifestUrl;
  }

  async destroy() {}
}
