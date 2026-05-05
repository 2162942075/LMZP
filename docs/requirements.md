# LMZ Player SDK Requirements

Version: 0.1
Date: 2026-05-05

## 1. Product Positioning

LMZ Player SDK is an embeddable cross-platform video playback SDK. It is not a standalone media player application.

The SDK provides playback capability, optional default UI, platform adapters and integration hooks. The host app provides product flows, source selection and business logic.

## 2. Target Host Apps

- Video streaming apps.
- Cloud drive apps.
- Education and course apps.
- Enterprise training apps.
- Meeting recording apps.
- Local media manager apps.
- Creator tools that need embedded playback.
- Flutter, React Native, Unity and native apps.

## 3. Explicit Non-Goals

The SDK does not provide:

- A standalone PotPlayer-like desktop application.
- Built-in media library scanning UI.
- Built-in cloud drive account management UI.
- Recommendation feeds.
- Payment, membership or entitlement UI.
- Full app navigation.
- File association management.
- A complete settings app.

The SDK may expose interfaces that allow host apps to build these features.

## 4. Core User Stories

### Host App Developer

- As a developer, I can create a headless player and control playback with stable APIs.
- As a developer, I can use an optional default `PlayerView`.
- As a developer, I can ignore SDK UI and build a fully custom UI.
- As a developer, I can pass local, remote, adaptive-stream or cloud-drive sources into the SDK.
- As a developer, I can receive progress, state, track, error and analytics events.
- As a developer, I can plug in a cloud-drive adapter without exposing account UI to the SDK.
- As a developer, I can query capabilities before showing PiP, Cast, HDR, subtitle or DRM features.

### End User Through Host App

- As a user, I can play/pause/seek video smoothly.
- As a user, I can resume from the previous position.
- As a user, I can select audio tracks, subtitles and quality.
- As a user, I can play local files selected by the host app.
- As a user, I can play cloud-drive videos selected by the host app.
- As a user, I can use system media controls where supported.
- As a user, I can use PiP, Cast or AirPlay where supported by platform and source.

## 5. Functional Requirements

### Playback

- Play, pause, stop and release.
- Prepare source without immediate playback.
- Seek absolute and relative positions.
- Playback speed control.
- Volume and mute control.
- Fit modes: contain, cover, fill and platform-supported original size.
- First-frame event.
- Buffering state and buffered ranges.
- Ended state.

### Source Types

- Local file source.
- Remote HTTP/HTTPS source.
- HLS/DASH adaptive source.
- Cloud-drive source through adapter.
- DRM source through platform DRM APIs.

### Tracks

- Video quality tracks.
- Multiple audio tracks.
- Multiple subtitle tracks.
- Forced subtitles.
- Closed captions.
- Language and role metadata.
- Manual track override.

### Subtitles

- SRT.
- WebVTT.
- ASS/SSA through libass or equivalent.
- TTML where needed.
- Embedded subtitles.
- External local subtitles.
- External remote subtitles.
- Cloud sidecar subtitles.
- Subtitle style override.
- Subtitle delay adjustment as an advanced feature.

### Progress

- Save current position.
- Restore previous position.
- Save selected tracks and playback rate where possible.
- Flush progress on pause, seek, background and release.
- Provide local progress store.
- Allow host app to replace or synchronize progress storage.

### Cache and Offline

- Streaming cache with stable cache keys.
- Separate media, subtitle and thumbnail cache.
- Cache size limit and eviction.
- Optional offline download module where licensing allows.
- Host app policy control over what can be cached or downloaded.

### System Integration

- App lifecycle handling.
- Audio focus and interruptions.
- System media session.
- Lock-screen controls.
- Headset/media keys.
- Picture in Picture.
- Cast/AirPlay/external playback sessions where supported.

### UI

- Headless mode is mandatory.
- Default PlayerView is optional.
- Host app can fully replace UI.
- Default UI can use the Apple-inspired style in `docs/apple`.
- SDK core must not depend on UI implementation.

## 6. Non-Functional Requirements

- Cross-platform API consistency.
- Clear platform capability reporting.
- Low startup latency.
- Stable long-duration playback.
- Efficient battery usage on mobile.
- Correct color handling for SDR/HDR.
- Safe memory behavior under large files and long streams.
- Privacy-preserving logs.
- No sensitive token or signed URL logging.
- License-aware dependency selection.

## 7. Platform Requirements

| Platform | Primary engine direction |
| --- | --- |
| Android | Media3 ExoPlayer |
| iOS | AVPlayer / AVFoundation |
| macOS | AVPlayer first, optional libVLC/libmpv/custom adapter |
| Windows | Media Foundation, libVLC or libmpv adapter |
| Web | HTML video, Video.js, Shaka Player, hls.js or dash.js |
| Linux | GStreamer, libVLC, libmpv or FFmpeg custom engine |

## 8. Acceptance Criteria

MVP is acceptable when:

- A host app can embed headless player APIs.
- A host app can render its own UI and control playback.
- Android local and HTTP playback work through Media3.
- Apple local and HTTP playback work through AVPlayer.
- Desktop proof of concept works through one selected desktop adapter.
- Progress save/resume works.
- Audio/subtitle track listing and selection work where source supports it.
- Errors are normalized.
- Basic analytics are emitted.
- Documentation includes API, architecture, adapter, UI and roadmap docs.
