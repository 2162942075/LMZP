# LMZ Player SDK Roadmap and Progress

Version: 0.3
Date: 2026-05-05

## 1. Current Status

Status: Phase 1 core prototype complete (Node/JS reference implementation); Web prototype stabilized; Phase 1.5 hardening landed (CI, cloud-drive in-memory adapter contract, hls.js / shaka controller wrappers, audio delay, capability gating). §9.1 locked C++ as the production core language; §9.2 build-system/test-framework defaults confirmed (C++20 + CMake + vcpkg + GoogleTest, repo layout `sdk/core-cpp/`). Phase 2 bring-up T1–T4 are landed: the C++ skeleton, contract data types, `EngineAdapter` + `FakeEngine`, and the `StateMachine` are in place with **39 native unit tests** passing locally and on the cross-platform CI matrix.

Completed:

- SDK architecture document.
- SDK requirements document.
- Development guide.
- API draft.
- Adapter design.
- UI customization guidance.
- Testing method document.
- Apple-inspired UI reference already exists in `docs/apple`.
- Initial `sdk-core` prototype.
- Headless `LMZPlayer`.
- State machine.
- Source resolver.
- Capability registry and engine selector with multi-engine fallback chain.
- Fake engine adapter.
- Progress manager with memory progress store.
- Track manager.
- Basic playlist handling.
- Engine adapter contract testkit.
- Shared scenario runner and sample scenarios.
- Web `HtmlVideoEngine` prototype.
- Web Media Session integration prototype.
- Web Picture-in-Picture hook.
- WebVTT external subtitle track prototype.
- SRT to WebVTT subtitle conversion.
- Subtitle delay control for generated WebVTT subtitles.
- Subtitle style control for Web cue rendering.
- Web adaptive-stream controller entry point.
- Web validation page.
- Core self-tests with Node test runner.

In progress / partial:

- CloudDriveAdapter: in-memory reference implementation with shared contract testkit landed; real cloud providers (e.g. Aliyun Drive, Google Drive, OneDrive) still pending.
- Web adaptive engine: thin `HlsJsController` and `ShakaController` wrappers landed (host app injects the third-party library); end-to-end browser smoke test against real CDN streams still pending.

Not started:

- Real platform engine adapters (Android Media3, Apple AVPlayer, libVLC/libmpv).
- Platform bindings.
- Default PlayerView.
- Test media corpus.

### 1.1 Stabilization Pass (2026-05-05)

A defect sweep on the Phase 1 prototype closed the following items. All 108 unit tests and the basic-playback / pip-external / playlist scenarios passed at the end of this sweep.

- **PiP and external playback**: `LMZPlayer.enterPictureInPicture` / `exitPictureInPicture` / `startExternalPlayback` / `stopExternalPlayback` now delegate to the engine instead of emitting shell events; `getState()` exposes `pictureInPictureActive` and `externalPlaybackSession`.
- **Subtitle style normalization and persistence**: `LMZPlayer.setSubtitleStyle` runs the value through `normalizeSubtitleStyle`; `ProgressManager` schema and restore path persist `subtitleStyle` across sessions.
- **State machine robustness**: `prepare` now transitions through `RESOLVING_SOURCE -> PREPARING -> READY`; `play` safely awaits an in-flight `prepare`; `setSource` recovers from `FAILED` without calling `engine.stop`; throttled progress flush failures roll back the throttle window and emit `progress_flush_failed`; `release` is best-effort.
- **Engine fallback chain**: `EngineSelector.selectAll` returns all compatible engines; `LMZPlayer.prepare` iterates candidates and continues on errors marked `fallbackAvailable`, emitting `engine_fallback`.
- **Web adaptive engine honesty**: default capabilities no longer advertise HLS/DASH; the engine merges its base capabilities with the supplied controller's `capabilities` so only a real controller (e.g. hls.js / shaka) can claim adaptive-stream support.
- **HtmlVideoEngine PiP exit**: uses the engine instance's own `documentRef` rather than `globalThis.document`.
- **Static dev server MIME types**: added `.vtt`, `.srt`, `.ass`, `.ssa`, `.m3u8`, `.mpd`, `.ts`, `.m4s`, `.webm`, `.mkv`, `.mov`, `.mp3`, `.aac`, `.ogg`, `.wav`, `.flac`, `.wasm`, image and font types; lookup is case-insensitive.
- **Validation page**: PiP toggle calls `player.enterPictureInPicture` / `player.exitPictureInPicture` instead of bypassing the player.

