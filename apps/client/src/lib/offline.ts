import * as api from "./api";
import { ApiError } from "./api";
import { OUTBOX_EVENT, SYNCED_EVENT } from "./app-events";
import { db, type OutboxKind, type OutboxOp, type OutboxPayload } from "./db";
import type { Consumed, Intake, LoadData } from "./types";

export { OUTBOX_EVENT, SYNCED_EVENT };

// IndexedDB cache keys (one cached copy of every read endpoint per user)
export const CACHE_KEYS = {
  load: (userId: string) => `load:${userId}`,
  profile: (userId: string) => `profile:${userId}`,
  intake: (userId: string) => `intake:${userId}`,
  history: (userId: string) => `history:${userId}`,
  recipes: (userId: string) => `recipes:${userId}`,
  recipe: (userId: string, id: number) => `recipe:${userId}:${id}`,
  publicRecipes: (userId: string) => `publicRecipes:${userId}`,
  recipeView: (userId: string, id: number) => `recipeView:${userId}:${id}`,
};

export type FlushResult = { ok: boolean; remaining: number; error: string | null };

function emit(name: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(name));
}

export function isOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine !== false;
}

// IndexedDB can stall (blocked upgrade, locked storage, headless automation).
// Read/write paths race a timeout so cached reads never hold up the network path.
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(fallback);
        }
      },
    );
  });
}

export async function cacheGet<T>(key: string): Promise<T | undefined> {
  try {
    const doc = await withTimeout(db.cache.get(key), 1200, undefined);
    return doc ? (doc.data as T) : undefined;
  } catch {
    return undefined;
  }
}

export async function cacheSet<T>(key: string, userId: string, data: T): Promise<void> {
  try {
    // IndexedDB can be unavailable (private mode); the app still works from network
    await withTimeout(db.cache.put({ key, userId, data, updatedAt: Date.now() }), 800, undefined);
  } catch {
    // ignore
  }
}

export async function cacheRemove(key: string): Promise<void> {
  try {
    await withTimeout(db.cache.delete(key), 800, undefined);
  } catch {
    // ignore
  }
}

// Drop every cached recipe surface affected by a create/update/delete
export async function clearRecipeCaches(userId: string, recipeId?: number): Promise<void> {
  const keys = [CACHE_KEYS.recipes(userId), CACHE_KEYS.publicRecipes(userId)];
  if (recipeId !== undefined) {
    keys.push(CACHE_KEYS.recipe(userId, recipeId), CACHE_KEYS.recipeView(userId, recipeId));
  }
  await Promise.all(keys.map((key) => cacheRemove(key)));
}

// ---------------------------------------------------------------------------
// Outbox: Today's mutations queue while offline and replay in order when online
// ---------------------------------------------------------------------------

export async function pendingOps(userId: string): Promise<OutboxOp[]> {
  try {
    return await db.outbox.where("userId").equals(userId).sortBy("id");
  } catch {
    return [];
  }
}

export async function pendingCount(userId: string): Promise<number> {
  try {
    return await withTimeout(db.outbox.where("userId").equals(userId).count(), 800, 0);
  } catch {
    return 0;
  }
}

export async function queueOp(
  userId: string,
  kind: OutboxKind,
  payload: OutboxPayload,
): Promise<void> {
  // Throws if IndexedDB is unavailable so callers never report a false success
  await db.transaction("rw", db.outbox, async () => {
    // Absolute-value ops only need the latest queued value
    if (kind === "setWater" || kind === "setCreatine") {
      const existing = await db.outbox
        .where("userId")
        .equals(userId)
        .filter((op) => op.kind === kind)
        .toArray();
      await db.outbox.bulkDelete(
        existing.map((op) => op.id).filter((id): id is number => id !== undefined),
      );
    }
    await db.outbox.add({ userId, kind, payload, createdAt: Date.now() });
  });
  emit(OUTBOX_EVENT);
}

async function deleteOp(id: number | undefined) {
  if (id === undefined) return;
  await db.outbox.delete(id);
}

async function replaceTempConsumed(userId: string, tempId: string, real: Consumed) {
  const key = CACHE_KEYS.load(userId);
  const load = await cacheGet<LoadData>(key);
  if (!load) return;
  await cacheSet(key, userId, {
    ...load,
    consumed: load.consumed.map((item) => (String(item.id) === tempId ? real : item)),
  });
  // Let screens replace the temp row with the real id even if more ops remain
  emit(SYNCED_EVENT);
}

