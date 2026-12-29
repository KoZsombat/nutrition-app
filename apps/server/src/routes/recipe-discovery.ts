import express from "express";
import { db } from "../db/index.js";
import { idSchema } from "../lib/validation.js";
import {
  getVisibleRecipeView,
  listPublicRecipeViews,
  type RecipeQueryDb,
} from "../lib/recipe-view.js";

export function createRecipeDiscoveryRouter(executor: RecipeQueryDb = db): express.Router {
  const router = express.Router();

  router.get("/public", async (_req, res) => {
    const { id } = res.locals.auth.user;
    return res.status(200).json(await listPublicRecipeViews(executor, id));
  });

  router.get("/:recipeId", async (req, res) => {
    const { id } = res.locals.auth.user;

    const recipeId = idSchema.safeParse(req.params.recipeId);
    if (!recipeId.success) return res.sendStatus(400);

    const view = await getVisibleRecipeView(executor, id, recipeId.data);
    if (!view) return res.sendStatus(404);

    return res.status(200).json(view);
  });

  return router;
}

export const recipeDiscoveryRouter = createRecipeDiscoveryRouter();