### 1.2 Hardening Pass (2026-05-05, follow-up)

Independent groundwork that does not depend on the §9 open decisions. After this pass the test suite contains **136 unit tests** + the basic-playback / pip-external / playlist scenarios, all green on Node 22.

- **CI**: `.github/workflows/ci.yml` runs `npm test` and `npm run test:scenario` on Linux/macOS/Windows with Node 22 on every push and pull request to `main`.
- **CloudDriveAdapter reference**: `MemoryCloudDriveAdapter` ships under `sdk/core/src/cloud-drive/` with rotating playable URLs, sidecar subtitle listing and range reads. A shared `registerCloudDriveAdapterContractTests` testkit covers the cross-implementation contract.
- **Source resolver content-id fix**: `LMZPlayer.setSource` no longer overwrites the adapter-provided stable content id. An auto-generated fallback id is only used when the host app did not supply an explicit one, allowing cloud-drive sources to drive progress persistence by their stable id.
- **Web adaptive controllers**: `HlsJsController` and `ShakaController` are thin wrappers around the third-party libraries the host app injects. They report capabilities (`hls`/`m3u8` for hls.js, `dash`/`mpd`/`hls`/`m3u8` plus Widevine/PlayReady/FairPlay DRM for Shaka), translate fatal library errors into `LMZPlayerError`, and let `WebAdaptiveEngine` actually play HLS and DASH streams.
- **Audio delay control**: `LMZPlayer.setAudioDelay(delayMs)` mirrors `setSubtitleDelay`; `getState().audioDelayMs` reports the current value, the engine receives `setAudioDelay?.()`, and `ProgressManager` persists/restores it across sessions.
- **Capability gating**: `enterPictureInPicture` and `startExternalPlayback` now check `engine.capabilities.features.{pip,airPlay,cast,externalDisplay}` and throw `LMZPlayerError` with code `FEATURE_UNAVAILABLE` when the engine explicitly opts out, instead of silently emitting fake events.

## 2. Phase 0: Documentation and Decisions

Goal: lock SDK scope and technical direction.

Tasks:

- Confirm SDK-only scope.
- Confirm first target platforms.
- Confirm first engine adapters.
- Confirm license policy.
- Confirm minimum API surface.
- Confirm UI strategy: headless first, optional PlayerView second.

Exit criteria:

- Requirements approved.
- Architecture approved.
- First MVP platform list approved.

## 3. Phase 1: Core SDK MVP

Goal: build a platform-neutral core with fake engine tests.

Tasks:

- Create repository module layout. Done.
- Define public API shape. In progress.
- Implement player state machine. Done.
- Implement fake engine. Done.
- Implement event system. Done.
- Implement capability registry. Done.
- Implement engine selector with fallback chain. Done.
- Implement progress manager with memory and Web `localStorage` stores. Done.
- Implement track manager. Done.
- Implement contract tests. Done; reusable engine adapter contract testkit and shared scenario runner are in place.

Exit criteria:

- Commands and events work against fake engine. Done.
- State machine is tested. Done.
- Public API draft compiles in chosen language/toolchain. In progress.

## 4. Phase 2: First Platform Adapters

Goal: prove playback on real platforms with the C++ core (§9.1).

Recommended first adapters:

- Android Media3 ExoPlayer (engine adapter implemented in C++ talking to Media3 via JNI from a thin Kotlin host).
- Apple AVPlayer (engine adapter implemented in Objective-C++ wrapping AVPlayer; Swift facade on top).
- One desktop adapter: libVLC or libmpv after license review (pure C++).

Pre-Phase-2 native bring-up tasks:

