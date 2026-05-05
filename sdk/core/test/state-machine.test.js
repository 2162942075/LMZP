import assert from "node:assert/strict";
import test from "node:test";
import { PlayerState, StateMachine } from "../src/index.js";

test("state machine allows valid playback transitions", () => {
  const machine = new StateMachine();

  assert.equal(machine.transitionTo(PlayerState.PREPARING).state, PlayerState.PREPARING);
  assert.equal(machine.transitionTo(PlayerState.READY).state, PlayerState.READY);
  assert.equal(machine.transitionTo(PlayerState.PLAYING).state, PlayerState.PLAYING);
  assert.equal(machine.transitionTo(PlayerState.PAUSED).state, PlayerState.PAUSED);
  assert.equal(machine.transitionTo(PlayerState.RELEASED).state, PlayerState.RELEASED);
});

test("state machine rejects invalid transitions", () => {
  const machine = new StateMachine();

  assert.throws(() => {
    machine.transitionTo(PlayerState.PLAYING);
  }, /Cannot transition/);
});

test("state machine allows ended source to return to ready", () => {
  const machine = new StateMachine(PlayerState.ENDED);

  assert.equal(machine.transitionTo(PlayerState.READY).state, PlayerState.READY);
});
