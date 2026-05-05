import {
  HtmlVideoEngine,
  LMZPlayer,
  LocalStorageProgressStore,
  WebAdaptiveEngine,
  WebSystemIntegration
} from "../../sdk/core/src/index.js";

const video = document.querySelector("#video");
const sourceInput = document.querySelector("#source");
const sourceFileInput = document.querySelector("#sourceFile");
const subtitleInput = document.querySelector("#subtitle");
const subtitleFileInput = document.querySelector("#subtitleFile");
const subtitleFormatInput = document.querySelector("#subtitleFormat");
const subtitleEncodingInput = document.querySelector("#subtitleEncoding");
const subtitleTrackInput = document.querySelector("#subtitleTrack");
const audioTrackInput = document.querySelector("#audioTrack");
const videoTrackInput = document.querySelector("#videoTrack");
const subtitleDelayInput = document.querySelector("#subtitleDelay");
const subtitleFontSizeInput = document.querySelector("#subtitleFontSize");
const subtitleColorInput = document.querySelector("#subtitleColor");
const subtitlePositionInput = document.querySelector("#subtitlePosition");
const subtitleLineInput = document.querySelector("#subtitleLine");
const subtitleSizeInput = document.querySelector("#subtitleSize");
const subtitleAlignInput = document.querySelector("#subtitleAlign");
const sourceTypeInput = document.querySelector("#sourceType");
const diagnostics = document.querySelector("#diagnostics");
const log = document.querySelector("#log");

const htmlEngine = new HtmlVideoEngine({ video });
const adaptiveEngine = new WebAdaptiveEngine({ video });
const progressStore = new LocalStorageProgressStore();
const player = new LMZPlayer({ engines: [adaptiveEngine, htmlEngine], progressStore });
const systemIntegration = new WebSystemIntegration();
systemIntegration.bindPlayer(player);
systemIntegration.setMetadata({
  title: "LMZ Web Validation",
  artist: "LMZ Player SDK"
});

const events = [];
let activeSourceObjectUrl = null;
let lastProgressFlushAt = 0;
player.onEvent((event) => {
  events.push(event);
  if (event.type === "tracks_changed") {
    renderTrackSelects(event.tracks);
  }
  renderLog();
});

document.querySelector("#load").addEventListener("click", async () => {
  if (sourceFileInput.files?.[0]) {
    await loadLocalSource();
  } else {
    await loadRemoteSource();
  }
});

document.querySelector("#loadLocal").addEventListener("click", async () => {
  await loadLocalSource();
});

async function loadRemoteSource() {
  const externalSubtitles = await getExternalSubtitles();

  await player.setSource({
    ...(sourceTypeInput.value === "adaptive_stream"
      ? { type: "adaptive_stream", manifestUrl: sourceInput.value, format: inferAdaptiveFormat(sourceInput.value) }
      : { type: "remote_url", url: sourceInput.value }),
    externalSubtitles
  });
  await player.prepare();
  renderLog();
}

async function loadLocalSource() {
  const file = sourceFileInput.files?.[0];
  if (!file) {
    events.push({ type: "validation_error", message: "Select a local video file first" });
    renderLog();
    return;
  }

  renderLocalFileDiagnostics(file);
  if (activeSourceObjectUrl) {
    URL.revokeObjectURL(activeSourceObjectUrl);
  }
  const url = URL.createObjectURL(file);
  activeSourceObjectUrl = url;
  await player.setSource({
    type: "local_file",
    uri: url,
    fileId: `${file.name}:${file.size}:${file.lastModified}`,
    displayName: file.name,
    expectedSize: file.size,
    lastModified: file.lastModified,
    mimeType: file.type,
    externalSubtitles: await getExternalSubtitles()
  });
  await player.prepare();
  renderLog();
}

