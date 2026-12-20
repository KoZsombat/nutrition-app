import type { db } from "../db/index.js";
import { creatineIntake, waterIntake } from "../db/schemas/nutrition-schema.js";

export type InsertExecutor = Pick<typeof db, "insert">;

// Resets Today's water and creatine rows for a user; shared by save-day and
// delete-all so both reset the same values.
export async function resetDayIntake(executor: InsertExecutor, userId: string): Promise<void> {
  await executor
    .insert(waterIntake)
    .values({ userId, liters: 0 })
    .onConflictDoUpdate({ target: waterIntake.userId, set: { liters: 0 } });
  await executor
    .insert(creatineIntake)
    .values({ userId, done: false })
    .onConflictDoUpdate({ target: creatineIntake.userId, set: { done: false } });
}
