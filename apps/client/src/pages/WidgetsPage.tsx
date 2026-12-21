import { LuCheck, LuTriangleAlert } from "react-icons/lu";
import ConfirmDialog from "../components/ConfirmDialog";
import InlineError from "../components/InlineError";
import ProgressRing from "../components/ProgressRing";
import ScreenSkeleton from "../components/ScreenSkeleton";
import WidgetShell from "../components/widgets/WidgetShell";
import { WidgetSceneToday } from "../components/widgets/WidgetScene";
import Pip from "../components/StreakBand";
import { useTodayData } from "../hooks/useTodayData";
import { useUserId } from "../hooks/useUserId";
import { useWidgetActions } from "../hooks/useWidgetActions";
import { clamp } from "../lib/utils";

const fmt = (n: number) => Math.round(n).toLocaleString();

export default function WidgetsPage() {
  const userId = useUserId();
  const {
    loadData,
    profile,
    intake,
    goals,
    totals,
    water,
    waterGoal,
    bottles,
    goalBottles,
    resting,
    streak,
    progress,
    loadError,
    refreshError,
    retryAll,
  } = useTodayData(userId);
  const { sizes, nativeHint, guide, canAdd, handleSize, handleAdd, dismissGuide } =
    useWidgetActions(userId);

  if (!loadData || !profile || !intake) {
    if (loadError) {
      return (
        <div className="screen">
          <div className="state-error-card" role="alert">
            <span className="state-error-icon" aria-hidden="true">
              <LuTriangleAlert size={24} />
            </span>
            <h2>Widgets didn't load</h2>
            <p>{loadError}</p>
            <button type="button" className="btn btn-primary" onClick={retryAll}>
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

  const macros = [
    { label: "Protein", name: "protein", current: totals.protein, goal: goals.protein, bar: "bar-protein" },
    { label: "Carbs", name: "carbs", current: totals.carbs, goal: goals.carbs, bar: "bar-carbs" },
    { label: "Fat", name: "fat", current: totals.fat, goal: goals.fat, bar: "bar-fat" },
  ];
  const hasCalorieGoal = goals.calories > 0;
  const caloriePercent = hasCalorieGoal ? (totals.calories / goals.calories) * 100 : 0;
  const overGoal = caloriePercent > 100;
  const macroLabel = `Macros: protein ${Math.round(totals.protein)} of ${Math.round(
    goals.protein,
  )} grams, carbs ${Math.round(totals.carbs)} of ${Math.round(goals.carbs)} grams, fat ${Math.round(
    totals.fat,
  )} of ${Math.round(goals.fat)} grams`;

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

      <ConfirmDialog
        open={guide !== null}
        title={guide?.title ?? ""}
        description={guide?.body ?? ""}
        confirmLabel="Got it"
        cancelLabel={null}
        onConfirm={dismissGuide}
        onClose={dismissGuide}
      />

      <div className="widget-home">
        <WidgetShell
          name="Today"
          widgetKey="today"
          size={sizes.today}
          onSize={handleSize}
          onAdd={canAdd ? () => void handleAdd("today") : undefined}
          variant="today"
          scene={<WidgetSceneToday wide={sizes.today === "medium"} />}
        >
          <div className="today-board">
            <div className="today-top">
              <ProgressRing
                percent={caloriePercent}
                label={`${Math.round(totals.calories)} of ${Math.round(
                  goals.calories,
                )} kcal: ${Math.round(caloriePercent)}%`}
              />
              <div className="today-num">
                <p className="today-kcal">
                  <span>{fmt(totals.calories)}</span>
                  <span className="unit"> kcal</span>
                </p>
                <p className="today-goal">
                  {hasCalorieGoal ? `of ${fmt(goals.calories)} kcal goal` : "No daily goal set"}
                </p>
                {hasCalorieGoal && (
                  <span className={`today-chip${overGoal ? " today-chip--over" : ""}`}>
                    {overGoal ? (
                      <LuTriangleAlert size={11} aria-hidden="true" />
                    ) : (
                      <LuCheck size={11} aria-hidden="true" />
                    )}
                    {overGoal ? "Over goal" : "On track"}
                  </span>
                )}
              </div>
            </div>
            <div className="today-macros" role="img" aria-label={macroLabel}>
              {macros.map((macro) => (
                <div className="today-macro" key={macro.label}>
                  <span className="today-macro-label" aria-hidden="true">
                    {macro.label}
                  </span>
                  <span className="today-macro-val" aria-hidden="true">
                    <strong>{Math.round(macro.current)}</strong>/
                    {macro.goal > 0 ? Math.round(macro.goal) : "—"} g
                  </span>
                  <span className="today-macro-bar" aria-hidden="true">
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
