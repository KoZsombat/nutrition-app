import { describe, expect, it } from "vitest";
import { emptyRecipeForm, parseRecipeForm, type RecipeForm } from "../forms";

function filledForm(overrides: Partial<RecipeForm> = {}): RecipeForm {
  return {
    ...emptyRecipeForm,
    title: "Oats",
    ingredients: ["50 g oats"],
    steps: ["Boil water"],
    ...overrides,
  };
}

describe("recipe form visibility", () => {
  it("starts new recipes as private", () => {
    expect(emptyRecipeForm.isPublic).toBe(false);
  });

  it("sends isPublic false in the payload by default", () => {
    const parsed = parseRecipeForm(filledForm());
    expect(parsed).not.toBeTypeOf("string");
    expect(parsed).toMatchObject({ title: "Oats", isPublic: false });
  });

  it("sends isPublic true when the owner chooses Public", () => {
    const parsed = parseRecipeForm(filledForm({ isPublic: true }));
    expect(parsed).toMatchObject({ isPublic: true });
  });

  it("still rejects an invalid public recipe with the existing validation", () => {
    expect(parseRecipeForm(filledForm({ isPublic: true, title: "  " }))).toBe(
      "Recipe title is required",
    );
    expect(parseRecipeForm(filledForm({ isPublic: true, steps: [""] }))).toBe(
      "Add at least one step",
    );
  });
});
