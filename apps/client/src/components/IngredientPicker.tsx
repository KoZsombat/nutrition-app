import { useId, useState } from "react";
import { LuSearch } from "react-icons/lu";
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
  const searchId = useId();

  const hasGrams = (id: number) => Number(grams[id]) > 0;
  const visible = foods
    .filter((food) => food.name.toLowerCase().includes(search.toLowerCase()))
    .sort(
      (a, b) => Number(hasGrams(b.id)) - Number(hasGrams(a.id)) || a.name.localeCompare(b.name),
    );

  return (
    <>
      <div className="field-box">
        <label className="field-label" htmlFor={searchId}>
          Search ingredients
        </label>
        <div className="search-wrap">
          <LuSearch className="search-icon" size={16} aria-hidden="true" />
          <input
            id={searchId}
            type="search"
            placeholder="e.g. oats"
            autoComplete="off"
            className="field field--search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      <div className="meal-rows">
        {visible.length === 0 && (
          <p className="helper">No ingredients match this search.</p>
        )}
        {visible.map((food) => (
          <div key={food.id} className="manage-row">
            <div className="manage-copy">
              <span className="manage-name">{food.name}</span>
              <span className="manage-sub">{food.calories} kcal / 100 g</span>
            </div>
            <input
              inputMode="decimal"
              placeholder="grams"
              aria-label={`${food.name} grams`}
              className="field"
              style={{ width: "96px", minHeight: "44px" }}
              value={grams[food.id] ?? ""}
              onChange={(event) =>
                onChange({
                  ...grams,
                  [food.id]: event.target.value.replace(/[^0-9.,]/g, ""),
                })
              }
            />
          </div>
        ))}
      </div>
    </>
  );
}
