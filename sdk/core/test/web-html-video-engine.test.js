import assert from "node:assert/strict";
import test from "node:test";
import { registerEngineContractTests } from "../testkit/index.js";
import { HtmlVideoEngine } from "../src/web/index.js";

function createFakeVideo() {
  const listeners = new Map();
  return {
    src: "",
    duration: 180,
    currentTime: 0,
    playbackRate: 1,
    volume: 1,
    muted: false,
    buffered: {
      length: 1,
      end() {
        return 12;
      }
    },
    children: [],
    appendChild(element) {
      this.children.push(element);
    },
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type, listener) {
      if (listeners.get(type) === listener) {
        listeners.delete(type);
      }
    },
    dispatchEventType(type) {
      listeners.get(type)?.();
    },
    async requestPictureInPicture() {
      this.pictureInPictureRequested = true;
    },
    async play() {
      this.played = true;
    },
    async pause() {
      this.paused = true;
    }
  };
}

function createFakeDocument() {
  const head = {
    children: [],
    appendChild(element) {
      this.children.push(element);
    }
  };

  return {
    head,
    createElement(tagName) {
      return {
        tagName,
        dataset: {},
        track: { mode: "disabled" },
        remove() {
          this.removed = true;
        }
      };
    }
  };
}

function createFakeUrl() {
  return {
    created: [],
    revoked: [],
    createObjectURL(blob) {
      const url = `blob:subtitle-${this.created.length}`;
      this.created.push({ url, blob });
      return url;
    },
    revokeObjectURL(url) {
      this.revoked.push(url);
    }
  };
}

function textResponse(text, encoding = "utf-8") {
  const body = new TextEncoder().encode(text).buffer;
  return {
    ok: true,
    status: 200,
    async arrayBuffer() {
      return body;
    },
    encoding
  };
}

async function blobText(blob) {
  if (typeof blob?.text === "function") {
    return blob.text();
  }
  return String(blob);
}

registerEngineContractTests("HtmlVideoEngine", () => new HtmlVideoEngine({ video: createFakeVideo() }));

test("html video engine maps source url onto video src", async () => {
  const video = createFakeVideo();
  const engine = new HtmlVideoEngine({ video });

  await engine.prepare({ type: "remote_url", url: "https://example.test/video.mp4" });

  assert.equal(video.src, "https://example.test/video.mp4");
  await engine.release();
});

test("html video engine injects subtitle cue style", async () => {
  const documentRef = createFakeDocument();
  const engine = new HtmlVideoEngine({
    video: createFakeVideo(),
    documentRef
  });
  const events = [];
  engine.onEvent((event) => events.push(event));

  await engine.setSubtitleStyle({
    fontSize: "26px",
    color: "#ffff00",
    backgroundColor: "rgba(0, 0, 0, 0.75)"
  });

  assert.equal(documentRef.head.children.length, 1);
  assert.ok(documentRef.head.children[0].textContent.includes("font-size: 26px;"));
  assert.ok(documentRef.head.children[0].textContent.includes("color: #ffff00;"));
  assert.equal(events.some((event) => event.type === "subtitle_style_changed"), true);

  await engine.release();
  assert.equal(documentRef.head.children[0].removed, true);
});

test("html video engine enters and exits picture in picture when supported", async () => {
  const video = createFakeVideo();
  const engine = new HtmlVideoEngine({ video });
  const events = [];
  engine.onEvent((event) => events.push(event));

  const entered = await engine.enterPictureInPicture();
  const exited = await engine.exitPictureInPicture({
    async exitPictureInPicture() {
      this.exited = true;
    }
  });

  assert.equal(entered, true);
  assert.equal(exited, true);
  assert.equal(video.pictureInPictureRequested, true);
  assert.deepEqual(
    events.filter((event) => event.type === "picture_in_picture_changed").map((event) => event.active),
    [true, false]
  );
});

test("html video engine updates playback settings", async () => {
  const video = createFakeVideo();
  const engine = new HtmlVideoEngine({ video });

  await engine.setRate(1.5);
  await engine.setVolume(0.5);
  await engine.setMuted(true);
  await engine.seek(30_000);

  assert.equal(video.playbackRate, 1.5);
  assert.equal(video.volume, 0.5);
  assert.equal(video.muted, true);
  assert.equal(video.currentTime, 30);

  await engine.release();
});

