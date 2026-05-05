#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FakeEngine, LMZPlayer } from "../src/index.js";
import { ScenarioRunner } from "./scenario-runner.js";

const rootDir = resolve(fileURLToPath(new URL("../../..", import.meta.url)));

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.scenario) {
    printHelp();
    process.exit(args.help ? 0 : 1);
  }

  const scenario = await readJson(args.scenario);
  const sources = args.sources ? await readJson(args.sources) : {};
  const runner = new ScenarioRunner({
    createPlayer: () => new LMZPlayer({ engine: createScenarioEngine(args) }),
    sources
  });

  const result = await runner.run(scenario);
  const report = {
    ok: true,
    scenario: scenario.name,
    finalState: result.state.state,
    eventCount: result.events.length,
    events: args.verbose ? result.events : result.events.map((event) => event.type)
  };

  console.log(JSON.stringify(report, null, 2));
}

function createScenarioEngine(args) {
  return new FakeEngine({
    durationMs: Number(args.durationMs ?? 120_000),
    capabilities: {
      containers: ["mp4", "mkv", "webm"],
      videoCodecs: ["h264", "hevc", "vp9", "av1"],
      audioCodecs: ["aac", "opus", "flac"],
      subtitleFormats: ["srt", "webvtt", "ass"],
      hdr: { hdr10: true, hlg: true, dolbyVision: false, toneMapping: true },
      drm: {},
      features: {
        pip: true,
        cast: true,
        airPlay: true,
        backgroundPlayback: true,
        lockScreenControls: true,
        externalDisplay: true,
        screenshots: true,
        frameStep: true,
        thumbnails: true
      }
    }
  });
}

function parseArgs(args) {
  const parsed = {};

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--help" || arg === "-h") {
      parsed.help = true;
    } else if (arg === "--scenario") {
      parsed.scenario = args[++index];
    } else if (arg === "--sources") {
      parsed.sources = args[++index];
    } else if (arg === "--duration-ms") {
      parsed.durationMs = args[++index];
    } else if (arg === "--verbose") {
      parsed.verbose = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return parsed;
}

async function readJson(path) {
  const absolutePath = resolve(rootDir, path);
  return JSON.parse(await readFile(absolutePath, "utf8"));
}

function printHelp() {
  console.log(`Usage:
  node sdk/core/testkit/run-scenario-cli.js --scenario <path> [--sources <path>] [--duration-ms <ms>] [--verbose]

Example:
  node sdk/core/testkit/run-scenario-cli.js --scenario sdk/core/scenarios/basic-playback.json --sources sdk/core/fixtures/sources.json
`);
}

main().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    error: {
      name: error.name,
      message: error.message,
      stack: process.env.DEBUG ? error.stack : undefined
    }
  }, null, 2));
  process.exit(1);
});
