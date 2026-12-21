import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ModalPage from "../components/ModalPage";
import { errorText, useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { byId, mealMacros, roundMacros } from "../lib/utils";

export default function AppendPage() {
  const userId = useUserId();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, loading } = useAsync(useCallback(() => api.load(userId), [userId]));

  async function handleAdd(mealId: number) {
    setActionError(null);
    setSavingId(mealId);
    try {
      await api.addConsumed(userId, mealId);
      navigate("/home");
    } catch (e) {
      setActionError(errorText(e));
      setSavingId(null);
    }
  }

  const foodMap = byId(data?.foods ?? []);
  const meals = (data?.meals ?? []).filter(
    (m) => !m.isOneTime && m.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <ModalPage
      title="Add meal"
      closeTo="/home"
      error={actionError ?? error}
      loading={loading && !data}
      actions={
        <Link
          to="/append/onetime"
          className="rounded-full bg-leaf-500 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-leaf-600 transition-colors active:scale-95"
        >
          One-time meal
        </Link>
      }
    >
      <input
        placeholder="Search meals"
        className="field text-sm mb-4 sm:mb-6"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="space-y-2 sm:space-y-3">
        {meals.length === 0 && (
          <p className="text-center text-muted py-8">
            No meals found.{" "}
            <Link to="/manage/meal" className="font-medium text-leaf-600 hover:underline">
              Create one
            </Link>
          </p>
        )}
        {meals.map((meal) => (
          <div
            key={meal.id}
            className="flex flex-row items-center gap-2 sm:gap-3 p-3 sm:p-4 bg-surface rounded-xl border border-line shadow-soft"
          >
            <div className="flex-1 min-w-0">
              <p className="font-medium text-ink text-sm truncate">{meal.name}</p>
              <p className="num text-xs text-muted">
                {roundMacros(mealMacros(meal, foodMap)).calories} kcal
              </p>
            </div>
            <button
              type="button"
              disabled={savingId !== null}
              className="rounded-full bg-leaf-500 px-4 py-2 text-sm font-semibold text-white hover:bg-leaf-600 transition-colors active:scale-95 cursor-pointer disabled:opacity-60"
              onClick={() => handleAdd(meal.id)}
            >
              {savingId === meal.id ? "Adding…" : "Add"}
            </button>
          </div>
        ))}
      </div>
    </ModalPage>
  );
}
