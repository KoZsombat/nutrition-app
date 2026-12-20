import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { LuTriangleAlert } from "react-icons/lu";
import FoodFields from "../components/FoodFields";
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
import {
  emptyFoodForm,
  parseFoodForm,
  parseMealForm,
  type FoodForm,
  type GramsByFood,
} from "../lib/forms";
import { CACHE_KEYS, cacheRemove, isOnline, logConsumed } from "../lib/offline";
import type { Food } from "../lib/types";

export default function OneTimeMealPage() {
  const userId = useUserId();
  const navigate = useNavigate();
  const online = useOnline();

  const [name, setName] = useState("");
  const [grams, setGrams] = useState<GramsByFood>({});
  const [showCreate, setShowCreate] = useState(false);
  const [newFood, setNewFood] = useState<FoodForm>(emptyFoodForm);
  const [createdFoods, setCreatedFoods] = useState<Food[]>([]);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, error, loading, reload } = useCachedQuery(
    userId,
    CACHE_KEYS.load(userId),
    () => api.load(userId),
  );

  const foods = useMemo(
    () => [...(data?.foods.filter((f) => !f.isOneTime) ?? []), ...createdFoods],
    [data?.foods, createdFoods],
  );

  async function handleCreateIngredient() {
    setFormError(null);
    if (!isOnline() || !online) {
      setFormError("Adding an ingredient needs a connection. Reconnect and try again.");
      return;
    }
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
    if (!isOnline() || !online) {
      setFormError(
        "A one-time meal needs a connection to create. Log a saved meal from Add meal while offline, or reconnect and try again.",
      );
      return;
    }
    const parsed = parseMealForm(name, grams);
    if (typeof parsed === "string") return setFormError(parsed);

    setSaving(true);
    try {
      const meal = await api.createMeal(userId, { ...parsed, isOneTime: true });
      await cacheRemove(CACHE_KEYS.load(userId));
      await logConsumed(userId, meal.id);
      navigate("/home");
    } catch (e) {
      setFormError(errorText(e));
      setSaving(false);
    }
  }

  if (loading && !data && !error) {
    return (
      <ModalPage title="One-time meal" closeTo="/append" loading>
        <ScreenSkeleton />
      </ModalPage>
    );
  }

  if (!data && error) {
    return (
      <ModalPage title="One-time meal" closeTo="/append">
        <div className="state-error-card" role="alert">
          <span className="state-error-icon" aria-hidden="true">
            <LuTriangleAlert size={24} />
          </span>
          <h2>Ingredients didn't load</h2>
          <p>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      </ModalPage>
    );
  }

  return (
    <ModalPage title="One-time meal" closeTo="/append" error={formError}>
      <form onSubmit={handleSubmit} className="stack">
        <p className="screen-lead">
          Log something you won't eat again. It goes straight into today and won't clutter your
          saved meals.
        </p>

        <FormField
          label="Meal name"
          name="meal-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />

        <div>
          <button
            type="button"
            className="btn btn-soft btn-small full-btn"
            aria-expanded={showCreate}
            onClick={() => setShowCreate((open) => !open)}
          >
            {showCreate ? "Hide new ingredient" : "Create a one-time ingredient"}
          </button>
          {showCreate && (
            <div className="panel stack" style={{ marginTop: 8 }}>
              <FoodFields value={newFood} onChange={setNewFood} idPrefix="onetime" />
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreateIngredient()}
                className="btn btn-primary w-full"
              >
                {creating ? "Adding…" : "Add ingredient"}
              </button>
            </div>
          )}
        </div>

        <IngredientPicker foods={foods} grams={grams} onChange={setGrams} />
        <FormActions submitLabel="Add to today" saving={saving} cancelTo="/append" />
      </form>
    </ModalPage>
  );
}
