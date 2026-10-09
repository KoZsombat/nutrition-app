import { useCallback, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import FoodFields from "../components/FoodFields";
import FormActions from "../components/FormActions";
import FormField from "../components/FormField";
import IngredientPicker from "../components/IngredientPicker";
import ModalPage from "../components/ModalPage";
import { errorText, useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import {
  emptyFoodForm,
  parseFoodForm,
  parseMealForm,
  type FoodForm,
  type GramsByFood,
} from "../lib/forms";
import type { Food } from "../lib/types";

export default function OneTimeMealPage() {
  const userId = useUserId();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [grams, setGrams] = useState<GramsByFood>({});
  const [showCreate, setShowCreate] = useState(false);
  const [newFood, setNewFood] = useState<FoodForm>(emptyFoodForm);
  const [createdFoods, setCreatedFoods] = useState<Food[]>([]);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, error, loading } = useAsync(useCallback(() => api.load(userId), [userId]));

  const foods = [...(data?.foods.filter((f) => !f.isOneTime) ?? []), ...createdFoods];

  async function handleCreateIngredient() {
    setFormError(null);
    const parsed = parseFoodForm(newFood);
    if (typeof parsed === "string") return setFormError(parsed);

    setCreating(true);
    try {
      const food = await api.createFood(userId, { ...parsed, isOneTime: true });
      setCreatedFoods((prev) => [...prev, food]);
      setGrams((prev) => ({ ...prev, [food.id]: "100" }));
      setNewFood(emptyFoodForm);
      setShowCreate(false);
    } catch (e) {
      setFormError(errorText(e));
    }
    setCreating(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = parseMealForm(name, grams);
    if (typeof parsed === "string") return setFormError(parsed);

    setSaving(true);
    try {
      const meal = await api.createMeal(userId, { ...parsed, isOneTime: true });
      await api.addConsumed(userId, meal.id);
      navigate("/home");
    } catch (e) {
      setFormError(errorText(e));
      setSaving(false);
    }
  }

  return (
    <ModalPage title="One-time meal" closeTo="/append" error={formError ?? error} loading={loading && !data}>
      <form onSubmit={handleSubmit}>
        <p className="mb-4 sm:mb-6 text-sm text-muted">
          Log something you won't eat again. It goes straight into today and won't clutter your
          saved meals.
        </p>

        <div className="mb-4 sm:mb-6">
          <FormField label="Meal name" name="meal-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div className="mt-4 sm:mt-6 mb-2 sm:mb-4">
          <button
            type="button"
            onClick={() => setShowCreate(!showCreate)}
            className="w-full px-4 py-2 mb-2 rounded-full bg-leaf-50 text-leaf-700 text-sm font-semibold hover:bg-leaf-100 transition-all"
          >
            {showCreate ? "Hide new ingredient" : "Create a one-time ingredient"}
          </button>
          {showCreate && (
            <div className="p-3 bg-cream rounded-xl border border-line space-y-3">
              <FoodFields value={newFood} onChange={setNewFood} idPrefix="onetime" />
              <button
                type="button"
                disabled={creating}
                onClick={handleCreateIngredient}
                className="w-full px-4 py-2 rounded-full bg-leaf-500 text-white text-sm font-semibold hover:bg-leaf-600 transition-all active:scale-95 cursor-pointer disabled:opacity-60"
              >
                {creating ? "Adding…" : "Add ingredient"}
              </button>
            </div>
          )}
        </div>

        <IngredientPicker foods={foods} grams={grams} onChange={setGrams} />
        <FormActions submitLabel="Add meal" saving={saving} cancelTo="/append" />
      </form>
    </ModalPage>
  );
}
