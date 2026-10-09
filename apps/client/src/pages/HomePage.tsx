import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import CreatineIntake from "../components/CreatineIntake";
import FormAlert from "../components/FormAlert";
import Header from "../components/Header";
import StatsDisplay from "../components/StatsDisplay";
import TodaysCuisine from "../components/TodaysCuisine";
import WaterIntake from "../components/WaterIntake";
import { errorText, useAsync } from "../hooks/useAsync";
import { useUserId } from "../hooks/useUserId";
import * as api from "../lib/api";
import { signOut, useSession } from "../lib/auth";
import { dayMacros } from "../lib/utils";

export default function HomePage() {
  const userId = useUserId();
  const navigate = useNavigate();
  const { data: session } = useSession();
  const [actionError, setActionError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  const { data, error, reload, setData } = useAsync(
    useCallback(
      () => Promise.all([api.load(userId), api.getProfile(userId), api.getIntake(userId)]),
      [userId],
    ),
  );

  async function handleLogout() {
    await signOut();
    navigate("/sign-in", { replace: true });
  }

  const header = (
    <Header
      name={session?.user.name}
      onOpenSettings={() => navigate("/settings")}
      onLogout={handleLogout}
    />
  );

  if (!data) {
    return (
      <div className="w-full lg:w-[80%]">
        {header}
        <div className="mx-4 sm:mx-6">
          {error ? <FormAlert>{error}</FormAlert> : <p className="py-12 text-center text-muted">Loading…</p>}
        </div>
      </div>
    );
  }

  const [loaded, profile, intake] = data;
  const goals = profile.nut_values;
  const totals = dayMacros(loaded.consumed, loaded.meals, loaded.foods);

  async function run(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
    } catch (e) {
      setActionError(errorText(e));
      await reload();
    }
  }

  // Water and creatine update optimistically and roll back via reload on failure
  const handleWater = (liters: number) => {
    setData([loaded, profile, { ...intake, water: { liters } }]);
    return run(() => api.setWater(userId, liters));
  };

  const handleCreatine = (done: boolean) => {
    setData([loaded, profile, { ...intake, creatine: { done } }]);
    return run(() => api.setCreatine(userId, done));
  };

  const handleDelete = (consumedId: number) =>
    run(async () => {
      await api.removeConsumed(userId, consumedId);
      await reload();
    });

  async function handleFinishDay() {
    if (loaded.consumed.length === 0) {
      setActionError("Log at least one meal before saving the day");
      return;
    }
    if (!confirm("Save today to your history and start a new day?")) return;

    setFinishing(true);
    await run(async () => {
      await api.addHistory(userId, totals);
      await api.clearConsumed(userId);
      await api.setWater(userId, 0);
      await api.setCreatine(userId, false);
      await reload();
    });
    setFinishing(false);
  }

  return (
    <div className="w-full lg:w-[80%]">
      {header}
      {actionError && (
        <div className="mx-4 sm:mx-6">
          <FormAlert>{actionError}</FormAlert>
        </div>
      )}
      <StatsDisplay totals={totals} goals={goals} mealsEaten={loaded.consumed.length} />
      <TodaysCuisine
        consumed={loaded.consumed}
        meals={loaded.meals}
        foods={loaded.foods}
        finishing={finishing}
        onAdd={() => navigate("/append")}
        onFinishDay={handleFinishDay}
        onDelete={handleDelete}
      />
      <div
        className={`grid grid-cols-1 ${goals.creatineEnabled ? "md:grid-cols-2" : ""} gap-3 mx-4 my-3 sm:mx-6`}
      >
        <WaterIntake liters={intake.water.liters} goalLiters={goals.waterGoal} onChange={handleWater} />
        {goals.creatineEnabled && (
          <CreatineIntake done={intake.creatine.done} onChange={handleCreatine} />
        )}
      </div>
    </div>
  );
}
