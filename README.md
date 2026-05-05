# LMZ Player SDK

LMZ Player SDK is an embeddable cross-platform video playback SDK plan. The project scope is SDK-only: host apps own file picking, cloud-drive UI, navigation, business permissions and product flows.

## Documentation

- [Requirements](./docs/requirements.md)
- [Architecture](./docs/player-architecture.md)
- [Development Guide](./docs/development-guide.md)
- [API Draft](./docs/api.md)
- [Adapter Design](./docs/adapters.md)
- [UI Customization](./docs/ui-customization.md)
- [Testing Method](./docs/testing-method.md)
- [Roadmap and Progress](./docs/roadmap.md)
- [Apple-Inspired UI Reference](./docs/apple/README.md)

## Core Direction

- Headless player first.
- Optional default `PlayerView`.
- Host app can fully customize UI.
- Platform-native engines first where they are strongest.
- Open-source adapters such as Media3, libVLC, libmpv, GStreamer, FFmpeg-based custom engine and Web players are considered by platform and license.
