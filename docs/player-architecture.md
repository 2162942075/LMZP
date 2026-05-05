# LMZ Player SDK Architecture

Version: 0.3
Date: 2026-05-05

## 1. Goal

Build LMZ Player SDK, a video playback SDK that can be embedded into host apps on Android, iOS, macOS, Windows, Web, Flutter, React Native, Unity and other runtimes.

The SDK must support:

- Local video playback.
- Remote HTTP/HTTPS playback.
- Cloud drive and private storage playback.
- HLS/DASH adaptive streaming.
- Multiple audio tracks, subtitle tracks and quality tracks.
- Playback progress persistence and cross-device resume.
- Correct SDR/HDR color handling.
- DRM through platform security paths.
- Offline cache and download where licensing permits.
- Unified app-facing API and consistent error/analytics model.

The SDK must not become a standalone media player application. Host apps own product flows such as login, account management, cloud-drive browsing, media-library scanning, recommendation, payment, navigation and app-specific settings.

SDK responsibility:

```text
Playback, render surface, state, tracks, subtitles, progress hooks, cache, DRM abstraction,
system media integration, optional default PlayerView and platform engine adapters.
```

Host app responsibility:

```text
File picking, cloud-drive account UI, content lists, business permissions, media library,
navigation, user profiles, monetization, recommendation and product-specific UI.
```

## 2. Core Principle

Do not force every platform to use one identical playback implementation. The recommended architecture is:

```text
LMZ Player SDK API
+ Headless player core with no UI dependency
+ Optional default PlayerView / UI kit
+ Platform-native engines for DRM, HDR, power efficiency and system integration
+ Optional open-source engine adapters such as libVLC, libmpv, GStreamer or FFmpeg-based custom engine
+ Shared modules for source resolution, track management, progress, cache and analytics
```

This avoids the main failure mode of cross-platform players: losing platform-native capabilities while still not achieving full format compatibility.

## 3. High-Level Architecture

```text
App Layer
  Android / iOS / macOS / Windows / Web / Flutter / React Native / Unity

SDK Facade
  HeadlessPlayer
  PlayerController
  Optional PlayerView
  EventBus
  ErrorMapper

Playback Orchestration
  PlayerSession
  StateMachine
  SourceResolver
  EngineSelector
  CapabilityRegistry
  TrackManager
  SubtitleManager
  ProgressManager
  PlaylistManager
  ChapterManager
  ThumbnailManager
  CacheManager
  DrmManager
  SystemIntegrationManager
  AnalyticsCollector

Playback Engines
  NativeEngine
    Android: Media3 ExoPlayer
    Apple: AVPlayer / AVFoundation
    Windows: Media Foundation / MediaPlayerElement
    Web: HTMLVideoElement / MSE / EME / WebCodecs

  CustomEngine
    Demux: FFmpeg libavformat
    Decode: FFmpeg libavcodec + platform hardware decoders
    Video Render: D3D11/D3D12, Metal, OpenGL ES or Vulkan
    Audio Render: WASAPI, CoreAudio, AAudio/OpenSL ES
    Subtitle Render: libass + custom text subtitle renderer

  OpenSourceEngineAdapters
    libVLC: cross-platform general playback
    libmpv: advanced local playback and subtitles, license-sensitive
    GStreamer: professional media pipeline
    Web: Video.js, Shaka Player, hls.js or dash.js where appropriate
```

## 4. Platform Engine Strategy

| Platform | Preferred native engine | Custom pipeline role |
| --- | --- | --- |
| Android | Media3 ExoPlayer | Complex local files, custom render, special protocols |
| iOS | AVPlayer / AVFoundation | Advanced subtitles, unsupported containers, frame processing |
| macOS | AVPlayer / AVFoundation | Same as iOS, plus professional local-file workflows |
| Windows | Media Foundation / MediaPlayerElement, libVLC or libmpv adapter | Broad container support, custom rendering and subtitle pipeline |
| Web | HTMLVideoElement + MSE/EME | WebCodecs for advanced use cases where browser support allows |
| Linux | GStreamer, libVLC, libmpv or FFmpeg pipeline | Usually primary engine unless a native platform API is selected |

Engine selection should be policy-driven:

