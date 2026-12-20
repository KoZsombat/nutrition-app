// The blocking script in index.html applies the theme before first paint;
// these helpers read and change it afterwards. No context needed.

export type Theme = "night" | "meadow";
export const THEME_EVENT = "pip:theme";

export function getTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "night" : "meadow";
}

export function setTheme(theme: Theme) {
  const dark = theme === "night";
  document.documentElement.classList.toggle("dark", dark);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#0d0f0e" : "#f6f4ec");
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // Storage can be unavailable (private mode); the theme still applies for this visit
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}