function renderLocalFileDiagnostics(file) {
  const lowerName = file.name.toLowerCase();
  const messages = [];
  if (lowerName.endsWith(".mkv")) {
    messages.push("当前选择的是 MKV。浏览器 HTML video 通常不能完整支持 MKV 内嵌多音轨和内嵌字幕。");
    messages.push("如果音频是 DTS / DTS-HD / TrueHD，浏览器通常不能解码，可能出现无声音或音量按钮置灰。");
    messages.push("如果字幕是 PGS 图形字幕，浏览器不会直接显示；需要外挂 SRT/WebVTT，或后续接入 mpv/libVLC/FFmpeg 类原生引擎。");
  }
  diagnostics.textContent = messages.join(" ");
}

document.querySelector("#retry").addEventListener("click", async () => {
  await player.retry();
  renderLog();
});

document.querySelector("#play").addEventListener("click", async () => {
  await player.play();
  renderLog();
});

document.querySelector("#pause").addEventListener("click", async () => {
  await player.pause();
  renderLog();
});

document.querySelector("#seek").addEventListener("click", async () => {
  const current = player.getState().positionMs ?? Math.floor(video.currentTime * 1000) ?? 0;
  await player.seek(current + 5000);
  renderLog();
});

document.querySelector("#clearProgress").addEventListener("click", async () => {
  await progressStore.clearAll();
  events.push({ type: "progress_cleared" });
  renderLog();
});

document.querySelector("#applySubtitleDelay").addEventListener("click", async () => {
  await player.setSubtitleDelay(Number(subtitleDelayInput.value));
  renderLog();
});

document.querySelector("#applySubtitleStyle").addEventListener("click", async () => {
  await player.setSubtitleStyle({
    fontSize: subtitleFontSizeInput.value,
    color: subtitleColorInput.value,
    positionPercent: Number(subtitlePositionInput.value),
    linePercent: Number(subtitleLineInput.value),
    sizePercent: Number(subtitleSizeInput.value),
    align: subtitleAlignInput.value
  });
  renderLog();
});

document.querySelector("#applySubtitleTrack").addEventListener("click", async () => {
  await player.selectTrack(subtitleTrackInput.value);
  renderLog();
});

document.querySelector("#applyAudioTrack").addEventListener("click", async () => {
  if (!audioTrackInput.value) return;
  await player.selectTrack(audioTrackInput.value);
  renderLog();
});

document.querySelector("#applyVideoTrack").addEventListener("click", async () => {
  if (!videoTrackInput.value) return;
  await player.selectTrack(videoTrackInput.value);
  renderLog();
});

subtitleTrackInput.addEventListener("change", async () => {
  if (!subtitleTrackInput.value) return;
  await player.selectTrack(subtitleTrackInput.value);
  renderLog();
});

audioTrackInput.addEventListener("change", async () => {
  if (!audioTrackInput.value) return;
  await player.selectTrack(audioTrackInput.value);
  renderLog();
});

videoTrackInput.addEventListener("change", async () => {
  if (!videoTrackInput.value) return;
  await player.selectTrack(videoTrackInput.value);
  renderLog();
});

document.querySelector("#pip").addEventListener("click", async () => {
  if (player.getState().pictureInPictureActive) {
    await player.exitPictureInPicture();
  } else {
    await player.enterPictureInPicture();
  }
  renderLog();
});

window.addEventListener("beforeunload", () => {
  saveProgressNow();
  if (activeSourceObjectUrl) {
    URL.revokeObjectURL(activeSourceObjectUrl);
  }
});

video.addEventListener("timeupdate", () => {
  const now = Date.now();
  if (now - lastProgressFlushAt < 5000) return;
  lastProgressFlushAt = now;
  saveProgressNow();
});

video.addEventListener("pagehide", saveProgressNow);

