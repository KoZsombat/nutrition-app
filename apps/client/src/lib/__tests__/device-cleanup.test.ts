import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cacheDelete: vi.fn(),
  cacheClear: vi.fn(),
  outboxDelete: vi.fn(),
  outboxClear: vi.fn(),
  clearUserPreferences: vi.fn(),
  clearAllDevicePreferences: vi.fn(),
  clearNativeWidgetSnapshot: vi.fn(),
}));

vi.mock("../db", () => ({
  db: {
    cache: {
      where: () => ({ equals: () => ({ delete: mocks.cacheDelete }) }),
      clear: mocks.cacheClear,
    },
    outbox: {
      where: () => ({ equals: () => ({ delete: mocks.outboxDelete }) }),
      clear: mocks.outboxClear,
    },
  },
}));
vi.mock("../progress", () => ({
  clearUserPreferences: mocks.clearUserPreferences,
  clearAllDevicePreferences: mocks.clearAllDevicePreferences,
}));
vi.mock("../nativeWidgets", () => ({
  clearNativeWidgetSnapshot: mocks.clearNativeWidgetSnapshot,
}));

import { clearAllLocalData, clearUserLocalData } from "../device-cleanup";
import { OUTBOX_EVENT } from "../app-events";

describe("device cleanup", () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset();
    for (const mock of [mocks.cacheDelete, mocks.cacheClear, mocks.outboxDelete, mocks.outboxClear, mocks.clearNativeWidgetSnapshot]) {
      mock.mockResolvedValue(undefined);
    }
    vi.stubGlobal("window", new EventTarget());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears one user's cache, outbox, preferences and widget snapshot", async () => {
    await clearUserLocalData("u1");
    expect(mocks.cacheDelete).toHaveBeenCalledOnce();
    expect(mocks.outboxDelete).toHaveBeenCalledOnce();
    expect(mocks.cacheClear).not.toHaveBeenCalled();
    expect(mocks.outboxClear).not.toHaveBeenCalled();
    expect(mocks.clearUserPreferences).toHaveBeenCalledWith("u1");
    expect(mocks.clearAllDevicePreferences).not.toHaveBeenCalled();
    expect(mocks.clearNativeWidgetSnapshot).toHaveBeenCalledOnce();
  });

  it("notifies listeners after clearing the outbox", async () => {
    const events = new EventTarget();
    const listener = vi.fn();
    events.addEventListener(OUTBOX_EVENT, listener);
    vi.stubGlobal("window", events);

    await clearUserLocalData("u1");
    expect(listener).toHaveBeenCalledOnce();
  });

  it("clears every local copy and preference after session expiry", async () => {
    const listener = vi.fn();
    window.addEventListener(OUTBOX_EVENT, listener);
    await clearAllLocalData();
    expect(listener).toHaveBeenCalledOnce();
    expect(mocks.cacheClear).toHaveBeenCalledOnce();
    expect(mocks.outboxClear).toHaveBeenCalledOnce();
    expect(mocks.cacheDelete).not.toHaveBeenCalled();
    expect(mocks.clearAllDevicePreferences).toHaveBeenCalledOnce();
    expect(mocks.clearNativeWidgetSnapshot).toHaveBeenCalledOnce();
  });
});
