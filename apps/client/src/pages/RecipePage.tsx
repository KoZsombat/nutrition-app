import { useState, type ChangeEvent, type FormEvent } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  LuCamera,
  LuImage,
  LuLink,
  LuPlus,
  LuShare2,
  LuTrash2,
  LuTriangleAlert,
  LuX,
} from "react-icons/lu";
import ConfirmDialog from "../components/ConfirmDialog";
import FormActions from "../components/FormActions";
import FormField from "../components/FormField";
import ModalPage from "../components/ModalPage";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { useToast } from "../lib/toast";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { errorText } from "../hooks/useAsync";
import { useOnline } from "../hooks/useOnline";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { copyText } from "../lib/clipboard";
import { emptyRecipeForm, parseRecipeForm, type RecipeForm } from "../lib/forms";
import { fileToImageDataUrl } from "../lib/image";
import { CACHE_KEYS, clearRecipeCaches, isOnline } from "../lib/offline";
import { recipeViewPath } from "../lib/recipeRoutes";
import type { Recipe } from "../lib/types";

const toForm = (recipe: Recipe): RecipeForm => ({
  title: recipe.title,
  description: recipe.description,
  image: recipe.image,
  servings: recipe.servings ? String(recipe.servings) : "",
  ingredients: recipe.ingredients.length > 0 ? recipe.ingredients : [""],
  steps: recipe.steps.length > 0 ? recipe.steps : [""],
  sourceUrl: recipe.sourceUrl,
  sourceType: recipe.sourceType,
});

