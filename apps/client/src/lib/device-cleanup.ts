import { OUTBOX_EVENT } from "./app-events";
import { db } from "./db";
import { clearAllDevicePreferences, clearUserPreferences } from "./progress";
import { clearNativeWidgetSnapshot } from "./nativeWidgets";

function emitOutboxChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(OUTBOX_EVENT));
}

async function tryClear(run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch {
    // local storage unavailable
  }
}

// Clears this user's local cache/outbox, rest-day and widget-size preferences,
// and the native home-screen widget snapshot.
export async function clearUserLocalData(userId: string): Promise<void> {
  await tryClear(() => db.cache.where("userId").equals(userId).delete());
  await tryClear(() => db.outbox.where("userId").equals(userId).delete());
  emitOutboxChanged();
  clearUserPreferences(userId);
  await clearNativeWidgetSnapshot();
}

// Clears every local data copy (used when the server session has expired and
// the cached user id is not trustworthy). Clears the cached session too.
export async function clearAllLocalData(): Promise<void> {
  await tryClear(() => db.cache.clear());
  await tryClear(() => db.outbox.clear());
  emitOutboxChanged();
  clearAllDevicePreferences();
  await clearNativeWidgetSnapshot();
}
