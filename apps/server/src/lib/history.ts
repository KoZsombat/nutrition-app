import { and, desc, eq, lt } from "drizzle-orm";
import type { db } from "../db/index.js";
import { eatenHistory } from "../db/schemas/nutrition-schema.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const dayIndex = (date: Date) => Math.floor(date.getTime() / DAY_MS);

// Returns the UTC day boundary before which entries are older than the
// current consecutive run of saved days, or null when there is no recent run
// (so every history entry should be cleared).
export function historyCutoff(
  entries: { date: Date }[],
  today = new Date(),
): Date | null {
  const [newest, ...rest] = entries;
  if (!newest) return null;

  if (dayIndex(today) - dayIndex(newest.date) > 1) return null;

  let streakStart = newest.date;
  for (const entry of rest) {
    if (dayIndex(streakStart) - dayIndex(entry.date) > 1) break;
    streakStart = entry.date;
  }
  return new Date(dayIndex(streakStart) * DAY_MS);
}

export async function clearHistoryOutsideStreak(
  executor: Pick<typeof db, "select" | "delete">,
  userId: string,
  now = new Date(),
): Promise<void> {
  const entries = await executor
    .select({ date: eatenHistory.date })
    .from(eatenHistory)
    .where(eq(eatenHistory.userId, userId))
    .orderBy(desc(eatenHistory.date));

  const cutoff = historyCutoff(entries, now);
  await executor
    .delete(eatenHistory)
    .where(
      cutoff
        ? and(eq(eatenHistory.userId, userId), lt(eatenHistory.date, cutoff))
        : eq(eatenHistory.userId, userId),
    );
}
