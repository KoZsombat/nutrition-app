import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  LuPencil,
  LuPlus,
  LuSearch,
  LuTrash2,
  LuTriangleAlert,
} from "react-icons/lu";
import ConfirmDialog from "../components/ConfirmDialog";
import InlineError from "../components/InlineError";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { useToast } from "../lib/toast";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { errorText } from "../hooks/useAsync";
import { useOnline } from "../hooks/useOnline";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { CACHE_KEYS } from "../lib/offline";
import { byId, mealMacros, roundMacros } from "../lib/utils";

type ManageFilter = "all" | "ingredients" | "meals";
type DeleteTarget = { kind: "food" | "meal"; id: number; name: string };

const fmt = (n: number) => Math.round(n).toLocaleString();

export default function ManagePage() {
  const userId = useUserId();
  const online = useOnline();
  const toast = useToast();

  const { data, error, loading, reload } = useCachedQuery(
    userId,
    CACHE_KEYS.load(userId),
    () => api.load(userId),
  );

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ManageFilter>("all");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const foods = useMemo(() => (data?.foods ?? []).filter((f) => !f.isOneTime), [data?.foods]);
  const foodMap = useMemo(() => byId(data?.foods ?? []), [data?.foods]);
  const meals = useMemo(
    () =>
      (data?.meals ?? [])
        .filter((m) => !m.isOneTime)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [data?.meals],
  );

  const q = query.trim().toLowerCase();
  const filtered = q.length > 0 || filter !== "all";
  const showIngredients = filter !== "meals";
  const showMeals = filter !== "ingredients";

  const visibleFoods = foods.filter((food) => !q || food.name.toLowerCase().includes(q));
  const visibleMeals = meals.filter((meal) => {
    if (!q) return true;
    if (meal.name.toLowerCase().includes(q)) return true;
    return meal.foods.some((row) => foodMap.get(row.foodId)?.name.toLowerCase().includes(q));
  });

  const ingredientsCount = visibleFoods.length;
  const mealsCount = visibleMeals.length;

  function clearFilters() {
    setQuery("");
    setFilter("all");
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    if (!online) {
      setDeleteTarget(null);
      setActionError("Deleting needs a connection. Reconnect and try again.");
      return;
    }
    setDeleting(true);
    setActionError(null);
    try {
      if (deleteTarget.kind === "food") await api.deleteFood(userId, deleteTarget.id);
      else await api.deleteMeal(userId, deleteTarget.id);
      toast.show(`Deleted ${deleteTarget.name}`);
      setDeleteTarget(null);
      await reload();
    } catch (e) {
      setActionError(errorText(e));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="screen">
        <ScreenSkeleton />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="screen">
        <div className="state-error-card" role="alert">
          <span className="state-error-icon" aria-hidden="true">
            <LuTriangleAlert size={24} />
          </span>
          <h2>Library didn't load</h2>
          <p>{error ?? "The request didn't complete. Check your connection and try again."}</p>
          <button type="button" className="btn btn-primary" onClick={() => void reload()}>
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
          <p className="date">Your library</p>
          <h1>Manage</h1>
        </div>
        <span className="pill">
          {foods.length} {foods.length === 1 ? "ingredient" : "ingredients"}
        </span>
      </div>
      <p className="screen-lead">
        Ingredients are weighed per 100 g. Reusable meals combine them in grams and show their
        exact totals.
      </p>

      {actionError && (
        <div className="inline-error" role="alert">
          <p className="inline-error-title">
            <LuTriangleAlert size={16} aria-hidden="true" />
            {actionError}
          </p>
        </div>
      )}

      {error && (
        <InlineError
          title="Showing data saved on this device"
          copy={`Couldn't refresh from the server: ${error}`}
          actionLabel="Retry"
          onAction={() => void reload()}
        />
      )}

      {!online && (
        <p className="helper">
          You're offline. You can view and log meals from this library; reconnect to add, edit or
          delete.
        </p>
      )}

      <div className="manage-filters">
        <div className="field-box">
          <label className="field-label" htmlFor="manage-search">
            Search ingredients and meals
          </label>
          <div className="search-wrap">
            <LuSearch className="search-icon" size={16} aria-hidden="true" />
            <input
              id="manage-search"
              type="search"
              autoComplete="off"
              placeholder="e.g. oats, chicken bowl"
              className="field field--search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
        <div className="chip-row" role="group" aria-label="Show in library">
          {(
            [
              ["all", "All"],
              ["ingredients", "Ingredients"],
              ["meals", "Meals"],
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
            {filtered
              ? `Showing ${showIngredients ? ingredientsCount : 0} ingredients and ${
                  showMeals ? mealsCount : 0
                } meals`
              : `Showing all ${foods.length} ingredients and ${meals.length} meals`}
          </p>
          {filtered && (
            <button type="button" className="btn btn-soft btn-small" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      {showIngredients && (
        <section className="section-block" aria-labelledby="ingredients-title">
          <div className="section-row">
            <h3 id="ingredients-title">Ingredients</h3>
            <Link to="/manage/ingredient" className="btn btn-soft btn-small">
              <LuPlus size={16} aria-hidden="true" />
              New ingredient
            </Link>
          </div>

          {foods.length === 0 ? (
            <div className="empty">
              <p className="empty-title">No ingredients yet</p>
              <p className="empty-copy">
                Create an ingredient with its macros per 100 g, then build a meal from it.
              </p>
            </div>
          ) : visibleFoods.length === 0 ? (
            <div className="empty">
              <p className="empty-title">No ingredients match this search</p>
              <p className="empty-copy">Try a shorter name or clear the filters.</p>
              <button type="button" className="btn btn-soft" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          ) : (
            <ul className="manage-list">
              {visibleFoods.map((food) => (
                <li key={food.id} className="manage-row">
                  <span className="manage-copy">
                    <span className="manage-name">{food.name}</span>
                    <span className="manage-sub">
                      {Math.round(food.protein)} g protein, {Math.round(food.carbs)} g carbs,{" "}
                      {Math.round(food.fat)} g fat per 100 g
                    </span>
                  </span>
                  <span className="manage-kcal">{fmt(food.calories)} kcal</span>
                  <span className="manage-actions">
                    <Link
                      to={`/manage/ingredient/${food.id}`}
                      className="icon-btn"
                      aria-label={`Edit ${food.name}`}
                    >
                      <LuPencil size={18} aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete ${food.name}`}
                      onClick={() =>
                        setDeleteTarget({ kind: "food", id: food.id, name: food.name })
                      }
                    >
                      <LuTrash2 size={18} aria-hidden="true" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {showMeals && (
        <section className="section-block" aria-labelledby="meals-title">
          <div className="section-row">
            <h3 id="meals-title">Meals</h3>
            <Link to="/manage/meal" className="btn btn-soft btn-small">
              <LuPlus size={16} aria-hidden="true" />
              New meal
            </Link>
          </div>

          {meals.length === 0 ? (
            <div className="empty">
              <p className="empty-title">No meals in your library</p>
              <p className="empty-copy">
                Combine your ingredients in grams to save a reusable meal, then log it from Add
                meal.
              </p>
            </div>
          ) : visibleMeals.length === 0 ? (
            <div className="empty">
              <p className="empty-title">No meals match this search</p>
              <p className="empty-copy">Try a different name or clear the filters.</p>
              <button type="button" className="btn btn-soft" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          ) : (
            <ul className="manage-list">
              {visibleMeals.map((meal) => {
                const m = roundMacros(mealMacros(meal, foodMap));
                return (
                  <li key={meal.id} className="manage-row">
                    <span className="manage-copy">
                      <span className="manage-name">{meal.name}</span>
                      <span className="manage-sub">
                        {m.protein} g protein, {m.carbs} g carbs, {m.fat} g fat · {meal.foods.length}{" "}
                        {meal.foods.length === 1 ? "ingredient" : "ingredients"}
                      </span>
                    </span>
                    <span className="manage-kcal">{fmt(m.calories)} kcal</span>
                    <span className="manage-actions">
                      <Link
                        to={`/manage/meal/${meal.id}`}
                        className="icon-btn"
                        aria-label={`Edit ${meal.name}`}
                      >
                        <LuPencil size={18} aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete ${meal.name}`}
                        onClick={() =>
                          setDeleteTarget({ kind: "meal", id: meal.id, name: meal.name })
                        }
                      >
                        <LuTrash2 size={18} aria-hidden="true" />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={
          deleteTarget?.kind === "food"
            ? `Delete "${deleteTarget.name}"?`
            : `Delete "${deleteTarget?.name ?? "meal"}"?`
        }
        description={
          deleteTarget?.kind === "food"
            ? "This also removes the ingredient from every meal that uses it. It can't be undone."
            : "This meal is removed from your library. Days already saved to History are unchanged."
        }
        confirmLabel={deleteTarget?.kind === "food" ? "Delete ingredient" : "Delete meal"}
        tone="danger"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
