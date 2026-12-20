import { useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "./useAsync";
import {
  cacheGet,
  cacheSet,
  ensureSynced,
  isOnline,
  pendingCount,
  SYNCED_EVENT,
} from "../lib/offline";

type CachedState<T> = {
  data: T | undefined;
  error: string | null;
  loading: boolean;
};

// Cached-first query: renders the IndexedDB copy immediately, then refreshes
// from the API when online and writes the fresh copy back to IndexedDB.
export function useCachedQuery<T>(
  userId: string | null | undefined,
  key: string | null,
  fetcher: () => Promise<T>,
) {
  const [state, setState] = useState<CachedState<T>>({
    data: undefined,
    error: null,
    loading: true,
  });
  const fetcherRef = useRef(fetcher);
  const runSeq = useRef(0);
  const activeKey = useRef<string | null>(null);
  const mutationVersion = useRef(0);

  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const run = useCallback(
    async (silent = false) => {
      if (!userId || !key) return;
      const requestId = ++runSeq.current;

      const cached = await cacheGet<T>(key);
      if (runSeq.current !== requestId) return;

      if (!silent) {
        if (activeKey.current !== key) {
          activeKey.current = key;
          setState(
            cached !== undefined
              ? { data: cached, error: null, loading: false }
              : { data: undefined, error: null, loading: true },
          );
        } else {
          setState((prev) => ({
            data: cached ?? prev.data,
            error: null,
            loading: cached === undefined && prev.data === undefined,
          }));
        }
      } else if (cached !== undefined) {
        setState({ data: cached, error: null, loading: false });
      }

      if (!isOnline()) {
        if (cached === undefined) {
          setState((prev) => ({
            data: prev.data,
            error:
              prev.data === undefined
                ? "You're offline. Connect once to save this screen on your device."
                : null,
            loading: false,
          }));
        }
        return;
      }

      try {
        const synced = await ensureSynced(userId);
        if (runSeq.current !== requestId) return;
        const stillPending = await pendingCount(userId);
        if (stillPending > 0 || !synced.ok) {
          // Never overwrite optimistic cache with server state while queued
          // changes remain; keep the local copy and show why it isn't fresh.
          setState((prev) => ({
            data: prev.data ?? cached,
            error:
              prev.data ?? cached
                ? `Waiting changes haven't synced yet${synced.error ? `: ${synced.error}` : "."}`
                : (synced.error ?? "Waiting changes haven't synced yet."),
            loading: false,
          }));
          return;
        }

        const versionBefore = mutationVersion.current;
        const fresh = await fetcherRef.current();
        if (runSeq.current !== requestId) return;
        // A local mutation happened while this request was in flight; don't
        // clobber optimistic state with an older server response.
        if (mutationVersion.current !== versionBefore) return;
        await cacheSet(key, userId, fresh);
        setState({ data: fresh, error: null, loading: false });
      } catch (e) {
        if (runSeq.current !== requestId) return;
        const message = errorText(e);
        if (cached !== undefined) {
          // Keep showing cached data, but surface that it is stale with Retry
          setState((prev) => ({ data: prev.data ?? cached, error: message, loading: false }));
        } else {
          setState((prev) => ({ data: prev.data, error: message, loading: false }));
        }
      }
    },
    [userId, key],
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void run(false);
    });
    return () => {
      cancelled = true;
    };
  }, [run]);

  useEffect(() => {
    const onOnline = () => void run(true);
    const onSynced = () => void run(true);
    window.addEventListener("online", onOnline);
    window.addEventListener(SYNCED_EVENT, onSynced);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener(SYNCED_EVENT, onSynced);
    };
  }, [run]);

  const setData = useCallback(
    (updater: T | ((prev: T | undefined) => T | undefined)) => {
      mutationVersion.current++;
      runSeq.current++;
      setState((prev) => {
        const next =
          typeof updater === "function"
            ? (updater as (previous: T | undefined) => T | undefined)(prev.data)
            : updater;
        if (next === undefined) return prev;
        if (userId && key) void cacheSet(key, userId, next);
        return { ...prev, data: next, error: null };
      });
    },
    [userId, key],
  );

  return {
    data: state.data,
    error: state.error,
    loading: state.loading,
    reload: () => run(true),
    setData,
  };
}
