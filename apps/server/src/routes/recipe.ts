import express from "express";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { idSchema } from "../lib/validation.js";
import { importRecipeFromUrl, RecipeImportError } from "../lib/recipe-import.js";
import { recipe } from "../db/schemas/nutrition-schema.js";

export type RecipeDb = Pick<typeof db, "select" | "insert" | "update" | "delete">;

const MAX_IMAGE_CHARS = 3_000_000;

const webUrlSchema = z
  .string()
  .max(1000)
  .refine((value) => /^https?:\/\//i.test(value), "Must start with http:// or https://");

const imageSchema = z
  .string()
  .max(MAX_IMAGE_CHARS)
  .refine(
    (value) =>
      /^https?:\/\//i.test(value) ||
      /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value),
    "Image must be a URL or an uploaded image",
  );

const recipeFields = {
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000),
  image: imageSchema.nullable(),
  servings: z.number().int().positive().max(1000).nullable(),
  ingredients: z.array(z.string().trim().min(1).max(500)).max(80),
  steps: z.array(z.string().trim().min(1).max(2000)).max(60),
  sourceUrl: webUrlSchema.nullable(),
  sourceType: z.enum(["manual", "link", "video"]),
  isPublic: z.boolean(),
};

const createRecipeSchema = z.strictObject({
  title: recipeFields.title,
  description: recipeFields.description.optional(),
  image: recipeFields.image.optional(),
  servings: recipeFields.servings.optional(),
  ingredients: recipeFields.ingredients.optional(),
  steps: recipeFields.steps.optional(),
  sourceUrl: recipeFields.sourceUrl.optional(),
  sourceType: recipeFields.sourceType.optional(),
  isPublic: recipeFields.isPublic.optional(),
});

const updateRecipeSchema = z
  .strictObject({
    title: recipeFields.title.optional(),
    description: recipeFields.description.optional(),
    image: recipeFields.image.optional(),
    servings: recipeFields.servings.optional(),
    ingredients: recipeFields.ingredients.optional(),
    steps: recipeFields.steps.optional(),
    sourceUrl: recipeFields.sourceUrl.optional(),
    sourceType: recipeFields.sourceType.optional(),
    isPublic: recipeFields.isPublic.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "Nothing to update");

const importSchema = z.strictObject({
  url: webUrlSchema,
});

export function createRecipeRouter(executor: RecipeDb = db): express.Router {
  const router = express.Router();

  router.get("/", async (_req, res) => {
    const { id } = res.locals.auth.user;

    const recipes = await executor
      .select()
      .from(recipe)
      .where(eq(recipe.userId, id))
      .orderBy(desc(recipe.updatedAt));

    return res.status(200).json(recipes);
  });

  router.get("/:recipeId", async (req, res) => {
    const { id } = res.locals.auth.user;

    const recipeId = idSchema.safeParse(req.params.recipeId);
    if (!recipeId.success) return res.sendStatus(400);

    const [found] = await executor
      .select()
      .from(recipe)
      .where(and(eq(recipe.userId, id), eq(recipe.id, recipeId.data)));

    if (!found) return res.sendStatus(404);

    return res.status(200).json(found);
  });

  router.post("/", async (req, res) => {
    const { id } = res.locals.auth.user;

    const parsed = createRecipeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ errors: z.flattenError(parsed.error) });
    }

    const [created] = await executor
      .insert(recipe)
      .values({
        userId: id,
        ...parsed.data,
        description: parsed.data.description ?? "",
        ingredients: parsed.data.ingredients ?? [],
        steps: parsed.data.steps ?? [],
        sourceType: parsed.data.sourceType ?? "manual",
        isPublic: parsed.data.isPublic ?? false,
      })
      .returning();

    return res.status(201).json(created);
  });

  // Converts a link or video into an unsaved draft that the client opens in the
  // same editable form as a hand-written recipe
  router.post("/import", async (req, res) => {
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ errors: z.flattenError(parsed.error) });
    }

    try {
      return res.status(200).json(await importRecipeFromUrl(parsed.data.url));
    } catch (error) {
      if (error instanceof RecipeImportError) {
        return res.status(error.status).json({ error: error.message });
      }
      throw error;
    }
  });

  router.put("/:recipeId", async (req, res) => {
    const { id } = res.locals.auth.user;

    const recipeId = idSchema.safeParse(req.params.recipeId);
    if (!recipeId.success) return res.sendStatus(400);

    const parsed = updateRecipeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ errors: z.flattenError(parsed.error) });
    }

    const [updated] = await executor
      .update(recipe)
      .set(parsed.data)
      .where(and(eq(recipe.userId, id), eq(recipe.id, recipeId.data)))
      .returning();

    if (!updated) return res.sendStatus(404);

    return res.status(200).json(updated);
  });

  router.delete("/:recipeId", async (req, res) => {
    const { id } = res.locals.auth.user;

    const recipeId = idSchema.safeParse(req.params.recipeId);
    if (!recipeId.success) return res.sendStatus(400);

    const [deleted] = await executor
      .delete(recipe)
      .where(and(eq(recipe.userId, id), eq(recipe.id, recipeId.data)))
      .returning();

    if (!deleted) return res.sendStatus(404);

    return res.sendStatus(204);
  });

  return router;
}

export const recipeRouter = createRecipeRouter();
