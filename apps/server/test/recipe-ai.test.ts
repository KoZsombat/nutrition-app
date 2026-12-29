import "./setup-env.js";
import * as recipeAi from "../src/lib/recipe-ai.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_AI_TEXT_CHARS,
  MAX_AUDIO_BYTES,
  RecipeAiError,
  extractRecipeWithAi,
  resolveAiConfig,
  transcribeAudio,
  type AiConfig,
  type RecipeAiInput,
} from "../src/lib/recipe-ai.js";

const config: AiConfig = {
  baseUrl: "https://llm.example/v1",
  apiKey: "test-key",
  model: "chat-model",
  transcribeModel: "speech-model",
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

function recordingFetch(respond: () => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return respond();
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

function chatResponse(content: string, status = 200) {
  return () =>
    new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
      status,
      headers: { "content-type": "application/json" },
    });
}

function hangingFetch() {
  return (async (_url: string | URL | Request, init?: RequestInit) => {
    const { promise, reject } = Promise.withResolvers<Response>();
    init?.signal?.addEventListener("abort", () =>
      reject(new DOMException("aborted", "AbortError")),
    );
    return promise;
  }) as unknown as typeof fetch;
}

async function assertAiError(promise: Promise<unknown>, status: number) {
  await assert.rejects(
    promise,
    (error) => error instanceof RecipeAiError && error.status === status,
  );
}

test("resolveAiConfig returns null when key or model is missing or blank", () => {
  const base = {
    LLM_BASE_URL: "https://llm.example/v1",
    LLM_API_KEY: "k",
    LLM_MODEL: "m",
    LLM_TRANSCRIBE_MODEL: "w",
  };
  const cases = [
    { ...base, LLM_API_KEY: undefined },
    { ...base, LLM_API_KEY: "" },
    { ...base, LLM_MODEL: undefined },
    { ...base, LLM_MODEL: "   " },
  ];
  for (const env of cases) {
    assert.equal(resolveAiConfig(env as Parameters<typeof resolveAiConfig>[0]), null);
  }
});

test("resolveAiConfig returns the populated config when key and model are set", () => {
  assert.deepEqual(
    resolveAiConfig({
      LLM_BASE_URL: "https://llm.example/v1",
      LLM_API_KEY: "key-123",
      LLM_MODEL: "chat-model",
      LLM_TRANSCRIBE_MODEL: "speech-model",
    }),
    {
      baseUrl: "https://llm.example/v1",
      apiKey: "key-123",
      model: "chat-model",
      transcribeModel: "speech-model",
    },
  );
});

test("exported AI limits match the plan", () => {
  assert.equal(MAX_AI_TEXT_CHARS, 16_000);
  assert.equal(MAX_AUDIO_BYTES, 25 * 1024 * 1024);
});

test("extractRecipeWithAi returns validated fields from a JSON response", async () => {
  const { fetchFn } = recordingFetch(
    chatResponse(
      JSON.stringify({
        title: "Tomato soup",
        description: "Warm soup",
        image: "https://recipes.example/soup.jpg",
        servings: 4,
        ingredients: ["  2 tomatoes  ", "1 onion", "   "],
        steps: ["Chop the vegetables.", "Simmer for 20 minutes."],
      }),
    ),
  );
  const result = await extractRecipeWithAi(input, config, { fetch: fetchFn });
  assert.equal(result.title, "Tomato soup");
  assert.equal(result.description, "Warm soup");
  assert.equal(result.image, "https://recipes.example/soup.jpg");
  assert.equal(result.servings, 4);
  assert.deepEqual(result.ingredients, ["2 tomatoes", "1 onion"]);
  assert.deepEqual(result.steps, ["Chop the vegetables.", "Simmer for 20 minutes."]);
});

test("extractRecipeWithAi accepts a markdown-fenced JSON response", async () => {
  const fenced = "```json\n" + JSON.stringify({ servings: 2, ingredients: ["1 egg"], steps: ["Fry it."] }) + "\n```";
  const { fetchFn } = recordingFetch(chatResponse(fenced));
  const result = await extractRecipeWithAi(input, config, { fetch: fetchFn });
  assert.equal(result.servings, 2);
  assert.deepEqual(result.ingredients, ["1 egg"]);
  assert.deepEqual(result.steps, ["Fry it."]);
});

test("extractRecipeWithAi rejects non-JSON content with 422", async () => {
  const { fetchFn } = recordingFetch(chatResponse("Sorry, I cannot help with that."));
  await assertAiError(extractRecipeWithAi(input, config, { fetch: fetchFn }), 422);
});

test("extractRecipeWithAi rejects a schema-invalid response with 422", async () => {
  const { fetchFn } = recordingFetch(
    chatResponse(JSON.stringify({ ingredients: 42, steps: "not a list" })),
  );
  await assertAiError(extractRecipeWithAi(input, config, { fetch: fetchFn }), 422);
});

