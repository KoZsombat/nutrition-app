export function recipeViewPath(recipeId: number): string {
  return `/recipes/${recipeId}`;
}

export function recipeEditPath(recipeId: number): string {
  return `/recipes/${recipeId}/edit`;
}

export function parseRecipeId(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
