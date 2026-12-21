import { useCallback } from "react";
import { Link } from "react-router-dom";
import { FaBookOpen, FaLink, FaPlus } from "react-icons/fa";
import ModalPage from "../components/ModalPage";
import { useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";

export default function RecipesPage() {
  const userId = useUserId();
  const { data, error, loading } = useAsync(
    useCallback(() => api.listRecipes(userId), [userId]),
  );
  const recipes = data ?? [];

  return (
    <ModalPage
      title="Recipes"
      closeTo="/home"
      width="xl"
      error={error}
      loading={loading && !data}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4 mb-5 sm:mb-8">
        <Link
          to="/recipes/new"
          className="flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-leaf-500 text-white font-semibold text-sm sm:text-base hover:bg-leaf-600 transition-all active:scale-95 shadow-card"
        >
          <FaPlus size={14} />
          New recipe
        </Link>
        <Link
          to="/recipes/new?import=1"
          className="flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-leaf-100 text-leaf-700 border border-leaf-200 font-semibold text-sm sm:text-base hover:bg-leaf-200 transition-all active:scale-95"
        >
          <FaLink size={14} />
          Import link or video
        </Link>
      </div>

      {recipes.length === 0 ? (
        <div className="text-center py-12">
          <FaBookOpen size={36} className="mx-auto mb-3 text-leaf-300" />
          <p className="font-semibold text-ink">No recipes yet</p>
          <p className="text-sm text-muted mt-1">
            Write your own with photos and steps, or import one from a link or video.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {recipes.map((recipe) => (
            <Link
              key={recipe.id}
              to={`/recipes/${recipe.id}`}
              className="bg-surface rounded-xl border border-line overflow-hidden shadow-soft hover:border-leaf-300 transition-colors"
            >
              {recipe.image ? (
                <img
                  src={recipe.image}
                  alt=""
                  className="w-full aspect-video object-cover bg-cream"
                />
              ) : (
                <div className="w-full aspect-video bg-leaf-50 flex items-center justify-center">
                  <FaBookOpen size={28} className="text-leaf-300" />
                </div>
              )}
              <div className="p-4">
                <p className="font-semibold text-ink truncate">{recipe.title}</p>
                {recipe.description && (
                  <p className="text-xs text-muted line-clamp-2 mt-1">{recipe.description}</p>
                )}
                <p className="num text-[11px] text-muted mt-2">
                  {recipe.ingredients.length}{" "}
                  {recipe.ingredients.length === 1 ? "ingredient" : "ingredients"} ·{" "}
                  {recipe.steps.length} {recipe.steps.length === 1 ? "step" : "steps"}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </ModalPage>
  );
}
