import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LuCheck,
  LuDroplet,
  LuMinus,
  LuPill,
  LuPlus,
  LuTrash2,
  LuTriangleAlert,
  LuUtensils,
} from "react-icons/lu";
import ConfirmDialog from "../components/ConfirmDialog";
import InlineError from "../components/InlineError";
import ProgressRing from "../components/ProgressRing";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { StreakBand } from "../components/StreakBand";
import { useToast } from "../lib/toast";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { useOnline } from "../hooks/useOnline";
import { useTheme } from "../hooks/useTheme";
import { errorText } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import {
  CACHE_KEYS,
  ensureSynced,
  isOnline,
  logConsumed,
  setCreatineLocal,
  setWaterLocal,
  unlogConsumed,
} from "../lib/offline";
import { pushNativeWidgetSnapshot } from "../lib/nativeWidgets";
import { buildWidgetSnapshot } from "../lib/widgetSnapshot";
import {
  dayKey,
  formatLongDate,
  readRestDays,
  streakWithRest,
  toggleRestDay,
  weekProgress,
} from "../lib/progress";
import type { Consumed, Goals, Meal } from "../lib/types";
import { byId, dayMacros, mealMacros, resolveWaterGoal, roundMacros } from "../lib/utils";

const BOTTLE_LITERS = 0.25;
const MEAL_TINTS = ["meal-tile--1", "meal-tile--2", "meal-tile--3"];

const fmt = (n: number) => Math.round(n).toLocaleString();

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

type SaveError = { title: string; copy: string; canRetry: boolean };

