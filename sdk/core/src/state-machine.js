import { LMZPlayerError, PlayerErrorCode } from "./errors.js";

export const PlayerState = Object.freeze({
  IDLE: "idle",
  RESOLVING_SOURCE: "resolving_source",
  PREPARING: "preparing",
  READY: "ready",
  PLAYING: "playing",
  PAUSED: "paused",
  BUFFERING: "buffering",
  SEEKING: "seeking",
  ENDED: "ended",
  FAILED: "failed",
  RELEASED: "released"
});

const transitions = new Map([
  [PlayerState.IDLE, new Set([PlayerState.RESOLVING_SOURCE, PlayerState.PREPARING, PlayerState.RELEASED, PlayerState.FAILED])],
  [PlayerState.RESOLVING_SOURCE, new Set([PlayerState.PREPARING, PlayerState.FAILED, PlayerState.RELEASED])],
  [PlayerState.PREPARING, new Set([PlayerState.READY, PlayerState.FAILED, PlayerState.RELEASED])],
  [PlayerState.READY, new Set([PlayerState.IDLE, PlayerState.PREPARING, PlayerState.PLAYING, PlayerState.PAUSED, PlayerState.SEEKING, PlayerState.RELEASED, PlayerState.FAILED])],
  [PlayerState.PLAYING, new Set([PlayerState.IDLE, PlayerState.READY, PlayerState.PAUSED, PlayerState.BUFFERING, PlayerState.SEEKING, PlayerState.ENDED, PlayerState.RELEASED, PlayerState.FAILED])],
  [PlayerState.PAUSED, new Set([PlayerState.IDLE, PlayerState.READY, PlayerState.PLAYING, PlayerState.SEEKING, PlayerState.RELEASED, PlayerState.FAILED])],
  [PlayerState.BUFFERING, new Set([PlayerState.READY, PlayerState.PLAYING, PlayerState.PAUSED, PlayerState.SEEKING, PlayerState.RELEASED, PlayerState.FAILED])],
  [PlayerState.SEEKING, new Set([PlayerState.PLAYING, PlayerState.PAUSED, PlayerState.READY, PlayerState.RELEASED, PlayerState.FAILED])],
  [PlayerState.ENDED, new Set([PlayerState.READY, PlayerState.PLAYING, PlayerState.SEEKING, PlayerState.RELEASED, PlayerState.FAILED])],
  [PlayerState.FAILED, new Set([PlayerState.IDLE, PlayerState.RELEASED])],
  [PlayerState.RELEASED, new Set()]
]);

export class StateMachine {
  constructor(initialState = PlayerState.IDLE) {
    this.state = initialState;
  }

  canTransitionTo(nextState) {
    return transitions.get(this.state)?.has(nextState) ?? false;
  }

  transitionTo(nextState) {
    if (this.state === nextState) {
      return { previousState: this.state, state: this.state };
    }

    if (!this.canTransitionTo(nextState)) {
      throw new LMZPlayerError(
        PlayerErrorCode.INVALID_STATE,
        `Cannot transition from ${this.state} to ${nextState}`
      );
    }

    const previousState = this.state;
    this.state = nextState;
    return { previousState, state: nextState };
  }

  assertNotReleased() {
    if (this.state === PlayerState.RELEASED) {
      throw new LMZPlayerError(PlayerErrorCode.INVALID_STATE, "Player has been released");
    }
  }
}
