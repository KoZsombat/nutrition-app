import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  registerPlugin: vi.fn(),
  clearSnapshot: vi.fn(),
  setSnapshot: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  registerPlugin: mocks.registerPlugin,
  Capacitor: { getPlatform: () => "android" },
}));

import { clearNativeWidgetSnapshot, isNativeApp } from "../nativeWidgets";

describe("clearNativeWidgetSnapshot", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("is a no-op in the browser/PWA", async () => {
    vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => false } });
    await clearNativeWidgetSnapshot();
    expect(mocks.registerPlugin).not.toHaveBeenCalled();
    expect(mocks.clearSnapshot).not.toHaveBeenCalled();
  });

  it("never awaits Capacitor's thenable plugin proxy", async () => {
    vi.resetModules();
    const thenSpy = vi.fn();
    mocks.registerPlugin.mockReturnValue({
      then: thenSpy,
      setSnapshot: vi.fn().mockResolvedValue(undefined),
      setTheme: vi.fn().mockResolvedValue(undefined),
      pinWidget: vi.fn().mockResolvedValue({ supported: true, requested: true }),
      clearSnapshot: vi.fn().mockResolvedValue(undefined),
    });
    vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => true } });
    const fresh = await import("../nativeWidgets");
    await fresh.pushNativeWidgetSnapshot({} as never);
    await fresh.clearNativeWidgetSnapshot();
    expect(thenSpy).not.toHaveBeenCalled();
  });

  it("detects the native shell synchronously", () => {
    vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => true } });
    expect(isNativeApp()).toBe(true);
    vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => false } });
    expect(isNativeApp()).toBe(false);
    vi.stubGlobal("window", {});
    expect(isNativeApp()).toBe(false);
  });

  it("calls the native plugin clearSnapshot method", async () => {
    mocks.clearSnapshot.mockResolvedValue(undefined);
    mocks.registerPlugin.mockReturnValue({
      setSnapshot: mocks.setSnapshot,
      pinWidget: vi.fn(),
      clearSnapshot: mocks.clearSnapshot,
    });
    vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => true } });

    await clearNativeWidgetSnapshot();
    expect(mocks.registerPlugin).toHaveBeenCalledWith("NativeWidgets");
    expect(mocks.clearSnapshot).toHaveBeenCalledOnce();
  });
});
