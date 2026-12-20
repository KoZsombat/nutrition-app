import { useEffect, useState } from "react";
import {
  flushOutbox,
  isOnline,
  OUTBOX_EVENT,
  pendingCount,
} from "../lib/offline";

export function useOnline(): boolean {
  const [online, setOnline] = useState(isOnline);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

export function useOutboxCount(userId: string | null | undefined) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const refresh = () => {
      void pendingCount(userId).then((value) => {
        if (alive) setCount(value);
      });
    };
    refresh();
    window.addEventListener(OUTBOX_EVENT, refresh);
    return () => {
      alive = false;
      window.removeEventListener(OUTBOX_EVENT, refresh);
    };
  }, [userId]);

  return count;
}

// Reconnect + app-focus sync of queued offline changes
export function useSyncOnReconnect(userId: string | null | undefined) {
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const sync = () => {
      if (!isOnline()) return;
      void pendingCount(userId)
        .then((pending) => {
          if (alive && pending > 0) return flushOutbox(userId);
          return undefined;
        })
        .catch(() => undefined);
    };
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    sync();
    return () => {
      alive = false;
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
    };
  }, [userId]);
}
