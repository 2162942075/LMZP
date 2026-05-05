# LMZ Player SDK Development Guide

Version: 0.1
Date: 2026-05-05

## 1. Development Principles

- Build SDK first, not app first.
- Keep `sdk-core` independent from UI.
- Keep platform-specific code behind adapter interfaces.
- Prefer mature platform engines before custom playback pipelines.
- Make capabilities explicit and queryable.
- Treat progress, cache, errors and analytics as SDK modules, not UI features.
- Keep host-app business logic outside the SDK.

## 2. Proposed Repository Layout

```text
sdk/
  core/
    player-session/
    state-machine/
    source/
    tracks/
    subtitles/
    progress/
    cache/
    drm/
    analytics/
    capabilities/
    system/

  engines/
    android-media3/
    apple-avplayer/
    windows-mediafoundation/
    libvlc/
    libmpv/
    gstreamer/
    ffmpeg-custom/
    web/

  ui/
    player-view/
    controls/
    themes/
    accessibility/

  adapters/
    cloud-drive/
    subtitle-source/
    progress-store/
    cache-store/

  bindings/
    android/
    ios/
    macos/
    windows/
    web/
    flutter/
    react-native/
    unity/

  testkit/
    fake-engine/
    fake-source/
    media-fixtures/
    contract-tests/

docs/
```

The first implementation can start smaller, but module boundaries should follow this layout.

## 3. Core Module Responsibilities

### PlayerSession

- Serializes commands.
- Owns the state machine.
- Coordinates source resolution, engine selection, progress, analytics and system integration.
- Provides stable lifecycle transitions.

### SourceResolver

- Normalizes source models.
- Resolves cloud-drive sources through adapters.
- Handles temporary URL refresh.
- Produces engine-ready source descriptors.

### EngineSelector

- Uses `CapabilityRegistry`.
- Applies business policy.
- Selects native, open-source or custom engine.
- Handles fallback without losing playback state.

### TrackManager

- Normalizes video, audio and subtitle tracks.
- Applies language preferences.
- Applies user overrides.
- Emits track changes.

### ProgressManager

- Saves position and playback preferences.
- Provides local store by default.
- Allows host app replacement.
- Supports sync hooks for host app backend.

### SystemIntegrationManager

- Owns media session integration.
- Handles lock-screen controls and media keys.
- Coordinates PiP, Cast/AirPlay and background playback events.

## 4. Engine Adapter Contract

Every engine adapter should implement the same contract:

```ts
interface PlayerEngine {
  getCapabilities(): PlayerCapabilities;
  prepare(source: ResolvedSource, options: PrepareOptions): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  stop(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  setRate(rate: number): Promise<void>;
  selectTrack(trackId: string): Promise<void>;
  setSurface(surface: RenderSurface | null): Promise<void>;
  release(): Promise<void>;
  onEvent(listener: EngineEventListener): Subscription;
}
```

Rules:

- Engine adapters must not expose platform-native objects through public SDK APIs unless wrapped.
- Engine adapters must report unsupported operations instead of silently ignoring commands.
- Engine adapters must emit normalized events.
- Engine adapters must not store host-app credentials.

## 5. UI Development Rules

`sdk-ui` depends on `sdk-core`. `sdk-core` must not depend on `sdk-ui`.

Default `PlayerView` should:

- Render controls from player state.
- Call public player APIs only.
- Avoid direct engine access.
- Support full replacement by host apps.
- Expose theming tokens.
- Follow accessibility requirements.

Host apps should be able to build their own UI by using only:

- Player commands.
- Player state.
- Player events.
- Capability query.
- Track list query.

## 6. Testing Strategy

### Contract Tests

All engine adapters must pass the same command/event tests:

- prepare -> ready.
- play -> playing.
- pause -> paused.
- seek -> seek completed.
- buffering events.
- track list events.
- error normalization.
- release is terminal.

The current SDK core includes a reusable testkit:

```js
import { registerEngineContractTests } from "sdk/core/testkit";

registerEngineContractTests("MyEngine", () => createMyEngine());
```

Every real adapter should register this suite before adding platform-specific tests.

### Module Tests

- State machine.
- Source identity.
- Progress save/resume.
- Track preference matching.
- Subtitle parser.
- Cache key and eviction.
- Capability negotiation.

### Integration Tests

- Local file playback.
- HTTP range playback.
- HLS/DASH playback.
- Cloud-drive adapter with expiring URL.
- PiP lifecycle.
- Background/foreground lifecycle.
- Surface recreation.

### Visual and Media Tests

- PlayerView layout at mobile, tablet and desktop sizes.
- Accessibility focus order.
- Subtitle rendering.
- SDR/HDR color path where test infrastructure allows.
- Scrubbing thumbnails.

## 7. Dependency and License Checks

Before adding an engine or codec library:

- Confirm license: Apache, MIT, LGPL, GPL or commercial.
- Confirm dynamic/static linking obligations.
- Confirm codec patent exposure.
- Confirm app-store compatibility.
- Confirm DRM compatibility.

Special care:

- FFmpeg can be LGPL or GPL depending on build options.
- libmpv default builds are often GPL-sensitive.
- libVLC is LGPL-based but plugins/codecs require review.
- HEVC, Dolby, DTS and some DRM paths may require separate commercial agreements.

## 8. Development Order

Recommended first build order:

1. Define SDK public API and event model.
2. Implement fake engine and contract tests.
3. Implement state machine.
4. Implement Android Media3 adapter.
5. Implement Apple AVPlayer adapter.
6. Implement progress manager.
7. Implement track manager.
8. Implement optional default PlayerView.
9. Add one desktop adapter: libVLC or libmpv after license review.
10. Add cache and cloud adapter interfaces.
