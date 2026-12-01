import { NavLink } from "react-router-dom";
import { BiSolidFoodMenu } from "react-icons/bi";
import { FaBookOpen, FaHistory, FaHome } from "react-icons/fa";

const items = [
  { to: "/history", label: "History", Icon: FaHistory },
  { to: "/home", label: "Home", Icon: FaHome },
  { to: "/recipes", label: "Recipes", Icon: FaBookOpen },
  { to: "/manage", label: "Manage", Icon: BiSolidFoodMenu },
];

export default function Navbar() {
  return (
    <nav className="fixed bottom-0 left-0 w-full z-40 bg-paper/85 backdrop-blur border-t border-line shadow-float rounded-t-3xl pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-center justify-around gap-2 px-3 py-2 max-w-md mx-auto">
        {items.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-1 max-w-[120px] flex-col items-center justify-center gap-1 min-h-[44px] py-1 transition-colors ${
                isActive ? "text-leaf-600" : "text-muted hover:text-leaf-600"
              }`
            }
          >
            <Icon size={22} />
            <span className="text-xs font-medium">{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
