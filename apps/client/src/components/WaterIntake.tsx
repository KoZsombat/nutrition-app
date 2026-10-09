const BOTTLE_LITERS = 0.25;

type WaterIntakeProps = {
  liters: number;
  goalLiters: number;
  onChange: (liters: number) => void;
};

export default function WaterIntake({ liters, goalLiters, onChange }: WaterIntakeProps) {
  const fullBottles = Math.max(0, Math.round(liters / BOTTLE_LITERS));
  const goal = goalLiters > 0 ? goalLiters : 2;
  const progress = Math.min((liters / goal) * 100, 100);

  const setBottles = (count: number) =>
    onChange(Number((Math.max(0, count) * BOTTLE_LITERS).toFixed(2)));

  return (
    <div className="bg-surface p-4 shadow-card rounded-2xl border border-line h-full flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="bg-sky/50 rounded-xl p-2">
            <span className="text-xl" role="img" aria-label="Water drop">
              💧
            </span>
          </div>
          <p className="font-semibold text-base sm:text-lg text-ink">Water</p>
        </div>
        <p className="num text-xs text-muted">Goal {goal.toFixed(2)}L</p>
      </div>

      <div className="px-1 flex flex-col gap-3 items-center">
        <p className="num text-3xl sm:text-4xl font-bold tracking-tight text-leaf-600">
          {liters.toFixed(2)}L
        </p>

        <div className="h-2 w-full rounded-full bg-line overflow-hidden">
          <div
            className="h-full rounded-full bg-sky transition-[width] duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5 w-full max-w-[280px] sm:max-w-[320px] py-2">
          {Array.from({ length: fullBottles }).map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setBottles(index)}
              className="text-2xl leading-none select-none cursor-pointer"
              aria-label={`Set to ${index} bottles`}
            >
              🥛
            </button>
          ))}

          <button
            type="button"
            onClick={() => setBottles(fullBottles + 1)}
            className="text-2xl leading-none opacity-40 hover:opacity-80 transition-opacity cursor-pointer"
            aria-label="Add one bottle (0.25L)"
          >
            🥛
          </button>
        </div>

        <p className="text-xs text-muted text-center">
          Tap the faded bottle to add 0.25L, or a full one to remove from there
        </p>
      </div>
    </div>
  );
}
