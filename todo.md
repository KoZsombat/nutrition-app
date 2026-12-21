# TODO (2026-12-21)

## Current state

- Only release/tag: `v1` at `1694a2d` — asset `v1.apk`, SHA-256 `9824005a39bbd7c85d8086f9a21929def06d1ea1f6547c239a4336076c18f601`; older `android-v7`–`android-v10` releases and tags are gone.
- `main` is at `1694a2d`; only branch left is `main`.
- Android widgets render as one bitmap in `WidgetRenderer.java` using bundled Inter + JetBrains Mono (including Medium); per-widget XML layouts were replaced by `widget_base.xml`; day/night widget-picker previews regenerated.
- Widget layouts verified in the emulator day/night for Today (wide/small), Water (wide/small), Streak (wide/small) and This week (wide/small).

## Not done

1. **Verify pinning on a real Samsung device**
   - `requestPinAppWidget` can return success on One UI without showing a prompt; the app currently falls back to a manual hint. Decide whether to keep the hint, detect pinned widget count via `getAppWidgetIds` after a delay, or change the button to a manual guide.
   - Not tested on a physical Samsung device.
2. **Real-device widget verification after v1**
   - Remove old pinned widgets and re-add from the launcher picker on device; confirm wide/small resize has no clipping, Night/Meadow switching, snapshot updates from the app, picker previews, and tap-to-open.
3. **Remove temporary mobile-auth diagnostics / legacy path once old clients are gone**
   - Server still exposes `/api/mobile-auth/status` stats and the legacy `/exchange` flow (`appIntent` / custom-scheme return); client still has `exchangeMobileAuth` (`lib/api.ts`) and `NativeAuthPlugin.openExternal`. Keep until older installed Android clients are gone, then delete together.
4. **iOS app**
   - Scaffolded only: WidgetKit extension + Capacitor shell wired to the same snapshot/App Group contract, but not compiled/run here (no full Xcode); no downloadable iOS release because Apple signing is required (TestFlight/App Store needs a paid Developer Program membership; free signing expires after 7 days and lacks App Groups).

## Verified

- Client: `npm run build`, `npm run lint`, targeted widget Vitest suites pass.
- Android: `assembleDebug` and `VITE_API_URL=https://nutrition.zsombor.dev npm run android:apk` pass; emulator widgets match the in-app layout in day/night.
- Release: `v1` asset downloaded from the public GitHub URL matches SHA-256 `9824005a39bbd7c85d8086f9a21929def06d1ea1f6547c239a4336076c18f601`; remote `main` and tag `v1` both point to `1694a2d`.