```text
DRM content -> NativeEngine
HDR/Dolby Vision content -> NativeEngine first
HLS/DASH commercial streaming -> NativeEngine first
Local MKV/AVI/complex subtitle files -> CustomEngine first
Need custom filters/frame extraction -> CustomEngine first
Unsupported codec/container -> Try fallback engine
```

Recommended open-source/free engine usage:

```text
Android -> Media3 ExoPlayer
Apple platforms -> AVPlayer first, optional custom adapter for unsupported local files
Desktop -> libVLC or libmpv adapter, with license review
Complex media pipeline -> GStreamer or FFmpeg-based custom engine
Web -> HTML video + Video.js/Shaka/hls.js/dash.js depending on stream type
```

## 5. Capability Negotiation

The first version of this document described engine selection but did not define a capability contract. That is a real architectural risk: apps need to know whether a feature is unavailable, available natively or available only through a fallback engine.

Add a `CapabilityRegistry` per platform and per engine.

```ts
type PlayerCapabilities = {
  containers: string[];
  videoCodecs: string[];
  audioCodecs: string[];
  subtitleFormats: string[];
  hdr: {
    hdr10: boolean;
    hlg: boolean;
    dolbyVision: boolean;
    toneMapping: boolean;
  };
  drm: {
    widevine?: boolean;
    fairplay?: boolean;
    playready?: boolean;
    offlineLicense?: boolean;
  };
  features: {
    pip: boolean;
    cast: boolean;
    airPlay: boolean;
    backgroundPlayback: boolean;
    lockScreenControls: boolean;
    externalDisplay: boolean;
    screenshots: boolean;
    frameStep: boolean;
    thumbnails: boolean;
  };
};
```

Selection flow:

```text
Probe source metadata
-> Query NativeEngine capabilities
-> Query CustomEngine capabilities
-> Apply business policy: DRM, license, battery, quality, latency
-> Select engine
-> Expose unavailable features to PlayerView
-> Preserve state if fallback is attempted
```

Fallback rules:

- Never fallback from a DRM secure path into a non-secure custom path.
- Preserve position, selected tracks, rate, fit mode and progress state when switching engines.
- Avoid silent fallback if visual quality changes materially, such as HDR becoming SDR.
- Report fallback reason through analytics and debug events.
- If fallback fails, expose the original and fallback errors together.

## 6. Unified Public API

```ts
player.setSource(source, options)
player.setPlaylist(items, startIndex)
player.prepare()
player.play()
player.pause()
player.stop()
player.next()
player.previous()
player.seek(positionMs)
player.seekBy(deltaMs)
player.setRate(rate)
player.setVolume(volume)
player.setMuted(muted)
player.selectAudioTrack(trackId)
player.selectSubtitleTrack(trackId)
player.selectVideoTrack(trackId)
player.setSubtitleStyle(style)
player.setVideoFitMode(mode)
player.enterFullscreen()
player.exitFullscreen()
player.enterPictureInPicture()
player.exitPictureInPicture()
player.startCast(target)
player.stopCast()
player.getProgress()
player.release()
```

Events:

```ts
onStateChanged
onSourceResolved
onPrepared
onFirstFrameRendered
onBufferingStart
onBufferingEnd
onTracksChanged
onProgressChanged
onSeekCompleted
onSubtitleCue
onVideoSizeChanged
onChapterChanged
onPlaylistChanged
onFullscreenChanged
onPictureInPictureChanged
onCastSessionChanged
onSystemCommand
onError
onPlaybackStats
```

## 7. Player Experience and UI Integration

The SDK should support both a headless player and a default `PlayerView`. The default view must be optional. Host apps can ignore SDK UI completely and build their own UI directly on top of the headless player API.

### 7.1 PlayerView Contract

```text
PlayerView
  TransportControls
  Timeline
  TrackMenu
  SubtitleMenu
  QualityMenu
  MoreMenu
  GestureLayer
  LoadingOverlay
  ErrorOverlay
  CastOverlay
  PiPButton
  FullscreenButton
```

Required controls:

