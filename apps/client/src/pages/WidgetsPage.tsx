import { useEffect, useMemo, useState, type ReactNode } from "react";
import { LuTriangleAlert } from "react-icons/lu";
import InlineError from "../components/InlineError";
import ScreenSkeleton from "../components/ScreenSkeleton";
import Pip from "../components/StreakBand";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { useTheme } from "../hooks/useTheme";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import {
  nativeWidgetPlatform,
  pinNativeWidget,
  pushNativeWidgetSnapshot,
  type NativePlatform,
} from "../lib/nativeWidgets";
import { CACHE_KEYS } from "../lib/offline";
import { useToast } from "../lib/toast";
import { buildWidgetSnapshot } from "../lib/widgetSnapshot";
import {
  dayKey,
  readRestDays,
  readWidgetSizes,
  streakWithRest,
  weekProgress,
  writeWidgetSize,
  type WidgetKey,
  type WidgetSize,
  type WidgetSizes,
} from "../lib/progress";
import { dayMacros, resolveWaterGoal } from "../lib/utils";

const BOTTLE_LITERS = 0.25;
const fmt = (n: number) => Math.round(n).toLocaleString();
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const WIDGET_NAMES: Record<WidgetKey, string> = {
  today: "Today",
  water: "Water",
  streak: "Streak",
  week: "This week",
};

function WidgetScene() {
  return (
    <svg
      className="widget-canvas"
      viewBox="0 0 600 272"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <rect style={{ fill: "var(--canvas-ground)" }} width="600" height="272" />
      <circle
        style={{ fill: "var(--scene-sun)", opacity: "var(--scene-sun-opacity)" }}
        cx="88"
        cy="82"
        r="48"
      />
      <g transform="translate(505 60) rotate(22) scale(.46)">
        <path
          style={{ fill: "var(--canvas-leaf-light)" }}
          d="M0 0C42-55 108-64 158-30C118 30 58 44 0 0Z"
        />
        <path
          style={{
            fill: "none",
            stroke: "var(--scene-leaf-vein)",
            strokeWidth: 6,
            strokeLinecap: "round",
            opacity: "var(--scene-leaf-vein-opacity)",
          }}
          d="M8-2C50-16 98-25 150-30"
        />
      </g>
      <path
        style={{ fill: "var(--canvas-l2)" }}
        d="M0 184C120 148 240 164 360 194C452 216 536 208 600 184V272H0Z"
      />
      <path
        style={{ fill: "var(--canvas-l3)" }}
        d="M0 228C140 200 270 218 402 242C490 256 552 250 600 240V272H0Z"
      />
      <path
        style={{
          fill: "none",
          stroke: "var(--scene-stroke)",
          strokeWidth: 6,
          strokeLinecap: "round",
        }}
        d="M32 246C78 220 124 216 170 230"
      />
      <g transform="translate(512 250) rotate(-16) scale(.44)">
        <path
          style={{ fill: "var(--canvas-leaf-deep)" }}
          d="M0 0C42-55 108-64 158-30C118 30 58 44 0 0Z"
        />
        <path
          style={{
            fill: "none",
            stroke: "var(--scene-deep-vein)",
            strokeWidth: 6,
            strokeLinecap: "round",
            opacity: "var(--scene-deep-vein-opacity)",
          }}
          d="M8-2C50-16 98-25 150-30"
        />
      </g>
    </svg>
  );
}

type WidgetShellProps = {
  name: string;
  widgetKey: WidgetKey;
  size: WidgetSize;
  onSize: (key: WidgetKey, size: WidgetSize) => void;
  onAdd?: () => void;
  children: ReactNode;
};

function WidgetShell({ name, widgetKey, size, onSize, onAdd, children }: WidgetShellProps) {
  const wide = size === "medium";
  return (
    <div className={`widget-col${wide ? " widget-col--wide" : ""}`}>
      <section
        className={`widget ${wide ? "widget--wide" : "widget--small"}`}
        aria-label={`${name} widget, ${wide ? "medium" : "small"}`}
      >
        <WidgetScene />
        {children}
      </section>
      <div className="widget-controls" role="group" aria-label={`${name} widget size`}>
        {(["small", "medium"] as const).map((option) => (
          <button
            key={option}
            type="button"
            className="chip"
            aria-pressed={size === option}
            onClick={() => onSize(widgetKey, option)}
          >
            {option === "small" ? "Small" : "Medium"}
          </button>
        ))}
      </div>
      {onAdd && (
        <button type="button" className="btn btn-secondary btn-small widget-add" onClick={onAdd}>
          Add to Home Screen
        </button>
      )}
    </div>
  );
}

