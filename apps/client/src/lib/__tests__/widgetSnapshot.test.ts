import { describe, expect, it } from "vitest";
import type { HistoryEntry, Intake, LoadData, Profile } from "../types";
import { buildWidgetSnapshot } from "../widgetSnapshot";
import { streakWithRest, weekProgress } from "../progress";

const localDate = (year: number, monthIndex: number, day: number) =>
  new Date(year, monthIndex, day, 12);

function sampleSnapshot(overrides: { waterGoal?: number; now?: Date } = {}) {
  const now = overrides.now ?? localDate(2026, 11, 20); // Sunday
  const loadData: LoadData = {
    foods: [
      {
        id: 1,
        userId: "u1",
        name: "Oats",
        isOneTime: false,
        calories: 300,
        protein: 20,
        carbs: 30,
        fat: 10,
      },
    ],
    meals: [
      { id: 1, userId: "u1", name: "Porridge", isOneTime: false, foods: [{ foodId: 1, grams: 100 }] },
    ],
    consumed: [{ id: 9, mealId: 1 }],
  };
  const profile: Profile = {
    user: { id: "u1", name: "Ada", email: "ada@example.com", image: null, nationality: null },
    nut_values: {
      calories: 2000,
      protein: 100,
      carbs: 250,
      fat: 70,
      waterGoal: overrides.waterGoal ?? 0,
      creatineEnabled: true,
    },
  };
  const intake: Intake = { water: { liters: 1.25 }, creatine: { done: false } };
  const history: HistoryEntry[] = [
    {
      id: 1,
      date: localDate(2026, 11, 18).toISOString(),
      calories: 1000,
      protein: 60,
      carbs: 120,
      fat: 30,
    },
    {
      id: 2,
      date: localDate(2026, 11, 19).toISOString(),
      calories: 500,
      protein: 30,
      carbs: 60,
      fat: 15,
    },
  ];
  const restDays = ["2026-12-17", "2026-12-17"];
  return { now, loadData, profile, intake, history, restDays };
}

describe("buildWidgetSnapshot", () => {
  it("builds Today values and the shared day-key contract", () => {
    const { now, loadData, profile, intake, history, restDays } = sampleSnapshot();
    const snapshot = buildWidgetSnapshot({
      loadData,
      profile,
      intake,
      history,
      restDays,
      theme: "meadow",
      now,
    });

    expect(snapshot).toMatchObject({
      version: 1,
      theme: "meadow",
      dayKey: "2026-12-20",
      kcal: 300,
      kcalGoal: 2000,
      protein: 20,
      proteinGoal: 100,
      carbs: 30,
      carbsGoal: 250,
      fat: 10,
      fatGoal: 70,
      water: 1.25,
      waterGoal: 2,
      streak: 2,
      resting: false,
      weekLogged: 2,
      weekGoal: 6,
      mealsCount: 1,
      restDays: ["2026-12-17"],
      savedDays: ["2026-12-18", "2026-12-19"],
    });
    expect(typeof snapshot.updatedAt).toBe("number");
    expect(snapshot.weekDays.map((day) => day.key)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(snapshot.weekDays.map((day) => day.letter)).toEqual([
      "M",
      "T",
      "W",
      "T",
      "F",
      "S",
      "S",
    ]);
    expect(snapshot.weekDays.map((day) => day.status)).toEqual([
      "missed",
      "missed",
      "missed",
      "rest",
      "done",
      "done",
      "draft",
    ]);
  });

  it("keeps the carried day keys sufficient for native rollover to the next day", () => {
    const { now, loadData, profile, intake, history, restDays } = sampleSnapshot();
    const snapshot = buildWidgetSnapshot({
      loadData,
      profile,
      intake,
      history,
      restDays,
      theme: "night",
      now,
    });
    const nextDay = localDate(2026, 11, 21);

    // Native widgets recompute week/streak from savedDays and restDays; these
    // are the same pure rules with those keys as dates.
    const entries = snapshot.savedDays.map((key) => ({ date: localDate(...keyParts(key)) }));
    const rest = snapshot.restDays;
    const progress = weekProgress(entries, rest, nextDay);
    // Monday starts a fresh week; the stored snapshot's week strip belongs to last week.
    expect(progress.days.map((day) => day.status)).toEqual([
      "draft",
      "future",
      "future",
      "future",
      "future",
      "future",
      "future",
    ]);
    expect(progress.logged).toBe(0);
    expect(streakWithRest(entries, rest, nextDay)).toBe(0);
    expect(snapshot.kcal).toBe(300); // today's stored values; native zeroes them on a new day
  });
});

function keyParts(key: string): [number, number, number] {
  const [year, month, day] = key.split("-").map(Number);
  return [year, month - 1, day];
}