- Play/pause.
- Seek bar with buffered ranges.
- Skip forward/backward.
- Current time and remaining time.
- Audio track selection.
- Subtitle selection and subtitle style.
- Quality selection and auto/manual mode.
- Playback speed.
- Fit mode: contain, cover, fill, original size where relevant.
- Fullscreen/window mode.
- Picture in Picture where supported.
- Cast/AirPlay route selection where supported.
- Next/previous item when a playlist exists.

### 7.2 Optional Apple-Style Visual Requirements

When the optional LMZ default UI uses the Apple-inspired design documents in `docs/apple`, the player UI should follow these rules:

- Use black as the default playback canvas.
- Keep controls visually quiet and let the video remain the focus.
- Use translucent dark glass overlays for top and bottom control bars.
- Use Apple Blue `#0071e3` only for focus, active state and primary interactive emphasis.
- Prefer circular media controls with at least 44x44 pt/touch-pixel targets.
- Avoid heavy cards, borders or decorative gradients over the video.
- Use simple icon controls for play, pause, skip, subtitles, audio, PiP, cast and fullscreen.
- Auto-hide controls during playback, but keep them visible while paused, buffering, scrubbing, menus are open or accessibility focus is inside the control layer.
- Provide light and dark style tokens for library/detail screens, while the playback surface remains dark-first.

These visual rules must not leak into `sdk-core`. They belong only to `sdk-ui` or host-app UI implementations.

### 7.3 Input Model

Support multiple input styles consistently:

| Input | Expected behavior |
| --- | --- |
| Touch/click | Tap to reveal controls; drag timeline to scrub |
| Keyboard | Space toggles play/pause; arrows seek; Esc exits fullscreen |
| TV remote | Select toggles controls; directional keys navigate focus |
| Headset/media keys | Play/pause/next/previous through system media session |
| Gesture | Double tap left/right to seek, pinch or button for fit mode if the host app enables it |

Do not make gestures the only way to access core features. Every gesture must have an onscreen or keyboard/remote equivalent.

### 7.4 Accessibility

Accessibility requirements:

- Every interactive element has a label, role and focus state.
- Controls meet platform minimum target sizes.
- Subtitle style supports large text, high contrast, background box and edge style.
- Do not rely on color alone to indicate selected state.
- Support screen readers for menus, track names, current time and errors.
- Avoid time-limited overlays that disappear while accessibility focus is active.
- Respect reduced motion settings for overlay animation.
- Maintain sufficient contrast in both light and dark UI contexts.

## 8. Source Model

Use a structured source model instead of passing only a URL string.

```ts
type PlayerSource =
  | LocalFileSource
  | RemoteUrlSource
  | CloudDriveSource
  | AdaptiveStreamSource
  | DrmSource;
```

### 8.1 Local File Source

```ts
type LocalFileSource = {
  type: "local_file";
  uri: string;
  displayName?: string;
  fileId?: string;
  expectedSize?: number;
  lastModified?: number;
  mimeType?: string;
  externalSubtitles?: SubtitleSource[];
};
```

Local playback requirements:

- Support platform file pickers and storage permission models.
- Android must support `content://` and Storage Access Framework, not only filesystem paths.
- iOS/macOS should support security-scoped resources when files come from system document pickers.
- Windows should support normal paths, file handles and future UWP/WinUI storage abstractions.
- File identity must not rely only on absolute path, because files may move or cloud sync paths may change.
- Use `fileId + size + modifiedTime + optional quick hash` to identify media for progress records.
- Support external subtitles in the same folder, such as `movie.srt`, `movie.zh.ass`, `movie.en.vtt`.

### 8.2 Remote URL Source

```ts
type RemoteUrlSource = {
  type: "remote_url";
  url: string;
  headers?: Record<string, string>;
  method?: "GET" | "POST";
  body?: Uint8Array;
  cacheKey?: string;
  mimeType?: string;
};
```

Requirements:

- Support HTTP range requests for seeking.
- Support redirect, token refresh and custom headers.
- Detect servers that do not support range and downgrade seeking behavior.
- Separate stable `cacheKey` from expiring signed URLs.
- Do not log sensitive headers or signed URLs.

### 8.3 Cloud Drive Source

```ts
type CloudDriveSource = {
  type: "cloud_drive";
  provider: string;
  fileId: string;
  accountId?: string;
  displayName?: string;
  size?: number;
  etag?: string;
  revision?: string;
  mimeType?: string;
  tokenScope?: string;
};
```

