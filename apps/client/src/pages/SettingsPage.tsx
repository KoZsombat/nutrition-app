import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  LuDownload,
  LuLogOut,
  LuMoon,
  LuSun,
  LuTrash2,
  LuTriangleAlert,
} from "react-icons/lu";
import ConfirmDialog from "../components/ConfirmDialog";
import FormAlert from "../components/FormAlert";
import FormField from "../components/FormField";
import ModalPage from "../components/ModalPage";
import ScreenSkeleton from "../components/ScreenSkeleton";
import { useToast } from "../lib/toast";
import { useCachedQuery } from "../hooks/useCachedQuery";
import { errorText } from "../hooks/useAsync";
import { useOnline } from "../hooks/useOnline";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { beginLogout, finishLogout } from "../lib/logout";
import {
  CACHE_KEYS,
  cacheGet,
  clearUserCache,
  ensureSynced,
  isOnline,
} from "../lib/offline";
import {
  dayKey,
  readRestDays,
  readWidgetSizes,
  widgetStorageKey,
  writeRestDays,
} from "../lib/progress";
import { getTheme, setTheme, type Theme } from "../lib/theme";
import type { HistoryEntry, Intake, LoadData, Profile, Recipe } from "../lib/types";
import { parseNumber } from "../lib/utils";

const goalFields = [
  { key: "calories", label: "Calories (kcal)" },
  { key: "protein", label: "Protein (g)" },
  { key: "carbs", label: "Carbs (g)" },
  { key: "fat", label: "Fat (g)" },
  { key: "waterGoal", label: "Water goal (L)" },
] as const;

type GoalKey = (typeof goalFields)[number]["key"];

const THEME_COPY: Record<Theme, string> = {
  night: "Night is on. Dark green colours with a moonlit sun.",
  meadow: "Meadow is on. Light cream and leaf green, with a warm sun.",
};

export default function SettingsPage() {
  const userId = useUserId();

  const profileQuery = useCachedQuery(userId, CACHE_KEYS.profile(userId), () =>
    api.getProfile(userId),
  );
  const data = profileQuery.data;

  if (data === undefined) {
    if (profileQuery.loading && !profileQuery.error) {
      return (
        <ModalPage title="Settings" closeTo="/home" loading>
          <ScreenSkeleton />
        </ModalPage>
      );
    }
    return (
      <ModalPage title="Settings" closeTo="/home">
        <div className="state-error-card" role="alert">
          <span className="state-error-icon" aria-hidden="true">
            <LuTriangleAlert size={24} />
          </span>
          <h2>Settings didn't load</h2>
          <p>{profileQuery.error ?? "The request didn't complete. Check your connection and try again."}</p>
          <button type="button" className="btn btn-primary" onClick={() => void profileQuery.reload()}>
            Retry
          </button>
        </div>
      </ModalPage>
    );
  }

  return (
    <SettingsContent
      key={data.user.id}
      userId={userId}
      profile={data}
      onProfile={profileQuery.setData}
      staleError={profileQuery.error}
      onRetry={() => void profileQuery.reload()}
    />
  );
}

type SettingsContentProps = {
  userId: string;
  profile: Profile;
  onProfile: (updater: Profile | ((prev: Profile | undefined) => Profile | undefined)) => void;
  staleError: string | null;
  onRetry: () => void;
};

