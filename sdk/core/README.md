# LMZ Player SDK Core

This is the first SDK-core prototype.

Current scope:

- Headless `LMZPlayer` with PiP and external-playback delegation, plus capability-gated `enterPictureInPicture` / `startExternalPlayback` (throw `FEATURE_UNAVAILABLE` when the engine opts out).
- State machine including `RESOLVING_SOURCE` and `FAILED` recovery paths.
- Event emitter.
- Source resolver that honors `CloudDriveAdapter`-provided stable content ids when no explicit id is supplied.
- Capability registry and engine selector with multi-engine fallback chain.
- Engine adapter shape through `FakeEngine`.
- Progress manager with memory progress store; persists subtitle style, subtitle delay, audio delay and other preferences.
- Track manager.
- Content ID generation.
- Basic playlist handling.
- Engine adapter contract testkit and `CloudDriveAdapter` contract testkit.
- `MemoryCloudDriveAdapter` reference implementation under `src/cloud-drive/` for tests and host-app prototyping.
- Web `HtmlVideoEngine` and `WebAdaptiveEngine`.
- Web `HlsJsController` and `ShakaController`: thin wrappers around the third-party libraries (host app injects `Hls` / `shaka`); translate fatal library errors into `LMZPlayerError` and merge their capabilities into the adaptive engine.
- Web `LocalStorageProgressStore` and `WebSystemIntegration` (Media Session).
- Subtitle pipeline: WebVTT, SRT-to-WebVTT, delay control, cue-style control.
- Audio delay control via `LMZPlayer.setAudioDelay(delayMs)` (mirrored into engine and persisted).
- Node built-in tests and shared scenario runner.

Current non-scope:

- Real video decoding.
- Platform render surface.
- Android Media3 adapter.
- Apple AVPlayer adapter.
- Desktop libVLC/libmpv adapter.
- Default PlayerView.

Run tests from repository root:

```bash
npm test
```

Run the default scenario from repository root:

```bash
npm run test:scenario
```

Run the Web validation page:

```bash
npm run dev:web
```

Then open `http://localhost:4173/apps/validation-web/index.html`.

Engine adapters should import the reusable contract tests:

```js
import { registerEngineContractTests } from "./testkit/index.js";

registerEngineContractTests("MyEngine", () => createMyEngine());
```

Cloud-drive adapters share a contract testkit too:

```js
import { registerCloudDriveAdapterContractTests } from "./testkit/index.js";

registerCloudDriveAdapterContractTests("MyDrive", () => createMyDriveAdapter(), {
  seededFileId: "movie-1",
  seededParentId: "folder-1",
  seededBasename: "movie.mp4",
  seededRangeBytes: 256
});
```

Web adaptive playback wires up by injecting the host-app's `hls.js` or `shaka-player`:

```js
import Hls from "hls.js";
import { HlsJsController, WebAdaptiveEngine, LMZPlayer } from "lmz-player-sdk";

const engine = new WebAdaptiveEngine({
  video: document.querySelector("video"),
  controller: new HlsJsController({ Hls })
});
const player = new LMZPlayer({ engine });
```

Continuous integration runs `npm test` and `npm run test:scenario` on Linux, macOS and Windows with Node 22 — see `.github/workflows/ci.yml`.
