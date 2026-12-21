import type { WidgetSnapshot } from "./widgetSnapshot";

declare global {
  interface Window {
    Capacitor?: { isNativePlatform?: () => boolean };
  }
}

type NativeWidgetsPlugin = {
  setSnapshot(options: { snapshot: string }): Promise<void>;
};

let pluginPromise: Promise<NativeWidgetsPlugin> | null = null;

async function getNativeWidgets(): Promise<NativeWidgetsPlugin> {
  if (!pluginPromise) {
    // Load Capacitor only inside the native shell; the PWA never downloads it
    pluginPromise = import("@capacitor/core").then(({ registerPlugin }) =>
      registerPlugin<NativeWidgetsPlugin>("NativeWidgets"),
    );
  }
  return pluginPromise;
}

// Pushes the current Today snapshot to the native OS widgets (Android WidgetKit
// provider). No-op in the browser / installed PWA.
export async function pushNativeWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  if (typeof window === "undefined" || !window.Capacitor?.isNativePlatform?.()) return;
  try {
    const plugin = await getNativeWidgets();
    await plugin.setSnapshot({ snapshot: JSON.stringify(snapshot) });
  } catch {
    // Native bridge unavailable; the in-app Widgets board still works
  }
}
