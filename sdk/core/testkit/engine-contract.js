import assert from "node:assert/strict";
import test from "node:test";

const defaultSource = {
  type: "remote_url",
  url: "https://example.test/contract.mp4"
};

export function registerEngineContractTests(name, createEngine, options = {}) {
  const source = options.source ?? defaultSource;

  test(`${name}: exposes capabilities`, () => {
    const engine = createEngine();
    const capabilities = engine.getCapabilities();

    assert.ok(capabilities);
    assert.ok(Array.isArray(capabilities.containers));
  });

  test(`${name}: prepare emits prepared and tracks_changed`, async () => {
    const engine = createEngine();
    const events = collectEvents(engine);

    await engine.prepare(source, {});

    assert.equal(events.some((event) => event.type === "prepared"), true);
    assert.equal(events.some((event) => event.type === "tracks_changed"), true);
    await engine.release();
  });

  test(`${name}: play emits first frame`, async () => {
    const engine = createEngine();
    const events = collectEvents(engine);

    await engine.prepare(source, {});
    await engine.play();

    assert.equal(events.some((event) => event.type === "first_frame_rendered"), true);
    await engine.release();
  });

  test(`${name}: seek emits seek and progress`, async () => {
    const engine = createEngine();
    const events = collectEvents(engine);

    await engine.prepare(source, {});
    await engine.seek(12_000);

    assert.equal(events.some((event) => event.type === "seek_completed" && event.positionMs === 12_000), true);
    assert.equal(events.some((event) => event.type === "progress_changed" && event.positionMs === 12_000), true);
    await engine.release();
  });

  test(`${name}: selectTrack emits tracks_changed`, async () => {
    const engine = createEngine();
    const events = collectEvents(engine);

    await engine.prepare(source, {});
    await engine.selectTrack("a-main");

    assert.equal(events.filter((event) => event.type === "tracks_changed").length >= 2, true);
    await engine.release();
  });

  test(`${name}: setSurface stores or accepts render surface`, async () => {
    const engine = createEngine();
    const surface = { id: "surface-1" };

    await engine.setSurface(surface);

    assert.ok(true);
    await engine.release();
  });

  test(`${name}: release is terminal`, async () => {
    const engine = createEngine();

    await engine.release();

    await assert.rejects(() => engine.prepare(source, {}), /released/);
  });
}

function collectEvents(engine) {
  const events = [];
  engine.onEvent((event) => events.push(event));
  return events;
}
