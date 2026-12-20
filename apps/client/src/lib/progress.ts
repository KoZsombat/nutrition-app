import type { HistoryEntry } from "./types";

export const WEEK_GOAL = 6;
export const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"] as const;


export type DayStatus = "done" | "draft" | "rest" | "future" | "missed";
export type WeekDay = { key: string; letter: string; status: DayStatus };
export type WeekProgress = { days: WeekDay[]; logged: number; goal: number; met: boolean };
export type WeekChartDay = {
  key: string;
  letter: string;
  calories: number;
  state: "saved" | "draft" | "rest" | "future" | "none";
  over: boolean;
};
export type WeekChart = { days: WeekChartDay[]; goalCalories: number; max: number };

export type WidgetKey = "today" | "water" | "streak" | "week";
export type WidgetSize = "small" | "medium";
export type WidgetSizes = Record<WidgetKey, WidgetSize>;
export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type KeyIterableStorage = Pick<Storage, "length" | "key" | "removeItem">;

export const DEFAULT_WIDGET_SIZES: WidgetSizes = {
  today: "small",
  water: "small",
  streak: "medium",
  week: "medium",
};

export function dayKey(input: string | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const copy = startOfDay(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

// Monday of the week containing `date`
export function startOfWeek(date = new Date()): Date {
  const d = startOfDay(date);
  const dow = d.getDay();
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  return d;
}

export function weekDateKeys(date = new Date()): string[] {
  const start = startOfWeek(date);
  return Array.from({ length: 7 }, (_, index) => dayKey(addDays(start, index)));
}

export function dayLetter(key: string): string {
  const dow = new Date(`${key}T00:00`).getDay();
  return DAY_LETTERS[dow === 0 ? 6 : dow - 1];
}

export function formatDayLabel(key: string): string {
  return new Date(`${key}T00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function formatLongDate(date = new Date()): string {
  return date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}

// Consecutive saved days counting back from today (or yesterday), where a rest
// day keeps the chain alive without adding a day to the count.
export function streakWithRest(
  entries: { date: string | Date }[],
  restDays: string[],
  now = new Date(),
): number {
  const saved = new Set(entries.map((entry) => dayKey(entry.date)));
  const rest = new Set(restDays);
  const member = (key: string) => saved.has(key) || rest.has(key);

  const todayKey = dayKey(now);
  const yesterdayKey = dayKey(addDays(now, -1));

  let cursor: Date;
  if (member(todayKey)) cursor = startOfDay(now);
  else if (member(yesterdayKey)) cursor = addDays(now, -1);
  else return 0;

  let count = 0;
  while (member(dayKey(cursor))) {
    if (saved.has(dayKey(cursor))) count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function weekProgress(
  entries: { date: string | Date }[],
  restDays: string[],
  now = new Date(),
): WeekProgress {
  const keys = weekDateKeys(now);
  const todayKey = dayKey(now);
  const saved = new Set(entries.map((entry) => dayKey(entry.date)));
  const rest = new Set(restDays);

  const days: WeekDay[] = keys.map((key) => {
    let status: DayStatus;
    if (saved.has(key)) status = "done";
    else if (rest.has(key)) status = "rest";
    else if (key === todayKey) status = "draft";
    else if (key > todayKey) status = "future";
    else status = "missed";
    return { key, letter: dayLetter(key), status };
  });

  const logged = days.filter((day) => day.status === "done").length;
  return { days, logged, goal: WEEK_GOAL, met: logged >= WEEK_GOAL };
}

export function weekChart(
  entries: HistoryEntry[],
  todayDraftKcal: number,
  restDays: string[],
  goalCalories: number,
  now = new Date(),
): WeekChart {
  const keys = weekDateKeys(now);
  const todayKey = dayKey(now);
  const rest = new Set(restDays);
  const byDay = new Map<string, number>();
  for (const entry of entries) {
    const key = dayKey(entry.date);
    byDay.set(key, (byDay.get(key) ?? 0) + entry.calories);
  }

  const days: WeekChartDay[] = keys.map((key) => {
    let calories = 0;
    let state: WeekChartDay["state"];
    if (byDay.has(key)) {
      calories = Math.round(byDay.get(key)!);
      state = "saved";
    } else if (key === todayKey) {
      calories = Math.max(0, Math.round(todayDraftKcal));
      state = rest.has(key) ? "rest" : calories > 0 ? "draft" : "none";
    } else if (rest.has(key)) {
      state = "rest";
    } else if (key > todayKey) {
      state = "future";
    } else {
      state = "none";
    }
    return {
      key,
      letter: dayLetter(key),
      calories,
      state,
      over: state !== "future" && goalCalories > 0 && calories > goalCalories,
    };
  });

  const max = Math.max(goalCalories, ...days.map((day) => day.calories), 1);
  return { days, goalCalories, max };
}

// ---------------------------------------------------------------------------
// Device-local preferences (rest days, widget sizes)
// ---------------------------------------------------------------------------

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export const REST_STORAGE_PREFIX = "pip:rest:";
export const WIDGET_STORAGE_PREFIX = "pip:widgets:";
export const restStorageKey = (userId: string) => `${REST_STORAGE_PREFIX}${userId}`;
export const widgetStorageKey = (userId: string) => `${WIDGET_STORAGE_PREFIX}${userId}`;

export function clearUserPreferences(userId: string, storage?: StorageLike | null): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.removeItem(restStorageKey(userId));
    target.removeItem(widgetStorageKey(userId));
  } catch {
    // Storage unavailable
  }
}

export function clearAllDevicePreferences(
  storage?: KeyIterableStorage | null,
): void {
  let target: KeyIterableStorage | null;
  if (storage !== undefined) {
    target = storage;
  } else {
    try {
      target = typeof localStorage !== "undefined" ? localStorage : null;
    } catch {
      target = null;
    }
  }
  if (!target) return;
  try {
    const keys: string[] = [];
    for (let index = 0; index < target.length; index++) {
      const key = target.key(index);
      if (
        key &&
        (key.startsWith(REST_STORAGE_PREFIX) || key.startsWith(WIDGET_STORAGE_PREFIX))
      ) {
        keys.push(key);
      }
    }
    for (const key of keys) target.removeItem(key);
  } catch {
    // Storage unavailable
  }
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseRestDays(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((v): v is string => typeof v === "string" && DATE_KEY_RE.test(v)))].sort();
  } catch {
    return [];
  }
}

export function readRestDays(userId: string, storage?: StorageLike | null): string[] {
  const target = resolveStorage(storage);
  if (!target) return [];
  try {
    return parseRestDays(target.getItem(restStorageKey(userId)));
  } catch {
    return [];
  }
}

export function writeRestDays(userId: string, days: string[], storage?: StorageLike | null): string[] {
  const unique = [...new Set(days.filter((d) => DATE_KEY_RE.test(d)))].sort();
  const target = resolveStorage(storage);
  try {
    target?.setItem(restStorageKey(userId), JSON.stringify(unique));
  } catch {
    // Storage can be unavailable; rest state stays in memory for this visit
  }
  return unique;
}

export function toggleRestDay(userId: string, key: string, storage?: StorageLike | null): string[] {
  const current = readRestDays(userId, storage);
  const next = current.includes(key) ? current.filter((day) => day !== key) : [...current, key];
  return writeRestDays(userId, next, storage);
}

export function parseWidgetSizes(raw: string | null): WidgetSizes {
  const sizes = { ...DEFAULT_WIDGET_SIZES };
  if (!raw) return sizes;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      for (const key of Object.keys(sizes) as WidgetKey[]) {
        const value = (parsed as Record<string, unknown>)[key];
        if (value === "small" || value === "medium") sizes[key] = value;
      }
    }
  } catch {
    // Ignore malformed storage and use defaults
  }
  return sizes;
}

export function readWidgetSizes(userId: string, storage?: StorageLike | null): WidgetSizes {
  const target = resolveStorage(storage);
  if (!target) return { ...DEFAULT_WIDGET_SIZES };
  try {
    return parseWidgetSizes(target.getItem(widgetStorageKey(userId)));
  } catch {
    return { ...DEFAULT_WIDGET_SIZES };
  }
}

export function writeWidgetSize(
  userId: string,
  widget: WidgetKey,
  size: WidgetSize,
  storage?: StorageLike | null,
): WidgetSizes {
  const next = { ...readWidgetSizes(userId, storage), [widget]: size };
  const target = resolveStorage(storage);
  try {
    target?.setItem(widgetStorageKey(userId), JSON.stringify(next));
  } catch {
    // Storage can be unavailable; size stays for this visit
  }
  return next;
}