const isImageSource = (value: string | null) =>
  Boolean(value && (/^https?:\/\//i.test(value) || value.startsWith("data:image/")));

export default function RecipePage() {
  const userId = useUserId();
  const { id } = useParams();
  const isNew = id === undefined;
  const parsedId = isNew ? null : Number(id);
  const recipeId = parsedId !== null && Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
  const title = isNew ? "New recipe" : "Edit recipe";
  const [deniedId, setDeniedId] = useState<number | null>(null);

  const { data, error, loading, reload } = useCachedQuery(
    userId,
    recipeId ? CACHE_KEYS.recipe(userId, recipeId) : null,
    async () => {
      try {
        return await api.getRecipe(userId, recipeId!);
      } catch (error) {
        if (error instanceof api.ApiError && (error.status === 403 || error.status === 404)) {
          setDeniedId(recipeId);
        }
        throw error;
      }
    },
  );

  if (isNew) return <RecipeEditor userId={userId} recipe={null} title={title} />;
  if (recipeId === null) return <Navigate to="/recipes" replace />;
  if (data === undefined && deniedId === recipeId && !loading) {
    return <Navigate to={recipeViewPath(recipeId)} replace />;
  }

  if (data === undefined) {
    if (loading && !error) {
      return (
        <ModalPage title={title} closeTo="/recipes" loading>
          <ScreenSkeleton />
        </ModalPage>
      );
    }
    return (
      <ModalPage title={title} closeTo="/recipes">
        <div className="state-error-card" role="alert">
          <span className="state-error-icon" aria-hidden="true">
            <LuTriangleAlert size={24} />
          </span>
          <h2>Recipe didn't load</h2>
          <p>{error ?? "The request didn't complete. Check your connection and try again."}</p>
          <button type="button" className="btn btn-primary" onClick={() => void reload()}>
            Retry
          </button>
        </div>
      </ModalPage>
    );
  }

  return (
    <RecipeEditor
      key={`${data.id}:${data.updatedAt}`}
      userId={userId}
      recipe={data}
      title={title}
    />
  );
}

function RecipeEditor({
  userId,
  recipe,
  title,
}: {
  userId: string;
  recipe: Recipe | null;
  title: string;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const online = useOnline();
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState<RecipeForm>(() => (recipe ? toForm(recipe) : emptyRecipeForm));
  const [imageUrl, setImageUrl] = useState(() =>
    recipe?.image && !recipe.image.startsWith("data:") ? recipe.image : "",
  );
  const [imageBroken, setImageBroken] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const preview = isImageSource(form.image) && !imageBroken ? form.image : null;

  function update(patch: Partial<RecipeForm>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function updateLine(key: "ingredients" | "steps", index: number, value: string) {
    setForm((current) => ({
      ...current,
      [key]: current[key].map((line, i) => (i === index ? value : line)),
    }));
  }

  function addLine(key: "ingredients" | "steps") {
    setForm((current) => ({ ...current, [key]: [...current[key], ""] }));
  }

  function removeLine(key: "ingredients" | "steps", index: number) {
    setForm((current) => {
      const next = current[key].filter((_, i) => i !== index);
      return { ...current, [key]: next.length > 0 ? next : [""] };
    });
  }

  function setImage(image: string | null, remoteUrl = "") {
    setImageBroken(false);
    setImageUrl(remoteUrl);
    update({ image });
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImageBusy(true);
    setFormError(null);
    try {
      setImage(await fileToImageDataUrl(file));
    } catch (error) {
      setFormError(errorText(error));
    } finally {
      setImageBusy(false);
    }
  }

  async function handleImport() {
    const url = importUrl.trim();
    if (!url) return;
    if (!isOnline() || !online) {
      setImportError("Importing needs a connection. Reconnect and try again.");
      return;
    }

    setImporting(true);
    setFormError(null);
    setImportError(null);
    setNotice(null);
    try {
      const draft = await api.importRecipe(userId, url);
      setForm({
        title: draft.title,
        description: draft.description,
        image: draft.image,
        servings: draft.servings ? String(draft.servings) : "",
        ingredients: draft.ingredients.length > 0 ? draft.ingredients : [""],
        steps: draft.steps.length > 0 ? draft.steps : [""],
        sourceUrl: draft.sourceUrl,
        sourceType: draft.sourceType,
      });
      setImageBroken(false);
      setImageUrl(draft.image && !draft.image.startsWith("data:") ? draft.image : "");
      setNotice(draft.warning ?? "Recipe imported. Check the details, then save.");
    } catch (error) {
      setImportError(errorText(error));
    } finally {
      setImporting(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    if (!isOnline() || !online) {
      setFormError("Saving recipes needs a connection. Reconnect and try again; your draft is kept.");
      return;
    }

    const parsed = parseRecipeForm(form);
    if (typeof parsed === "string") {
      setFormError(parsed);
      return;
    }

    setSaving(true);
    try {
      const payload = { ...parsed, isPublic: recipe ? recipe.isPublic : false };
      const saved = recipe
        ? await api.updateRecipe(userId, recipe.id, payload)
        : await api.createRecipe(userId, payload);
      await clearRecipeCaches(userId, saved.id);
      navigate(recipeViewPath(saved.id));
    } catch (error) {
      setFormError(errorText(error));
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!recipe) return;
    if (!isOnline() || !online) {
      setDeleteOpen(false);
      setFormError("Deleting recipes needs a connection. Reconnect and try again.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await api.deleteRecipe(userId, recipe.id);
      await clearRecipeCaches(userId, recipe.id);
      setDeleteOpen(false);
      navigate("/recipes");
    } catch (error) {
      setDeleteOpen(false);
      setFormError(errorText(error));
      setSaving(false);
    }
  }

  async function handleShare() {
    const ingredients = form.ingredients.map((line) => line.trim()).filter(Boolean);
    const steps = form.steps.map((line) => line.trim()).filter(Boolean);
    const lines = [form.title.trim() || "Recipe"];

    if (form.description.trim()) lines.push("", form.description.trim());
    if (ingredients.length > 0) {
      lines.push("", "Ingredients", ...ingredients.map((line) => `• ${line}`));
    }
    if (steps.length > 0) {
      lines.push("", "Method", ...steps.map((line, i) => `${i + 1}. ${line}`));
    }
    if (form.sourceUrl) lines.push("", form.sourceUrl);

    const text = lines.join("\n");
    if (navigator.share) {
      try {
        await navigator.share({ title: form.title.trim() || "Recipe", text });
        toast.show("Recipe shared");
        return;
      } catch (error) {
        // The user closed the share sheet; don't copy behind their back
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    const copied = await copyText(text);
    setShareNote(copied ? "Recipe copied to clipboard" : "Couldn't copy the recipe");
  }

  return (
    <ModalPage
      title={title}
      closeTo="/recipes"
      width="lg"
      error={formError}
      actions={
        <button type="button" onClick={() => void handleShare()} className="btn btn-soft btn-small">
          <LuShare2 size={16} aria-hidden="true" />
          Share
        </button>
      }
    >
      <div className="import-box">
        <p className="switch-title">Import from a link or video</p>
        <p className="helper">
          Paste a recipe page, YouTube, TikTok or other video link. We'll fill in what we can —
          everything stays editable before you save.
        </p>
        <div className="import-row">
          <input
            type="url"
            inputMode="url"
            autoFocus={searchParams.get("import") === "1"}
            placeholder="https://…"
            aria-label="Recipe or video link"
            className="field"
            value={importUrl}
            onChange={(event) => setImportUrl(event.target.value)}
          />
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={importing || importUrl.trim() === ""}
            className="btn btn-soft btn-small"
          >
            <LuLink size={14} aria-hidden="true" />
            {importing ? "Importing…" : "Import"}
          </button>
        </div>
        {importError && <p className="field-error">{importError}</p>}
        {notice && <p className="helper">{notice}</p>}
      </div>

      <form onSubmit={handleSubmit} className="stack">
        <div className="stack" style={{ gap: 8 }}>
          {preview ? (
            <div style={{ position: "relative", overflow: "hidden", borderRadius: "var(--r-panel)", border: "1px solid var(--border)" }}>
              <img
                src={preview}
                alt="Recipe"
                style={{ width: "100%", height: 224, objectFit: "cover", display: "block" }}
                onError={() => setImageBroken(true)}
              />
              <button
                type="button"
                onClick={() => setImage(null)}
                aria-label="Remove image"
                className="icon-btn"
                style={{
                  position: "absolute",
                  top: 8,
                  right: 8,
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                }}
              >
                <LuTrash2 size={16} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <label
              className="empty"
              style={{ cursor: "pointer", minHeight: 176 }}
            >
              <LuCamera size={24} aria-hidden="true" />
              <span className="empty-title" style={{ fontSize: "var(--fs-14)" }}>
                {imageBusy ? "Processing image…" : "Add a photo"}
              </span>
              <span className="helper">Tap to choose a photo from this device</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => void handleFile(event)}
                disabled={imageBusy}
              />
            </label>
          )}

          {preview && (
            <label className="btn btn-secondary btn-small" style={{ cursor: "pointer", alignSelf: "flex-start" }}>
              <LuCamera size={14} aria-hidden="true" />
              {imageBusy ? "Processing…" : "Replace photo"}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => void handleFile(event)}
                disabled={imageBusy}
              />
            </label>
          )}

          <div className="field-box">
            <label className="field-label" htmlFor="recipe-image-url">
              Or paste an image link
            </label>
            <div className="search-wrap">
              <LuImage className="search-icon" size={16} aria-hidden="true" />
              <input
                id="recipe-image-url"
                type="url"
                inputMode="url"
                placeholder="https://…/photo.jpg"
                className="field field--search"
                value={imageUrl}
                onChange={(event) => {
                  const value = event.target.value;
                  setImageBroken(false);
                  setImageUrl(value);
                  setForm((current) => ({
                    ...current,
                    image:
                      value.trim() ||
                      (current.image?.startsWith("data:image/") ? current.image : null),
                  }));
                }}
              />
            </div>
          </div>
        </div>

        <FormField
          label="Title"
          name="recipe-title"
          placeholder="e.g. Lemon garlic chicken"
          value={form.title}
          onChange={(event) => update({ title: event.target.value })}
        />

        <div className="field-box">
          <label className="field-label" htmlFor="recipe-description">
            Description
          </label>
          <textarea
            id="recipe-description"
            name="recipe-description"
            rows={3}
            placeholder="What makes this recipe good?"
            className="field field--area"
            value={form.description}
            onChange={(event) => update({ description: event.target.value })}
          />
        </div>

        <div style={{ maxWidth: 160 }}>
          <FormField
            label="Servings"
            name="recipe-servings"
            inputMode="numeric"
            placeholder="4"
            value={form.servings}
            onChange={(event) => update({ servings: event.target.value.replace(/[^0-9]/g, "") })}
          />
        </div>

        <RecipeLines
          title="Ingredients"
          addLabel="Add ingredient"
          placeholder="e.g. 200 g chicken breast"
          lines={form.ingredients}
          onChange={(index, value) => updateLine("ingredients", index, value)}
          onAdd={() => addLine("ingredients")}
          onRemove={(index) => removeLine("ingredients", index)}
        />

        <RecipeLines
          title="Method"
          addLabel="Add step"
          placeholder="Describe this step"
          multiline
          lines={form.steps}
          onChange={(index, value) => updateLine("steps", index, value)}
          onAdd={() => addLine("steps")}
          onRemove={(index) => removeLine("steps", index)}
        />

        {form.sourceUrl && (
          <p className="helper">
            Source:{" "}
            <a href={form.sourceUrl} target="_blank" rel="noreferrer" className="link">
              {form.sourceUrl}
            </a>
          </p>
        )}

        {shareNote && <p className="helper">{shareNote}</p>}

        <FormActions
          submitLabel={recipe ? "Save changes" : "Save recipe"}
          saving={saving}
          cancelTo="/recipes"
        />

        {recipe && (
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            disabled={saving}
            className="btn btn-secondary w-full"
            style={{ color: "var(--danger)", borderColor: "color-mix(in srgb, var(--danger) 40%, var(--border))" }}
          >
            <LuTrash2 size={16} aria-hidden="true" />
            Delete recipe
          </button>
        )}
      </form>

      <ConfirmDialog
        open={deleteOpen}
        title={`Delete "${recipe?.title ?? "recipe"}"?`}
        description="The recipe, its ingredients and its steps are removed from your book. This can't be undone."
        confirmLabel="Delete recipe"
        tone="danger"
        busy={saving}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteOpen(false)}
      />
    </ModalPage>
  );
}

function RecipeLines({
  title,
  addLabel,
  placeholder,
  lines,
  multiline,
  onChange,
  onAdd,
  onRemove,
}: {
  title: string;
  addLabel: string;
  placeholder: string;
  lines: string[];
  multiline?: boolean;
  onChange: (index: number, value: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="section-block">
      <p className="field-label" style={{ fontSize: "var(--fs-14)", fontWeight: 600 }}>
        {title}
      </p>
      <div className="meal-rows">
        {lines.map((line, index) => (
          <div key={index} className="flex items-start gap-2">
            {multiline ? (
              <span
                className="num"
                style={{ width: 20, paddingTop: 12, fontSize: "var(--fs-12)", color: "var(--text-muted)", flex: "none" }}
                aria-hidden="true"
              >
                {index + 1}.
              </span>
            ) : null}
            {multiline ? (
              <textarea
                rows={2}
                aria-label={`${title} ${index + 1}`}
                placeholder={placeholder}
                className="field"
                style={{ resize: "vertical" }}
                value={line}
                onChange={(event) => onChange(index, event.target.value)}
              />
            ) : (
              <input
                aria-label={`${title} ${index + 1}`}
                placeholder={placeholder}
                className="field"
                value={line}
                onChange={(event) => onChange(index, event.target.value)}
              />
            )}
            <button
              type="button"
              onClick={() => onRemove(index)}
              aria-label={`Remove ${title.toLowerCase()} ${index + 1}`}
              className="icon-btn"
            >
              <LuX size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="btn btn-soft btn-small"
        style={{ alignSelf: "flex-start" }}
      >
        <LuPlus size={16} aria-hidden="true" />
        {addLabel}
      </button>
    </div>
  );
}
