import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { test } from "node:test";
import {
  importRecipeFromUrl,
  pinnedRequest,
  RecipeImportError,
  type PageRequest,
  type PublicLookup,
  type RecipeImportDeps,
} from "../src/lib/recipe-import.js";
import type { AiConfig, AudioInput, RecipeAiInput, RecipeExtraction } from "../src/lib/recipe-ai.js";
import { RecipeAiError } from "../src/lib/recipe-ai.js";
import { RecipeMediaError, type MediaOptions, type VideoInfo } from "../src/lib/recipe-media.js";

const BASE_WARNING_EMPTY = "We couldn't find a recipe in that link. Fill in the details below.";
const BASE_WARNING_PARTIAL = "We only found part of the recipe. Check the details before saving.";
const NOT_CONFIGURED = " Automatic recipe extraction is not configured on this server.";
const GENERIC_CAUSE = " Automatic extraction couldn't read that link.";
const VIDEO_CAUSE =
  " Automatic video extraction couldn't read that post; it may be private or need cookies.";
const PLATFORM_MESSAGE = "Couldn't read that video. It may be private or need cookies.";
const COOKIES = "/run/secrets/ytdlp-cookies.txt";
const GENERIC_STEP = "Prepare this recipe using the listed ingredients and your preferred cooking method.";
const INFERRED_WARNING = "Some steps were inferred from the available details. Review them before saving.";
const GENERIC_WARNING = "Steps were guessed as a fallback. Review them before saving.";

const aiConfig: AiConfig = {
  baseUrl: "https://llm.example/v1",
  apiKey: "test-key",
  model: "test-model",
  transcribeModel: "test-transcribe",
};

const publicLookup: PublicLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const privateLookup: PublicLookup = async () => [{ address: "10.0.0.8", family: 4 }];

// Real pinned fetch; only the dialled address is redirected to the local fixture server.
const dialLocal: PageRequest = (url, _addresses, signal) =>
  pinnedRequest(url, [{ address: "127.0.0.1", family: 4 }], signal);

function ingredientsOnly(ingredients: string[]): RecipeExtraction {
  return { ...emptyExtraction, ingredients };
}

const emptyExtraction: RecipeExtraction = {
  title: null,
  description: null,
  image: null,
  servings: null,
  ingredients: [],
  steps: [],
};

function spy<A extends unknown[], R>(impl: (...args: A) => R) {
  const calls: A[] = [];
  const fn = (...args: A): R => {
    calls.push(args);
    return impl(...args);
  };
  return { fn, calls };
}

function recipeLd(overrides: Record<string, unknown> = {}) {
  return {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: "Lemon Pancakes",
    description: "Fluffy pancakes",
    recipeIngredient: ["1 cup flour"],
    recipeInstructions: ["Mix the flour", "Cook"],
    ...overrides,
  };
}

function page(head: string, body: string): string {
  return `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;
}

function jsonLdPage(ld: Record<string, unknown>, body = "<p>Pancakes for breakfast.</p>") {
  return page(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`, body);
}

// A page with no recipe markup at all: no title, no description, no JSON-LD.
const bareVideoPage = page("", "<p>Watch me</p>");
const bareLinkPage = page("<title>Holiday photos</title>", "<p>Our trip to the lake.</p>");

async function startSite(html: string): Promise<{ port: number; close: () => Promise<void> }> {
  const server: Server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  });
  const listening = Promise.withResolvers<void>();
  server.listen(0, "127.0.0.1", () => listening.resolve());
  await listening.promise;
  const address = server.address();
  if (!address || typeof address !== "object") throw new Error("fixture server has no port");
  return {
    port: address.port,
    close: () => {
      const closed = Promise.withResolvers<void>();
      server.close((error) => (error ? closed.reject(error) : closed.resolve()));
      return closed.promise;
    },
  };
}

const linkUrl = (port: number) => `http://recipes.example:${port}/recipe`;
const videoUrl = (port: number) => `http://www.youtube.com:${port}/watch?v=abc123`;

