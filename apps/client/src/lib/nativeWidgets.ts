import type * as CapacitorCore from "@capacitor/core";
import type { WidgetKey } from "./progress";
import type { WidgetSnapshot } from "./widgetSnapshot";

declare global {
  interface Window {
    Capacitor?: { isNativePlatform?: () => boolean };
  }
}

export type NativePlatform = "android" | "ios" | "web";

type NativeWidgetsPlugin = {
  setSnapshot(options: { snapshot: string }): Promise<void>;
  pinWidget(options: { type: WidgetKey }): Promise<{ supported?: boolean; requested?: boolean }>;
  clearSnapshot(): Promise<void>;
};

let pluginPromise: Promise<NativeWidgetsPlugin> | null = null;
let capacitorPromise: Promise<typeof CapacitorCore> | null = null;

// Dynamic import is deliberate: @capacitor/core only exists in the native shell;
// the browser/PWA bundle must not download or execute it.
function loadCapacitor() {
  if (!capacitorPromise) capacitorPromise = import("@capacitor/core");
  return capacitorPromise;
}

async function getNativeWidgets(): Promise<NativeWidgetsPlugin> {
  if (!pluginPromise) {
    pluginPromise = loadCapacitor().then(({ registerPlugin }) =>
      registerPlugin<NativeWidgetsPlugin>("NativeWidgets"),
    );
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

// Pushes the current Today snapshot to the native OS widgets (Android
// AppWidgetProvider / iOS WidgetKit extension). No-op in the browser / PWA.
export async function pushNativeWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  if (typeof window === "undefined" || !window.Capacitor?.isNativePlatform?.()) return;
  try {
    const plugin = await getNativeWidgets();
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
    const plugin = await getNativeWidgets();
    await plugin.clearSnapshot();
  } catch {
    // Native bridge unavailable; nothing else to clear
  }
}

// Asks the Android launcher to pin a widget to the Home Screen. iOS has no
// programmatic pin API, so callers show gallery instructions instead.
export async function pinNativeWidget(
  widget: WidgetKey,
): Promise<{ platform: NativePlatform; supported: boolean; requested: boolean }> {
  const platform = await nativeWidgetPlatform();
  if (platform !== "android") return { platform, supported: false, requested: false };
  try {
    const plugin = await getNativeWidgets();
    const result = await plugin.pinWidget({ type: widget });
    return {
      platform,
      supported: Boolean(result?.supported),
      requested: Boolean(result?.requested),
    };
  } catch {
    return { platform, supported: false, requested: false };
  }
}
