import type * as CapacitorCore from "@capacitor/core";
import type { WidgetKey } from "./progress";
import type { Theme } from "./theme";
import type { WidgetSnapshot } from "./widgetSnapshot";

declare global {
  interface Window {
    Capacitor?: { isNativePlatform?: () => boolean };
  }
}

export type NativePlatform = "android" | "ios" | "web";

type PinWidgetResponse = {
  supported?: boolean;
  requested?: boolean;
  alreadyAdded?: boolean;
  showGuide?: boolean;
  error?: string;
};

type NativeWidgetsPlugin = {
  setSnapshot(options: { snapshot: string }): Promise<void>;
  setTheme(options: { theme: Theme }): Promise<void>;
  pinWidget(options: { type: WidgetKey }): Promise<PinWidgetResponse>;
  clearSnapshot(): Promise<void>;
};

type NativeWidgetsHandle = { plugin: NativeWidgetsPlugin };

// Capacitor's plugin proxy is thenable (any property access returns a method
// wrapper), so it must never be resolved out of a Promise directly: returning
// or awaiting the bare proxy calls `proxy.then()` and fails natively.
let pluginPromise: Promise<NativeWidgetsHandle> | null = null;
let capacitorPromise: Promise<typeof CapacitorCore> | null = null;

// Dynamic import is deliberate: @capacitor/core only exists in the native shell;
// the browser/PWA bundle must not download or execute it.
function loadCapacitor() {
  if (!capacitorPromise) capacitorPromise = import("@capacitor/core");
  return capacitorPromise;
}

async function getNativeWidgets(): Promise<NativeWidgetsHandle> {
  if (!pluginPromise) {
    pluginPromise = loadCapacitor().then(({ registerPlugin }) => ({
      plugin: registerPlugin<NativeWidgetsPlugin>("NativeWidgets"),
    }));
  }
  return pluginPromise;
}

function nativeShellMarker(): NativePlatform | null {
  if (typeof window === "undefined") return null;
  try {
    const marker = sessionStorage.getItem("pip:native-shell");
    return marker === "android" || marker === "ios" ? marker : null;
  } catch {
    return null;
  }
}

// Synchronous check for UI chrome (hidden tabs/routes) before the async bridge loads.
export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.Capacitor?.isNativePlatform?.() || nativeShellMarker());
}

// Which native shell hosts the app right now ("web" for browser and installed PWA).
export async function nativeWidgetPlatform(): Promise<NativePlatform> {
  if (typeof window === "undefined") return "web";
  if (window.Capacitor?.isNativePlatform?.()) {
    const { Capacitor } = await loadCapacitor();
    const platform = Capacitor.getPlatform();
    if (platform === "android" || platform === "ios") return platform;
  }
  return nativeShellMarker() ?? "web";
}

// Tells the Android widgets which app theme is active even before any data is
// synced (logged-out/offline state), so empty tiles match the app.
export async function setNativeWidgetTheme(theme: Theme): Promise<void> {
  if (typeof window === "undefined" || !window.Capacitor?.isNativePlatform?.()) return;
  try {
    const { plugin } = await getNativeWidgets();
    await plugin.setTheme({ theme });
  } catch {
    // Native bridge unavailable; in-app previews still follow the theme
  }
}

// Pushes the current Today snapshot to the native OS widgets (Android
// AppWidgetProvider / iOS WidgetKit extension). No-op in the browser / PWA.
export async function pushNativeWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  if (typeof window === "undefined" || !window.Capacitor?.isNativePlatform?.()) return;
  try {
    const { plugin } = await getNativeWidgets();
    await plugin.setSnapshot({ snapshot: JSON.stringify(snapshot) });
  } catch {
    // Native bridge unavailable; the in-app Widgets board still works
  }
}

// Removes the stored snapshot and redraws empty native widgets. No-op in the
// browser / PWA.
export async function clearNativeWidgetSnapshot(): Promise<void> {
  if (typeof window === "undefined" || !window.Capacitor?.isNativePlatform?.()) return;
  try {
    const { plugin } = await getNativeWidgets();
    await plugin.clearSnapshot();
  } catch {
    // Native bridge unavailable; nothing else to clear
  }
}

// Asks the Android launcher to pin a widget to the Home Screen. iOS has no
// programmatic pin API, so callers show gallery instructions instead.
export type PinNativeWidgetResult = {
  platform: NativePlatform;
  supported: boolean;
  requested: boolean;
  alreadyAdded: boolean;
  showGuide: boolean;
  error?: string;
};

export async function pinNativeWidget(widget: WidgetKey): Promise<PinNativeWidgetResult> {
  const platform = await nativeWidgetPlatform();
  if (platform !== "android") {
    return { platform, supported: false, requested: false, alreadyAdded: false, showGuide: false };
  }
  try {
    const { plugin } = await getNativeWidgets();
    const result = await plugin.pinWidget({ type: widget });
    return {
      platform,
      supported: Boolean(result?.supported),
      requested: Boolean(result?.requested),
      alreadyAdded: Boolean(result?.alreadyAdded),
      showGuide: Boolean(result?.showGuide),
    };
  } catch (e) {
    return {
      platform,
      supported: false,
      requested: false,
      alreadyAdded: false,
      showGuide: false,
      error: e instanceof Error && e.message ? e.message : "Couldn't open the widget prompt",
    };
  }
}
