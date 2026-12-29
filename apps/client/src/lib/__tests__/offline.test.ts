import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fakeDb } = vi.hoisted(() => {
  type Row = { key?: string; userId: string; id?: number; [field: string]: unknown };

  class Collection {
    private rows: Map<string | number, Row>;
    private predicate: (row: Row) => boolean;

    constructor(rows: Map<string | number, Row>, predicate: (row: Row) => boolean) {
      this.rows = rows;
      this.predicate = predicate;
    }

    sortBy(field: string) {
      return Promise.resolve(
        [...this.rows.values()]
          .filter(this.predicate)
          .sort((a, b) => Number(a[field]) - Number(b[field])),
      );
    }

    count() {
      return Promise.resolve([...this.rows.values()].filter(this.predicate).length);
    }

    filter(fn: (row: Row) => boolean) {
      return new Collection(this.rows, (row) => this.predicate(row) && fn(row));
    }

    toArray() {
      return Promise.resolve([...this.rows.values()].filter(this.predicate));
    }

    delete() {
      let deleted = 0;
      for (const [id, row] of this.rows) {
        if (!this.predicate(row)) continue;
        this.rows.delete(id);
        deleted += 1;
      }
      return Promise.resolve(deleted);
    }
  }

  const cacheRows = new Map<string | number, Row>();
  const outboxRows = new Map<string | number, Row>();
  let nextId = 1;

  const cache = {
    get: (key: string) => Promise.resolve(cacheRows.get(key)),
    put: (doc: Row) => {
      cacheRows.set(String(doc.key), doc);
      return Promise.resolve();
    },
    delete: (key: string) => {
      cacheRows.delete(key);
      return Promise.resolve();
    },
    where: (field: string) => ({
      equals: (value: unknown) =>
        new Collection(cacheRows, (row) => row[field] === value),
    }),
  };

  const outbox = {
    where: (field: string) => ({
      equals: (value: unknown) =>
        new Collection(outboxRows, (row) => row[field] === value),
    }),
    add: (op: Row) => {
      const id = nextId;
      nextId += 1;
      outboxRows.set(id, { ...op, id });
      return Promise.resolve(id);
    },
    bulkDelete: (ids: number[]) => {
      for (const id of ids) outboxRows.delete(id);
      return Promise.resolve();
    },
    update: (id: number, changes: Row) => {
      const row = outboxRows.get(id);
      if (row) outboxRows.set(id, { ...row, ...changes });
      return Promise.resolve(1);
    },
    delete: (id: number) => {
      outboxRows.delete(id);
      return Promise.resolve();
    },
  };

  return {
    fakeDb: {
      cache,
      outbox,
      transaction: async <T>(_mode: string, _table: unknown, fn: () => Promise<T>) => fn(),
      reset() {
        cacheRows.clear();
        outboxRows.clear();
        nextId = 1;
      },
    },
  };
});

const apiMocks = vi.hoisted(() => ({
  load: vi.fn(),
  addConsumed: vi.fn(),
  removeConsumed: vi.fn(),
  setWater: vi.fn(),
  setCreatine: vi.fn(),
}));

vi.mock("../api", () => {
  class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  }
  return { ApiError, ...apiMocks };
});

vi.mock("../db", () => ({ db: fakeDb }));

import { db } from "../db";
import {
  CACHE_KEYS,
  clearRecipeCaches,
  OFFLINE_STORAGE_ERROR,
  QUEUE_TIMEOUT_MS,
  cacheGet,
  flushOutbox,
  logConsumed,
  pendingCount,
  pendingOps,
  setWaterLocal,
  unlogConsumed,
} from "../offline";
import type { Consumed, Intake, LoadData } from "../types";

type ConsumedRow = { id: number | string; mealId: number };

async function seedLoad(consumed: ConsumedRow[] = []) {
  const load: LoadData = { foods: [], meals: [], consumed: consumed as unknown as Consumed[] };
  await db.cache.put({ key: CACHE_KEYS.load("u1"), userId: "u1", data: load, updatedAt: 1 });
}

async function seedIntake(intake: Intake = { water: { liters: 0 }, creatine: { done: false } }) {
  await db.cache.put({ key: CACHE_KEYS.intake("u1"), userId: "u1", data: intake, updatedAt: 1 });
}