- **T1 (done)** — C++ project skeleton in `sdk/core-cpp/` (C++20, CMake presets, vcpkg manifest, GoogleTest); cross-platform CI job covering Linux, macOS and Windows; 3 smoke tests green.
- **T2 (done)** — Contract types ported to C++ headers: `PlayerState` + transition table, `PlayerErrorCode` + `MediaError` + `LmzPlayerException`, `Capabilities` (with HDR/DRM/feature sub-structs), `MediaTrack`, and `PlayerEvent` as a `std::variant` of typed payloads. 15 value-semantics tests green (round-trip enum ↔ string, transition matrix, equality, variant dispatch).
- **T3 (done)** — `EngineAdapter` abstract interface, `EngineSource` value type, `Subscription` RAII handle, and `FakeEngine` mirroring the JS reference (default capabilities, default tracks, `prepare → prepared + tracks_changed`, `play → first_frame_rendered`, `seek → seek_completed + progress_changed`, `select_track → tracks_changed`, release semantics). 12 engine tests green.
- **T4 (done)** — `StateMachine` ported to C++ on top of T2's transition table: `transition_to`, `can_transition_to`, `assert_not_released`, identity transition, throw `LmzPlayerException(INVALID_STATE)` on illegal transitions. 9 state-machine tests green; mirrors the JS `state-machine.test.js` cases plus extra coverage of failed/released terminal states and a full playback arc.
- **Next** — Mirror the engine adapter contract testkit in C++; port `EventEmitter` if needed; begin `SourceResolver` / `CapabilityRegistry` / `EngineSelector` ports so a C++ `LMZPlayer` analog can be assembled.

Per-adapter tasks:

- Implement prepare/play/pause/seek/release.
- Implement render surface binding.
- Implement track listing.
- Implement progress event reporting.
- Implement basic error mapping.

Exit criteria:

- Local file playback works.
- HTTP playback works.
- Seek works.
- Progress save/resume works.
- Basic audio/subtitle track selection works where supported.

## 5. Phase 3: Optional UI Kit

Goal: provide default UI without restricting host-app custom UI.

Tasks:

- Implement PlayerView.
- Implement controls, timeline and menus.
- Add Apple-style default theme.
- Add accessibility labels and focus.
- Add auto-hide behavior.
- Add host-app theming hooks.

Exit criteria:

- Host app can use default PlayerView.
- Host app can ignore PlayerView and use headless player.
- UI passes basic responsive and accessibility checks.

## 6. Phase 4: Cloud, Cache and Advanced Source Handling

Goal: support cloud-drive and weak-network playback.

Tasks:

- Implement CloudDriveAdapter contract.
- Implement cache key policy.
- Implement range-based cache.
- Implement temporary URL refresh flow.
- Implement external subtitle source flow.
- Add cloud adapter test doubles.

Exit criteria:

- Expiring URL playback recovers.
- Stable progress key works for cloud source.
- Cache can be enabled/disabled by host policy.

## 7. Phase 5: System Integration

Goal: make SDK feel native inside host apps.

Tasks:

- Android media session.
- Apple now playing and remote commands.
- Web Media Session API.
- Windows media transport controls where applicable.
- PiP.
- Cast/AirPlay route sessions where required.
- Audio interruption handling.

Exit criteria:

- Media keys work.
- Lock-screen controls work on supported platforms.
- PiP state is synchronized.
- Progress continues during external playback where possible.

## 8. Phase 6: Premium Playback

Goal: add production-grade playback capabilities.

Tasks:

- DRM abstraction.
- Offline downloads.
- HDR validation and tone mapping policy.
- Scrubbing thumbnails.
- Chapters and bookmarks.
- Subtitle/audio delay adjustment.
- Low-latency live mode.
- Advanced analytics.

Exit criteria:

- Premium features are capability-gated.
- Unsupported features are clearly reported.
- License and platform restrictions are documented.

## 9. Decisions

### 9.1 Resolved

- **Core implementation language: C++** (decided 2026-05-05). The native core (state machine, source resolver, capability registry, engine selector, progress manager, track manager, subtitle pipeline) will be reimplemented in C++ and shipped as a static/shared library bound into Android (JNI), Apple (Objective-C++/Swift) and desktop targets. The existing Node/JS `sdk/core` becomes the behavior reference / contract spec and continues to drive the Web port (which keeps using HTMLMediaElement, hls.js and shaka directly without a WASM round-trip in the MVP).
- **C++ standard, build system, dependency manager, test framework** (decided 2026-05-05): **C++20 + CMake (with `CMakePresets.json`) + vcpkg manifest mode + GoogleTest**.
- **Native repo layout** (decided 2026-05-05): `sdk/core-cpp/` sibling to `sdk/core/`.

### 9.2 Open

- First desktop adapter: libVLC vs libmpv (license review pending).
- Whether to ship an FFmpeg custom engine in MVP or defer.
- Offline download policy for cloud-drive content.
- DRM priority and target providers.
- Minimum supported OS versions.
