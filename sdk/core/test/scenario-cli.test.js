import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);

test("scenario CLI runs basic playback scenario", async () => {
  const { stdout } = await execFileAsync("node", [
    "sdk/core/testkit/run-scenario-cli.js",
    "--scenario",
    "sdk/core/scenarios/basic-playback.json",
    "--sources",
    "sdk/core/fixtures/sources.json"
  ]);

  const report = JSON.parse(stdout);
  assert.equal(report.ok, true);
  assert.equal(report.scenario, "basic playback");
  assert.equal(report.finalState, "paused");
  assert.ok(report.events.includes("first_frame_rendered"));
});
