// Mirrors the server's JSON responses

export type Macros = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

// Macros are per 100 g
export type Food = Macros & {
  id: number;
  userId: string;
  name: string;
  isOneTime: boolean;
};

export type MealFood = {
  foodId: number;
  grams: number;
};

export type Meal = {
  id: number;
  userId: string;
  name: string;
  isOneTime: boolean;
  foods: MealFood[];
};

export type Consumed = {
  id: number;
  mealId: number;
};

export type LoadData = {
  foods: Food[];
  meals: Meal[];
  consumed: Consumed[];
};

export type Goals = Macros & {
  waterGoal: number;
  creatineEnabled: boolean;
};

export type Profile = {
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    nationality: string | null;
  };
  nut_values: Goals;
};

export type ProfileUpdate = Partial<Goals & { nationality: string }>;

export type Intake = {
  water: { liters: number };
  creatine: { done: boolean };
};

export type HistoryEntry = Macros & {
  id: number;
  date: string;
};

export type FoodInput = Macros & {
  name: string;
  isOneTime?: boolean;
};

export type MealInput = {
  name: string;
  isOneTime?: boolean;
  foods: MealFood[];
};

// Open Food Facts search result, macros per 100 g
export type OffProduct = Macros & {
  code: string;
  name: string;
  brand: string | null;
};

export type RecipeSourceType = "manual" | "link" | "video";

export type Recipe = {
  id: number;
  userId: string;
  isPublic: boolean;
  title: string;
  description: string;
  image: string | null;
  servings: number | null;
  ingredients: string[];
  steps: string[];
  sourceUrl: string | null;
  sourceType: RecipeSourceType;
  createdAt: string;
  updatedAt: string;
};

export type RecipeInput = {
  title: string;
  description?: string;
  image?: string | null;
  servings?: number | null;
  ingredients?: string[];
  steps?: string[];
  sourceUrl?: string | null;
  sourceType?: RecipeSourceType;
  isPublic?: boolean;
};

export type RecipeView = Omit<Recipe, "userId"> & { isOwner: boolean };

// Unsaved result of importing a link or video
export type RecipeDraft = Omit<
  Recipe,
  "id" | "userId" | "isPublic" | "createdAt" | "updatedAt"
> & {
  warning: string | null;
};
