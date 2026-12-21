import { useCallback, useState } from "react";
import ModalPage from "../components/ModalPage";
import StreakDisplay from "../components/StreakDisplay";
import { errorText, useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { groupByDay, streak } from "../lib/utils";

export default function HistoryPage() {
  const userId = useUserId();
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync(
    useCallback(() => api.getHistory(userId), [userId]),
  );

  const entries = data ?? [];
  const days = groupByDay(entries);
  const currentStreak = streak(entries);
  const hasOutOfStreak = days.length > currentStreak;

  async function handleClear() {
    if (!confirm("Clear all days outside your current streak?")) return;
    setActionError(null);
    try {
      await api.clearHistory(userId);
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    }
  }

  return (
    <ModalPage
      title="History"
      closeTo="/home"
      width="lg"
      error={actionError ?? error}
      loading={loading && !data}
    >
      <div className="mb-4">
        <div className="bg-leaf-50 border border-leaf-100 rounded-2xl shadow-card flex justify-center items-center p-6 sm:p-12">
          <StreakDisplay streak={currentStreak} />
        </div>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            className="rounded-full bg-berry px-5 py-2 text-sm font-semibold text-white shadow-card hover:opacity-90 transition-opacity cursor-pointer disabled:cursor-not-allowed disabled:bg-cream disabled:text-muted disabled:shadow-none"
            onClick={handleClear}
            disabled={!hasOutOfStreak}
          >
            Clear days outside streak
          </button>
        </div>
      </div>

      {days.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16">
          <p className="text-lg text-muted font-semibold">No history yet</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {days.map((day) => (
            <div
              key={day.date}
              className="bg-surface rounded-2xl shadow-card border border-line p-5 sm:p-7 flex flex-col gap-2"
            >
              <div className="mb-2">
                <span className="num text-sm font-bold text-leaf-700 bg-leaf-50 border border-leaf-100 px-3 py-1 rounded-full uppercase tracking-wide">
                  {new Date(`${day.date}T00:00`).toLocaleDateString()}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Calories" value={`${Math.round(day.calories)}`} />
                <Stat label="Protein" value={`${Math.round(day.protein)}g`} />
                <Stat label="Carbs" value={`${Math.round(day.carbs)}g`} />
                <Stat label="Fat" value={`${Math.round(day.fat)}g`} />
              </div>
            </div>
          ))}
        </div>
      )}
    </ModalPage>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-cream px-3 py-2 flex flex-col items-center">
      <span className="text-xs text-muted">{label}</span>
      <span className="num font-bold text-ink text-lg">{value}</span>
    </div>
  );
}
