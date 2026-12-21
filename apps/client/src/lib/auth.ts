import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import { clearCachedSession } from "./session-cache";

// Dev: the API runs on its own port (VITE_API_URL). Production: same origin, under /api
export const API_URL = import.meta.env.VITE_API_URL || window.location.origin;
const isNativeShell =
  typeof window !== "undefined" &&
  Boolean(
    (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
  );
// Native bundled app runs at https://localhost; links/emails must use the API origin.
export const CLIENT_URL = isNativeShell ? API_URL : window.location.origin;

export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    inferAdditionalFields({
      user: {
        nationality: { type: "string", required: false },
      },
    }),
  ],
});

export const {
  signIn,
  signUp,
  useSession,
  requestPasswordReset,
  resetPassword,
  sendVerificationEmail,
} = authClient;

export async function signOut() {
  await authClient.signOut();
  clearCachedSession();
}
