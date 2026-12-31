import { isNativeApp } from "./nativeWidgets";

export const RELEASES_API_URL =
  "https://api.github.com/repos/KoZsombat/nutrition-app/releases/latest";
export const RELEASES_PAGE_URL =
  "https://github.com/KoZsombat/nutrition-app/releases/latest";

const FETCH_TIMEOUT_MS = 8000;

type NativeAppInfoPlugin = {
  getInfo(): Promise<{ version?: unknown; build?: unknown; platform?: unknown }>;
};

type NativeAppInfoHandle = { plugin: NativeAppInfoPlugin };
type ReleasePayload = {
  tag_name?: unknown;
  html_url?: unknown;
  draft?: unknown;
  prerelease?: unknown;
};

export type UpdateInfo = {
  currentVersion: string;
  latestVersion: string;
  latestTag: string;
  releaseUrl: string;
};

let pluginPromise: Promise<NativeAppInfoHandle> | null = null;
let pendingUpdateCheck: Promise<UpdateInfo | null> | null = null;

function getNativeAppInfo(): Promise<NativeAppInfoHandle> {
  if (!pluginPromise) {
    // Platform-specific module: @capacitor/core only exists in the native shell;
    // the browser/PWA bundle must not download or execute it.
    pluginPromise = import("@capacitor/core").then(({ registerPlugin }) => ({
      plugin: registerPlugin<NativeAppInfoPlugin>("NativeAppInfo"),
    }));
  }
  return pluginPromise;
}

export function parseVersion(raw: string): number[] | null {
  const match = /^[vV]?(\d+(?:\.\d+)*)(?:[-+].*)?$/.exec(raw.trim());
  if (!match) return null;
  const parts = match[1].split(".").map(Number);
  return parts.some((part) => !Number.isSafeInteger(part)) ? null : parts;
}

// Positive when `a` is newer than `b`, negative when older, 0 when equal.
export function compareVersions(a: string, b: string): number | null {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return null;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index++) {
    const l = left[index] ?? 0;
    const r = right[index] ?? 0;
    if (l !== r) return l < r ? -1 : 1;
  }
  return 0;
}

export function updateFromRelease(
  currentVersion: string,
  release: ReleasePayload | null,
): UpdateInfo | null {
  if (!release || typeof release !== "object") return null;
  if (release.draft === true || release.prerelease === true) return null;
  const latestTag = typeof release.tag_name === "string" ? release.tag_name.trim() : "";
  if (!latestTag) return null;
  const comparison = compareVersions(latestTag, currentVersion);
  if (comparison === null || comparison <= 0) return null;
  const releaseUrl =
    typeof release.html_url === "string" &&
    release.html_url.startsWith("https://github.com/KoZsombat/nutrition-app/")
      ? release.html_url
      : RELEASES_PAGE_URL;
  return {
    currentVersion,
    latestVersion: latestTag.replace(/^[vV]/, ""),
    latestTag,
    releaseUrl,
  };
}

async function fetchLatestRelease(): Promise<ReleasePayload | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(RELEASES_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as ReleasePayload;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Only runs in the bundled Android/iOS apps; the browser/PWA returns null.
// Concurrent calls share one request; failures are not cached so a later
// reconnect can show the banner.
export function checkForAppUpdate(): Promise<UpdateInfo | null> {
  if (!isNativeApp()) return Promise.resolve(null);
  if (!pendingUpdateCheck) {
    pendingUpdateCheck = (async () => {
      try {
        const { plugin } = await getNativeAppInfo();
        const info = await plugin.getInfo();
        const currentVersion = typeof info?.version === "string" ? info.version.trim() : "";
        if (!currentVersion) return null;
        const release = await fetchLatestRelease();
        return updateFromRelease(currentVersion, release);
      } catch {
        return null;
      }
    })().finally(() => {
      pendingUpdateCheck = null;
    });
  }
  return pendingUpdateCheck;
}
