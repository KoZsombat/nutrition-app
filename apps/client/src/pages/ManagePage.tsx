import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import ModalPage from "../components/ModalPage";
import { errorText, useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { byId, mealMacros, roundMacros } from "../lib/utils";

type Tab = "ingredients" | "meals";

export default function ManagePage() {
  const userId = useUserId();
  const [tab, setTab] = useState<Tab>("ingredients");
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync(useCallback(() => api.load(userId), [userId]));

  async function handleDelete(kind: "food" | "meal", id: number, name: string) {
    const warning = kind === "food" ? " It will also be removed from every meal that uses it." : "";
    if (!confirm(`Delete "${name}"?${warning}`)) return;

    setActionError(null);
    try {
      if (kind === "food") await api.deleteFood(userId, id);
      else await api.deleteMeal(userId, id);
      await reload();
    } catch (e) {
      setActionError(errorText(e));
    }
  }

  const foodMap = byId(data?.foods ?? []);
  const items =
    tab === "ingredients"
      ? (data?.foods ?? [])
          .filter((f) => !f.isOneTime)
          .map((f) => ({
            id: f.id,
            name: f.name,
            detail: `${f.calories} kcal · P ${f.protein}g · C ${f.carbs}g · F ${f.fat}g`,
            editTo: `/manage/ingredient/${f.id}`,
            kind: "food" as const,
          }))
      : (data?.meals ?? [])
          .filter((m) => !m.isOneTime)
          .map((m) => ({
            id: m.id,
            name: m.name,
            detail: `${roundMacros(mealMacros(m, foodMap)).calories} kcal · ${m.foods.length} ingredients`,
            editTo: `/manage/meal/${m.id}`,
            kind: "meal" as const,
          }));

  const tabClass = (active: boolean) =>
    `px-2 sm:px-4 py-2 sm:py-3 font-medium text-sm transition-colors border-b-2 cursor-pointer ${
      active ? "text-leaf-700 border-leaf-500" : "text-muted border-transparent hover:text-ink-2"
    }`;

  return (
    <ModalPage
      title="Manage food"
      closeTo="/home"
      width="xl"
      error={actionError ?? error}
      loading={loading && !data}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-4 mb-4 sm:mb-8">
        <Link
          to="/manage/ingredient"
          className="px-4 py-3 rounded-full bg-leaf-100 text-leaf-700 border border-leaf-200 text-center font-semibold text-sm sm:text-base hover:bg-leaf-200 transition-all active:scale-95"
        >
          Add ingredient
        </Link>
        <Link
          to="/manage/meal"
          className="px-4 py-3 rounded-full bg-leaf-500 text-white text-center font-semibold text-sm sm:text-base hover:bg-leaf-600 transition-all active:scale-95 shadow-card"
        >
          Create meal
        </Link>
      </div>

      <div className="flex gap-2 border-b border-line mb-4 sm:mb-6" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "ingredients"} className={tabClass(tab === "ingredients")} onClick={() => setTab("ingredients")}>
          Ingredients
        </button>
        <button type="button" role="tab" aria-selected={tab === "meals"} className={tabClass(tab === "meals")} onClick={() => setTab("meals")}>
          Meals
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.length === 0 ? (
          <p className="text-center text-muted py-8 col-span-full">
            {tab === "ingredients" ? "No ingredients yet" : "No meals yet"}
          </p>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="bg-surface p-4 rounded-xl border border-line shadow-soft hover:border-leaf-200 transition-colors flex flex-col gap-3"
            >
              <div className="min-w-0">
                <p className="font-semibold text-ink text-lg truncate">{item.name}</p>
                <p className="num text-xs text-muted truncate">{item.detail}</p>
              </div>
              <div className="flex gap-2">
                <Link
                  to={item.editTo}
                  className="flex-1 px-3 py-2 rounded-full bg-leaf-500 text-white text-center text-xs font-semibold hover:bg-leaf-600 transition-colors"
                >
                  Edit
                </Link>
                <button
                  type="button"
                  className="flex-1 px-3 py-2 rounded-full bg-berry text-white text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  onClick={() => handleDelete(item.kind, item.id, item.name)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </ModalPage>
  );
}
