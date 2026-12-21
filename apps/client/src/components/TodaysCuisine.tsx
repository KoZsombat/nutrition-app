import { IoAddCircleOutline } from "react-icons/io5";
import { MdSaveAs } from "react-icons/md";
import { LuTrash2, LuUtensils } from "react-icons/lu";
import type { Consumed, Food, Meal } from "../lib/types";
import { byId, mealMacros, roundMacros } from "../lib/utils";

const TILES = ["bg-leaf-100 text-leaf-700", "bg-sun/40 text-ink", "bg-sky/60 text-ink"];

const roundButton =
  "flex h-10 w-10 items-center justify-center rounded-full bg-leaf-100 text-leaf-700 border border-leaf-200 hover:bg-leaf-200 transition-colors cursor-pointer disabled:opacity-60";

type TodaysCuisineProps = {
  consumed: Consumed[];
  meals: Meal[];
  foods: Food[];
  finishing: boolean;
  onAdd: () => void;
  onFinishDay: () => void;
  onDelete: (consumedId: number) => void;
};

export default function TodaysCuisine({
  consumed,
  meals,
  foods,
  finishing,
  onAdd,
  onFinishDay,
  onDelete,
}: TodaysCuisineProps) {
  const mealMap = byId(meals);
  const foodMap = byId(foods);

  return (
    <section className="mx-4 my-3 sm:mx-6 flex flex-col min-h-[30vh] bg-surface border border-line shadow-card rounded-2xl p-3 sm:p-4">
      <div className="flex flex-row justify-between items-center mb-3">
        <h2 className="text-lg sm:text-xl font-bold text-ink">Today's cuisine</h2>
        <div className="flex flex-row gap-2">
          <button type="button" className={roundButton} onClick={onAdd} aria-label="Add meal">
            <IoAddCircleOutline size={24} />
          </button>
          <button
            type="button"
            className={roundButton}
            onClick={onFinishDay}
            disabled={finishing}
            aria-label="Save day to history"
          >
            <MdSaveAs size={24} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto max-h-[45vh] flex flex-col gap-2">
        {consumed.length === 0 ? (
          <div className="flex flex-1 justify-center items-center py-12">
            <p className="text-base text-muted font-medium">Nothing eaten yet today</p>
          </div>
        ) : (
          consumed.map((c, i) => {
            const meal = mealMap.get(c.mealId);
            if (!meal) return null;
            const m = roundMacros(mealMacros(meal, foodMap));

            return (
              <div key={c.id} className="flex items-center gap-3 rounded-xl bg-cream border border-line p-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${TILES[i % TILES.length]}`}
                >
                  <LuUtensils size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-ink truncate">{meal.name}</p>
                  <p className="num text-xs text-muted truncate">
                    {m.protein}g protein · {m.carbs}g carbs · {m.fat}g fat
                  </p>
                </div>
                <span className="num text-sm font-semibold text-ink whitespace-nowrap">
                  {m.calories} kcal
                </span>
                <button
                  type="button"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-berry/10 hover:text-berry transition-colors cursor-pointer"
                  onClick={() => onDelete(c.id)}
                  aria-label={`Remove ${meal.name}`}
                >
                  <LuTrash2 size={18} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
