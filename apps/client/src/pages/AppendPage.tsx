import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LuPlus, LuSearch, LuTriangleAlert } from "react-icons/lu";
import InlineError from "../components/InlineError";
import ModalPage from "../components/ModalPage";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { useToast } from "../lib/toast";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { errorText } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { CACHE_KEYS, isOnline, logConsumed } from "../lib/offline";
import { byId, mealMacros, roundMacros } from "../lib/utils";

type MealFilter = "all" | "high-protein" | "under-400";

const fmt = (n: number) => Math.round(n).toLocaleString();

export default function AppendPage() {
  const userId = useUserId();
  const navigate = useNavigate();
  const toast = useToast();

  const { data, error, loading, reload } = useCachedQuery(
    userId,
    CACHE_KEYS.load(userId),
    () => api.load(userId),
  );

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MealFilter>("all");
  const [savingId, setSavingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const foodMap = useMemo(() => byId(data?.foods ?? []), [data?.foods]);
  const allMeals = useMemo(
    () =>
      (data?.meals ?? [])
        .filter((meal) => !meal.isOneTime)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [data?.meals],
  );

  const q = query.trim().toLowerCase();
  const meals = allMeals.filter((meal) => {
    if (q && !meal.name.toLowerCase().includes(q)) return false;
    if (filter === "all") return true;
    const macros = mealMacros(meal, foodMap);
    if (filter === "high-protein") return macros.protein >= 30;
    return macros.calories < 400;
  });
  const filtered = q.length > 0 || filter !== "all";

  async function handleAdd(mealId: number, mealName: string) {
    setActionError(null);
    setSavingId(mealId);
    try {
      await logConsumed(userId, mealId);
      toast.show(
        isOnline()
          ? `Logged ${mealName}`
          : `${mealName} saved on this device; syncs when online`,
      );
      navigate("/home");
    } catch (e) {
      setActionError(errorText(e));
      setSavingId(null);
    }
  }

  function clearFilters() {
    setQuery("");
    setFilter("all");
  }

  if (loading && !data) {
    return (
      <ModalPage title="Add meal" closeTo="/home">
        <ScreenSkeleton />
      </ModalPage>
    );
  }

  if (!data) {
    return (
      <ModalPage title="Add meal" closeTo="/home">
        <div className="state-error-card" role="alert">
          <span className="state-error-icon" aria-hidden="true">
            <LuTriangleAlert size={24} />
          </span>
          <h2>Meals didn't load</h2>
          <p>{error ?? "The request didn't complete. Check your connection and try again."}</p>
          <button type="button" className="btn btn-primary" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      </ModalPage>
    );
  }

  return (
    <ModalPage
      title="Add a meal"
      closeTo="/home"
      actions={
        <Link to="/append/onetime" className="btn btn-soft btn-small">
          One-time meal
        </Link>
      }
    >
      <p className="screen-lead">Pick from your reusable meals. Macros are per serving.</p>

      {actionError && <InlineError title={actionError} />}

      <div className="filter-bar">
        <div className="field-box">
          <label className="field-label" htmlFor="meal-search">
            Search meals
          </label>
          <div className="search-wrap">
            <LuSearch className="search-icon" size={16} aria-hidden="true" />
            <input
              id="meal-search"
              type="search"
              autoComplete="off"
              placeholder="e.g. chicken bowl"
              className="field field--search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
        <div className="chip-row" role="group" aria-label="Meal filters">
          {(
            [
              ["all", "All"],
              ["high-protein", "30 g+ protein"],
              ["under-400", "Under 400 kcal"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="chip"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="filter-actions">
          <p className="filter-status" role="status" aria-live="polite">
            {filtered ? `Showing ${meals.length} of ${allMeals.length} meals` : `All ${allMeals.length} meals`}
          </p>
          {filtered && (
            <button type="button" className="btn btn-soft btn-small" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      {allMeals.length === 0 ? (
        <div className="empty">
          <p className="empty-title">No meals in your library</p>
          <p className="empty-copy">
            Combine ingredients in grams to save a reusable meal, then log it here in one tap.
          </p>
          <Link to="/manage/meal" className="btn btn-soft">
            Create a meal
          </Link>
        </div>
      ) : meals.length === 0 ? (
        <div className="empty">
          <p className="empty-title">No meals match this search</p>
          <p className="empty-copy">Try a different name or clear the filters.</p>
          <button type="button" className="btn btn-soft" onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="meal-options">
          {meals.map((meal) => {
            const m = roundMacros(mealMacros(meal, foodMap));
            const busy = savingId !== null;
            return (
              <li key={meal.id}>
                <button
                  type="button"
                  className="option"
                  disabled={busy}
                  onClick={() => void handleAdd(meal.id, meal.name)}
                >
                  <span className="option-tile" aria-hidden="true">
                    {meal.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="option-copy">
                    <span className="option-name">{meal.name}</span>
                    <span className="option-macros">
                      {m.protein} g protein, {m.carbs} g carbs, {m.fat} g fat
                    </span>
                  </span>
                  <span className="option-kcal">{fmt(m.calories)} kcal</span>
                  <span className="option-add" aria-hidden="true">
                    {savingId === meal.id ? "…" : <LuPlus size={16} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </ModalPage>
  );
}
