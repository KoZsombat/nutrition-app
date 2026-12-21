import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dev.kozsombat.nutrition",
  appName: "Nutrition App",
  webDir: "dist",
  // Bundle the web app locally so the Capacitor bridge is always injected
  // (remote server.url needs WebView document-start script support for that).
  // Build with VITE_API_URL=https://nutrition.zsombor.dev so API calls reach
  // the deployed backend; the server allows the Capacitor https://localhost
  // origin with credentials.
};

export default config;
