import { useSyncExternalStore } from "react";
import { getTheme, THEME_EVENT, type Theme } from "../lib/theme";

function subscribe(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  return () => window.removeEventListener(THEME_EVENT, onChange);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, () => "night" as Theme);
}
