import express from "express";
import { asc, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  eatenMeal,
  food,
  meal,
  mealFood,
} from "../db/schemas/nutrition-schema.js";

export const loadRouter = express.Router();

loadRouter.get("/", async (_req, res) => {
  const { id } = res.locals.auth.user;

  const [foods, meals, mealFoods, consumed] = await Promise.all([
    db.select().from(food).where(eq(food.userId, id)).orderBy(asc(food.name)),
    db.select().from(meal).where(eq(meal.userId, id)).orderBy(asc(meal.name)),
    db.select().from(mealFood).where(eq(mealFood.userId, id)),
    db
      .select({ id: eatenMeal.id, mealId: eatenMeal.mealId })
      .from(eatenMeal)
      .where(eq(eatenMeal.userId, id))
      .orderBy(asc(eatenMeal.id)),
  ]);

  return res.status(200).json({
    foods,
    meals: meals.map((m) => ({
      ...m,
      foods: mealFoods
        .filter((mf) => mf.mealId === m.id)
        .map((mf) => ({ foodId: mf.foodId, grams: Number(mf.grams) })),
    })),
    consumed,
  });
});