// A retried add might have reached the server before its response was lost.
// Before resending, check whether the server already has one more consumed row
// for that meal than the last synced cache copy.
async function addAlreadyLanded(userId: string, op: OutboxOp): Promise<boolean> {
  const serverLoad = await api.load(userId);
  const load = await cacheGet<LoadData>(CACHE_KEYS.load(userId));
  const mealId = Number(op.payload.mealId);
  const cachedRealIds = new Set(
    (load?.consumed ?? [])
      .filter((item) => !String(item.id).startsWith("tmp-"))
      .map((item) => String(item.id)),
  );
  const cachedCount = (load?.consumed ?? []).filter(
    (item) => item.mealId === mealId && !String(item.id).startsWith("tmp-"),
  ).length;
  const serverMatches = serverLoad.consumed.filter((item) => item.mealId === mealId);
  if (serverMatches.length <= cachedCount) return false;

  const fresh = serverMatches.find((item) => !cachedRealIds.has(String(item.id)));
  if (!fresh) return false;
  if (op.payload.tempId) await replaceTempConsumed(userId, op.payload.tempId, fresh);
  return true;
}

const inflightByUser = new Map<string, Promise<FlushResult>>();

export async function flushOutbox(userId: string): Promise<FlushResult> {
  if (!isOnline()) {
    return { ok: false, remaining: await pendingCount(userId), error: "offline" };
  }
  const existing = inflightByUser.get(userId);
  if (existing) return existing;

  const run = (async (): Promise<FlushResult> => {
    let error: string | null = null;
    let processed = 0;

    // Loop to pick up ops queued while a previous batch was in flight
    for (let round = 0; round < 5; round++) {
      const ops = await pendingOps(userId);
      if (ops.length === 0) break;
      let stop = false;

      for (const op of ops) {
        try {
          if (op.kind === "addConsumed") {
            const alreadyLanded = op.payload.attempted ? await addAlreadyLanded(userId, op) : false;
            if (!alreadyLanded) {
              if (!op.payload.attempted && op.id !== undefined) {
                await db.outbox.update(op.id, {
                  payload: { ...op.payload, attempted: true },
                });
              }
              const created = await api.addConsumed(userId, Number(op.payload.mealId));
              if (op.payload.tempId) await replaceTempConsumed(userId, op.payload.tempId, created);
            }
          } else if (op.kind === "removeConsumed") {
            try {
              await api.removeConsumed(userId, Number(op.payload.consumedId));
            } catch (e) {
              // Already gone on the server: removing is idempotent
              if (!(e instanceof ApiError && e.status === 404)) throw e;
            }
          } else if (op.kind === "setWater") {
            await api.setWater(userId, Number(op.payload.liters ?? 0));
          } else if (op.kind === "setCreatine") {
            await api.setCreatine(userId, Boolean(op.payload.done));
          }
          await deleteOp(op.id);
          processed++;
        } catch (e) {
          // Keep the op (and anything after it) on every failure so queued
          // offline changes are never silently dropped; the banner shows the
          // error and offers retry.
          error = e instanceof Error ? e.message : "Sync failed";
          stop = true;
          break;
        }
      }

      if (stop) break;
      if ((await pendingCount(userId)) === 0) break;
    }

    const remaining = await pendingCount(userId);
    if (processed > 0 && remaining === 0) emit(SYNCED_EVENT);
    emit(OUTBOX_EVENT);
    return { ok: error === null && remaining === 0, remaining, error };
  })().finally(() => {
    inflightByUser.delete(userId);
  });

  inflightByUser.set(userId, run);
  return run;
}

export async function ensureSynced(userId: string): Promise<FlushResult> {
  if (!isOnline()) {
    return { ok: false, remaining: await pendingCount(userId), error: "offline" };
  }
  if ((await pendingCount(userId)) === 0) return { ok: true, remaining: 0, error: null };
  return flushOutbox(userId);
}

function scheduleSync(userId: string) {
  if (!isOnline()) return;
  // Let the caller finish updating UI/cache before replaying
  queueMicrotask(() => {
    void flushOutbox(userId).catch(() => undefined);
  });
}

// ---------------------------------------------------------------------------
// Optimistic local mutations for Today (work online and offline)
// ---------------------------------------------------------------------------

export const QUEUE_TIMEOUT_MS = 2000;

export const OFFLINE_STORAGE_ERROR =
  "Offline storage isn't responding on this device. Reconnect and try again.";

// Resolves "rejected" only when IndexedDB explicitly refused the write, so
// callers can safely fall back to a direct API call online. A timeout means
// the write may still land, so it throws instead of racing a second add.
async function queueWithTimeout(
  userId: string,
  kind: OutboxKind,
  payload: OutboxPayload,
): Promise<"queued" | "rejected"> {
  const attempt = queueOp(userId, kind, payload).then(
    () => "queued" as const,
    () => "rejected" as const,
  );
  const outcome = await withTimeout<"queued" | "rejected" | "timeout">(
    attempt,
    QUEUE_TIMEOUT_MS,
    "timeout",
  );
  if (outcome === "timeout") {
    // The op may still be written and replayed on the next flush; never send
    // the same mutation directly as well.
    throw new Error(OFFLINE_STORAGE_ERROR);
  }
  return outcome;
}

