export function recipeViewPath(recipeId: number): string {
  return `/recipes/${recipeId}`;
}

export function recipeEditPath(recipeId: number): string {
  return `/recipes/${recipeId}/edit`;
}
