import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  clearCachedSession: vi.fn(),
  clearUserCache: vi.fn(),
  ensureSynced: vi.fn(),
  pendingCount: vi.fn(),
}));

vi.mock("../auth", () => ({ signOut: mocks.signOut }));
vi.mock("../session-cache", () => ({ clearCachedSession: mocks.clearCachedSession }));
vi.mock("../offline", () => ({
  clearUserCache: mocks.clearUserCache,
  ensureSynced: mocks.ensureSynced,
  pendingCount: mocks.pendingCount,
}));

import { beginLogout, finishLogout } from "../logout";

describe("logout flow", () => {
  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset();
    mocks.signOut.mockResolvedValue(undefined);
    mocks.clearUserCache.mockResolvedValue(undefined);
  });

  it("syncs and logs out when nothing is left pending", async () => {
    mocks.ensureSynced.mockResolvedValue({ ok: true, remaining: 0, error: null });
    mocks.pendingCount.mockResolvedValue(0);

    await expect(beginLogout("u1", true)).resolves.toEqual({ done: true });
    expect(mocks.ensureSynced).toHaveBeenCalledWith("u1");
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(mocks.clearUserCache).toHaveBeenCalledWith("u1");
  });

  it("asks for confirmation instead of clearing pending changes", async () => {
    mocks.ensureSynced.mockResolvedValue({ ok: false, remaining: 2, error: "server down" });
    mocks.pendingCount.mockResolvedValue(2);

    await expect(beginLogout("u1", true)).resolves.toEqual({ done: false, pending: 2 });
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.clearUserCache).not.toHaveBeenCalled();
  });

  it("logs out locally when offline sign-out fails", async () => {
    mocks.signOut.mockRejectedValue(new Error("offline"));

    await finishLogout("u1");
    expect(mocks.clearCachedSession).toHaveBeenCalledOnce();
    expect(mocks.clearUserCache).toHaveBeenCalledWith("u1");
  });

  it("clears local data after a successful server sign-out", async () => {
    await finishLogout("u1");
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(mocks.clearCachedSession).not.toHaveBeenCalled();
    expect(mocks.clearUserCache).toHaveBeenCalledWith("u1");
  });
});
