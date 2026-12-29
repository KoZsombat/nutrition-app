import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { LuPencil, LuTriangleAlert } from "react-icons/lu";
import InlineError from "../components/InlineError";
import ModalPage from "../components/ModalPage";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { CACHE_KEYS, cacheGet } from "../lib/offline";
import { parseRecipeId, recipeEditPath } from "../lib/recipeRoutes";
import type { Recipe, RecipeView } from "../lib/types";

function RecipeImage({ src, alt }: { src: string; alt: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setBroken(true)}
      style={{
        width: "100%",
        maxHeight: 320,
        objectFit: "cover",
        display: "block",
        borderRadius: "var(--r-panel)",
        border: "1px solid var(--border)",
      }}
    />
  );
}

function RecipeDetails({ recipe }: { recipe: RecipeView }) {
  return (
    <>
      {recipe.image && <RecipeImage key={recipe.image} src={recipe.image} alt={recipe.title} />}

      <div className="row-between">
        <span className={`pill${recipe.isPublic ? " pill--done" : ""}`}>
          {recipe.isPublic ? "Public" : "Private"}
        </span>
        {recipe.servings ? (
          <span className="recipe-meta">
            {recipe.servings} {recipe.servings === 1 ? "serving" : "servings"}
          </span>
        ) : null}
      </div>

      {recipe.description && <p className="screen-lead">{recipe.description}</p>}

      <section className="section-block">
        <p className="field-label" style={{ fontSize: "var(--fs-14)", fontWeight: 600 }}>
          Ingredients
        </p>
        <ul className="ingredients">
          {recipe.ingredients.map((ingredient, index) => (
            <li key={index}>
              <span className="ing-bullet" aria-hidden="true" />
              <span>{ingredient}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="section-block">
        <p className="field-label" style={{ fontSize: "var(--fs-14)", fontWeight: 600 }}>
          Method
        </p>
        <ol className="steps">
          {recipe.steps.map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
      </section>

      {recipe.sourceUrl && (
        <p className="helper">
          Source:{" "}
          <a href={recipe.sourceUrl} target="_blank" rel="noreferrer" className="link">
            {recipe.sourceUrl}
          </a>
        </p>
      )}
    </>
  );
}

const toLegacyView = (recipe: Recipe): RecipeView => {
  const { userId, ...rest } = recipe;
  return { ...rest, isOwner: Boolean(userId) };
};

function RecipeNotFound({
  message = "This recipe isn't available or you don't have access to it.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <ModalPage title="Recipe" closeTo="/recipes" width="lg">
      <div className="state-error-card" role="alert">
        <span className="state-error-icon" aria-hidden="true">
          <LuTriangleAlert size={24} />
        </span>
        <h2>Recipe not found</h2>
        <p>{message}</p>
        {onRetry && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    </ModalPage>
  );
}

export default function RecipeViewPage() {
  const userId = useUserId();
  const { id } = useParams();
  const recipeId = parseRecipeId(id);

  const { data, error, loading, reload } = useCachedQuery(
    userId,
    recipeId ? CACHE_KEYS.recipeView(userId, recipeId) : null,
    async () => {
      try {
        return await api.getRecipeView(recipeId!);
      } catch (error) {
        // A recipe that was public can become private or be deleted; a 404
        // must replace any cached copy instead of showing stale content.
        if (error instanceof api.ApiError && error.status === 404) return null;
        throw error;
      }
    },
  );

  // Pre-upgrade own-recipe caches live under the editor key. Keep them usable
  // offline at the view route without mixing live view data into that key.
  const [legacyCache, setLegacyCache] = useState<{
    id: number;
    view: RecipeView | null;
  } | null>(null);
  const legacyView = legacyCache?.id === recipeId ? legacyCache.view : undefined;

  useEffect(() => {
    if (data !== undefined || !error || !userId || recipeId === null) return;
    let cancelled = false;
    void cacheGet<Recipe>(CACHE_KEYS.recipe(userId, recipeId)).then((cached) => {
      if (!cancelled) {
        setLegacyCache({ id: recipeId, view: cached ? toLegacyView(cached) : null });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [data, error, userId, recipeId]);

  if (recipeId === null) {
    return <RecipeNotFound message="This recipe link isn't valid." />;
  }

  if (data === null) {
    return <RecipeNotFound />;
  }

  const recipe = data ?? (data === undefined ? legacyView ?? undefined : undefined);

  if (recipe === undefined) {
    const checkingLegacy =
      data === undefined && Boolean(error) && legacyView === undefined && legacyCache?.id !== recipeId;
    if (checkingLegacy || (loading && !error)) {
      return (
        <ModalPage title="Recipe" closeTo="/recipes" width="lg" loading>
          <ScreenSkeleton />
        </ModalPage>
      );
    }
    return (
      <RecipeNotFound
        message={error ?? "This recipe isn't available or you don't have access to it."}
        onRetry={() => void reload()}
      />
    );
  }

  return (
    <ModalPage
      title={recipe.title}
      closeTo="/recipes"
      width="lg"
      actions={
        recipe.isOwner ? (
          <Link to={recipeEditPath(recipe.id)} className="btn btn-primary btn-small">
            <LuPencil size={16} aria-hidden="true" />
            Edit
          </Link>
        ) : null
      }
    >
      <div className="stack">
        {error && (
          <InlineError
            title="Showing the recipe saved on this device"
            copy={`Couldn't refresh from the server: ${error}`}
            actionLabel="Retry"
            onAction={() => void reload()}
          />
        )}
        <RecipeDetails recipe={recipe} />
      </div>
    </ModalPage>
  );
}
