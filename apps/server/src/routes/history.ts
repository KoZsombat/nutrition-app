import express from "express";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { clearHistoryOutsideStreak } from "../lib/history.js";
import { saveDayInTransaction } from "../lib/save-day.js";
import { eatenHistory } from "../db/schemas/nutrition-schema.js";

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
// resets Today in the same transaction. A retry or overlapping request finds
// no eaten meals and returns 400, so a day can never be saved twice.
historyRouter.post("/save-day", async (req, res) => {
  const { id } = res.locals.auth.user;
  const created = await saveDayInTransaction(db, id);
  if (!created) return res.status(400).json({ error: "Log at least one meal first" });
  return res.status(201).json(created);
});

historyRouter.delete("/", async (req, res) => {
  const { id } = res.locals.auth.user;
  await clearHistoryOutsideStreak(db, id);
  return res.sendStatus(204);
});