Cloud drive playback should not be treated as a simple URL problem. Add a pluggable `CloudDriveAdapter` layer. The SDK may provide adapter interfaces and optional reference adapters, but the host app remains responsible for account UI, provider selection and user authorization flows.

```text
CloudDriveAdapter
  authenticate()
  getFileMetadata(fileId)
  getPlayableUrl(fileId)
  openRange(fileId, start, end)
  refreshToken()
  listExternalSubtitles(parentFolder, basename)
  getStableContentId(fileId, revision, size)
```

Recommended flow:

```text
Host app selects cloud file
-> CloudDriveAdapter fetches metadata
-> SourceResolver builds stable content identity
-> Adapter obtains temporary playable URL or range stream
-> Player uses RemoteUrlSource internally
-> Token refresh is handled below PlayerSession
-> ProgressManager stores progress by provider/account/fileId/revision
```

Cloud-drive-specific risks:

- Temporary URLs expire during playback.
- Some providers throttle or forbid aggressive range requests.
- Some providers do not expose direct playable URLs and require proxy streaming.
- Some files are still transcoding or virus-scanning and cannot be streamed immediately.
- Large MKV files may require many random reads during seek.
- User account permissions can change between sessions.

Recommended fallback:

```text
Direct signed URL
-> Range-capable provider stream
-> Local encrypted cache while streaming
-> User-visible offline download
-> Server-side relay/transcode if business permits
```

## 9. Playback Progress Management

Progress management is a first-class module, not a UI afterthought.

### 9.1 Data Model

```ts
type PlaybackProgress = {
  contentId: string;
  sourceType: "local_file" | "remote_url" | "cloud_drive" | "adaptive_stream";
  accountId?: string;
  profileId?: string;
  durationMs?: number;
  positionMs: number;
  bufferedPositionMs?: number;
  completed: boolean;
  completionRatio: number;
  audioTrackId?: string;
  subtitleTrackId?: string;
  videoTrackId?: string;
  playbackRate?: number;
  updatedAt: number;
  deviceId?: string;
  appVersion?: string;
};
```

### 9.2 Content Identity

Use stable identity by source type:

| Source type | contentId strategy |
| --- | --- |
| Local file | `local:{volumeId}:{fileId}:{size}:{modifiedTime}` plus optional hash |
| Remote URL | `url:{canonicalUrl or cacheKey}` |
| Cloud drive | `cloud:{provider}:{accountId}:{fileId}:{revision or etag}` |
| HLS/DASH | `stream:{assetId or canonical manifest URL}` |
| DRM | Business asset ID, not temporary license URL |

Do not use temporary signed URLs as progress keys.

### 9.3 Save Policy

Persist progress:

- On first frame.
- Every 5-10 seconds during playback.
- On pause.
- On seek completion.
- On track change.
- On app background.
- On player release.
- On playback error if position is valid.

Use throttling to avoid excessive writes. Use a final forced flush when the app is backgrounded.

### 9.4 Resume Policy

On prepare:

```text
Find progress by contentId
If completed and position is near end -> start from 0 or show replay
If position < 10s -> start from 0
If duration - position < 30s -> mark completed and start from 0
Otherwise seek to saved position after timeline is ready
Restore audio/subtitle/rate preferences if matching tracks still exist
```

### 9.5 Cross-Device Sync

For logged-in users:

```text
Local database is source of immediate truth
Sync service uploads debounced progress
Server resolves conflicts by updatedAt plus device priority rules
Client merges remote progress on source selection
```

Conflict rule:

```text
Use the newest progress if difference > 30s
Keep local if local update is within recent active playback window
Never overwrite completed=false with completed=true unless near-end threshold is satisfied
```

### 9.6 Privacy

Progress records may reveal what a user watched. Encrypt local database where practical, avoid logging titles and URLs, and provide a clear delete-history API.

## 10. Playlist, Chapters and Preview

The original architecture omitted playlist and content navigation features. This is a product-level gap for both local folders and cloud drives.

### 10.1 Playlist Manager

```ts
type PlaylistItem = {
  contentId: string;
  source: PlayerSource;
  title?: string;
  artwork?: string;
  durationMs?: number;
  progress?: PlaybackProgress;
};
```

