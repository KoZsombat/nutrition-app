import express from "express";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { idSchema } from "../lib/validation.js";
import { food } from "../db/schemas/nutrition-schema.js";

export const foodRouter = express.Router();

const createFoodSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  calories: z.number().nonnegative(),
  protein: z.number().nonnegative(),
  carbs: z.number().nonnegative(),
  fat: z.number().nonnegative(),
  isOneTime: z.boolean().optional(),
});

const updateFoodSchema = createFoodSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Nothing to update");

foodRouter.get("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const result = await db
    .select()
    .from(food)
    .where(eq(food.userId, id))
    .orderBy(asc(food.name));

  return res.status(200).json(result);
});

foodRouter.post("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const parsed = createFoodSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const [created] = await db
    .insert(food)
    .values({ userId: id, ...parsed.data })
    .returning();

  return res.status(201).json(created);
});

foodRouter.put("/:foodId", async (req, res) => {
  const { id } = res.locals.auth.user;

  const foodId = idSchema.safeParse(req.params.foodId);
  if (!foodId.success) return res.sendStatus(400);

  const parsed = updateFoodSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const [updated] = await db
    .update(food)
    .set(parsed.data)
    .where(and(eq(food.userId, id), eq(food.id, foodId.data)))
    .returning();

  if (!updated) return res.sendStatus(404);

  return res.status(200).json(updated);
});

foodRouter.delete("/:foodId", async (req, res) => {
  const { id } = res.locals.auth.user;

  const foodId = idSchema.safeParse(req.params.foodId);
  if (!foodId.success) return res.sendStatus(400);

  const [deleted] = await db
    .delete(food)
    .where(and(eq(food.userId, id), eq(food.id, foodId.data)))
    .returning();

  if (!deleted) return res.sendStatus(404);

  return res.sendStatus(204);
});
