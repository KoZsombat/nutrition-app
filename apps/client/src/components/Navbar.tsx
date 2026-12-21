import { NavLink } from "react-router-dom";
import { isNativeApp } from "../lib/nativeWidgets";
import { visibleNavItems } from "../lib/nav";

// Mobile bottom tab bar; desktop uses the left rail with the same sections
export default function Navbar() {
  return (
    <nav className="tabbar" aria-label="App sections">
      {visibleNavItems(isNativeApp()).map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} className="tab">
          <Icon size={22} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
