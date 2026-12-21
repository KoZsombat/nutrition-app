import { describe, expect, it } from "vitest";
import {
  DEFAULT_WIDGET_SIZES,
  clearAllDevicePreferences,
  clearUserPreferences,
  dayKey,
  dayLetter,
  parseRestDays,
  parseWidgetSizes,
  readRestDays,
  readWidgetSizes,
  startOfWeek,
  streakWithRest,
  toggleRestDay,
  weekChart,
  weekDateKeys,
  weekProgress,
  writeRestDays,
  writeWidgetSize,
} from "../progress";
import { groupByDay, parseNumber, resolveWaterGoal } from "../utils";
import type { HistoryEntry } from "../types";

const localDate = (year: number, monthIndex: number, day: number) =>
  new Date(year, monthIndex, day, 12);

function entry(date: Date, calories = 500): HistoryEntry {
  return {
    id: 1,
    date: date.toISOString(),
    calories,
    protein: 30,
    carbs: 50,
    fat: 15,
  };
}

describe("day helpers", () => {
  it("formats local day keys and weekday letters", () => {
    const sunday = localDate(2026, 11, 20);
    expect(dayKey(sunday)).toBe("2026-12-20");
    expect(dayLetter("2026-12-20")).toBe("S");
    expect(dayLetter("2026-12-21")).toBe("M");
    expect(dayLetter("2026-12-19")).toBe("S");
  });

  it("starts the week on Monday", () => {
    const sunday = localDate(2026, 11, 20);
    expect(dayKey(startOfWeek(sunday))).toBe("2026-12-14");
    expect(weekDateKeys(sunday)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
  });
});

describe("streakWithRest", () => {
  const now = localDate(2026, 11, 20); // Sunday

  it("counts consecutive saved days back from today", () => {
    const entries = [entry(localDate(2026, 11, 20)), entry(localDate(2026, 11, 19))];
    expect(streakWithRest(entries, [], now)).toBe(2);
  });

  it("counts back from yesterday when today is not saved yet", () => {
    const entries = [entry(localDate(2026, 11, 19)), entry(localDate(2026, 11, 18))];
    expect(streakWithRest(entries, [], now)).toBe(2);
  });

  it("bridges a rest day without adding it to the count", () => {
    const entries = [entry(localDate(2026, 11, 20)), entry(localDate(2026, 11, 18))];
    expect(streakWithRest(entries, ["2026-12-19"], now)).toBe(2);
  });

  it("holds today's streak on a rest day", () => {
    const entries = [entry(localDate(2026, 11, 19)), entry(localDate(2026, 11, 18))];
    expect(streakWithRest(entries, ["2026-12-20"], now)).toBe(2);
  });

  it("returns zero for a rest day alone", () => {
    expect(streakWithRest([], ["2026-12-20"], now)).toBe(0);
  });

  it("breaks after two missed days", () => {
    const entries = [entry(localDate(2026, 11, 17))];
    expect(streakWithRest(entries, [], now)).toBe(0);
  });
});

describe("weekProgress", () => {
  const now = localDate(2026, 11, 17); // Thursday

  it("marks done, rest, draft, future and missed days", () => {
    const entries = [entry(localDate(2026, 11, 14)), entry(localDate(2026, 11, 16))];
    const progress = weekProgress(entries, ["2026-12-15"], now);
    expect(progress.days.map((day) => day.status)).toEqual([
      "done",
      "rest",
      "done",
      "draft",
      "future",
      "future",
      "future",
    ]);
    expect(progress.logged).toBe(2);
    expect(progress.goal).toBe(6);
    expect(progress.met).toBe(false);

    const earlier = weekProgress([entry(localDate(2026, 11, 10))], [], now);
    expect(earlier.days[0].status).toBe("missed");
  });
});

describe("weekChart", () => {
  const now = localDate(2026, 11, 17); // Thursday

  it("sums saved days, keeps today's draft and marks rest", () => {
    const entries = [
      { ...entry(localDate(2026, 11, 14), 1200), id: 1 },
      { ...entry(localDate(2026, 11, 14), 800), id: 2 },
    ];
    const chart = weekChart(entries, 650, ["2026-12-15"], 2000, now);
    const monday = chart.days[0];
    const tuesday = chart.days[1];
    const thursday = chart.days[3];
    expect(monday.calories).toBe(2000);
    expect(monday.state).toBe("saved");
    expect(monday.over).toBe(false);
    expect(tuesday.state).toBe("rest");
    expect(thursday.state).toBe("draft");
    expect(thursday.calories).toBe(650);
    expect(chart.goalCalories).toBe(2000);
    expect(chart.max).toBe(2000);
  });

  it("flags a saved day above the calorie goal", () => {
    const chart = weekChart([entry(localDate(2026, 11, 14), 2500)], 0, [], 2000, now);
    expect(chart.days[0].over).toBe(true);
  });
});

describe("device-local preferences", () => {
  function memoryStorage() {
    const data = new Map<string, string>();
    return {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    };
  }

  function iterableStorage() {
    const data = new Map<string, string>();
    return {
      get length() {
        return data.size;
      },
      key: (index: number) => [...data.keys()][index] ?? null,
      removeItem: (key: string) => void data.delete(key),
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  }

  it("parses and writes valid rest days only, sorted and unique", () => {
    expect(parseRestDays("not-json")).toEqual([]);
    expect(parseRestDays(JSON.stringify(["2026-12-20", "bad", 3, "2026-12-20"]))).toEqual([
      "2026-12-20",
    ]);
    const storage = memoryStorage();
    const written = writeRestDays("u1", ["2026-12-20", "nope", "2026-12-19"], storage);
    expect(written).toEqual(["2026-12-19", "2026-12-20"]);
    expect(readRestDays("u1", storage)).toEqual(["2026-12-19", "2026-12-20"]);
    expect(toggleRestDay("u1", "2026-12-20", storage)).toEqual(["2026-12-19"]);
    expect(toggleRestDay("u1", "2026-12-21", storage)).toEqual(["2026-12-19", "2026-12-21"]);
  });

  it("reads, parses and writes widget sizes", () => {
    expect(parseWidgetSizes("{bad")).toEqual(DEFAULT_WIDGET_SIZES);
    expect(parseWidgetSizes(JSON.stringify({ today: "medium", water: "huge" }))).toEqual({
      ...DEFAULT_WIDGET_SIZES,
      today: "medium",
    });
    const storage = memoryStorage();
    expect(readWidgetSizes("u1", storage)).toEqual(DEFAULT_WIDGET_SIZES);
    expect(writeWidgetSize("u1", "week", "small", storage)).toEqual({
      ...DEFAULT_WIDGET_SIZES,
      week: "small",
    });
    expect(readWidgetSizes("u1", storage).week).toBe("small");
  });

  it("clears one user's rest-day and widget-size keys", () => {
    const storage = memoryStorage();
    writeRestDays("u1", ["2026-12-20"], storage);
    writeWidgetSize("u1", "week", "small", storage);
    writeRestDays("u2", ["2026-12-21"], storage);

    clearUserPreferences("u1", storage);
    expect(readRestDays("u1", storage)).toEqual([]);
    expect(readWidgetSizes("u1", storage)).toEqual(DEFAULT_WIDGET_SIZES);
    expect(readRestDays("u2", storage)).toEqual(["2026-12-21"]);
  });

  it("clears all device rest-day and widget-size keys only", () => {
    const storage = iterableStorage();
    writeRestDays("u1", ["2026-12-20"], storage);
    writeWidgetSize("u1", "week", "small", storage);
    storage.setItem("pip:session", "{}");
    storage.setItem("theme", "dark");

    clearAllDevicePreferences(storage);
    expect(readRestDays("u1", storage)).toEqual([]);
    expect(readWidgetSizes("u1", storage)).toEqual(DEFAULT_WIDGET_SIZES);
    expect(storage.getItem("pip:session")).toBe("{}");
    expect(storage.getItem("theme")).toBe("dark");
  });
});

describe("shared helpers", () => {
  it("groups history by the shared local day key", () => {
    const morning = entry(localDate(2026, 11, 20), 300);
    const evening = { ...entry(localDate(2026, 11, 20), 500), id: 2 };
    const grouped = groupByDay([morning, evening, entry(localDate(2026, 11, 19), 700)]);
    expect(grouped.map((day) => [day.date, day.calories])).toEqual([
      ["2026-12-20", 800],
      ["2026-12-19", 700],
    ]);
  });

  it("falls back to 2 L when the water goal is zero or negative", () => {
    expect(resolveWaterGoal(0)).toBe(2);
    expect(resolveWaterGoal(-1)).toBe(2);
    expect(resolveWaterGoal(3.5)).toBe(3.5);
  });

  it("parses comma decimals and rejects other text", () => {
    expect(parseNumber("1,5")).toBe(1.5);
    expect(parseNumber("abc")).toBeNaN();
  });
});