Requirements:

- Current item, next item and previous item.
- Auto-play next item policy.
- Repeat one, repeat all and shuffle where the host app enables them.
- Accept playlist items generated by the host app from local folders.
- Accept playlist items generated by the host app from cloud folders.
- Episode or series ordering by provider metadata.
- Preserve independent progress per item.

### 10.2 Chapters and Markers

Support:

- Container chapters from MKV/MP4 where available.
- HLS/DASH chapter metadata where available.
- User bookmarks.
- Intro/outro markers supplied by business metadata.
- Chapter display in the timeline and menus.

### 10.3 Scrubbing Thumbnails

Timeline preview improves seek accuracy and is expected in premium players.

Sources:

- HLS trick-play thumbnail tracks.
- DASH image tracks.
- Server-generated sprite sheets.
- Local generated thumbnails cached by content ID.

Requirements:

- Generate or fetch thumbnails asynchronously.
- Avoid blocking playback startup.
- Cache thumbnails separately from media bytes.
- Use low memory budgets on mobile.
- Fall back gracefully when thumbnails are unavailable.

## 11. Track Management

TrackManager normalizes platform-specific tracks:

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

Requirements:

- Audio language preference.
- Subtitle language preference.
- Forced subtitles.
- Closed captions separated from normal subtitles.
- Manual override by user.
- Adaptive quality selection and manual quality lock.
- Track availability refresh after source changes or manifest updates.

Android Media3 provides track selection parameters and overrides. Apple AVPlayer exposes media selection and timed observers. The SDK should hide these differences behind the common TrackManager.

## 12. Subtitle Architecture

Support text and bitmap subtitles:

Text:

- SRT
- WebVTT
- ASS/SSA
- TTML
- mov_text

Bitmap:

- PGS
- DVB subtitles
- DVD subtitles

Design:

```text
SubtitleSource
  embedded
  external_local
  external_remote
  cloud_sidecar

SubtitleParser
  srt / vtt / ass / ttml / bitmap

SubtitleRenderer
  native text renderer
  libass renderer
  bitmap overlay renderer
```

Important details:

- ASS/SSA should use libass for correctness.
- Extract embedded MKV font attachments for ASS subtitles.
- Detect subtitle encoding, especially UTF-8, UTF-16, GBK and Big5.
- Subtitle timing must follow the playback clock.
- Subtitle layout must account for video rotation, aspect ratio, letterbox and safe area.
- HDR video needs a defined subtitle composition strategy to avoid overly bright or dim subtitles.

## 13. Audio Architecture

Audio requirements:

- Multiple audio tracks.
- Language and role metadata.
- Stereo, 5.1, 7.1.
- AAC, AC3, EAC3, DTS, TrueHD, FLAC, Opus where licensing and platform support allow.
- Passthrough for home theater scenarios.
- Bluetooth delay compensation.
- Audio focus and interruptions.
- Background playback.
- Playback speed with pitch correction.
- Optional loudness normalization.

Use audio clock as the primary clock in the custom pipeline. Video should render, wait or drop frames based on audio clock.

## 14. Color, HDR and Rendering

Color correctness must be explicit.

Track and preserve:

```text
Color primaries: BT.601, BT.709, BT.2020
Transfer: SDR gamma, PQ, HLG
Matrix: BT.601, BT.709, BT.2020
Range: limited, full
Bit depth: 8-bit, 10-bit, 12-bit
Pixel format: NV12, I420, P010, P016 and others
HDR metadata: mastering display, content light level
```

Rendering rules:

- Prefer GPU YUV-to-RGB conversion.
- Do not assume every YUV video is BT.709.
- Respect limited/full range to avoid washed-out blacks or crushed detail.
- Use native HDR path where available.
- Tone-map HDR to SDR when HDR output is unavailable.
- Avoid mixing SDR subtitle overlays incorrectly into HDR content.
- Preserve video rotation, sample aspect ratio and display aspect ratio.
- Sync rendering to display vsync and measure dropped frames.

## 15. Lifecycle, State Machine and System Integration

Cross-platform playback fails easily when app lifecycle and system media controls are bolted on late. These must be explicit architecture modules.