test("html video engine adds external WebVTT subtitle tracks", async () => {
  const video = createFakeVideo();
  const engine = new HtmlVideoEngine({
    video,
    documentRef: createFakeDocument()
  });
  const events = [];
  engine.onEvent((event) => events.push(event));

  await engine.prepare({
    type: "remote_url",
    url: "https://example.test/video.mp4",
    externalSubtitles: [
      {
        id: "s-en",
        format: "vtt",
        url: "https://example.test/subs/en.vtt",
        language: "en",
        label: "English"
      }
    ]
  });

  assert.equal(video.children.length, 1);
  assert.equal(video.children[0].src, "https://example.test/subs/en.vtt");
  assert.equal(video.children[0].srclang, "en");

  const tracksChanged = events.findLast((event) => event.type === "tracks_changed");
  assert.ok(tracksChanged.tracks.some((track) => track.id === "s-en"));

  await engine.release();
});

test("html video engine converts inline WebVTT subtitle text to track", async () => {
  const video = createFakeVideo();
  const fakeUrl = createFakeUrl();
  const engine = new HtmlVideoEngine({
    video,
    documentRef: createFakeDocument(),
    url: fakeUrl
  });

  await engine.prepare({
    type: "remote_url",
    url: "https://example.test/video.mp4",
    externalSubtitles: [
      {
        id: "s-vtt",
        format: "vtt",
        text: "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello",
        label: "Inline VTT"
      }
    ]
  });

  assert.equal(video.children.length, 1);
  assert.equal(video.children[0].src, "blob:subtitle-0");
  assert.deepEqual(fakeUrl.revoked, []);

  await engine.release();
});

test("html video engine syncs selected subtitle track mode", async () => {
  const video = createFakeVideo();
  const engine = new HtmlVideoEngine({
    video,
    documentRef: createFakeDocument()
  });

  await engine.prepare({
    type: "remote_url",
    url: "https://example.test/video.mp4",
    externalSubtitles: [
      { id: "s-en", format: "vtt", url: "https://example.test/en.vtt", language: "en" }
    ]
  });
  await engine.selectTrack("s-en");

  assert.equal(video.children[0].track.mode, "showing");

  await engine.selectTrack("s-off");
  assert.equal(video.children[0].track.mode, "disabled");

  await engine.release();
});

test("html video engine switches between multiple subtitle tracks", async () => {
  const video = createFakeVideo();
  const engine = new HtmlVideoEngine({
    video,
    documentRef: createFakeDocument()
  });

  await engine.prepare({
    type: "remote_url",
    url: "https://example.test/video.mp4",
    externalSubtitles: [
      { id: "s-en", format: "vtt", url: "https://example.test/en.vtt", language: "en" },
      { id: "s-zh", format: "vtt", url: "https://example.test/zh.vtt", language: "zh" }
    ]
  });
  await engine.selectTrack("s-zh");

  assert.equal(video.children[0].track.mode, "disabled");
  assert.equal(video.children[1].track.mode, "showing");

  await engine.release();
});

test("html video engine converts external SRT text to WebVTT track", async () => {
  const video = createFakeVideo();
  const fakeUrl = createFakeUrl();
  const engine = new HtmlVideoEngine({
    video,
    documentRef: createFakeDocument(),
    url: fakeUrl
  });

  await engine.prepare({
    type: "remote_url",
    url: "https://example.test/video.mp4",
    externalSubtitles: [
      {
        id: "s-srt",
        format: "srt",
        text: "1\n00:00:01,000 --> 00:00:02,000\nHello",
        label: "SRT"
      }
    ]
  });

  assert.equal(video.children.length, 1);
  assert.equal(video.children[0].src, "blob:subtitle-0");

  await engine.release();
  assert.deepEqual(fakeUrl.revoked, ["blob:subtitle-0"]);
});

test("html video engine rebuilds SRT subtitle track when delay changes", async () => {
  const video = createFakeVideo();
  const fakeUrl = createFakeUrl();
  const engine = new HtmlVideoEngine({
    video,
    documentRef: createFakeDocument(),
    url: fakeUrl
  });
  const events = [];
  engine.onEvent((event) => events.push(event));

  await engine.prepare({
    type: "remote_url",
    url: "https://example.test/video.mp4",
    externalSubtitles: [
      {
        id: "s-srt",
        format: "srt",
        text: "1\n00:00:01,000 --> 00:00:02,000\nHello",
        label: "SRT"
      }
    ]
  });
  await engine.setSubtitleDelay(500);

  assert.equal(video.children.at(-1).src, "blob:subtitle-1");
  assert.deepEqual(fakeUrl.revoked, ["blob:subtitle-0"]);
  assert.equal(events.some((event) => event.type === "subtitle_delay_changed" && event.delayMs === 500), true);

  await engine.release();
});

