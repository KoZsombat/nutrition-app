import { FaCheck, FaTriangleExclamation } from "react-icons/fa6";
import type { Goals, Macros } from "../lib/types";
import MacroBar from "./MacroBar";
import ProgressRing from "./ProgressRing";

type StatsDisplayProps = {
  totals: Macros;
  goals: Goals;
  mealsEaten: number;
};

export default function StatsDisplay({ totals, goals, mealsEaten }: StatsDisplayProps) {
  const hasGoal = goals.calories > 0;
  const percent = hasGoal ? (totals.calories / goals.calories) * 100 : 0;
  const isOver = percent > 100;

  const pathClass = !hasGoal
    ? "stroke-transparent"
    : isOver
      ? "stroke-sun"
      : "stroke-white dark:stroke-leaf-400";

  return (
    <div className="relative overflow-hidden bg-linear-to-br from-leaf-600 to-leaf-800 dark:bg-none dark:bg-surface dark:border dark:border-line mx-4 my-3 sm:mx-6 p-4 sm:p-5 shadow-card rounded-2xl">
      <div className="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full bg-white/10 dark:bg-white/5" />
      <div className="relative flex items-center justify-between mb-4">
        <h2 className="text-xl sm:text-2xl font-bold text-white dark:text-ink">Today</h2>
        <span className="text-sm text-leaf-200 dark:text-muted">
          {mealsEaten} {mealsEaten === 1 ? "meal" : "meals"}
        </span>
      </div>

      <div className="relative flex flex-row items-center gap-4 sm:gap-6">
        <div className="shrink-0">
          <ProgressRing
            percent={percent}
            pathClass={pathClass}
            trailClass="stroke-white/20 dark:stroke-line"
          />
        </div>

        <div className="flex-1 min-w-0">
          <p className="num text-4xl sm:text-5xl font-bold text-white dark:text-ink">
            {Math.round(totals.calories)}
            <span className="text-lg font-medium text-leaf-200 dark:text-muted"> kcal</span>
          </p>
          <p className="text-sm text-leaf-200 dark:text-muted mt-0.5">of {goals.calories} kcal goal</p>
          {hasGoal &&
            (isOver ? (
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-berry/15 px-3 py-1 text-xs font-semibold text-berry">
                <FaTriangleExclamation size={10} />
                Over your limit
              </span>
            ) : (
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-leaf-500/15 px-3 py-1 text-xs font-semibold text-leaf-600 dark:text-leaf-700">
                <FaCheck size={10} />
                On track
              </span>
            ))}
        </div>
      </div>

      <div className="relative mt-5 grid grid-cols-3 gap-2">
        <MacroBar label="Protein" current={totals.protein} max={goals.protein} color="var(--color-macro-protein)" />
        <MacroBar label="Carbs" current={totals.carbs} max={goals.carbs} color="var(--color-macro-carbs)" />
        <MacroBar label="Fat" current={totals.fat} max={goals.fat} color="var(--color-macro-fat)" />
      </div>
    </div>
  );
}
