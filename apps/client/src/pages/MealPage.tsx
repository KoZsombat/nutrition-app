import { useCallback, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import FormActions from "../components/FormActions";
import FormField from "../components/FormField";
import IngredientPicker from "../components/IngredientPicker";
import ModalPage from "../components/ModalPage";
import { errorText, useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { parseMealForm, type GramsByFood } from "../lib/forms";
import type { LoadData, Meal } from "../lib/types";
import { byId, mealMacros, roundMacros } from "../lib/utils";

const toGrams = (meal: Meal): GramsByFood =>
  Object.fromEntries(meal.foods.map((f) => [f.foodId, String(f.grams)]));

export default function MealPage() {
  const userId = useUserId();
  const mealId = Number(useParams().id) || null;
  const title = mealId ? "Edit meal" : "Create meal";

  const { data, error, loading } = useAsync(useCallback(() => api.load(userId), [userId]));

  if (!data) return <ModalPage title={title} closeTo="/manage" error={error} loading={loading} />;

  const meal = mealId ? data.meals.find((m) => m.id === mealId) : undefined;
  if (mealId && !meal) return <ModalPage title={title} closeTo="/manage" error="Meal not found" />;

  return <MealForm userId={userId} data={data} meal={meal} title={title} />;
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
  const [name, setName] = useState(meal?.name ?? "");
  const [grams, setGrams] = useState<GramsByFood>(() => (meal ? toGrams(meal) : {}));
  const [showDuplicate, setShowDuplicate] = useState(false);
  const [duplicateSearch, setDuplicateSearch] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // One-time ingredients only show up when this meal already uses them
  const foods = data.foods.filter((f) => !f.isOneTime || grams[f.id] !== undefined);
  const savedMeals = data.meals
    .filter((m) => !m.isOneTime && m.name.toLowerCase().includes(duplicateSearch.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  const preview = parseMealForm(name || "-", grams);
  const totals =
    typeof preview === "string"
      ? null
      : roundMacros(mealMacros({ ...preview, id: 0, userId, isOneTime: false }, byId(data.foods)));

  function duplicate(source: Meal) {
    setName(`${source.name} (copy)`);
    setGrams(toGrams(source));
    setShowDuplicate(false);
    setDuplicateSearch("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = parseMealForm(name, grams);
    if (typeof parsed === "string") return setFormError(parsed);

    setSaving(true);
    try {
      if (meal) await api.updateMeal(userId, meal.id, parsed);
      else await api.createMeal(userId, parsed);
      navigate("/manage");
    } catch (e) {
      setFormError(errorText(e));
      setSaving(false);
    }
  }

  return (
    <ModalPage title={title} closeTo="/manage" error={formError}>
      <form onSubmit={handleSubmit}>
        <div className="mb-4 sm:mb-6">
          <FormField label="Meal name" name="meal-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        {!meal && data.meals.some((m) => !m.isOneTime) && (
          <div className="mt-4 sm:mt-6 mb-2 sm:mb-4">
            <button
              type="button"
              onClick={() => setShowDuplicate(!showDuplicate)}
              className="w-full px-4 py-2 mb-2 rounded-full bg-leaf-50 text-leaf-700 text-sm font-semibold hover:bg-leaf-100 transition-all"
            >
              {showDuplicate ? "Hide" : "Duplicate an existing meal"}
            </button>
            {showDuplicate && (
              <div className="p-3 bg-cream rounded-xl border border-line">
                <input
                  placeholder="Search meals"
                  className="field bg-surface text-sm mb-2"
                  value={duplicateSearch}
                  onChange={(e) => setDuplicateSearch(e.target.value)}
                />
                <div className="space-y-1 max-h-37.5 overflow-y-auto">
                  {savedMeals.length > 0 ? (
                    savedMeals.map((m) => (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => duplicate(m)}
                        className="w-full text-left px-3 py-2 rounded-lg text-sm text-ink-2 bg-surface hover:bg-leaf-50 border border-line transition-all"
                      >
                        {m.name}
                      </button>
                    ))
                  ) : (
                    <p className="text-sm text-muted p-2">No meals found</p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <IngredientPicker foods={foods} grams={grams} onChange={setGrams} />

        <div className="mb-4 sm:mb-6 rounded-xl bg-cream border border-line px-4 py-3">
          <p className="num text-[11px] uppercase tracking-wider text-muted">Meal total</p>
          <p className="num text-sm font-semibold text-ink">
            {totals
              ? `${totals.calories} kcal · P ${totals.protein}g · C ${totals.carbs}g · F ${totals.fat}g`
              : "—"}
          </p>
        </div>

        <FormActions submitLabel={meal ? "Save changes" : "Create meal"} saving={saving} cancelTo="/manage" />
      </form>
    </ModalPage>
  );
}
