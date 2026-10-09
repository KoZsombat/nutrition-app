import { useCallback, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import FoodFields from "../components/FoodFields";
import FormActions from "../components/FormActions";
import ModalPage from "../components/ModalPage";
import OffProductSearch from "../components/OffProductSearch";
import { errorText, useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { emptyFoodForm, parseFoodForm, type FoodForm } from "../lib/forms";
import type { Food } from "../lib/types";
import { parseNumber } from "../lib/utils";

export default function IngredientPage() {
  const userId = useUserId();
  const foodId = Number(useParams().id) || null;

  const { data: food, error, loading } = useAsync(
    useCallback(
      async () => (foodId ? (await api.load(userId)).foods.find((f) => f.id === foodId) : undefined),
      [userId, foodId],
    ),
  );

  if (foodId && !food) {
    return (
      <ModalPage
        title="Edit ingredient"
        closeTo="/manage"
        error={error ?? (loading ? null : "Ingredient not found")}
        loading={loading}
      />
    );
  }

  // key remounts the form once the ingredient has loaded
  return <IngredientForm key={food?.id ?? "new"} userId={userId} food={food} />;
}

function toForm(food: Food | undefined): FoodForm {
  if (!food) return emptyFoodForm;
  return {
    name: food.name,
    calories: String(food.calories),
    protein: String(food.protein),
    carbs: String(food.carbs),
    fat: String(food.fat),
  };
}

function IngredientForm({ userId, food }: { userId: string; food: Food | undefined }) {
  const navigate = useNavigate();
  const editMode = food !== undefined;

  const [form, setForm] = useState(() => toForm(food));
  const [displayAsMeal, setDisplayAsMeal] = useState(false);
  const [mealGrams, setMealGrams] = useState("100");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = parseFoodForm(form);
    if (typeof parsed === "string") return setFormError(parsed);

    const grams = parseNumber(mealGrams);
    if (displayAsMeal && !(grams > 0)) return setFormError("Meal grams must be more than 0");

    setSaving(true);
    try {
      if (food) {
        await api.updateFood(userId, food.id, parsed);
      } else {
        const created = await api.createFood(userId, parsed);
        // Also save it as a single-ingredient meal so it can be logged directly
        if (displayAsMeal) {
          await api.createMeal(userId, { name: parsed.name, foods: [{ foodId: created.id, grams }] });
        }
      }
      navigate("/manage");
    } catch (e) {
      setFormError(errorText(e));
      setSaving(false);
    }
  }

  return (
    <ModalPage title={editMode ? "Edit ingredient" : "Add ingredient"} closeTo="/manage" error={formError}>
      <form onSubmit={handleSubmit}>
        {!editMode && (
          <div className="mb-6">
            <OffProductSearch
              onSelect={(p) =>
                setForm({
                  name: (p.brand ? `${p.name} (${p.brand})` : p.name).slice(0, 100),
                  calories: String(p.calories),
                  protein: String(p.protein),
                  carbs: String(p.carbs),
                  fat: String(p.fat),
                })
              }
            />
          </div>
        )}
        <FoodFields value={form} onChange={setForm} />

        {!editMode && (
          <div className="mt-6 rounded-2xl border border-line bg-cream p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="displayAsMeal" className="text-sm font-medium text-ink-2">
                Also save as a meal
              </label>
              <button
                id="displayAsMeal"
                type="button"
                role="switch"
                aria-checked={displayAsMeal}
                onClick={() => setDisplayAsMeal((v) => !v)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  displayAsMeal ? "bg-leaf-500" : "bg-line"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-surface shadow transition-transform ${
                    displayAsMeal ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
            {displayAsMeal && (
              <div className="mt-4 flex items-center gap-3">
                <label htmlFor="mealGrams" className="text-sm font-medium text-ink-2">
                  Portion size
                </label>
                <div className="relative w-28">
                  <input
                    id="mealGrams"
                    inputMode="decimal"
                    className="field bg-surface py-2 pl-3 pr-9 text-sm"
                    value={mealGrams}
                    onChange={(e) => setMealGrams(e.target.value.replace(/[^0-9.,]/g, ""))}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted">
                    g
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mt-6 sm:mt-8">
          <FormActions
            submitLabel={editMode ? "Save changes" : "Add ingredient"}
            saving={saving}
            cancelTo="/manage"
          />
        </div>
      </form>
    </ModalPage>
  );
}
