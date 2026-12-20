type ProgressRingProps = {
  percent: number;
  label: string;
};

// Calorie ring from the reference hero: viewBox 120, r=48, circumference 301.6
export default function ProgressRing({ percent, label }: ProgressRingProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  const circumference = 2 * Math.PI * 48;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="ring-wrap">
      <svg className="kcal-ring" viewBox="0 0 120 120" role="img" aria-label={label}>
        <circle className="kcal-ring-track" cx="60" cy="60" r="48" />
        <circle
          className={`kcal-ring-arc${percent > 100 ? " kcal-ring-arc--over" : ""}`}
          cx="60"
          cy="60"
          r="48"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ opacity: clamped === 0 ? 0 : 1 }}
        />
      </svg>
      <span className="kcal-ring-pct" aria-hidden="true">
        {Math.round(percent)}%
      </span>
    </div>
  );
}
