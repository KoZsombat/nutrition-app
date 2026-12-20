import { exchangeMobileAuthCode } from "./api";
import { API_URL, signIn } from "./auth";
import { nativeWidgetPlatform } from "./nativeWidgets";

type NativeAuthPlugin = {
  addListener(
    eventName: "authCallback",
    listener: (event: { url: string }) => void,
  ): Promise<{ remove(): Promise<void> }>;
};

let listenerPromise: Promise<void> | null = null;
let pending: { resolve: (code: string) => void; reject: (error: Error) => void } | null = null;

async function ensureListener(): Promise<void> {
  if (!listenerPromise) {
    listenerPromise = import("@capacitor/core")
      .then(async ({ registerPlugin }) => {
        const plugin = registerPlugin<NativeAuthPlugin>("NativeAuth");
        await plugin.addListener("authCallback", (event) => {
          void handleCallback(event.url);
        });
      })
      .catch((error: unknown) => {
        listenerPromise = null;
        throw error;
      });
  }
  return listenerPromise;
}

const NATIVE_APP_ENTRY = "/api/native-app";

async function completeSignIn(code: string): Promise<void> {
  await exchangeMobileAuthCode(code);
  window.location.replace(NATIVE_APP_ENTRY);
}

async function handleCallback(rawUrl: string): Promise<void> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return;
  }

  const error = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const waiting = pending;
  pending = null;

  if (error || !code) {
    waiting?.reject(
      new Error(
        error === "not_authenticated"
          ? "Google sign-in did not finish in the browser."
          : "Google sign-in was cancelled.",
      ),
    );
    return;
  }

  if (waiting) {
    waiting.resolve(code);
    return;
  }

  // Cold start: Android restarted the app from the callback deep link, so
  // there is no sign-in call waiting in this JS context.
  try {
    await completeSignIn(code);
  } catch {
    window.location.replace("/sign-in");
  }
}

// Registers the native deep-link listener on app boot so cold-start callbacks
// are not missed. No-op in the browser and installed PWA.
export async function initNativeAuth(): Promise<void> {
  if (typeof window === "undefined") return;
  if ((await nativeWidgetPlatform()) !== "android") return;
  await ensureListener();
}

// Starts Google OAuth in the system browser and waits for the custom-scheme
// callback, then transfers the browser session into the app WebView.
export async function nativeGoogleSignIn(): Promise<void> {
  if ((await nativeWidgetPlatform()) !== "android") {
    throw new Error("Native Google sign-in is only available in the Android app.");
  }
  await ensureListener();

  const codePromise = new Promise<string>((resolve, reject) => {
    pending = { resolve, reject };
  });
  const callbackURL = `${API_URL}/api/mobile-auth/finish`;
  let result;
  try {
    result = await signIn.social({
      provider: "google",
      callbackURL,
      disableRedirect: true,
    });
  } catch (error) {
    pending = null;
    throw error;
  }
  if (result.error) {
    pending = null;
    throw new Error(result.error.message ?? "Could not start Google sign-in.");
  }
  const url = result.data?.url;
  if (!url) {
    pending = null;
    throw new Error("Could not start Google sign-in.");
  }

  // Capacitor opens external origins in the system browser and leaves this
  // page loaded behind it.
  window.location.href = url;
  const code = await codePromise;
  await completeSignIn(code);
}
