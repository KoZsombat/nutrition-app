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

import {
  createRecipe,
  deleteAllData,
  getRecipeView,
  listPublicRecipes,
  saveDay,
  updateRecipe,
} from "../api";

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

describe("recipe visibility requests", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", { location: { href: "http://localhost/recipes" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists public recipes from the discovery endpoint without a user id", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    await listPublicRecipes();
    const url = fetchMock.mock.calls[0]?.[0];
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/recipes/public");
    expect(init).toMatchObject({ method: "GET", credentials: "include" });
  });

  it("fetches one visible recipe view by id without a user id", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ id: 7, isOwner: false, isPublic: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    await getRecipeView(7);
    const url = fetchMock.mock.calls[0]?.[0];
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/recipes/7");
    expect(init).toMatchObject({ method: "GET", credentials: "include" });
  });

  it("sends isPublic when creating a recipe", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ id: 1, isPublic: true }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );

    await createRecipe("u1", { title: "Soup", isPublic: true } as Parameters<typeof createRecipe>[1]);
    const url = fetchMock.mock.calls[0]?.[0];
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/recipe/u1");
    expect(JSON.parse(init.body as string)).toMatchObject({ title: "Soup", isPublic: true });
  });

  it("sends isPublic when updating a recipe", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ id: 3, isPublic: false }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    await updateRecipe("u1", 3, { isPublic: false });
    const url = fetchMock.mock.calls[0]?.[0];
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(url).toBe("http://api.test/api/recipe/u1/3");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual({ isPublic: false });
  });
});