describe("offline outbox", () => {
  beforeEach(() => {
    fakeDb.reset();
    vi.clearAllMocks();
    apiMocks.load.mockReset();
    apiMocks.addConsumed.mockReset();
    apiMocks.removeConsumed.mockReset();
    apiMocks.setWater.mockReset();
    apiMocks.setCreatine.mockReset();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("navigator", { onLine: true });
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("queues a meal add and replays it once, replacing the temp row", async () => {
    await seedLoad();
    apiMocks.addConsumed.mockResolvedValue({ id: 42, mealId: 7 });

    const temp = await logConsumed("u1", 7);
    expect(String(temp.id)).toMatch(/^tmp-/);

    await vi.waitFor(async () => {
      expect(await pendingCount("u1")).toBe(0);
    });
    expect(apiMocks.addConsumed).toHaveBeenCalledTimes(1);
    expect(apiMocks.addConsumed).toHaveBeenCalledWith("u1", 7);
    const cached = await cacheGet<LoadData>(CACHE_KEYS.load("u1"));
    expect(cached?.consumed.map((item) => item.id)).toEqual([42]);
  });

  it("does not resend an attempted add already present on the server", async () => {
    await seedLoad([
      { id: "tmp-1", mealId: 7 },
      { id: 10, mealId: 7 },
    ]);
    await db.outbox.add({
      userId: "u1",
      kind: "addConsumed",
      payload: { mealId: 7, tempId: "tmp-1", attempted: true },
      createdAt: 1,
    });
    apiMocks.load.mockResolvedValue({
      foods: [],
      meals: [],
      consumed: [
        { id: 10, mealId: 7 },
        { id: 11, mealId: 7 },
      ],
    });

    const result = await flushOutbox("u1");
    expect(result).toEqual({ ok: true, remaining: 0, error: null });
    expect(apiMocks.addConsumed).not.toHaveBeenCalled();
    expect(apiMocks.load).toHaveBeenCalledWith("u1");
    const cached = await cacheGet<LoadData>(CACHE_KEYS.load("u1"));
    expect(cached?.consumed.map((item) => item.id)).toEqual([11, 10]);
  });

  it("surfaces a storage timeout instead of racing a direct API add", async () => {
    await seedLoad();
    const addSpy = vi
      .spyOn(fakeDb.outbox, "add")
      .mockImplementation(() => new Promise<number>(() => {}));
    vi.useFakeTimers();

    const rejection = expect(logConsumed("u1", 7)).rejects.toThrow(OFFLINE_STORAGE_ERROR);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(QUEUE_TIMEOUT_MS + 1);
    await rejection;
    expect(apiMocks.addConsumed).not.toHaveBeenCalled();
    expect(addSpy).toHaveBeenCalledTimes(1);
  });

  it("falls back to the API only when the outbox rejects the write", async () => {
    await seedLoad();
    vi.spyOn(fakeDb.outbox, "add").mockRejectedValue(new Error("IndexedDB unavailable"));
    apiMocks.addConsumed.mockResolvedValue({ id: 55, mealId: 7 });

    const created = await logConsumed("u1", 7);
    expect(created.id).toBe(55);
    expect(apiMocks.addConsumed).toHaveBeenCalledTimes(1);
    expect(await pendingCount("u1")).toBe(0);
    const cached = await cacheGet<LoadData>(CACHE_KEYS.load("u1"));
    expect(cached?.consumed.map((item) => item.id)).toEqual([55]);
  });

  it("cancels a queued add when removing its temp row offline", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    await seedLoad();

    const temp = await logConsumed("u1", 7);
    expect(await pendingCount("u1")).toBe(1);
    expect(await unlogConsumed("u1", temp.id, 7)).toMatchObject({ mealId: 7 });
    expect(await pendingCount("u1")).toBe(0);
    const cached = await cacheGet<LoadData>(CACHE_KEYS.load("u1"));
    expect(cached?.consumed).toEqual([]);
  });

  it("fails safe when cancelling a queued add times out", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    await seedLoad();
    const temp = await logConsumed("u1", 7);
    expect(await pendingCount("u1")).toBe(1);

    const deleteSpy = vi
      .spyOn(fakeDb.outbox, "delete")
      .mockImplementation(() => new Promise<void>(() => {}));
    vi.useFakeTimers();
    const rejection = expect(unlogConsumed("u1", temp.id, 7)).rejects.toThrow(
      OFFLINE_STORAGE_ERROR,
    );
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(QUEUE_TIMEOUT_MS + 1);
    await rejection;

    expect(deleteSpy).toHaveBeenCalledTimes(1);
    expect(await pendingCount("u1")).toBe(1);
    const cached = await cacheGet<LoadData>(CACHE_KEYS.load("u1"));
    expect(cached?.consumed.map((item) => item.id)).toEqual([temp.id]);
  });

  it("restores the queued add if a timed-out cancel delete lands later", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    await seedLoad();
    const temp = await logConsumed("u1", 7);
    const originalDelete = fakeDb.outbox.delete;
    let release: (() => void) | undefined;
    vi.spyOn(fakeDb.outbox, "delete").mockImplementation(async (id: number) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return originalDelete(id);
    });
    vi.useFakeTimers();

    const rejection = expect(unlogConsumed("u1", temp.id, 7)).rejects.toThrow(
      OFFLINE_STORAGE_ERROR,
    );
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(QUEUE_TIMEOUT_MS + 1);
    await rejection;

    release?.();
    await vi.advanceTimersByTimeAsync(10);
    const ops = await pendingOps("u1");
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({
      kind: "addConsumed",
      payload: { mealId: 7, tempId: temp.id },
    });
  });

  it("settles for the latest queued absolute water value", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    await seedIntake();

    await setWaterLocal("u1", 0.25);
    await setWaterLocal("u1", 0.5);

    const ops = await pendingOps("u1");
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ kind: "setWater", payload: { liters: 0.5 } });
    const cached = await cacheGet<Intake>(CACHE_KEYS.intake("u1"));
    expect(cached?.water.liters).toBe(0.5);
  });

  it("keeps queued ops on a failed replay and reports the error", async () => {
    await seedLoad();
    vi.stubGlobal("navigator", { onLine: false });
    const temp = await logConsumed("u1", 7);
    vi.stubGlobal("navigator", { onLine: true });
    apiMocks.addConsumed.mockRejectedValue(new Error("server down"));

    const result = await flushOutbox("u1");
    expect(result.ok).toBe(false);
    expect(result.remaining).toBe(1);
    expect(result.error).toBe("server down");
    expect((await pendingOps("u1"))[0]).toMatchObject({
      kind: "addConsumed",
      payload: { mealId: 7, tempId: temp.id, attempted: true },
    });
  });
});

