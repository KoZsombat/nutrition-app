import express from "express";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { idSchema } from "../lib/validation.js";
import { food, meal, mealFood } from "../db/schemas/nutrition-schema.js";

export const mealRouter = express.Router();

const mealFoodSchema = z.strictObject({
  foodId: z.number().int().positive(),
  grams: z.number().nonnegative(),
});

const createMealSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  isOneTime: z.boolean().optional(),
  foods: z.array(mealFoodSchema).min(1),
});

const updateMealSchema = createMealSchema.partial();

// Every referenced ingredient must exist and belong to the same user, so a
// meal can never be linked to someone else's food row
async function ownsAllFoods(userId: string, foods: { foodId: number }[]) {
  const ids = [...new Set(foods.map((f) => f.foodId))];
  const owned = await db
    .select({ id: food.id })
    .from(food)
    .where(and(eq(food.userId, userId), inArray(food.id, ids)));
  return owned.length === ids.length;
}

mealRouter.get("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const meals = await db
    .select()
    .from(meal)
    .where(eq(meal.userId, id))
    .orderBy(asc(meal.name));

  return res.status(200).json(meals);
});

mealRouter.post("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const parsed = createMealSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const { foods, ...mealValues } = parsed.data;

  if (!(await ownsAllFoods(id, foods))) {
    return res.status(400).json({ error: "One or more ingredients were not found" });
  }

  const created = await db.transaction(async (tx) => {
    const [createdMeal] = await tx
      .insert(meal)
      .values({ userId: id, ...mealValues })
      .returning();

    await tx.insert(mealFood).values(
      foods.map((f) => ({
        userId: id,
        mealId: createdMeal!.id,
        foodId: f.foodId,
        grams: String(f.grams),
      })),
    );

    return createdMeal;
  });

  return res.status(201).json(created);
});

mealRouter.delete("/:mealId", async (req, res) => {
  const { id } = res.locals.auth.user;

  const mealId = idSchema.safeParse(req.params.mealId);
  if (!mealId.success) return res.sendStatus(400);

  const [deleted] = await db
    .delete(meal)
    .where(and(eq(meal.userId, id), eq(meal.id, mealId.data)))
    .returning();

  if (!deleted) return res.sendStatus(404);

  return res.sendStatus(204);
});

mealRouter.put("/:mealId", async (req, res) => {
  const { id } = res.locals.auth.user;

  const mealId = idSchema.safeParse(req.params.mealId);
  if (!mealId.success) return res.sendStatus(400);

  const parsed = updateMealSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const { foods, ...mealValues } = parsed.data;

  if (foods && !(await ownsAllFoods(id, foods))) {
    return res.status(400).json({ error: "One or more ingredients were not found" });
  }

  const ownedMeal = and(eq(meal.userId, id), eq(meal.id, mealId.data));

  const updated = await db.transaction(async (tx) => {
    const [updatedMeal] = Object.keys(mealValues).length
      ? await tx.update(meal).set(mealValues).where(ownedMeal).returning()
      : await tx.select().from(meal).where(ownedMeal);

    if (!updatedMeal) return undefined;

    if (foods) {
      await tx.delete(mealFood).where(eq(mealFood.mealId, mealId.data));
      await tx.insert(mealFood).values(
        foods.map((f) => ({
          userId: id,
          mealId: mealId.data,
          foodId: f.foodId,
          grams: String(f.grams),
        })),
      );
    }

    return updatedMeal;
  });

  if (!updated) return res.sendStatus(404);

  return res.status(200).json(updated);
});
