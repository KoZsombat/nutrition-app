import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dev.kozsombat.nutrition",
  appName: "Nutrition App",
  webDir: "dist",
  // Load the hosted PWA so API calls, auth cookies and /api/config are
  // same-origin with https://nutrition.zsombor.dev (the bundled local server
  // origin https://localhost is blocked by the API CORS allowlist).
  server: {
    url: "https://nutrition.zsombor.dev",
    cleartext: false,
  },
};

export default config;