function SettingsContent({
  userId,
  profile,
  onProfile,
  staleError,
  onRetry,
}: SettingsContentProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const online = useOnline();

  const goals = profile.nut_values;
  const [theme, setThemeState] = useState<Theme>(getTheme);
  const [form, setForm] = useState<Record<GoalKey, string>>({
    calories: String(goals.calories),
    protein: String(goals.protein),
    carbs: String(goals.carbs),
    fat: String(goals.fat),
    waterGoal: String(goals.waterGoal),
  });
  const [nationality, setNationality] = useState(profile.user.nationality ?? "");
  const [creatineEnabled, setCreatineEnabled] = useState(goals.creatineEnabled);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutPending, setLogoutPending] = useState<number | null>(null);

  function changeTheme(next: Theme) {
    setTheme(next);
    setThemeState(next);
    toast.show(next === "night" ? "Night theme on" : "Meadow theme on");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const numbers = goalFields.map(({ key }) => parseNumber(form[key]));
    if (numbers.some(Number.isNaN)) {
      setFormError("Goals must be numbers (0 or more).");
      return;
    }
    if (!isOnline() || !online) {
      setFormError("Saving goals needs a connection. Reconnect and try again; your form is kept.");
      return;
    }
    const [calories, protein, carbs, fat, waterGoal] = numbers as number[];

    setSaving(true);
    try {
      const updated = await api.updateProfile(userId, {
        calories,
        protein,
        carbs,
        fat,
        waterGoal,
        creatineEnabled,
        ...(nationality.trim() && { nationality: nationality.trim() }),
      });
      onProfile(updated);
      toast.show("Goals updated");
    } catch (e) {
      setFormError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleExport() {
    setDataError(null);
    try {
      let freshLoad: LoadData;
      let freshHistory: HistoryEntry[];
      let freshRecipes: Recipe[];
      let freshIntake: Intake;

      if (isOnline() && online) {
        const synced = await ensureSynced(userId);
        if (!synced.ok) {
          throw new Error("Waiting changes couldn't sync yet. Try exporting again in a moment.");
        }
        [freshLoad, freshHistory, freshRecipes, freshIntake] = await Promise.all([
          api.load(userId),
          api.getHistory(userId),
          api.listRecipes(userId),
          api.getIntake(userId),
        ]);
      } else {
        const [cachedLoad, cachedHistory, cachedRecipes, cachedIntake] = await Promise.all([
          cacheGet<LoadData>(CACHE_KEYS.load(userId)),
          cacheGet<HistoryEntry[]>(CACHE_KEYS.history(userId)),
          cacheGet<Recipe[]>(CACHE_KEYS.recipes(userId)),
          cacheGet<Intake>(CACHE_KEYS.intake(userId)),
        ]);
        if (!cachedLoad || !cachedHistory || !cachedRecipes || !cachedIntake) {
          throw new Error(
            "You're offline and some data hasn't been saved on this device yet. Connect once and export again.",
          );
        }
        freshLoad = cachedLoad;
        freshHistory = cachedHistory;
        freshRecipes = cachedRecipes;
        freshIntake = cachedIntake;
      }

      const payload = {
        exportedAt: new Date().toISOString(),
        profile,
        foods: freshLoad.foods,
        meals: freshLoad.meals,
        consumedToday: freshLoad.consumed,
        history: freshHistory,
        recipes: freshRecipes,
        intake: freshIntake,
        restDays: readRestDays(userId),
        widgetSizes: readWidgetSizes(userId),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `nutrition-app-${dayKey(new Date())}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.show("Data exported as JSON");
    } catch (e) {
      setDataError(errorText(e));
    }
  }

  async function handleDeleteAll() {
    if (!isOnline() || !online) {
      setDeleteOpen(false);
      setDataError("Deleting data needs a connection. Reconnect and try again.");
      return;
    }
    setDeleting(true);
    setDataError(null);
    try {
      const synced = await ensureSynced(userId);
      if (!synced.ok) {
        throw new Error(
          synced.error && synced.error !== "offline"
            ? `Waiting changes couldn't sync first: ${synced.error}`
            : "Waiting changes couldn't sync yet. Try again in a moment.",
        );
      }
      const [freshLoad, freshRecipes] = await Promise.all([
        api.load(userId),
        api.listRecipes(userId),
      ]);
      await Promise.all(freshLoad.meals.map((meal) => api.deleteMeal(userId, meal.id)));
      await Promise.all(freshLoad.foods.map((food) => api.deleteFood(userId, food.id)));
      await Promise.all(freshRecipes.map((recipe) => api.deleteRecipe(userId, recipe.id)));
      await api.clearConsumed(userId);
      await api.setWater(userId, 0);
      await api.setCreatine(userId, false);
      await api.clearHistory(userId);
      await clearUserCache(userId);
      writeRestDays(userId, []);
      try {
        localStorage.removeItem(widgetStorageKey(userId));
      } catch {
        // storage unavailable
      }
      setDeleteOpen(false);
      toast.show("App data deleted");
    } catch (e) {
      setDeleteOpen(false);
      setDataError(errorText(e));
    } finally {
      setDeleting(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    setDataError(null);
    try {
      const result = await beginLogout(userId, isOnline() && online);
      if (!result.done) {
        setLogoutPending(result.pending);
        return;
      }
      navigate("/sign-in", { replace: true });
    } catch (e) {
      setDataError(`Couldn't log out: ${errorText(e)}`);
    } finally {
      setLoggingOut(false);
    }
  }

  async function handleDiscardAndLogout() {
    setLoggingOut(true);
    setDataError(null);
    try {
      await finishLogout(userId);
      setLogoutPending(null);
      navigate("/sign-in", { replace: true });
    } catch (e) {
      setDataError(`Couldn't log out: ${errorText(e)}`);
    } finally {
      setLoggingOut(false);
    }
  }

  const hasRestDays = readRestDays(userId).length > 0;

  return (
    <ModalPage title="Settings" closeTo="/home" error={formError}>
      <div className="stack" style={{ gap: 8 }}>
        {dataError && <FormAlert>{dataError}</FormAlert>}
        {staleError && (
          <div className="inline-error" role="alert">
            <p className="inline-error-title">
              <LuTriangleAlert size={16} aria-hidden="true" />
              Showing data saved on this device
            </p>
            <p className="inline-error-copy">Couldn't refresh from the server: {staleError}</p>
            <button type="button" className="btn btn-soft" onClick={onRetry}>
              Retry
            </button>
          </div>
        )}
      </div>

      <section className="settings-group" aria-labelledby="theme-title">
        <h2 id="theme-title">App theme</h2>
        <div className="chip-row" role="group" aria-label="App theme">
          <button
            type="button"
            className="chip"
            aria-pressed={theme === "night"}
            onClick={() => changeTheme("night")}
          >
            <LuMoon size={16} aria-hidden="true" />
            Night
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={theme === "meadow"}
            onClick={() => changeTheme("meadow")}
          >
            <LuSun size={16} aria-hidden="true" />
            Meadow
          </button>
        </div>
        <p className="helper">{THEME_COPY[theme]}</p>
      </section>

      <form onSubmit={handleSubmit} className="stack">
        <section className="settings-group" aria-labelledby="goals-title">
          <h2 id="goals-title">Daily goals</h2>
          <p className="settings-sub">
            Your targets drive the Today ring, macro bars, water tile and widgets.
          </p>
          <div className="form-grid">
            {goalFields.map(({ key, label }) => (
              <FormField
                key={key}
                label={label}
                name={key}
                inputMode="decimal"
                value={form[key]}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    [key]: event.target.value.replace(/[^0-9.,]/g, ""),
                  }))
                }
              />
            ))}
          </div>
          <div className="switch-row">
            <div className="switch-copy">
              <p className="switch-title" id="creatine-switch-label">
                Creatine tracking
              </p>
              <p className="switch-sub">Show the creatine tile on Today.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={creatineEnabled}
              aria-labelledby="creatine-switch-label"
              onClick={() => setCreatineEnabled((value) => !value)}
              className="switch"
            >
              <span className="switch-thumb" />
            </button>
          </div>
        </section>

        <section className="settings-group" aria-labelledby="profile-title">
          <h2 id="profile-title">Personal info</h2>
          <div className="field-box">
            <span className="field-label">Email</span>
            <p className="settings-sub" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {profile.user.email}
            </p>
          </div>
          <FormField
            label="Nationality"
            name="nationality"
            value={nationality}
            onChange={(event) => setNationality(event.target.value)}
          />
        </section>

        <div className="flex flex-col gap-2">
          <button type="submit" className="btn btn-primary full-btn" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
          {!online && (
            <p className="helper">
              You're offline. Goals and settings can be saved once you reconnect.
            </p>
          )}
        </div>
      </form>

      <div className="install-card">
        <h2>Install the app</h2>
        <p>
          Add the app to your home screen from your browser's share or menu button for a
          full-screen experience. On Android, long-press the installed icon for shortcuts to Add
          meal and Widgets.
        </p>
      </div>

      <section className="settings-group" aria-labelledby="data-title">
        <h2 id="data-title">Data</h2>
        <p className="settings-sub">
          Export your data as a JSON file (profile, ingredients, meals, today's log, history,
          recipes, water, creatine, rest days and widget sizes), or delete logs and library from
          this account.
        </p>
        <button
          type="button"
          className="btn btn-secondary full-btn"
          onClick={() => void handleExport()}
        >
          <LuDownload size={16} aria-hidden="true" />
          Export data
        </button>
        <button
          type="button"
          className="btn btn-danger full-btn"
          onClick={() => setDeleteOpen(true)}
        >
          <LuTrash2 size={16} aria-hidden="true" />
          Delete all data
        </button>
        <p className="settings-note">
          Deleting clears today's meals and water, your ingredients, meals and recipes, saved days
          older than your current run of consecutive saved days, and this device's offline copy and
          rest days. Your account, goals and current saved-day run stay; a streak bridged by rest
          days can shrink. It can't be undone.
          {hasRestDays ? " Rest days on this device will also be removed." : ""}
        </p>
      </section>

      <section className="settings-group" aria-labelledby="account-title">
        <h2 id="account-title">Account</h2>
        <button
          type="button"
          className="btn btn-secondary full-btn"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
        >
          <LuLogOut size={16} aria-hidden="true" />
          {loggingOut ? "Logging out…" : "Log out"}
        </button>
      </section>

      <ConfirmDialog
        open={logoutPending !== null}
        title="Log out with unsynced changes?"
        description={`${logoutPending ?? 0} ${
          logoutPending === 1 ? "change hasn't" : "changes haven't"
        } synced yet. Logging out now discards ${
          logoutPending === 1 ? "it" : "them"
        } from this device.`}
        confirmLabel="Log out and discard"
        tone="danger"
        busy={loggingOut}
        onConfirm={() => void handleDiscardAndLogout()}
        onClose={() => {
          if (!loggingOut) setLogoutPending(null);
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete all data?"
        description="This clears today's meals and water, your ingredients, meals and recipes, saved days older than your current run of consecutive saved days, rest days and this device's offline copy. Your account, goals and current saved-day run stay; a streak bridged by rest days can shrink. It can't be undone."
        confirmLabel="Delete all data"
        tone="danger"
        busy={deleting}
        onConfirm={() => void handleDeleteAll()}
        onClose={() => setDeleteOpen(false)}
      />
    </ModalPage>
  );
}
