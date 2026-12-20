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
- Runs as an installable PWA with Night (dark) and Meadow (light) themes, live in-app widgets for Today, water, streak and the week, and home-screen shortcuts to Add meal and Widgets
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

## Deploying

`compose.prod.yaml` runs the whole stack behind Caddy, which handles HTTPS and serves the app and the API from a single domain. [deploy.md](deploy.md) walks through it step by step, from an empty Proxmox host to the live site.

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
| `apps/client/src/lib/progress.ts` | streak, rest days, week chart and widget sizes |

## License

Built as a portfolio project, provided as-is.
