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

import { deleteAllData, saveDay } from "../api";

const fetchMock = vi.fn();

describe("save-day and delete-all requests", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", { location: { href: "http://localhost/home" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts to the atomic save-day endpoint", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ id: 1, date: "2026-12-20T12:00:00Z" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );

    await saveDay("u1");
    const url = fetchMock.mock.calls[0]?.[0];
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/history/u1/save-day");
    expect(init).toMatchObject({ method: "POST", credentials: "include" });
  });

  it("deletes all data with one request", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await deleteAllData("u1");
    const url = fetchMock.mock.calls[0]?.[0];
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/user/u1/data");
    expect(init).toMatchObject({ method: "DELETE", credentials: "include" });
  });
});
