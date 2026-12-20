import { Link } from "react-router-dom";
import { LuBookOpen, LuChevronRight, LuLink, LuPlus, LuTriangleAlert } from "react-icons/lu";
import InlineError from "../components/InlineError";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { CACHE_KEYS } from "../lib/offline";

export default function RecipesPage() {
  const userId = useUserId();

  const { data, error, loading, reload } = useCachedQuery(
    userId,
    CACHE_KEYS.recipes(userId),
    () => api.listRecipes(userId),
  );

  if (loading && data === undefined) {
    return (
      <div className="screen">
        <ScreenSkeleton />
      </div>
    );
  }

  if (data === undefined) {
    return (
      <div className="screen">
        <div className="state-error-card" role="alert">
          <span className="state-error-icon" aria-hidden="true">
            <LuTriangleAlert size={24} />
          </span>
          <h2>Recipes didn't load</h2>
          <p>{error ?? "The request didn't complete. Check your connection and try again."}</p>
          <button type="button" className="btn btn-primary" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  const recipes = data;

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <p className="date">Recipe book</p>
          <h1>Recipes</h1>
        </div>
        <span className="pill">
          {recipes.length} saved
        </span>
      </div>
      <p className="screen-lead">
        Recipes you keep to cook and weigh later. Tap one for ingredients and steps.
      </p>

      {error && (
        <InlineError
          title="Showing recipes saved on this device"
          copy={`Couldn't refresh from the server: ${error}`}
          actionLabel="Retry"
          onAction={() => void reload()}
        />
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link to="/recipes/new" className="btn btn-primary flex-1">
          <LuPlus size={18} aria-hidden="true" />
          New recipe
        </Link>
        <Link to="/recipes/new?import=1" className="btn btn-soft flex-1">
          <LuLink size={16} aria-hidden="true" />
          Import link or video
        </Link>
      </div>

      {recipes.length === 0 ? (
        <div className="empty">
          <p className="empty-title">No recipes in the book</p>
          <p className="empty-copy">
            Tap New recipe to write one with ingredients and steps, or import one from a link or
            cooking video.
          </p>
        </div>
      ) : (
        <ul className="recipe-list">
          {recipes.map((recipe) => (
            <li key={recipe.id}>
              <Link to={`/recipes/${recipe.id}`} className="recipe-card">
                {recipe.image ? (
                  <img src={recipe.image} alt="" className="recipe-thumb" />
                ) : (
                  <span className="recipe-tile" aria-hidden="true">
                    <LuBookOpen size={22} />
                  </span>
                )}
                <span className="recipe-copy">
                  <span className="recipe-title">{recipe.title}</span>
                  {recipe.description && (
                    <span className="recipe-desc">{recipe.description}</span>
                  )}
                  <span className="recipe-meta">
                    {recipe.ingredients.length}{" "}
                    {recipe.ingredients.length === 1 ? "ingredient" : "ingredients"} ·{" "}
                    {recipe.steps.length} {recipe.steps.length === 1 ? "step" : "steps"}
                    {recipe.servings
                      ? ` · ${recipe.servings} ${recipe.servings === 1 ? "serving" : "servings"}`
                      : ""}
                  </span>
                </span>
                <span className="recipe-chevron" aria-hidden="true">
                  <LuChevronRight size={20} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
