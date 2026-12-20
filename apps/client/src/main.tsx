import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import ErrorBoundary from "./ErrorBoundary";
import { initNativeAuth } from "./lib/nativeAuth";
import "./index.css";

if (window.location.pathname === "/api/native-app") {
  try {
    sessionStorage.setItem("pip:native-shell", "android");
  } catch {
    // Storage unavailable; Capacitor isNativePlatform still detects the shell
  }
}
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
