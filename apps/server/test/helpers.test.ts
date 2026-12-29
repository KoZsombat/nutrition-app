import assert from "node:assert/strict";
import { test } from "node:test";
import type { NextFunction, Request, Response } from "express";
import { requireSelf } from "../src/lib/require-self.js";
import { idSchema } from "../src/lib/validation.js";
import { parseRecipePage } from "../src/lib/recipe-import.js";

function runRequireSelf(paramId: string, userId: string) {
  let nextCalled = false;
  let sentStatus: number | undefined;
  const req = { params: { id: paramId } } as unknown as Request;
  const res = {
    locals: { auth: { user: { id: userId } } },
    sendStatus(code: number) {
      sentStatus = code;
      return res;
    },
  } as unknown as Response;
  const next: NextFunction = () => {
    nextCalled = true;
  };

  requireSelf(req, res, next);
  return { nextCalled, sentStatus };
}

test("requireSelf allows the authenticated user's own id", () => {
  assert.deepEqual(runRequireSelf("user-1", "user-1"), {
    nextCalled: true,
    sentStatus: undefined,
  });
});

test("requireSelf rejects another user's id", () => {
  assert.deepEqual(runRequireSelf("user-2", "user-1"), {
    nextCalled: false,
    sentStatus: 403,
  });
});

test("requireSelf rejects a missing session id", () => {
  assert.deepEqual(runRequireSelf("user-1", ""), {
    nextCalled: false,
    sentStatus: 403,
  });
});

test("idSchema accepts positive integers and rejects other ids", () => {
  const ok = idSchema.safeParse("12");
  assert.equal(ok.success, true);
  assert.equal(ok.success && ok.data, 12);
  for (const value of ["0", "-1", "1.5", "abc", ""]) {
    assert.equal(idSchema.safeParse(value).success, false, value);
  }
});

test("parseRecipePage reads schema.org Recipe JSON-LD", () => {
  const html = `<!doctype html><html><head>
    <title>Fallback title</title>
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "Recipe",
      "name": "Tomato soup",
      "description": "Warm &amp; simple soup",
      "image": "https://example.com/soup.jpg",
      "recipeYield": "4 servings",
      "recipeIngredient": ["2 tomatoes", "1 onion"],
      "recipeInstructions": [
        { "@type": "HowToStep", "text": "Chop the vegetables." },
        { "@type": "HowToStep", "text": "Simmer for 20 minutes." }
      ]
    }
    </script></head><body></body></html>`;

  const draft = parseRecipePage(html, new URL("https://example.com/soup"));
  assert.equal(draft.title, "Tomato soup");
  assert.equal(draft.description, "Warm & simple soup");
  assert.equal(draft.image, "https://example.com/soup.jpg");
  assert.equal(draft.servings, 4);
  assert.deepEqual(draft.ingredients, ["2 tomatoes", "1 onion"]);
  assert.deepEqual(draft.steps, ["Chop the vegetables.", "Simmer for 20 minutes."]);
  assert.equal(draft.sourceType, "link");
  assert.equal(draft.sourceUrl, "https://example.com/soup");
  assert.equal(draft.warning, null);
});

test("parseRecipePage falls back to Open Graph and warns when partial", () => {
  const html = `<html><head>
    <title>Page title</title>
    <meta property="og:title" content="Lemon pasta">
    <meta property="og:description" content="Easy weeknight pasta">
  </head><body><h2>Ingredients</h2><ul><li>200 g pasta</li><li>1 lemon</li></ul></body></html>`;

  const draft = parseRecipePage(html, new URL("https://example.com/pasta"));
  assert.equal(draft.title, "Lemon pasta");
  assert.equal(draft.description, "Easy weeknight pasta");
  assert.deepEqual(draft.ingredients, ["200 g pasta", "1 lemon"]);
  assert.deepEqual(draft.steps, []);
  assert.match(draft.warning ?? "", /part of the recipe/i);
});

test("parseRecipePage returns no ingredients or steps and warns when the page has no recipe data", () => {
  const html = "<p>Ingredients: 1 egg. Method: cook it.</p>";

  const draft = parseRecipePage(html, new URL("https://example.com/egg"));
  assert.deepEqual(draft.ingredients, []);
  assert.deepEqual(draft.steps, []);
  assert.match(draft.warning ?? "", /couldn't find a recipe/i);
});
