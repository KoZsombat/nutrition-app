import type { HistoryEntry, Intake, LoadData, Profile } from "./types";
import { dayKey, streakWithRest, weekProgress } from "./progress";
import { getTheme, type Theme } from "./theme";
import { dayMacros, resolveWaterGoal } from "./utils";

export type WidgetSnapshot = {
  version: 1;
  theme: Theme;
  updatedAt: number;
  kcal: number;
  kcalGoal: number;
  protein: number;
  proteinGoal: number;
  carbs: number;
  carbsGoal: number;
  fat: number;
  fatGoal: number;
  water: number;
  waterGoal: number;
  streak: number;
  resting: boolean;
  weekLogged: number;
  weekGoal: number;
  weekDays: { key: string; letter: string; status: string }[];
  mealsCount: number;
  dayKey: string;
  restDays: string[];
  savedDays: string[];
};

type SnapshotInput = {
  loadData: LoadData;
  profile: Profile;
  intake: Intake;
  history: HistoryEntry[];
  restDays: string[];
  theme?: Theme;
  now?: Date;
};

// Pure snapshot shared with the Android home-screen widgets via NativeWidgets
export function buildWidgetSnapshot({
  loadData,
  profile,
  intake,
  history,
  restDays,
  theme,
  now = new Date(),
}: SnapshotInput): WidgetSnapshot {
  const totals = dayMacros(loadData.consumed, loadData.meals, loadData.foods);
  const goals = profile.nut_values;
  const progress = weekProgress(history, restDays, now);
  const todayKey = dayKey(now);
  const savedDays = [...new Set(history.map((entry) => dayKey(entry.date)))].sort();

  return {
    version: 1,
    theme: theme ?? getTheme(),
    updatedAt: Date.now(),
    kcal: Math.round(totals.calories),
    kcalGoal: Math.round(goals.calories),
    protein: totals.protein,
    proteinGoal: goals.protein,
    carbs: totals.carbs,
    carbsGoal: goals.carbs,
    fat: totals.fat,
    fatGoal: goals.fat,
    water: intake.water.liters,
    waterGoal: resolveWaterGoal(goals.waterGoal),
    streak: streakWithRest(history, restDays, now),
    resting: restDays.includes(todayKey),
    weekLogged: progress.logged,
    weekGoal: progress.goal,
    weekDays: progress.days.map((day) => ({
      key: day.key,
      letter: day.letter,
      status: day.status,
    })),
    mealsCount: loadData.consumed.length,
    dayKey: todayKey,
    restDays: [...new Set(restDays)].sort(),
    savedDays,
  };
}
