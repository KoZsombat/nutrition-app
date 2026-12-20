import express from "express";
import { fromNodeHeaders } from "better-auth/node";
import { env } from "../config/env.js";
import { auth } from "../lib/auth.js";
import { createMobileAuthCode, redeemMobileAuthCode } from "../lib/mobile-auth.js";

export const MOBILE_AUTH_SCHEME = "dev.kozsombat.nutrition";

function appRedirect(params: Record<string, string>) {
  return `${MOBILE_AUTH_SCHEME}://auth?${new URLSearchParams(params)}`;
}

function escapeAttr(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function returnPage(href: string, message: string, action: string) {
  const safeHref = escapeAttr(href);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nutrition App</title>
</head>
<body style="font-family: system-ui, sans-serif; padding: 24px; max-width: 32rem; margin: 0 auto;">
<p>${message}</p>
<p><a href="${safeHref}" style="display: inline-block; padding: 12px 20px; border-radius: 10px; background: #2563eb; color: #fff; text-decoration: none; font-weight: 600;">${action}</a></p>
</body>
</html>`;
}

export const mobileAuthRouter = express.Router();

// Google OAuth completes in the system browser. Better Auth sets the browser
// session cookie there, then redirects here so we can hand a short-lived,
// single-use code back to the native app. Chrome can block automatic redirects
// to a custom scheme without a user gesture, so render a link to tap instead.
mobileAuthRouter.get("/finish", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) {
    return res
      .status(200)
      .type("html")
      .send(
        returnPage(
          appRedirect({ error: "not_authenticated" }),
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
          "Sign-in did not create a browser session.",
          "Return to Nutrition App",
        ),
      );
  }
  return res
    .status(200)
    .type("html")
    .send(
      returnPage(
        appRedirect({ code }),
        "You are signed in. Tap below to return to the Nutrition App.",
        "Open Nutrition App",
      ),
    );
});

// The app exchanges the code for the same session cookie inside its WebView.
mobileAuthRouter.get("/exchange", (req, res) => {
  res.set("Cache-Control", "no-store");
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const cookie = code ? redeemMobileAuthCode(code) : null;
  if (!cookie) return res.status(400).json({ error: "Invalid or expired code" });

  const secure = env.BETTER_AUTH_URL.startsWith("https://");
  const attributes = `Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure ? "; Secure" : ""}`;
  for (const pair of cookie.split("; ")) {
    res.append("Set-Cookie", `${pair}; ${attributes}`);
  }
  return res.status(200).json({ ok: true });
});