test("extractRecipeWithAi maps non-2xx provider responses to 502", async () => {
  for (const status of [429, 500]) {
    const { fetchFn } = recordingFetch(chatResponse("{}", status));
    await assertAiError(extractRecipeWithAi(input, config, { fetch: fetchFn }), 502);
  }
});

test("extractRecipeWithAi maps network failures to 502", async () => {
  const fetchFn = (async () => {
    throw new TypeError("fetch failed");
  }) as unknown as typeof fetch;
  await assertAiError(extractRecipeWithAi(input, config, { fetch: fetchFn }), 502);
});

test("extractRecipeWithAi maps a timed-out request to 504", async () => {
  await assertAiError(
    extractRecipeWithAi(input, config, { fetch: hangingFetch(), timeoutMs: 1 }),
    504,
  );
});

test("extractRecipeWithAi maps an aborted request to 504", async () => {
  const fetchFn = (async () => {
    throw new DOMException("aborted", "AbortError");
  }) as unknown as typeof fetch;
  await assertAiError(extractRecipeWithAi(input, config, { fetch: fetchFn }), 504);
});

test("extractRecipeWithAi posts model, messages and temperature 0 to chat/completions", async () => {
  const { fetchFn, calls } = recordingFetch(chatResponse(JSON.stringify({ ingredients: ["1 egg"] })));
  await extractRecipeWithAi(input, config, { fetch: fetchFn });
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.ok(call);
  assert.equal(call.url, "https://llm.example/v1/chat/completions");
  assert.equal(call.init.method, "POST");
  assert.equal(new Headers(call.init.headers).get("authorization"), "Bearer test-key");
  const body = JSON.parse(String(call.init.body));
  assert.equal(body.model, "chat-model");
  assert.equal(body.temperature, 0);
  assert.ok(Array.isArray(body.messages) && body.messages.length > 0);
  assert.match(JSON.stringify(body.messages), /Tomato soup/);
});

test("extractRecipeWithAi truncates page text to MAX_AI_TEXT_CHARS", async () => {
  const { fetchFn, calls } = recordingFetch(chatResponse(JSON.stringify({ ingredients: ["1 egg"] })));
  await extractRecipeWithAi(
    { ...input, text: "Q".repeat(MAX_AI_TEXT_CHARS) + "TAILMARK" },
    config,
    { fetch: fetchFn },
  );
  const [call] = calls;
  assert.ok(call);
  const sent = String(call.init.body);
  assert.ok(sent.includes("Q".repeat(MAX_AI_TEXT_CHARS)));
  assert.ok(!sent.includes("Q".repeat(MAX_AI_TEXT_CHARS + 1)));
  assert.ok(!sent.includes("TAILMARK"));
});

test("transcribeAudio posts multipart fields to audio/transcriptions and returns trimmed text", async () => {
  const { fetchFn, calls } = recordingFetch(
    () =>
      new Response(JSON.stringify({ text: "  Add two eggs.\n" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
  const text = await transcribeAudio(
    { bytes: new Uint8Array([1, 2, 3]), filename: "audio.mp3", mimeType: "audio/mpeg" },
    config,
    { fetch: fetchFn },
  );
  assert.equal(text, "Add two eggs.");
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.ok(call);
  assert.equal(call.url, "https://llm.example/v1/audio/transcriptions");
  assert.equal(call.init.method, "POST");
  assert.equal(new Headers(call.init.headers).get("authorization"), "Bearer test-key");
  const form = call.init.body as FormData;
  assert.ok(form instanceof FormData);
  assert.equal(form.get("model"), "speech-model");
  assert.equal(form.get("response_format"), "json");
  const file = form.get("file") as File;
  assert.equal(file.name, "audio.mp3");
  assert.equal(file.type, "audio/mpeg");
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), new Uint8Array([1, 2, 3]));
});

test("transcribeAudio rejects oversize audio before calling fetch", async () => {
  const { fetchFn, calls } = recordingFetch(() => new Response("{}"));
  await assertAiError(
    transcribeAudio(
      {
        bytes: new Uint8Array(MAX_AUDIO_BYTES + 1),
        filename: "audio.mp3",
        mimeType: "audio/mpeg",
      },
      config,
      { fetch: fetchFn },
    ),
    422,
  );
  assert.equal(calls.length, 0);
});

test("transcribeAudio rejects an empty transcription with RecipeAiError", async () => {
  const { fetchFn } = recordingFetch(
    () =>
      new Response(JSON.stringify({ text: "   " }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  );
  await assert.rejects(
    transcribeAudio(
      { bytes: new Uint8Array([1]), filename: "audio.mp3", mimeType: "audio/mpeg" },
      config,
      { fetch: fetchFn },
    ),
    (error) => error instanceof RecipeAiError,
  );
});

test("transcribeAudio maps a timed-out request to 504", async () => {
  await assertAiError(
    transcribeAudio(
      { bytes: new Uint8Array([1]), filename: "audio.mp3", mimeType: "audio/mpeg" },
      config,
      { fetch: hangingFetch(), timeoutMs: 1 },
    ),
    504,
  );
});

const inferInput: RecipeAiInput = {
  ...input,
  ingredients: ["2 tomatoes", "1 onion"],
  steps: [],
  text: "Tomatoes and onion, blended.",
};

test("inferRecipeSteps posts model, temperature 0 and the source data to chat/completions", async () => {
  const { fetchFn, calls } = recordingFetch(chatResponse(JSON.stringify({ steps: ["Blend."] })));
  await recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn });
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.ok(call);
  assert.equal(call.url, "https://llm.example/v1/chat/completions");
  assert.equal(call.init.method, "POST");
  assert.equal(new Headers(call.init.headers).get("authorization"), "Bearer test-key");
  const body = JSON.parse(String(call.init.body));
  assert.equal(body.model, "chat-model");
  assert.equal(body.temperature, 0);
  assert.ok(Array.isArray(body.messages) && body.messages.length > 0);
  assert.match(JSON.stringify(body.messages), /Tomato soup/);
  assert.match(JSON.stringify(body.messages), /2 tomatoes/);
});

test("inferRecipeSteps returns the steps array from a steps JSON object", async () => {
  const { fetchFn } = recordingFetch(
    chatResponse(JSON.stringify({ steps: ["Chop the onion.", "Simmer 20 minutes."] })),
  );
  const steps = await recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn });
  assert.deepEqual(steps, ["Chop the onion.", "Simmer 20 minutes."]);
});

