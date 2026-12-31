import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LuLeaf, LuLogOut, LuSlidersHorizontal } from "react-icons/lu";
import ConfirmDialog from "./ConfirmDialog";
import Header from "./Header";
import Navbar from "./Navbar";
import OfflineBanner from "./OfflineBanner";
import ThemeToggle from "./ThemeToggle";
import UpdateBanner from "./UpdateBanner";
import { useSyncOnReconnect } from "../hooks/useOnline";
import { useUserId } from "../hooks/useUserId";
import { isOnline } from "../lib/offline";
import { beginLogout, finishLogout } from "../lib/logout";
import { isNativeApp } from "../lib/nativeWidgets";
import { useToast } from "../lib/toast";
import { visibleNavItems } from "../lib/nav";

export default function Layout() {
  const userId = useUserId();
  const navigate = useNavigate();
  const toast = useToast();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutPending, setLogoutPending] = useState<number | null>(null);
  const navItems = visibleNavItems(isNativeApp());
  useSyncOnReconnect(userId);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const result = await beginLogout(userId, isOnline());
      if (!result.done) {
        setLogoutPending(result.pending);
        return;
      }
      navigate("/sign-in", { replace: true });
    } catch (e) {
      toast.show(`Couldn't log out: ${e instanceof Error ? e.message : "try again"}`, {
        kind: "error",
      });
    } finally {
      setLoggingOut(false);
    }
  }

  async function handleDiscardAndLogout() {
    setLoggingOut(true);
    try {
      await finishLogout(userId);
      setLogoutPending(null);
      navigate("/sign-in", { replace: true });
    } catch (e) {
      toast.show(`Couldn't log out: ${e instanceof Error ? e.message : "try again"}`, {
        kind: "error",
      });
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="app-shell">
      <aside className="rail" aria-label="Primary">
        <NavLink to="/home" className="brand" aria-label="Nutrition App, Today">
          <span className="brand-mark" aria-hidden="true">
            <LuLeaf size={18} />
          </span>
          <span className="brand-name">Nutrition App</span>
        </NavLink>
        <nav aria-label="App sections" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {navItems.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} className="rail-link">
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="rail-spacer" />
        <div className="rail-foot">
          <ThemeToggle variant="rail" />
          <NavLink to="/settings" className="rail-link">
            <LuSlidersHorizontal size={18} aria-hidden="true" />
            <span>Settings</span>
          </NavLink>
          <button
            type="button"
            className="rail-link"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
          >
            <LuLogOut size={18} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <div className="app-wrap">
        <Header onOpenSettings={() => navigate("/settings")} />
        <UpdateBanner />
        <OfflineBanner userId={userId} />
        <main id="app-main" className="app-content">
          <Outlet />
        </main>
      </div>

      <Navbar />

      <ConfirmDialog
        open={logoutPending !== null}
        title="Log out with unsynced changes?"
        description={`${logoutPending ?? 0} ${
          logoutPending === 1 ? "change hasn't" : "changes haven't"
        } synced yet. Logging out now discards ${
          logoutPending === 1 ? "it" : "them"
        } from this device.`}
        confirmLabel="Log out and discard"
        tone="danger"
        busy={loggingOut}
        onConfirm={() => void handleDiscardAndLogout()}
        onClose={() => {
          if (!loggingOut) setLogoutPending(null);
        }}
      />
    </div>
  );
}
