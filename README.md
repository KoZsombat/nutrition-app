# Nutrition App

[![Frontend](https://img.shields.io/badge/frontend-React%2019%20%2B%20TypeScript-61dafb?style=flat-square)](apps/client)
[![Backend](https://img.shields.io/badge/backend-Express%205%20%2B%20PostgreSQL-3c873a?style=flat-square)](apps/server)
[![Build](https://img.shields.io/badge/build-Vite%208-646cff?style=flat-square)](apps/client)

A full-stack nutrition tracker for logging meals, hitting your macro and water goals, and keeping a daily streak going. You add the ingredients you eat with their macros, combine them into meals you can reuse, and log those meals with a tap.

## What it does

- Tracks calories, protein, carbs and fat against targets you set yourself
- Logs water and, if you turn it on, creatine, with a daily streak, a rest day and Pip the sprout growing a leaf per saved day
- Saves reusable ingredients and meals, and lets you log one-off meals that don't clutter your library
- Keeps a recipe book with photos, ingredients and steps, and imports recipes from a web page or cooking video into the same editable form
- Signs you in with email and password (with email verification) or Google
- Runs as an installable PWA with Night (dark) and Meadow (light) themes and home-screen shortcuts to Add meal and History (the PWA install gives the app logo as its icon; the Widgets tab and home-screen widgets require the Android or iOS app below)
- Packages as a Capacitor Android app with real home-screen widgets (Today, Water, Streak, This week): resizable 2×2 / 4×2 tiles in Night or Meadow that update from the app, re-render from the saved snapshot every 30 minutes, reset Today and water on a new day, and open the app when tapped; the app icon and splash use the Nutrition leaf logo; the session cookie is flushed to disk on backgrounding so you stay signed in across app launches
- Keeps a local copy in IndexedDB (Dexie): reads render offline, and logging or removing meals, water and creatine queues and syncs when you're back online

When you save a day to history, today's meals, water and creatine reset for the next one.

## Running it locally

You'll need Node 20.19+ (or 22.12+) and Docker. Docker runs Postgres and a local mail inbox for the verification emails.

```bash
git clone https://github.com/KoZsombat/nutrition-app
cd nutrition-app

# install both sides
cd apps/client && npm install
cd ../server && npm install
cd ../..
```

Next, set up your environment. Both apps read one `.env` in the repo root:

```bash
cp .env.example .env
```

The defaults work for local development. The only value you have to fill in is `BETTER_AUTH_SECRET`, which needs at least 32 characters (`openssl rand -base64 32` makes one). Google login is optional: leave `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` blank to skip it.

Video recipe imports also need `yt-dlp` and `ffmpeg` on your PATH. On macOS install them with `brew install yt-dlp ffmpeg`; the server Docker image already includes both. Set `YTDLP_COOKIES_FILE` to a Netscape cookie file when importing login-walled posts (public posts need no cookies).

Recipe import parses JSON-LD and page markup first. When ingredients or steps are still missing, it sends the page text to an OpenAI-compatible chat model configured with `LLM_BASE_URL` (default `https://api.openai.com/v1`), `LLM_API_KEY` and `LLM_MODEL`; leave `LLM_API_KEY`/`LLM_MODEL` blank and imports still return a partial draft with a warning that automatic extraction is unavailable. For known video hosts it also reads yt-dlp metadata and subtitles, and if the recipe is still incomplete it transcribes up to 10 minutes / 25 MB of audio through the configured transcription endpoint (`LLM_TRANSCRIBE_MODEL`, default `whisper-1`).

Chat and transcription can use separate OpenAI-compatible providers. For example, set `LLM_BASE_URL=https://api.commandcode.ai/provider/v1` with a model that supports `/chat/completions` for chat extraction, and set `LLM_TRANSCRIBE_BASE_URL`/`LLM_TRANSCRIBE_API_KEY` to a provider that offers `/audio/transcriptions` (such as OpenAI or Groq; Command Code's Provider API has no transcription endpoint). Leave the transcription overrides blank to fall back to `LLM_BASE_URL`/`LLM_API_KEY`.

Start Postgres and Mailpit, then create the tables:

```bash
docker compose up -d db mailpit

cd apps/server
npm run db:migrate
```

Start both apps and open the app:

```bash
# in apps/server/
npm run dev

# in apps/client/
npm run dev
```

The frontend runs at `http://localhost:5173`. Verification and password-reset emails land in Mailpit at `http://localhost:8025`.

Client checks: `cd apps/client && npm run lint && npm test && npm run build` (Vitest covers streak/rest-day math, snapshot contract parity and offline outbox replay).

## Deploying

`compose.prod.yaml` runs the whole stack behind Caddy, which serves the app and the API from a single domain and redirects plain-HTTP requests to HTTPS (required for the API origin check and Secure auth cookies). [deploy.md](deploy.md) walks through it step by step, from an empty Proxmox host to the live site.

## Android app and native widgets

The native shell lives in `apps/client/android` (Capacitor 9, app id `dev.kozsombat.nutrition`). It bundles the built web app and adds four Android home-screen widgets rendered by `NativeWidgetsPlugin` and `WidgetRenderer`: Today, Water, Streak and This week, each resizable between the 2×2 and 4×2 layout, in Night or Meadow colours. Each widget is drawn as one full-bleed bitmap in `WidgetRenderer` with the bundled Inter and JetBrains Mono fonts, so launcher typography and spacing match the in-app previews instead of falling back to system fonts. The web app pushes a snapshot (`lib/widgetSnapshot.ts` → `lib/nativeWidgets.ts`) whenever Today data changes; the plugin stores it and refreshes pinned widgets. Providers re-render from the saved snapshot every 30 minutes while the app is closed. When the local date rolls over, widgets reset Today and water, and recompute the week, rest day and streak from the saved day keys; tapping a widget opens the app.

The Android and iOS shells show an in-app update banner when the installed app version is behind the latest GitHub release tag. `NativeAppInfo` exposes the shell version (`versionName` on Android, `CFBundleShortVersionString` on iOS) to `checkForAppUpdate`, which compares it with the latest release from the GitHub API and links to the release page. Release tags should therefore match the app version, e.g. tag `v1.1` for version `1.1`.

### Installing on Android

On Android, the in-app **Add to Home Screen** button asks the launcher to pin a widget. Some launchers (notably Samsung One UI) ignore that request without showing a prompt; when that happens, the app shows the manual path: long-press the Home Screen → Widgets → Nutrition App. The same four widgets also appear in the system widget picker with previews matching the in-app tiles.

Download the debug APK from the [v1.1 Android release](https://github.com/KoZsombat/nutrition-app/releases/tag/v1.1), or build it yourself:

```sh
cd apps/client
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
VITE_API_URL=https://nutrition.zsombor.dev npm run android:apk
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Pushes to `main` that touch `apps/client/**` run `.github/workflows/android-release.yml`: it runs the client checks, builds the debug APK with `VITE_API_URL=https://nutrition.zsombor.dev`, and publishes a new GitHub release tagged `v<baseVersionName>.<run_number>` (for example `v1.1.3`) with the matching APK asset. The workflow passes that version to Gradle, so the release tag matches the APK's `versionName` and the in-app update banner detects later releases. Bump `baseVersionName` in `apps/client/android/app/build.gradle` when a new minor version is intended.

The APK is a debug-signed sideload build, not a Play Store release. On the phone, open the downloaded APK and allow installation from that source. The Capacitor shell bundles the built web app locally so native plugins and the bridge script are always injected; `VITE_API_URL` points API calls at the deployed backend, whose CORS/auth config allows the Capacitor `https://localhost` origin with cross-site session cookies (third-party cookies are enabled in the WebView). On Android, Google sign-in opens in the system browser, the app polls a one-time request id, and receives its session cookie into the WebView. The WebView cookie store is flushed on pause, stop and destroy, so the session survives closing and reopening the app. Build needs JDK 17+, Android SDK platform 37 and build-tools 36. In the app, open Widgets and press **Add to Home Screen** on a tile to pin it through the launcher (Android 8+); alternatively long-press the home screen → Widgets → Nutrition App → drag a widget, then resize it for the wide layout.

### iOS status

The iOS app is scaffolded (`ios/App`): a Capacitor app (`dev.kozsombat.nutrition`, iOS 17+) plus a `NutritionWidgets` WidgetKit extension (iOS 17+) wired to the same four widgets and the same App Group / JSON snapshot contract as Android, including the day keys used for date rollover and rest-day rendering. The extension and Capacitor plugin sources pass syntax checks, but the Xcode project has not been compiled or run on a simulator here (no Xcode iOS SDK on this machine), and it is not included as a downloadable release: iOS builds must be signed, so installing on a phone requires Xcode with a signing team (and TestFlight/App Store distribution needs an Apple Developer Program membership). `npm run ios:sync` updates web assets; open `apps/client/ios/App/App.xcodeproj` in Xcode, set the signing team for both targets (the App Group `group.dev.kozsombat.nutrition` must exist in the team's account), build to the phone, and add a widget from the iOS home-screen widget gallery. The app's Widgets page shows the gallery steps on iOS.

The iOS shell has everything the Android shell has apart from one-tap widget pinning (iOS has no programmatic pin API, so the Widgets page shows gallery steps): all four WidgetKit widgets share the same snapshot contract, theme sync, App Group storage, Google sign-in via the system browser and NativeAuth/NativeAppInfo bridges, and the update banner. It is not published as a downloadable release because iOS builds must be signed.

## Under the hood

React 19 and TypeScript on the front, with Tailwind CSS 4, React Router and Dexie (IndexedDB) for the offline cache and sync queue. Express 5 and PostgreSQL on the back, using Drizzle ORM. Auth is handled by Better Auth (cookie sessions, email verification, optional Google OAuth). The build is Vite with `vite-plugin-pwa`.

If you want to dig in:

| Where | What's there |
|---|---|
| `apps/server/src/routes` | the API |
| `apps/server/src/db/schemas` | the database schema |
| `apps/server/drizzle` | migrations |
| `apps/client/src/lib/api.ts` | the client's API layer |
| `apps/client/src/lib/offline.ts` | IndexedDB cache, offline outbox and sync |
| `apps/client/src/lib/widgetSnapshot.ts` | snapshot shared with the native widgets |
| `apps/client/android` | Capacitor Android app and four home-screen widgets |
| `apps/client/src/lib/progress.ts` | streak, rest days, week chart and widget sizes |

## License

Built as a portfolio project, provided as-is.
