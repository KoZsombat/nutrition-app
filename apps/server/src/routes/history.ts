import express from "express";
import { and, asc, desc, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { computeDayTotals } from "../lib/day-totals.js";
import {
  creatineIntake,
  eatenHistory,
  eatenMeal,
  food,
  mealFood,
  waterIntake,
} from "../db/schemas/nutrition-schema.js";

export const historyRouter = express.Router();

const createHistorySchema = z.strictObject({
  calories: z.number().nonnegative(),
  protein: z.number().nonnegative(),
  carbs: z.number().nonnegative(),
  fat: z.number().nonnegative(),
  date: z.iso.datetime({ offset: true }).optional(),
});

historyRouter.get("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const result = await db
    .select()
    .from(eatenHistory)
    .where(eq(eatenHistory.userId, id))
    .orderBy(asc(eatenHistory.date));

  return res.status(200).json(result);
});

historyRouter.post("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const parsed = createHistorySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const { date, ...values } = parsed.data;

  const [created] = await db
    .insert(eatenHistory)
    .values({ userId: id, date: date ? new Date(date) : new Date(), ...values })
    .returning();

  return res.status(201).json(created);
});

// Computes today's macros from the server's rows, saves one history row and
// resets Today in the same transaction. A retry after success finds no eaten
// meals and returns 400, so a day can never be saved twice.
historyRouter.post("/save-day", async (req, res) => {
  const { id } = res.locals.auth.user;

  const created = await db.transaction(async (tx) => {
    const consumed = await tx
      .select({ mealId: eatenMeal.mealId })
      .from(eatenMeal)
      .where(eq(eatenMeal.userId, id));
    if (consumed.length === 0) return null;

    const rows = await tx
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
      .where(eq(mealFood.userId, id));
    const totals = computeDayTotals(consumed, rows);

    const [entry] = await tx
      .insert(eatenHistory)
      .values({ userId: id, date: new Date(), ...totals })
      .returning();

    await tx.delete(eatenMeal).where(eq(eatenMeal.userId, id));
    await tx
      .insert(waterIntake)
      .values({ userId: id, liters: 0 })
      .onConflictDoUpdate({ target: waterIntake.userId, set: { liters: 0 } });
    await tx
      .insert(creatineIntake)
      .values({ userId: id, done: false })
      .onConflictDoUpdate({ target: creatineIntake.userId, set: { done: false } });

    return entry;
  });

  if (!created) return res.status(400).json({ error: "Log at least one meal first" });
  return res.status(201).json(created);
});

const DAY_MS = 24 * 60 * 60 * 1000;
const dayIndex = (date: Date) => Math.floor(date.getTime() / DAY_MS);

historyRouter.delete("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const entries = await db
    .select({ date: eatenHistory.date })
    .from(eatenHistory)
    .where(eq(eatenHistory.userId, id))
    .orderBy(desc(eatenHistory.date));

  const [newest, ...rest] = entries;
  if (!newest) return res.sendStatus(204);

  const today = dayIndex(new Date());
  let streakStart: Date | null = null;

  if (today - dayIndex(newest.date) <= 1) {
    streakStart = newest.date;
    for (const entry of rest) {
      if (dayIndex(streakStart) - dayIndex(entry.date) > 1) break;
      streakStart = entry.date;
    }
  }

  await db
    .delete(eatenHistory)
    .where(
      streakStart
        ? and(
            eq(eatenHistory.userId, id),
            lt(eatenHistory.date, new Date(dayIndex(streakStart) * DAY_MS)),
          )
        : eq(eatenHistory.userId, id),
    );

  return res.sendStatus(204);
});