function saveProgressNow() {
  const state = player.getState();
  if (!state.source || state.positionMs < 1000) return;
  const selected = {
    audioTrackId: state.tracks.find((track) => track.type === "audio" && track.selected)?.id,
    subtitleTrackId: state.tracks.find((track) => track.type === "subtitle" && track.selected)?.id,
    videoTrackId: state.tracks.find((track) => track.type === "video" && track.selected)?.id
  };
  progressStore.put({
    contentId: state.resolvedSource?.contentId ?? buildContentId(state.source),
    sourceType: state.source.type,
    durationMs: state.durationMs,
    positionMs: state.positionMs,
    completionRatio: state.durationMs ? state.positionMs / state.durationMs : 0,
    completed: Boolean(state.durationMs && state.durationMs - state.positionMs < 30_000),
    subtitleDelayMs: state.subtitleDelayMs,
    playbackRate: state.rate,
    updatedAt: Date.now(),
    ...selected
  });
}

async function getExternalSubtitles() {
  const files = Array.from(subtitleFileInput.files ?? []);
  if (files.length > 0) {
    return Promise.all(files.map(async (file, index) => ({
      id: `s-local-${index}`,
      format: inferSubtitleFormat(file.name, subtitleFormatInput.value),
      text: await file.arrayBuffer(),
      encoding: subtitleEncodingInput.value,
      language: "und",
      label: file.name,
      default: index === 0
    })));
  }

  return subtitleInput.value
    ? [{
        id: "s-remote",
        format: subtitleFormatInput.value,
        url: subtitleInput.value,
        language: "en",
        label: subtitleFormatInput.value.toUpperCase()
      }]
    : [];
}

function renderTrackSelects(tracks) {
  renderTrackSelect(subtitleTrackInput, tracks.filter((track) => track.type === "subtitle"), "字幕：无");
  renderTrackSelect(audioTrackInput, tracks.filter((track) => track.type === "audio"), "音轨：无");
  renderTrackSelect(videoTrackInput, tracks.filter((track) => track.type === "video"), "视频轨道：无");
}

function renderTrackSelect(select, tracks, emptyLabel) {
  const previous = select.value;
  const options = tracks.length > 0
    ? tracks.map((track) => {
        const option = document.createElement("option");
        option.value = track.id;
        option.textContent = formatTrackLabel(track);
        option.selected = track.selected || track.id === previous;
        return option;
      })
    : [new Option(emptyLabel, "")];
  select.replaceChildren(...options);
}

function formatTrackLabel(track) {
  const typeLabel = track.type === "audio" ? "音轨" : track.type === "subtitle" ? "字幕" : "视频轨道";
  const parts = [
    typeLabel,
    track.label,
    track.language,
    track.codec,
    track.width && track.height ? `${track.width}x${track.height}` : undefined
  ].filter(Boolean);
  return parts.length > 1 ? parts.join(" / ") : `${typeLabel}: ${track.id}`;
}

function inferAdaptiveFormat(url) {
  if (url.includes(".mpd")) return "dash";
  return "hls";
}

function inferSubtitleFormat(name, fallback) {
  if (name.toLowerCase().endsWith(".srt")) return "srt";
  if (name.toLowerCase().endsWith(".vtt")) return "vtt";
  return fallback;
}

function buildContentId(source) {
  if (source.type === "local_file") {
    return `local:${source.fileId ?? source.uri}:${source.expectedSize ?? ""}:${source.lastModified ?? ""}`;
  }
  if (source.type === "adaptive_stream") {
    return `stream:${source.cacheKey ?? source.manifestUrl}`;
  }
  if (source.type === "remote_url") {
    return `url:${source.cacheKey ?? source.url}`;
  }
  return `source:${JSON.stringify(source)}`;
}

function renderLog() {
  log.textContent = JSON.stringify({
    state: player.getState(),
    video: {
      muted: video.muted,
      volume: video.volume,
      currentTime: video.currentTime,
      duration: video.duration,
      paused: video.paused
    },
    mediaSession: {
      supported: systemIntegration.isSupported()
    },
    events: events.slice(-12).map((event) => event.type),
    lastEvent: events.at(-1)
  }, null, 2);
}

renderLog();
