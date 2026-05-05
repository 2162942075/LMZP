export class WebSystemIntegration {
  constructor(options = {}) {
    this.mediaSession = options.mediaSession ?? globalThis.navigator?.mediaSession ?? null;
    this.metadataFactory = options.metadataFactory ?? defaultMetadataFactory;
    this.handlers = new Map();
  }

  isSupported() {
    return Boolean(this.mediaSession);
  }

  setMetadata(metadata) {
    if (!this.mediaSession) return false;
    this.mediaSession.metadata = this.metadataFactory(metadata);
    return true;
  }

  setPlaybackState(state) {
    if (!this.mediaSession) return false;
    this.mediaSession.playbackState = mapPlaybackState(state);
    return true;
  }

  setActionHandler(action, handler) {
    if (!this.mediaSession?.setActionHandler) return false;
    this.mediaSession.setActionHandler(action, handler);
    this.handlers.set(action, handler);
    return true;
  }

  bindPlayer(player) {
    if (!this.mediaSession) return null;

    const subscription = player.onEvent((event) => {
      if (event.type === "state_changed") {
        this.setPlaybackState(event.state);
      }
    });

    this.setActionHandler("play", () => player.play());
    this.setActionHandler("pause", () => player.pause());
    this.setActionHandler("seekbackward", () => player.seekBy(-10_000));
    this.setActionHandler("seekforward", () => player.seekBy(10_000));

    return subscription;
  }
}

function mapPlaybackState(state) {
  if (state === "playing") return "playing";
  if (state === "paused" || state === "ready" || state === "ended") return "paused";
  return "none";
}

function defaultMetadataFactory(metadata) {
  if (typeof MediaMetadata !== "undefined") {
    return new MediaMetadata(metadata);
  }

  return { ...metadata };
}