### 15.1 State Machine

Use a strict state machine:

```text
idle
-> resolving_source
-> preparing
-> ready
-> playing
-> paused
-> buffering
-> seeking
-> ended
-> failed
-> released
```

Rules:

- All public commands are serialized through `PlayerSession`.
- Each command must define valid source states and target states.
- `release()` is terminal.
- `seek()` before timeline readiness becomes a pending initial seek.
- Buffering is an overlay state; remember whether playback should resume after buffering.
- Errors must preserve the last valid position for progress flush.

### 15.2 App Lifecycle

Requirements:

- Pause, continue or background-play according to host app policy.
- Flush progress on background and before process termination where possible.
- Release scarce decoder/render resources when the surface is destroyed.
- Rebind rendering surface without recreating the whole playback session where the platform allows it.
- Handle screen rotation, window resize, split view and external display.
- Handle audio interruptions, route changes, Bluetooth device changes and becoming noisy events.
- Recover from GPU device loss or rendering surface recreation.

### 15.3 System Media Session

Expose one `SystemIntegrationManager`:

```text
SystemIntegrationManager
  registerMediaSession()
  updateNowPlayingMetadata()
  updatePlaybackState()
  handleSystemCommand()
  setRemoteActions()
  updateArtwork()
```

Platform mapping:

- Android: MediaSession / MediaSessionService.
- iOS/macOS: Now Playing info, remote command center and AVAudioSession.
- Windows: System media transport controls where applicable.
- Web: Media Session API where available.

The SDK should support headset buttons, lock-screen controls, keyboard media keys and car/TV remote commands through this layer.

### 15.4 Picture in Picture

PiP support:

- Enter/exit PiP through API and UI.
- Report availability per platform and source.
- Preserve controls and progress updates in PiP.
- Handle user closing PiP as a state event.
- Keep audio focus and system media session synchronized.

### 15.5 Cast, AirPlay and External Playback

External playback should be modeled as a session, not a rendering detail.

```text
ExternalPlaybackSession
  type: cast | airplay | dlna | external_display
  state: connecting | connected | buffering | playing | paused | ended | failed
  deviceName
  remotePosition
```

Requirements:

- AirPlay route selection on Apple platforms where available.
- Google Cast support where the product requires it.
- Optional DLNA/UPnP for local-network scenarios.
- Transfer current item, position, tracks and subtitles when supported.
- Continue progress tracking while remote playback is active.
- Show clear UI when local controls operate a remote renderer.

### 15.6 Fullscreen, Windowing and Surface Ownership

The player core must not own app navigation. Instead:

- SDK emits fullscreen intent.
- Host app decides navigation/window transition.
- PlayerView reattaches the render surface after transition.
- Core keeps playback state stable across surface movement.

This prevents platform-specific UI transitions from leaking into the media pipeline.

## 16. Cache, Offline and Cloud Playback

### 16.1 Streaming Cache

CacheManager should support:

- Range-based cache.
- Stable cache key independent of expiring URLs.
- Max size and LRU eviction.
- Separate caches for thumbnails, subtitles and media.
- Encrypted cache for private cloud/DRM-adjacent content where allowed.
- Cache bypass on provider or DRM policy.

Android Media3 has `CacheDataSource`, which reads from cache when available and otherwise reads upstream and writes into cache. Use similar semantics across platforms.

### 16.2 Offline Downloads

Offline support should be separate from opportunistic cache.

```text
OfflineDownload
  contentId
  source
  selected tracks
  state: queued/downloading/paused/completed/failed/removing
  bytesDownloaded
  percent
  licenseState
  expirationTime
```

For adaptive streams, allow users to choose audio/subtitle/quality tracks before download. For cloud drive content, respect provider terms and user storage limits.

### 16.3 Cloud Drive Playback

Cloud playback should support two modes:

1. Direct playback: provider returns a range-capable temporary URL.
2. Proxy playback: SDK or backend opens provider ranges and exposes a stable playback endpoint.

Proxy playback is useful when:

- Provider tokens expire too frequently.
- Provider APIs do not behave like normal HTTP media servers.
- You need unified cache, audit, transcoding or bandwidth control.

