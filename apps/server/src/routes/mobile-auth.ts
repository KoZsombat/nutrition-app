import express from "express";
import { fromNodeHeaders } from "better-auth/node";
import { env } from "../config/env.js";
import { auth } from "../lib/auth.js";
import {
  consumeMobileAuthCookie,
  createMobileAuthCode,
  ensureMobileAuthRequest,
  isValidMobileAuthRequest,
  redeemMobileAuthCode,
  storeMobileAuthCookie,
} from "../lib/mobile-auth.js";

export const MOBILE_AUTH_SCHEME = "dev.kozsombat.nutrition";

function appRedirect(params: Record<string, string>) {
  return `${MOBILE_AUTH_SCHEME}://auth?${new URLSearchParams(params)}`;
}

function appIntent(params: Record<string, string>) {
  const query = new URLSearchParams(params).toString();
  return `intent://auth?${query}#Intent;scheme=${MOBILE_AUTH_SCHEME};package=${MOBILE_AUTH_SCHEME};end`;
}

function escapeAttr(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

const stats = {
  finish: 0,
  finishSession: 0,
  exchangeOk: 0,
  exchangeFail: 0,
};

function returnPage(
  href: string | null,
  directHref: string | null,
  message: string,
  action: string,
) {
  const button =
    href && action
      ? `<p><a href="${escapeAttr(href)}" style="display: inline-block; padding: 12px 20px; border-radius: 10px; background: #2563eb; color: #fff; text-decoration: none; font-weight: 600;">${action}</a></p>`
      : "";
  const fallback = directHref
    ? `<p style="margin-top: 16px;"><a href="${escapeAttr(directHref)}" style="color: inherit;">Open with app link</a></p>`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nutrition App</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px; max-width: 32rem; margin: 0 auto;">
<p>${message}</p>
${button}
${fallback}
</body>
</html>`;
}

export const mobileAuthRouter = express.Router();

// The system browser hits this endpoint directly. We call Better Auth's
// sign-in/social endpoint server-side, forward its Set-Cookie (OAuth state)
// to the browser response, and redirect to Google. No page JS required.
mobileAuthRouter.get("/start", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const request = typeof req.query.request === "string" ? req.query.request : "";
  if (!isValidMobileAuthRequest(request)) {
    return res.status(400).json({ error: "Invalid request id" });
  }
  ensureMobileAuthRequest(request);
  const finish = `${env.BETTER_AUTH_URL}/api/mobile-auth/finish?request=${encodeURIComponent(request)}`;

  const authResponse = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-in/social`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: env.FRONTEND_URL,
        cookie: req.headers.cookie ?? "",
      },
      body: JSON.stringify({
        provider: "google",
        callbackURL: finish,
        errorCallbackURL: finish,
        disableRedirect: true,
      }),
    }),
  );
  const data = (await authResponse.json().catch(() => null)) as
    | { url?: string; message?: string; error?: string }
    | null;
  const setCookies =
    typeof authResponse.headers.getSetCookie === "function"
      ? authResponse.headers.getSetCookie()
      : [];
  for (const cookie of setCookies) res.append("Set-Cookie", cookie);
  if (!authResponse.ok || !data?.url) {
    return res.status(502).json({ error: data?.message ?? data?.error ?? "Could not start Google sign-in" });
  }
  return res.redirect(302, data.url);
});

// Google OAuth completes in the system browser. Better Auth sets the browser
// session cookie there, then redirects here so we can hand a short-lived,
// single-use code back to the native app. Chrome can block automatic redirects
// to a custom scheme without a user gesture, so render a link to tap instead.
mobileAuthRouter.get("/finish", async (req, res) => {
  res.set("Cache-Control", "no-store");
  stats.finish += 1;
  const request = typeof req.query.request === "string" ? req.query.request : "";
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) {
    return res
      .status(200)
      .type("html")
      .send(
        returnPage(
          appRedirect({ error: "not_authenticated" }),
          null,
          "Sign-in did not create a browser session.",
          "Return to Nutrition App",
        ),
      );
  }

  const code = createMobileAuthCode(req.headers.cookie);
  if (!code) {
    return res
      .status(200)
      .type("html")
      .send(
        returnPage(
          appRedirect({ error: "missing_session_cookie" }),
          null,
          "Sign-in did not create a browser session.",
          "Return to Nutrition App",
        ),
      );
  }
  stats.finishSession += 1;
  if (isValidMobileAuthRequest(request)) {
    storeMobileAuthCookie(request, req.headers.cookie);
    return res
      .status(200)
      .type("html")
      .send(
        returnPage(
          null,
          null,
          "You are signed in. Close this tab and switch back to the Nutrition App.",
          "",
        ),
      );
  }
  const params = { code };
  return res
    .status(200)
    .type("html")
    .send(
      returnPage(
        appIntent(params),
        appRedirect(params),
        "You are signed in. Tap below to return to the Nutrition App.",
        "Open Nutrition App",
      ),
    );
});

// The app polls this while the browser completes OAuth; once the browser
// session cookie is stored for its request id, it is consumed here and set
// as a first-party cookie in the app WebView.
mobileAuthRouter.get("/poll", (req, res) => {
  res.set("Cache-Control", "no-store");
  const request = typeof req.query.request === "string" ? req.query.request : "";
  if (!isValidMobileAuthRequest(request)) {
    return res.status(400).json({ error: "Invalid request id" });
  }
  const cookie = consumeMobileAuthCookie(request);
  if (!cookie) return res.status(202).json({ pending: true });
  writeSessionCookie(res, cookie);
  return res.status(200).json({ ok: true });
});

mobileAuthRouter.get("/status", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json(stats);
});

// The app exchanges the code for the same session cookie inside its WebView.
mobileAuthRouter.get("/exchange", (req, res) => {
  res.set("Cache-Control", "no-store");
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const cookie = code ? redeemMobileAuthCode(code) : null;
  if (!cookie) {
    stats.exchangeFail += 1;
    return res.status(400).json({ error: "Invalid or expired code" });
  }
  stats.exchangeOk += 1;

  writeSessionCookie(res, cookie);
  return res.status(200).json({ ok: true });
});

function writeSessionCookie(res: express.Response, cookie: string) {
  // The bundled native app fetches this cross-origin from https://localhost,
  // so the session cookie must be SameSite=None; Secure in production.
  const secure = env.BETTER_AUTH_URL.startsWith("https://");
  const attributes = `Path=/; HttpOnly; Max-Age=604800; SameSite=${secure ? "None; Secure" : "Lax"}`;
  for (const pair of cookie.split("; ")) {
    res.append("Set-Cookie", `${pair}; ${attributes}`);
  }
}
