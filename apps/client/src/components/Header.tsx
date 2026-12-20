import { NavLink } from "react-router-dom";
import { LuLeaf, LuSlidersHorizontal } from "react-icons/lu";
import ThemeToggle from "./ThemeToggle";

type HeaderProps = {
  onOpenSettings: () => void;
};

// Mobile top bar: brand, theme switch and settings (desktop uses the left rail)
export default function Header({ onOpenSettings }: HeaderProps) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <NavLink to="/home" className="brand" aria-label="Nutrition App, Today">
          <span className="brand-mark" aria-hidden="true">
            <LuLeaf size={18} />
          </span>
          <span className="brand-name">Nutrition App</span>
        </NavLink>
        <div className="topbar-actions">
          <ThemeToggle />
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSettings}
            aria-label="Settings"
          >
            <LuSlidersHorizontal size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
