import { db } from "./db";
import { clearAllDevicePreferences, clearUserPreferences } from "./progress";
import { clearNativeWidgetSnapshot } from "./nativeWidgets";

// Clears this user's local cache/outbox, rest-day and widget-size preferences,
// and the native home-screen widget snapshot.
export async function clearUserLocalData(userId: string): Promise<void> {
  try {
    await db.cache.where("userId").equals(userId).delete();
  } catch {
    // local storage unavailable
  }
  try {
    await db.outbox.where("userId").equals(userId).delete();
  } catch {
    // local storage unavailable
  }
  clearUserPreferences(userId);
  await clearNativeWidgetSnapshot();
}

// Clears every local data copy (used when the server session has expired and
// the cached user id is not trustworthy). Clears the cached session too.
export async function clearAllLocalData(): Promise<void> {
  try {
    await db.cache.clear();
  } catch {
    // local storage unavailable
  }
  try {
    await db.outbox.clear();
  } catch {
    // local storage unavailable
  }
  clearAllDevicePreferences();
  await clearNativeWidgetSnapshot();
}
