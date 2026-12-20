import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

// https://vite.dev/config/
export default defineConfig({
  // Shares the repo-root .env with the server and docker compose
  envDir: "../..",
  plugins: [
    react(),
    tailwindcss(),
    babel({ presets: [reactCompilerPreset()] }),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["leaf.svg"],
      workbox: {
        // Let /api navigations (e.g. email verification links) reach the server
        navigateFallbackDenylist: [/^\/api\//],
      },
      manifest: {
        name: "Nutrition App",
        short_name: "Nutrition App",
        description: "Track meals, macros, water, creatine and your streak",
        start_url: "/home",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#0d0f0e",
        background_color: "#0d0f0e",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        shortcuts: [
          {
            name: "Add meal",
            short_name: "Add meal",
            url: "/append",
            icons: [{ src: "pwa-192x192.png", sizes: "192x192", type: "image/png" }],
          },
          {
            name: "Widgets",
            short_name: "Widgets",
            url: "/widgets",
            icons: [{ src: "pwa-192x192.png", sizes: "192x192", type: "image/png" }],
          },
          {
            name: "History",
            short_name: "History",
            url: "/history",
            icons: [{ src: "pwa-192x192.png", sizes: "192x192", type: "image/png" }],
          },
        ],
      },
    }),
  ],
});
