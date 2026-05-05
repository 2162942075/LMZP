import { EventEmitter } from "../event-emitter.js";
import { LMZPlayerError, PlayerErrorCode } from "../errors.js";
import {
  normalizeSubtitleStyle,
  srtToWebVtt,
  subtitleStyleToCueCss,
  subtitleStyleToWebVttCueSettings
} from "../subtitles/index.js";

const defaultCapabilities = Object.freeze({
  containers: ["mp4", "webm", "ogg"],
  videoCodecs: ["h264", "vp9", "av1"],
  audioCodecs: ["aac", "opus", "vorbis"],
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

export class HtmlVideoEngine {
  #events = new EventEmitter();
  #released = false;
  #video;
  #tracks = [];
  #subtitleElements = [];
  #subtitleObjectUrls = [];
  #documentRef;
  #fetchRef;
  #urlRef;
  #externalSubtitles = [];
  #subtitleDelayMs = 0;
  #subtitleStyle = normalizeSubtitleStyle();
  #subtitleStyleElement = null;
  #videoEventListeners = [];

  constructor(options = {}) {
    this.name = "html-video";
    this.capabilities = options.capabilities ?? defaultCapabilities;
    this.#video = options.video ?? createVideoFacade();
    this.#documentRef = options.documentRef ?? globalThis.document ?? null;
    this.#fetchRef = options.fetch ?? globalThis.fetch?.bind(globalThis) ?? null;
    this.#urlRef = options.url ?? globalThis.URL ?? null;
    this.#tracks = options.tracks ?? [
      { id: "v-auto", type: "video", label: "Auto", selected: true },
      { id: "a-main", type: "audio", label: "Main", language: "und", selected: true },
      { id: "s-off", type: "subtitle", label: "Off", selected: true }
    ];
    this.#bindVideoEvents();
  }

  getCapabilities() {
    this.#assertNotReleased();
    return this.capabilities;
  }

  async prepare(source) {
    this.#assertNotReleased();
    this.source = source;
    this.#video.src = source.url ?? source.manifestUrl ?? source.uri ?? "";
    this.#externalSubtitles = source.externalSubtitles ?? [];
    await this.#applyExternalSubtitles(this.#externalSubtitles, { preserveSelection: false });
    this.#events.emit({ type: "prepared", durationMs: this.#video.duration ?? 0 });
    this.#events.emit({ type: "tracks_changed", tracks: this.#tracks });
  }

  async play() {
    this.#assertNotReleased();
    await this.#video.play();
    this.#events.emit({ type: "first_frame_rendered", renderTimeMs: 1 });
  }

  async pause() {
    this.#assertNotReleased();
    await this.#video.pause();
  }

  async stop() {
    this.#assertNotReleased();
    this.#video.currentTime = 0;
  }

  async seek(positionMs) {
    this.#assertNotReleased();
    this.#video.currentTime = positionMs / 1000;
    this.#events.emit({ type: "seek_completed", positionMs });
    this.#events.emit({
      type: "progress_changed",
      positionMs,
      durationMs: this.#video.duration ? this.#video.duration * 1000 : undefined
    });
  }

  async setRate(rate) {
    this.#assertNotReleased();
    this.#video.playbackRate = rate;
  }

  async setVolume(volume) {
    this.#assertNotReleased();
    this.#video.volume = volume;
  }

  async setMuted(muted) {
    this.#assertNotReleased();
    this.#video.muted = muted;
  }

  async setVideoFitMode(mode) {
    this.#assertNotReleased();
    this.videoFitMode = mode;
  }

  async setSubtitleDelay(delayMs) {
    this.#assertNotReleased();
    this.#subtitleDelayMs = Number(delayMs) || 0;
    await this.#applyExternalSubtitles(this.#externalSubtitles, { preserveSelection: true });
    this.#events.emit({ type: "subtitle_delay_changed", delayMs: this.#subtitleDelayMs });
    this.#events.emit({ type: "tracks_changed", tracks: this.#tracks });
  }

  async setSubtitleStyle(style) {
    this.#assertNotReleased();
    this.#subtitleStyle = normalizeSubtitleStyle(style);
    this.#applySubtitleStyle();
    await this.#applyExternalSubtitles(this.#externalSubtitles, { preserveSelection: true });
    this.#events.emit({ type: "subtitle_style_changed", style: this.#subtitleStyle });
    this.#events.emit({ type: "tracks_changed", tracks: this.#tracks });
  }

  async selectTrack(trackId) {
    this.#assertNotReleased();
    const track = this.#tracks.find((candidate) => candidate.id === trackId);
    if (!track) return;

    this.#tracks = this.#tracks.map((candidate) => {
      if (candidate.type !== track.type) return candidate;
      return { ...candidate, selected: candidate.id === trackId };
    });
    if (track.type === "subtitle") {
      this.#syncSubtitleModes(trackId);
    }
    this.#events.emit({ type: "tracks_changed", tracks: this.#tracks });
  }

  async setSurface(surface) {
    this.#assertNotReleased();
    this.surface = surface;
  }

  async enterPictureInPicture() {
    this.#assertNotReleased();
    if (!this.#video.requestPictureInPicture) return false;
    await this.#video.requestPictureInPicture();
    this.#events.emit({ type: "picture_in_picture_changed", active: true });
    return true;
  }

  async exitPictureInPicture(documentRef = this.#documentRef ?? globalThis.document) {
    this.#assertNotReleased();
    if (!documentRef?.exitPictureInPicture) return false;
    await documentRef.exitPictureInPicture();
    this.#events.emit({ type: "picture_in_picture_changed", active: false });
    return true;
  }

  async release() {
    this.#released = true;
    this.#unbindVideoEvents();
    this.#removeSubtitleElements();
    this.#removeSubtitleStyle();
    this.#events.clear();
  }

  onEvent(listener) {
    return this.#events.subscribe(listener);
  }

  #assertNotReleased() {
    if (this.#released) {
      throw new Error("Engine has been released");
    }
  }

  async #applyExternalSubtitles(subtitles, options = {}) {
    const previousSelectedSubtitleId = options.preserveSelection
      ? this.#tracks.find((track) => track.type === "subtitle" && track.selected)?.id
      : undefined;
    this.#removeSubtitleElements();
    const subtitleTracks = [];

    for (const [index, subtitle] of subtitles.entries()) {
      if (!isSupportedExternalSubtitle(subtitle)) continue;

      const id = subtitle.id ?? `s-${index}`;
      const normalized = await this.#normalizeSubtitle(subtitle, id);
      const element = this.#createSubtitleElement(normalized, id);
      if (element) {
        this.#subtitleElements.push(element);
        this.#video.appendChild?.(element);
      }

      subtitleTracks.push({
        id,
        type: "subtitle",
        label: subtitle.label ?? subtitle.language ?? `Subtitle ${index + 1}`,
        language: subtitle.language,
        role: subtitle.forced ? "forced" : undefined,
        selected: Boolean(subtitle.default)
      });
    }

    if (subtitleTracks.length === 0) return;

    const hasSelectedSubtitle = subtitleTracks.some((track) => track.selected);
    this.#tracks = [
      ...this.#tracks.filter((track) => track.type !== "subtitle"),
      { id: "s-off", type: "subtitle", label: "Off", selected: !hasSelectedSubtitle },
      ...subtitleTracks
    ];

    if (!options.preserveSelection || previousSelectedSubtitleId === undefined) {
      return;
    }

    const selectedTrack =
      this.#tracks.find((track) => track.id === previousSelectedSubtitleId) ??
      this.#tracks.find((track) => track.type === "subtitle" && track.selected);

    if (!selectedTrack) return;

    this.#tracks = this.#tracks.map((track) => {
      if (track.type !== "subtitle") return track;
      return { ...track, selected: track.id === selectedTrack.id };
    });

    if (selectedTrack.id !== "s-off") {
      this.#syncSubtitleModes(selectedTrack.id);
    } else {
      this.#syncSubtitleModes("s-off");
    }
  }

  #createSubtitleElement(subtitle, id) {
    if (!this.#documentRef?.createElement) return null;

    const element = this.#documentRef.createElement("track");
    element.kind = subtitle.kind ?? "subtitles";
    element.src = subtitle.url ?? subtitle.uri;
    element.srclang = subtitle.language ?? "";
    element.label = subtitle.label ?? subtitle.language ?? "Subtitle";
    element.default = Boolean(subtitle.default);
    element.dataset = element.dataset ?? {};
    element.dataset.lmzTrackId = id;
    return element;
  }

  #removeSubtitleElements() {
    for (const element of this.#subtitleElements) {
      element.remove?.();
    }
    this.#subtitleElements = [];
    for (const objectUrl of this.#subtitleObjectUrls) {
      this.#urlRef?.revokeObjectURL?.(objectUrl);
    }
    this.#subtitleObjectUrls = [];
    this.#tracks = this.#tracks.filter((track) => track.type !== "subtitle");
    this.#tracks.push({ id: "s-off", type: "subtitle", label: "Off", selected: true });
  }

  #syncSubtitleModes(trackId) {
    for (const element of this.#subtitleElements) {
      if (element.track) {
        element.track.mode = element.dataset?.lmzTrackId === trackId ? "showing" : "disabled";
      }
    }
  }

  async #normalizeSubtitle(subtitle, id) {
    try {
      if (subtitle.format === "srt" || subtitle.mimeType === "application/x-subrip") {
        const srtText = await this.#readSubtitleText(subtitle);
        const webVtt = srtToWebVtt(srtText, {
          delayMs: this.#subtitleDelayMs,
          cueSettings: subtitleStyleToWebVttCueSettings(this.#subtitleStyle)
        });
        const url = this.#createTextTrackObjectUrl(webVtt);
        return { ...subtitle, format: "vtt", mimeType: "text/vtt", url };
      }

      if (isWebVttSubtitle(subtitle) && subtitle.text) {
        const vttText = await this.#readSubtitleText(subtitle);
        const url = this.#createTextTrackObjectUrl(vttText);
        return { ...subtitle, format: "vtt", mimeType: "text/vtt", url };
      }

      if (isWebVttSubtitle(subtitle) && subtitle.uri && !subtitle.url) {
        return { ...subtitle, url: subtitle.uri };
      }

      return subtitle;
    } catch (error) {
      throw new LMZPlayerError(
        PlayerErrorCode.SUBTITLE_PARSE_FAILED,
        `Failed to load subtitle track: ${id}`,
        { cause: error, engine: this.name, retryable: true }
      );
    }
  }

  async #readSubtitleText(subtitle) {
    if (typeof subtitle.text === "string") {
      return subtitle.text;
    }

    if (subtitle.text instanceof ArrayBuffer || ArrayBuffer.isView(subtitle.text)) {
      return decodeSubtitleBuffer(subtitle.text, subtitle.encoding);
    }

    if (subtitle.text?.arrayBuffer) {
      const buffer = await subtitle.text.arrayBuffer();
      return decodeSubtitleBuffer(buffer, subtitle.encoding);
    }

    if (subtitle.url || subtitle.uri) {
      return this.#fetchText(subtitle.url ?? subtitle.uri, subtitle.encoding);
    }

    throw new Error("Subtitle text or URL is required");
  }

  async #fetchText(url, encoding = "utf-8") {
    if (!this.#fetchRef) {
      throw new Error("Fetching subtitle URL is not available in this environment");
    }

    const response = await this.#fetchRef(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch subtitle: ${response.status}`);
    }

    const buffer = await response.arrayBuffer();
    return decodeSubtitleBuffer(buffer, encoding);
  }

  #createTextTrackObjectUrl(text) {
    if (!this.#urlRef?.createObjectURL || typeof Blob === "undefined") {
      return `data:text/vtt;charset=utf-8,${encodeURIComponent(text)}`;
    }

    const objectUrl = this.#urlRef.createObjectURL(new Blob([text], { type: "text/vtt" }));
    this.#subtitleObjectUrls.push(objectUrl);
    return objectUrl;
  }

  #applySubtitleStyle() {
    if (!this.#documentRef?.createElement) return;

    if (!this.#subtitleStyleElement) {
      this.#subtitleStyleElement = this.#documentRef.createElement("style");
      this.#documentRef.head?.appendChild?.(this.#subtitleStyleElement);
    }

    this.#subtitleStyleElement.textContent = subtitleStyleToCueCss(this.#subtitleStyle);
  }

  #removeSubtitleStyle() {
    this.#subtitleStyleElement?.remove?.();
    this.#subtitleStyleElement = null;
  }

  #bindVideoEvents() {
    if (!this.#video?.addEventListener) return;
    this.#videoEventListeners = [
      ["error", () => {
        const error = normalizeVideoElementError(this.#video.error, this.name);
        this.#events.emit({ type: "error", error: error.toJSON() });
      }],
      ["waiting", () => {
        this.#events.emit({ type: "buffering_start" });
      }],
      ["playing", () => {
        this.#events.emit({ type: "buffering_end" });
      }],
      ["ended", () => {
        this.#events.emit({
          type: "ended",
          positionMs: toMilliseconds(this.#video.currentTime),
          durationMs: toMilliseconds(this.#video.duration)
        });
      }],
      ["timeupdate", () => {
        this.#events.emit({
          type: "progress_changed",
          positionMs: toMilliseconds(this.#video.currentTime),
          durationMs: toMilliseconds(this.#video.duration),
          bufferedPositionMs: getBufferedPositionMs(this.#video)
        });
      }],
      ["progress", () => {
        this.#events.emit({
          type: "buffered_changed",
          bufferedPositionMs: getBufferedPositionMs(this.#video),
          durationMs: toMilliseconds(this.#video.duration)
        });
      }]
    ];

    for (const [type, listener] of this.#videoEventListeners) {
      this.#video.addEventListener(type, listener);
    }
  }

  #unbindVideoEvents() {
    for (const [type, listener] of this.#videoEventListeners) {
      this.#video?.removeEventListener?.(type, listener);
    }
    this.#videoEventListeners = [];
  }
}

