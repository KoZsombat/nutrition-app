import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  registerPlugin: vi.fn(),
  getInfo: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  registerPlugin: mocks.registerPlugin,
  Capacitor: { getPlatform: () => "android" },
}));

const release = (tag: string) => ({
  ok: true,
  json: async () => ({
    tag_name: tag,
    html_url: `https://github.com/KoZsombat/nutrition-app/releases/tag/${tag}`,
  }),
});

describe("checkForAppUpdate", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.registerPlugin.mockReturnValue({ getInfo: mocks.getInfo });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stays silent in the browser/PWA", async () => {
    vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => false } });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { checkForAppUpdate } = await import("../updates");
    await expect(checkForAppUpdate()).resolves.toBeNull();
    expect(mocks.registerPlugin).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports when the installed native version is behind the latest release", async () => {
    vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => true } });
    mocks.getInfo.mockResolvedValue({ version: "1.0", build: "1", platform: "android" });
    const fetchMock = vi.fn().mockResolvedValue(release("v2"));
    vi.stubGlobal("fetch", fetchMock);
    const { checkForAppUpdate } = await import("../updates");
    await expect(checkForAppUpdate()).resolves.toMatchObject({
      currentVersion: "1.0",
      latestTag: "v2",
    });
    expect(mocks.registerPlugin).toHaveBeenCalledWith("NativeAppInfo");
  });

  it("stays silent when up to date and retries after a network failure", async () => {
    vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => true } });
    mocks.getInfo.mockResolvedValue({ version: "1.1", build: "2", platform: "ios" });
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(release("v1"));
    vi.stubGlobal("fetch", fetchMock);
    const { checkForAppUpdate } = await import("../updates");
    await expect(checkForAppUpdate()).resolves.toBeNull();
    await expect(checkForAppUpdate()).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
