import express from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { creatineIntake, waterIntake } from "../db/schemas/nutrition-schema.js";

export const intakeRouter = express.Router();

const waterSchema = z.strictObject({
  liters: z.number().nonnegative(),
});

const creatineSchema = z.strictObject({
  done: z.boolean(),
});

intakeRouter.get("/", async (req, res) => {
  const { id } = res.locals.auth.user;

  const [water] = await db
    .select()
    .from(waterIntake)
    .where(eq(waterIntake.userId, id));
  const [creatine] = await db
    .select()
    .from(creatineIntake)
    .where(eq(creatineIntake.userId, id));

  return res.status(200).json({
    water: water ?? { userId: id, liters: 0 },
    creatine: creatine ?? { userId: id, done: false },
  });
});

intakeRouter.put("/water", async (req, res) => {
  const { id } = res.locals.auth.user;

  const parsed = waterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const [result] = await db
    .insert(waterIntake)
    .values({ userId: id, liters: parsed.data.liters })
    .onConflictDoUpdate({
      target: waterIntake.userId,
      set: { liters: parsed.data.liters },
    })
    .returning();

  return res.status(200).json(result);
});

intakeRouter.put("/creatine", async (req, res) => {
  const { id } = res.locals.auth.user;

  const parsed = creatineSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ errors: z.flattenError(parsed.error) });
  }

  const [result] = await db
    .insert(creatineIntake)
    .values({ userId: id, done: parsed.data.done })
    .onConflictDoUpdate({
      target: creatineIntake.userId,
      set: { done: parsed.data.done },
    })
    .returning();

  return res.status(200).json(result);
});
