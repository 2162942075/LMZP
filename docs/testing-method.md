# LMZ Player SDK Testing Method

Version: 0.1
Date: 2026-05-05

## 1. Goal

Use one validation model across all platforms:

```text
Core unit tests
+ Engine contract tests
+ Shared scenario tests
+ Platform validation apps
+ Real-device media validation
```

The SDK should not depend on manual playback checks as the main quality gate.

## 2. Local Core Test

Run from repository root:

```bash
npm test
```

Current coverage:

- `LMZPlayer` command flow.
- State machine.
- Source resolver.
- Engine selector.
- Capability matching.
- Progress manager.
- Track manager.
- Engine adapter contract tests.
- Scenario runner.

Expected result:

```text
tests pass
0 failed
```

## 3. Engine Adapter Contract Test

Every real engine adapter must register the reusable contract test suite.

Example:

```js
import { registerEngineContractTests } from "../sdk/core/testkit/index.js";
import { createMedia3Engine } from "./media3-engine.js";

registerEngineContractTests("AndroidMedia3Engine", () => createMedia3Engine());
```

The contract validates:

- Capabilities are exposed.
- `prepare()` emits `prepared` and `tracks_changed`.
- `play()` emits first-frame event.
- `seek()` emits seek and progress events.
- Track selection emits track updates.
- Surface binding is accepted.
- `release()` is terminal.

## 4. Shared Scenario Tests

Scenario files live in:

```text
sdk/core/scenarios/
```

Examples:

- `basic-playback.json`
- `playlist.json`
- `pip-external.json`

Run the default scenario from repository root:

```bash
npm run test:scenario
```

Run a specific scenario:

```bash
node sdk/core/testkit/run-scenario-cli.js \
  --scenario sdk/core/scenarios/basic-playback.json \
  --sources sdk/core/fixtures/sources.json
```

Verbose event output:

```bash
node sdk/core/testkit/run-scenario-cli.js \
  --scenario sdk/core/scenarios/basic-playback.json \
  --sources sdk/core/fixtures/sources.json \
  --verbose
```

Expected result:

```json
{
  "ok": true,
  "scenario": "basic playback",
  "finalState": "paused"
}
```

Scenario step examples:

```json
[
  { "action": "setSource", "source": "sample" },
  "prepare",
  "play",
  "assertState:playing",
  "seek:30000",
  "assertPosition:30000",
  "pause",
  "assertState:paused"
]
```

Each platform validation app should load the same scenario shape and map actions to that platform's SDK binding.

## 5. Platform Validation Apps

Create one minimal app per platform:

```text
apps/validation-android
apps/validation-ios
apps/validation-macos
apps/validation-windows
apps/validation-web
```

Each app should provide:

- Source fixture registry.
- Scenario loader.
- SDK player instance.
- Event recorder.
- Result reporter.

It should not include production UI, account login, recommendation or business pages.

## 6. Suggested Platform Commands

These commands are placeholders until platform apps are created.

Android:

```bash
./gradlew :apps:validation-android:connectedDebugAndroidTest
```

iOS/macOS:

```bash
xcodebuild test -scheme ValidationiOS -destination 'platform=iOS Simulator,name=iPhone 16'
xcodebuild test -scheme ValidationMac
```

Windows:

```powershell
dotnet test .\apps\validation-windows
```

Web:

```bash
npm run test:web
```

Current Web validation prototype:

```bash
npm run dev:web
```

Then open:

```text
http://localhost:4173/apps/validation-web/index.html
```

Use the page to load the default sample URL, then click Load, Play, Seek, Pause and PiP. The event log should show `source_set`, `source_resolved`, `prepared`, `tracks_changed`, `first_frame_rendered`, `seek_completed`, `progress_changed` and, where supported, `picture_in_picture_changed`.

When the media element buffers or finishes playback, the event log should also show `buffering_start`, `buffering_end`, `buffered_changed` and `ended` where the browser fires those native events.

To validate retry behavior, load a broken media URL and confirm the player enters `failed` with an `error` event. Fix the URL or temporary failure condition, then click Retry. The player should emit `retry_started` and return to `ready` after prepare succeeds.

The Web validation page also binds the browser Media Session API when available. Browser or OS media keys should call SDK play, pause and seek actions.

To validate subtitles, paste a subtitle URL into the subtitle field before clicking Load. Use the subtitle format selector to switch between WebVTT and SRT. The page should append a subtitle track and the engine should report a subtitle track in `tracks_changed`.

To validate local subtitles, select one or more `.vtt` or `.srt` files, choose the subtitle encoding when needed, then load a remote or local video. Use the subtitle track selector and click Subtitle Track to switch between subtitle tracks or turn subtitles off.

To validate subtitle delay, load an SRT subtitle, enter a delay value in milliseconds, and click Subtitle Delay. The engine should rebuild the generated WebVTT track and emit `subtitle_delay_changed`.

To validate subtitle style, use the font size and color inputs and click Subtitle Style. The engine should emit `subtitle_style_changed` and apply a `video::cue` style block in Web mode.

When the subtitle source is SRT, subtitle style changes should also rebuild the generated WebVTT track so cue timing lines carry `position`, `line`, `size` and `align` settings. Verify that the engine emits a fresh `tracks_changed` event after applying subtitle style and that the generated subtitle object URL changes.

To validate adaptive-stream wiring, switch source type to `Adaptive HLS/DASH URL` before loading a manifest URL. The current prototype provides a pluggable controller entry point for hls.js/Shaka-style integrations; it does not bundle hls.js or Shaka yet.

To validate progress preference restore, play a long source, change playback rate, select a subtitle track, apply subtitle delay, seek past 10 seconds, then pause or release. Loading the same source again with the same content id should restore the playback position, selected tracks, subtitle delay and playback rate.

The Web validation page uses `LocalStorageProgressStore`, so this restore can be validated after refreshing the page. Click Clear Progress to remove persisted progress records before repeating a test.

## 7. Test Media Matrix

Minimum media fixtures:

- MP4 H.264 AAC 1080p.
- MP4 H.265 where platform supports it.
- MKV with multiple audio tracks.
- SRT external subtitle.
- WebVTT subtitle.
- ASS subtitle.
- HLS VOD.
- DASH VOD.
- Long file over 60 minutes for progress tests.
- Broken URL for error tests.
- Cloud-drive temporary URL fixture using a fake adapter.

Advanced fixtures:

- HDR10.
- HLG.
- 10-bit HEVC.
- AV1.
- PGS subtitle.
- Live HLS.
- DRM stream per platform.

## 8. Real-Device Tests

Simulators are enough for basic API validation. Real devices are required for:

- Hardware decoding.
- Audio focus and route changes.
- Bluetooth/headset controls.
- PiP behavior.
- AirPlay/Cast.
- HDR output.
- DRM secure output.
- Background playback.
- Battery and thermal behavior.

## 9. Manual Smoke Checklist

For each platform before release:

- Open source.
- First frame appears.
- Play/pause works.
- Seek works.
- Progress resumes.
- Audio track list appears.
- Subtitle track list appears.
- Track selection works.
- Orientation/window resize does not break playback.
- Background/foreground lifecycle works.
- Release cleans up resources.

Manual checks should confirm platform behavior, not replace automated tests.
