import "./setup-env.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEnv } from "../src/config/env.js";

const required = {
  DATABASE_URL: "postgres://test:test@127.0.0.1:5432/test",
  BETTER_AUTH_SECRET: "a".repeat(32),
};

test("parseEnv accepts minimal required env and applies AI defaults", () => {
  const result = parseEnv({ ...required });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.LLM_BASE_URL, "https://api.openai.com/v1");
  assert.equal(result.data.LLM_TRANSCRIBE_MODEL, "whisper-1");
  assert.equal(result.data.LLM_API_KEY, undefined);
  assert.equal(result.data.LLM_MODEL, undefined);
  assert.equal(result.data.YTDLP_COOKIES_FILE, undefined);
});

test("parseEnv reads explicit AI env values", () => {
  const result = parseEnv({
    ...required,
    LLM_BASE_URL: "https://llm.example/v1",
    LLM_API_KEY: "key-123",
    LLM_MODEL: "chat-model",
    LLM_TRANSCRIBE_MODEL: "speech-model",
    YTDLP_COOKIES_FILE: "/run/secrets/cookies.txt",
  });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.LLM_BASE_URL, "https://llm.example/v1");
  assert.equal(result.data.LLM_API_KEY, "key-123");
  assert.equal(result.data.LLM_MODEL, "chat-model");
  assert.equal(result.data.LLM_TRANSCRIBE_MODEL, "speech-model");
  assert.equal(result.data.YTDLP_COOKIES_FILE, "/run/secrets/cookies.txt");
});

test("parseEnv treats empty AI env strings as unset", () => {
  const result = parseEnv({
    ...required,
    LLM_BASE_URL: "",
    LLM_API_KEY: "",
    LLM_MODEL: "",
    LLM_TRANSCRIBE_MODEL: "",
    YTDLP_COOKIES_FILE: "",
  });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.LLM_BASE_URL, "https://api.openai.com/v1");
  assert.equal(result.data.LLM_TRANSCRIBE_MODEL, "whisper-1");
  assert.equal(result.data.LLM_API_KEY, undefined);
  assert.equal(result.data.LLM_MODEL, undefined);
  assert.equal(result.data.YTDLP_COOKIES_FILE, undefined);
});

test("parseEnv rejects an invalid LLM_BASE_URL", () => {
  const result = parseEnv({ ...required, LLM_BASE_URL: "not a url" });
  assert.equal(result.success, false);
});

test("parseEnv still rejects missing required env", () => {
  const { DATABASE_URL: _omitted, ...withoutDatabase } = required;
  assert.equal(parseEnv(withoutDatabase).success, false);
});
