export type ConsumedMealRow = { mealId: number };

export type IngredientMacroRow = {
  mealId: number;
  grams: string | number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type DayTotals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

const round1 = (value: number) => Math.round(value * 10) / 10;

// Mirrors the client's dayMacros/mealMacros math server-side.
export function computeDayTotals(
  consumed: ConsumedMealRow[],
  ingredients: IngredientMacroRow[],
): DayTotals {
  const byMeal = new Map<number, IngredientMacroRow[]>();
  for (const row of ingredients) {
    const list = byMeal.get(row.mealId) ?? [];
    list.push(row);
    byMeal.set(row.mealId, list);
  }

  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  for (const eaten of consumed) {
    for (const row of byMeal.get(eaten.mealId) ?? []) {
      const factor = Number(row.grams) / 100;
      calories += row.calories * factor;
      protein += row.protein * factor;
      carbs += row.carbs * factor;
      fat += row.fat * factor;
    }
  }

  return {
    calories: Math.round(calories),
    protein: round1(protein),
    carbs: round1(carbs),
    fat: round1(fat),
  };
}
