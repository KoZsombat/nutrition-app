import {
  useCallback,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { FaCamera, FaPlus, FaShareAlt, FaTimes, FaTrashAlt } from "react-icons/fa";
import FormActions from "../components/FormActions";
import FormField from "../components/FormField";
import ModalPage from "../components/ModalPage";
import { errorText, useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { copyText } from "../lib/clipboard";
import { emptyRecipeForm, parseRecipeForm, type RecipeForm } from "../lib/forms";
import { fileToImageDataUrl } from "../lib/image";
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
  const recipeId = Number(useParams().id) || null;
  const isNew = recipeId === null;
  const title = isNew ? "New recipe" : "Edit recipe";

  const { data, error, loading } = useAsync(
    useCallback(
      () => (recipeId ? api.getRecipe(userId, recipeId) : Promise.resolve(null)),
      [userId, recipeId],
    ),
  );

  if (isNew) return <RecipeEditor userId={userId} recipe={null} title={title} />;

  if (!data) {
    return (
      <ModalPage title={title} closeTo="/recipes" error={error} loading={loading} />
    );
  }

  return <RecipeEditor key={data.id} userId={userId} recipe={data} title={title} />;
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
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState<RecipeForm>(() =>
    recipe ? toForm(recipe) : emptyRecipeForm,
  );
  const [imageUrl, setImageUrl] = useState(() =>
    recipe?.image && !recipe.image.startsWith("data:") ? recipe.image : "",
  );
  const [imageBroken, setImageBroken] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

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

    setImporting(true);
    setFormError(null);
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
      setFormError(errorText(error));
    } finally {
      setImporting(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    const parsed = parseRecipeForm(form);
    if (typeof parsed === "string") {
      setFormError(parsed);
      return;
    }

    setSaving(true);
    try {
      if (recipe) await api.updateRecipe(userId, recipe.id, parsed);
      else await api.createRecipe(userId, parsed);
      navigate("/recipes");
    } catch (error) {
      setFormError(errorText(error));
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!recipe) return;
    if (!confirm(`Delete "${recipe.title}"?`)) return;

    setSaving(true);
    setFormError(null);
    try {
      await api.deleteRecipe(userId, recipe.id);
      navigate("/recipes");
    } catch (error) {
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
        setShareNote("Shared");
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
        <button
          type="button"
          onClick={handleShare}
          className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-leaf-50 text-leaf-700 text-sm font-semibold hover:bg-leaf-100 transition-colors cursor-pointer"
        >
          <FaShareAlt size={13} />
          Share
        </button>
      }
    >
      <div className="mb-5 sm:mb-8 p-4 rounded-xl bg-cream border border-line">
        <p className="text-sm font-semibold text-ink mb-2">Import from a link or video</p>
        <p className="text-xs text-muted mb-3">
          Paste a recipe page, YouTube, TikTok or other video link. We'll fill in what we can —
          everything stays editable before you save.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            inputMode="url"
            autoFocus={searchParams.get("import") === "1"}
            placeholder="https://…"
            aria-label="Recipe or video link"
            className="field text-sm flex-1"
            value={importUrl}
            onChange={(event) => setImportUrl(event.target.value)}
          />
          <button
            type="button"
            onClick={handleImport}
            disabled={importing || importUrl.trim() === ""}
            className="px-4 py-2.5 rounded-full bg-leaf-500 text-white text-sm font-semibold hover:bg-leaf-600 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {importing ? "Importing…" : "Import"}
          </button>
        </div>
        {notice && (
          <p className="mt-2 text-xs text-leaf-700 bg-leaf-50 border border-leaf-100 rounded-lg px-3 py-2">
            {notice}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          {preview ? (
            <div className="relative rounded-xl overflow-hidden border border-line bg-cream">
              <img
                src={preview}
                alt="Recipe"
                className="w-full h-56 sm:h-72 object-cover"
                onError={() => setImageBroken(true)}
              />
              <button
                type="button"
                onClick={() => setImage(null)}
                aria-label="Remove image"
                className="absolute top-2 right-2 p-2 rounded-full bg-paper/90 text-ink hover:bg-leaf-50 transition-colors cursor-pointer"
              >
                <FaTrashAlt size={14} />
              </button>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center gap-2 h-44 sm:h-56 rounded-xl border border-dashed border-line bg-cream text-muted hover:border-leaf-300 hover:text-leaf-700 transition-colors cursor-pointer">
              <FaCamera size={24} />
              <span className="text-sm font-medium">
                {imageBusy ? "Processing image…" : "Add a photo"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFile}
                disabled={imageBusy}
              />
            </label>
          )}

          {preview && (
            <label className="mt-2 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-leaf-50 text-leaf-700 text-xs font-semibold hover:bg-leaf-100 transition-colors cursor-pointer">
              <FaCamera size={12} />
              {imageBusy ? "Processing…" : "Replace photo"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFile}
                disabled={imageBusy}
              />
            </label>
          )}

          <label className="block mt-3">
            <span className="block mb-1.5 text-xs text-muted">Or paste an image link</span>
            <input
              type="url"
              inputMode="url"
              placeholder="https://…/photo.jpg"
              className="field text-sm"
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
          </label>
        </div>

        <div className="flex flex-col gap-4 mb-6">
          <FormField
            label="Title"
            name="recipe-title"
            placeholder="e.g. Lemon garlic chicken"
            value={form.title}
            onChange={(event) => update({ title: event.target.value })}
          />

          <label htmlFor="recipe-description" className="block">
            <span className="block mb-2 text-sm font-medium text-ink-2">Description</span>
            <textarea
              id="recipe-description"
              name="recipe-description"
              rows={3}
              placeholder="What makes this recipe good?"
              className="field text-sm resize-y"
              value={form.description}
              onChange={(event) => update({ description: event.target.value })}
            />
          </label>

          <div className="w-40">
            <FormField
              label="Servings"
              name="recipe-servings"
              inputMode="numeric"
              placeholder="4"
              value={form.servings}
              onChange={(event) =>
                update({ servings: event.target.value.replace(/[^0-9]/g, "") })
              }
            />
          </div>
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
          <p className="mb-4 text-xs text-muted">
            Source:{" "}
            <a
              href={form.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-leaf-700 underline break-all"
            >
              {form.sourceUrl}
            </a>
          </p>
        )}

        {shareNote && <p className="mb-3 text-xs text-leaf-700">{shareNote}</p>}

        <FormActions
          submitLabel={recipe ? "Save changes" : "Save recipe"}
          saving={saving}
          cancelTo="/recipes"
        />

        {recipe && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={saving}
            className="mt-3 w-full px-4 py-3 rounded-full border border-danger-border bg-danger-bg text-danger-fg text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
          >
            Delete recipe
          </button>
        )}
      </form>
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
    <div className="mb-6">
      <p className="num mb-2 text-[11px] uppercase tracking-wider text-muted">{title}</p>
      <div className="space-y-2">
        {lines.map((line, index) => (
          <div key={index} className="flex items-start gap-2">
            {multiline ? (
              <span className="num w-5 pt-3 text-xs text-muted shrink-0">{index + 1}.</span>
            ) : null}
            {multiline ? (
              <textarea
                rows={2}
                aria-label={`${title} ${index + 1}`}
                placeholder={placeholder}
                className="field text-sm resize-y"
                value={line}
                onChange={(event) => onChange(index, event.target.value)}
              />
            ) : (
              <input
                aria-label={`${title} ${index + 1}`}
                placeholder={placeholder}
                className="field text-sm"
                value={line}
                onChange={(event) => onChange(index, event.target.value)}
              />
            )}
            <button
              type="button"
              onClick={() => onRemove(index)}
              aria-label={`Remove ${title.toLowerCase()} ${index + 1}`}
              className="p-3 text-muted hover:text-berry transition-colors cursor-pointer shrink-0"
            >
              <FaTimes size={14} />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="mt-2 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-leaf-50 text-leaf-700 text-xs font-semibold hover:bg-leaf-100 transition-colors cursor-pointer"
      >
        <FaPlus size={11} />
        {addLabel}
      </button>
    </div>
  );
}
