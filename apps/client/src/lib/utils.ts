import type { Consumed, Food, HistoryEntry, Macros, Meal } from "./types";

export const emptyMacros = (): Macros => ({
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
});

const round = (n: number) => Math.round(n * 10) / 10;

export function roundMacros(m: Macros): Macros {
  return {
    calories: Math.round(m.calories),
    protein: round(m.protein),
    carbs: round(m.carbs),
    fat: round(m.fat),
  };
}

export function byId<T extends { id: number }>(items: T[]) {
  return new Map(items.map((item) => [item.id, item]));
}

// Food macros are per 100 g
export function mealMacros(meal: Meal, foods: Map<number, Food>): Macros {
  const total = emptyMacros();
  for (const { foodId, grams } of meal.foods) {
    const food = foods.get(foodId);
    if (!food) continue;
    const factor = grams / 100;
    total.calories += food.calories * factor;
    total.protein += food.protein * factor;
    total.carbs += food.carbs * factor;
    total.fat += food.fat * factor;
  }
  return total;
}

export function dayMacros(
  consumed: Consumed[],
  meals: Meal[],
  foods: Food[],
): Macros {
  const mealMap = byId(meals);
  const foodMap = byId(foods);
  const total = emptyMacros();
  for (const { mealId } of consumed) {
    const meal = mealMap.get(mealId);
    if (!meal) continue;
    const m = mealMacros(meal, foodMap);
    total.calories += m.calories;
    total.protein += m.protein;
    total.carbs += m.carbs;
    total.fat += m.fat;
  }
  return roundMacros(total);
}

// Accepts "1,5" as well as "1.5"; returns NaN for anything else
export function parseNumber(value: string) {
  const trimmed = value.trim().replace(",", ".");
  return /^\d*\.?\d+$/.test(trimmed) ? Number(trimmed) : NaN;
}

export function dateKey(d: string | Date) {
  const date = new Date(d);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// Sums entries saved on the same local day, newest first
export function groupByDay(entries: HistoryEntry[]) {
  const days = new Map<string, Macros>();
  for (const entry of entries) {
    const key = dateKey(entry.date);
    const day = days.get(key) ?? emptyMacros();
    day.calories += entry.calories;
    day.protein += entry.protein;
    day.carbs += entry.carbs;
    day.fat += entry.fat;
    days.set(key, day);
  }
  return [...days.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, macros]) => ({ date, ...roundMacros(macros) }));
}

// Consecutive days with an entry, counting back from today (or yesterday)
export function streak(entries: HistoryEntry[]) {
  const days = new Set(entries.map((e) => dateKey(e.date)));
  const cursor = new Date();
  if (!days.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let count = 0;
  while (days.has(dateKey(cursor))) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}
