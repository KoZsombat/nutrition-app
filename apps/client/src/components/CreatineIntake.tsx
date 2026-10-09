type CreatineIntakeProps = {
  done: boolean;
  onChange: (done: boolean) => void;
};

export default function CreatineIntake({ done, onChange }: CreatineIntakeProps) {
  return (
    <div className="bg-surface p-4 shadow-card rounded-2xl border border-line h-full flex flex-col">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="bg-leaf-50 rounded-xl p-2">
            <span className="text-xl" role="img" aria-label="Capsule">
              💊
            </span>
          </div>
          <p className="font-semibold text-base sm:text-lg text-ink">Creatine</p>
        </div>
        <span
          className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
            done ? "bg-leaf-100 text-leaf-700" : "bg-sun/40 text-ink-2"
          }`}
        >
          {done ? "Done" : "Pending"}
        </span>
      </div>

      <div className="px-1 flex-1 flex flex-col items-center justify-center gap-3">
        <p className="text-[13px] text-muted leading-snug text-center max-w-[240px]">
          {done ? "Nice, you've taken your creatine today." : "Don't forget your daily creatine."}
        </p>

        <button
          type="button"
          onClick={() => onChange(!done)}
          className={`rounded-full px-4 py-2 transition-colors cursor-pointer text-sm font-semibold ${
            done
              ? "bg-cream text-ink-2 hover:bg-cream-2"
              : "bg-leaf-500 text-white hover:bg-leaf-600"
          }`}
        >
          {done ? "Undo" : "Mark as taken"}
        </button>
      </div>
    </div>
  );
}
