import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import ErrorBoundary from "./ErrorBoundary";
import { initNativeAuth } from "./lib/nativeAuth";
import "./index.css";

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
