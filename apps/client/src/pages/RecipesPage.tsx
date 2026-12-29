import { useState } from "react";
import { Link } from "react-router-dom";
import { LuBookOpen, LuChevronRight, LuLink, LuPlus, LuTriangleAlert } from "react-icons/lu";
import InlineError from "../components/InlineError";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { CACHE_KEYS } from "../lib/offline";
import { recipeViewPath } from "../lib/recipeRoutes";
import type { Recipe, RecipeView } from "../lib/types";

type RecipeTab = "mine" | "public";

export default function RecipesPage() {
  const userId = useUserId();
  const [tab, setTab] = useState<RecipeTab>("mine");

  const mine = useCachedQuery(
    userId,
    tab === "mine" ? CACHE_KEYS.recipes(userId) : null,
    () => api.listRecipes(userId),
  );
  const publicRecipes = useCachedQuery(
    userId,
    tab === "public" ? CACHE_KEYS.publicRecipes(userId) : null,
    () => api.listPublicRecipes(),
  );

  const { data, error, loading, reload } = tab === "mine" ? mine : publicRecipes;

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

  const recipes: Array<Recipe | RecipeView> = data;

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <p className="date">Recipe book</p>
          <h1>Recipes</h1>
        </div>
        <span className="pill">
          {recipes.length} {tab === "mine" ? "saved" : "public"}
        </span>
      </div>
      <p className="screen-lead">
        {tab === "mine"
          ? "Recipes you keep to cook and weigh later. Tap one for ingredients and steps."
          : "Public recipes from signed-in cooks. Tap one for ingredients and steps."}
      </p>

      <div className="recipe-tabs" role="tablist" aria-label="Recipe lists">
        <button
          type="button"
          role="tab"
          id="recipes-tab-mine"
          aria-selected={tab === "mine"}
          aria-controls="recipes-panel"
          className={`recipe-tab${tab === "mine" ? " recipe-tab--active" : ""}`}
          onClick={() => setTab("mine")}
        >
          My recipes
        </button>
        <button
          type="button"
          role="tab"
          id="recipes-tab-public"
          aria-selected={tab === "public"}
          aria-controls="recipes-panel"
          className={`recipe-tab${tab === "public" ? " recipe-tab--active" : ""}`}
          onClick={() => setTab("public")}
        >
          Public recipes
        </button>
      </div>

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

      <div
        id="recipes-panel"
        role="tabpanel"
        aria-labelledby={tab === "mine" ? "recipes-tab-mine" : "recipes-tab-public"}
      >
        {recipes.length === 0 ? (
          <div className="empty">
            <p className="empty-title">
              {tab === "mine" ? "No recipes in the book" : "No public recipes yet"}
            </p>
            <p className="empty-copy">
              {tab === "mine"
                ? "Tap New recipe to write one with ingredients and steps, or import one from a link or cooking video."
                : "When signed-in cooks make a recipe public, it shows up here."}
            </p>
          </div>
        ) : (
          <ul className="recipe-list">
            {recipes.map((recipe) => (
              <li key={recipe.id}>
                <Link to={recipeViewPath(recipe.id)} className="recipe-card">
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
                    {tab === "mine" && (
                      <span
                        className={`pill recipe-visibility-pill${recipe.isPublic ? " pill--done" : ""}`}
                      >
                        {recipe.isPublic ? "Public" : "Private"}
                      </span>
                    )}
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
    </div>
  );
}
