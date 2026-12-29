import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_AUDIO_BYTES,
  RecipeMediaError,
  downloadAudio,
  isKnownVideoHost,
  loadVideoInfo,
  type MediaDeps,
  type MediaRun,
} from "../src/lib/recipe-media.js";

const TEMP_BASE = "/virtual-media-test";
const VIDEO = new URL("https://www.youtube.com/watch?v=abc123");
const METADATA_ARGS_TAIL = ["--socket-timeout", "15"];
const VIDEO_URL = "https://www.youtube.com/watch?v=abc123";

const METADATA = {
  title: "  Lemon pasta  ",
  description: "\nQuick weeknight dinner\n",
  thumbnails: [{ url: "https://img.example/small.jpg" }, { url: "https://img.example/large.jpg" }],
  duration: 95,
};

const VTT = [
  "WEBVTT",
  "",
  "NOTE",
  "this block is editorial and must not appear",
  "",
  "00:00:00.000 --> 00:00:02.500 align:start position:0%",
  "<c.colorCCCCCC>Boil the pasta</c>",
  "",
  "00:00:02.500 --> 00:00:04.000",
  "Boil the pasta",
  "",
  "00:00:04.000 --> 00:00:06.000",
  "<v Speaker>Add lemon zest</v>",
  "",
].join("\n");

type RunCall = { command: string; args: string[] };

type FakeOptions = {
  metadata?: unknown;
  metadataError?: Error;
  subtitleError?: Error;
  audio?: Buffer;
  audioError?: Error;
  ffprobe?: string;
  dirFiles?: string[];
  vtt?: string;
};

function enoent(command: string) {
  return Object.assign(new Error(`spawn ${command} ENOENT`), { code: "ENOENT" });
}

function fakeMedia(options: FakeOptions = {}) {
  const calls: RunCall[] = [];
  const created: string[] = [];
  const removed: string[] = [];
  const reads: string[] = [];

  const run: MediaRun = async (command, args) => {
    calls.push({ command, args: [...args] });
    if (command === "ffprobe") return { stdout: options.ffprobe ?? "120\n", stderr: "" };
    if (args.includes("--dump-single-json")) {
      if (options.metadataError) throw options.metadataError;
      const body = options.metadata ?? {};
      return { stdout: typeof body === "string" ? body : JSON.stringify(body), stderr: "" };
    }
    if (args.includes("--write-subs")) {
      if (options.subtitleError) throw options.subtitleError;
      return { stdout: "", stderr: "" };
    }
    if (args.includes("--extract-audio")) {
      if (options.audioError) throw options.audioError;
      return { stdout: "", stderr: "" };
    }
    throw new Error(`unexpected command: ${command} ${args.join(" ")}`);
  };

  const deps: MediaDeps = {
    run,
    createTempDir: async () => {
      const dir = `${TEMP_BASE}/run-${created.length + 1}`;
      created.push(dir);
      return dir;
    },
    readFile: async (path) => {
      reads.push(path);
      if (path.endsWith(".vtt")) return Buffer.from(options.vtt ?? VTT);
      if (path.endsWith("/audio.mp3") && options.audio) return options.audio;
      throw enoent(path);
    },
    readDir: async () => options.dirFiles ?? ["sub.en.vtt"],
    removeDir: async (path) => {
      removed.push(path);
    },
  };

  return { deps, calls, created, removed, reads };
}

function firstDir(created: string[]) {
  const dir = created[0];
  assert.ok(dir, "expected a temp dir to be created");
  return dir;
}

function callsWith(calls: RunCall[], flag: string) {
  return calls.filter((call) => call.args.includes(flag));
}

async function assertMediaError(promise: Promise<unknown>, status: number, message: string | RegExp) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof RecipeMediaError, `expected RecipeMediaError, got ${String(error)}`);
    assert.equal(error.status, status);
    if (typeof message === "string") assert.equal(error.message, message);
    else assert.match(error.message, message);
    return true;
  });
}

const PLATFORM = "Couldn't read that video. It may be private or need cookies.";
const NO_TOOLS = "Video import needs yt-dlp and ffmpeg installed on this server.";
const TOO_LONG = "That video is longer than 10 minutes, so it can't be transcribed automatically.";
const TOO_LARGE = "That video's audio is too large to transcribe automatically.";

test("isKnownVideoHost allows the documented hosts and their subdomains", () => {
  for (const host of [
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "vimeo.com",
    "player.vimeo.com",
    "tiktok.com",
    "www.tiktok.com",
    "instagram.com",
    "www.instagram.com",
    "facebook.com",
    "m.facebook.com",
    "twitch.tv",
    "clips.twitch.tv",
  ]) {
    assert.equal(isKnownVideoHost(host), true, host);
  }
});

