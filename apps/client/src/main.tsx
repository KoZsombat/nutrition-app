import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import ErrorBoundary from "./ErrorBoundary";
import { initNativeAuth } from "./lib/nativeAuth";
import { setNativeWidgetTheme } from "./lib/nativeWidgets";
import { getTheme, THEME_EVENT } from "./lib/theme";
import "./index.css";

if (window.location.pathname === "/api/native-app") {
  try {
    sessionStorage.setItem("pip:native-shell", "android");
  } catch {
    // Storage unavailable; Capacitor isNativePlatform still detects the shell
  }
}
void setNativeWidgetTheme(getTheme());
window.addEventListener(THEME_EVENT, () => void setNativeWidgetTheme(getTheme()));
registerSW({ immediate: true });
void initNativeAuth().catch(() => {
  // Native auth bridge unavailable; browser sign-in still works
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
