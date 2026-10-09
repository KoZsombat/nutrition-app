import { HiFire } from "react-icons/hi";

export default function StreakDisplay({ streak }: { streak: number }) {
  return (
    <div className="w-full flex flex-col gap-3">
      <div className="flex items-center justify-between bg-surface border border-line p-5 rounded-2xl shadow-card">
        <div className="flex flex-col">
          <span className="num text-[11px] tracking-widest text-muted uppercase">Your streak</span>
          <h2 className="num text-2xl font-bold text-ink">
            {streak} {streak === 1 ? "day" : "days"}
          </h2>
        </div>

        <div className="relative flex items-center justify-center">
          <div className="absolute inset-0 bg-sun/40 blur-xl rounded-full" />
          <div className="relative bg-linear-to-br from-sun to-berry p-3 rounded-xl shadow-card">
            <HiFire className="text-white text-2xl" />
          </div>
        </div>
      </div>

      <p className="px-2 text-[13px] text-muted leading-snug">
        <strong className="text-ink-2">Keep it going!</strong> Save your day every day to grow your
        streak.
      </p>
    </div>
  );
}