test("html video engine decodes fetched subtitle with requested encoding", async () => {
  const video = createFakeVideo();
  const fakeUrl = createFakeUrl();
  const engine = new HtmlVideoEngine({
    video,
    documentRef: createFakeDocument(),
    url: fakeUrl,
    fetch: async () => textResponse("1\n00:00:01,000 --> 00:00:02,000\nHello")
  });

  await engine.prepare({
    type: "remote_url",
    url: "https://example.test/video.mp4",
    externalSubtitles: [
      {
        id: "s-srt",
        format: "srt",
        url: "https://example.test/en.srt",
        encoding: "utf-8",
        label: "SRT"
      }
    ]
  });

  const webVtt = await blobText(fakeUrl.created.at(-1).blob);
  assert.ok(webVtt.includes("WEBVTT"));
  assert.ok(webVtt.includes("Hello"));

  await engine.release();
});

test("html video engine rebuilds SRT subtitle track when cue style changes", async () => {
  const video = createFakeVideo();
  const fakeUrl = createFakeUrl();
  const engine = new HtmlVideoEngine({
    video,
    documentRef: createFakeDocument(),
    url: fakeUrl
  });
  const events = [];
  engine.onEvent((event) => events.push(event));

  await engine.prepare({
    type: "remote_url",
    url: "https://example.test/video.mp4",
    externalSubtitles: [
      {
        id: "s-srt",
        format: "srt",
        text: "1\n00:00:01,000 --> 00:00:02,000\nHello",
        label: "SRT"
      }
    ]
  });
  await engine.selectTrack("s-srt");
  await engine.setSubtitleStyle({
    positionPercent: 35,
    linePercent: 80,
    sizePercent: 70,
    align: "start"
  });

  assert.equal(video.children.at(-1).src, "blob:subtitle-1");
  assert.equal(video.children.at(-1).track.mode, "showing");
  assert.deepEqual(fakeUrl.revoked, ["blob:subtitle-0"]);
  assert.equal(events.some((event) => event.type === "subtitle_style_changed"), true);
  assert.equal(events.some((event) => event.type === "tracks_changed"), true);

  const webVtt = await blobText(fakeUrl.created.at(-1).blob);
  assert.ok(webVtt.includes("position:35% line:80% size:70% align:start"));

  await engine.release();
});

test("html video engine throws normalized error when subtitle fetch fails", async () => {
  const video = createFakeVideo();
  const engine = new HtmlVideoEngine({
    video,
    documentRef: createFakeDocument(),
    fetch: async () => ({
      ok: false,
      status: 404,
      async arrayBuffer() {
        return new ArrayBuffer(0);
      }
    })
  });

  await assert.rejects(
    () => engine.prepare({
      type: "remote_url",
      url: "https://example.test/video.mp4",
      externalSubtitles: [
        {
          id: "s-bad",
          format: "srt",
          url: "https://example.test/bad.srt",
          label: "Broken"
        }
      ]
    }),
    (error) => error.code === "SUBTITLE_PARSE_FAILED"
  );

  await engine.release();
});

test("html video engine emits normalized video element errors", async () => {
  const video = createFakeVideo();
  const engine = new HtmlVideoEngine({ video });
  const events = [];
  engine.onEvent((event) => events.push(event));

  video.error = { code: 2, message: "Network failed" };
  video.dispatchEventType("error");

  const errorEvent = events.find((event) => event.type === "error");
  assert.equal(errorEvent.error.code, "NETWORK_TIMEOUT");
  assert.equal(errorEvent.error.retryable, true);
  assert.equal(errorEvent.error.engine, "html-video");

  await engine.release();
});

test("html video engine maps native playback events", async () => {
  const video = createFakeVideo();
  const engine = new HtmlVideoEngine({ video });
  const events = [];
  engine.onEvent((event) => events.push(event));

  video.currentTime = 7;
  video.duration = 30;
  video.dispatchEventType("waiting");
  video.dispatchEventType("progress");
  video.dispatchEventType("timeupdate");
  video.dispatchEventType("playing");
  video.dispatchEventType("ended");

  assert.equal(events.some((event) => event.type === "buffering_start"), true);
  assert.equal(events.some((event) => event.type === "buffering_end"), true);
  assert.equal(events.some((event) => event.type === "buffered_changed" && event.bufferedPositionMs === 12_000), true);
  assert.equal(events.some((event) => event.type === "progress_changed" && event.positionMs === 7_000), true);
  assert.equal(events.some((event) => event.type === "ended" && event.durationMs === 30_000), true);

  await engine.release();
});
