type MacroBarProps = {
  label: string;
  current: number;
  max: number;
  color: string;
};

export default function MacroBar({ label, current, max, color }: MacroBarProps) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (current / max) * 100)) : 0;

  return (
    <div className="rounded-2xl bg-white/10 px-4 py-3.5 flex flex-col gap-2 min-w-0">
      <span className="num text-[10px] uppercase tracking-wider text-leaf-200 dark:text-muted">
        {label}
      </span>
      <span className="num block truncate text-lg font-bold text-white dark:text-ink leading-none">
        {Math.round(current)}
        <span className="text-leaf-200 dark:text-muted text-[0.78em] pl-1">g</span>
      </span>
      <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${percent}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
