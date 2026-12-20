import { useState } from "react";
import { LuCloudOff, LuRefreshCw } from "react-icons/lu";
import { flushOutbox, isOnline } from "../lib/offline";
import { useOnline, useOutboxCount } from "../hooks/useOnline";

type OfflineBannerProps = {
  userId: string | null;
};

// Real connectivity banner: offline read/write state + queued-change sync
export default function OfflineBanner({ userId }: OfflineBannerProps) {
  const online = useOnline();
  const pending = useOutboxCount(userId);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function syncNow() {
    if (!userId) return;
    setSyncing(true);
    setError(null);
    if (!isOnline()) {
      setSyncing(false);
      return;
    }
    const result = await flushOutbox(userId);
    setSyncing(false);
    if (!result.ok && result.error && result.error !== "offline") setError(result.error);
  }

  if (online && pending === 0) return null;

  if (!online) {
    return (
      <div className="offline-banner" role="status">
        <div className="banner-inner">
          <LuCloudOff size={16} aria-hidden="true" />
          <span className="banner-text">
            Offline. Showing data saved on this device; new logs stay here and sync when you're
            back online.
            {pending > 0 ? ` ${pending} ${pending === 1 ? "change" : "changes"} queued.` : ""}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="offline-banner offline-banner--sync" role="status">
      <div className="banner-inner">
        <LuRefreshCw size={16} aria-hidden="true" />
        <span className="banner-text">
          {error
            ? `Couldn't sync ${pending} ${pending === 1 ? "change" : "changes"}: ${error}`
            : `${pending} ${pending === 1 ? "change" : "changes"} waiting to sync from this device.`}
        </span>
        <button type="button" className="banner-btn" onClick={() => void syncNow()} disabled={syncing}>
          {syncing ? "Syncing…" : "Sync now"}
        </button>
      </div>
    </div>
  );
}
