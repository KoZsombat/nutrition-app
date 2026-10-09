import { useState } from "react";
import type { GramsByFood } from "../lib/forms";
import type { Food } from "../lib/types";

type IngredientPickerProps = {
  foods: Food[];
  grams: GramsByFood;
  onChange: (grams: GramsByFood) => void;
};

// Searchable list of all ingredients with a grams input next to each;
// ingredients that already have grams are listed first
export default function IngredientPicker({ foods, grams, onChange }: IngredientPickerProps) {
  const [search, setSearch] = useState("");

  const hasGrams = (id: number) => Number(grams[id]) > 0;
  const visible = foods
    .filter((f) => f.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(hasGrams(b.id)) - Number(hasGrams(a.id)) || a.name.localeCompare(b.name));

  return (
    <>
      <input
        placeholder="Search ingredients"
        className="field text-sm mb-4 sm:mb-6"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="space-y-2 sm:space-y-3 mb-4 sm:mb-6">
        {visible.length === 0 && (
          <p className="text-center text-sm text-muted py-6">No ingredients found</p>
        )}
        {visible.map((food) => (
          <div
            key={food.id}
            className="flex flex-row items-center gap-2 sm:gap-3 p-2 sm:p-3 bg-surface rounded-xl border border-line shadow-soft"
          >
            <div className="flex-1 min-w-0">
              <p className="font-medium text-ink text-sm truncate">{food.name}</p>
              <p className="num text-[11px] text-muted">{food.calories} kcal / 100g</p>
            </div>
            <input
              inputMode="decimal"
              placeholder="grams"
              aria-label={`${food.name} grams`}
              className="field w-24 text-sm"
              value={grams[food.id] ?? ""}
              onChange={(e) =>
                onChange({ ...grams, [food.id]: e.target.value.replace(/[^0-9.,]/g, "") })
              }
            />
          </div>
        ))}
      </div>
    </>
  );
}
