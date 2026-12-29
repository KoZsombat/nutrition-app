import { and, desc, eq, or } from "drizzle-orm";
import type { db } from "../db/index.js";
import { recipe } from "../db/schemas/nutrition-schema.js";

export type RecipeQueryDb = Pick<typeof db, "select">;
export type RecipeRow = typeof recipe.$inferSelect;
export type RecipeView = Omit<RecipeRow, "userId"> & { isOwner: boolean };

export function toRecipeView(row: RecipeRow, viewerId: string): RecipeView {
  const { userId, ...rest } = row;
  return { ...rest, isOwner: userId === viewerId };
}

export async function listPublicRecipeViews(
  executor: RecipeQueryDb,
  viewerId: string,
): Promise<RecipeView[]> {
  const rows = await executor
    .select()
    .from(recipe)
    .where(eq(recipe.isPublic, true))
    .orderBy(desc(recipe.updatedAt));
  return rows.map((row) => toRecipeView(row, viewerId));
}

export async function getVisibleRecipeView(
  executor: RecipeQueryDb,
  viewerId: string,
  recipeId: number,
): Promise<RecipeView | null> {
  const [row] = await executor
    .select()
    .from(recipe)
    .where(
      and(
        eq(recipe.id, recipeId),
        or(eq(recipe.isPublic, true), eq(recipe.userId, viewerId)),
      ),
    )
    .limit(1);
  return row ? toRecipeView(row, viewerId) : null;
}
