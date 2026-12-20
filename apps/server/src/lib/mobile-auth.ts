import { randomBytes } from "node:crypto";

export const MOBILE_AUTH_CODE_TTL_MS = 5 * 60 * 1000;

type MobileAuthEntry = {
  cookie: string;
  expiresAt: number;
};

const codes = new Map<string, MobileAuthEntry>();

// Keep only the Better Auth session token cookies; no other browser cookies
// should be carried into the app's WebView.
export function pickSessionCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  const kept = cookieHeader
    .split(";")
    .map((pair) => pair.trim())
    .filter((pair) => {
      const separator = pair.indexOf("=");
      if (separator <= 0) return false;
      const name = pair.slice(0, separator).trim();
      return /^(?:__Secure-|__Host-)?better-auth\.session_token(?:\.\d+)?$/.test(name);
    });
  return kept.length > 0 ? kept.join("; ") : null;
}

export function createMobileAuthCode(cookieHeader: string | undefined): string | null {
  const cookie = pickSessionCookie(cookieHeader);
  if (!cookie) return null;
  pruneExpired();
  const code = randomBytes(24).toString("base64url");
  codes.set(code, { cookie, expiresAt: Date.now() + MOBILE_AUTH_CODE_TTL_MS });
  return code;
}

export function redeemMobileAuthCode(code: string): string | null {
  pruneExpired();
  const entry = codes.get(code);
  if (!entry) return null;
  codes.delete(code);
  return entry.cookie;
}

function pruneExpired() {
  const now = Date.now();
  for (const [code, entry] of codes) {
    if (entry.expiresAt <= now) codes.delete(code);
  }
}

export function clearMobileAuthCodes() {
  codes.clear();
}
