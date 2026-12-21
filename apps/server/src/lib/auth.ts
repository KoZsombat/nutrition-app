import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { env } from "../config/env.js";
import { MOBILE_APP_ORIGINS } from "./mobile-origins.js";
import { db } from "../db/index.js";
import * as schema from "../db/schema.js";
import { sendPasswordResetMail, sendVerificationMail } from "./mailer.js";

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.FRONTEND_URL, ...MOBILE_APP_ORIGINS],
  advanced: {
    // The bundled Capacitor app is at https://localhost and calls the HTTPS API
    // cross-origin; production cookies must be SameSite=None; Secure.
    defaultCookieAttributes: env.BETTER_AUTH_URL.startsWith("https://")
      ? { sameSite: "none", secure: true }
      : {},
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    // Not awaited to avoid leaking timing information about existing accounts
    sendResetPassword: async ({ user, url }) => {
      void sendPasswordResetMail(user, url);
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      void sendVerificationMail(user, url);
    },
  },
  socialProviders:
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : {},
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await db
            .insert(schema.nutValues)
            .values({ userId: user.id })
            .onConflictDoNothing();
          await db
            .insert(schema.waterIntake)
            .values({ userId: user.id })
            .onConflictDoNothing();
          await db
            .insert(schema.creatineIntake)
            .values({ userId: user.id })
            .onConflictDoNothing();
        },
      },
    },
  },
  user: {
    additionalFields: {
      nationality: {
        type: "string",
        required: false,
        defaultValue: "United States",
      },
    },
  },
});
