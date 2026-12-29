import express, { type ErrorRequestHandler, type Express, type RequestHandler } from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { toNodeHandler } from "better-auth/node";
import { env } from "./config/env.js";
import { auth } from "./lib/auth.js";
import { MOBILE_APP_ORIGINS } from "./lib/mobile-origins.js";
import { requireSelf as realRequireSelf } from "./lib/require-self.js";
import { requireAuth as realRequireAuth } from "./middleware/require-auth.js";
import { consumedRouter } from "./routes/consumed.js";
import { foodRouter } from "./routes/food.js";
import { historyRouter } from "./routes/history.js";
import { intakeRouter } from "./routes/intake.js";
import { loadRouter } from "./routes/load.js";
import { mealRouter } from "./routes/meal.js";
import { mobileAuthRouter } from "./routes/mobile-auth.js";
import { offRouter } from "./routes/off.js";
import { recipeRouter } from "./routes/recipe.js";
import { recipeDiscoveryRouter } from "./routes/recipe-discovery.js";
import { userRouter } from "./routes/user.js";

export type RouterName =
  | "user"
  | "food"
  | "meal"
  | "consumed"
  | "history"
  | "intake"
  | "load"
  | "recipe"
  | "recipes"
  | "off";

export type AppOptions = {
  authHandler?: RequestHandler;
  requireAuth?: RequestHandler;
  requireSelf?: RequestHandler;
  routers?: Partial<Record<RouterName, RequestHandler>>;
};

export function createApp(options: AppOptions = {}): Express {
  const app: Express = express();

  // Behind one reverse proxy (Caddy) in production: use its X-Forwarded-For
  // so rate limits apply per client instead of to the proxy's IP
  app.set("trust proxy", 1);

  const allowedOrigins = new Set([env.FRONTEND_URL, ...MOBILE_APP_ORIGINS]);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) callback(null, true);
        else callback(null, false);
      },
      credentials: true,
    }),
  );

  app.use(helmet());

  // Only POSTs (sign-in, sign-up, password reset...); GET get-session runs on every page load
  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    skip: (req) => req.method !== "POST",
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many requests, please try again later" },
  });

  const apiLimiter = rateLimit({
    windowMs: 5 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many requests, please try again later" },
  });

  const authHandler = options.authHandler ?? toNodeHandler(auth);
  const requireAuth = options.requireAuth ?? realRequireAuth;
  const requireSelf = options.requireSelf ?? realRequireSelf;
  const router = (name: RouterName, fallback: RequestHandler) =>
    options.routers?.[name] ?? fallback;

  const smallJson = express.json({ limit: "64kb" });
  // Recipe images are uploaded as resized data URLs, so allow a few MB only there.
  const largeJson = express.json({ limit: "5mb" });

  // Everything lives under /api so the client can be served from the same domain
  app.get("/api/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  // Non-secret settings the client needs before sign-in
  app.get("/api/config", (_req, res) => {
    res.status(200).json({
      googleEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    });
  });

  // Native Google OAuth completes in the system browser and returns a
  // one-time code that the app exchanges for its own WebView session cookie.
  app.use("/api/mobile-auth", mobileAuthRouter);

  app.all("/api/auth/*splat", authLimiter, authHandler);

  // Rate limit before auth or body parsing so cheap requests cannot buffer
  // large JSON payloads anonymously.
  app.use(apiLimiter);

  app.use("/api/user/:id", requireAuth, requireSelf, smallJson, router("user", userRouter));
  app.use("/api/food/:id", requireAuth, requireSelf, smallJson, router("food", foodRouter));
  app.use("/api/meal/:id", requireAuth, requireSelf, smallJson, router("meal", mealRouter));
  app.use(
    "/api/consumed/:id",
    requireAuth,
    requireSelf,
    smallJson,
    router("consumed", consumedRouter),
  );
  app.use(
    "/api/history/:id",
    requireAuth,
    requireSelf,
    smallJson,
    router("history", historyRouter),
  );
  app.use("/api/intake/:id", requireAuth, requireSelf, smallJson, router("intake", intakeRouter));
  app.use("/api/load/:id", requireAuth, requireSelf, smallJson, router("load", loadRouter));
  app.use(
    "/api/recipe/:id",
    requireAuth,
    requireSelf,
    largeJson,
    router("recipe", recipeRouter),
  );
  app.use("/api/recipes", requireAuth, router("recipes", recipeDiscoveryRouter));
  app.use("/api/off", requireAuth, router("off", offRouter));

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    // Client errors raised by middleware, e.g. malformed JSON from express.json()
    const status = err?.status ?? err?.statusCode;
    if (typeof status === "number" && status >= 400 && status < 500) {
      return res.status(status).json({ error: err.message });
    }

    console.error("Server error:", err);
    res.status(500).json({ error: "Internal server error" });
  };

  app.use(errorHandler);
  return app;
}
