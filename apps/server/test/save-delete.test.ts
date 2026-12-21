import assert from "node:assert/strict";
import { test } from "node:test";
import type { db } from "../src/db/index.js";
import {
  creatineIntake,
  eatenHistory,
  eatenMeal,
  food,
  meal,
  mealFood,
  recipe,
  waterIntake,
} from "../src/db/schemas/nutrition-schema.js";
import { deleteAllUserData } from "../src/lib/delete-all.js";
import { saveDayInTransaction } from "../src/lib/save-day.js";

type State = {
  recipes: number[];
  meals: number[];
  foods: number[];
  consumed: { id: number; mealId: number }[];
  history: { id: number; date: Date }[];
  ingredients: {
    mealId: number;
    grams: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }[];
  water: number;
  creatine: boolean;
  nextHistoryId: number;
  failWater: boolean;
};

function createFakeDb(overrides: Partial<State> = {}) {
  const state: State = {
    recipes: [],
    meals: [],
    foods: [],
    consumed: [],
    history: [],
    ingredients: [],
    water: 0,
    creatine: false,
    nextHistoryId: 1,
    failWater: false,
    ...overrides,
  };

  const deleteBuilder = (table: unknown) => ({
    where: () => {
      let returned: { mealId: number }[] = [];
      if (table === recipe) state.recipes = [];
      else if (table === meal) state.meals = [];
      else if (table === food) state.foods = [];
      else if (table === eatenMeal) {
        returned = state.consumed.map((row) => ({ mealId: row.mealId }));
        state.consumed = [];
      } else if (table === eatenHistory) state.history = [];
      return Object.assign(Promise.resolve(undefined), {
        returning: async () => returned,
      });
    },
  });

  const insertBuilder = (table: unknown) => ({
    values: (values: Record<string, unknown>) => {
      if (table === waterIntake) {
        return {
          onConflictDoUpdate: async ({ set }: { set: { liters: number } }) => {
            if (state.failWater) throw new Error("water reset failed");
            state.water = set.liters;
          },
        };
      }
      if (table === creatineIntake) {
        return {
          onConflictDoUpdate: async ({ set }: { set: { done: boolean } }) => {
            if (state.failWater) throw new Error("creatine reset failed");
            state.creatine = set.done;
          },
        };
      }
      if (table === eatenHistory) {
        return {
          returning: async () => {
            const row = {
              id: state.nextHistoryId,
              date: values.date as Date,
              calories: values.calories as number,
              protein: values.protein as number,
              carbs: values.carbs as number,
              fat: values.fat as number,
            };
            state.nextHistoryId += 1;
            state.history.push(row);
            return [row];
          },
        };
      }
      throw new Error("unexpected insert table");
    },
  });

  const selectBuilder = () => ({
    from: (table: unknown) => {
      if (table === mealFood) {
        return { innerJoin: () => ({ where: async () => state.ingredients }) };
      }
      if (table === eatenHistory) {
        return {
          where: () => ({
            orderBy: async () =>
              [...state.history]
                .sort((a, b) => b.date.getTime() - a.date.getTime())
                .map((row) => ({ date: row.date })),
          }),
        };
      }
      throw new Error("unexpected select table");
    },
  });

  const tx = { delete: deleteBuilder, insert: insertBuilder, select: selectBuilder };
  const database = {
    transaction: async <T>(fn: (executor: unknown) => Promise<T>): Promise<T> => {
      const snapshot = structuredClone(state);
      try {
        return await fn(tx);
      } catch (error) {
        Object.assign(state, snapshot);
        throw error;
      }
    },
  };

  return {
    state,
    database: database as unknown as Pick<typeof db, "transaction">,
  };
}

function ingredientRow(mealId = 1) {
  return {
    mealId,
    grams: "100",
    calories: 100,
    protein: 10,
    carbs: 20,
    fat: 5,
  };
}

test("save-day computes totals, writes one history row and resets Today", async () => {
  const { state, database } = createFakeDb({
    consumed: [
      { id: 1, mealId: 1 },
      { id: 2, mealId: 1 },
    ],
    ingredients: [ingredientRow()],
    water: 1.5,
    creatine: true,
  });

  const entry = await saveDayInTransaction(database, "u1");
  assert.ok(entry);
  assert.equal(state.history.length, 1);
  assert.deepEqual(state.consumed, []);
  assert.equal(state.water, 0);
  assert.equal(state.creatine, false);
  assert.equal(entry.calories, 200);
  assert.equal(entry.protein, 20);
});

test("save-day returns null and writes nothing when Today has no meals", async () => {
  const { state, database } = createFakeDb({ water: 1 });
  assert.equal(await saveDayInTransaction(database, "u1"), null);
  assert.equal(state.history.length, 0);
  assert.equal(state.water, 1);
});

test("save-day rolls back history and consumed rows when the reset fails", async () => {
  const { state, database } = createFakeDb({
    consumed: [{ id: 1, mealId: 1 }],
    ingredients: [ingredientRow()],
    water: 1.5,
    creatine: true,
    failWater: true,
  });

  await assert.rejects(() => saveDayInTransaction(database, "u1"), /water reset failed/);
  assert.equal(state.history.length, 0);
  assert.equal(state.consumed.length, 1);
  assert.equal(state.water, 1.5);
  assert.equal(state.creatine, true);
});

test("delete-all clears library, Today and history in one transaction", async () => {
  const { state, database } = createFakeDb({
    recipes: [1, 2],
    meals: [1],
    foods: [1],
    consumed: [{ id: 1, mealId: 1 }],
    history: [{ id: 1, date: new Date("2026-12-19T12:00:00Z") }],
    water: 1,
    creatine: true,
  });

  await deleteAllUserData(database, "u1");
  assert.deepEqual(state.recipes, []);
  assert.deepEqual(state.meals, []);
  assert.deepEqual(state.foods, []);
  assert.deepEqual(state.consumed, []);
  assert.deepEqual(state.history, []);
  assert.equal(state.water, 0);
  assert.equal(state.creatine, false);
});

test("delete-all rolls back every delete when the reset fails", async () => {
  const { state, database } = createFakeDb({
    recipes: [1],
    meals: [1],
    foods: [1],
    consumed: [{ id: 1, mealId: 1 }],
    history: [{ id: 1, date: new Date("2026-12-19T12:00:00Z") }],
    water: 1,
    creatine: true,
    failWater: true,
  });

  await assert.rejects(() => deleteAllUserData(database, "u1"), /water reset failed/);
  assert.deepEqual(state.recipes, [1]);
  assert.deepEqual(state.meals, [1]);
  assert.deepEqual(state.foods, [1]);
  assert.equal(state.consumed.length, 1);
  assert.equal(state.history.length, 1);
  assert.equal(state.water, 1);
  assert.equal(state.creatine, true);
});
