import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { LuTriangleAlert } from "react-icons/lu";
import FoodFields from "../components/FoodFields";
import FormActions from "../components/FormActions";
import ModalPage from "../components/ModalPage";
import OffProductSearch from "../components/OffProductSearch";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { errorText } from "../hooks/useAsync";
import { useOnline } from "../hooks/useOnline";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { emptyFoodForm, parseFoodForm, type FoodForm } from "../lib/forms";
import { CACHE_KEYS, cacheRemove, isOnline } from "../lib/offline";
import type { Food } from "../lib/types";
import { parseNumber } from "../lib/utils";

export default function IngredientPage() {
  const userId = useUserId();
  const foodId = Number(useParams().id) || null;

  const { data: load, error, loading, reload } = useCachedQuery(
    userId,
    foodId ? CACHE_KEYS.load(userId) : null,
    () => api.load(userId),
  );

  if (foodId) {
    if (loading && !load && !error) {
      return (
        <ModalPage title="Edit ingredient" closeTo="/manage" loading>
          <ScreenSkeleton />
        </ModalPage>
      );
    }
    if (!load) {
      return (
        <ModalPage title="Edit ingredient" closeTo="/manage">
          <div className="state-error-card" role="alert">
            <span className="state-error-icon" aria-hidden="true">
              <LuTriangleAlert size={24} />
            </span>
            <h2>Ingredient didn't load</h2>
            <p>{error ?? "The request didn't complete. Check your connection and try again."}</p>
            <button type="button" className="btn btn-primary" onClick={() => void reload()}>
              Retry
            </button>
          </div>
        </ModalPage>
      );
    }
    const food = load.foods.find((item) => item.id === foodId);
    if (!food) {
      return (
        <ModalPage title="Edit ingredient" closeTo="/manage">
          <div className="empty">
            <p className="empty-title">Ingredient not found</p>
            <p className="empty-copy">It may have been deleted. Go back to Manage to pick another.</p>
          </div>
        </ModalPage>
      );
    }
    return (
      <IngredientForm
        key={`${food.id}:${food.name}:${food.calories}:${food.protein}:${food.carbs}:${food.fat}`}
        userId={userId}
        food={food}
      />
    );
  }

  return <IngredientForm key="new" userId={userId} food={undefined} />;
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
  const online = useOnline();
  const editMode = food !== undefined;

  const [form, setForm] = useState(() => toForm(food));
  const [displayAsMeal, setDisplayAsMeal] = useState(false);
  const [mealGrams, setMealGrams] = useState("100");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!isOnline() || !online) {
      setFormError("Adding ingredients needs a connection. Reconnect and try again; your form is kept.");
      return;
    }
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
          await api.createMeal(userId, {
            name: parsed.name,
            foods: [{ foodId: created.id, grams }],
          });
        }
      }
      await cacheRemove(CACHE_KEYS.load(userId));
      navigate("/manage");
    } catch (e) {
      setFormError(errorText(e));
      setSaving(false);
    }
  }

  return (
    <ModalPage
      title={editMode ? "Edit ingredient" : "New ingredient"}
      closeTo="/manage"
      error={formError}
    >
      <form onSubmit={handleSubmit} className="stack">
        {!editMode && (
          <OffProductSearch
            onSelect={(product) =>
              setForm({
                name: (product.brand ? `${product.name} (${product.brand})` : product.name).slice(
                  0,
                  100,
                ),
                calories: String(product.calories),
                protein: String(product.protein),
                carbs: String(product.carbs),
                fat: String(product.fat),
              })
            }
          />
        )}

        <FoodFields value={form} onChange={setForm} />

        {!editMode && (
          <div className="panel">
            <div className="switch-row">
              <div className="switch-copy">
                <p className="switch-title" id="display-as-meal-label">
                  Also save as a meal
                </p>
                <p className="switch-sub">Log it directly from Add meal in one tap.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={displayAsMeal}
                aria-labelledby="display-as-meal-label"
                onClick={() => setDisplayAsMeal((value) => !value)}
                className="switch"
              >
                <span className="switch-thumb" />
              </button>
            </div>
            {displayAsMeal && (
              <div className="field-box" style={{ marginTop: 12 }}>
                <label className="field-label" htmlFor="meal-grams">
                  Portion size (g)
                </label>
                <input
                  id="meal-grams"
                  inputMode="decimal"
                  className="field"
                  style={{ maxWidth: 140 }}
                  value={mealGrams}
                  onChange={(event) =>
                    setMealGrams(event.target.value.replace(/[^0-9.,]/g, ""))
                  }
                />
              </div>
            )}
          </div>
        )}

        <FormActions
          submitLabel={editMode ? "Save changes" : "Add ingredient"}
          saving={saving}
          cancelTo="/manage"
        />
      </form>
    </ModalPage>
  );
}
