import { pollMobileAuth } from "./api";
import { API_URL } from "./auth";
import { nativeWidgetPlatform } from "./nativeWidgets";

const PENDING_KEY = "pip:mobile-auth-request";
const SIGN_IN_TIMEOUT_MS = 10 * 60 * 1000;
const POLL_INTERVAL_MS = 1200;

type PendingRequest = { id: string; startedAt: number };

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
  if ((await nativeWidgetPlatform()) !== "android") return;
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

// Opens the browser OAuth start page via an http:// URL so Capacitor launches
// the system browser instead of loading it in the app WebView, then polls
// until the browser writes the session into this WebView.
export async function nativeGoogleSignIn(): Promise<void> {
  if ((await nativeWidgetPlatform()) !== "android") {
    throw new Error("Native Google sign-in is only available in the Android app.");
  }
  const id = makeRequestId();
  const startedAt = Date.now();
  savePending(id);

  const startUrl = `${API_URL.replace(/^https:/, "http:")}/api/mobile-auth/start?request=${encodeURIComponent(id)}`;
  // Capacitor opens external origins in the system browser and leaves this
  // page loaded behind it, so polling below stays alive.
  window.location.href = startUrl;

  const done = await waitForSignIn(id, startedAt);
  if (!done) {
    clearPending();
    throw new Error("Google sign-in timed out. Try again.");
  }
  await finishSignIn();
}
