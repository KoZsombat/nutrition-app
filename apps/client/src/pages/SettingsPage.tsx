import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import FormActions from "../components/FormActions";
import FormField from "../components/FormField";
import ModalPage from "../components/ModalPage";
import { errorText, useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { getTheme, setTheme, type Theme } from "../lib/theme";
import type { Profile } from "../lib/types";
import { parseNumber } from "../lib/utils";

const goalFields = [
  { key: "calories", label: "Calorie goal (kcal)" },
  { key: "protein", label: "Protein goal (g)" },
  { key: "carbs", label: "Carbs goal (g)" },
  { key: "fat", label: "Fat goal (g)" },
  { key: "waterGoal", label: "Water goal (L)" },
] as const;

export default function SettingsPage() {
  const userId = useUserId();
  const { data, error, loading } = useAsync(useCallback(() => api.getProfile(userId), [userId]));

  if (!data) return <ModalPage title="Settings" closeTo="/home" error={error} loading={loading} />;

  return <SettingsForm userId={userId} profile={data} />;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-6 sm:mb-8">
      <h2 className="text-2xl font-semibold text-ink mb-3 sm:mb-4">{title}</h2>
      <div className="pl-4 sm:pl-8">{children}</div>
    </div>
  );
}

function Toggle<T extends string | boolean>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex gap-2">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`px-4 py-2 rounded-full border text-sm font-semibold cursor-pointer transition-colors ${
            value === option.value
              ? "bg-leaf-500 text-white border-leaf-500"
              : "bg-surface text-ink-2 border-line"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function SettingsForm({ userId, profile }: { userId: string; profile: Profile }) {
  const navigate = useNavigate();
  const goals = profile.nut_values;

  const [theme, setThemeState] = useState<Theme>(getTheme);
  const [form, setForm] = useState({
    calories: String(goals.calories),
    protein: String(goals.protein),
    carbs: String(goals.carbs),
    fat: String(goals.fat),
    waterGoal: String(goals.waterGoal),
    nationality: profile.user.nationality ?? "",
  });
  const [creatineEnabled, setCreatineEnabled] = useState(goals.creatineEnabled);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function changeTheme(next: Theme) {
    setTheme(next);
    setThemeState(next);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const numbers = goalFields.map(({ key }) => parseNumber(form[key]));
    if (numbers.some(Number.isNaN)) return setFormError("Goals must be numbers (0 or more)");
    const [calories, protein, carbs, fat, waterGoal] = numbers as number[];

    setSaving(true);
    try {
      await api.updateProfile(userId, {
        calories,
        protein,
        carbs,
        fat,
        waterGoal,
        creatineEnabled,
        ...(form.nationality.trim() && { nationality: form.nationality.trim() }),
      });
      navigate("/home");
    } catch (e) {
      setFormError(errorText(e));
      setSaving(false);
    }
  }

  return (
    <ModalPage title="Settings" closeTo="/home" error={formError}>
      <form onSubmit={handleSubmit}>
        <Section title="Appearance">
          <Toggle
            value={theme}
            onChange={changeTheme}
            options={[
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </Section>

        <div className="bg-leaf-50 w-full rounded-xl border border-leaf-100 px-3 py-2 mb-6">
          <h2 className="text-lg font-semibold text-leaf-800 mb-1">Install the app</h2>
          <p className="text-sm text-leaf-700">
            Add the app to your home screen from your browser's share or menu button for a
            full-screen experience.
          </p>
        </div>

        <Section title="Personal info">
          <div className="flex flex-col gap-4">
            <div>
              <p className="mb-2 text-sm font-medium text-ink-2">Email</p>
              <p className="text-sm text-ink truncate">{profile.user.email}</p>
            </div>
            <FormField
              label="Nationality"
              name="nationality"
              value={form.nationality}
              onChange={(e) => setForm({ ...form, nationality: e.target.value })}
            />
          </div>
        </Section>

        <Section title="Daily macros">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6">
            {goalFields.map(({ key, label }) => (
              <FormField
                key={key}
                label={label}
                name={key}
                inputMode="decimal"
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value.replace(/[^0-9.,]/g, "") })}
              />
            ))}
            <div>
              <p className="mb-2 text-sm font-medium text-ink-2">Track creatine</p>
              <Toggle
                value={creatineEnabled}
                onChange={setCreatineEnabled}
                options={[
                  { value: true, label: "Yes" },
                  { value: false, label: "No" },
                ]}
              />
            </div>
          </div>
        </Section>

        <FormActions submitLabel="Update" saving={saving} cancelTo="/home" />
      </form>
    </ModalPage>
  );
}
