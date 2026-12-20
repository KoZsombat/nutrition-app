import { NavLink } from "react-router-dom";
import { NAV_ITEMS } from "../lib/nav";

// Mobile bottom tab bar; desktop uses the left rail with the same five sections
export default function Navbar() {
  return (
    <nav className="tabbar" aria-label="App sections">
      {NAV_ITEMS.map(({ to, label, Icon }) => (
        <NavLink key={to} to={to} className="tab">
          <Icon size={22} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
