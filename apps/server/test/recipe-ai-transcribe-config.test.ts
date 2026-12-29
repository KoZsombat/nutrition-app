import "./setup-env.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEnv } from "../src/config/env.js";
import {
  extractRecipeWithAi,
  resolveAiConfig,
  transcribeAudio,
  type AiConfig,
  type AudioInput,
  type RecipeAiInput,
} from "../src/lib/recipe-ai.js";

const required = {
  DATABASE_URL: "postgres://test:test@127.0.0.1:5432/test",
  BETTER_AUTH_SECRET: "a".repeat(32),
};

const chatConfig: AiConfig = {
  baseUrl: "https://llm.example/v1",
  apiKey: "chat-key",
  model: "chat-model",
  transcribeModel: "speech-model",
};

const overrideConfig: AiConfig = {
  ...chatConfig,
  transcribeBaseUrl: "https://transcribe.example/v1",
  transcribeApiKey: "transcribe-key",
};

const audio: AudioInput = {
  bytes: new Uint8Array([1, 2, 3]),
  filename: "clip.m4a",
  mimeType: "audio/mp4",
};

const input: RecipeAiInput = {
  url: "https://recipes.example/soup",
  title: "Tomato soup",
  description: "Warm soup",
  image: null,
  ingredients: [],
  steps: [],
  text: "Tomatoes, onion, simmer 20 minutes.",
};

type Call = { url: string; init: RequestInit };

function recordingFetch(body: string) {
  const calls: Call[] = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(body, {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

const chatBody = JSON.stringify({
  choices: [
    {
      message: {
        content: JSON.stringify({
          title: "Tomato soup",
          description: null,
          image: null,
          servings: null,
          ingredients: [],
          steps: [],
        }),
      },
    },
  ],
});

function authOf(call: Call | undefined): string | undefined {
  const headers = call?.init.headers as Record<string, string> | undefined;
  return headers?.authorization;
}

test("parseEnv reads explicit transcription credentials", () => {
  const result = parseEnv({
    ...required,
    LLM_TRANSCRIBE_BASE_URL: "https://transcribe.example/v1",
    LLM_TRANSCRIBE_API_KEY: "transcribe-key",
  });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.LLM_TRANSCRIBE_BASE_URL, "https://transcribe.example/v1");
  assert.equal(result.data.LLM_TRANSCRIBE_API_KEY, "transcribe-key");
});

test("parseEnv treats blank or whitespace transcription credentials as unset", () => {
  const result = parseEnv({
    ...required,
    LLM_TRANSCRIBE_BASE_URL: "   ",
    LLM_TRANSCRIBE_API_KEY: "",
  });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.LLM_TRANSCRIBE_BASE_URL, undefined);
  assert.equal(result.data.LLM_TRANSCRIBE_API_KEY, undefined);
});

test("parseEnv leaves transcription credentials undefined when missing", () => {
  const result = parseEnv({ ...required });
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.LLM_TRANSCRIBE_BASE_URL, undefined);
  assert.equal(result.data.LLM_TRANSCRIBE_API_KEY, undefined);
});

test("resolveAiConfig includes transcription overrides when non-blank", () => {
  const config = resolveAiConfig({
    LLM_BASE_URL: "https://llm.example/v1",
    LLM_API_KEY: "chat-key",
    LLM_MODEL: "chat-model",
    LLM_TRANSCRIBE_MODEL: "speech-model",
    LLM_TRANSCRIBE_BASE_URL: "https://transcribe.example/v1",
    LLM_TRANSCRIBE_API_KEY: "transcribe-key",
  });
  assert.ok(config);
  if (!config) return;
  assert.equal(config.transcribeBaseUrl, "https://transcribe.example/v1");
  assert.equal(config.transcribeApiKey, "transcribe-key");
  assert.equal(config.baseUrl, "https://llm.example/v1");
  assert.equal(config.apiKey, "chat-key");
});

test("resolveAiConfig leaves transcription overrides unset when blank or missing", () => {
  const blank = resolveAiConfig({
    LLM_BASE_URL: "https://llm.example/v1",
    LLM_API_KEY: "chat-key",
    LLM_MODEL: "chat-model",
    LLM_TRANSCRIBE_MODEL: "speech-model",
    LLM_TRANSCRIBE_BASE_URL: " ",
    LLM_TRANSCRIBE_API_KEY: "",
  });
  const missing = resolveAiConfig({
    LLM_BASE_URL: "https://llm.example/v1",
    LLM_API_KEY: "chat-key",
    LLM_MODEL: "chat-model",
    LLM_TRANSCRIBE_MODEL: "speech-model",
  });
  for (const config of [blank, missing]) {
    assert.ok(config);
    if (!config) return;
    assert.equal(config.transcribeBaseUrl, undefined);
    assert.equal(config.transcribeApiKey, undefined);
    const { transcribeBaseUrl: _url, transcribeApiKey: _key, ...rest } = config;
    assert.deepEqual(rest, {
      baseUrl: "https://llm.example/v1",
      apiKey: "chat-key",
      model: "chat-model",
      transcribeModel: "speech-model",
    });
  }
});

test("transcribeAudio posts to the override base URL with the override key", async () => {
  const { fetchFn, calls } = recordingFetch(JSON.stringify({ text: "spoken words" }));
  const text = await transcribeAudio(audio, overrideConfig, { fetch: fetchFn });

  assert.equal(text, "spoken words");
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, "https://transcribe.example/v1/audio/transcriptions");
  assert.equal(authOf(calls[0]), "Bearer transcribe-key");

  const form = calls[0]?.init.body;
  assert.ok(form instanceof FormData);
  if (!(form instanceof FormData)) return;
  assert.equal(form.get("model"), "speech-model");
  assert.equal(form.get("response_format"), "json");
  const file = form.get("file");
  assert.ok(file instanceof File);
  if (!(file instanceof File)) return;
  assert.equal(file.name, "clip.m4a");
  assert.equal(file.type, "audio/mp4");
});

test("transcribeAudio falls back to the chat base URL and key when overrides are absent", async () => {
  const { fetchFn, calls } = recordingFetch(JSON.stringify({ text: "spoken words" }));
  await transcribeAudio(audio, chatConfig, { fetch: fetchFn });

  assert.equal(calls[0]?.url, "https://llm.example/v1/audio/transcriptions");
  assert.equal(authOf(calls[0]), "Bearer chat-key");
});

test("extractRecipeWithAi keeps using the chat base URL and key when overrides are present", async () => {
  const { fetchFn, calls } = recordingFetch(chatBody);
  await extractRecipeWithAi(input, overrideConfig, { fetch: fetchFn });

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.url, "https://llm.example/v1/chat/completions");
  assert.equal(authOf(calls[0]), "Bearer chat-key");
});
