import assert from "node:assert/strict";
import { test } from "node:test";
import { computeDayTotals } from "../src/lib/day-totals.js";

test("computeDayTotals sums each consumed meal from its ingredient rows", () => {
  const totals = computeDayTotals(
    [{ mealId: 1 }, { mealId: 2 }, { mealId: 1 }],
    [
      { mealId: 1, grams: "150", calories: 100, protein: 10, carbs: 20, fat: 5 },
      { mealId: 1, grams: "50", calories: 200, protein: 4, carbs: 2, fat: 1 },
      { mealId: 2, grams: "100", calories: 50.55, protein: 3.33, carbs: 4.44, fat: 2.22 },
      { mealId: 3, grams: "100", calories: 999, protein: 99, carbs: 99, fat: 99 },
    ],
  );
  assert.deepEqual(totals, {
    calories: 551,
    protein: 37.3,
    carbs: 66.4,
    fat: 18.2,
  });
});

test("computeDayTotals returns zeros when no meals or ingredients match", () => {
  assert.deepEqual(computeDayTotals([], []), {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
  });
  assert.deepEqual(
    computeDayTotals([{ mealId: 9 }], [{ mealId: 1, grams: "100", calories: 10, protein: 1, carbs: 1, fat: 1 }]),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
});