But proxy playback adds backend cost, privacy responsibility and latency. Use it only when direct playback is unreliable or business requirements need it.

## 17. Advanced Playback Features

These features are not always MVP, but the architecture should leave room for them:

- Frame step forward/backward.
- A-B repeat.
- Sleep timer.
- Playback bookmarks and notes.
- Screenshot or frame export for non-DRM content.
- Audio delay adjustment.
- Subtitle delay adjustment.
- Subtitle vertical position adjustment.
- Deinterlacing for older content.
- 360-degree or VR video as an optional specialized renderer.
- Multi-angle video where source formats support it.
- Live DVR window display and jump-to-live.
- Low-latency live playback mode.
- Server-side ad insertion and client-side ad insertion if monetization is required.
- Parental controls and content ratings if the product has user profiles.

These should be feature-gated by `CapabilityRegistry` and product policy.

## 18. DRM

DRM should use platform security paths:

- Android: Widevine.
- Apple: FairPlay.
- Windows: PlayReady.
- Web: EME.

Do not route protected decoded frames through a custom FFmpeg pipeline unless the DRM provider explicitly supports that path.

SDK-level model:

```ts
type DrmConfig = {
  scheme: "widevine" | "fairplay" | "playready" | "clearkey";
  licenseUrl: string;
  headers?: Record<string, string>;
  certificateUrl?: string;
  offlineLicense?: boolean;
};
```

## 19. Error Model

Expose normalized errors:

```text
SOURCE_NOT_FOUND
SOURCE_PERMISSION_DENIED
SOURCE_TOKEN_EXPIRED
NETWORK_TIMEOUT
NETWORK_RANGE_UNSUPPORTED
CONTAINER_UNSUPPORTED
CODEC_UNSUPPORTED
DECODER_INIT_FAILED
DRM_LICENSE_FAILED
DRM_OUTPUT_RESTRICTED
SUBTITLE_PARSE_FAILED
AUDIO_RENDER_FAILED
VIDEO_RENDER_FAILED
PROGRESS_STORE_FAILED
UNKNOWN
```

Each error should include:

- Source type.
- Engine used.
- Platform code.
- Retryability.
- Whether fallback engine is possible.
- Sanitized diagnostic data.

## 20. Analytics

Collect:

- Startup time.
- Source resolve time.
- Time to first frame.
- Rebuffer count and duration.
- Seek latency.
- Average bitrate.
- Quality switches.
- Dropped frames.
- Decoder type: software/hardware.
- Audio/video sync drift.
- Subtitle parse/render errors.
- Cache hit ratio.
- Cloud token refresh count.
- Progress save failures.

Do not collect sensitive URLs, authorization headers or raw file paths unless the user has explicitly enabled diagnostics.

## 21. Security

Security requirements:

- Never log access tokens, cookies, signed URLs or DRM license payloads.
- Keep cloud tokens in platform secure storage.
- Use short-lived playable URLs.
- Validate redirects and block unexpected schemes if the app requires it.
- Encrypt offline private content when practical.
- Provide delete-cache and delete-history APIs.
- Respect OS sandbox and file permission models.

## 22. Testing Plan

Build a media test corpus:

- SDR BT.601 and BT.709.
- HDR10, HLG, 10-bit HEVC.
- AV1 and VP9.
- H.264 baseline/main/high.
- MP4, MKV, TS, WebM, AVI.
- Multi-audio tracks.
- Forced subtitles.
- SRT, WebVTT, ASS, PGS.
- GBK/Big5 subtitle files.
- HLS and DASH streams.
- DRM streams per platform.
- Range-enabled and range-disabled HTTP servers.
- Expiring cloud URLs.
- Large cloud files with random seek.
- Corrupted files and timestamp discontinuities.

Automated tests:

- State machine unit tests.
- SourceResolver tests.
- Track selection tests.
- Subtitle parser/render tests.
- Progress save/resume tests.
- Cache key and eviction tests.
- Cloud token refresh tests.
- Seek and range request integration tests.
- Color conversion screenshot tests.
- Long-play stability tests.

## 23. Delivery Roadmap

### Phase 1: MVP SDK

