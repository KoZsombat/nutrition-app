import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dev.kozsombat.nutrition",
  appName: "Nutrition App",
  webDir: "dist",
  // Load the hosted app so API calls, auth cookies and /api/config are
  // same-origin with https://nutrition.zsombor.dev. Use /api/native-app so
  // the PWA service worker (which ignores /api/* navigations) never serves a
  // stale index to the native shell.
  server: {
    url: "https://nutrition.zsombor.dev/api/native-app",
    cleartext: false,
  },
};

export default config;
