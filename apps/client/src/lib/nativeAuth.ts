import { pollMobileAuth } from "./api";
import { API_URL } from "./auth";
import { nativeWidgetPlatform } from "./nativeWidgets";

const PENDING_KEY = "pip:mobile-auth-request";
const SIGN_IN_TIMEOUT_MS = 10 * 60 * 1000;
const POLL_INTERVAL_MS = 1200;

type PendingRequest = { id: string; startedAt: number };

type NativeAuthPlugin = {
  openExternal(options: { url: string }): Promise<void>;
};

type NativeAuthHandle = { plugin: NativeAuthPlugin };

let nativeAuthPluginPromise: Promise<NativeAuthHandle> | null = null;

function getNativeAuth(): Promise<NativeAuthHandle> {
  if (!nativeAuthPluginPromise) {
    // Platform-specific module: @capacitor/core only exists in the native shell;
    // the browser/PWA bundle must not download or execute it.
    nativeAuthPluginPromise = import("@capacitor/core").then(({ registerPlugin }) => ({
      plugin: registerPlugin<NativeAuthPlugin>("NativeAuth"),
    }));
  }
  return nativeAuthPluginPromise;
}

async function openExternal(url: string): Promise<boolean> {
  try {
    const { plugin } = await getNativeAuth();
    await plugin.openExternal({ url });
    return true;
  } catch {
    return false;
  }
}

function makeRequestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function savePending(id: string): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify({ id, startedAt: Date.now() }));
  } catch {
    // Storage unavailable; polling still works in this app session
  }
}

function readPending(): PendingRequest | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("id" in parsed) ||
      !("startedAt" in parsed) ||
      typeof parsed.id !== "string" ||
      typeof parsed.startedAt !== "number"
    ) {
      return null;
    }
    return { id: parsed.id, startedAt: parsed.startedAt };
  } catch {
    return null;
  }
}

function clearPending(): void {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // Storage unavailable
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForSignIn(id: string, startedAt: number): Promise<boolean> {
  const deadline = startedAt + SIGN_IN_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const done = await pollMobileAuth(id);
    if (done) return true;
    await sleep(POLL_INTERVAL_MS);
  }
  return false;
}

async function finishSignIn(): Promise<void> {
  clearPending();
  window.location.replace("/");
}

// On app boot, resume polling if the browser login is still in progress or
// finished while the app was closed.
export async function initNativeAuth(): Promise<void> {
  if (typeof window === "undefined") return;
  const platform = await nativeWidgetPlatform();
  if (platform !== "android" && platform !== "ios") return;
  const pending = readPending();
  if (!pending) return;
  if (Date.now() - pending.startedAt > SIGN_IN_TIMEOUT_MS) {
    clearPending();
    return;
  }
  try {
    if (await waitForSignIn(pending.id, pending.startedAt)) await finishSignIn();
  } catch {
    clearPending();
  }
}

// Opens the browser OAuth start page through the native bridge so both shells
// hand off to the system browser, then polls until the browser writes the
// session into this WebView.
export async function nativeGoogleSignIn(): Promise<void> {
  const platform = await nativeWidgetPlatform();
  if (platform !== "android" && platform !== "ios") {
    throw new Error("Native Google sign-in is only available in the Android and iOS apps.");
  }
  const id = makeRequestId();
  const startedAt = Date.now();
  savePending(id);

  const startUrl = `${API_URL}/api/mobile-auth/start?request=${encodeURIComponent(id)}`;
  const opened = await openExternal(startUrl);
  if (!opened) {
    // Fallback for shells without the NativeAuth bridge: Capacitor treats
    // external origins as system-browser links and keeps this page alive.
    window.location.href = startUrl.replace(/^https:/, "http:");
  }

  const done = await waitForSignIn(id, startedAt);
  if (!done) {
    clearPending();
    throw new Error("Google sign-in timed out. Try again.");
  }
  await finishSignIn();
}
