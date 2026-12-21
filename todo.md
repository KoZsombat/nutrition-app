# TODO — Android native app, widgets and cleanup (2026-12-21)

## Current state

- Latest release: `android-v7` (only release kept; `android-v1`–`android-v6` and their tags were deleted).
- `main` head before this cleanup: `42ec65d`; old local branches `spec/audit-fixes` and `spec/nutrition-ui-rebuild` merged and deleted.
- Android shell bundles the web app locally (`capacitor.config.ts`), built with `VITE_API_URL=https://nutrition.zsombor.dev`, so Capacitor plugins/bridge are always injected.
- Server allows the Capacitor origins (`https://localhost`, `capacitor://localhost`) with credentials and `SameSite=None; Secure` production cookies; WebView third-party cookies are enabled.
- Native Google sign-in uses browser OAuth at `/api/mobile-auth/start` (server-side 302 to Google with state cookie), browser callback `/api/mobile-auth/finish` stores the session under a request id, and the app polls `/api/mobile-auth/poll` to receive the session cookie into the WebView.
- Header topbar/auth screens use `safe-area-inset-top` padding.
- Widget scene bitmaps render at actual launcher widget pixel dimensions; widget launcher preview uses a light Meadow preview layout; empty snapshots follow the system light/dark mode.

## Open issues (tomorrow)

1. **In-app Add to Home Screen button still seems to do nothing on Samsung**
   - `requestPinAppWidget` runs on the UI thread with a success-callback `PendingIntent` and returns `requested`; the UI now shows a toast/hint with the manual fallback.
   - Samsung One UI can report support/return success without showing a prompt; an app cannot force a widget onto the launcher.
   - Verify on device whether any launcher prompt appears; consider changing the button to intentionally guide the manual widget picker, or detect pinned widget count via `getAppWidgetIds` + a delayed callback to confirm.
2. **Widget menu still reports dark-only / scaling issues**
   - Verify `android-v7` after removing old pinned widgets and re-adding from the Android widget menu.
   - Check that snapshot push works over the local Capacitor bridge, widgets follow the app's current Night/Meadow theme, the light `previewLayout` shows in the launcher menu, and 2×2 / 4×2 resize looks correct without stretching or clipped text.
   - Check whether Samsung's widget picker uses `previewLayout` or falls back to the dark launcher icon.
3. **Remove temporary diagnostics / legacy paths**
   - Remove `/api/mobile-auth/status` counters and fetching if no longer needed.
   - Once old clients are gone, remove legacy code exchange flow (`/exchange`, `appIntent`, custom-scheme return page) and unused `NativeAuthPlugin.openExternal` if polling is the only auth path.
4. **Commit history cleanup**
   - Releases/tags cleaned and `main` history rewritten into four clean linear commits; old `android-v1`–`android-v6` releases deleted, `android-v7` retagged on the cleaned history.
5. **Docs / release hygiene**
   - README updated for local bundle build (`VITE_API_URL`), OAuth polling, and Android widget install notes; re-check after next device test.
   - iOS project remains scaffolded/untested (needs Xcode signing and App Group).

## Verification done before stopping

- Server: `npm run typecheck` + 31 tests pass.
- Client: `npm run lint` + 45 tests + `npm run build` pass.
- Android: `npm run android:apk` build passes; release `android-v7` asset SHA matches local `dc39938b...`.
- Production: `/api/mobile-auth/start` returns 302 to Google with `Set-Cookie: __Secure-better-auth.state=...; SameSite=None; Secure`; CORS allows `https://localhost` with credentials; polled session cookie uses `SameSite=None; Secure`.
- Not verified on a real Samsung device: widget pin prompt behavior, widget picker preview/layout after v7, and full Google-login-to-session-to-widgets flow.