function mediaSpies(overrides: { loadVideoInfo?: RecipeImportDeps["loadVideoInfo"]; downloadAudio?: RecipeImportDeps["downloadAudio"] } = {}) {
  const loadVideoInfo = spy(
    overrides.loadVideoInfo ??
      (async (): Promise<VideoInfo> => ({
        title: null,
        description: null,
        subtitleText: null,
        thumbnail: null,
        durationSeconds: null,
      })),
  );
  const downloadAudio = spy(
    overrides.downloadAudio ??
      (async (): Promise<AudioInput> => {
        throw new RecipeMediaError(PLATFORM_MESSAGE, 422);
      }),
  );
  return { loadVideoInfo, downloadAudio };
}

test("complete JSON-LD on a link returns the parsed draft with zero AI or media calls", async () => {
  const site = await startSite(jsonLdPage(recipeLd()));
  try {
    const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
    const transcribe = spy(async () => "unused");
    const media = mediaSpies();

    const draft = await importRecipeFromUrl(linkUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      cookiesFile: COOKIES,
      extractRecipe: extract.fn,
      transcribe: transcribe.fn,
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
    });

    assert.equal(draft.title, "Lemon Pancakes");
    assert.deepEqual(draft.ingredients, ["1 cup flour"]);
    assert.deepEqual(draft.steps, ["Mix the flour", "Cook"]);
    assert.equal(draft.sourceType, "link");
    assert.equal(draft.warning, null);
    assert.equal(extract.calls.length, 0);
    assert.equal(transcribe.calls.length, 0);
    assert.equal(media.loadVideoInfo.calls.length, 0);
    assert.equal(media.downloadAudio.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("complete JSON-LD on a known video host returns the draft with zero AI or media calls", async () => {
  const site = await startSite(jsonLdPage(recipeLd()));
  try {
    const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
    const media = mediaSpies();

    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      cookiesFile: COOKIES,
      extractRecipe: extract.fn,
      transcribe: async () => "unused",
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
    });

    assert.equal(draft.sourceType, "video");
    assert.deepEqual(draft.ingredients, ["1 cup flour"]);
    assert.deepEqual(draft.steps, ["Mix the flour", "Cook"]);
    assert.equal(draft.warning, null);
    assert.equal(extract.calls.length, 0);
    assert.equal(media.loadVideoInfo.calls.length, 0);
    assert.equal(media.downloadAudio.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("partial link page with AI: parser fields win and AI fills the gaps", async () => {
  const site = await startSite(
    jsonLdPage(
      {
        "@type": "Recipe",
        name: "Tomato Soup",
        description: "Parser description",
        recipeIngredient: ["2 tomatoes"],
      },
      "<p>Simmer tomatoes slowly until soft.</p>",
    ),
  );
  try {
    const extract = spy(
      async (_input: RecipeAiInput, _config: AiConfig): Promise<RecipeExtraction> => ({
        title: "AI Title",
        description: "AI description",
        image: "https://cdn.recipes.example/ai.jpg",
        servings: 2,
        ingredients: ["AI ingredient"],
        steps: ["Simmer", "Serve"],
      }),
    );
    const media = mediaSpies();

    const draft = await importRecipeFromUrl(linkUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: extract.fn,
      transcribe: async () => "unused",
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
    });

    assert.equal(extract.calls.length, 1);
    const [input, config] = extract.calls[0] ?? [];
    assert.equal(config, aiConfig);
    assert.ok(input?.text.includes("Simmer tomatoes slowly until soft."));

    assert.equal(draft.title, "Tomato Soup");
    assert.equal(draft.description, "Parser description");
    assert.equal(draft.image, "https://cdn.recipes.example/ai.jpg");
    assert.equal(draft.servings, 2);
    assert.deepEqual(draft.ingredients, ["2 tomatoes"]);
    assert.deepEqual(draft.steps, ["Simmer", "Serve"]);
    assert.equal(draft.warning, null);
    assert.equal(media.loadVideoInfo.calls.length, 0);
    assert.equal(media.downloadAudio.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("AI replaces the fallback title when the page has none", async () => {
  const site = await startSite(page("", "<p>Ingredients: 1 egg. Method: cook it.</p>"));
  try {
    const extract = spy(
      async (): Promise<RecipeExtraction> => ({
        ...emptyExtraction,
        title: "Fried Egg",
        ingredients: ["1 egg"],
        steps: ["Cook it"],
      }),
    );

    const draft = await importRecipeFromUrl(linkUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: extract.fn,
      transcribe: async () => "unused",
      loadVideoInfo: mediaSpies().loadVideoInfo.fn,
      downloadAudio: mediaSpies().downloadAudio.fn,
    });

    assert.equal(draft.title, "Fried Egg");
    assert.deepEqual(draft.ingredients, ["1 egg"]);
    assert.deepEqual(draft.steps, ["Cook it"]);
    assert.equal(draft.warning, null);
  } finally {
    await site.close();
  }
});

test("link with no recipe and empty AI result keeps the empty-recipe warning without a cause line", async () => {
  const site = await startSite(bareLinkPage);
  try {
    const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
    const media = mediaSpies();

    const draft = await importRecipeFromUrl(linkUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: extract.fn,
      transcribe: async () => "unused",
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
    });

    assert.equal(extract.calls.length, 1);
    assert.equal(draft.warning, BASE_WARNING_EMPTY);
    assert.equal(media.loadVideoInfo.calls.length, 0);
    assert.equal(media.downloadAudio.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("partial link with empty AI result keeps the partial warning, leaves steps empty and never adds the generic step", async () => {
  const site = await startSite(
    jsonLdPage({ "@type": "Recipe", name: "Tomato Soup", recipeIngredient: ["2 tomatoes"] }),
  );
  try {
    const media = mediaSpies();
    const inferred = spy(async (_input: RecipeAiInput, _config: AiConfig): Promise<string[]> => []);
    const draft = await importRecipeFromUrl(linkUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: async () => emptyExtraction,
      transcribe: async () => "unused",
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.deepEqual(draft.ingredients, ["2 tomatoes"]);
    assert.deepEqual(draft.steps, []);
    assert.equal(inferred.calls.length, 1);
    assert.equal(draft.warning, BASE_WARNING_PARTIAL);
    assert.equal(media.loadVideoInfo.calls.length, 0);
    assert.equal(media.downloadAudio.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("AI failure on a link adds the generic cause line and does not throw", async () => {
  const site = await startSite(bareLinkPage);
  try {
    const media = mediaSpies();
    const draft = await importRecipeFromUrl(linkUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: async () => {
        throw new RecipeAiError("The AI service returned an error.", 502);
      },
      transcribe: async () => "unused",
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
    });

    assert.equal(draft.warning, BASE_WARNING_EMPTY + GENERIC_CAUSE);
    assert.equal(media.loadVideoInfo.calls.length, 0);
    assert.equal(media.downloadAudio.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("missing AI config degrades links to the deterministic draft with zero AI or media calls", async () => {
  const partialSite = await startSite(
    jsonLdPage({ "@type": "Recipe", name: "Tomato Soup", recipeIngredient: ["2 tomatoes"] }),
  );
  const emptySite = await startSite(bareLinkPage);
  try {
    for (const [site, expected] of [
      [partialSite, BASE_WARNING_PARTIAL],
      [emptySite, BASE_WARNING_EMPTY],
    ] as const) {
      const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
      const transcribe = spy(async () => "unused");
      const media = mediaSpies();
      const inferred = spy(async (): Promise<string[]> => ["Unused step."]);

      const draft = await importRecipeFromUrl(linkUrl(site.port), {
        lookup: publicLookup,
        request: dialLocal,
        aiConfig: null,
        extractRecipe: extract.fn,
        transcribe: transcribe.fn,
        loadVideoInfo: media.loadVideoInfo.fn,
        downloadAudio: media.downloadAudio.fn,
        inferSteps: inferred.fn,
      });

      assert.equal(draft.warning, expected + NOT_CONFIGURED);
      assert.ok(!draft.steps.includes(GENERIC_STEP));
      assert.equal(extract.calls.length, 0);
      assert.equal(transcribe.calls.length, 0);
      assert.equal(inferred.calls.length, 0);
      assert.equal(media.loadVideoInfo.calls.length, 0);
      assert.equal(media.downloadAudio.calls.length, 0);
    }
  } finally {
    await partialSite.close();
    await emptySite.close();
  }
});

test("video metadata fills title, description and thumbnail and completes the recipe with zero audio calls", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const extract = spy(
      async (_input: RecipeAiInput, _config: AiConfig): Promise<RecipeExtraction> => ({
        ...emptyExtraction,
        ingredients: ["1 cup flour"],
        steps: ["Mix the flour"],
      }),
    );
    const media = mediaSpies({
      loadVideoInfo: async () => ({
        title: "Pancakes",
        description: "Serves 2",
        subtitleText: "Mix the flour well",
        thumbnail: "https://i.ytimg.example/thumb.jpg",
        durationSeconds: 120,
      }),
    });
    const transcribe = spy(async () => "unused");

    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      cookiesFile: COOKIES,
      extractRecipe: extract.fn,
      transcribe: transcribe.fn,
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
    });

    assert.equal(media.loadVideoInfo.calls.length, 1);
    const [, loadOptions] = media.loadVideoInfo.calls[0] ?? [];
    assert.equal((loadOptions as MediaOptions | undefined)?.cookiesFile, COOKIES);

    assert.equal(extract.calls.length, 1);
    const [input] = extract.calls[0] ?? [];
    assert.equal(input?.title, "Pancakes");
    assert.equal(input?.image, "https://i.ytimg.example/thumb.jpg");
    assert.ok(input?.text.includes("Serves 2"));
    assert.ok(input?.text.includes("Mix the flour well"));

    assert.equal(draft.title, "Pancakes");
    assert.equal(draft.description, "Serves 2");
    assert.equal(draft.image, "https://i.ytimg.example/thumb.jpg");
    assert.deepEqual(draft.ingredients, ["1 cup flour"]);
    assert.deepEqual(draft.steps, ["Mix the flour"]);
    assert.equal(draft.warning, null);
    assert.equal(media.downloadAudio.calls.length, 0);
    assert.equal(transcribe.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("spoken-only video transcribes audio and merges the second extraction", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const audio: AudioInput = {
      bytes: new Uint8Array([1, 2, 3]),
      filename: "audio.mp3",
      mimeType: "audio/mpeg",
    };
    const extractions: RecipeExtraction[] = [
      { ...emptyExtraction, ingredients: ["2 eggs"] },
      { ...emptyExtraction, steps: ["Whisk the eggs"] },
    ];
    const extract = spy(async (_input: RecipeAiInput, _config: AiConfig) => {
      const next = extractions.shift();
      if (!next) throw new Error("unexpected extra extraction");
      return next;
    });
    const media = mediaSpies({
      downloadAudio: async () => audio,
    });
    const transcribe = spy(async (_audio: AudioInput, _config: AiConfig) => "Whisk the eggs");

    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      cookiesFile: COOKIES,
      extractRecipe: extract.fn,
      transcribe: transcribe.fn,
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
    });

    assert.equal(extract.calls.length, 2);
    const [, downloadOptions] = media.downloadAudio.calls[0] ?? [];
    assert.equal((downloadOptions as MediaOptions | undefined)?.cookiesFile, COOKIES);
    assert.equal(transcribe.calls.length, 1);
    assert.equal(transcribe.calls[0]?.[0], audio);

    const second = extract.calls[1]?.[0];
    assert.ok(second?.text.includes("Whisk the eggs"));

    assert.deepEqual(draft.ingredients, ["2 eggs"]);
    assert.deepEqual(draft.steps, ["Whisk the eggs"]);
    assert.equal(draft.warning, null);
  } finally {
    await site.close();
  }
});

test("transcription failure on a video adds the generic cause line", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const media = mediaSpies({
      downloadAudio: async () => ({
        bytes: new Uint8Array([1]),
        filename: "audio.mp3",
        mimeType: "audio/mpeg",
      }),
    });
    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: async () => emptyExtraction,
      transcribe: async () => {
        throw new RecipeAiError("The transcription service returned an error.", 502);
      },
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
    });

    assert.equal(draft.warning, BASE_WARNING_EMPTY + GENERIC_CAUSE);
  } finally {
    await site.close();
  }
});

test("login-walled video degrades to the empty warning with the video cause and never throws", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
    const transcribe = spy(async () => "unused");
    const media = mediaSpies({
      loadVideoInfo: async () => {
        throw new RecipeMediaError(PLATFORM_MESSAGE, 422);
      },
      downloadAudio: async () => {
        throw new RecipeMediaError(PLATFORM_MESSAGE, 422);
      },
    });

    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      cookiesFile: COOKIES,
      extractRecipe: extract.fn,
      transcribe: transcribe.fn,
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
    });

    assert.equal(draft.warning, BASE_WARNING_EMPTY + VIDEO_CAUSE);
    assert.equal(extract.calls.length, 1);
    assert.equal(media.downloadAudio.calls.length, 1);
    assert.equal(transcribe.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("specific audio failure message is appended verbatim instead of the generic video cause", async () => {
  const specificMessages = [
    "That video is longer than 10 minutes, so it can't be transcribed automatically.",
    "That video's audio is too large to transcribe automatically.",
    "Video import needs yt-dlp and ffmpeg installed on this server.",
  ];

  for (const message of specificMessages) {
    const site = await startSite(bareVideoPage);
    try {
      const transcribe = spy(async () => "unused");
      const media = mediaSpies({
        downloadAudio: async () => {
          throw new RecipeMediaError(message, 422);
        },
      });

      const draft = await importRecipeFromUrl(videoUrl(site.port), {
        lookup: publicLookup,
        request: dialLocal,
        aiConfig,
        extractRecipe: async () => emptyExtraction,
        transcribe: transcribe.fn,
        loadVideoInfo: media.loadVideoInfo.fn,
        downloadAudio: media.downloadAudio.fn,
      });

      assert.equal(draft.warning, `${BASE_WARNING_EMPTY} ${message}`);
      assert.equal(transcribe.calls.length, 0);
    } finally {
      await site.close();
    }
  }
});

test("private address is rejected with 400 before any AI or media call", async () => {
  const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
  const transcribe = spy(async () => "unused");
  const media = mediaSpies();
  const deps: RecipeImportDeps = {
    lookup: privateLookup,
    aiConfig,
    cookiesFile: COOKIES,
    extractRecipe: extract.fn,
    transcribe: transcribe.fn,
    loadVideoInfo: media.loadVideoInfo.fn,
    downloadAudio: media.downloadAudio.fn,
  };

  for (const raw of ["http://recipes.example/recipe", "https://www.youtube.com/watch?v=abc123"]) {
    await assert.rejects(
      () => importRecipeFromUrl(raw, deps),
      (error) => error instanceof RecipeImportError && error.status === 400,
      raw,
    );
  }
  assert.equal(extract.calls.length, 0);
  assert.equal(transcribe.calls.length, 0);
  assert.equal(media.loadVideoInfo.calls.length, 0);
  assert.equal(media.downloadAudio.calls.length, 0);
});

test("complete link draft never calls step inference or AI extraction", async () => {
  const site = await startSite(jsonLdPage(recipeLd()));
  try {
    const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
    const inferred = spy(async (): Promise<string[]> => ["Unused step."]);
    const draft = await importRecipeFromUrl(linkUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: extract.fn,
      transcribe: async () => "unused",
      loadVideoInfo: mediaSpies().loadVideoInfo.fn,
      downloadAudio: mediaSpies().downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.equal(draft.warning, null);
    assert.equal(extract.calls.length, 0);
    assert.equal(inferred.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("link with ingredients and no steps invokes AI inference once and warns that steps were inferred", async () => {
  const site = await startSite(
    jsonLdPage({ "@type": "Recipe", name: "Tomato Soup", recipeIngredient: ["2 tomatoes"] }),
  );
  try {
    const media = mediaSpies();
    const inferred = spy(
      async (_input: RecipeAiInput, _config: AiConfig): Promise<string[]> => [
        "Simmer the tomatoes.",
        "Blend until smooth.",
      ],
    );
    const draft = await importRecipeFromUrl(linkUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: async () => emptyExtraction,
      transcribe: async () => "unused",
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.equal(inferred.calls.length, 1);
    const [input, config] = inferred.calls[0] ?? [];
    assert.deepEqual(input?.ingredients, ["2 tomatoes"]);
    assert.equal(config, aiConfig);
    assert.deepEqual(draft.ingredients, ["2 tomatoes"]);
    assert.deepEqual(draft.steps, ["Simmer the tomatoes.", "Blend until smooth."]);
    assert.equal(draft.warning, INFERRED_WARNING);
    assert.equal(media.loadVideoInfo.calls.length, 0);
    assert.equal(media.downloadAudio.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("AI-inferred steps on a video with ingredients beat the generic fallback and set the inferred warning", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const inferred = spy(async (): Promise<string[]> => ["Whisk the eggs.", "Cook in a pan."]);
    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: async () => ingredientsOnly(["2 eggs"]),
      transcribe: async () => "unused",
      loadVideoInfo: mediaSpies().loadVideoInfo.fn,
      downloadAudio: mediaSpies().downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.equal(inferred.calls.length, 1);
    assert.deepEqual(draft.ingredients, ["2 eggs"]);
    assert.deepEqual(draft.steps, ["Whisk the eggs.", "Cook in a pan."]);
    assert.equal(draft.warning, INFERRED_WARNING);
  } finally {
    await site.close();
  }
});

test("empty AI inference on a video with ingredients adds exactly one generic step and the guessed warning", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const inferred = spy(async (): Promise<string[]> => []);
    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: async () => ingredientsOnly(["2 eggs"]),
      transcribe: async () => "unused",
      loadVideoInfo: mediaSpies().loadVideoInfo.fn,
      downloadAudio: mediaSpies().downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.equal(inferred.calls.length, 1);
    assert.deepEqual(draft.ingredients, ["2 eggs"]);
    assert.deepEqual(draft.steps, [GENERIC_STEP]);
    assert.equal(draft.warning, GENERIC_WARNING);
  } finally {
    await site.close();
  }
});

test("failed AI inference on a video with ingredients gets the generic fallback without throwing", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const inferred = spy(async (): Promise<string[]> => {
      throw new RecipeAiError("The AI service returned an error.", 502);
    });
    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: async () => ingredientsOnly(["2 eggs"]),
      transcribe: async () => "unused",
      loadVideoInfo: mediaSpies().loadVideoInfo.fn,
      downloadAudio: mediaSpies().downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.equal(inferred.calls.length, 1);
    assert.deepEqual(draft.steps, [GENERIC_STEP]);
    assert.equal(draft.warning, GENERIC_WARNING);
  } finally {
    await site.close();
  }
});

test("video with ingredients and AI unconfigured reads metadata, skips audio and gets the generic fallback", async () => {
  const site = await startSite(
    jsonLdPage({ "@type": "Recipe", name: "Tomato Soup", recipeIngredient: ["2 tomatoes"] }),
  );
  try {
    const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
    const transcribe = spy(async () => "unused");
    const inferred = spy(async (): Promise<string[]> => ["Unused step."]);
    const media = mediaSpies();

    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig: null,
      cookiesFile: COOKIES,
      extractRecipe: extract.fn,
      transcribe: transcribe.fn,
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.equal(media.loadVideoInfo.calls.length, 1);
    const [, loadOptions] = media.loadVideoInfo.calls[0] ?? [];
    assert.equal((loadOptions as MediaOptions | undefined)?.cookiesFile, COOKIES);
    assert.equal(media.downloadAudio.calls.length, 0);
    assert.equal(transcribe.calls.length, 0);
    assert.equal(extract.calls.length, 0);
    assert.equal(inferred.calls.length, 0);
    assert.deepEqual(draft.ingredients, ["2 tomatoes"]);
    assert.deepEqual(draft.steps, [GENERIC_STEP]);
    assert.equal(draft.warning, GENERIC_WARNING);
  } finally {
    await site.close();
  }
});

test("video metadata description sections fill steps deterministically with AI unconfigured", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const media = mediaSpies({
      loadVideoInfo: async () => ({
        title: "Pancakes",
        description:
          "Ingredients:\n- 2 eggs\n- 1 cup milk\n\nSteps:\n1. Whisk the eggs\n2. Cook the pancakes",
        subtitleText: null,
        thumbnail: null,
        durationSeconds: 120,
      }),
    });
    const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
    const inferred = spy(async (): Promise<string[]> => ["Unused step."]);

    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig: null,
      extractRecipe: extract.fn,
      transcribe: async () => "unused",
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.equal(media.loadVideoInfo.calls.length, 1);
    assert.deepEqual(draft.ingredients, ["2 eggs", "1 cup milk"]);
    assert.deepEqual(draft.steps, ["Whisk the eggs", "Cook the pancakes"]);
    assert.equal(draft.warning, null);
    assert.equal(extract.calls.length, 0);
    assert.equal(inferred.calls.length, 0);
    assert.equal(media.downloadAudio.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("video subtitle sections fill missing steps before AI extraction or inference runs", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const media = mediaSpies({
      loadVideoInfo: async () => ({
        title: "Pancakes",
        description: "Ingredients:\n- 2 eggs",
        subtitleText: "Steps:\n1. Whisk the eggs\n2. Cook the pancakes",
        thumbnail: null,
        durationSeconds: 120,
      }),
    });
    const extract = spy(async (): Promise<RecipeExtraction> => emptyExtraction);
    const inferred = spy(async (): Promise<string[]> => ["Unused step."]);
    const transcribe = spy(async () => "unused");

    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: extract.fn,
      transcribe: transcribe.fn,
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.deepEqual(draft.ingredients, ["2 eggs"]);
    assert.deepEqual(draft.steps, ["Whisk the eggs", "Cook the pancakes"]);
    assert.equal(draft.warning, null);
    assert.equal(extract.calls.length, 0);
    assert.equal(inferred.calls.length, 0);
    assert.equal(transcribe.calls.length, 0);
    assert.equal(media.downloadAudio.calls.length, 0);
  } finally {
    await site.close();
  }
});

test("video with no ingredients and no steps gets no guess and no inference even with AI configured", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const media = mediaSpies();
    const inferred = spy(async (): Promise<string[]> => ["Unused step."]);
    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: async () => emptyExtraction,
      transcribe: async () => "unused",
      loadVideoInfo: media.loadVideoInfo.fn,
      downloadAudio: media.downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.deepEqual(draft.ingredients, []);
    assert.deepEqual(draft.steps, []);
    assert.equal(inferred.calls.length, 0);
    assert.equal(draft.warning, BASE_WARNING_EMPTY + VIDEO_CAUSE);
  } finally {
    await site.close();
  }
});

test("transcript without steps still reaches AI inference after the transcription attempt", async () => {
  const site = await startSite(bareVideoPage);
  try {
    const audio: AudioInput = {
      bytes: new Uint8Array([1, 2, 3]),
      filename: "audio.mp3",
      mimeType: "audio/mpeg",
    };
    const extractions: RecipeExtraction[] = [ingredientsOnly(["2 eggs"]), emptyExtraction];
    const extract = spy(async (_input: RecipeAiInput, _config: AiConfig) => {
      const next = extractions.shift();
      if (!next) throw new Error("unexpected extra extraction");
      return next;
    });
    const transcribe = spy(async () => "Beat two eggs well.");
    const inferred = spy(async (): Promise<string[]> => ["Whisk the eggs."]);

    const draft = await importRecipeFromUrl(videoUrl(site.port), {
      lookup: publicLookup,
      request: dialLocal,
      aiConfig,
      extractRecipe: extract.fn,
      transcribe: transcribe.fn,
      loadVideoInfo: mediaSpies().loadVideoInfo.fn,
      downloadAudio: mediaSpies({ downloadAudio: async () => audio }).downloadAudio.fn,
      inferSteps: inferred.fn,
    });

    assert.equal(transcribe.calls.length, 1);
    assert.equal(extract.calls.length, 2);
    assert.equal(inferred.calls.length, 1);
    assert.deepEqual(draft.steps, ["Whisk the eggs."]);
    assert.equal(draft.warning, INFERRED_WARNING);
  } finally {
    await site.close();
  }
});
