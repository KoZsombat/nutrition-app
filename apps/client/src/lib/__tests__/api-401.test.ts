import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  clearCachedSession: vi.fn(),
  clearAllLocalData: vi.fn(),
}));

vi.mock("../auth", () => ({
  API_URL: "http://api.test",
  signOut: mocks.signOut,
}));
vi.mock("../session-cache", () => ({
  clearCachedSession: mocks.clearCachedSession,
  readCachedSession: vi.fn(),
  writeCachedSession: vi.fn(),
}));
vi.mock("../device-cleanup", () => ({
  clearAllLocalData: mocks.clearAllLocalData,
}));

import { ApiError, load } from "../api";

describe("401 session expiry", () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset();
    mocks.signOut.mockResolvedValue(undefined);
    mocks.clearAllLocalData.mockResolvedValue(undefined);
    vi.stubGlobal("window", { location: { href: "http://localhost/home" } });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears the cached session, local data and widget snapshot", async () => {
    await expect(load("u1")).rejects.toBeInstanceOf(ApiError);
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(mocks.clearCachedSession).toHaveBeenCalledOnce();
    expect(mocks.clearAllLocalData).toHaveBeenCalledOnce();
    expect((window as unknown as { location: { href: string } }).location.href).toBe(
      "/sign-in",
    );
  });
});
