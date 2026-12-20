import { useEffect, useMemo, useState } from "react";
import * as api from "../lib/api";
import { pushNativeWidgetSnapshot } from "../lib/nativeWidgets";
import { CACHE_KEYS } from "../lib/offline";
import {
  dayKey,
  readRestDays,
  streakWithRest,
  toggleRestDay,
  weekProgress,
} from "../lib/progress";
import type { Goals } from "../lib/types";
import { dayMacros, resolveWaterGoal } from "../lib/utils";
import { buildWidgetSnapshot } from "../lib/widgetSnapshot";
import { useCachedQuery } from "./useCachedQuery";
import { useTheme } from "./useTheme";

export const BOTTLE_LITERS = 0.25;

const EMPTY_GOALS: Goals = {
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  waterGoal: 2,
  creatineEnabled: true,
};

const EMPTY_TOTALS = { calories: 0, protein: 0, carbs: 0, fat: 0 };

// Shared Today data for the Today screen and the Widgets board: cached
// queries, rest days, theme, derived totals/streak/progress and snapshot push.
export function useTodayData(userId: string) {
  const loadQuery = useCachedQuery(userId, CACHE_KEYS.load(userId), () => api.load(userId));
  const profileQuery = useCachedQuery(userId, CACHE_KEYS.profile(userId), () =>
    api.getProfile(userId),
  );
  const intakeQuery = useCachedQuery(userId, CACHE_KEYS.intake(userId), () =>
    api.getIntake(userId),
  );
  const historyQuery = useCachedQuery(userId, CACHE_KEYS.history(userId), () =>
    api.getHistory(userId),
  );

  const [restDays, setRestDays] = useState<string[]>(() => readRestDays(userId));
  const theme = useTheme();

  const loadData = loadQuery.data;
  const profile = profileQuery.data;
  const intake = intakeQuery.data;
  const history = useMemo(() => historyQuery.data ?? [], [historyQuery.data]);
  const goals = profile?.nut_values ?? EMPTY_GOALS;
  const totals = useMemo(
    () => (loadData ? dayMacros(loadData.consumed, loadData.meals, loadData.foods) : EMPTY_TOTALS),
    [loadData],
  );

  useEffect(() => {
    if (!loadData || !profile || !intake) return;
    void pushNativeWidgetSnapshot(
      buildWidgetSnapshot({
        loadData,
        profile,
        intake,
        history,
        restDays,
        theme,
      }),
    );
  }, [loadData, profile, intake, history, restDays, theme]);

  const now = new Date();
  const todayKey = dayKey(now);
  const resting = restDays.includes(todayKey);
  const streak = streakWithRest(history, restDays, now);
  const progress = weekProgress(history, restDays, now);
  const water = intake?.water.liters ?? 0;
  const waterGoal = resolveWaterGoal(goals.waterGoal);
  const bottles = Math.max(0, Math.round(water / BOTTLE_LITERS));
  const goalBottles = Math.max(1, Math.min(12, Math.round(waterGoal / BOTTLE_LITERS)));
  const loadError = loadQuery.error ?? profileQuery.error ?? intakeQuery.error;
  const refreshError = loadError ?? historyQuery.error;

  function retryAll() {
    void loadQuery.reload();
    void profileQuery.reload();
    void intakeQuery.reload();
    void historyQuery.reload();
  }

  function toggleRest(): string[] {
    const next = toggleRestDay(userId, todayKey);
    setRestDays(next);
    return next;
  }

  return {
    loadQuery,
    profileQuery,
    intakeQuery,
    historyQuery,
    loadData,
    profile,
    intake,
    goals,
    totals,
    water,
    waterGoal,
    bottles,
    goalBottles,
    now,
    todayKey,
    resting,
    streak,
    progress,
    loadError,
    refreshError,
    retryAll,
    toggleRest,
  };
}
