import { describe, expect, it } from "vitest";

import { recipeEditPath, recipeViewPath } from "../recipeRoutes";

describe("recipe route paths", () => {
  it("builds the read-only view path from a recipe id", () => {
    expect(recipeViewPath(42)).toBe("/recipes/42");
  });

  it("builds the editor path from a recipe id", () => {
    expect(recipeEditPath(42)).toBe("/recipes/42/edit");
  });
});