export async function logConsumed(userId: string, mealId: number): Promise<Consumed> {
  const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const temp = { id: tempId, mealId } as unknown as Consumed;
  const key = CACHE_KEYS.load(userId);
  const load = await cacheGet<LoadData>(key);

  const queued = await queueWithTimeout(userId, "addConsumed", { mealId, tempId });
  if (queued === "rejected") {
    // Storage can't queue (blocked/unavailable): online goes straight to the API
    if (!isOnline()) throw new Error(OFFLINE_STORAGE_ERROR);
    const created = await api.addConsumed(userId, mealId);
    if (load) {
      await cacheSet(key, userId, { ...load, consumed: [...load.consumed, created] });
    }
    return created;
  }

  if (load) await cacheSet(key, userId, { ...load, consumed: [...load.consumed, temp] });
  scheduleSync(userId);
  return temp;
}

export async function unlogConsumed(
  userId: string,
  consumedId: number | string,
  mealId?: number,
): Promise<Consumed | null> {
  const key = CACHE_KEYS.load(userId);
  const load = await cacheGet<LoadData>(key);
  const id = String(consumedId);

  if (typeof consumedId === "string") {
    // Cancel the pending add instead of sending add + remove
    const ops = await pendingOps(userId);
    const add = [...ops]
      .reverse()
      .find((op) => op.kind === "addConsumed" && op.payload.tempId === id);
    if (add?.id !== undefined) {
      const deletePromise = db.outbox.delete(add.id).then(
        () => true,
        () => false,
      );
      const deleted = await withTimeout(deletePromise, QUEUE_TIMEOUT_MS, false);
      if (!deleted) {
        // The delete may still land later; restore the queued add if it does
        // so the cancelled meal cannot disappear from the queue by accident.
        void deletePromise.then(async (removed) => {
          if (!removed) return;
          const remaining = await pendingOps(userId);
          const stillQueued = remaining.some(
            (op) => op.kind === "addConsumed" && op.payload.tempId === id,
          );
          if (stillQueued) return;
          try {
            await db.outbox.add({
              userId,
              kind: "addConsumed",
              payload: add.payload,
              createdAt: add.createdAt,
            });
            emit(OUTBOX_EVENT);
          } catch {
            // Storage is still unavailable; the caller already saw the error
          }
        });
        throw new Error(OFFLINE_STORAGE_ERROR);
      }
      emit(OUTBOX_EVENT);
    } else if (mealId !== undefined && load) {
      // The add already synced; the screen still held the temp id. Remove the
      // newest real row for that meal instead.
      const real = [...load.consumed]
        .reverse()
        .find((item) => !String(item.id).startsWith("tmp-") && item.mealId === mealId);
      if (real) return unlogConsumed(userId, real.id, mealId);
    }
  } else {
    const removedRow = load?.consumed.find((item) => String(item.id) === id) ?? null;
    const queued = await queueWithTimeout(userId, "removeConsumed", { consumedId });
    if (queued === "rejected") {
      if (!isOnline()) throw new Error(OFFLINE_STORAGE_ERROR);
      await api.removeConsumed(userId, Number(consumedId));
      if (load) {
        await cacheSet(key, userId, {
          ...load,
          consumed: load.consumed.filter((item) => String(item.id) !== id),
        });
      }
      return removedRow;
    }
    scheduleSync(userId);
  }

  if (!load) return null;
  const removed = load.consumed.find((item) => String(item.id) === id) ?? null;
  await cacheSet(key, userId, {
    ...load,
    consumed: load.consumed.filter((item) => String(item.id) !== id),
  });
  return removed;
}

export async function setWaterLocal(userId: string, liters: number): Promise<Intake | null> {
  const key = CACHE_KEYS.intake(userId);
  const queued = await queueWithTimeout(userId, "setWater", { liters });
  if (queued === "rejected") {
    if (!isOnline()) throw new Error(OFFLINE_STORAGE_ERROR);
    const water = await api.setWater(userId, liters);
    const intake = await cacheGet<Intake>(key);
    const next = intake ? { ...intake, water } : null;
    if (next) await cacheSet(key, userId, next);
    return next;
  }
  const intake = await cacheGet<Intake>(key);
  const next = intake ? { ...intake, water: { liters } } : null;
  if (next) await cacheSet(key, userId, next);
  scheduleSync(userId);
  return next;
}

export async function setCreatineLocal(userId: string, done: boolean): Promise<Intake | null> {
  const key = CACHE_KEYS.intake(userId);
  const queued = await queueWithTimeout(userId, "setCreatine", { done });
  if (queued === "rejected") {
    if (!isOnline()) throw new Error(OFFLINE_STORAGE_ERROR);
    const creatine = await api.setCreatine(userId, done);
    const intake = await cacheGet<Intake>(key);
    const next = intake ? { ...intake, creatine } : null;
    if (next) await cacheSet(key, userId, next);
    return next;
  }
  const intake = await cacheGet<Intake>(key);
  const next = intake ? { ...intake, creatine: { done } } : null;
  if (next) await cacheSet(key, userId, next);
  scheduleSync(userId);
  return next;
}
