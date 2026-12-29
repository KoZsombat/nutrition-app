import { API_URL, signOut } from "./auth";
import { clearAllLocalData } from "./device-cleanup";
import { clearCachedSession } from "./session-cache";
import type {
  Consumed,
  Food,
  FoodInput,
  HistoryEntry,
  Intake,
  LoadData,
  Meal,
  MealInput,
  OffProduct,
  Profile,
  ProfileUpdate,
  Recipe,
  RecipeDraft,
  RecipeInput,
  RecipeView,
} from "./types";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type ErrorBody = {
  error?: string;
  errors?: { formErrors?: string[]; fieldErrors?: Record<string, string[]> };
};

function errorMessage(body: ErrorBody | null, status: number) {
  if (body?.error) return body.error;
  if (body?.errors) {
    const field = Object.entries(body.errors.fieldErrors ?? {})[0];
    if (field) return `${field[0]}: ${field[1][0]}`;
    if (body.errors.formErrors?.[0]) return body.errors.formErrors[0];
  }
  return `Request failed (${status})`;
}

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    credentials: "include",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 401) {
    try {
      await signOut();
    } catch {
      // Session is already invalid; local cleanup below still runs
    }
    clearCachedSession();
    await clearAllLocalData();
    window.location.href = "/sign-in";
    throw new ApiError(401, "Session expired");
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorMessage(data, res.status));

  return data as T;
}

// Everything the Today/Log/Library screens need in one call
export const load = (userId: string) => request<LoadData>(`/load/${userId}`);

// Profile & goals
export const getProfile = (userId: string) =>
  request<Profile>(`/user/${userId}`);
export const updateProfile = (userId: string, data: ProfileUpdate) =>
  request<Profile>(`/user/${userId}`, "PUT", data);
export const deleteAllData = (userId: string) =>
  request<null>(`/user/${userId}/data`, "DELETE");

// Foods
export const createFood = (userId: string, data: FoodInput) =>
  request<Food>(`/food/${userId}`, "POST", data);
export const updateFood = (
  userId: string,
  foodId: number,
  data: Partial<FoodInput>,
) => request<Food>(`/food/${userId}/${foodId}`, "PUT", data);
export const deleteFood = (userId: string, foodId: number) =>
  request<null>(`/food/${userId}/${foodId}`, "DELETE");

// Meals
export const createMeal = (userId: string, data: MealInput) =>
  request<Omit<Meal, "foods">>(`/meal/${userId}`, "POST", data);
export const updateMeal = (
  userId: string,
  mealId: number,
  data: Partial<MealInput>,
) => request<Omit<Meal, "foods">>(`/meal/${userId}/${mealId}`, "PUT", data);
export const deleteMeal = (userId: string, mealId: number) =>
  request<null>(`/meal/${userId}/${mealId}`, "DELETE");

// Recipes
export const listRecipes = (userId: string) =>
  request<Recipe[]>(`/recipe/${userId}`);
export const getRecipe = (userId: string, recipeId: number) =>
  request<Recipe>(`/recipe/${userId}/${recipeId}`);
export const createRecipe = (userId: string, data: RecipeInput) =>
  request<Recipe>(`/recipe/${userId}`, "POST", data);
export const updateRecipe = (
  userId: string,
  recipeId: number,
  data: Partial<RecipeInput>,
) => request<Recipe>(`/recipe/${userId}/${recipeId}`, "PUT", data);
export const deleteRecipe = (userId: string, recipeId: number) =>
  request<null>(`/recipe/${userId}/${recipeId}`, "DELETE");

// Discovery endpoints for signed-in browsing; never include a user id path
export const listPublicRecipes = () => request<RecipeView[]>("/recipes/public");
export const getRecipeView = (recipeId: number) =>
  request<RecipeView>(`/recipes/${recipeId}`);

// Turns a recipe page or cooking video into an unsaved, editable draft
export const importRecipe = (userId: string, url: string) =>
  request<RecipeDraft>(`/recipe/${userId}/import`, "POST", { url });

// Today's eaten meals
export const addConsumed = (userId: string, mealId: number) =>
  request<Consumed>(`/consumed/${userId}`, "POST", { mealId });
export const removeConsumed = (userId: string, consumedId: number) =>
  request<null>(`/consumed/${userId}/${consumedId}`, "DELETE");
export const clearConsumed = (userId: string) =>
  request<null>(`/consumed/${userId}`, "DELETE");

// Water & creatine
export const getIntake = (userId: string) =>
  request<Intake>(`/intake/${userId}`);
export const setWater = (userId: string, liters: number) =>
  request<Intake["water"]>(`/intake/${userId}/water`, "PUT", { liters });
export const setCreatine = (userId: string, done: boolean) =>
  request<Intake["creatine"]>(`/intake/${userId}/creatine`, "PUT", { done });

// History
export const getHistory = (userId: string) =>
  request<HistoryEntry[]>(`/history/${userId}`);
export const saveDay = (userId: string) =>
  request<HistoryEntry>(`/history/${userId}/save-day`, "POST");
export const clearHistory = (userId: string) =>
  request<null>(`/history/${userId}`, "DELETE");

// Open Food Facts product search (proxied by the server)
export const searchOff = (query: string, lang?: string) =>
  request<OffProduct[]>(
    `/off/search?${new URLSearchParams({ q: query, ...(lang && { lang }) })}`,
  );

// Single product lookup by scanned barcode
export const lookupOff = (code: string) =>
  request<OffProduct>(`/off/product/${encodeURIComponent(code)}`);

// Non-secret server settings, e.g. whether Google sign-in is configured
export const getConfig = () =>
  request<{ googleEnabled: boolean }>("/config");

// Exchanges the one-time code from the native OAuth deep link for a session
// cookie inside the app WebView.
export const exchangeMobileAuthCode = (code: string) =>
  request<{ ok: boolean }>(`/mobile-auth/exchange?code=${encodeURIComponent(code)}`);

// Polls the native OAuth request id from the app WebView. Returns true once the
// browser session cookie has been delivered to this WebView.
export async function pollMobileAuth(requestId: string): Promise<boolean> {
  const res = await fetch(
    `${API_URL}/api/mobile-auth/poll?request=${encodeURIComponent(requestId)}`,
    { credentials: "include", cache: "no-store" },
  );
  if (res.status === 202) return false;
  if (!res.ok) throw new ApiError(res.status, `Request failed (${res.status})`);
  await res.json().catch(() => null);
  return true;
}
