import dotenv from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// Repo root .env, resolved from this file so it works from any cwd
dotenv.config({
  path: resolve(fileURLToPath(import.meta.url), "../../../../../.env"),
  quiet: true,
});

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  FRONTEND_URL: z.url().default("http://localhost:5173"),

  DATABASE_URL: z.string().min(1),

  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().default("http://localhost:3000"),

  SMTP_HOST: z.string().min(1).default("localhost"),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_SECURE: z.stringbool().default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().min(1).default("Nutrition App <no-reply@nutrition.local>"),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  LLM_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.url().default("https://api.openai.com/v1"),
  ),
  LLM_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  LLM_MODEL: z.preprocess(emptyToUndefined, z.string().optional()),
  LLM_TRANSCRIBE_MODEL: z.preprocess(
    emptyToUndefined,
    z.string().min(1).default("whisper-1"),
  ),
  LLM_TRANSCRIBE_BASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  LLM_TRANSCRIBE_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  YTDLP_COOKIES_FILE: z.preprocess(emptyToUndefined, z.string().optional()),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv): z.ZodSafeParseResult<Env> {
  return envSchema.safeParse(raw);
}

const parsed = parseEnv(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
