import { useEffect, useState } from "react";
import { LuDownload } from "react-icons/lu";
import { checkForAppUpdate, type UpdateInfo } from "../lib/updates";

// Native-only notice shown when the installed shell is older than the latest
// GitHub release tag. Silent when offline, in the browser, or up to date.
export default function UpdateBanner() {
  const [update, setUpdate] = useState<UpdateInfo | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void checkForAppUpdate()
        .then((next) => {
          if (alive) setUpdate(next);
        })
        .catch(() => {
          // Update check is best-effort; never interrupt the app
        });
    };
    refresh();
    window.addEventListener("online", refresh);
    return () => {
      alive = false;
      window.removeEventListener("online", refresh);
    };
  }, []);

  if (!update) return null;

  return (
    <div className="offline-banner offline-banner--update" role="status">
      <div className="banner-inner">
        <LuDownload size={16} aria-hidden="true" />
        <span className="banner-text">
          App version {update.currentVersion} is behind the latest release ({update.latestTag}).
        </span>
        <a className="banner-btn" href={update.releaseUrl} target="_blank" rel="noreferrer">
          View release
        </a>
      </div>
    </div>
  );
}