describe("recipe visibility cache keys", () => {
  it("keys public list and per-recipe views per user and recipe", () => {
    expect(CACHE_KEYS.publicRecipes("u1")).toBe(CACHE_KEYS.publicRecipes("u1"));
    expect(CACHE_KEYS.publicRecipes("u1")).not.toBe(CACHE_KEYS.publicRecipes("u2"));
    expect(CACHE_KEYS.recipeView("u1", 5)).toBe(CACHE_KEYS.recipeView("u1", 5));
    expect(CACHE_KEYS.recipeView("u1", 5)).not.toBe(CACHE_KEYS.recipeView("u1", 6));
    expect(CACHE_KEYS.recipeView("u1", 5)).not.toBe(CACHE_KEYS.recipeView("u2", 5));
    expect(CACHE_KEYS.recipeView("u1", 5)).not.toBe(CACHE_KEYS.recipe("u1", 5));
  });
});

describe("clearRecipeCaches", () => {
  async function seed(keys: string[]) {
    for (const key of keys) {
      await db.cache.put({ key, userId: "u1", data: key, updatedAt: 1 });
    }
  }

  async function present(keys: string[]) {
    const found: string[] = [];
    for (const key of keys) {
      if (await db.cache.get(key)) found.push(key);
    }
    return found;
  }

  beforeEach(() => {
    fakeDb.reset();
  });

  it("drops the owner's list and public list caches without a recipe id", async () => {
    const keys = [CACHE_KEYS.recipes("u1"), CACHE_KEYS.publicRecipes("u1")];
    await seed([...keys, CACHE_KEYS.recipe("u1", 5), CACHE_KEYS.recipeView("u1", 5)]);

    await clearRecipeCaches("u1");

    expect(await present(keys)).toEqual([]);
    expect(await present([CACHE_KEYS.recipe("u1", 5), CACHE_KEYS.recipeView("u1", 5)])).toEqual([
      CACHE_KEYS.recipe("u1", 5),
      CACHE_KEYS.recipeView("u1", 5),
    ]);
  });

  it("also drops the edited recipe's detail and view caches when a recipe id is given", async () => {
    const recipeKeys = [CACHE_KEYS.recipe("u1", 5), CACHE_KEYS.recipeView("u1", 5)];
    await seed([CACHE_KEYS.recipes("u1"), CACHE_KEYS.publicRecipes("u1"), ...recipeKeys]);

    await clearRecipeCaches("u1", 5);

    expect(
      await present([
        CACHE_KEYS.recipes("u1"),
        CACHE_KEYS.publicRecipes("u1"),
        ...recipeKeys,
      ]),
    ).toEqual([]);
  });

  it("leaves other recipes' caches and other users' caches untouched", async () => {
    const other = [
      CACHE_KEYS.recipe("u1", 6),
      CACHE_KEYS.recipeView("u1", 6),
      CACHE_KEYS.recipes("u2"),
      CACHE_KEYS.publicRecipes("u2"),
      CACHE_KEYS.recipeView("u2", 5),
    ];
    await seed([CACHE_KEYS.recipes("u1"), CACHE_KEYS.recipeView("u1", 5), ...other]);

    await clearRecipeCaches("u1", 5);

    expect(await present(other)).toEqual(other);
  });
});