export default function WidgetsPage() {
  const userId = useUserId();
  const toast = useToast();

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

  const [sizes, setSizes] = useState<WidgetSizes>(() => readWidgetSizes(userId));
  const restDays = useMemo(() => readRestDays(userId), [userId]);
  const [platform, setPlatform] = useState<NativePlatform | null>(null);
  const [nativeHint, setNativeHint] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void nativeWidgetPlatform().then((value) => {
      if (active) setPlatform(value);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadData = loadQuery.data;
  const profile = profileQuery.data;
  const intake = intakeQuery.data;
  const history = historyQuery.data ?? [];
  const theme = useTheme();

  useEffect(() => {
    if (!loadData || !profile || !intake) return;
    void pushNativeWidgetSnapshot(
      buildWidgetSnapshot({
        loadData,
        profile,
        intake,
        history: historyQuery.data ?? [],
        restDays,
        theme,
      }),
    );
  }, [loadData, profile, intake, historyQuery.data, restDays, theme]);

  if (!loadData || !profile || !intake) {
    const loadError = loadQuery.error ?? profileQuery.error ?? intakeQuery.error;
    if (loadError) {
      return (
        <div className="screen">
          <div className="state-error-card" role="alert">
            <span className="state-error-icon" aria-hidden="true">
              <LuTriangleAlert size={24} />
            </span>
            <h2>Widgets didn't load</h2>
            <p>{loadError}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                void loadQuery.reload();
                void profileQuery.reload();
                void intakeQuery.reload();
                void historyQuery.reload();
              }}
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="screen">
        <ScreenSkeleton />
      </div>
    );
  }

  const goals = profile.nut_values;
  const totals = dayMacros(loadData.consumed, loadData.meals, loadData.foods);
  const now = new Date();
  const streak = streakWithRest(history, restDays, now);
  const progress = weekProgress(history, restDays, now);
  const resting = restDays.includes(dayKey(now));

  const water = intake.water.liters;
  const waterGoal = resolveWaterGoal(goals.waterGoal);
  const bottles = Math.max(0, Math.round(water / BOTTLE_LITERS));
  const goalBottles = clamp(Math.round(waterGoal / BOTTLE_LITERS), 1, 12);

  const macros = [
    { label: "P", name: "protein", current: totals.protein, goal: goals.protein, bar: "bar-protein" },
    { label: "C", name: "carbs", current: totals.carbs, goal: goals.carbs, bar: "bar-carbs" },
    { label: "F", name: "fat", current: totals.fat, goal: goals.fat, bar: "bar-fat" },
  ];
  const macroLabel = `Macros: protein ${Math.round(totals.protein)} of ${Math.round(
    goals.protein,
  )} grams, carbs ${Math.round(totals.carbs)} of ${Math.round(goals.carbs)} grams, fat ${Math.round(
    totals.fat,
  )} of ${Math.round(goals.fat)} grams`;

  function handleSize(widget: WidgetKey, size: WidgetSize) {
    setSizes(writeWidgetSize(userId, widget, size));
  }

  async function handleAdd(widget: WidgetKey) {
    const name = WIDGET_NAMES[widget];
    if (platform === "ios") {
      setNativeHint(
        `To add the ${name} widget on iPhone: touch and hold the Home Screen, tap + in the top-left corner, search for Nutrition App, then choose ${name}.`,
      );
      return;
    }
    if (platform !== "android") {
      setNativeHint("Home Screen widgets are available in the Android and iOS apps.");
      return;
    }
    const result = await pinNativeWidget(widget);
    if (result.requested) {
      setNativeHint(null);
      toast.show("Confirm the widget prompt on your Home Screen.");
      return;
    }
    setNativeHint(
      result.supported
        ? `Couldn't open the widget prompt. Touch and hold an empty spot on your Home Screen, choose Widgets, then pick Nutrition App → ${name}.`
        : `This launcher doesn't support one-tap pinning. Touch and hold an empty spot on your Home Screen, choose Widgets, then pick Nutrition App → ${name}.`,
    );
  }

  const refreshError =
    loadQuery.error ?? profileQuery.error ?? intakeQuery.error ?? historyQuery.error;
  const canAdd = platform === "android" || platform === "ios";

  function retryAll() {
    void loadQuery.reload();
    void profileQuery.reload();
    void intakeQuery.reload();
    void historyQuery.reload();
  }

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <p className="date">Home screen</p>
          <h1>Widgets</h1>
        </div>
        <span className="pill">Live from Today</span>
      </div>
      <p className="screen-lead">
        Glanceable tiles for Today, water, your streak and this week. Choose a size for each; they
        follow Night or Meadow and update as you log.
      </p>

      {nativeHint && (
        <p className="widget-native-note" role="status">
          {nativeHint}
        </p>
      )}

      {refreshError && (
        <InlineError
          title="Showing data saved on this device"
          copy={`Couldn't refresh from the server: ${refreshError}`}
          actionLabel="Retry"
          onAction={retryAll}
        />
      )}

      <div className="widget-home">
        <WidgetShell
          name="Today"
          widgetKey="today"
          size={sizes.today}
          onSize={handleSize}
          onAdd={canAdd ? () => void handleAdd("today") : undefined}
        >
          <div className="w-main">
            <p className="widget-label">Today</p>
            <p className="widget-big">
              <span>{fmt(totals.calories)}</span>
              <span className="unit">kcal</span>
            </p>
            <p className="widget-sub">
              {goals.calories > 0 ? `of ${fmt(goals.calories)} kcal goal` : "No daily goal set"}
            </p>
          </div>
          <div className="widget-macros" role="img" aria-label={macroLabel}>
            {macros.map((macro) => (
              <div className="w-macro" key={macro.label}>
                <span className="w-macro-label" aria-hidden="true">
                  {macro.label}
                </span>
                <span className="w-bar" aria-hidden="true">
                  <span
                    className={macro.bar}
                    style={{
                      transform: `scaleX(${
                        macro.goal > 0 ? clamp(macro.current / macro.goal, 0, 1) : 0
                      })`,
                    }}
                  />
                </span>
              </div>
            ))}
          </div>
        </WidgetShell>

        <WidgetShell
          name="Water"
          widgetKey="water"
          size={sizes.water}
          onSize={handleSize}
          onAdd={canAdd ? () => void handleAdd("water") : undefined}
        >
          <div className="w-main">
            <p className="widget-label">Water</p>
            <p className="widget-big">
              <span>{water.toFixed(2)}</span>
              <span className="unit">L</span>
            </p>
            <p className="widget-sub">of {waterGoal.toFixed(2)} L goal</p>
          </div>
          <div
            className="w-pips"
            role="img"
            aria-label={`Water: ${bottles} of ${goalBottles} bottles of 0.25 litres`}
          >
            {Array.from({ length: goalBottles }, (_, index) => (
              <span
                key={index}
                className={`w-pip${index < bottles ? " w-pip--on" : ""}`}
                aria-hidden="true"
              />
            ))}
          </div>
        </WidgetShell>

        <WidgetShell
          name="Streak"
          widgetKey="streak"
          size={sizes.streak}
          onSize={handleSize}
          onAdd={canAdd ? () => void handleAdd("streak") : undefined}
        >
          <div className="w-main">
            <p className="widget-label">Streak</p>
            <p className="widget-big">
              {streak} {streak === 1 ? "day" : "days"}
              {resting ? " · rest" : ""}
            </p>
            <p className="widget-sub">
              {progress.logged} of {progress.goal} days this week
            </p>
          </div>
          <div className="w-pip-stage">
            <Pip leaves={streak} resting={resting} size="xs" />
          </div>
        </WidgetShell>

        <WidgetShell
          name="This week"
          widgetKey="week"
          size={sizes.week}
          onSize={handleSize}
          onAdd={canAdd ? () => void handleAdd("week") : undefined}
        >
          <div className="w-main">
            <p className="widget-label">This week</p>
            <p className="widget-big">
              {progress.logged} of {progress.goal}
            </p>
            <p className="widget-sub">days logged this week</p>
          </div>
          <div
            className="w-weekdots"
            role="img"
            aria-label={`This week: ${progress.days
              .map((day) => `${day.key} ${day.status}`)
              .join(", ")}`}
          >
            {progress.days.map((day) => {
              let cls = "w-day";
              if (day.status === "done") cls += " w-day--done";
              else if (day.status === "draft") cls += " w-day--today";
              else if (day.status === "rest" || day.status === "future") cls += " w-day--rest";
              return (
                <span key={day.key} className={cls} aria-hidden="true">
                  {day.letter}
                </span>
              );
            })}
          </div>
        </WidgetShell>
      </div>
    </div>
  );
}
