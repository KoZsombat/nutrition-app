import { spawn } from "node:child_process";
import { mkdtemp, readFile as fsReadFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { MAX_AUDIO_BYTES, type AudioInput } from "./recipe-ai.js";

// Media extraction for recipe import: yt-dlp metadata/subtitles and audio.
// Only known video hosts are passed to yt-dlp; commands are spawned without a shell.

export { MAX_AUDIO_BYTES };
export const MAX_AUDIO_SECONDS = 600;

const DEFAULT_TIMEOUT_MS = 120_000;

const VIDEO_HOSTS =
  /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|instagram\.com|facebook\.com|twitch\.tv)$/i;

const PLATFORM_ERROR_MESSAGE = "Couldn't read that video. It may be private or need cookies.";
const MISSING_TOOLS_MESSAGE = "Video import needs yt-dlp and ffmpeg installed on this server.";
const TOO_LONG_MESSAGE = "That video is longer than 10 minutes, so it can't be transcribed automatically.";
const TOO_LARGE_MESSAGE = "That video's audio is too large to transcribe automatically.";

export function isKnownVideoHost(hostname: string): boolean {
  return VIDEO_HOSTS.test(hostname);
}

export type MediaOptions = { cookiesFile?: string; timeoutMs?: number };

export type MediaRun = (
  command: string,
  args: string[],
  options: { timeoutMs: number },
) => Promise<{ stdout: string; stderr: string }>;

export type VideoInfo = {
  title: string | null;
  description: string | null;
  subtitleText: string | null;
  thumbnail: string | null;
  durationSeconds: number | null;
};

export type MediaDeps = {
  run?: MediaRun;
  createTempDir?: () => Promise<string>;
  readFile?: (path: string) => Promise<Buffer>;
  readDir?: (path: string) => Promise<string[]>;
  removeDir?: (path: string) => Promise<void>;
};

export type RecipeMediaErrorCode =
  | "platform"
  | "specific"
  | "missing-tools"
  | "too-long"
  | "too-large";

export class RecipeMediaError extends Error {
  status: number;
  code: RecipeMediaErrorCode;

  constructor(message: string, status: number, code?: RecipeMediaErrorCode) {
    super(message);
    this.name = "RecipeMediaError";
    this.status = status;
    this.code = code ?? (message === PLATFORM_ERROR_MESSAGE ? "platform" : "specific");
  }
}

function defaultRun(
  command: string,
  args: string[],
  options: { timeoutMs: number },
): Promise<{ stdout: string; stderr: string }> {
  const { promise, resolve, reject } = Promise.withResolvers<{ stdout: string; stderr: string }>();
  const child = spawn(command, args, { shell: false, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  let settled = false;

  const finish = (fn: () => void) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    fn();
  };

  const timer = setTimeout(() => {
    child.kill("SIGKILL");
    finish(() => reject(Object.assign(new Error(`${command} timed out`), { code: "ETIMEDOUT" })));
  }, options.timeoutMs);
  timer.unref?.();

  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk: string) => {
    stderr += chunk;
  });
  child.on("error", (error) => {
    finish(() => reject(error));
  });
  child.on("close", (code, signal) => {
    finish(() => {
      if (code === 0) resolve({ stdout, stderr });
      else {
        reject(
          Object.assign(new Error(`${command} exited with ${code ?? signal}`), {
            code,
            stderr,
            stdout,
          }),
        );
      }
    });
  });
  return promise;
}

function defaultCreateTempDir(): Promise<string> {
  return mkdtemp(path.join(tmpdir(), "recipe-media-"));
}

async function defaultRemoveDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}