- Unified API and events.
- Android Media3 ExoPlayer engine.
- Apple AVPlayer engine.
- Windows MediaPlayerElement or Media Foundation engine.
- Local file and remote URL playback.
- Basic PlayerView with Apple-style dark playback surface.
- System media session integration.
- Basic fullscreen and lifecycle handling.
- Basic audio/subtitle track selection.
- Playback progress persistence.
- Basic analytics and error mapping.

### Phase 2: Cloud and Cache

- CloudDriveAdapter interface.
- Direct cloud URL/range playback.
- Stable cloud content identity.
- Streaming cache.
- External subtitle discovery.
- Cross-device progress sync.
- Playlist, chapters and scrubbing thumbnails.
- PiP and external playback session where platform support is available.

### Phase 3: Custom Engine

- FFmpeg demux and decode.
- Hardware decode integration where feasible.
- GPU video renderer.
- libass subtitle rendering.
- Advanced local-file compatibility.

### Phase 4: Premium Playback

- DRM integrations.
- Offline downloads.
- HDR and tone mapping validation.
- Low-latency live streaming.
- Cloud proxy/transcode service where needed.
- Cast/AirPlay polish and remote playback analytics.
- Advanced playback tools such as A-B repeat, delay adjustment and frame stepping.
- Full device compatibility matrix.

## 24. Architecture Review Notes

The 0.1 document was a solid media-core plan, but it had these gaps:

- Capability negotiation was implicit. Without it, UI and business logic cannot reliably know which features to show or disable.
- PlayerView was underspecified. The Apple-style UI documents require concrete support for translucent controls, focus states, touch targets, auto-hide behavior and accessibility.
- System integration was missing. Lock-screen controls, media keys, PiP, AirPlay/Cast, lifecycle and audio interruptions must be part of the core architecture.
- Playlist, chapters and thumbnails were missing. These are required for local folders, cloud folders and premium seek UX.
- Fullscreen and render surface ownership were not separated. This could couple media code to app navigation and cause cross-platform implementation problems.
- Advanced playback features were not listed as extension points, making later additions more likely to cause API churn.

The current version addresses these by adding `CapabilityRegistry`, `SystemIntegrationManager`, `PlaylistManager`, `ChapterManager`, `ThumbnailManager`, a stricter state machine and a `PlayerView` contract.

## 25. Initial Repository Deliverables

Current documentation set:

```text
README.md
docs/requirements.md
docs/player-architecture.md
docs/development-guide.md
docs/api.md
docs/adapters.md
docs/ui-customization.md
docs/roadmap.md
docs/apple/
```

Recommended future package layout:

```text
sdk/
  core/
  engines/
    android-media3/
    apple-avplayer/
    windows-mediafoundation/
    libvlc/
    libmpv/
    gstreamer/
    ffmpeg-custom/
    web/
  bindings/
    android/
    ios/
    macos/
    windows/
    web/
    flutter/
    react-native/
    unity/
  tests/
docs/
```

## 26. References

- Android Media3 ExoPlayer track selection: https://developer.android.com/media/media3/exoplayer/track-selection
- Android Media3 ExoPlayer supported formats: https://developer.android.com/media/media3/exoplayer/supported-formats
- Android Media3 CacheDataSource: https://developer.android.com/reference/androidx/media3/datasource/cache/CacheDataSource
- Android Media3 downloading media: https://developer.android.com/guide/topics/media/exoplayer/downloading-media
- Android Media3 playback resumption: https://developer.android.com/guide/topics/media/session/mediasessionservice
- Apple AVPlayer: https://developer.apple.com/documentation/avfoundation/avplayer
- Apple AVFoundation: https://developer.apple.com/documentation/avfoundation/
- Apple AVKit Picture in Picture: https://developer.apple.com/documentation/avkit/adopting-picture-in-picture-playback-in-your-app
- Apple AirPlay route picker: https://developer.apple.com/documentation/avkit/avroutepickerview
- Microsoft MediaPlayerElement: https://learn.microsoft.com/windows/apps/design/controls/media-playback
- MDN Media Session API: https://developer.mozilla.org/docs/Web/API/Media_Session_API
- FFmpeg documentation: https://www.ffmpeg.org/documentation.html
- GStreamer application development manual: https://gstreamer.freedesktop.org/documentation/application-development/
- libass project: https://github.com/libass/libass