export default function HomePage() {
  const userId = useUserId();
  const navigate = useNavigate();
  const toast = useToast();
  const online = useOnline();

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
  const [animateLeaf, setAnimateLeaf] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [waterBusy, setWaterBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<SaveError | null>(null);
  const savedDayRef = useRef<string | null>(null);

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

  const mealsById = useMemo(() => byId(loadData?.meals ?? []), [loadData?.meals]);
  const foodsById = useMemo(() => byId(loadData?.foods ?? []), [loadData?.foods]);

  const totals = useMemo(
    () =>
      loadData
        ? dayMacros(loadData.consumed, loadData.meals, loadData.foods)
        : { calories: 0, protein: 0, carbs: 0, fat: 0 },
    [loadData],
  );

  if (!loadData || !profile || !intake) {
    const loadError = loadQuery.error ?? profileQuery.error ?? intakeQuery.error;
    if (loadError) {
      return (
        <div className="screen">
          <div className="state-error-card" role="alert">
            <span className="state-error-icon" aria-hidden="true">
              <LuTriangleAlert size={24} />
            </span>
            <h2>Today didn't load</h2>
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
        <ScreenSkeleton variant="today" />
      </div>
    );
  }

  const goals: Goals = profile.nut_values;
  const consumed = loadData.consumed;
  const water = intake.water.liters;
  const waterGoal = resolveWaterGoal(goals.waterGoal);
  const hasCalorieGoal = goals.calories > 0;
  const percent = hasCalorieGoal ? (totals.calories / goals.calories) * 100 : 0;
  const clampedPercent = clamp(percent, 0, 100);
  const isOver = percent > 100;
  const firstName = profile.user.name?.trim().split(" ")[0];

  const now = new Date();
  const todayKey = dayKey(now);
  const resting = restDays.includes(todayKey);
  const streak = streakWithRest(history, restDays, now);
  const progress = weekProgress(history, restDays, now);

  const bottles = Math.max(0, Math.round(water / BOTTLE_LITERS));
  const goalBottles = clamp(Math.round(waterGoal / BOTTLE_LITERS), 1, 12);

  const macros: { label: string; current: number; goal: number; bar: string }[] = [
    { label: "Protein", current: totals.protein, goal: goals.protein, bar: "bar-protein" },
    { label: "Carbs", current: totals.carbs, goal: goals.carbs, bar: "bar-carbs" },
    { label: "Fat", current: totals.fat, goal: goals.fat, bar: "bar-fat" },
  ];

  function handleWater(nextLiters: number) {
    if (waterBusy) return;
    const clamped = Math.max(0, Number(nextLiters.toFixed(2)));
    setActionError(null);
    setWaterBusy(true);
    void setWaterLocal(userId, clamped)
      .then((next) => {
        if (next) intakeQuery.setData(next);
        else void intakeQuery.reload();
      })
      .catch((e) => {
        setActionError(errorText(e));
        void intakeQuery.reload();
      })
      .finally(() => setWaterBusy(false));
  }

  function handleCreatine(done: boolean) {
    setActionError(null);
    void setCreatineLocal(userId, done)
      .then((next) => {
        if (next) intakeQuery.setData(next);
        else void intakeQuery.reload();
      })
      .catch((e) => {
        setActionError(errorText(e));
        void intakeQuery.reload();
      });
  }

  async function handleDelete(item: Consumed, mealName: string) {
    setActionError(null);
    try {
      await unlogConsumed(userId, item.id, item.mealId);
      loadQuery.setData((prev) =>
        prev
          ? { ...prev, consumed: prev.consumed.filter((c) => String(c.id) !== String(item.id)) }
          : prev,
      );
      toast.show(`Removed ${mealName}`, {
        actionLabel: "Undo",
        onAction: () => {
          void logConsumed(userId, item.mealId).then((added) => {
            loadQuery.setData((prev) =>
              prev ? { ...prev, consumed: [...prev.consumed, added] } : prev,
            );
            toast.show(`Logged ${mealName} again`);
          });
        },
      });
    } catch (e) {
      setActionError(errorText(e));
      void loadQuery.reload();
    }
  }

  function handleToggleRest() {
    const next = toggleRestDay(userId, todayKey);
    setRestDays(next);
    toast.show(next.includes(todayKey) ? "Rest day set — the streak holds" : "Rest day ended");
  }

  function openSaveDialog() {
    setSaveError(null);
    if (consumed.length === 0) {
      setSaveError({
        title: "Log at least one meal first",
        copy: "Add a meal to Today, then save the day to History and grow a leaf on Pip.",
        canRetry: false,
      });
      return;
    }
    if (!online) {
      setSaveError({
        title: "Can't save the day while offline",
        copy: "Your meals, water and creatine are saved on this device and sync when you're back online. Connect to move the day to History.",
        canRetry: false,
      });
      return;
    }
    setConfirmOpen(true);
  }

  async function handleFinishDay() {
    if (!isOnline()) {
      setConfirmOpen(false);
      openSaveDialog();
      return;
    }
    setFinishing(true);
    setSaveError(null);
    let savedTotals: string | null = null;
    try {
      const synced = await ensureSynced(userId);
      if (!synced.ok) {
        throw new Error(
          synced.error && synced.error !== "offline"
            ? `Pending changes couldn't sync: ${synced.error}`
            : "Pending changes haven't synced yet.",
        );
      }
      // Only send the history entry once, even if a later reset step failed
      savedTotals = JSON.stringify(totals);
      if (savedDayRef.current !== savedTotals) {
        await api.addHistory(userId, totals);
        savedDayRef.current = savedTotals;
      }
      await api.clearConsumed(userId);
      await api.setWater(userId, 0);
      await api.setCreatine(userId, false);
      savedDayRef.current = null;
      loadQuery.setData((prev) => (prev ? { ...prev, consumed: [] } : prev));
      intakeQuery.setData({ water: { liters: 0 }, creatine: { done: false } });
      setConfirmOpen(false);
      setAnimateLeaf(true);
      window.setTimeout(() => setAnimateLeaf(false), 600);
      toast.show("Day saved to History", {
        actionLabel: "View",
        onAction: () => navigate("/history"),
      });
      void loadQuery.reload();
      void intakeQuery.reload();
      void historyQuery.reload();
    } catch (e) {
      setConfirmOpen(false);
      const totalsSaved = savedTotals !== null && savedDayRef.current === savedTotals;
      setSaveError({
        title: totalsSaved ? "Day totals saved, reset didn't finish" : "Couldn't save the day",
        copy: totalsSaved
          ? `${errorText(e)} Retry to finish resetting today without saving the day again.`
          : `${errorText(e)} Nothing was saved; your day is still here. Retry to save it.`,
        canRetry: true,
      });
    } finally {
      setFinishing(false);
    }
  }

  const heroLabel = hasCalorieGoal
    ? `Calories: ${fmt(totals.calories)} of ${fmt(goals.calories)}, ${Math.round(percent)} percent`
    : `Calories: ${fmt(totals.calories)} logged, no daily goal set`;

  const refreshError =
    loadQuery.error ?? profileQuery.error ?? intakeQuery.error ?? historyQuery.error;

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
          <p className="date">{formatLongDate(now)}</p>
          <h1>{firstName ? `${greeting(now.getHours())}, ${firstName}` : greeting(now.getHours())}</h1>
        </div>
        <span className="pill">
          {consumed.length} {consumed.length === 1 ? "meal" : "meals"}
        </span>
      </div>

      {actionError && <InlineError title={actionError} />}
      {refreshError && (
        <InlineError
          title="Showing data saved on this device"
          copy={`Couldn't refresh from the server: ${refreshError}`}
          actionLabel="Retry"
          onAction={retryAll}
        />
      )}

      <article className="hero-card">
        <svg
          className="hero-canvas"
          viewBox="0 0 390 240"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
          focusable="false"
        >
          <rect className="cv-ground" width="390" height="240" />
          <circle className="cv-sun" cx="364" cy="32" r="40" />
          <path className="cv-sun-stroke" d="M318 32h-12M324 55l-10 6M341 72l-6 10M364 78v8" />
          <g transform="translate(332 100) rotate(18) scale(.42)">
            <path className="cv-leaf-light" d="M0 0C42-55 108-64 158-30C118 30 58 44 0 0Z" />
            <path className="cv-vein" d="M8-2C50-16 98-25 150-30" />
          </g>
          <path className="cv-berry" d="M354 168C374 190 380 212 374 232" />
          <path
            className="cv-l1"
            d="M0 176C86 150 168 166 248 196C310 220 356 224 390 214V240H0Z"
          />
          <path
            className="cv-l2"
            d="M0 202C96 178 184 194 268 218C322 232 362 234 390 228V240H0Z"
          />
          <path
            className="cv-l3"
            d="M0 224C110 206 210 216 290 232C330 238 366 238 390 236V240H0Z"
          />
        </svg>

        <div className="hero-top">
          <ProgressRing percent={clampedPercent} label={heroLabel} />
          <div className="hero-num">
            <p className="hero-kcal">
              <span>{fmt(totals.calories)}</span>
              <span className="unit"> kcal</span>
            </p>
            <p className="hero-goal">
              {hasCalorieGoal ? (
                <>
                  of {fmt(goals.calories)} kcal goal
                </>
              ) : (
                "No daily calorie goal yet"
              )}
            </p>
            {hasCalorieGoal ? (
              <span className={`status-chip${isOver ? " status-chip--over" : ""}`}>
                {isOver ? (
                  <LuTriangleAlert size={12} aria-hidden="true" />
                ) : (
                  <LuCheck size={12} aria-hidden="true" />
                )}
                {isOver ? "Over goal" : "On track"}
              </span>
            ) : (
              <button
                type="button"
                className="status-chip"
                style={{ border: 0, cursor: "pointer" }}
                onClick={() => navigate("/settings")}
              >
                Set a goal
              </button>
            )}
          </div>
        </div>

        <div className="macro-grid">
          {macros.map((macro) => (
            <div className="macro" key={macro.label}>
              <span className="macro-label">{macro.label}</span>
              <span className="macro-val">
                <strong>{Math.round(macro.current)}</strong>/
                {macro.goal > 0 ? Math.round(macro.goal) : "—"} g
              </span>
              <span className="bar">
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
      </article>

      <button type="button" className="btn btn-primary add-btn" onClick={() => navigate("/append")}>
        <LuPlus size={18} aria-hidden="true" />
        Add meal
      </button>

      <StreakBand
        streak={streak}
        progress={progress}
        resting={resting}
        animateLeaf={animateLeaf}
        onToggleRest={handleToggleRest}
      />

      <section className="section-block" aria-labelledby="meals-title">
        <div className="section-row">
          <h3 id="meals-title">Today's meals</h3>
          <span className="section-count">{consumed.length} logged</span>
        </div>

        {consumed.length === 0 ? (
          <div className="empty">
            <p className="empty-title">Nothing logged yet today</p>
            <p className="empty-copy">
              Meals you add appear here with their exact macros. Tap Add meal to log your first one.
            </p>
            <button type="button" className="btn btn-soft" onClick={() => navigate("/append")}>
              Add meal
            </button>
          </div>
        ) : (
          <ul className="meal-list">
            {consumed.map((item, index) => {
              const meal: Meal | undefined = mealsById.get(item.mealId);
              if (!meal) return null;
              const m = roundMacros(mealMacros(meal, foodsById));
              return (
                <li className="meal-row" key={String(item.id)}>
                  <span className={`meal-tile ${MEAL_TINTS[index % MEAL_TINTS.length]}`} aria-hidden="true">
                    <LuUtensils size={18} />
                  </span>
                  <span className="meal-copy">
                    <span className="meal-top">
                      <span className="meal-name">{meal.name}</span>
                      <span className="meal-kcal">{fmt(m.calories)} kcal</span>
                    </span>
                    <span className="meal-macros">
                      {m.protein} g protein, {m.carbs} g carbs, {m.fat} g fat
                    </span>
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => void handleDelete(item, meal.name)}
                    aria-label={`Remove ${meal.name}`}
                  >
                    <LuTrash2 size={18} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <button type="button" className="btn btn-secondary save-btn" onClick={openSaveDialog}>
          Save day to history
        </button>
        <p className="helper">
          Saving moves today to History, resets the day's numbers and grows a leaf on Pip.
        </p>

        {saveError && (
          <InlineError
            title={saveError.title}
            copy={saveError.copy}
            actionLabel={saveError.canRetry ? "Retry save" : undefined}
            onAction={saveError.canRetry ? () => void handleFinishDay() : undefined}
            actionDisabled={finishing}
          />
        )}
      </section>

      <div className={`utility-grid${goals.creatineEnabled ? " utility-grid--two" : ""}`}>
        <section className="tile" aria-labelledby="water-title">
          <div className="tile-head">
            <span className="tile-icon tile-icon--water" aria-hidden="true">
              <LuDroplet size={18} />
            </span>
            <h3 id="water-title">Water</h3>
            <span className="tile-goal">Goal {waterGoal.toFixed(2)} L</span>
          </div>
          <div className="water-top">
            <p className="tile-big">
              <span>{water.toFixed(2)}</span>
              <span className="unit">L</span>
            </p>
            <div className="stepper">
            <button
              type="button"
              className="step-btn"
              aria-label="Remove 0.25 litres"
              onClick={() => handleWater(water - BOTTLE_LITERS)}
              disabled={water <= 0 || waterBusy}
            >
                <LuMinus size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="step-btn step-btn--add"
                aria-label="Add 0.25 litres"
                onClick={() => handleWater(water + BOTTLE_LITERS)}
                disabled={water >= waterGoal || waterBusy}
              >
                <LuPlus size={16} aria-hidden="true" />
                0.25 L
              </button>
            </div>
          </div>
          <div
            className="pips"
            role="progressbar"
            aria-label="Water bottles"
            aria-valuemin={0}
            aria-valuemax={goalBottles}
            aria-valuenow={Math.min(bottles, goalBottles)}
          >
            {Array.from({ length: goalBottles }, (_, index) => (
              <span
                key={index}
                className={`pip-bottle${index < bottles ? " pip-bottle--on" : ""}`}
                aria-hidden="true"
              />
            ))}
          </div>
          <p className="water-note">
            {bottles >= goalBottles
              ? `Goal reached: ${bottles} of ${goalBottles} bottles`
              : `${bottles} of ${goalBottles} bottles, 0.25 L each`}
          </p>
        </section>

        {goals.creatineEnabled && (
          <section className="tile" aria-labelledby="creatine-title">
            <div className="tile-head">
              <span className="tile-icon tile-icon--green" aria-hidden="true">
                <LuPill size={18} />
              </span>
              <h3 id="creatine-title">Creatine</h3>
              <span className={`pill${intake.creatine.done ? " pill--done" : " pill--pending"}`}>
                {intake.creatine.done ? "Taken" : "Pending"}
              </span>
            </div>
            <p className="tile-copy">
              {intake.creatine.done ? "Taken today. See you tomorrow." : "One 5 g dose, any time today."}
            </p>
            <button
              type="button"
              className={`btn ${intake.creatine.done ? "btn-secondary" : "btn-soft"}`}
              onClick={() => handleCreatine(!intake.creatine.done)}
            >
              {intake.creatine.done ? "Undo" : "Mark as taken"}
            </button>
          </section>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Save today and start a new day?"
        description={`${consumed.length} ${consumed.length === 1 ? "meal" : "meals"}, ${water.toFixed(
          2,
        )} L water and creatine move to History and reset for the next day. Saved totals: ${fmt(
          totals.calories,
        )} kcal.`}
        confirmLabel="Save day"
        cancelLabel="Keep editing"
        busy={finishing}
        onConfirm={() => void handleFinishDay()}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
