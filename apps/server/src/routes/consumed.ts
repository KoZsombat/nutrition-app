import express from "express";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { idSchema } from "../lib/validation.js";
import { eatenMeal, meal } from "../db/schemas/nutrition-schema.js";

export const consumedRouter = express.Router();

const createConsumedSchema = z.strictObject({
  mealId: z.number().int().positive(),
});

consumedRouter.get("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const result = await db
    .select({ id: eatenMeal.id, mealId: meal.id, name: meal.name })
    .from(eatenMeal)
    .innerJoin(meal, eq(meal.id, eatenMeal.mealId))
    .where(eq(eatenMeal.userId, id))
    .orderBy(asc(eatenMeal.id));

  return res.status(200).json(result);
});

consumedRouter.post("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const parsed = createConsumedSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const { mealId } = parsed.data;

  const [owned] = await db
    .select({ id: meal.id })
    .from(meal)
    .where(and(eq(meal.userId, id), eq(meal.id, mealId)));

  if (!owned) return res.status(404).json({ error: "Meal not found" });

  const [created] = await db
    .insert(eatenMeal)
    .values({ userId: id, mealId })
    .returning();

  return res.status(201).json(created);
});

consumedRouter.delete("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  await db.delete(eatenMeal).where(eq(eatenMeal.userId, id));

  return res.sendStatus(204);
});

consumedRouter.delete("/:consumedId", async (req, res) => {
  const { id } = res.locals.auth.user;

  const consumedId = idSchema.safeParse(req.params.consumedId);
  if (!consumedId.success) return res.sendStatus(400);

  const [deleted] = await db
    .delete(eatenMeal)
    .where(and(eq(eatenMeal.userId, id), eq(eatenMeal.id, consumedId.data)))
    .returning();

  if (!deleted) return res.sendStatus(404);

  return res.sendStatus(204);
});
