import assert from "node:assert/strict";

export class ScenarioRunner {
  constructor(options = {}) {
    this.createPlayer = options.createPlayer;
    this.sources = options.sources ?? {};
    this.events = [];
  }

  async run(scenario) {
    const player = this.createPlayer();
    const subscription = player.onEvent((event) => this.events.push(event));

    try {
      for (const step of scenario.steps) {
        await this.#runStep(player, normalizeStep(step));
      }
      return {
        state: player.getState(),
        events: [...this.events]
      };
    } finally {
      subscription.unsubscribe();
      if (player.getState().state !== "released") {
        await player.release();
      }
    }
  }

  async #runStep(player, step) {
    switch (step.action) {
      case "setSource":
        await player.setSource(this.#resolveSource(step.source));
        break;
      case "setPlaylist":
        await player.setPlaylist(step.items.map((item) => ({
          ...item,
          source: this.#resolveSource(item.source)
        })), step.startIndex ?? 0);
        break;
      case "prepare":
        await player.prepare();
        break;
      case "play":
        await player.play();
        break;
      case "pause":
        await player.pause();
        break;
      case "stop":
        await player.stop();
        break;
      case "next":
        await player.next();
        break;
      case "previous":
        await player.previous();
        break;
      case "seek":
        await player.seek(step.positionMs);
        break;
      case "seekBy":
        await player.seekBy(step.deltaMs);
        break;
      case "setRate":
        await player.setRate(step.rate);
        break;
      case "setVolume":
        await player.setVolume(step.volume);
        break;
      case "setMuted":
        await player.setMuted(step.muted);
        break;
      case "selectTrack":
        await player.selectTrack(step.trackId);
        break;
      case "enterPictureInPicture":
        await player.enterPictureInPicture();
        break;
      case "exitPictureInPicture":
        await player.exitPictureInPicture();
        break;
      case "startExternalPlayback":
        await player.startExternalPlayback(step.target);
        break;
      case "stopExternalPlayback":
        await player.stopExternalPlayback();
        break;
      case "assertState":
        assert.equal(player.getState().state, step.state);
        break;
      case "assertPosition":
        assert.equal(player.getState().positionMs, step.positionMs);
        break;
      case "assertSelectedTracks":
        assert.deepEqual(player.getState().selectedTrackIds, step.trackIds);
        break;
      case "assertEvent":
        assert.equal(this.events.some((event) => event.type === step.type), true);
        break;
      default:
        throw new Error(`Unknown scenario action: ${step.action}`);
    }
  }

  #resolveSource(source) {
    if (typeof source === "string") {
      const resolved = this.sources[source];
      if (!resolved) {
        throw new Error(`Unknown source fixture: ${source}`);
      }
      return resolved;
    }

    return source;
  }
}

export function normalizeStep(step) {
  if (typeof step === "string") {
    return parseStepString(step);
  }

  return step;
}

function parseStepString(step) {
  const [action, value] = step.split(":");

  if (action === "seek") {
    return { action, positionMs: Number(value) };
  }

  if (action === "seekBy") {
    return { action, deltaMs: Number(value) };
  }

  if (action === "setRate") {
    return { action, rate: Number(value) };
  }

  if (action === "setVolume") {
    return { action, volume: Number(value) };
  }

  if (action === "selectTrack") {
    return { action, trackId: value };
  }

  if (action === "assertState") {
    return { action, state: value };
  }

  if (action === "assertPosition") {
    return { action, positionMs: Number(value) };
  }

  if (action === "assertEvent") {
    return { action, type: value };
  }

  return { action };
}