function isSupportedExternalSubtitle(subtitle) {
  return isWebVttSubtitle(subtitle)
    || subtitle.format === "srt"
    || subtitle.mimeType?.startsWith("application/x-subrip");
}

function decodeSubtitleBuffer(buffer, encoding = "utf-8") {
  const bytes = buffer instanceof ArrayBuffer
    ? new Uint8Array(buffer)
    : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function isWebVttSubtitle(subtitle) {
  return subtitle.format === "vtt" || subtitle.mimeType?.startsWith("text/vtt");
}

function normalizeVideoElementError(error, engine) {
  const code = mediaErrorCodeToPlayerErrorCode(error?.code);
  return new LMZPlayerError(
    code,
    error?.message || `Video element error: ${code}`,
    {
      engine,
      platformCode: error?.code ? `MediaError:${error.code}` : undefined,
      retryable: code === PlayerErrorCode.NETWORK_TIMEOUT || code === PlayerErrorCode.SOURCE_NOT_FOUND
    }
  );
}

function mediaErrorCodeToPlayerErrorCode(code) {
  if (code === 1) return PlayerErrorCode.SOURCE_PERMISSION_DENIED;
  if (code === 2) return PlayerErrorCode.NETWORK_TIMEOUT;
  if (code === 3) return PlayerErrorCode.DECODER_INIT_FAILED;
  if (code === 4) return PlayerErrorCode.CODEC_UNSUPPORTED;
  return PlayerErrorCode.UNKNOWN;
}

function getBufferedPositionMs(video) {
  const ranges = video.buffered;
  if (!ranges?.length) return undefined;

  let end = 0;
  for (let index = 0; index < ranges.length; index += 1) {
    end = Math.max(end, ranges.end(index));
  }
  return toMilliseconds(end);
}

function toMilliseconds(seconds) {
  const number = Number(seconds);
  if (!Number.isFinite(number)) return undefined;
  return Math.max(0, Math.floor(number * 1000));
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
