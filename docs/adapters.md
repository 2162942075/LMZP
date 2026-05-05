# LMZ Player SDK Adapter Design

Version: 0.1
Date: 2026-05-05

## 1. Adapter Categories

LMZ Player SDK uses adapters to keep host-app business logic and platform-specific playback logic outside the core.

Adapter types:

- Engine adapter.
- Cloud-drive adapter.
- Progress-store adapter.
- Cache-store adapter.
- Subtitle-source adapter.
- Analytics adapter.

## 2. Engine Adapters

Recommended first adapters:

| Adapter | Platform | Role |
| --- | --- | --- |
| Android Media3 | Android | Primary Android engine |
| Apple AVPlayer | iOS/macOS | Primary Apple engine |
| Web HTML/Shaka/hls.js | Web | Browser playback |
| libVLC | Desktop/mobile optional | Broad open-source playback |
| libmpv | Desktop optional | Advanced local playback and subtitles |
| GStreamer | Desktop/Linux/pro media | Complex pipeline |
| FFmpeg custom | Advanced/fallback | Custom demux/decode/render |

Adapters must implement the common engine contract from `docs/development-guide.md`.

## 3. Cloud Drive Adapter

The SDK should not own cloud account UI. The host app or integration layer provides credentials and adapter implementation.

```ts
interface CloudDriveAdapter {
  provider: string;
  getFileMetadata(fileId: string): Promise<CloudFileMetadata>;
  getPlayableUrl(fileId: string): Promise<PlayableUrl>;
  openRange?(fileId: string, start: number, end?: number): Promise<RangeStream>;
  refreshToken?(): Promise<void>;
  listExternalSubtitles?(parentId: string, basename: string): Promise<SubtitleSource[]>;
  getStableContentId(file: CloudFileMetadata): string;
}
```

Requirements:

- Do not expose raw tokens through logs.
- Use stable content IDs for progress.
- Handle expiring URLs.
- Report range support.
- Allow host app to decide cache/download policy.

## 4. Progress Store Adapter

Default SDK local store:

- Useful for simple host apps.
- Stores progress by content ID.
- Saves selected tracks and rate when possible.

Host-app store:

- Used when progress must sync to backend.
- Used when user profile rules are app-specific.
- Used when privacy or encryption policies differ.

```ts
interface ProgressStore {
  get(contentId: string): Promise<PlaybackProgress | null>;
  put(progress: PlaybackProgress): Promise<void>;
  delete(contentId: string): Promise<void>;
  clearForProfile(profileId: string): Promise<void>;
}
```

## 5. Cache Store Adapter

Cache store controls:

- Cache root.
- Max size.
- Eviction.
- Encryption.
- Cache policy by source.

The host app may disable SDK caching for private or DRM-adjacent content.

## 6. Subtitle Source Adapter

Host apps can provide external subtitles from:

- Local file picker.
- Same-folder matching.
- Cloud sidecar file.
- Remote subtitle service.
- Business metadata.

The SDK only needs a normalized `SubtitleSource`.

## 7. Analytics Adapter

The SDK emits normalized analytics events. The host app decides where they are sent.

Rules:

- Never include signed URLs.
- Never include authorization headers.
- Sanitize file paths.
- Allow diagnostics to be disabled.