test("isKnownVideoHost rejects unrelated and look-alike hosts", () => {
  for (const host of [
    "example.com",
    "notyoutube.com",
    "youtube.com.evil.example",
    "evil-youtu.be",
    "youtu.be.evil.example",
    "twitch.tv.evil.example",
  ]) {
    assert.equal(isKnownVideoHost(host), false, host);
  }
});

test("loadVideoInfo rejects a disallowed host with 400 before running anything", async () => {
  const media = fakeMedia({ metadata: METADATA });
  await assertMediaError(
    loadVideoInfo(new URL("https://example.com/recipe"), {}, media.deps),
    400,
    "That link is not a supported video site",
  );
  assert.equal(media.calls.length, 0);
  assert.equal(media.created.length, 0);
});

test("downloadAudio rejects a disallowed host with 400 before running anything", async () => {
  const media = fakeMedia({ metadata: METADATA });
  await assertMediaError(
    downloadAudio(new URL("https://notyoutube.com/watch"), {}, media.deps),
    400,
    "That link is not a supported video site",
  );
  assert.equal(media.calls.length, 0);
  assert.equal(media.created.length, 0);
});

test("loadVideoInfo runs the metadata command without a shell and returns trimmed fields", async () => {
  const media = fakeMedia({ metadata: METADATA });
  const info = await loadVideoInfo(VIDEO, {}, media.deps);

  assert.deepEqual(media.calls, [
    {
      command: "yt-dlp",
      args: [
        "--dump-single-json",
        "--skip-download",
        "--no-playlist",
        "--no-warnings",
        "--no-progress",
        ...METADATA_ARGS_TAIL,
        VIDEO_URL,
      ],
    },
  ]);
  assert.deepEqual(info, {
    title: "Lemon pasta",
    description: "Quick weeknight dinner",
    subtitleText: null,
    thumbnail: "https://img.example/large.jpg",
    durationSeconds: 95,
  });
});

test("loadVideoInfo uses the single thumbnail field and nulls non-positive durations", async () => {
  const media = fakeMedia({
    metadata: { title: "Soup", thumbnail: "https://img.example/one.jpg", duration: 0 },
  });
  const info = await loadVideoInfo(VIDEO, {}, media.deps);
  assert.equal(info.thumbnail, "https://img.example/one.jpg");
  assert.equal(info.durationSeconds, null);
  assert.equal(info.description, null);
});

test("loadVideoInfo passes the cookies file to the metadata command", async () => {
  const media = fakeMedia({ metadata: METADATA });
  await loadVideoInfo(VIDEO, { cookiesFile: "/secrets/cookies.txt" }, media.deps);
  const [metadata] = media.calls;
  assert.ok(metadata);
  const flagAt = metadata.args.indexOf("--cookies");
  assert.notEqual(flagAt, -1);
  assert.equal(metadata.args[flagAt + 1], "/secrets/cookies.txt");
  assert.equal(metadata.args.at(-1), VIDEO_URL);
});

test("loadVideoInfo downloads English VTT subtitles advertised in automatic_captions", async () => {
  const media = fakeMedia({
    metadata: {
      ...METADATA,
      subtitles: { fr: [{ ext: "vtt" }] },
      automatic_captions: { "en-US": [{ ext: "vtt", url: "https://subs.example/en.vtt" }] },
    },
    dirFiles: ["sub.en-US.info.json", "sub.en-US.vtt"],
  });
  const info = await loadVideoInfo(VIDEO, {}, media.deps);

  const dir = firstDir(media.created);
  const subtitleCalls = callsWith(media.calls, "--write-subs");
  assert.equal(subtitleCalls.length, 1);
  assert.deepEqual(subtitleCalls[0]?.args, [
    "--skip-download",
    "--write-subs",
    "--write-auto-subs",
    "--sub-langs",
    "en.*",
    "--sub-format",
    "vtt",
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "--output",
    "sub.%(ext)s",
    "--paths",
    dir,
    VIDEO_URL,
  ]);
  assert.equal(info.subtitleText, "Boil the pasta\nAdd lemon zest");
  assert.deepEqual(
    media.reads.filter((path) => path.endsWith(".vtt")),
    [`${dir}/sub.en-US.vtt`],
  );
});

