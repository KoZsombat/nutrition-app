import { useMemo, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { LuTriangleAlert } from "react-icons/lu";
import FormActions from "../components/FormActions";
import FormField from "../components/FormField";
import IngredientPicker from "../components/IngredientPicker";
import ModalPage from "../components/ModalPage";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { errorText } from "../hooks/useAsync";
import { useOnline } from "../hooks/useOnline";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { parseMealForm, type GramsByFood } from "../lib/forms";
import { CACHE_KEYS, cacheRemove, isOnline } from "../lib/offline";
import type { LoadData, Meal } from "../lib/types";
import { byId, mealMacros, roundMacros } from "../lib/utils";

const toGrams = (meal: Meal): GramsByFood =>
  Object.fromEntries(meal.foods.map((f) => [f.foodId, String(f.grams)]));

export default function MealPage() {
  const userId = useUserId();
  const mealId = Number(useParams().id) || null;
  const title = mealId ? "Edit meal" : "New meal";

  const { data, error, loading, reload } = useCachedQuery(
    userId,
    CACHE_KEYS.load(userId),
    () => api.load(userId),
  );

  if (!data) {
    if (loading && !error) {
      return (
        <ModalPage title={title} closeTo="/manage" loading>
          <ScreenSkeleton />
        </ModalPage>
      );
    }
    return (
      <ModalPage title={title} closeTo="/manage">
        <div className="state-error-card" role="alert">
          <span className="state-error-icon" aria-hidden="true">
            <LuTriangleAlert size={24} />
          </span>
          <h2>{error ? "Meal didn't load" : "Meal not found"}</h2>
          <p>{error ?? "This meal may have been deleted. Go back to Manage to pick another."}</p>
          {error && (
            <button type="button" className="btn btn-primary" onClick={() => void reload()}>
              Retry
            </button>
          )}
        </div>
      </ModalPage>
    );
  }

  const meal = mealId ? data.meals.find((m) => m.id === mealId) : undefined;
  if (mealId && !meal) {
    return (
      <ModalPage title={title} closeTo="/manage">
        <div className="empty">
          <p className="empty-title">Meal not found</p>
          <p className="empty-copy">It may have been deleted. Go back to Manage to pick another.</p>
        </div>
      </ModalPage>
    );
  }

  const mealKey = meal
    ? `${meal.id}:${meal.name}:${meal.foods.map((f) => `${f.foodId}-${f.grams}`).join(",")}`
    : "new";
  return <MealForm key={mealKey} userId={userId} data={data} meal={meal} title={title} />;
}

function MealForm({
  userId,
  data,
  meal,
  title,
}: {
  userId: string;
  data: LoadData;
  meal: Meal | undefined;
  title: string;
}) {
  const navigate = useNavigate();
  const online = useOnline();
  const [name, setName] = useState(meal?.name ?? "");
  const [grams, setGrams] = useState<GramsByFood>(() => (meal ? toGrams(meal) : {}));
  const [showDuplicate, setShowDuplicate] = useState(false);
  const [duplicateSearch, setDuplicateSearch] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const foodMap = useMemo(() => byId(data.foods), [data.foods]);
  // One-time ingredients only show up when this meal already uses them
  const foods = data.foods.filter((f) => !f.isOneTime || grams[f.id] !== undefined);
  const savedMeals = data.meals
    .filter((m) => !m.isOneTime && m.name.toLowerCase().includes(duplicateSearch.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  const preview = parseMealForm(name || "-", grams);
  const totals =
    typeof preview === "string"
      ? null
      : roundMacros(mealMacros({ ...preview, id: 0, userId, isOneTime: false }, foodMap));

  function duplicate(source: Meal) {
    setName(`${source.name} (copy)`);
    setGrams(toGrams(source));
    setShowDuplicate(false);
    setDuplicateSearch("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!isOnline() || !online) {
      setFormError("Editing the library needs a connection. Reconnect and try again; your form is kept.");
      return;
    }
    const parsed = parseMealForm(name, grams);
    if (typeof parsed === "string") return setFormError(parsed);

    setSaving(true);
    try {
      if (meal) await api.updateMeal(userId, meal.id, parsed);
      else await api.createMeal(userId, parsed);
      await cacheRemove(CACHE_KEYS.load(userId));
      navigate("/manage");
    } catch (e) {
      setFormError(errorText(e));
      setSaving(false);
    }
  }

  return (
    <ModalPage title={title} closeTo="/manage" error={formError}>
      <form onSubmit={handleSubmit} className="stack">
        <FormField
          label="Meal name"
          name="meal-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />

        {!meal && data.meals.some((m) => !m.isOneTime) && (
          <div>
            <button
              type="button"
              className="btn btn-soft btn-small full-btn"
              onClick={() => setShowDuplicate((open) => !open)}
              aria-expanded={showDuplicate}
            >
              {showDuplicate ? "Hide existing meals" : "Duplicate an existing meal"}
            </button>
            {showDuplicate && (
              <div className="import-box" style={{ marginTop: 8 }}>
                <label className="field-label" htmlFor="duplicate-search">
                  Search meals
                </label>
                <input
                  id="duplicate-search"
                  type="search"
                  placeholder="Search meals"
                  className="field"
                  value={duplicateSearch}
                  onChange={(event) => setDuplicateSearch(event.target.value)}
                />
                <div
                  className="manage-list"
                  style={{ maxHeight: 220, overflowY: "auto" }}
                >
                  {savedMeals.length > 0 ? (
                    savedMeals.map((source) => (
                      <button
                        type="button"
                        key={source.id}
                        onClick={() => duplicate(source)}
                        className="manage-row"
                        style={{ textAlign: "left", cursor: "pointer", minHeight: 44 }}
                      >
                        <span className="manage-name">{source.name}</span>
                      </button>
                    ))
                  ) : (
                    <p className="helper">No meals match this search.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <IngredientPicker foods={foods} grams={grams} onChange={setGrams} />

        <div
          style={{
            borderRadius: "var(--r-panel)",
            border: "1px solid var(--border)",
            background: "var(--surface)",
            padding: "12px 16px",
          }}
        >
          <p className="field-label">Meal total</p>
          <p className="meal-preview">
            {totals
              ? `${totals.calories} kcal · P ${totals.protein} g · C ${totals.carbs} g · F ${totals.fat} g`
              : "Add grams to at least one ingredient to see the meal total."}
          </p>
        </div>

        <FormActions
          submitLabel={meal ? "Save changes" : "Create meal"}
          saving={saving}
          cancelTo="/manage"
        />
      </form>
    </ModalPage>
  );
}
