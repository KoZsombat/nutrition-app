import { eq } from "drizzle-orm";
import type { db } from "../db/index.js";
import { eatenMeal, food, meal, recipe } from "../db/schemas/nutrition-schema.js";
import { resetDayIntake } from "./day-reset.js";
import { clearHistoryOutsideStreak } from "./history.js";

export type DeleteAllTx = Pick<typeof db, "select" | "delete" | "insert">;
export type DeleteAllDatabase = Pick<typeof db, "transaction">;

// Deletes the user's library and today's log, resets water/creatine and clears
// history outside the current run in one transaction.
export async function deleteAllUserDataTx(
  executor: DeleteAllTx,
  userId: string,
): Promise<void> {
  await executor.delete(recipe).where(eq(recipe.userId, userId));
  await executor.delete(meal).where(eq(meal.userId, userId));
  await executor.delete(food).where(eq(food.userId, userId));
  await executor.delete(eatenMeal).where(eq(eatenMeal.userId, userId));
  await resetDayIntake(executor, userId);
  await clearHistoryOutsideStreak(executor, userId);
}

export async function deleteAllUserData(
  database: DeleteAllDatabase,
  userId: string,
): Promise<void> {
  await database.transaction((tx) => deleteAllUserDataTx(tx, userId));
}