test("loadVideoInfo skips subtitle download when no English VTT track is advertised", async () => {
  const media = fakeMedia({
    metadata: {
      ...METADATA,
      subtitles: { fr: [{ ext: "vtt" }] },
      automatic_captions: { en: [{ ext: "json3" }] },
    },
  });
  const info = await loadVideoInfo(VIDEO, {}, media.deps);
  assert.equal(callsWith(media.calls, "--write-subs").length, 0);
  assert.equal(media.created.length, 0);
  assert.equal(info.subtitleText, null);
});

test("loadVideoInfo parses VTT into deduplicated plain text lines", async () => {
  const media = fakeMedia({
    metadata: { ...METADATA, subtitles: { en: [{ ext: "vtt" }] } },
  });
  const info = await loadVideoInfo(VIDEO, {}, media.deps);
  assert.equal(info.subtitleText, "Boil the pasta\nAdd lemon zest");
});

test("loadVideoInfo keeps metadata when subtitle download fails and still removes the temp dir", async () => {
  const media = fakeMedia({
    metadata: { ...METADATA, subtitles: { en: [{ ext: "vtt" }] } },
    subtitleError: new Error("HTTP Error 429"),
  });
  const info = await loadVideoInfo(VIDEO, {}, media.deps);
  assert.equal(info.title, "Lemon pasta");
  assert.equal(info.subtitleText, null);
  assert.deepEqual(media.removed, [firstDir(media.created)]);
});

test("loadVideoInfo removes the temp dir after a successful subtitle read", async () => {
  const media = fakeMedia({
    metadata: { ...METADATA, subtitles: { en: [{ ext: "vtt" }] } },
  });
  await loadVideoInfo(VIDEO, {}, media.deps);
  assert.deepEqual(media.removed, [firstDir(media.created)]);
});

test("loadVideoInfo passes the cookies file to the subtitle command", async () => {
  const media = fakeMedia({
    metadata: { ...METADATA, subtitles: { en: [{ ext: "vtt" }] } },
  });
  await loadVideoInfo(VIDEO, { cookiesFile: "/secrets/cookies.txt" }, media.deps);
  const [subtitle] = callsWith(media.calls, "--write-subs");
  assert.ok(subtitle);
  const flagAt = subtitle.args.indexOf("--cookies");
  assert.notEqual(flagAt, -1);
  assert.equal(subtitle.args[flagAt + 1], "/secrets/cookies.txt");
});

test("loadVideoInfo maps a non-zero yt-dlp exit to 422", async () => {
  const media = fakeMedia({
    metadataError: Object.assign(new Error("ERROR: Private video"), { code: 1 }),
  });
  await assertMediaError(loadVideoInfo(VIDEO, {}, media.deps), 422, PLATFORM);
});

test("loadVideoInfo maps invalid metadata JSON to 422", async () => {
  const media = fakeMedia({ metadata: "not json" });
  await assertMediaError(loadVideoInfo(VIDEO, {}, media.deps), 422, PLATFORM);
});

test("loadVideoInfo maps an empty yt-dlp result to 422", async () => {
  const media = fakeMedia({ metadata: "" });
  await assertMediaError(loadVideoInfo(VIDEO, {}, media.deps), 422, PLATFORM);
});

test("loadVideoInfo maps a missing yt-dlp binary to 503", async () => {
  const media = fakeMedia({ metadataError: enoent("yt-dlp") });
  await assertMediaError(loadVideoInfo(VIDEO, {}, media.deps), 503, NO_TOOLS);
});

test("downloadAudio rejects metadata longer than 600 seconds before downloading audio", async () => {
  const media = fakeMedia({ metadata: { ...METADATA, duration: 601 } });
  await assertMediaError(downloadAudio(VIDEO, {}, media.deps), 422, TOO_LONG);
  assert.equal(callsWith(media.calls, "--extract-audio").length, 0);
});

test("downloadAudio downloads mp3 audio with the contract arguments and verifies duration", async () => {
  const audio = Buffer.from([1, 2, 3, 4]);
  const media = fakeMedia({ metadata: METADATA, audio, ffprobe: "119.8\n" });

  const result = await downloadAudio(VIDEO, {}, media.deps);
  const dir = firstDir(media.created);

  assert.deepEqual(media.calls, [
    {
      command: "yt-dlp",
      args: [
        "--dump-single-json",
        "--skip-download",
        "--no-playlist",
        "--no-warnings",
        "--no-progress",
        ...METADATA_ARGS_TAIL,
        VIDEO_URL,
      ],
    },
    {
      command: "yt-dlp",
      args: [
        "--no-playlist",
        "--no-warnings",
        "--no-progress",
        "-f",
        "bestaudio/best",
        "--extract-audio",
        "--audio-format",
        "mp3",
        "--audio-quality",
        "5",
        "--postprocessor-args",
        "-ac 1 -ar 16000",
        "--max-filesize",
        "25m",
        ...METADATA_ARGS_TAIL,
        "--paths",
        dir,
        "--output",
        "audio.%(ext)s",
        VIDEO_URL,
      ],
    },
    {
      command: "ffprobe",
      args: [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        `${dir}/audio.mp3`,
      ],
    },
  ]);
  assert.equal(Buffer.from(result.bytes).equals(audio), true);
  assert.equal(result.filename, "audio.mp3");
  assert.equal(result.mimeType, "audio/mpeg");
  assert.deepEqual(media.removed, [dir]);
});