function isEnoent(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

function errorText(error: unknown): string {
  if (typeof error !== "object" || error === null) return String(error ?? "");
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  const stderr = "stderr" in error && typeof error.stderr === "string" ? error.stderr : "";
  const stdout = "stdout" in error && typeof error.stdout === "string" ? error.stdout : "";
  return [message, stderr, stdout].filter((part) => part.length > 0).join("\n");
}

const MAX_FILESIZE_ERROR = /max-filesize/i;
const MISSING_FFMPEG_ERROR = /\b(?:ffmpeg|ffprobe)\b[^\n]*(?:not found|not installed|isn't installed)/i;

function ensureKnownHost(start: URL): void {
  if (!isKnownVideoHost(start.hostname)) {
    throw new RecipeMediaError("That link is not a supported video site", 400);
  }
}

async function runMedia(
  run: MediaRun,
  command: string,
  args: string[],
  timeoutMs: number,
): Promise<{ stdout: string; stderr: string }> {
  try {
    return await run(command, args, { timeoutMs });
  } catch (error) {
    if (isEnoent(error)) throw new RecipeMediaError(MISSING_TOOLS_MESSAGE, 503, "missing-tools");
    const text = errorText(error);
    if (MAX_FILESIZE_ERROR.test(text)) {
      throw new RecipeMediaError(TOO_LARGE_MESSAGE, 422, "too-large");
    }
    if (MISSING_FFMPEG_ERROR.test(text)) {
      throw new RecipeMediaError(MISSING_TOOLS_MESSAGE, 503, "missing-tools");
    }
    throw new RecipeMediaError(PLATFORM_ERROR_MESSAGE, 422, "platform");
  }
}

function metadataArgs(url: string, cookiesFile?: string): string[] {
  const args = [
    "--dump-single-json",
    "--skip-download",
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "--socket-timeout",
    "15",
  ];
  if (cookiesFile) args.push("--cookies", cookiesFile);
  args.push(url);
  return args;
}

type RawMetadata = Record<string, unknown>;

function parseMetadataJson(stdout: string): RawMetadata {
  const trimmed = stdout.trim();
  if (!trimmed) throw new RecipeMediaError(PLATFORM_ERROR_MESSAGE, 422, "platform");
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new RecipeMediaError(PLATFORM_ERROR_MESSAGE, 422, "platform");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new RecipeMediaError(PLATFORM_ERROR_MESSAGE, 422, "platform");
  }
  return parsed as RawMetadata;
}

async function readMetadata(
  start: URL,
  options: MediaOptions,
  run: MediaRun,
): Promise<RawMetadata> {
  const result = await runMedia(
    run,
    "yt-dlp",
    metadataArgs(start.toString(), options.cookiesFile),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  return parseMetadataJson(result.stdout);
}

function cleanString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function parseDuration(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === "string") {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function selectThumbnail(metadata: RawMetadata): string | null {
  const direct = cleanString(metadata.thumbnail);
  if (direct) return direct;
  const thumbnails = metadata.thumbnails;
  if (!Array.isArray(thumbnails)) return null;
  for (let index = thumbnails.length - 1; index >= 0; index -= 1) {
    const entry = thumbnails[index];
    if (typeof entry === "object" && entry !== null && "url" in entry) {
      const url = cleanString(entry.url);
      if (url) return url;
    }
  }
  return null;
}

function hasEnglishVtt(metadata: RawMetadata): boolean {
  for (const source of [metadata.subtitles, metadata.automatic_captions]) {
    if (typeof source !== "object" || source === null || Array.isArray(source)) continue;
    for (const [lang, tracks] of Object.entries(source)) {
      if (!/^en/i.test(lang.trim())) continue;
      if (!Array.isArray(tracks)) continue;
      const hasVtt = tracks.some(
        (track) =>
          typeof track === "object" &&
          track !== null &&
          "ext" in track &&
          String(track.ext ?? "").toLowerCase() === "vtt",
      );
      if (hasVtt) return true;
    }
  }
  return false;
}

function parseVtt(vtt: string): string | null {
  const lines = vtt.split(/\r?\n/);
  const output: string[] = [];
  const seen = new Set<string>();
  let inNote = false;

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index] ?? "";
    const trimmed = raw.trim();

    if (inNote) {
      if (!trimmed) inNote = false;
      continue;
    }
    if (/^NOTE(\s|$)/.test(trimmed)) {
      inNote = true;
      continue;
    }
    if (index === 0 && trimmed.toUpperCase() === "WEBVTT") continue;
    if (trimmed.toUpperCase().startsWith("WEBVTT")) continue;
    if (trimmed.includes("-->")) continue;
    if (!trimmed) continue;

    const text = trimmed.replace(/<[^>]*>/g, "").trim();
    if (!text) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    output.push(text);
  }

  return output.length > 0 ? output.join("\n") : null;
}

async function readSubtitleText(
  start: URL,
  metadata: RawMetadata,
  options: MediaOptions,
  deps: {
    run: MediaRun;
    createTempDir: () => Promise<string>;
    readFile: (path: string) => Promise<Buffer>;
    readDir: (path: string) => Promise<string[]>;
    removeDir: (path: string) => Promise<void>;
  },
): Promise<string | null> {
  if (!hasEnglishVtt(metadata)) return null;

  const dir = await deps.createTempDir();
  try {
    const args = [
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
    ];
    if (options.cookiesFile) args.push("--cookies", options.cookiesFile);
    args.push(start.toString());

    await deps.run("yt-dlp", args, { timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS });

    const files = await deps.readDir(dir);
    const vttFile = [...files]
      .filter((file) => file.toLowerCase().endsWith(".vtt"))
      .sort()[0];
    if (!vttFile) return null;

    const buffer = await deps.readFile(path.join(dir, vttFile));
    return parseVtt(buffer.toString("utf8"));
  } catch {
    return null;
  } finally {
    try {
      await deps.removeDir(dir);
    } catch {
      // Best-effort cleanup.
    }
  }
}

export async function loadVideoInfo(
  start: URL,
  options: MediaOptions = {},
  deps: MediaDeps = {},
): Promise<VideoInfo> {
  ensureKnownHost(start);

  const run = deps.run ?? defaultRun;
  const createTempDir = deps.createTempDir ?? defaultCreateTempDir;
  const readFile = deps.readFile ?? fsReadFile;
  const readDir = deps.readDir ?? readdir;
  const removeDir = deps.removeDir ?? defaultRemoveDir;

  const metadata = await readMetadata(start, options, run);
  const subtitleText = await readSubtitleText(start, metadata, options, {
    run,
    createTempDir,
    readFile,
    readDir,
    removeDir,
  });

  return {
    title: cleanString(metadata.title),
    description: cleanString(metadata.description),
    subtitleText,
    thumbnail: selectThumbnail(metadata),
    durationSeconds: parseDuration(metadata.duration),
  };
}

export async function downloadAudio(
  start: URL,
  options: MediaOptions = {},
  deps: MediaDeps = {},
): Promise<AudioInput> {
  ensureKnownHost(start);

  const run = deps.run ?? defaultRun;
  const createTempDir = deps.createTempDir ?? defaultCreateTempDir;
  const readFile = deps.readFile ?? fsReadFile;
  const removeDir = deps.removeDir ?? defaultRemoveDir;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const metadata = await readMetadata(start, options, run);
  const advertisedDuration = parseDuration(metadata.duration);
  if (advertisedDuration !== null && advertisedDuration > MAX_AUDIO_SECONDS) {
    throw new RecipeMediaError(TOO_LONG_MESSAGE, 422, "too-long");
  }

  const dir = await createTempDir();
  try {
    const args = [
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
      "--socket-timeout",
      "15",
    ];
    if (options.cookiesFile) args.push("--cookies", options.cookiesFile);
    args.push("--paths", dir, "--output", "audio.%(ext)s", start.toString());

    await runMedia(run, "yt-dlp", args, timeoutMs);

    const audioPath = path.join(dir, "audio.mp3");
    let bytes: Buffer;
    try {
      bytes = await readFile(audioPath);
    } catch {
      throw new RecipeMediaError(PLATFORM_ERROR_MESSAGE, 422, "platform");
    }

    const probe = await runMedia(
      run,
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        audioPath,
      ],
      timeoutMs,
    );
    const duration = Number(probe.stdout.trim());
    if (!Number.isFinite(duration)) {
      throw new RecipeMediaError(PLATFORM_ERROR_MESSAGE, 422, "platform");
    }
    if (duration > MAX_AUDIO_SECONDS) {
      throw new RecipeMediaError(TOO_LONG_MESSAGE, 422, "too-long");
    }
    if (bytes.byteLength > MAX_AUDIO_BYTES) {
      throw new RecipeMediaError(TOO_LARGE_MESSAGE, 422, "too-large");
    }

    return { bytes, filename: "audio.mp3", mimeType: "audio/mpeg" };
  } finally {
    try {
      await removeDir(dir);
    } catch {
      // Best-effort cleanup.
    }
  }
}
