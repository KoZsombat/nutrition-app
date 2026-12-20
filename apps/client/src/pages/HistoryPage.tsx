import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { LuTriangleAlert } from "react-icons/lu";
import ConfirmDialog from "../components/ConfirmDialog";
import InlineError from "../components/InlineError";
import ScreenSkeleton from "../components/ScreenSkeleton";
import Pip from "../components/StreakBand";
import { useToast } from "../lib/toast";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { errorText } from "../hooks/useAsync";
import { useOnline } from "../hooks/useOnline";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { CACHE_KEYS } from "../lib/offline";
import {
  dayKey,
  formatDayLabel,
  readRestDays,
  streakWithRest,
  weekChart,
} from "../lib/progress";
import { dayMacros, groupByDay } from "../lib/utils";

const fmt = (n: number) => Math.round(n).toLocaleString();

function longDayLabel(key: string) {
  return new Date(`${key}T00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export default function HistoryPage() {
  const userId = useUserId();
  const online = useOnline();
  const toast = useToast();

  const historyQuery = useCachedQuery(userId, CACHE_KEYS.history(userId), () =>
    api.getHistory(userId),
  );
  const profileQuery = useCachedQuery(userId, CACHE_KEYS.profile(userId), () =>
    api.getProfile(userId),
  );
  const loadQuery = useCachedQuery(userId, CACHE_KEYS.load(userId), () => api.load(userId));

  const [restDays] = useState<string[]>(() => readRestDays(userId));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const entries = useMemo(() => historyQuery.data ?? [], [historyQuery.data]);
  const days = useMemo(() => groupByDay(entries), [entries]);
  const now = new Date();
  const goals = profileQuery.data?.nut_values;
  const goalCalories = goals?.calories ?? 0;
  const todayDraft =
    loadQuery.data !== undefined
      ? dayMacros(loadQuery.data.consumed, loadQuery.data.meals, loadQuery.data.foods).calories
      : 0;

  const chart = weekChart(entries, todayDraft, restDays, goalCalories, now);
  const streak = streakWithRest(entries, restDays, now);
  // The server's clear endpoint counts plain consecutive saved days (no rest bridging)
  const serverStreak = streakWithRest(entries, [], now);
  const resting = restDays.includes(dayKey(now));
  const hasOutOfStreak = days.length > serverStreak;
  const todayKey = dayKey(now);

  const chartLabel = `Calories by day this week: ${chart.days
    .map(
      (day) =>
        `${formatDayLabel(day.key)} ${day.calories > 0 ? `${day.calories} kcal` : "no entry"} (${day.state})`,
    )
    .join(", ")}. Goal ${goalCalories} kcal.`;

  async function handleClear() {
    if (!online) {
      setConfirmOpen(false);
      setActionError("Clearing days needs a connection. Reconnect and try again.");
      return;
    }
    setClearing(true);
    setActionError(null);
    try {
      await api.clearHistory(userId);
      setConfirmOpen(false);
      toast.show("Cleared days outside your streak");
      await historyQuery.reload();
    } catch (e) {
      setActionError(errorText(e));
      setConfirmOpen(false);
    } finally {
      setClearing(false);
    }
  }

  if (historyQuery.loading && historyQuery.data === undefined) {
    return (
      <div className="screen">
        <ScreenSkeleton />
      </div>
    );
  }

  if (historyQuery.data === undefined) {
    return (
      <div className="screen">
        <div className="state-error-card" role="alert">
          <span className="state-error-icon" aria-hidden="true">
            <LuTriangleAlert size={24} />
          </span>
          <h2>History didn't load</h2>
          <p>{historyQuery.error ?? "The request didn't complete. Check your connection and try again."}</p>
          <button type="button" className="btn btn-primary" onClick={() => void historyQuery.reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <p className="date">Saved days</p>
          <h1>History</h1>
        </div>
        <span className="pill">
          {days.length} {days.length === 1 ? "day" : "days"} saved
        </span>
      </div>

      {actionError && (
        <div className="inline-error" role="alert">
          <p className="inline-error-title">
            <LuTriangleAlert size={16} aria-hidden="true" />
            {actionError}
          </p>
        </div>
      )}

      {(historyQuery.error ?? profileQuery.error ?? loadQuery.error) && (
        <InlineError
          title="Showing data saved on this device"
          copy={`Couldn't refresh from the server: ${historyQuery.error ?? profileQuery.error ?? loadQuery.error}`}
          actionLabel="Retry"
          onAction={() => {
            void historyQuery.reload();
            void profileQuery.reload();
            void loadQuery.reload();
          }}
        />
      )}

      <article className="week-card">
        <div className="section-row">
          <h3>This week</h3>
          <span className="section-count">
            {goalCalories > 0 ? `Goal ${fmt(goalCalories)} kcal` : "No calorie goal set"}
          </span>
        </div>
        <figure className="chart" role="img" aria-label={chartLabel}>
          <div className="chart-plot" aria-hidden="true">
            {goalCalories > 0 && (
              <span
                className="goal-line"
                style={{ bottom: `${Math.min(100, (goalCalories / chart.max) * 100)}%` }}
              />
            )}
            {chart.days.map((day) => {
              let barClass = "bar-fill";
              if (day.state === "saved") barClass += day.over ? " bar-fill--over" : "";
              else if (day.state === "draft") barClass += " bar-fill--draft";
              else if (day.state === "rest") barClass += " bar-fill--rest";
              else barClass += " bar-fill--none";
              const scale = Math.max(2 / 120, day.calories > 0 ? day.calories / chart.max : 0);
              return (
                <div className="bar-col" key={day.key}>
                  <span className={barClass} style={{ transform: `scaleY(${scale})` }} />
                </div>
              );
            })}
          </div>
          <div className="chart-days" aria-hidden="true">
            {chart.days.map((day) => (
              <span
                key={day.key}
                className={`chart-day${day.key === todayKey ? " chart-day--today" : ""}`}
              >
                {day.letter}
              </span>
            ))}
          </div>
        </figure>
        <p className="chart-note">
          Green bars sit within the daily goal; amber marks a day over it. Today's draft is
          outlined and rest days are marked.
        </p>
        <table className="sr-only">
          <caption>Calories by day this week</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Calories</th>
            </tr>
          </thead>
          <tbody>
            {chart.days.map((day) => (
              <tr key={day.key}>
                <th scope="row">{formatDayLabel(day.key)}</th>
                <td>
                  {day.calories > 0 ? `${fmt(day.calories)} kcal` : "No entry"}
                  {day.state === "saved" ? ", saved" : day.state === "draft" ? ", draft" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </article>

      <section className="panel row-between" aria-labelledby="streak-summary-title">
        <div className="min-w-0">
          <p className="field-label">Current streak</p>
          <h2 id="streak-summary-title" className="screen-title" style={{ fontSize: "var(--fs-20)" }}>
            {streak === 0 ? "Start a streak" : `${streak}-day streak`}
          </h2>
          <p className="helper">
            {resting
              ? "Rest day today. The streak holds; logging still counts."
              : streak === 0
                ? "Save a logged day from Today to grow the first leaf."
                : "Each saved day grows a leaf on Pip."}
          </p>
        </div>
        <Pip leaves={streak} resting={resting} size="sm" />
      </section>

      <section className="section-block" aria-labelledby="saved-days-title">
        <div className="section-row">
          <h3 id="saved-days-title">Saved days</h3>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => setConfirmOpen(true)}
            disabled={!hasOutOfStreak}
          >
            Clear outside streak
          </button>
        </div>
        <p className="helper">
          {hasOutOfStreak
            ? "Clear days removes saved days older than your current unbroken run of saved days. A streak bridged by rest days can shrink."
            : "Days older than your current run of consecutive saved days will appear here when there are any to clear."}
        </p>

        {days.length === 0 ? (
          <div className="empty">
            <p className="empty-title">No saved days yet</p>
            <p className="empty-copy">
              Save today from the Today tab and the day lands here with its totals.
            </p>
            <Link to="/home" className="btn btn-soft">
              Go to Today
            </Link>
          </div>
        ) : (
          <ul className="day-list">
            {days.map((day) => {
              const over = goalCalories > 0 && day.calories > goalCalories;
              return (
                <li key={day.date} className="day-row">
                  <span>
                    <span className="day-name">{longDayLabel(day.date)}</span>
                    <span className="day-macros">
                      {Math.round(day.protein)} g protein, {Math.round(day.carbs)} g carbs,{" "}
                      {Math.round(day.fat)} g fat
                    </span>
                  </span>
                  <span className="day-kcal">
                    <span className="num">{fmt(day.calories)}</span>
                    <span className="unit">kcal</span>
                    {goalCalories > 0 && (
                      <span className={`day-state ${over ? "day-state--over" : "day-state--ok"}`}>
                        {over ? "Over goal" : "Within goal"}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title="Clear days outside your streak?"
        description="Every saved day older than your current run of consecutive saved days is removed. Rest days on this device aren't counted, so a streak bridged by rest days can shrink. This can't be undone."
        confirmLabel="Clear older days"
        tone="danger"
        busy={clearing}
        onConfirm={() => void handleClear()}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  );
}