test("downloadAudio passes the cookies file to metadata and audio commands", async () => {
  const media = fakeMedia({ metadata: METADATA, audio: Buffer.from([1]) });
  await downloadAudio(VIDEO, { cookiesFile: "/secrets/cookies.txt" }, media.deps);

  const [metadata, audio] = media.calls;
  assert.ok(metadata && audio);
  for (const call of [metadata, audio]) {
    const flagAt = call.args.indexOf("--cookies");
    assert.notEqual(flagAt, -1, call.args.join(" "));
    assert.equal(call.args[flagAt + 1], "/secrets/cookies.txt");
  }
});

test("downloadAudio rejects ffprobe durations over 600 seconds and removes the temp dir", async () => {
  const media = fakeMedia({ metadata: METADATA, audio: Buffer.from([1]), ffprobe: "600.5\n" });
  await assertMediaError(downloadAudio(VIDEO, {}, media.deps), 422, /longer than 10 minutes/);
  assert.deepEqual(media.removed, [firstDir(media.created)]);
});

test("downloadAudio rejects audio larger than the byte cap and removes the temp dir", async () => {
  const media = fakeMedia({
    metadata: METADATA,
    audio: Buffer.alloc(MAX_AUDIO_BYTES + 1),
    ffprobe: "60\n",
  });
  await assertMediaError(downloadAudio(VIDEO, {}, media.deps), 422, TOO_LARGE);
  assert.deepEqual(media.removed, [firstDir(media.created)]);
});

test("downloadAudio maps a failed audio download to 422 and removes the temp dir", async () => {
  const media = fakeMedia({
    metadata: METADATA,
    audioError: Object.assign(new Error("ERROR: Sign in to confirm"), { code: 1 }),
  });
  await assertMediaError(downloadAudio(VIDEO, {}, media.deps), 422, PLATFORM);
  assert.deepEqual(media.removed, [firstDir(media.created)]);
});

test("downloadAudio maps a yt-dlp max-filesize rejection to 422 with the too-large message", async () => {
  const media = fakeMedia({
    metadata: METADATA,
    audioError: Object.assign(new Error("yt-dlp failed"), {
      code: 1,
      stderr: "ERROR: File is larger than max-filesize (25.00MiB)",
    }),
  });
  await assertMediaError(downloadAudio(VIDEO, {}, media.deps), 422, TOO_LARGE);
  assert.deepEqual(media.removed, [firstDir(media.created)]);
});

test("downloadAudio maps a missing ffmpeg rejection to 503 and removes the temp dir", async () => {
  const media = fakeMedia({
    metadata: METADATA,
    audioError: Object.assign(new Error("yt-dlp failed"), {
      code: 1,
      stderr: "ERROR: ffmpeg not found. Please install or provide the path using --ffmpeg-location",
    }),
  });
  await assertMediaError(downloadAudio(VIDEO, {}, media.deps), 503, NO_TOOLS);
  assert.deepEqual(media.removed, [firstDir(media.created)]);
});

test("downloadAudio maps a missing yt-dlp binary to 503", async () => {
  const media = fakeMedia({ metadata: METADATA, audioError: enoent("yt-dlp") });
  await assertMediaError(downloadAudio(VIDEO, {}, media.deps), 503, NO_TOOLS);
  assert.deepEqual(media.removed, [firstDir(media.created)]);
});

test("downloadAudio maps a missing ffprobe binary to 503", async () => {
  const media = fakeMedia({ metadata: METADATA, audio: Buffer.from([1]) });
  const run = media.deps.run;
  media.deps.run = async (command, args, options) => {
    if (command === "ffprobe") throw enoent("ffprobe");
    assert.ok(run);
    return run(command, args, options);
  };
  await assertMediaError(downloadAudio(VIDEO, {}, media.deps), 503, NO_TOOLS);
  assert.deepEqual(media.removed, [firstDir(media.created)]);
});
