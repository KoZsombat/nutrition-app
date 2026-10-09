import express from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { user } from "../db/schemas/auth-schema.js";
import { nutValues } from "../db/schemas/user-schema.js";
import { requireAuth } from "../middleware/require-auth.js";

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

userRouter.use(requireAuth);

userRouter.param("id", (_req, res, next, id) => {
  if (id !== res.locals.auth.user.id) return res.sendStatus(403);
  return next();
});

userRouter.get("/:id", async (req, res) => {
  const { id } = req.params;

  const [result] = await db
    .select()
    .from(user)
    .innerJoin(nutValues, eq(user.id, nutValues.userId))
    .where(eq(user.id, id));

  if (!result) return res.sendStatus(404);

  return res.status(200).json(result);
});

userRouter.put("/:id", async (req, res) => {
  const { id } = req.params;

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
