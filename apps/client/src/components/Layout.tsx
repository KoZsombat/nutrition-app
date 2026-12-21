import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { LuLeaf, LuLogOut, LuSlidersHorizontal } from "react-icons/lu";
import Header from "./Header";
import Navbar from "./Navbar";
import OfflineBanner from "./OfflineBanner";
import ThemeToggle from "./ThemeToggle";
import { useSyncOnReconnect } from "../hooks/useOnline";
import { useUserId } from "../hooks/useUserId";
import { signOut } from "../lib/auth";
import { ensureSynced, clearUserCache } from "../lib/offline";
import { useToast } from "../lib/toast";
import { NAV_ITEMS } from "../lib/nav";

export default function Layout() {
  const userId = useUserId();
  const navigate = useNavigate();
  const toast = useToast();
  useSyncOnReconnect(userId);

  async function handleLogout() {
    try {
      await ensureSynced(userId).catch(() => undefined);
      await signOut();
      await clearUserCache(userId);
      navigate("/sign-in", { replace: true });
    } catch (e) {
      toast.show(`Couldn't log out: ${e instanceof Error ? e.message : "try again"}`, {
        kind: "error",
      });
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
          {NAV_ITEMS.map(({ to, label, Icon }) => (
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
          <button type="button" className="rail-link" onClick={() => void handleLogout()}>
            <LuLogOut size={18} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <div className="app-wrap">
        <Header onOpenSettings={() => navigate("/settings")} />
        <OfflineBanner userId={userId} />
        <main id="app-main" className="app-content">
          <Outlet />
        </main>
      </div>

      <Navbar />
    </div>
  );
}
