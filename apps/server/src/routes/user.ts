import express from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { user } from "../db/schemas/auth-schema.js";
import {
  creatineIntake,
  eatenMeal,
  food,
  meal,
  recipe,
  waterIntake,
} from "../db/schemas/nutrition-schema.js";
import { nutValues } from "../db/schemas/user-schema.js";
import { clearHistoryOutsideStreak } from "../lib/history.js";

export const userRouter = express.Router();

const updateUserSchema = z
  .strictObject({
    nationality: z.string().trim().min(1).max(100),
    calories: z.number().nonnegative(),
    protein: z.number().nonnegative(),
    carbs: z.number().nonnegative(),
    fat: z.number().nonnegative(),
    waterGoal: z.number().nonnegative(),
    creatineEnabled: z.boolean(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, {
    message: "At least one field is required",
  });

userRouter.get("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const [result] = await db
    .select()
    .from(user)
    .innerJoin(nutValues, eq(user.id, nutValues.userId))
    .where(eq(user.id, id));

  if (!result) return res.sendStatus(404);

  return res.status(200).json(result);
});

// Deletes the user's logs and library and resets Today in one transaction,
// preserving account, goals and the current history run.
userRouter.delete("/data", async (req, res) => {
  const { id } = res.locals.auth.user;

  await db.transaction(async (tx) => {
    await tx.delete(recipe).where(eq(recipe.userId, id));
    await tx.delete(meal).where(eq(meal.userId, id));
    await tx.delete(food).where(eq(food.userId, id));
    await tx.delete(eatenMeal).where(eq(eatenMeal.userId, id));
    await tx
      .insert(waterIntake)
      .values({ userId: id, liters: 0 })
      .onConflictDoUpdate({ target: waterIntake.userId, set: { liters: 0 } });
    await tx
      .insert(creatineIntake)
      .values({ userId: id, done: false })
      .onConflictDoUpdate({ target: creatineIntake.userId, set: { done: false } });
    await clearHistoryOutsideStreak(tx, id);
  });

  return res.sendStatus(204);
});

userRouter.put("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const { nationality, ...goals } = parsed.data;
  const hasGoals = Object.values(goals).some((value) => value !== undefined);

  const result = await db.transaction(async (tx) => {
    const [userUpdated] = nationality
      ? await tx
          .update(user)
          .set({ nationality, updatedAt: new Date() })
          .where(eq(user.id, id))
          .returning()
      : await tx.select().from(user).where(eq(user.id, id));

    const [nutValuesUpdated] = hasGoals
      ? await tx
          .update(nutValues)
          .set(goals)
          .where(eq(nutValues.userId, id))
          .returning()
      : await tx.select().from(nutValues).where(eq(nutValues.userId, id));

    return { user: userUpdated, nut_values: nutValuesUpdated };
  });

  if (!result.user || !result.nut_values) return res.sendStatus(404);

  return res.status(200).json(result);
});
