import { eq } from "drizzle-orm";
import type { db } from "../db/index.js";
import { eatenHistory, eatenMeal, food, mealFood } from "../db/schemas/nutrition-schema.js";
import { computeDayTotals } from "./day-totals.js";
import { resetDayIntake } from "./day-reset.js";

export type SaveDayTx = Pick<typeof db, "select" | "delete" | "insert">;
export type SaveDayDatabase = Pick<typeof db, "transaction">;

// Deletes today's eaten meals first (Postgres locks the deleted rows), then
// computes totals from the server rows, saves one history row and resets
// intake. A concurrent second save finds no eaten meals and returns null, so
// overlapping requests cannot save the same day twice.
export async function saveDayTx(executor: SaveDayTx, userId: string) {
  const consumed = await executor
    .delete(eatenMeal)
    .where(eq(eatenMeal.userId, userId))
    .returning({ mealId: eatenMeal.mealId });
  if (consumed.length === 0) return null;

  const rows = await executor
    .select({
      mealId: mealFood.mealId,
      grams: mealFood.grams,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
    })
    .from(mealFood)
    .innerJoin(food, eq(food.id, mealFood.foodId))
    .where(eq(mealFood.userId, userId));
  const totals = computeDayTotals(consumed, rows);

  const [entry] = await executor
    .insert(eatenHistory)
    .values({ userId, date: new Date(), ...totals })
    .returning();

  await resetDayIntake(executor, userId);
  return entry;
}

export async function saveDayInTransaction(
  database: SaveDayDatabase,
  userId: string,
) {
  return database.transaction((tx) => saveDayTx(tx, userId));
}
