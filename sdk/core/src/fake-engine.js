import { EventEmitter } from "./event-emitter.js";

const defaultCapabilities = Object.freeze({
  containers: ["mp4", "mkv", "webm"],
  videoCodecs: ["h264", "hevc", "vp9", "av1"],
  audioCodecs: ["aac", "opus", "flac"],
  subtitleFormats: ["srt", "webvtt", "ass"],
  hdr: {
    hdr10: true,
    hlg: true,
    dolbyVision: false,
    toneMapping: true
  },
  drm: {},
  features: {
    pip: true,
    cast: false,
    airPlay: false,
    backgroundPlayback: true,
    lockScreenControls: true,
    externalDisplay: false,
    screenshots: true,
    frameStep: true,
    thumbnails: true
  }
});

export class FakeEngine {
  #events = new EventEmitter();
  #durationMs;
  #positionMs = 0;
  #released = false;

  constructor(options = {}) {
    this.name = "fake";
    this.#durationMs = options.durationMs ?? 60_000;
    this.capabilities = options.capabilities ?? defaultCapabilities;
    this.tracks = options.tracks ?? [
      { id: "v-1080p", type: "video", label: "1080p", width: 1920, height: 1080, selected: true },
      { id: "a-main", type: "audio", label: "Main", language: "und", channels: 2, selected: true },
      { id: "s-off", type: "subtitle", label: "Off", selected: true }
    ];
  }

  getCapabilities() {
    this.#assertNotReleased();
    return this.capabilities;
  }

  async prepare(source) {
    this.#assertNotReleased();
    this.source = source;
    this.#events.emit({ type: "prepared", durationMs: this.#durationMs });
    this.#events.emit({ type: "tracks_changed", tracks: this.tracks });
  }

  async play() {
    this.#assertNotReleased();
    this.#events.emit({ type: "first_frame_rendered", renderTimeMs: 1 });
  }

  async pause() {
    this.#assertNotReleased();
  }

  async stop() {
    this.#assertNotReleased();
    this.#positionMs = 0;
  }

  async seek(positionMs) {
    this.#assertNotReleased();
    this.#positionMs = Math.max(0, Math.min(positionMs, this.#durationMs));
    this.#events.emit({ type: "seek_completed", positionMs: this.#positionMs });
    this.#events.emit({
      type: "progress_changed",
      positionMs: this.#positionMs,
      durationMs: this.#durationMs
    });
  }

  async setRate(rate) {
    this.#assertNotReleased();
    this.rate = rate;
  }

  async setVolume(volume) {
    this.#assertNotReleased();
    this.volume = volume;
  }

  async setMuted(muted) {
    this.#assertNotReleased();
    this.muted = muted;
  }

  async setVideoFitMode(mode) {
    this.#assertNotReleased();
    this.videoFitMode = mode;
  }

  async setSubtitleDelay(delayMs) {
    this.#assertNotReleased();
    this.subtitleDelayMs = delayMs;
  }

  async setAudioDelay(delayMs) {
    this.#assertNotReleased();
    this.audioDelayMs = delayMs;
  }

  async setSubtitleStyle(style) {
    this.#assertNotReleased();
    this.subtitleStyle = style;
  }

  async selectTrack(trackId) {
    this.#assertNotReleased();
    const track = this.tracks.find((candidate) => candidate.id === trackId);
    if (!track) return;

    this.tracks = this.tracks.map((candidate) => {
      if (candidate.type !== track.type) return candidate;
      return { ...candidate, selected: candidate.id === trackId };
    });
    this.#events.emit({ type: "tracks_changed", tracks: this.tracks });
  }

  async setSurface(surface) {
    this.#assertNotReleased();
    this.surface = surface;
  }

  async release() {
    this.#released = true;
    this.#events.clear();
  }

  onEvent(listener) {
    return this.#events.subscribe(listener);
  }

  get released() {
    return this.#released;
  }

  #assertNotReleased() {
    if (this.#released) {
      throw new Error("Engine has been released");
    }
  }
}
