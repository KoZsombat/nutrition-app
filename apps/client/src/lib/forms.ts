import type { FoodInput, MealInput, RecipeInput, RecipeSourceType } from "./types";
import { parseNumber } from "./utils";

// Form state is kept as strings; these turn it into API payloads
// and return an error message string when invalid

export type FoodForm = {
  name: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
};

export const emptyFoodForm: FoodForm = {
  name: "",
  calories: "",
  protein: "",
  carbs: "",
  fat: "",
};

export const macroFields = [
  { key: "calories", label: "Calories (kcal)" },
  { key: "protein", label: "Protein (g)" },
  { key: "carbs", label: "Carbs (g)" },
  { key: "fat", label: "Fat (g)" },
] as const;

export function parseFoodForm(form: FoodForm): FoodInput | string {
  const name = form.name.trim();
  if (!name) return "Name is required";

  const values = macroFields.map(({ key }) => parseNumber(form[key]));
  if (values.some(Number.isNaN)) return "Macros must be numbers (0 or more)";

  const [calories, protein, carbs, fat] = values as [number, number, number, number];
  return { name, calories, protein, carbs, fat };
}

// Grams typed next to each food in the meal pickers, keyed by food id
export type GramsByFood = Record<number, string>;

export function parseMealForm(name: string, grams: GramsByFood): MealInput | string {
  if (!name.trim()) return "Meal name is required";

  const foods = Object.entries(grams)
    .filter(([, value]) => value.trim() !== "")
    .map(([foodId, value]) => ({ foodId: Number(foodId), grams: parseNumber(value) }));

  if (foods.some((f) => Number.isNaN(f.grams))) return "Grams must be numbers";

  const used = foods.filter((f) => f.grams > 0);
  if (used.length === 0) return "Add grams to at least one ingredient";
  if (used.some((f) => f.grams > 100000)) return "That's a lot of grams, check the amounts";

  return { name: name.trim(), foods: used };
}

// Recipe form state is strings/arrays; parseRecipeForm turns it into a payload
export type RecipeForm = {
  title: string;
  description: string;
  image: string | null;
  servings: string;
  ingredients: string[];
  steps: string[];
  sourceUrl: string | null;
  sourceType: RecipeSourceType;
  isPublic: boolean;
};

export const emptyRecipeForm: RecipeForm = {
  title: "",
  description: "",
  image: null,
  servings: "",
  ingredients: [""],
  steps: [""],
  sourceUrl: null,
  sourceType: "manual",
  isPublic: false,
};

export function parseRecipeForm(form: RecipeForm): RecipeInput | string {
  const title = form.title.trim();
  if (!title) return "Recipe title is required";

  const ingredients = form.ingredients.map((line) => line.trim()).filter(Boolean);
  const steps = form.steps.map((line) => line.trim()).filter(Boolean);
  if (ingredients.length === 0) return "Add at least one ingredient";
  if (steps.length === 0) return "Add at least one step";

  const servings = form.servings.trim() === "" ? null : parseNumber(form.servings);
  if (servings !== null && (!Number.isInteger(servings) || servings < 1 || servings > 1000)) {
    return "Servings must be a whole number between 1 and 1000";
  }

  if (form.image && !/^https?:\/\//i.test(form.image) && !form.image.startsWith("data:image/")) {
    return "The image link must start with http:// or https://";
  }

  return {
    title,
    description: form.description.trim(),
    image: form.image,
    servings,
    ingredients,
    steps,
    sourceUrl: form.sourceUrl,
    sourceType: form.sourceType,
    isPublic: form.isPublic,
  };
}
