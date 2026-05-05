# LMZ Player SDK UI Customization

Version: 0.1
Date: 2026-05-05

## 1. UI Model

LMZ Player SDK supports two UI modes:

1. Headless mode: host app renders everything.
2. Default UI mode: SDK provides `PlayerView`.

Host apps may fully replace the UI. This is the recommended mode for products that already have a design system.

## 2. What the SDK UI May Provide

- Transport controls.
- Timeline and buffered ranges.
- Track menus.
- Subtitle menus.
- Quality menus.
- Loading, error and cast overlays.
- Playback controls for fullscreen, PiP and external playback.
- Auto-hide control behavior.
- Accessibility and keyboard focus handling.

## 3. What the Host App May Customize

- Layout.
- Icons.
- Color tokens.
- Typography.
- Animations.
- Gesture behavior.
- Menu structure.
- Subtitle styles.
- Control visibility rules.
- Empty/error state copy.

## 4. Recommended UI Contract

The UI should be driven by a single state snapshot and event stream:

```text
Player state -> render UI
User action -> call player command
Player event -> update UI
```

This prevents UI from reading engine internals.

## 5. Default Skin Guidance

If the default UI uses the Apple-inspired documents in `docs/apple`, it should follow:

- Dark-first playback canvas.
- Minimal controls.
- Translucent top and bottom bars.
- Apple Blue only for active or focused states.
- 44x44 minimum target size.
- Auto-hide while playing.
- Strong accessibility support.

These are skin rules, not SDK-core rules.

## 6. Example Custom UI Flow

1. Host app creates player.
2. Host app sets source.
3. Host app listens to state and progress events.
4. Host app renders its own play button, timeline and menus.
5. Host app calls SDK commands on user interaction.

## 7. Accessibility Requirements

- Provide labels for every control.
- Expose focus order.
- Support screen reader announcements.
- Support keyboard and remote navigation where platform allows.
- Respect reduced motion preferences.
- Keep subtitle contrast configurable.