test("inferRecipeSteps trims, drops blank steps and dedupes", async () => {
  const { fetchFn } = recordingFetch(
    chatResponse(JSON.stringify({ steps: ["  Chop.  ", "", "   ", "Chop.", "Simmer."] })),
  );
  const steps = await recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn });
  assert.deepEqual(steps, ["Chop.", "Simmer."]);
});

test("inferRecipeSteps caps the list at 60 steps", async () => {
  const many = Array.from({ length: 61 }, (_, i) => `Step ${i + 1}`);
  const { fetchFn } = recordingFetch(chatResponse(JSON.stringify({ steps: many })));
  const steps = await recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn });
  assert.equal(steps.length, 60);
  assert.equal(steps[59], "Step 60");
});

test("inferRecipeSteps truncates each step to 2000 characters", async () => {
  const { fetchFn } = recordingFetch(
    chatResponse(JSON.stringify({ steps: ["S".repeat(2500)] })),
  );
  const steps = await recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn });
  assert.equal(steps.length, 1);
  assert.equal(steps[0]?.length, 2000);
});

test("inferRecipeSteps accepts a markdown-fenced JSON response", async () => {
  const fenced = "```json\n" + JSON.stringify({ steps: ["Fry it."] }) + "\n```";
  const { fetchFn } = recordingFetch(chatResponse(fenced));
  const steps = await recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn });
  assert.deepEqual(steps, ["Fry it."]);
});

test("inferRecipeSteps returns an empty list for an empty steps array", async () => {
  const { fetchFn } = recordingFetch(chatResponse(JSON.stringify({ steps: [] })));
  const steps = await recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn });
  assert.deepEqual(steps, []);
});

test("inferRecipeSteps rejects non-JSON chat content with 422", async () => {
  const { fetchFn } = recordingFetch(chatResponse("I cannot infer steps."));
  await assertAiError(recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn }), 422);
});

test("inferRecipeSteps rejects a non-JSON envelope with 422", async () => {
  const { fetchFn } = recordingFetch(() => new Response("<html>oops</html>", { status: 200 }));
  await assertAiError(recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn }), 422);
});

test("inferRecipeSteps rejects a response without a steps array with 422", async () => {
  for (const content of [JSON.stringify({ ingredients: ["1 egg"] }), JSON.stringify({ steps: "Chop" })]) {
    const { fetchFn } = recordingFetch(chatResponse(content));
    await assertAiError(recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn }), 422);
  }
});

test("inferRecipeSteps maps non-2xx provider responses to 502", async () => {
  for (const status of [429, 500]) {
    const { fetchFn } = recordingFetch(chatResponse("{}", status));
    await assertAiError(recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn }), 502);
  }
});

test("inferRecipeSteps maps network failures to 502", async () => {
  const fetchFn = (async () => {
    throw new TypeError("fetch failed");
  }) as unknown as typeof fetch;
  await assertAiError(recipeAi.inferRecipeSteps(inferInput, config, { fetch: fetchFn }), 502);
});

test("inferRecipeSteps maps a timed-out request to 504", async () => {
  await assertAiError(
    recipeAi.inferRecipeSteps(inferInput, config, { fetch: hangingFetch(), timeoutMs: 1 }),
    504,
  );
});
