import { signOut } from "./auth";
import { clearUserLocalData } from "./device-cleanup";
import { clearCachedSession } from "./session-cache";
import { ensureSynced, isOnline, pendingCount } from "./offline";

export type BeginLogoutResult = { done: true } | { done: false; pending: number };

// Syncs first when possible. Returns pending count instead of clearing the
// outbox when changes remain, so the caller can ask before discarding them.
export async function beginLogout(userId: string, online: boolean): Promise<BeginLogoutResult> {
  if (online) await ensureSynced(userId).catch(() => undefined);
  const pending = await pendingCount(userId);
  if (pending > 0) return { done: false, pending };
  await finishLogout(userId);
  return { done: true };
}

// Clears local data, then signs out; an offline/server failure still clears
// the cached session so logout works without a connection.
export async function finishLogout(userId: string): Promise<void> {
  if (isOnline()) {
    try {
      await signOut();
    } catch {
      clearCachedSession();
    }
  } else {
    clearCachedSession();
  }
  await clearUserLocalData(userId);
}
