import express from "express";
import { fromNodeHeaders } from "better-auth/node";
import { env } from "../config/env.js";
import { auth } from "../lib/auth.js";
import { createMobileAuthCode, redeemMobileAuthCode } from "../lib/mobile-auth.js";

export const MOBILE_AUTH_SCHEME = "dev.kozsombat.nutrition";

function appRedirect(params: Record<string, string>) {
  return `${MOBILE_AUTH_SCHEME}://auth?${new URLSearchParams(params)}`;
}

export const mobileAuthRouter = express.Router();

// Google OAuth completes in the system browser. Better Auth sets the browser
// session cookie there, then redirects here so we can hand a short-lived,
// single-use code back to the native app.
mobileAuthRouter.get("/finish", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) return res.redirect(302, appRedirect({ error: "not_authenticated" }));

  const code = createMobileAuthCode(req.headers.cookie);
  if (!code) return res.redirect(302, appRedirect({ error: "missing_session_cookie" }));
  return res.redirect(302, appRedirect({ code }));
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
