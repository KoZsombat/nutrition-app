import { useState } from "react";
import { LuMoon, LuSun } from "react-icons/lu";
import { getTheme, setTheme, type Theme } from "../lib/theme";

type ThemeToggleProps = {
  variant?: "icon" | "rail";
};

export default function ThemeToggle({ variant = "icon" }: ThemeToggleProps) {
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const isNight = theme === "night";
  const label = isNight ? "Switch to Meadow theme" : "Switch to Night theme";

  function toggle() {
    const next: Theme = isNight ? "meadow" : "night";
    setTheme(next);
    setThemeState(next);
  }

  if (variant === "rail") {
    return (
      <button type="button" className="rail-link" onClick={toggle} aria-label={label}>
        {isNight ? <LuSun size={18} aria-hidden="true" /> : <LuMoon size={18} aria-hidden="true" />}
        {isNight ? "Meadow theme" : "Night theme"}
      </button>
    );
  }

  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={label}>
      {isNight ? <LuSun size={20} aria-hidden="true" /> : <LuMoon size={20} aria-hidden="true" />}
    </button>
  );
}
