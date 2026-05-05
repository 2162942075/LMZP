# LMZ Player SDK API Draft

Version: 0.1
Date: 2026-05-05

## 1. Design Goals

- Stable public API across platforms.
- UI-independent headless control.
- Optional default UI built on the same API.
- Explicit capability query.
- Normalized events and errors.
- Host app can replace source, progress and UI behavior.

## 2. Core Objects

```ts
interface LMZPlayer {
  setSource(source: PlayerSource, options?: SourceOptions): Promise<void>;
  setPlaylist(items: PlaylistItem[], startIndex?: number): Promise<void>;
  prepare(): Promise<void>;
  retry(): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  seekBy(deltaMs: number): Promise<void>;
  setRate(rate: number): Promise<void>;
  setVolume(volume: number): Promise<void>;
  setMuted(muted: boolean): Promise<void>;
  setVideoFitMode(mode: VideoFitMode): Promise<void>;
  selectTrack(trackId: string): Promise<void>;
  setSubtitleStyle(style: SubtitleStyle): Promise<void>;
  enterPictureInPicture(): Promise<void>;
  exitPictureInPicture(): Promise<void>;
  startExternalPlayback(target: ExternalPlaybackTarget): Promise<void>;
  stopExternalPlayback(): Promise<void>;
  getState(): PlayerStateSnapshot;
  getCapabilities(): PlayerCapabilities;
  release(): Promise<void>;
  onEvent(listener: PlayerEventListener): Subscription;
}
```

## 3. Source Types

```ts
type PlayerSource =
  | LocalFileSource
  | RemoteUrlSource
  | AdaptiveStreamSource
  | CloudDriveSource
  | DrmSource;
```

```ts
type LocalFileSource = {
  type: "local_file";
  uri: string;
  fileId?: string;
  displayName?: string;
  expectedSize?: number;
  lastModified?: number;
  mimeType?: string;
  externalSubtitles?: SubtitleSource[];
};
```

```ts
type RemoteUrlSource = {
  type: "remote_url";
  url: string;
  headers?: Record<string, string>;
  cacheKey?: string;
  mimeType?: string;
};
```

```ts
type AdaptiveStreamSource = {
  type: "adaptive_stream";
  manifestUrl: string;
  format: "hls" | "dash" | "smooth";
  headers?: Record<string, string>;
  cacheKey?: string;
  drm?: DrmConfig;
};
```

```ts
type CloudDriveSource = {
  type: "cloud_drive";
  provider: string;
  accountId?: string;
  fileId: string;
  revision?: string;
  etag?: string;
  size?: number;
  displayName?: string;
};
```

## 4. State Snapshot

```ts
type PlayerStateSnapshot = {
  state: PlayerState;
  source?: PlayerSource;
  playlist?: PlaylistSnapshot;
  durationMs?: number;
  positionMs: number;
  bufferedPositionMs?: number;
  bufferedRanges?: TimeRange[];
  rate: number;
  volume: number;
  muted: boolean;
  videoSize?: VideoSize;
  tracks: MediaTrack[];
  selectedTrackIds: string[];
  error?: PlayerError;
};
```

Progress records are keyed by the source content id. The default progress manager saves and restores:

- `positionMs`
- selected `videoTrackId`, `audioTrackId` and `subtitleTrackId`
- `subtitleDelayMs`
- `playbackRate`

Position restore is skipped for very short positions and near-end records. Preference restore still applies when a valid saved record exists.

Web integrations can use `LocalStorageProgressStore` to persist progress across page reloads:

```ts
const player = new LMZPlayer({
  engines: [webEngine],
  progressStore: new LocalStorageProgressStore()
});
```

```ts
type PlayerState =
  | "idle"
  | "resolving_source"
  | "preparing"
  | "ready"
  | "playing"
  | "paused"
  | "buffering"
  | "seeking"
  | "ended"
  | "failed"
  | "released";
```

## 5. Events

```ts
type PlayerEvent =
  | { type: "state_changed"; state: PlayerState; previousState: PlayerState }
  | { type: "source_resolved"; source: ResolvedSource }
  | { type: "prepared"; durationMs?: number }
  | { type: "retry_started"; source: PlayerSource; contentId?: string }
  | { type: "first_frame_rendered"; renderTimeMs: number }
  | { type: "progress_changed"; positionMs: number; durationMs?: number }
  | { type: "buffered_changed"; bufferedPositionMs?: number; durationMs?: number }
  | { type: "buffering_start" }
  | { type: "buffering_end" }
  | { type: "seek_completed"; positionMs: number }
  | { type: "tracks_changed"; tracks: MediaTrack[] }
  | { type: "subtitle_cue"; cue: SubtitleCue }
  | { type: "video_size_changed"; size: VideoSize }
  | { type: "playlist_changed"; playlist: PlaylistSnapshot }
  | { type: "chapter_changed"; chapter?: Chapter }
  | { type: "ended"; positionMs?: number; durationMs?: number }
  | { type: "picture_in_picture_changed"; active: boolean }
  | { type: "external_playback_changed"; session: ExternalPlaybackSession }
  | { type: "error"; error: PlayerError }
  | { type: "analytics"; stats: PlaybackStats };
```

Subtitle style fields are normalized across platforms. In addition to visual CSS, Web subtitle adapters may map these fields into WebVTT cue settings when generating tracks from SRT input:

- `positionPercent`
- `linePercent`
- `sizePercent`
- `align`

## 6. Track Model

```ts
type MediaTrack = {
  id: string;
  type: "video" | "audio" | "subtitle";
  language?: string;
  label?: string;
  codec?: string;
  bitrate?: number;
  width?: number;
  height?: number;
  frameRate?: number;
  channels?: number;
  sampleRate?: number;
  role?: "main" | "commentary" | "dub" | "caption" | "forced";
  selected: boolean;
};
```

## 7. Error Model

```ts
type PlayerError = {
  code: PlayerErrorCode;
  message: string;
  retryable: boolean;
  engine?: string;
  platformCode?: string;
  fallbackAvailable?: boolean;
};
```

Public errors should be stable. Platform-native errors should be included only as diagnostic details.

## 8. UI Integration

Host app custom UI should use:

- `getState()`.
- `getCapabilities()`.
- `onEvent()`.
- Public control commands.

No custom UI should call engine adapters directly.
